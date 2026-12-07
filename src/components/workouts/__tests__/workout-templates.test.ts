import { WORKOUT_TEMPLATES } from "../workout-templates";

describe("WORKOUT_TEMPLATES", () => {
  it("offers a 1 day, 1 week and 2 week template", () => {
    expect(WORKOUT_TEMPLATES.map((t) => t.durationDays)).toEqual([1, 7, 14]);
  });

  it("keeps every template within the card size limit", () => {
    for (const t of WORKOUT_TEMPLATES) expect(t.content.length).toBeLessThanOrEqual(3200);
  });

  it("writes the week templates as day by day blocks", () => {
    const week = WORKOUT_TEMPLATES.find((t) => t.durationDays === 7)!;
    for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
      expect(week.content).toContain(`${day}:`);
    }
    const two = WORKOUT_TEMPLATES.find((t) => t.durationDays === 14)!;
    expect(two.content).toContain("WEEK 1");
    expect(two.content).toContain("WEEK 2");
  });
});
