import { prisma } from "@/lib/prisma";
import { accessWindowHoursKey } from "@/lib/gym-settings/keys";
import { DEFAULT_ACCESS_WINDOW_HOURS, istDayStart } from "./access-window";

/** Window length for a gym. Stored as a Setting; 0 turns the rule off. Defaults to 2 hours. */
export async function getAccessWindowHours(gymId: string): Promise<number> {
  const row = await prisma.setting.findUnique({
    where: { gymId_key: { gymId, key: accessWindowHoursKey(gymId) } },
    select: { value: true },
  });
  if (!row) return DEFAULT_ACCESS_WINDOW_HOURS;
  const hours = Number(row.value);
  return Number.isFinite(hours) && hours >= 0 && hours <= 24 ? hours : DEFAULT_ACCESS_WINDOW_HOURS;
}

export async function setAccessWindowHours(gymId: string, hours: number): Promise<void> {
  const key = accessWindowHoursKey(gymId);
  await prisma.setting.upsert({
    where: { gymId_key: { gymId, key } },
    create: { gymId, key, value: String(hours), description: "Daily gym access window in hours (0 = off)" },
    update: { value: String(hours) },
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
