import { buildPtSummary, countVisitDays, inclusiveDays, ptStatus } from "../pt-attendance";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("PT attendance", () => {
  const start = d("2026-11-23");
  const end = d("2026-12-22");

  it("counts a 1-month PT plan as 30 days, both ends included", () => {
    expect(inclusiveDays(start, end)).toBe(30);
  });

  it("counts one visit per day, even with several check-ins", () => {
    const checkIns = [
      new Date("2026-11-24T01:00:00Z"), // 06:30 IST, 24 Nov
      new Date("2026-11-24T11:00:00Z"), // 16:30 IST, 24 Nov
      new Date("2026-11-25T01:00:00Z"), // 25 Nov
    ];
    expect(countVisitDays(checkIns, start, end)).toBe(2);
  });

  it("ignores visits outside the PT period", () => {
    const checkIns = [new Date("2026-11-20T01:00:00Z"), new Date("2026-12-30T01:00:00Z")];
    expect(countVisitDays(checkIns, start, end)).toBe(0);
  });

  it("counts a late-night IST check-in on the IST day, not the UTC day", () => {
    // 23:30 IST on 22 Dec = 18:00 UTC on 22 Dec; 00:30 IST on 23 Dec = 19:00 UTC on 22 Dec
    expect(countVisitDays([new Date("2026-12-22T18:00:00Z")], start, end)).toBe(1);
    expect(countVisitDays([new Date("2026-12-22T19:00:00Z")], start, end)).toBe(0);
  });

  it("reports status from today's date", () => {
    expect(ptStatus(start, end, d("2026-11-01"))).toBe("UPCOMING");
    expect(ptStatus(start, end, d("2026-12-04"))).toBe("ACTIVE");
    expect(ptStatus(start, end, d("2026-12-23"))).toBe("ENDED");
  });

  it("builds the summary staff see", () => {
    const summary = buildPtSummary({
      id: "m1",
      memberId: "MEM-611",
      memberName: "Test Member",
      phone: "9000000011",
      planName: "PT Monthly",
      startDate: start,
      endDate: end,
      checkIns: [new Date("2026-11-24T01:00:00Z"), new Date("2026-12-02T01:00:00Z")],
      today: d("2026-12-04"),
    });
    expect(summary).toMatchObject({
      status: "ACTIVE",
      totalDays: 30,
      attendedDays: 2,
      remainingDays: 28,
      daysLeft: 18,
      startDate: "2026-11-23",
      endDate: "2026-12-22",
    });
    expect(summary.lastVisit).toBe("2026-12-02T01:00:00.000Z");
  });
});
