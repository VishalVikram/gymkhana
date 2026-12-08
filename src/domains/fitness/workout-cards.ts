/**
 * Workout cards: a trainer writes a card for a member (weekly or monthly), and the dashboard
 * sends it over WhatsApp every week while the card is active. Staff can also send it by hand.
 */
import { z } from "zod";
import { MemberStatus, WorkoutCardFrequency, WorkoutCardPeriod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { todayIST } from "@/lib/date-only";
import { getWhatsAppDirectMessaging } from "@/domains/communications/send-port";
import { recordCommunicationEvent } from "@/domains/communications/communication-ledger";
import { createLogger } from "@/lib/logger";

const logger = createLogger("workout-cards");

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** WhatsApp text messages are limited to 4096 characters; leave room for the header and footer. */
export const MAX_CARD_CHARS = 3200;

const dateString = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), "Invalid date");

export const createWorkoutCardSchema = z.object({
  memberIds: z.array(z.string().min(1)).min(1, "Pick at least one member").max(500),
  title: z.string().trim().min(1, "Title is required").max(120),
  period: z.nativeEnum(WorkoutCardPeriod),
  /** Optional exact length in days (1 day, 14 days, ...). When set it decides the end date. */
  durationDays: z.number().int().min(1).max(62).optional(),
  frequency: z.nativeEnum(WorkoutCardFrequency).default(WorkoutCardFrequency.WEEKLY),
  startDate: dateString,
  content: z.string().trim().min(1, "Write the workout").max(MAX_CARD_CHARS),
  trainerName: z.string().trim().max(80).nullish(),
});
export type CreateWorkoutCardInput = z.infer<typeof createWorkoutCardSchema>;

/** Monday 00:00 IST of the week containing `now`, as a real instant. */
export function istWeekStart(now: Date): Date {
  const shifted = now.getTime() + IST_OFFSET_MS;
  const dayIndex = Math.floor(shifted / DAY_MS);
  // 1970-01-01 was a Thursday, so (dayIndex + 3) % 7 is 0 on Monday.
  const sinceMonday = (dayIndex + 3) % 7;
  return new Date((dayIndex - sinceMonday) * DAY_MS - IST_OFFSET_MS);
}

/** Last day of the card: 7 days for a weekly card, a calendar month for a monthly one. */
export function cardEndDate(start: Date, period: WorkoutCardPeriod): Date {
  if (period === WorkoutCardPeriod.WEEKLY) return new Date(start.getTime() + 6 * DAY_MS);
  const end = new Date(start.getTime());
  end.setUTCMonth(end.getUTCMonth() + 1);
  return new Date(end.getTime() - DAY_MS);
}

/** End date for a card: an exact number of days when given, otherwise the period's own length. */
export function cardEndDateFor(start: Date, period: WorkoutCardPeriod, durationDays?: number): Date {
  if (durationDays) return new Date(start.getTime() + (durationDays - 1) * DAY_MS);
  return cardEndDate(start, period);
}

/** Start of the IST day containing `now`, as a real instant. */
function istDayStartOf(now: Date): Date {
  const shifted = now.getTime() + IST_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}

/**
 * A card is due when it is active today and has not been sent in the current period:
 * today for a daily card, this IST week (Monday start) for a weekly card.
 */
export function isCardDue(
  card: {
    startDate: Date;
    endDate: Date;
    lastSentAt: Date | null;
    frequency?: WorkoutCardFrequency;
  },
  now: Date,
): boolean {
  const today = todayIST().getTime();
  if (today < card.startDate.getTime() || today > card.endDate.getTime()) return false;
  if (!card.lastSentAt) return true;
  const since = card.frequency === WorkoutCardFrequency.DAILY ? istDayStartOf(now) : istWeekStart(now);
  return card.lastSentAt.getTime() < since.getTime();
}

const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/**
 * For daily sends: pick today's block out of a card written as day-by-day sections
 * ("Mon: Chest ..." separated by blank lines). Falls back to the whole card.
 */
export function todaysSection(content: string, now: Date): string {
  const dayIndex = new Date(now.getTime() + IST_OFFSET_MS).getUTCDay();
  const prefix = DAY_NAMES[dayIndex];
  const blocks = content.split(/\n\s*\n/);
  const match = blocks.find((b) => b.trim().toLowerCase().startsWith(prefix));
  return (match ?? content).trim();
}

const shortDate = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function formatWorkoutCardMessage(input: {
  gymName: string;
  memberName: string;
  title: string;
  startDate: Date;
  endDate: Date;
  content: string;
  trainerName?: string | null;
}): string {
  const lines = [
    `Hi ${input.memberName}, here is your workout card.`,
    "",
    `*${input.title}*`,
    `${shortDate(input.startDate)} to ${shortDate(input.endDate)}`,
    "",
    input.content.trim(),
    "",
    input.trainerName ? `Your trainer: ${input.trainerName}` : "",
    input.gymName,
  ];
  return lines.filter((l, i) => l !== "" || lines[i - 1] !== "").join("\n").trim();
}

export async function createWorkoutCards(
  gymId: string,
  createdById: string | null,
  input: CreateWorkoutCardInput,
): Promise<{ created: number }> {
  const members = await prisma.member.findMany({
    where: { gymId, id: { in: input.memberIds }, deletedAt: null },
    select: { id: true },
  });
  if (members.length === 0) return { created: 0 };

  const startDate = new Date(`${input.startDate.slice(0, 10)}T00:00:00.000Z`);
  const result = await prisma.workoutCard.createMany({
    data: members.map((m) => ({
      gymId,
      frequency: input.frequency,
      memberId: m.id,
      title: input.title,
      period: input.period,
      startDate,
      endDate: cardEndDateFor(startDate, input.period, input.durationDays),
      content: input.content,
      trainerName: input.trainerName ?? null,
      createdById,
    })),
  });
  return { created: result.count };
}

export async function listWorkoutCards(gymId: string, opts: { memberId?: string } = {}) {
  const cards = await prisma.workoutCard.findMany({
    where: { gymId, ...(opts.memberId ? { memberId: opts.memberId } : {}) },
    orderBy: [{ endDate: "desc" }, { createdAt: "desc" }],
    take: 300,
    include: { Member: { select: { name: true, phone: true } } },
  });
  const today = todayIST().getTime();
  return cards.map((c) => ({
    id: c.id,
    memberId: c.memberId,
    memberName: c.Member.name,
    phone: c.Member.phone,
    title: c.title,
    period: c.period,
    frequency: c.frequency,
    startDate: c.startDate.toISOString().slice(0, 10),
    endDate: c.endDate.toISOString().slice(0, 10),
    content: c.content,
    trainerName: c.trainerName,
    active: today >= c.startDate.getTime() && today <= c.endDate.getTime(),
    lastSentAt: c.lastSentAt ? c.lastSentAt.toISOString() : null,
    lastSendError: c.lastSendError,
  }));
}

export async function deleteWorkoutCard(gymId: string, id: string): Promise<boolean> {
  const result = await prisma.workoutCard.deleteMany({ where: { id, gymId } });
  return result.count > 0;
}

export type SendCardResult = { ok: true } | { ok: false; error: string };

/** Send one card to its member now and record the outcome on the card. */
/**
 * "today" sends only today's day of the card, "full" sends the whole card (the week or month).
 * Without a mode, the card's own setting decides.
 */
export type SendMode = "today" | "full";

export async function sendWorkoutCard(
  gymId: string,
  id: string,
  now: Date = new Date(),
  mode?: SendMode,
): Promise<SendCardResult> {
  const card = await prisma.workoutCard.findFirst({
    where: { id, gymId },
    include: {
      Member: { select: { name: true, phone: true, deletedAt: true } },
      Gym: { select: { name: true } },
    },
  });
  if (!card || card.Member.deletedAt) return { ok: false, error: "Card not found" };

  const sendToday = mode ? mode === "today" : card.frequency === WorkoutCardFrequency.DAILY;
  const message = formatWorkoutCardMessage({
    gymName: card.Gym.name,
    memberName: card.Member.name,
    title: card.title,
    startDate: card.startDate,
    endDate: card.endDate,
    content: sendToday ? todaysSection(card.content, now) : card.content,
    trainerName: card.trainerName,
  });

  let result: { success: boolean; error?: string };
  try {
    result = await getWhatsAppDirectMessaging().sendDirect({
      phoneNumber: card.Member.phone,
      message,
      gymId,
      memberId: card.memberId,
    });
  } catch (e) {
    result = { success: false, error: e instanceof Error ? e.message : "Send failed" };
  }

  await prisma.workoutCard.update({
    where: { id: card.id },
    data: result.success
      ? { lastSentAt: new Date(), lastSendError: null }
      : { lastSendError: (result.error ?? "Send failed").slice(0, 300) },
  });
  // Every attempt goes to the WhatsApp send log, so "Last sent" on a card always has a log row
  // behind it and failed attempts are visible too.
  try {
    await recordCommunicationEvent({
      gymId,
      memberId: card.memberId,
      channel: "WHATSAPP",
      templateId: "workout_card",
      message: result.success
        ? message
        : `Workout card not sent: ${(result.error ?? "Send failed").slice(0, 200)}`,
      status: result.success ? "SENT" : "FAILED",
      provider: "whatsapp_api",
    });
  } catch (e) {
    logger.error("Could not log workout card send", e as Error);
  }
  return result.success ? { ok: true } : { ok: false, error: result.error ?? "Send failed" };
}

/** Daily cron: send every active card that is due (daily cards each day, weekly cards each Monday week). */
export async function sendDueWorkoutCards(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  const today = todayIST();
  const candidates = await prisma.workoutCard.findMany({
    where: { startDate: { lte: today }, endDate: { gte: today } },
    select: { id: true, gymId: true, startDate: true, endDate: true, lastSentAt: true, frequency: true },
  });
  let sent = 0;
  let failed = 0;
  for (const card of candidates) {
    if (!isCardDue(card, now)) continue;
    const result = await sendWorkoutCard(card.gymId, card.id, now);
    if (result.ok) sent++;
    else failed++;
  }
  return { sent, failed };
}

export type CardState = "OK" | "NOT_UPDATED" | "NOT_SENT" | "NO_CARD";

export type MemberCardSummary = {
  memberId: string;
  name: string;
  phone: string;
  /** Last day covered by any card for this member. */
  updatedTill: string | null;
  lastSentAt: string | null;
  cardCount: number;
  state: CardState;
};

/** Order for the list: members who need attention first. */
const STATE_ORDER: Record<CardState, number> = { NO_CARD: 0, NOT_UPDATED: 1, NOT_SENT: 2, OK: 3 };

/**
 * Per member: how far their workout card is updated, and whether it needs attention.
 *  NO_CARD      never had a card
 *  NOT_UPDATED  no card covers today and none is coming up
 *  NOT_SENT     a card covers today but has not gone out in its current day or week
 */
export function summarizeMemberCards(
  member: { id: string; name: string; phone: string },
  cards: { startDate: Date; endDate: Date; lastSentAt: Date | null; frequency: WorkoutCardFrequency }[],
  now: Date,
): MemberCardSummary {
  const today = todayIST().getTime();
  const covering = cards.filter((c) => c.startDate.getTime() <= today && c.endDate.getTime() >= today);
  const upcoming = cards.some((c) => c.startDate.getTime() > today);
  const latestEnd = cards.reduce<Date | null>((a, c) => (!a || c.endDate > a ? c.endDate : a), null);
  const lastSent = cards.reduce<Date | null>((a, c) => (c.lastSentAt && (!a || c.lastSentAt > a) ? c.lastSentAt : a), null);

  let state: CardState = "OK";
  if (cards.length === 0) state = "NO_CARD";
  else if (covering.length === 0 && !upcoming) state = "NOT_UPDATED";
  else if (covering.length > 0 && covering.some((c) => isCardDue(c, now))) state = "NOT_SENT";

  return {
    memberId: member.id,
    name: member.name,
    phone: member.phone,
    updatedTill: latestEnd ? latestEnd.toISOString().slice(0, 10) : null,
    lastSentAt: lastSent ? lastSent.toISOString() : null,
    cardCount: cards.length,
    state,
  };
}

export async function getWorkoutCardSummary(gymId: string, now: Date = new Date()): Promise<MemberCardSummary[]> {
  const members = await prisma.member.findMany({
    where: { gymId, deletedAt: null, status: MemberStatus.ACTIVE },
    select: { id: true, name: true, phone: true },
    orderBy: { name: "asc" },
  });
  if (members.length === 0) return [];
  const cards = await prisma.workoutCard.findMany({
    where: { gymId, memberId: { in: members.map((m) => m.id) } },
    select: { memberId: true, startDate: true, endDate: true, lastSentAt: true, frequency: true },
  });
  const byMember = new Map<string, typeof cards>();
  for (const c of cards) {
    const list = byMember.get(c.memberId) ?? [];
    list.push(c);
    byMember.set(c.memberId, list);
  }
  return members
    .map((m) => summarizeMemberCards(m, byMember.get(m.id) ?? [], now))
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.name.localeCompare(b.name));
}
