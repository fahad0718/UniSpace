import { describe, expect, it } from "vitest";
import { overlaps, scheduledStatus, toMinutes } from "./availability";

describe("UniSpace availability engine", () => {
  it("converts timetable times to comparable minutes", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toMinutes("14:05")).toBe(845);
  });

  it("detects only intersecting requested windows", () => {
    expect(overlaps("10:00", "11:00", 600, 60)).toBe(true);
    expect(overlaps("10:00", "11:00", 660, 60)).toBe(false);
  });

  it("returns a confidence-aware scheduled status without claiming physical certainty", () => {
    expect(scheduledStatus([{ start: "10:00", end: "11:00" }], 615, 30)).toEqual({ status: "Scheduled occupied", nextAvailable: "11:00", confidence: "Timetable-based" });
    expect(scheduledStatus([], 615, 30)).toEqual({ status: "Scheduled free", nextAvailable: "Now", confidence: "Timetable-based" });
  });
});
