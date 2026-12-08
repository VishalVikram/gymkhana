import { prisma } from "@/lib/prisma";
import { accessWindowHoursKey, accessWindowMinutesKey, visitEndCardKey } from "@/lib/gym-settings/keys";
import { DEFAULT_ACCESS_WINDOW_HOURS, istDayStart } from "./access-window";

/** Longest visit limit staff can set: one full day. */
export const MAX_ACCESS_WINDOW_MINUTES = 24 * 60;

async function readSetting(gymId: string, key: string): Promise<string | null> {
  const row = await prisma.setting.findUnique({
    where: { gymId_key: { gymId, key } },
    select: { value: true },
  });
  return row?.value ?? null;
}

/**
 * Visit limit for a gym in minutes. The minutes setting wins; older gyms that only have the
 * hours setting keep it. 0 turns the rule off. Defaults to 2 hours.
 */
export async function getAccessWindowMinutes(gymId: string): Promise<number> {
  const minutes = Number(await readSetting(gymId, accessWindowMinutesKey(gymId)) ?? NaN);
  if (Number.isFinite(minutes) && minutes >= 0 && minutes <= MAX_ACCESS_WINDOW_MINUTES) return minutes;
  const hoursRaw = await readSetting(gymId, accessWindowHoursKey(gymId));
  const hours = Number(hoursRaw ?? NaN);
  if (hoursRaw !== null && Number.isFinite(hours) && hours >= 0 && hours <= 24) return hours * 60;
  return DEFAULT_ACCESS_WINDOW_HOURS * 60;
}

/** Window length in hours (fractions allowed, so a 2 minute test limit works). */
export async function getAccessWindowHours(gymId: string): Promise<number> {
  return (await getAccessWindowMinutes(gymId)) / 60;
}

export async function setAccessWindowMinutes(gymId: string, minutes: number): Promise<void> {
  const key = accessWindowMinutesKey(gymId);
  const value = String(Math.max(0, Math.min(MAX_ACCESS_WINDOW_MINUTES, Math.round(minutes))));
  await prisma.setting.upsert({
    where: { gymId_key: { gymId, key } },
    create: { gymId, key, value, description: "Gym visit limit in minutes after first entry of the day (0 = off)" },
    update: { value },
  });
}

export async function setAccessWindowHours(gymId: string, hours: number): Promise<void> {
  await setAccessWindowMinutes(gymId, hours * 60);
}

export async function getSendCardOnVisitEnd(gymId: string): Promise<boolean> {
  return (await readSetting(gymId, visitEndCardKey(gymId))) !== "false";
}

export async function setSendCardOnVisitEnd(gymId: string, on: boolean): Promise<void> {
  const key = visitEndCardKey(gymId);
  await prisma.setting.upsert({
    where: { gymId_key: { gymId, key } },
    create: { gymId, key, value: String(on), description: "Send workout card when the visit limit ends" },
    update: { value: String(on) },
  });
}

/** First entry of the current IST day for a member, or null. */
export async function getFirstEntryToday(
  gymId: string,
  memberId: string,
  now: Date = new Date(),
): Promise<Date | null> {
  const first = await prisma.attendance.findFirst({
    where: { gymId, memberId, checkIn: { gte: istDayStart(now) } },
    orderBy: { checkIn: "asc" },
    select: { checkIn: true },
  });
  return first?.checkIn ?? null;
}
