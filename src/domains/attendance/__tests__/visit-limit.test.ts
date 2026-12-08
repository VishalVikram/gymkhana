jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/domains/communications/send-port", () => ({ getWhatsAppDirectMessaging: jest.fn() }));

import { endedVisits, firstEntriesByMember } from "../visit-limit";
import { isInsideAccessWindow } from "../access-window";

const t = (iso: string) => new Date(iso);

describe("gym visit limit", () => {
  const rows = [
    { id: "a1", memberId: "M1", checkIn: t("2026-12-08T03:00:00.000Z") },
    { id: "b1", memberId: "M2", checkIn: t("2026-12-08T03:01:00.000Z") },
    { id: "a2", memberId: "M1", checkIn: t("2026-12-08T03:05:00.000Z") },
  ];

  it("keeps only each member's first entry of the day", () => {
    expect(firstEntriesByMember(rows).map((f) => f.attendanceId)).toEqual(["a1", "b1"]);
  });

  it("ends a 2 minute visit two minutes after the first entry", () => {
    const firsts = firstEntriesByMember(rows);
    expect(endedVisits(firsts, 2, t("2026-12-08T03:01:59.000Z"), new Set())).toEqual([]);
    expect(endedVisits(firsts, 2, t("2026-12-08T03:02:00.000Z"), new Set()).map((f) => f.memberId)).toEqual(["M1"]);
    expect(endedVisits(firsts, 2, t("2026-12-08T03:03:00.000Z"), new Set()).map((f) => f.memberId)).toEqual(["M1", "M2"]);
  });

  it("skips visits already processed and does nothing when the limit is off", () => {
    const firsts = firstEntriesByMember(rows);
    expect(endedVisits(firsts, 2, t("2026-12-08T04:00:00.000Z"), new Set(["a1"])).map((f) => f.memberId)).toEqual(["M2"]);
    expect(endedVisits(firsts, 0, t("2026-12-08T04:00:00.000Z"), new Set())).toEqual([]);
  });

  it("blocks re-entry after a 2 minute limit expressed in hours", () => {
    const first = t("2026-12-08T03:00:00.000Z");
    expect(isInsideAccessWindow(first, t("2026-12-08T03:01:30.000Z"), 2 / 60)).toBe(true);
    expect(isInsideAccessWindow(first, t("2026-12-08T03:02:00.000Z"), 2 / 60)).toBe(false);
  });
});
