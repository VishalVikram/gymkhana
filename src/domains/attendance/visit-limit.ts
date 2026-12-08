/**
 * Gym visit limit: a member's first entry of the IST day starts a timer (the access window).
 * When it runs out we close the visit, block re-entry until the next IST day, send the member's
 * workout card, and record a VisitLimitEvent so the admin dashboard can show what happened.
 *
 * Nothing runs at the exact second a visit ends. processEndedVisits() catches up whenever it is
 * called: by the door device poll, by a refused check-in, and by the admin dashboard feed.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { todayIST } from "@/lib/date-only";
import { createLogger } from "@/lib/logger";
import { sendWorkoutCard } from "@/domains/fitness/workout-cards";
import { istDayStart } from "./access-window";
import { getAccessWindowMinutes, getSendCardOnVisitEnd } from "./access-window-settings";

const logger = createLogger("visit-limit");
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** Upper bound per call, so a dashboard poll never turns into a long request. */
const MAX_PER_RUN = 25;

export type FirstEntry = { attendanceId: string; memberId: string; checkIn: Date };

/** First entry per member from rows sorted by check-in time, oldest first. */
export function firstEntriesByMember(rows: { id: string; memberId: string; checkIn: Date }[]): FirstEntry[] {
  const seen = new Map<string, FirstEntry>();
  for (const r of rows) {
    if (!seen.has(r.memberId)) seen.set(r.memberId, { attendanceId: r.id, memberId: r.memberId, checkIn: r.checkIn });
  }
  return [...seen.values()];
}

/** First entries whose limit has run out at `now` and have no event yet. */
export function endedVisits(
  firsts: FirstEntry[],
  minutes: number,
  now: Date,
  alreadyProcessed: Set<string>,
): FirstEntry[] {
  if (minutes <= 0) return [];
  return firsts.filter(
    (f) => !alreadyProcessed.has(f.attendanceId) && f.checkIn.getTime() + minutes * MINUTE_MS <= now.getTime(),
  );
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export type ProcessResult = { processed: number; cardsSent: number };

export async function processEndedVisits(gymId: string, now: Date = new Date()): Promise<ProcessResult> {
  const minutes = await getAccessWindowMinutes(gymId);
  if (minutes <= 0) return { processed: 0, cardsSent: 0 };

  const dayStart = istDayStart(now);
  const rows = await prisma.attendance.findMany({
    where: { gymId, checkIn: { gte: dayStart, lte: new Date(now.getTime() - minutes * MINUTE_MS) } },
    orderBy: { checkIn: "asc" },
    select: { id: true, memberId: true, checkIn: true },
  });
  const firsts = firstEntriesByMember(rows);
  if (firsts.length === 0) return { processed: 0, cardsSent: 0 };

  const done = await prisma.visitLimitEvent.findMany({
    where: { attendanceId: { in: firsts.map((f) => f.attendanceId) } },
    select: { attendanceId: true },
  });
  const due = endedVisits(firsts, minutes, now, new Set(done.map((d) => d.attendanceId))).slice(0, MAX_PER_RUN);
  if (due.length === 0) return { processed: 0, cardsSent: 0 };

  const sendCard = await getSendCardOnVisitEnd(gymId);
  const today = todayIST();
  const blockedUntil = new Date(dayStart.getTime() + DAY_MS);
  let processed = 0;
  let cardsSent = 0;

  for (const visit of due) {
    const endedAt = new Date(visit.checkIn.getTime() + minutes * MINUTE_MS);
    let eventId: string;
    try {
      // Creating the row first acts as a lock: a second caller hits the unique attendanceId and skips.
      const event = await prisma.visitLimitEvent.create({
        data: {
          gymId,
          memberId: visit.memberId,
          attendanceId: visit.attendanceId,
          firstEntryAt: visit.checkIn,
          endedAt,
          blockedUntil,
          cardStatus: sendCard ? "PENDING" : "OFF",
        },
        select: { id: true },
      });
      eventId = event.id;
    } catch (e) {
      if (isUniqueViolation(e)) continue;
      throw e;
    }
    processed++;

    // Close any open visit at the moment the limit ran out.
    await prisma.attendance.updateMany({
      where: { gymId, memberId: visit.memberId, checkIn: { gte: dayStart }, checkOut: null },
      data: { checkOut: endedAt },
    });

    if (!sendCard) continue;
    const card = await prisma.workoutCard.findFirst({
      where: { gymId, memberId: visit.memberId, startDate: { lte: today }, endDate: { gte: today } },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (!card) {
      await prisma.visitLimitEvent.update({ where: { id: eventId }, data: { cardStatus: "NO_CARD" } });
      continue;
    }
    try {
      const result = await sendWorkoutCard(gymId, card.id, now, "today");
      await prisma.visitLimitEvent.update({
        where: { id: eventId },
        data: result.ok
          ? { cardStatus: "SENT", cardError: null }
          : { cardStatus: "FAILED", cardError: result.error.slice(0, 300) },
      });
      if (result.ok) cardsSent++;
    } catch (e) {
      logger.error("Workout card send on visit end failed", e as Error);
      await prisma.visitLimitEvent.update({
        where: { id: eventId },
        data: { cardStatus: "FAILED", cardError: (e instanceof Error ? e.message : "Send failed").slice(0, 300) },
      });
    }
  }
  return { processed, cardsSent };
}

/** Same as processEndedVisits, but never throws. Returns how many visits it ended (0 on error). */
export async function processEndedVisitsSafe(gymId: string, now: Date = new Date()): Promise<number> {
  try {
    return (await processEndedVisits(gymId, now)).processed;
  } catch (e) {
    logger.error("processEndedVisits failed", e as Error);
    return 0;
  }
}

export type VisitRow = {
  memberId: string;
  memberName: string;
  firstEntryAt: string;
  limitEndsAt: string;
  state: "IN_LIMIT" | "ENDED";
  blockedUntil: string | null;
  cardStatus: string | null;
  cardError: string | null;
};

/** Today's visits for the admin dashboard: who is inside their limit, whose limit ended, and the card outcome. */
export async function getTodayVisits(gymId: string, now: Date = new Date()): Promise<{ minutes: number; visits: VisitRow[] }> {
  const minutes = await getAccessWindowMinutes(gymId);
  const dayStart = istDayStart(now);
  const [rows, events] = await Promise.all([
    prisma.attendance.findMany({
      where: { gymId, checkIn: { gte: dayStart } },
      orderBy: { checkIn: "asc" },
      select: { id: true, memberId: true, checkIn: true, Member: { select: { name: true } } },
    }),
    prisma.visitLimitEvent.findMany({ where: { gymId, firstEntryAt: { gte: dayStart } } }),
  ]);
  const names = new Map(rows.map((r) => [r.memberId, r.Member.name]));
  const eventByAttendance = new Map(events.map((e) => [e.attendanceId, e]));
  const visits = firstEntriesByMember(rows).map((f): VisitRow => {
    const ev = eventByAttendance.get(f.attendanceId);
    const limitEndsAt = new Date(f.checkIn.getTime() + minutes * MINUTE_MS);
    return {
      memberId: f.memberId,
      memberName: names.get(f.memberId) ?? "Member",
      firstEntryAt: f.checkIn.toISOString(),
      limitEndsAt: limitEndsAt.toISOString(),
      state: ev ? "ENDED" : "IN_LIMIT",
      blockedUntil: ev ? ev.blockedUntil.toISOString() : null,
      cardStatus: ev?.cardStatus ?? null,
      cardError: ev?.cardError ?? null,
    };
  });
  // Newest activity first: ended visits by end time, then members still inside.
  visits.sort((a, b) => b.firstEntryAt.localeCompare(a.firstEntryAt));
  return { minutes, visits };
}
