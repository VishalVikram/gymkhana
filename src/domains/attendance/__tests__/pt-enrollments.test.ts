jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/services/payment.service", () => ({ createPayment: jest.fn() }));

import { ptEndDate } from "../pt-enrollments";
import { buildPtSummary, inclusiveDays } from "../pt-attendance";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("ptEndDate", () => {
  it("makes a 1 month (30 day) plan end on day 30", () => {
    expect(ptEndDate(d("2026-12-01"), 30).toISOString().slice(0, 10)).toBe("2026-12-30");
  });
  it("makes a 6 month (180 day) plan span exactly 180 days", () => {
    const end = ptEndDate(d("2026-12-01"), 180);
    expect(inclusiveDays(d("2026-12-01"), end)).toBe(180);
  });
});

describe("PT add-on attendance", () => {
  it("shows 30 attended and 60 left in a 90 day plan", () => {
    const start = d("2026-12-01");
    const end = ptEndDate(start, 90);
    const checkIns = Array.from({ length: 30 }, (_, i) => new Date(start.getTime() + i * 86400000 + 3 * 3600000));
    const summary = buildPtSummary({
      id: "pt1",
      memberId: "M1",
      memberName: "Ravi",
      phone: "9999999999",
      planName: "PT 3 Months",
      startDate: start,
      endDate: end,
      checkIns,
      today: d("2026-12-30"),
    });
    expect(summary.totalDays).toBe(90);
    expect(summary.attendedDays).toBe(30);
    expect(summary.daysLeft).toBe(60);
  });
});
