/**
 * WhatsApp queue: the messages staff still have to send by hand. Each row carries a wa.me link
 * that opens WhatsApp with the member's chat and the text already typed. Staff tap Send in
 * WhatsApp, then mark the row sent here. No Meta Cloud API or template approval is involved.
 */
import { BillStatus, MemberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDaysIST, daysFromTodayIST, todayIST } from "@/lib/date-only";
import {
  formatWorkoutCardMessage,
  isCardDue,
  todaysSection,
} from "@/domains/fitness/workout-cards";
import { WorkoutCardFrequency } from "@prisma/client";
import { recordCommunicationEvent } from "@/domains/communications/communication-ledger";

export type QueueKind = "WORKOUT" | "RENEWAL" | "BILL";

export type QueueItem = {
  kind: QueueKind;
  /** WorkoutCard id, Member id (renewal) or Bill id. */
  refId: string;
  memberId: string;
  memberName: string;
  phone: string;
  message: string;
  link: string;
  detail: string;
};

/** Days either side of the renewal date that a reminder is due, and the gap between reminders. */
export const RENEWAL_WINDOW_DAYS = 7;
export const RENEWAL_REPEAT_DAYS = 3;
/** Receipts older than this are not queued. */
export const BILL_WINDOW_DAYS = 14;

/** wa.me link for an Indian number (10 digits, optional 91 or 0 prefix). Returns null if unusable. */
export function waLink(phone: string, message: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return `https://wa.me/91${digits.slice(-10)}?text=${encodeURIComponent(message)}`;
}

const shortDate = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function renewalMessage(input: {
  gymName: string;
  memberName: string;
  renewalDate: Date;
  daysLeft: number;
}): string {
  const when = shortDate(input.renewalDate);
  const body =
    input.daysLeft < 0
      ? `your membership at ${input.gymName} expired on ${when}.`
      : input.daysLeft === 0
        ? `your membership at ${input.gymName} expires today (${when}).`
        : `your membership at ${input.gymName} expires on ${when}.`;
  return `Hi ${input.memberName}, ${body} Please renew at the front desk.`;
}

export function receiptMessage(input: {
  gymName: string;
  memberName: string;
  billNumber: string;
  paidAmount: number | null;
  date: Date;
}): string {
  const amount = input.paidAmount === null ? "" : ` of Rs ${input.paidAmount}`;
  return `Hi ${input.memberName}, we received your payment${amount} on ${shortDate(input.date)} (bill ${input.billNumber}). Thank you, ${input.gymName}.`;
}

export async function getWhatsAppQueue(gymId: string, now: Date = new Date()): Promise<QueueItem[]> {
  const today = todayIST();
  const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { name: true } });
  const gymName = gym?.name ?? "";
  const items: QueueItem[] = [];

  const push = (item: Omit<QueueItem, "link"> & { link: string | null }) => {
    if (item.link) items.push({ ...item, link: item.link });
  };

  // Workout cards that are active and not yet sent this week (or today, for daily cards).
  const cards = await prisma.workoutCard.findMany({
    where: {
      gymId,
      startDate: { lte: today },
      endDate: { gte: today },
      Member: { deletedAt: null, status: MemberStatus.ACTIVE },
    },
    include: { Member: { select: { id: true, name: true, phone: true } } },
    orderBy: { createdAt: "asc" },
  });
  for (const card of cards) {
    if (!isCardDue(card, now)) continue;
    const daily = card.frequency === WorkoutCardFrequency.DAILY;
    const message = formatWorkoutCardMessage({
      gymName,
      memberName: card.Member.name,
      title: card.title,
      startDate: card.startDate,
      endDate: card.endDate,
      content: daily ? todaysSection(card.content, now) : card.content,
      trainerName: card.trainerName,
    });
    push({
      kind: "WORKOUT",
      refId: card.id,
      memberId: card.Member.id,
      memberName: card.Member.name,
      phone: card.Member.phone,
      message,
      link: waLink(card.Member.phone, message),
      detail: card.title,
    });
  }

  // Members whose renewal date is within a week either side and who have not been reminded lately.
  const members = await prisma.member.findMany({
    where: {
      gymId,
      deletedAt: null,
      status: MemberStatus.ACTIVE,
      nextRenewalDate: {
        gte: addDaysIST(today, -RENEWAL_WINDOW_DAYS),
        lte: addDaysIST(today, RENEWAL_WINDOW_DAYS),
      },
    },
    select: { id: true, name: true, phone: true, nextRenewalDate: true, lastReminderSentAt: true },
    orderBy: { nextRenewalDate: "asc" },
  });
  const repeatCutoff = now.getTime() - RENEWAL_REPEAT_DAYS * 24 * 60 * 60 * 1000;
  for (const m of members) {
    if (!m.nextRenewalDate) continue;
    if (m.lastReminderSentAt && m.lastReminderSentAt.getTime() > repeatCutoff) continue;
    const daysLeft = daysFromTodayIST(m.nextRenewalDate);
    const message = renewalMessage({
      gymName,
      memberName: m.name,
      renewalDate: m.nextRenewalDate,
      daysLeft,
    });
    push({
      kind: "RENEWAL",
      refId: m.id,
      memberId: m.id,
      memberName: m.name,
      phone: m.phone,
      message,
      link: waLink(m.phone, message),
      detail: daysLeft < 0 ? `Expired ${-daysLeft} day(s) ago` : daysLeft === 0 ? "Expires today" : `Expires in ${daysLeft} day(s)`,
    });
  }

  // Recent paid or part-paid bills whose receipt has not been sent.
  const bills = await prisma.bill.findMany({
    where: {
      gymId,
      deletedAt: null,
      billSentAt: null,
      status: { in: [BillStatus.PAID, BillStatus.PARTIAL] },
      createdAt: { gte: new Date(now.getTime() - BILL_WINDOW_DAYS * 24 * 60 * 60 * 1000) },
      Member: { deletedAt: null },
    },
    include: { Member: { select: { id: true, name: true, phone: true } } },
    orderBy: { createdAt: "asc" },
  });
  for (const bill of bills) {
    const message = receiptMessage({
      gymName,
      memberName: bill.Member.name,
      billNumber: bill.billNumber,
      paidAmount: bill.hideAmount ? null : Number(bill.paidAmount),
      date: bill.createdAt,
    });
    push({
      kind: "BILL",
      refId: bill.id,
      memberId: bill.Member.id,
      memberName: bill.Member.name,
      phone: bill.Member.phone,
      message,
      link: waLink(bill.Member.phone, message),
      detail: `Bill ${bill.billNumber}`,
    });
  }

  return items;
}

/** How long after opening WhatsApp a row can still be confirmed as sent. */
export const OPEN_CONFIRM_WINDOW_HOURS = 12;

type RowInfo = { memberId: string; phone: string };

async function findRow(gymId: string, kind: QueueKind, refId: string): Promise<RowInfo | null> {
  if (kind === "WORKOUT") {
    const card = await prisma.workoutCard.findFirst({
      where: { id: refId, gymId },
      select: { memberId: true, Member: { select: { phone: true } } },
    });
    return card ? { memberId: card.memberId, phone: card.Member.phone } : null;
  }
  if (kind === "RENEWAL") {
    const m = await prisma.member.findFirst({
      where: { id: refId, gymId, deletedAt: null },
      select: { id: true, phone: true },
    });
    return m ? { memberId: m.id, phone: m.phone } : null;
  }
  const bill = await prisma.bill.findFirst({
    where: { id: refId, gymId, deletedAt: null },
    select: { memberId: true, Member: { select: { phone: true } } },
  });
  return bill ? { memberId: bill.memberId, phone: bill.Member.phone } : null;
}

const rowFilter = (kind: QueueKind, refId: string) => [
  { metadata: { path: ["source"], equals: "whatsapp-queue" } },
  { metadata: { path: ["kind"], equals: kind } },
  { metadata: { path: ["refId"], equals: refId } },
];

/**
 * Step 1: staff tapped Open WhatsApp. WhatsApp itself cannot tell us whether the message was
 * sent, so we log who opened it and when. Confirming later needs this record.
 */
export async function recordQueueItemOpened(
  gymId: string,
  userId: string,
  kind: QueueKind,
  refId: string,
  sender: { id: string; label: string; phone: string } | null = null,
  now: Date = new Date(),
): Promise<boolean> {
  const row = await findRow(gymId, kind, refId);
  if (!row) return false;
  await prisma.messageLog.create({
    data: {
      gymId,
      memberId: row.memberId,
      phone: row.phone,
      message: `Opened in WhatsApp from the queue (${kind.toLowerCase()}), waiting for staff to confirm`,
      status: "PENDING",
      metadata: {
        source: "whatsapp-queue",
        kind,
        refId,
        openedById: userId,
        openedAt: now.toISOString(),
        ...(sender ? { senderNumberId: sender.id, senderLabel: sender.label, senderPhone: sender.phone } : {}),
      },
    },
  });
  return true;
}

const QUEUE_TEMPLATE: Record<QueueKind, string> = {
  WORKOUT: "workout_card",
  RENEWAL: "renewal_reminder",
  BILL: "bill_receipt",
};

export type ConfirmResult = "ok" | "not_found" | "not_opened";

/**
 * Step 2: staff confirm they pressed Send. Only allowed after Open WhatsApp was tapped for this
 * row in the last 12 hours. Records who confirmed. This is still a staff statement, not proof.
 */
export async function confirmQueueItemSent(
  gymId: string,
  userId: string,
  kind: QueueKind,
  refId: string,
  now: Date = new Date(),
): Promise<ConfirmResult> {
  const row = await findRow(gymId, kind, refId);
  if (!row) return "not_found";

  const opened = await prisma.messageLog.findFirst({
    where: {
      gymId,
      status: "PENDING",
      createdAt: { gte: new Date(now.getTime() - OPEN_CONFIRM_WINDOW_HOURS * 60 * 60 * 1000) },
      AND: rowFilter(kind, refId),
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, metadata: true },
  });
  if (!opened) return "not_opened";

  if (kind === "WORKOUT") {
    await prisma.workoutCard.update({ where: { id: refId }, data: { lastSentAt: now, lastSendError: null } });
  } else if (kind === "RENEWAL") {
    await prisma.member.update({ where: { id: refId }, data: { lastReminderSentAt: now } });
  } else {
    await prisma.bill.update({ where: { id: refId }, data: { billSentAt: now } });
  }

  const meta = (opened.metadata && typeof opened.metadata === "object" ? opened.metadata : {}) as Record<string, unknown>;
  await prisma.messageLog.update({
    where: { id: opened.id },
    data: {
      status: "SENT",
      sentAt: now,
      message: `Sent by hand from the WhatsApp queue (${kind.toLowerCase()}), confirmed by staff`,
      metadata: { ...meta, confirmedById: userId, confirmedAt: now.toISOString() },
    },
  });
  // The WhatsApp send log reads the communication ledger. Without this row a card showed
  // "Last sent" while the log stayed empty. provider "manual" marks it as sent by hand.
  await recordCommunicationEvent({
    gymId,
    memberId: row.memberId,
    channel: "WHATSAPP",
    templateId: QUEUE_TEMPLATE[kind],
    message: `Sent by hand from the WhatsApp queue (${kind.toLowerCase()}), confirmed by staff`,
    status: "SENT",
    provider: "manual",
    legacySource: "whatsapp-queue",
    legacyId: opened.id,
  });
  return "ok";
}
