/**
 * Daily gym access window.
 *
 * A member's first entry of the IST day opens a window (default 2 hours). Inside it they can
 * leave and come back. After it ends they cannot enter again until the next IST day.
 * Pure functions only, so the rule is easy to test and the same for QR and door scans.
 */

export const DEFAULT_ACCESS_WINDOW_HOURS = 2;

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** Start of the IST calendar day that contains `t`, as a real instant. */
export function istDayStart(t: Date): Date {
  const shifted = t.getTime() + IST_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}

/** When the window ends for a member whose first entry of the day was at `firstEntry`. */
export function accessWindowEnd(
  firstEntry: Date,
  hours: number = DEFAULT_ACCESS_WINDOW_HOURS,
): Date {
  return new Date(firstEntry.getTime() + hours * HOUR_MS);
}

/**
 * True when the member may enter at `now`.
 * No entry yet today, or the rule is off (hours <= 0), means they may enter.
 */
export function isInsideAccessWindow(
  firstEntryToday: Date | null,
  now: Date,
  hours: number = DEFAULT_ACCESS_WINDOW_HOURS,
): boolean {
  if (hours <= 0) return true;
  if (!firstEntryToday) return true;
  return now.getTime() < accessWindowEnd(firstEntryToday, hours).getTime();
}

/** Message shown to staff or on the device screen when entry is refused. */
export function accessWindowEndedMessage(
  firstEntryToday: Date,
  hours: number = DEFAULT_ACCESS_WINDOW_HOURS,
): string {
  const end = accessWindowEnd(firstEntryToday, hours);
  const time = end.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `Access window ended at ${time}. Entry opens again tomorrow.`;
}

/** Shown when a member who already left today tries to enter again. */
export function alreadyCheckedOutMessage(): string {
  return "Already checked out today. Entry opens again tomorrow.";
}
