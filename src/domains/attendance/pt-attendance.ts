/**
 * PT attendance: for every member on a PT plan, how many days they came during the plan period.
 * A day counts when the member has a gym check-in on it (gate scan, QR or staff entry), because
 * the gym treats anyone who enters on a PT day as having trained that day.
 */
import { PlanType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDaysIST, toDateOnlyIST, todayIST } from "@/lib/date-only";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 330 * 60 * 1000;
/** Plans that ended up to this many days ago still show, so staff can see the final count. */
const SHOW_ENDED_FOR_DAYS = 30;

export type PtStatus = "ACTIVE" | "UPCOMING" | "ENDED";

export type PtSummary = {
  membershipId: string;
  memberId: string;
  memberName: string;
  phone: string;
  planName: string;
  startDate: string;
  endDate: string;
  status: PtStatus;
  /** Days in the PT period, first and last day included. */
  totalDays: number;
  /** Days with a check-in inside the period. */
  attendedDays: number;
  /** Days from today to the last day of the period, 0 once it ended. */
  daysLeft: number;
  lastVisit: string | null;
};

/** Number of calendar days between two date-only values, both ends included. */
export function inclusiveDays(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1);
}

/** Distinct IST days with a check-in between `start` and `end` (date-only, inclusive). */
export function countVisitDays(checkIns: Date[], start: Date, end: Date): number {
  const days = new Set<number>();
  for (const t of checkIns) {
    const day = toDateOnlyIST(t).getTime();
    if (day >= start.getTime() && day <= end.getTime()) days.add(day);
  }
  return days.size;
}

export function ptStatus(start: Date, end: Date, today: Date): PtStatus {
  if (today.getTime() < start.getTime()) return "UPCOMING";
  if (today.getTime() > end.getTime()) return "ENDED";
  return "ACTIVE";
}

export function buildPtSummary(input: {
  membershipId: string;
  memberId: string;
  memberName: string;
  phone: string;
  planName: string;
  startDate: Date;
  endDate: Date;
  checkIns: Date[];
  today: Date;
}): PtSummary {
  const { startDate, endDate, today, checkIns } = input;
  const inPeriod = checkIns.filter((t) => {
    const day = toDateOnlyIST(t).getTime();
    return day >= startDate.getTime() && day <= endDate.getTime();
  });
  const last = inPeriod.reduce<Date | null>((a, t) => (!a || t > a ? t : a), null);
  return {
    membershipId: input.membershipId,
    memberId: input.memberId,
    memberName: input.memberName,
    phone: input.phone,
    planName: input.planName,
    startDate: startDate.toISOString().slice(0, 10),
    endDate: endDate.toISOString().slice(0, 10),
    status: ptStatus(startDate, endDate, today),
    totalDays: inclusiveDays(startDate, endDate),
    attendedDays: countVisitDays(checkIns, startDate, endDate),
    daysLeft: Math.max(0, Math.round((endDate.getTime() - today.getTime()) / DAY_MS)),
    lastVisit: last ? last.toISOString() : null,
  };
}

const STATUS_ORDER: Record<PtStatus, number> = { ACTIVE: 0, UPCOMING: 1, ENDED: 2 };

export async function getPtAttendance(
  gymId: string,
  opts: { memberId?: string } = {},
): Promise<PtSummary[]> {
  const today = todayIST();
  const memberships = await prisma.membership.findMany({
    where: {
      gymId,
      ...(opts.memberId ? { memberId: opts.memberId } : {}),
      Plan: { planType: PlanType.PT },
      endDate: { gte: addDaysIST(today, -SHOW_ENDED_FOR_DAYS) },
      Member: { deletedAt: null },
    },
    select: {
      id: true,
      memberId: true,
      startDate: true,
      endDate: true,
      Plan: { select: { name: true } },
      Member: { select: { name: true, phone: true } },
    },
    orderBy: { endDate: "asc" },
  });
  if (memberships.length === 0) return [];

  const earliest = memberships.reduce(
    (a, m) => (m.startDate < a ? m.startDate : a),
    memberships[0].startDate,
  );
  const visits = await prisma.attendance.findMany({
    where: {
      gymId,
      memberId: { in: [...new Set(memberships.map((m) => m.memberId))] },
      // startDate is an IST calendar date held as UTC midnight; the real start of that IST day is earlier.
      checkIn: { gte: new Date(earliest.getTime() - IST_OFFSET_MS) },
    },
    select: { memberId: true, checkIn: true },
  });
  const byMember = new Map<string, Date[]>();
  for (const v of visits) {
    const list = byMember.get(v.memberId) ?? [];
    list.push(v.checkIn);
    byMember.set(v.memberId, list);
  }

  return memberships
    .map((m) =>
      buildPtSummary({
        membershipId: m.id,
        memberId: m.memberId,
        memberName: m.Member.name,
        phone: m.Member.phone,
        planName: m.Plan.name,
        startDate: m.startDate,
        endDate: m.endDate,
        checkIns: byMember.get(m.memberId) ?? [],
        today,
      }),
    )
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.endDate.localeCompare(b.endDate),
    );
}
