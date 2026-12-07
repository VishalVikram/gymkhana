jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/domains/communications/send-port", () => ({ getWhatsAppDirectMessaging: jest.fn() }));

import { receiptMessage, renewalMessage, waLink } from "../whatsapp-queue";

describe("waLink", () => {
  it("builds an Indian wa.me link from a 10 digit number", () => {
    expect(waLink("98765 43210", "Hi there")).toBe("https://wa.me/919876543210?text=Hi%20there");
  });

  it("drops a 91 or 0 prefix and punctuation", () => {
    expect(waLink("+91-98765-43210", "x")).toBe("https://wa.me/919876543210?text=x");
    expect(waLink("098765 43210", "x")).toBe("https://wa.me/919876543210?text=x");
  });

  it("returns null when there are fewer than 10 digits", () => {
    expect(waLink("12345", "x")).toBeNull();
  });

  it("encodes line breaks and symbols in the message", () => {
    expect(waLink("9876543210", "a\nb & c")).toContain("a%0Ab%20%26%20c");
  });
});

describe("renewalMessage", () => {
  const base = { gymName: "Bhoomi Fitness", memberName: "Asha", renewalDate: new Date("2026-12-12T00:00:00Z") };

  it("says when the membership expires", () => {
    expect(renewalMessage({ ...base, daysLeft: 5 })).toContain("expires on 12 Dec");
  });

  it("says today when it expires today", () => {
    expect(renewalMessage({ ...base, daysLeft: 0 })).toContain("expires today");
  });

  it("says expired when it is past", () => {
    expect(renewalMessage({ ...base, daysLeft: -2 })).toContain("expired on 12 Dec");
  });
});

describe("receiptMessage", () => {
  const base = {
    gymName: "Bhoomi Fitness",
    memberName: "Asha",
    billNumber: "B-101",
    date: new Date("2026-12-05T00:00:00Z"),
  };

  it("includes the amount when shown", () => {
    expect(receiptMessage({ ...base, paidAmount: 1500 })).toContain("Rs 1500");
  });

  it("leaves the amount out when the bill hides it", () => {
    expect(receiptMessage({ ...base, paidAmount: null })).not.toContain("Rs");
  });
});
