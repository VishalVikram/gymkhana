jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/services/payment.service", () => ({ createPayment: jest.fn() }));

import { ptEndDate } from "../pt-enrollments";
import { buildPtSummary, inclusiveDays } from "../pt-attendance";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("ptEndDate", () => {
  it("ends a 1 month plan on the same day next month", () => {
    expect(ptEndDate(d("2026-12-10"), 30).toISOString().slice(0, 10)).toBe("2027-01-10");
  });
  it("ends a 2 month plan two months later", () => {
    expect(ptEndDate(d("2026-12-10"), 60).toISOString().slice(0, 10)).toBe("2027-02-10");
  });
  it("ends a 6 month plan six months later", () => {
    expect(ptEndDate(d("2026-12-10"), 180).toISOString().slice(0, 10)).toBe("2027-06-10");
  });
  it("uses the last day of the month when the day does not exist", () => {
    expect(ptEndDate(d("2027-01-31"), 30).toISOString().slice(0, 10)).toBe("2027-02-28");
  });
});

describe("PT add-on attendance", () => {
  it("shows days attended and days left across a 3 month plan", () => {
    const start = d("2026-12-01");
    const end = ptEndDate(start, 90);
    expect(end.toISOString().slice(0, 10)).toBe("2027-03-01");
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
    expect(summary.totalDays).toBe(inclusiveDays(start, end));
    expect(summary.attendedDays).toBe(30);
    expect(summary.daysLeft).toBe(61);
  });
});
