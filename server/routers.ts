import { eq, and, desc } from "drizzle-orm";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { scheduledStatus } from "./availability";
import { getDb } from "./db";
import {
  buildings,
  classrooms,
  floors,
  classSchedules,
  timetableVersions,
} from "../drizzle/schema";

const now = new Date();
const weekday = now.getDay() || 7;
const currentMinutes = now.getHours() * 60 + now.getMinutes();

const campus = {
  buildings: [
    { id: 1, code: "NORTH", name: "North Academic Block", location: "Central quad · Gate 2", floors: 4, rooms: 24 },
    { id: 2, code: "TECH", name: "Technology Centre", location: "Innovation avenue · Gate 3", floors: 3, rooms: 18 },
    { id: 3, code: "LIB", name: "Learning Commons", location: "Library lane · Main gate", floors: 5, rooms: 12 },
  ],
  rooms: [
    { id: 1, roomCode: "N-204", name: "Room 204", building: "North Academic Block", floor: "2nd floor", capacity: 42, facilities: ["Projector", "Whiteboard", "Air conditioning"], today: [{ start: "09:00", end: "10:00", course: "CS210" }, { start: "13:00", end: "14:00", course: "MA201" }] },
    { id: 2, roomCode: "N-310", name: "Room 310", building: "North Academic Block", floor: "3rd floor", capacity: 64, facilities: ["Projector", "Whiteboard", "Recording"], today: [{ start: "10:00", end: "12:00", course: "EC301" }] },
    { id: 3, roomCode: "T-118", name: "Studio 118", building: "Technology Centre", floor: "1st floor", capacity: 30, facilities: ["Projector", "Computers", "Video conferencing"], today: [{ start: "11:00", end: "12:00", course: "CS315" }] },
    { id: 4, roomCode: "T-202", name: "Lab 202", building: "Technology Centre", floor: "2nd floor", capacity: 48, facilities: ["Computers", "Projector", "Whiteboard"], today: [{ start: "09:00", end: "11:00", course: "CS220" }] },
    { id: 5, roomCode: "L-401", name: "Seminar 401", building: "Learning Commons", floor: "4th floor", capacity: 80, facilities: ["Projector", "Whiteboard", "Lecture capture"], today: [{ start: "14:00", end: "16:00", course: "HU110" }] },
    { id: 6, roomCode: "L-205", name: "Quiet Room 205", building: "Learning Commons", floor: "2nd floor", capacity: 18, facilities: ["Whiteboard", "Power outlets"], today: [] },
  ],
  faculty: [
    { id: 1, name: "Dr. Ananya Rao", code: "FAC-104", department: "Computer Science", cabin: "N-412", status: "Teaching now", next: "CS315 · T-118 · 11:00–12:00", expertise: "Distributed systems, algorithms" },
    { id: 2, name: "Prof. Vikram Shah", code: "FAC-118", department: "Mathematics", cabin: "N-308", status: "Likely available", next: "Office hour · N-308 · 15:00–16:00", expertise: "Applied mathematics, statistics" },
    { id: 3, name: "Dr. Meera Iyer", code: "FAC-076", department: "Electronics", cabin: "T-306", status: "In a meeting", next: "EC301 · N-310 · 10:00–12:00", expertise: "Embedded systems, robotics" },
  ],
  services: [
    { id: 1, name: "Department Student Relations (DSR)", type: "Student support", description: "Academic records, letters, enrolment, and student queries.", location: "North Academic Block · Ground floor · N-G12", hours: "09:00–17:00" },
    { id: 2, name: "Central Library Help Desk", type: "Learning support", description: "Research support, borrowing, and study-space assistance.", location: "Learning Commons · Ground floor · L-G01", hours: "08:00–20:00" },
    { id: 3, name: "IT Service Desk", type: "Technology support", description: "Accounts, Wi-Fi, classroom technology, and device support.", location: "Technology Centre · Ground floor · T-G05", hours: "09:00–18:00" },
  ],
};

function hasFacility(facilitiesText: string, requestedFacility?: string) {
  if (!requestedFacility) return true;

  const requested = requestedFacility.toLowerCase();
  const facilities = facilitiesText
    .split(",")
    .map(item => item.trim().toLowerCase());

  if (requested === "computers") {
    return facilities.some(item => item.includes("computer"));
  }

  return facilities.some(item => item.includes(requested));
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  campus: router({
    summary: publicProcedure.query(() => ({
      today: now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
      scheduledRooms: campus.rooms.length,
      scheduledFree: campus.rooms.filter(room => !room.today.some(slot => slot.start <= `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` && slot.end > `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`)).length,
      facultyTracked: campus.faculty.length,
      services: campus.services.length,
      confidence: "Scheduled timetable",
    })),

    buildings: publicProcedure.query(async () => {
      const db = await getDb();

      if (!db) {
        return campus.buildings;
      }

      return db.select().from(buildings);
    }),

    rooms: publicProcedure
      .input(
        z.object({
          duration: z.number().min(30).max(240).default(60),
          capacity: z.number().min(1).default(1),
          building: z.string().optional(),
          facility: z.string().optional(),
        }).optional()
      )
      .query(async ({ input }) => {
        const duration = input?.duration ?? 60;
        const requestedCapacity = input?.capacity ?? 1;
        const requestedStart = currentMinutes < 480 ? 480 : currentMinutes;
        const db = await getDb();

        if (!db) {
          return campus.rooms
            .filter(room => room.capacity >= requestedCapacity)
            .filter(room => !input?.building || room.building === input.building)
            .filter(room => !input?.facility || room.facilities.some(f => f.toLowerCase().includes(input.facility!.toLowerCase())))
            .map(room => {
              const availability = scheduledStatus(room.today, requestedStart, duration);
              return {
                ...room,
                ...availability,
                recommendationScore: room.capacity - requestedCapacity < 12 ? 96 : 82,
              };
            })
            .sort((a, b) => b.recommendationScore - a.recommendationScore);
        }

        const [roomRows, buildingRows, floorRows, versionRows] = await Promise.all([
          db.select().from(classrooms),
          db.select().from(buildings),
          db.select().from(floors),
          db
            .select()
            .from(timetableVersions)
            .where(eq(timetableVersions.status, "published"))
            .orderBy(desc(timetableVersions.publishedAt), desc(timetableVersions.importedAt), desc(timetableVersions.id))
            .limit(1),
        ]);

        const buildingMap = new Map(
          buildingRows.map(building => [building.id, building.name])
        );
        const floorMap = new Map(
          floorRows.map(floor => [floor.id, floor.label])
        );

        const publishedVersion = versionRows[0];
        const scheduleRows = publishedVersion
          ? await db
              .select()
              .from(classSchedules)
              .where(
                and(
                  eq(classSchedules.versionId, publishedVersion.id),
                  eq(classSchedules.dayOfWeek, weekday),
                  eq(classSchedules.status, "scheduled")
                )
              )
          : [];

        const schedulesByRoom = new Map<number, Array<{ start: string; end: string }>>();

        for (const schedule of scheduleRows) {
          const existing = schedulesByRoom.get(schedule.classroomId) ?? [];
          existing.push({
            start: String(schedule.startTime),
            end: String(schedule.endTime),
          });
          schedulesByRoom.set(schedule.classroomId, existing);
        }

        return roomRows
          .filter(room => room.capacity >= requestedCapacity)
          .filter(room => !input?.building || buildingMap.get(room.buildingId) === input.building)
          .filter(room => hasFacility(room.facilities, input?.facility))
          .map(room => {
            const slots = schedulesByRoom.get(room.id) ?? [];
            const availability = scheduledStatus(slots, requestedStart, duration);

            const facilitiesList = room.facilities
              ? room.facilities.split(",").map(item => item.trim()).filter(Boolean)
              : [];

            return {
              id: room.id,
              roomCode: room.roomCode,
              name: room.roomNumber,
              building: buildingMap.get(room.buildingId) ?? "Unknown building",
              floor: floorMap.get(room.floorId) ?? "Unknown floor",
              capacity: room.capacity,
              facilities: facilitiesList,
              notes: room.notes,
              ...availability,
              recommendationScore: room.capacity - requestedCapacity < 12 ? 96 : 82,
            };
          })
          .sort((a, b) => b.recommendationScore - a.recommendationScore);
      }),

    faculty: publicProcedure.input(z.object({ query: z.string().optional() }).optional()).query(({ input }) => campus.faculty.filter(person => !input?.query || `${person.name} ${person.department} ${person.code}`.toLowerCase().includes(input.query!.toLowerCase()))),
    services: publicProcedure.input(z.object({ query: z.string().optional() }).optional()).query(({ input }) => campus.services.filter(service => !input?.query || `${service.name} ${service.type} ${service.description}`.toLowerCase().includes(input.query!.toLowerCase()))),
    mySchedule: protectedProcedure.query(({ ctx }) => ({ user: ctx.user, day: "Today", classes: [
      { time: "09:00–10:00", code: "CS210", name: "Data Structures", room: "N-204", building: "North Academic Block", faculty: "Dr. Ananya Rao", status: "Completed" },
      { time: "11:00–12:00", code: "CS315", name: "Distributed Systems", room: "T-118", building: "Technology Centre", faculty: "Dr. Ananya Rao", status: "Next class" },
      { time: "13:00–14:00", code: "MA201", name: "Probability & Statistics", room: "N-204", building: "North Academic Block", faculty: "Prof. Vikram Shah", status: "Upcoming" },
    ] })),
    search: publicProcedure.input(z.object({ query: z.string().min(1) })).query(({ input }) => {
      const q = input.query.toLowerCase();
      return { rooms: campus.rooms.filter(x => `${x.roomCode} ${x.name} ${x.building} ${x.facilities.join(" ")}`.toLowerCase().includes(q)), faculty: campus.faculty.filter(x => `${x.name} ${x.department} ${x.code}`.toLowerCase().includes(q)), services: campus.services.filter(x => `${x.name} ${x.type} ${x.description}`.toLowerCase().includes(q)) };
    }),
    report: protectedProcedure.input(z.object({ classroom: z.string().optional(), description: z.string().min(8), category: z.enum(["occupancy", "timetable", "location", "other"]) })).mutation(({ input }) => ({ id: `R-${Date.now().toString().slice(-6)}`, status: "open", ...input, message: "Report received for administrator review." })),
  }),
  admin: router({
    overview: protectedProcedure.query(({ ctx }) => ({ user: ctx.user, versions: [{ label: "Spring 2026 master timetable", status: "Published", imported: "Feb 02, 2026", records: 1842 }, { label: "Spring 2026 draft import", status: "Validated", imported: "Feb 16, 2026", records: 1842 }], reports: [{ id: "R-1024", category: "occupancy", room: "N-204", status: "Open", created: "Today" }, { id: "R-1021", category: "location", room: "T-202", status: "Reviewing", created: "Yesterday" }] })),
  }),
});

export type AppRouter = typeof appRouter;
