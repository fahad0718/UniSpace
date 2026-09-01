# UniSpace Prototype

**UniSpace – Intelligent Campus Resource Discovery & Navigation Platform** is an interactive prototype for discovering campus rooms, faculty, timetables, and academic services in one place.

## What to demonstrate

Open the dashboard and show the Overview page first. The prototype includes a next-class card, campus summary metrics, a room finder, faculty finder, service directory, personal timetable, timetable-confidence messaging, and issue reporting. The room finder supports duration, capacity, building, and facility filters. The prototype intentionally labels availability as **Scheduled free** or **Scheduled occupied** because timetable data does not guarantee physical occupancy.

## Run locally

Use Node.js 20 or newer and pnpm. From the project directory, run:

```bash
pnpm install
pnpm dev
```

Then open `http://localhost:3000` in a browser. The prototype has a fallback timetable and representative campus data, so the main demonstration works even when no database session is connected.

## Validation

The project includes Vitest tests for timetable overlap and confidence-aware availability logic, plus the existing authentication logout test. Run:

```bash
pnpm check
pnpm test
pnpm build
```

## Technical note

This prototype is packaged inside the managed full-stack scaffold, which provides React, Tailwind CSS, Express, tRPC, Manus OAuth, and Drizzle SQL integration. The domain model has been expanded for departments, buildings, floors, classrooms, facilities, faculty, cabins, students, courses, timetable versions, schedules, services, and reports. Database-backed ingestion, migrations, and full administrative workflows are the next production stage.
