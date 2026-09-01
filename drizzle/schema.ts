import { boolean, date, decimal, index, int, mysqlEnum, mysqlTable, text, time, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "student", "faculty"]).default("user").notNull(),
  studentId: varchar("studentId", { length: 64 }),
  facultyId: varchar("facultyId", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const departments = mysqlTable("departments", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 24 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
});

export const buildings = mysqlTable("buildings", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 24 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  location: text("location").notNull(),
  latitude: decimal("latitude", { precision: 10, scale: 7 }),
  longitude: decimal("longitude", { precision: 10, scale: 7 }),
});

export const floors = mysqlTable("floors", {
  id: int("id").autoincrement().primaryKey(),
  buildingId: int("buildingId").notNull(),
  floorNumber: int("floorNumber").notNull(),
  label: varchar("label", { length: 64 }).notNull(),
}, t => ({ buildingFloor: uniqueIndex("building_floor_unique").on(t.buildingId, t.floorNumber) }));

export const facilities = mysqlTable("facilities", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
});

export const classrooms = mysqlTable("classrooms", {
  id: int("id").autoincrement().primaryKey(),
  roomCode: varchar("roomCode", { length: 48 }).notNull().unique(),
  buildingId: int("buildingId").notNull(),
  floorId: int("floorId").notNull(),
  roomNumber: varchar("roomNumber", { length: 24 }).notNull(),
  capacity: int("capacity").notNull(),
  facilities: text("facilities").notNull(),
  notes: text("notes"),
});

export const faculty = mysqlTable("faculty", {
  id: int("id").autoincrement().primaryKey(),
  facultyCode: varchar("facultyCode", { length: 48 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }),
  departmentId: int("departmentId").notNull(),
  cabinId: int("cabinId"),
  expertise: text("expertise"),
});

export const cabins = mysqlTable("cabins", {
  id: int("id").autoincrement().primaryKey(),
  buildingId: int("buildingId").notNull(),
  floorId: int("floorId").notNull(),
  cabinNumber: varchar("cabinNumber", { length: 24 }).notNull(),
});

export const students = mysqlTable("students", {
  id: int("id").autoincrement().primaryKey(),
  studentCode: varchar("studentCode", { length: 48 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 320 }),
  program: varchar("program", { length: 160 }).notNull(),
  section: varchar("section", { length: 32 }).notNull(),
  semester: int("semester").notNull(),
  departmentId: int("departmentId").notNull(),
  userId: int("userId"),
});

export const courses = mysqlTable("courses", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  credits: int("credits").notNull(),
  departmentId: int("departmentId").notNull(),
});

export const timetableVersions = mysqlTable("timetableVersions", {
  id: int("id").autoincrement().primaryKey(),
  label: varchar("label", { length: 120 }).notNull(),
  sourceFile: varchar("sourceFile", { length: 255 }),
  status: mysqlEnum("status", ["draft", "validated", "published", "archived"]).default("draft").notNull(),
  importedAt: timestamp("importedAt").defaultNow().notNull(),
  publishedAt: timestamp("publishedAt"),
  validationSummary: text("validationSummary"),
});

export const classSchedules = mysqlTable("classSchedules", {
  id: int("id").autoincrement().primaryKey(),
  versionId: int("versionId").notNull(),
  courseId: int("courseId").notNull(),
  facultyId: int("facultyId").notNull(),
  classroomId: int("classroomId").notNull(),
  section: varchar("section", { length: 32 }).notNull(),
  dayOfWeek: int("dayOfWeek").notNull(),
  startTime: time("startTime").notNull(),
  endTime: time("endTime").notNull(),
  status: mysqlEnum("status", ["scheduled", "cancelled"]).default("scheduled").notNull(),
}, t => ({ lookup: index("schedule_lookup").on(t.classroomId, t.dayOfWeek, t.startTime) }));

export const facultySchedules = mysqlTable("facultySchedules", {
  id: int("id").autoincrement().primaryKey(),
  versionId: int("versionId").notNull(),
  facultyId: int("facultyId").notNull(),
  activity: varchar("activity", { length: 160 }).notNull(),
  classroomId: int("classroomId"),
  dayOfWeek: int("dayOfWeek").notNull(),
  startTime: time("startTime").notNull(),
  endTime: time("endTime").notNull(),
});

export const academicServices = mysqlTable("academicServices", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description").notNull(),
  buildingId: int("buildingId").notNull(),
  floorId: int("floorId").notNull(),
  room: varchar("room", { length: 32 }).notNull(),
  hours: varchar("hours", { length: 120 }).notNull(),
});

export const reports = mysqlTable("reports", {
  id: int("id").autoincrement().primaryKey(),
  reporterUserId: int("reporterUserId"),
  classroomId: int("classroomId"),
  category: mysqlEnum("category", ["occupancy", "timetable", "location", "other"]).notNull(),
  description: text("description").notNull(),
  status: mysqlEnum("status", ["open", "reviewing", "resolved", "dismissed"]).default("open").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  resolvedAt: timestamp("resolvedAt"),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Classroom = typeof classrooms.$inferSelect;
export type Faculty = typeof faculty.$inferSelect;
export type ClassSchedule = typeof classSchedules.$inferSelect;
