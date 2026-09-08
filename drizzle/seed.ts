import "dotenv/config";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";

import {
  departments,
  buildings,
  floors,
  facilities,
  classrooms,
  faculty,
  cabins,
  courses,
  timetableVersions,
  classSchedules,
} from "./schema";

async function seed() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing from .env");
  }

  const connection = await mysql.createConnection(
    process.env.DATABASE_URL
  );

  const db = drizzle(connection);

  console.log("🌱 Starting UniSpace database seed...");

  // Departments
  await db.insert(departments).values([
    {
      code: "CSE",
      name: "Computer Science and Engineering",
    },
    {
      code: "ECE",
      name: "Electronics and Communication Engineering",
    },
    {
      code: "ME",
      name: "Mechanical Engineering",
    },
  ]);

  // Buildings
  await db.insert(buildings).values([
    {
      code: "38",
      name: "Block 38",
      location: "LPU Main Campus",
      latitude: "31.2534",
      longitude: "75.7050",
    },
    {
      code: "37",
      name: "Block 37",
      location: "LPU Main Campus",
      latitude: "31.2538",
      longitude: "75.7045",
    },
    {
      code: "32",
      name: "Block 32",
      location: "LPU Main Campus",
      latitude: "31.2542",
      longitude: "75.7055",
    },
  ]);

  // Floors
  await db.insert(floors).values([
    {
      buildingId: 1,
      floorNumber: 0,
      label: "Ground Floor",
    },
    {
      buildingId: 1,
      floorNumber: 1,
      label: "First Floor",
    },
    {
      buildingId: 1,
      floorNumber: 2,
      label: "Second Floor",
    },
    {
      buildingId: 2,
      floorNumber: 0,
      label: "Ground Floor",
    },
    {
      buildingId: 2,
      floorNumber: 1,
      label: "First Floor",
    },
    {
      buildingId: 3,
      floorNumber: 0,
      label: "Ground Floor",
    },
    {
      buildingId: 3,
      floorNumber: 1,
      label: "First Floor",
    },
  ]);

  // Facilities
  await db.insert(facilities).values([
    {
      code: "PROJECTOR",
      name: "Projector",
    },
    {
      code: "AC",
      name: "Air Conditioning",
    },
    {
      code: "WIFI",
      name: "Wi-Fi",
    },
    {
      code: "LAB",
      name: "Computer Lab",
    },
  ]);

  // Classrooms
  await db.insert(classrooms).values([
    {
      roomCode: "38-101",
      buildingId: 1,
      floorId: 2,
      roomNumber: "101",
      capacity: 60,
      facilities: "Projector, AC, Wi-Fi",
      notes: "Standard classroom",
    },
    {
      roomCode: "38-102",
      buildingId: 1,
      floorId: 2,
      roomNumber: "102",
      capacity: 40,
      facilities: "Projector, AC, Wi-Fi",
      notes: "Standard classroom",
    },
    {
      roomCode: "38-201",
      buildingId: 1,
      floorId: 3,
      roomNumber: "201",
      capacity: 80,
      facilities: "Projector, AC, Wi-Fi",
      notes: "Large classroom",
    },
    {
      roomCode: "37-101",
      buildingId: 2,
      floorId: 4,
      roomNumber: "101",
      capacity: 50,
      facilities: "Projector, Wi-Fi",
      notes: "Standard classroom",
    },
    {
      roomCode: "37-201",
      buildingId: 2,
      floorId: 5,
      roomNumber: "201",
      capacity: 35,
      facilities: "Projector, AC, Wi-Fi",
      notes: "Small classroom",
    },
    {
      roomCode: "32-101",
      buildingId: 3,
      floorId: 6,
      roomNumber: "101",
      capacity: 30,
      facilities: "Computers, AC, Wi-Fi",
      notes: "Computer laboratory",
    },
  ]);

  // Cabins
  await db.insert(cabins).values([
    {
      buildingId: 1,
      floorId: 2,
      cabinNumber: "C-101",
    },
    {
      buildingId: 1,
      floorId: 2,
      cabinNumber: "C-102",
    },
    {
      buildingId: 2,
      floorId: 4,
      cabinNumber: "C-103",
    },
  ]);

  // Faculty
  await db.insert(faculty).values([
    {
      facultyCode: "FAC001",
      name: "Dr. Rahul Sharma",
      email: "rahul.sharma@lpu.co.in",
      departmentId: 1,
      cabinId: 1,
      expertise: "Artificial Intelligence and Machine Learning",
    },
    {
      facultyCode: "FAC002",
      name: "Dr. Priya Singh",
      email: "priya.singh@lpu.co.in",
      departmentId: 1,
      cabinId: 2,
      expertise: "Database Systems",
    },
    {
      facultyCode: "FAC003",
      name: "Dr. Amit Kumar",
      email: "amit.kumar@lpu.co.in",
      departmentId: 2,
      cabinId: 3,
      expertise: "Embedded Systems",
    },
  ]);

  // Courses
  await db.insert(courses).values([
    {
      code: "CSE101",
      name: "Programming Fundamentals",
      credits: 4,
      departmentId: 1,
    },
    {
      code: "CSE201",
      name: "Database Management Systems",
      credits: 4,
      departmentId: 1,
    },
    {
      code: "CSE301",
      name: "Artificial Intelligence",
      credits: 4,
      departmentId: 1,
    },
    {
      code: "ECE201",
      name: "Digital Electronics",
      credits: 4,
      departmentId: 2,
    },
  ]);

  // Timetable version
  await db.insert(timetableVersions).values({
    label: "UniSpace Prototype Timetable",
    sourceFile: "prototype-seed",
    status: "published",
    validationSummary: "Prototype timetable data",
  });

  // Class schedules
  await db.insert(classSchedules).values([
    {
      versionId: 1,
      courseId: 1,
      facultyId: 1,
      classroomId: 1,
      section: "CSE-A",
      dayOfWeek: 1,
      startTime: "09:00:00",
      endTime: "10:00:00",
      status: "scheduled",
    },
    {
      versionId: 1,
      courseId: 2,
      facultyId: 2,
      classroomId: 2,
      section: "CSE-A",
      dayOfWeek: 2,
      startTime: "10:00:00",
      endTime: "11:00:00",
      status: "scheduled",
    },
    {
      versionId: 1,
      courseId: 3,
      facultyId: 1,
      classroomId: 3,
      section: "CSE-B",
      dayOfWeek: 3,
      startTime: "11:00:00",
      endTime: "12:00:00",
      status: "scheduled",
    },
    {
      versionId: 1,
      courseId: 4,
      facultyId: 3,
      classroomId: 4,
      section: "ECE-A",
      dayOfWeek: 4,
      startTime: "14:00:00",
      endTime: "15:00:00",
      status: "scheduled",
    },
  ]);

  console.log("✅ UniSpace seed completed successfully!");

  await connection.end();
}

seed().catch((error) => {
  console.error("❌ Seed failed:", error);
  process.exit(1);
});