import {
  accessWindowEnd,
  accessWindowEndedMessage,
  istDayStart,
  isInsideAccessWindow,
} from "../access-window";

// 2026-12-04 06:30 IST = 2026-12-04 01:00 UTC
const sixThirtyIst = new Date("2026-12-04T01:00:00.000Z");

describe("access window", () => {
  it("ends two hours after the first entry", () => {
    expect(accessWindowEnd(sixThirtyIst).toISOString()).toBe("2026-12-04T03:00:00.000Z");
  });

  it("allows entry when there is no entry yet today", () => {
    expect(isInsideAccessWindow(null, sixThirtyIst)).toBe(true);
  });

  it("allows re-entry inside the window", () => {
    const now = new Date(sixThirtyIst.getTime() + 119 * 60 * 1000);
    expect(isInsideAccessWindow(sixThirtyIst, now)).toBe(true);
  });

  it("refuses entry once the window has ended", () => {
    const now = new Date(sixThirtyIst.getTime() + 120 * 60 * 1000);
    expect(isInsideAccessWindow(sixThirtyIst, now)).toBe(false);
  });

  it("never refuses when the rule is switched off", () => {
    const now = new Date(sixThirtyIst.getTime() + 600 * 60 * 1000);
    expect(isInsideAccessWindow(sixThirtyIst, now, 0)).toBe(true);
  });

  it("respects a custom window length", () => {
    const now = new Date(sixThirtyIst.getTime() + 150 * 60 * 1000);
    expect(isInsideAccessWindow(sixThirtyIst, now, 3)).toBe(true);
  });

  it("starts the IST day at 00:00 IST, which is 18:30 UTC the day before", () => {
    expect(istDayStart(sixThirtyIst).toISOString()).toBe("2026-12-03T18:30:00.000Z");
    const justBeforeMidnightIst = new Date("2026-12-04T18:29:00.000Z");
    expect(istDayStart(justBeforeMidnightIst).toISOString()).toBe("2026-12-03T18:30:00.000Z");
    const justAfterMidnightIst = new Date("2026-12-04T18:31:00.000Z");
    expect(istDayStart(justAfterMidnightIst).toISOString()).toBe("2026-12-04T18:30:00.000Z");
  });

  it("tells staff when entry reopens", () => {
    expect(accessWindowEndedMessage(sixThirtyIst)).toContain("8:30");
    expect(accessWindowEndedMessage(sixThirtyIst)).toContain("tomorrow");
  });
});

describe("alreadyCheckedOutMessage", () => {
  it("tells the member entry opens tomorrow", () => {
    const { alreadyCheckedOutMessage } = require("../access-window");
    expect(alreadyCheckedOutMessage()).toContain("Entry opens again tomorrow");
  });
});
