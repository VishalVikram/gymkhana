jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/domains/communications/send-port", () => ({ getWhatsAppDirectMessaging: jest.fn() }));

import {
  cardEndDate,
  createWorkoutCardSchema,
  formatWorkoutCardMessage,
  isCardDue,
  istWeekStart,
  summarizeMemberCards,
  todaysSection,
} from "../workout-cards";

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("istWeekStart", () => {
  it("returns Monday 00:00 IST for any day in that week", () => {
    // Monday 2026-11-30 00:00 IST = 2026-11-29T18:30:00Z
    const monday = "2026-11-29T18:30:00.000Z";
    expect(istWeekStart(new Date("2026-12-04T10:00:00Z")).toISOString()).toBe(monday); // Friday
    expect(istWeekStart(new Date("2026-11-30T01:00:00Z")).toISOString()).toBe(monday); // Monday 06:30 IST
    expect(istWeekStart(new Date("2026-12-06T17:00:00Z")).toISOString()).toBe(monday); // Sunday 22:30 IST
  });

  it("starts a new week at Monday 00:00 IST", () => {
    expect(istWeekStart(new Date("2026-12-06T18:30:00Z")).toISOString()).toBe("2026-12-06T18:30:00.000Z");
  });
});

describe("cardEndDate", () => {
  it("makes a weekly card last 7 days", () => {
    expect(cardEndDate(d("2026-12-01"), "WEEKLY").toISOString().slice(0, 10)).toBe("2026-12-07");
  });
  it("makes a monthly card last until the day before the same date next month", () => {
    expect(cardEndDate(d("2026-12-01"), "MONTHLY").toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(cardEndDate(d("2026-12-15"), "MONTHLY").toISOString().slice(0, 10)).toBe("2027-01-14");
  });
});

describe("isCardDue", () => {
  const now = new Date("2026-12-04T00:00:00Z"); // Friday 05:30 IST
  const active = { startDate: d("2026-11-23"), endDate: d("2026-12-22") };

  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(now);
  });
  afterAll(() => jest.useRealTimers());

  it("is due when never sent", () => {
    expect(isCardDue({ ...active, lastSentAt: null }, now)).toBe(true);
  });
  it("is not due when already sent this week", () => {
    expect(isCardDue({ ...active, lastSentAt: new Date("2026-12-01T01:00:00Z") }, now)).toBe(false);
  });
  it("is due when last sent before this week's Monday", () => {
    expect(isCardDue({ ...active, lastSentAt: new Date("2026-11-27T01:00:00Z") }, now)).toBe(true);
  });
  it("is not due outside its dates", () => {
    expect(isCardDue({ startDate: d("2026-12-10"), endDate: d("2026-12-31"), lastSentAt: null }, now)).toBe(false);
    expect(isCardDue({ startDate: d("2026-10-01"), endDate: d("2026-10-31"), lastSentAt: null }, now)).toBe(false);
  });
});

describe("formatWorkoutCardMessage", () => {
  it("writes a readable message with the trainer and gym name", () => {
    const text = formatWorkoutCardMessage({
      gymName: "Bhoomi Fitness",
      memberName: "Ravi",
      title: "Week 1 push and pull",
      startDate: d("2026-12-01"),
      endDate: d("2026-12-07"),
      content: "Mon: Chest\nBench press 4x10",
      trainerName: "Tilak",
    });
    expect(text).toContain("Hi Ravi");
    expect(text).toContain("*Week 1 push and pull*");
    expect(text).toContain("1 Dec to 7 Dec");
    expect(text).toContain("Bench press 4x10");
    expect(text).toContain("Your trainer: Tilak");
    expect(text.endsWith("Bhoomi Fitness")).toBe(true);
  });
});

describe("createWorkoutCardSchema", () => {
  const valid = {
    memberIds: ["MEM-1"],
    title: "Week 1",
    period: "WEEKLY",
    startDate: "2026-12-01",
    content: "Mon: Chest",
  };
  it("accepts a valid card and null trainer", () => {
    expect(createWorkoutCardSchema.safeParse({ ...valid, trainerName: null }).success).toBe(true);
  });
  it("rejects an empty member list and empty content", () => {
    expect(createWorkoutCardSchema.safeParse({ ...valid, memberIds: [] }).success).toBe(false);
    expect(createWorkoutCardSchema.safeParse({ ...valid, content: "  " }).success).toBe(false);
  });
});

describe("daily cards", () => {
  const now = new Date("2026-12-04T00:00:00Z"); // Friday 05:30 IST
  const active = { startDate: d("2026-11-23"), endDate: d("2026-12-22") };
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(now);
  });
  afterAll(() => jest.useRealTimers());

  it("is due again each day", () => {
    const yesterday = new Date("2026-12-03T01:00:00Z");
    expect(isCardDue({ ...active, frequency: "DAILY", lastSentAt: yesterday }, now)).toBe(true);
    expect(isCardDue({ ...active, frequency: "WEEKLY", lastSentAt: yesterday }, now)).toBe(false);
  });
  it("is not due twice on the same day", () => {
    expect(isCardDue({ ...active, frequency: "DAILY", lastSentAt: new Date("2026-12-03T23:30:00Z") }, now)).toBe(false);
  });
  it("sends only today's section when the card is written by day", () => {
    const content = "Mon: Chest\nBench 4x10\n\nFri: Legs\nSquat 4x8\n\nSat: Rest";
    expect(todaysSection(content, now)).toBe("Fri: Legs\nSquat 4x8");
  });
  it("falls back to the whole card when no day matches", () => {
    expect(todaysSection("Full body\nSquat", now)).toBe("Full body\nSquat");
  });
});

describe("summarizeMemberCards", () => {
  const now = new Date("2026-12-04T00:00:00Z"); // Friday 05:30 IST
  const member = { id: "M1", name: "Ravi", phone: "9999999999" };
  beforeAll(() => {
    jest.useFakeTimers().setSystemTime(now);
  });
  afterAll(() => jest.useRealTimers());
  const card = (start: string, end: string, lastSentAt: string | null, frequency: "DAILY" | "WEEKLY" = "WEEKLY") => ({
    startDate: d(start),
    endDate: d(end),
    lastSentAt: lastSentAt ? new Date(lastSentAt) : null,
    frequency,
  });

  it("flags a member who never had a card", () => {
    expect(summarizeMemberCards(member, [], now).state).toBe("NO_CARD");
  });
  it("flags NOT_UPDATED when the last card ended and nothing is coming", () => {
    const s = summarizeMemberCards(member, [card("2026-11-01", "2026-11-30", "2026-11-23T01:00:00Z")], now);
    expect(s.state).toBe("NOT_UPDATED");
    expect(s.updatedTill).toBe("2026-11-30");
  });
  it("is OK when a card starts later", () => {
    expect(summarizeMemberCards(member, [card("2026-12-10", "2026-12-16", null)], now).state).toBe("OK");
  });
  it("flags NOT_SENT when an active card was not sent this week", () => {
    expect(summarizeMemberCards(member, [card("2026-11-23", "2026-12-22", "2026-11-27T01:00:00Z")], now).state).toBe("NOT_SENT");
  });
  it("is OK when an active card was sent this week", () => {
    const s = summarizeMemberCards(member, [card("2026-11-23", "2026-12-22", "2026-12-01T01:00:00Z")], now);
    expect(s.state).toBe("OK");
    expect(s.updatedTill).toBe("2026-12-22");
  });
});

describe("cardEndDateFor", () => {
  const { cardEndDateFor } = jest.requireActual("../workout-cards") as typeof import("../workout-cards");

  it("ends a 1 day card on its start date", () => {
    expect(cardEndDateFor(d("2026-12-07"), "WEEKLY" as never, 1).toISOString().slice(0, 10)).toBe("2026-12-07");
  });

  it("ends a 14 day card 13 days after the start", () => {
    expect(cardEndDateFor(d("2026-12-07"), "WEEKLY" as never, 14).toISOString().slice(0, 10)).toBe("2026-12-20");
  });

  it("falls back to the period when no duration is given", () => {
    expect(cardEndDateFor(d("2026-12-07"), "WEEKLY" as never).toISOString().slice(0, 10)).toBe("2026-12-13");
  });
});
