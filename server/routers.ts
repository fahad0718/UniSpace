import { eq, and, desc } from "drizzle-orm";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { scheduledStatus } from "./availability";
import { getDb } from "./db";
import {
  academicServices,
  buildings,
  cabins,
  classSchedules,
  classrooms,
  courses,
  departments,
  faculty,
  facultySchedules,
  floors,
  reports,
  students,
  timetableVersions,
} from "../drizzle/schema";

function getClockState() {
  const now = new Date();
  return {
    now,
    weekday: now.getDay() || 7,
    currentMinutes: now.getHours() * 60 + now.getMinutes(),
  };
}

function hasFacility(facilitiesText: string, requestedFacility?: string) {
  if (!requestedFacility) return true;

  const requested = requestedFacility.toLowerCase();
  const facilities = facilitiesText
    .split(",")
    .map(item => item.trim().toLowerCase());

  if (requested === "computers") {
    return facilities.some(item => item.includes("computer"));
  }

  if (requested === "projector") {
    return facilities.some(item => item.includes("projector"));
  }

  if (requested === "whiteboard") {
    return facilities.some(item => item.includes("whiteboard"));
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
    summary: publicProcedure.query(async () => {
      const db = await getDb();
      const { now, weekday, currentMinutes } = getClockState();

      if (!db) {
        return {
          today: now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
          scheduledRooms: 0,
          scheduledFree: 0,
          facultyTracked: 0,
          services: 0,
          confidence: "Database unavailable",
        };
      }

      const [roomRows, facultyRows, serviceRows, versionRows] = await Promise.all([
        db.select().from(classrooms),
        db.select().from(faculty),
        db.select().from(academicServices),
        db.select().from(timetableVersions)
          .where(eq(timetableVersions.status, "published"))
          .orderBy(desc(timetableVersions.publishedAt), desc(timetableVersions.importedAt), desc(timetableVersions.id))
          .limit(1),
      ]);

      let scheduledFree = 0;
      if (versionRows[0]) {
        const rows = await db.select().from(classSchedules).where(
          and(
            eq(classSchedules.versionId, versionRows[0].id),
            eq(classSchedules.dayOfWeek, weekday),
            eq(classSchedules.status, "scheduled"),
          ),
        );
        const occupiedRooms = new Set(
          rows
            .filter(row => {
              const start = String(row.startTime).slice(0, 5).split(":").map(Number);
              const end = String(row.endTime).slice(0, 5).split(":").map(Number);
              const startMin = start[0] * 60 + start[1];
              const endMin = end[0] * 60 + end[1];
              return startMin < currentMinutes + 1 && endMin > currentMinutes;
            })
            .map(row => row.classroomId),
        );
        scheduledFree = Math.max(roomRows.length - occupiedRooms.size, 0);
      }

      return {
        today: now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
        scheduledRooms: roomRows.length,
        scheduledFree,
        facultyTracked: facultyRows.length,
        services: serviceRows.length,
        confidence: versionRows[0] ? "Scheduled timetable" : "Timetable unavailable",
      };
    }),

    buildings: publicProcedure.query(async () => {
      const db = await getDb();
      if (!db) return [];

      const [buildingRows, floorRows, roomRows] = await Promise.all([
        db.select().from(buildings),
        db.select().from(floors),
        db.select().from(classrooms),
      ]);

      return buildingRows.map(building => ({
        id: building.id,
        code: building.code,
        name: building.name,
        location: building.location,
        latitude: building.latitude,
        longitude: building.longitude,
        floors: floorRows.filter(floor => floor.buildingId === building.id).length,
        rooms: roomRows.filter(room => room.buildingId === building.id).length,
      }));
    }),

    rooms: publicProcedure
      .input(z.object({
        duration: z.number().min(30).max(240).default(60),
        capacity: z.number().min(1).default(1),
        building: z.string().optional(),
        facility: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        const duration = input?.duration ?? 60;
        const requestedCapacity = input?.capacity ?? 1;
        const { weekday, currentMinutes } = getClockState();
        const requestedStart = Math.max(currentMinutes, 480);
        const db = await getDb();

        if (!db) return [];

        const [roomRows, buildingRows, floorRows, versionRows] = await Promise.all([
          db.select().from(classrooms),
          db.select().from(buildings),
          db.select().from(floors),
          db.select().from(timetableVersions)
            .where(eq(timetableVersions.status, "published"))
            .orderBy(desc(timetableVersions.publishedAt), desc(timetableVersions.importedAt), desc(timetableVersions.id))
            .limit(1),
        ]);

        const buildingMap = new Map(buildingRows.map(building => [building.id, building.name]));
        const floorMap = new Map(floorRows.map(floor => [floor.id, floor.label]));
        const publishedVersion = versionRows[0];

        if (!publishedVersion) {
          return roomRows
            .filter(room => room.capacity >= requestedCapacity)
            .filter(room => !input?.building || buildingMap.get(room.buildingId) === input.building)
            .filter(room => hasFacility(room.facilities, input?.facility))
            .map(room => ({
              id: room.id,
              roomCode: room.roomCode,
              name: room.roomNumber,
              building: buildingMap.get(room.buildingId) ?? "Unknown building",
              floor: floorMap.get(room.floorId) ?? "Unknown floor",
              capacity: room.capacity,
              facilities: room.facilities.split(",").map(item => item.trim()).filter(Boolean),
              notes: room.notes,
              status: "Timetable unavailable" as const,
              nextAvailable: "Unknown",
              confidence: "Timetable unavailable" as const,
              recommendationScore: 0,
            }));
        }

        const scheduleRows = await db.select().from(classSchedules).where(
          and(
            eq(classSchedules.versionId, publishedVersion.id),
            eq(classSchedules.dayOfWeek, weekday),
            eq(classSchedules.status, "scheduled"),
          ),
        );

        const schedulesByRoom = new Map<number, Array<{ start: string; end: string }>>();
        for (const schedule of scheduleRows) {
          const existing = schedulesByRoom.get(schedule.classroomId) ?? [];
          existing.push({ start: String(schedule.startTime), end: String(schedule.endTime) });
          schedulesByRoom.set(schedule.classroomId, existing);
        }

        return roomRows
          .filter(room => room.capacity >= requestedCapacity)
          .filter(room => !input?.building || buildingMap.get(room.buildingId) === input.building)
          .filter(room => hasFacility(room.facilities, input?.facility))
          .map(room => {
            const slots = schedulesByRoom.get(room.id) ?? [];
            const availability = scheduledStatus(slots, requestedStart, duration);
            return {
              id: room.id,
              roomCode: room.roomCode,
              name: room.roomNumber,
              building: buildingMap.get(room.buildingId) ?? "Unknown building",
              floor: floorMap.get(room.floorId) ?? "Unknown floor",
              capacity: room.capacity,
              facilities: room.facilities.split(",").map(item => item.trim()).filter(Boolean),
              notes: room.notes,
              ...availability,
              recommendationScore: Math.max(0, 100 - Math.max(room.capacity - requestedCapacity, 0)),
            };
          })
          .sort((a, b) => b.recommendationScore - a.recommendationScore);
      }),

    faculty: publicProcedure
      .input(z.object({ query: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];

        const { weekday, currentMinutes } = getClockState();
        const [facultyRows, departmentRows, cabinRows, buildingRows, floorRows, scheduleRows, versionRows] = await Promise.all([
          db.select().from(faculty),
          db.select().from(departments),
          db.select().from(cabins),
          db.select().from(buildings),
          db.select().from(floors),
          db.select().from(facultySchedules),
          db.select().from(timetableVersions)
            .where(eq(timetableVersions.status, "published"))
            .orderBy(desc(timetableVersions.publishedAt), desc(timetableVersions.importedAt), desc(timetableVersions.id))
            .limit(1),
        ]);

        const departmentMap = new Map(departmentRows.map(row => [row.id, row.name]));
        const cabinMap = new Map(cabinRows.map(row => [row.id, row]));
        const buildingMap = new Map(buildingRows.map(row => [row.id, row.name]));
        const floorMap = new Map(floorRows.map(row => [row.id, row.label]));
        const publishedId = versionRows[0]?.id;
        const todaySchedules = scheduleRows.filter(row => row.dayOfWeek === weekday && (!publishedId || row.versionId === publishedId));
        const q = input?.query?.toLowerCase();

        return facultyRows
          .map(person => {
            const cabin = person.cabinId ? cabinMap.get(person.cabinId) : undefined;
            const cabinLocation = cabin
              ? `${buildingMap.get(cabin.buildingId) ?? "Unknown building"} · ${floorMap.get(cabin.floorId) ?? "Unknown floor"} · ${cabin.cabinNumber}`
              : "Cabin not assigned";
            const own = todaySchedules.filter(row => row.facultyId === person.id).sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
            const current = own.find(row => {
              const start = String(row.startTime).slice(0, 5).split(":").map(Number);
              const end = String(row.endTime).slice(0, 5).split(":").map(Number);
              const s = start[0] * 60 + start[1];
              const e = end[0] * 60 + end[1];
              return s <= currentMinutes && e > currentMinutes;
            });
            const next = own.find(row => {
              const start = String(row.startTime).slice(0, 5).split(":").map(Number);
              return start[0] * 60 + start[1] > currentMinutes;
            });
            const nextText = next
              ? `${next.activity} · ${String(next.startTime).slice(0, 5)}–${String(next.endTime).slice(0, 5)}`
              : "No more scheduled activity today";

            return {
              id: person.id,
              name: person.name,
              code: person.facultyCode,
              department: departmentMap.get(person.departmentId) ?? "Unknown department",
              cabin: cabin?.cabinNumber ?? "Not assigned",
              cabinLocation,
              status: current ? "Teaching now" : "Likely available",
              next: nextText,
              expertise: person.expertise ?? "",
            };
          })
          .filter(person => !q || `${person.name} ${person.department} ${person.code} ${person.expertise}`.toLowerCase().includes(q));
      }),

    services: publicProcedure
      .input(z.object({ query: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) return [];

        const [serviceRows, buildingRows, floorRows] = await Promise.all([
          db.select().from(academicServices),
          db.select().from(buildings),
          db.select().from(floors),
        ]);
        const buildingMap = new Map(buildingRows.map(row => [row.id, row.name]));
        const floorMap = new Map(floorRows.map(row => [row.id, row.label]));
        const q = input?.query?.toLowerCase();

        return serviceRows
          .map(service => ({
            id: service.id,
            name: service.name,
            type: "Academic service",
            description: service.description,
            location: `${buildingMap.get(service.buildingId) ?? "Unknown building"} · ${floorMap.get(service.floorId) ?? "Unknown floor"} · ${service.room}`,
            hours: service.hours,
          }))
          .filter(service => !q || `${service.name} ${service.type} ${service.description} ${service.location}`.toLowerCase().includes(q));
      }),

    mySchedule: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return { user: ctx.user, day: "Today", classes: [] };

      const studentCode = ctx.user.studentId;
      const facultyCode = ctx.user.facultyId;
      const { weekday, currentMinutes } = getClockState();
      const versionRows = await db.select().from(timetableVersions)
        .where(eq(timetableVersions.status, "published"))
        .orderBy(desc(timetableVersions.publishedAt), desc(timetableVersions.importedAt), desc(timetableVersions.id))
        .limit(1);
      if (!versionRows[0]) return { user: ctx.user, day: "Today", classes: [] };

      const [studentRows, facultyRows, scheduleRows, courseRows, roomRows, buildingRows] = await Promise.all([
        studentCode ? db.select().from(students).where(eq(students.studentCode, studentCode)).limit(1) : Promise.resolve([]),
        facultyCode ? db.select().from(faculty).where(eq(faculty.facultyCode, facultyCode)).limit(1) : Promise.resolve([]),
        db.select().from(classSchedules).where(and(eq(classSchedules.versionId, versionRows[0].id), eq(classSchedules.dayOfWeek, weekday), eq(classSchedules.status, "scheduled"))),
        db.select().from(courses),
        db.select().from(classrooms),
        db.select().from(buildings),
      ]);

      const student = studentRows[0];
      const facultyMember = facultyRows[0];
      const relevant = student
        ? scheduleRows.filter(row => row.section === student.section)
        : facultyMember
          ? scheduleRows.filter(row => row.facultyId === facultyMember.id)
          : [];
      const courseMap = new Map(courseRows.map(row => [row.id, row]));
      const roomMap = new Map(roomRows.map(row => [row.id, row]));
      const buildingMap = new Map(buildingRows.map(row => [row.id, row.name]));

      return {
        user: ctx.user,
        day: "Today",
        classes: relevant.sort((a, b) => String(a.startTime).localeCompare(String(b.startTime))).map(row => {
          const course = courseMap.get(row.courseId);
          const room = roomMap.get(row.classroomId);
          const start = String(row.startTime).slice(0, 5);
          const end = String(row.endTime).slice(0, 5);
          const startMin = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
          const endMin = Number(end.slice(0, 2)) * 60 + Number(end.slice(3));
          return {
            time: `${start}–${end}`,
            code: course?.code ?? "Unknown",
            name: course?.name ?? "Unknown course",
            room: room?.roomCode ?? "Unknown",
            building: room ? buildingMap.get(room.buildingId) ?? "Unknown building" : "Unknown building",
            faculty: facultyRows.find(f => f.id === row.facultyId)?.name ?? "",
            status: endMin <= currentMinutes ? "Completed" : startMin <= currentMinutes ? "Next class" : "Upcoming",
          };
        }),
      };
    }),

    search: publicProcedure.input(z.object({ query: z.string().min(1) })).query(async ({ input }) => {
      const db = await getDb();
      if (!db) return { rooms: [], faculty: [], services: [] };
      const q = input.query.toLowerCase();
      const [roomRows, buildingRows, facultyRows, departmentRows, serviceRows] = await Promise.all([
        db.select().from(classrooms),
        db.select().from(buildings),
        db.select().from(faculty),
        db.select().from(departments),
        db.select().from(academicServices),
      ]);
      const buildingMap = new Map(buildingRows.map(row => [row.id, row.name]));
      const departmentMap = new Map(departmentRows.map(row => [row.id, row.name]));
      return {
        rooms: roomRows.filter(room => `${room.roomCode} ${room.roomNumber} ${buildingMap.get(room.buildingId) ?? ""} ${room.facilities}`.toLowerCase().includes(q)),
        faculty: facultyRows.filter(person => `${person.name} ${person.facultyCode} ${departmentMap.get(person.departmentId) ?? ""} ${person.expertise ?? ""}`.toLowerCase().includes(q)),
        services: serviceRows.filter(service => `${service.name} ${service.description}`.toLowerCase().includes(q)),
      };
    }),

    report: protectedProcedure
      .input(z.object({ classroom: z.string().optional(), description: z.string().min(8), category: z.enum(["occupancy", "timetable", "location", "other"]) }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database unavailable");
        let classroomId: number | undefined;
        if (input.classroom) {
          const room = await db.select().from(classrooms).where(eq(classrooms.roomCode, input.classroom)).limit(1);
          classroomId = room[0]?.id;
        }
        const result = await db.insert(reports).values({
          reporterUserId: ctx.user.id,
          classroomId,
          category: input.category,
          description: input.description,
          status: "open",
        });
        return { id: `R-${String(result[0].insertId).padStart(6, "0")}`, status: "open", ...input, message: "Report received for administrator review." };
      }),
  }),

  admin: router({
    overview: adminProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) throw new Error("Database unavailable");
      const [versions, reportRows] = await Promise.all([
        db.select().from(timetableVersions).orderBy(desc(timetableVersions.importedAt)),
        db.select().from(reports).orderBy(desc(reports.createdAt)).limit(20),
      ]);
      return {
        user: ctx.user,
        versions: versions.map(version => ({
          id: version.id,
          label: version.label,
          status: version.status.charAt(0).toUpperCase() + version.status.slice(1),
          imported: version.importedAt.toISOString().slice(0, 10),
          records: 0,
          validationSummary: version.validationSummary,
        })),
        reports: reportRows.map(report => ({
          id: `R-${String(report.id).padStart(6, "0")}`,
          category: report.category,
          classroomId: report.classroomId,
          status: report.status.charAt(0).toUpperCase() + report.status.slice(1),
          created: report.createdAt.toISOString().slice(0, 10),
          description: report.description,
        })),
      };
    }),
  }),
});

export type AppRouter = typeof appRouter;
