export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function overlaps(
  start: string,
  end: string,
  requestedStart: number,
  duration: number,
): boolean {
  const slotStart = toMinutes(start);
  const slotEnd = toMinutes(end);
  return slotStart < requestedStart + duration && slotEnd > requestedStart;
}

export function scheduledStatus(
  slots: Array<{ start: string; end: string }>,
  requestedStart: number,
  duration: number,
) {
  const occupied = slots
    .filter(slot => overlaps(slot.start, slot.end, requestedStart, duration))
    .sort((a, b) => toMinutes(b.end) - toMinutes(a.end))[0];

  return occupied
    ? {
        status: "Scheduled occupied" as const,
        nextAvailable: occupied.end,
        confidence: "Timetable-based" as const,
      }
    : {
        status: "Scheduled free" as const,
        nextAvailable: "Now",
        confidence: "Timetable-based" as const,
      };
}
