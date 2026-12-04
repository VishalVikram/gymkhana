export type CardState = "OK" | "NOT_UPDATED" | "NOT_SENT" | "NO_CARD";

export type MemberCardSummary = {
  memberId: string;
  name: string;
  phone: string;
  updatedTill: string | null;
  lastSentAt: string | null;
  cardCount: number;
  state: CardState;
};

export const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
