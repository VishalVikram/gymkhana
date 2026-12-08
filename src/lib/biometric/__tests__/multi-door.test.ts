/**
 * Two doors (one per floor) share one daily visit: the first scan at either door starts it,
 * a scan at the other door inside the window adds nothing, and when the window ends both
 * doors lose the member.
 */
type Row = { id: string; gymId: string; memberId: string; checkIn: Date; checkOut: Date | null };

const attendance: Row[] = [];
const commands: { deviceId: string; command: string }[] = [];
const bioUser = { id: "bu1", pin: 7, accessGranted: true, validUntil: null as Date | null };

jest.mock("@/lib/prisma", () => {
  const within = (r: Row, w: { gymId?: string; memberId?: unknown; checkIn?: { gte?: Date; lt?: Date }; checkOut?: unknown }) => {
    if (w.gymId && r.gymId !== w.gymId) return false;
    if (typeof w.memberId === "string" && r.memberId !== w.memberId) return false;
    if (w.memberId && typeof w.memberId === "object" && !(w.memberId as { in: string[] }).in.includes(r.memberId)) return false;
    if (w.checkIn?.gte && r.checkIn < w.checkIn.gte) return false;
    if (w.checkIn?.lt && r.checkIn >= w.checkIn.lt) return false;
    if (w.checkOut && typeof w.checkOut === "object" && "not" in (w.checkOut as object) && r.checkOut === null) return false;
    return true;
  };
  return {
    prisma: {
      biometricUser: {
        findMany: jest.fn(async (args: { select?: { Member?: unknown } }) =>
          args.select?.Member
            ? [{ ...bioUser, Member: { id: "M1", name: "Ravi", status: "ACTIVE", deletedAt: null, nextRenewalDate: null } }]
            : [{ pin: 7, memberId: "M1" }],
        ),
        update: jest.fn(async (a: { data: Partial<typeof bioUser> }) => Object.assign(bioUser, a.data)),
      },
      attendance: {
        findFirst: jest.fn(async (a: { where: Parameters<typeof within>[1] }) => attendance.find((r) => within(r, a.where)) ?? null),
        findMany: jest.fn(async (a: { where: Parameters<typeof within>[1] }) =>
          attendance.filter((r) => within(r, a.where)).map((r) => ({ memberId: r.memberId })),
        ),
        groupBy: jest.fn(async (a: { where: Parameters<typeof within>[1] }) => {
          const rows = attendance.filter((r) => within(r, a.where));
          const first = new Map<string, Date>();
          for (const r of rows) if (!first.has(r.memberId) || r.checkIn < first.get(r.memberId)!) first.set(r.memberId, r.checkIn);
          return [...first].map(([memberId, checkIn]) => ({ memberId, _min: { checkIn } }));
        }),
        create: jest.fn(async (a: { data: Omit<Row, "id" | "checkOut"> }) => {
          attendance.push({ id: `a${attendance.length + 1}`, checkOut: null, ...a.data });
        }),
      },
      membership: {
        groupBy: jest.fn(async () => [{ memberId: "M1", _max: { endDate: new Date("2027-01-31T00:00:00Z") } }]),
      },
      biometricDevice: {
        findMany: jest.fn(async () => [{ id: "door-ground" }, { id: "door-first" }]),
        updateMany: jest.fn(async () => ({})),
      },
      biometricCommand: {
        createMany: jest.fn(async (a: { data: { deviceId: string; command: string }[] }) => commands.push(...a.data)),
      },
      biometricTemplate: { findMany: jest.fn(async () => []) },
      setting: {
        // 2 minute visit limit
        findUnique: jest.fn(async (a: { where: { gymId_key: { key: string } } }) =>
          a.where.gymId_key.key.startsWith("access_window_minutes:") ? { value: "2" } : null,
        ),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    },
  };
});

import type { BiometricDevice } from "@prisma/client";
import { recordPunches, syncGymAccess } from "../service";

const GYM = "11111111-1111-1111-1111-111111111111";
const device = (id: string, name: string) =>
  ({ id, gymId: GYM, name, createdAt: new Date("2026-12-01T00:00:00Z") }) as unknown as BiometricDevice;

describe("two floor doors share one visit", () => {
  beforeAll(() => jest.useFakeTimers({ now: new Date("2026-12-08T04:00:00.000Z") }));
  afterAll(() => jest.useRealTimers());

  it("counts a scan at each door as one visit and removes access from both doors when the window ends", async () => {
    // 09:30 IST scan at the ground floor door starts the visit.
    await recordPunches(device("door-ground", "Ground floor"), [{ pin: 7, time: new Date("2026-12-08T04:00:00.000Z"), raw: "" }]);
    // One minute later the member scans at the first floor door.
    await recordPunches(device("door-first", "First floor"), [{ pin: 7, time: new Date("2026-12-08T04:01:00.000Z"), raw: "" }]);
    expect(attendance).toHaveLength(1);

    // Inside the 2 minute window nothing is removed.
    jest.setSystemTime(new Date("2026-12-08T04:01:30.000Z"));
    await syncGymAccess(GYM);
    expect(commands).toHaveLength(0);

    // After it, both doors get a delete-user command for the member.
    jest.setSystemTime(new Date("2026-12-08T04:02:00.000Z"));
    await syncGymAccess(GYM);
    expect(commands.map((c) => c.deviceId).sort()).toEqual(["door-first", "door-ground"]);
    expect(bioUser.accessGranted).toBe(false);
  });
});
