jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import { normalizeIndianMobile, whatsappNumbersSchema } from "../whatsapp-numbers";

describe("normalizeIndianMobile", () => {
  it("accepts 10 digits, with spaces, a 91 or 0 prefix or a plus sign", () => {
    expect(normalizeIndianMobile("98765 43210")).toBe("9876543210");
    expect(normalizeIndianMobile("+91 98765-43210")).toBe("9876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
  });

  it("rejects short numbers and numbers not starting 6 to 9", () => {
    expect(normalizeIndianMobile("98765")).toBeNull();
    expect(normalizeIndianMobile("1234567890")).toBeNull();
  });
});

describe("whatsappNumbersSchema", () => {
  const row = (id: string, label: string, phone: string) => ({ id, label, phone });

  it("accepts two named numbers and cleans the phone", () => {
    const r = whatsappNumbersSchema.safeParse({
      numbers: [row("a", "Sales", "98765 43210"), row("b", "Updates and marketing", "91 99887 76655")],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.numbers.map((n) => n.phone)).toEqual(["9876543210", "9988776655"]);
  });

  it("rejects an unnamed number", () => {
    expect(whatsappNumbersSchema.safeParse({ numbers: [row("a", "", "9876543210")] }).success).toBe(false);
  });

  it("rejects a repeated number or repeated name", () => {
    expect(
      whatsappNumbersSchema.safeParse({ numbers: [row("a", "Sales", "9876543210"), row("b", "Other", "9876543210")] }).success,
    ).toBe(false);
    expect(
      whatsappNumbersSchema.safeParse({ numbers: [row("a", "Sales", "9876543210"), row("b", "sales", "9988776655")] }).success,
    ).toBe(false);
  });

  it("rejects more than five numbers", () => {
    const many = Array.from({ length: 6 }, (_, i) => row(`id${i}`, `N${i}`, `98765432${10 + i}`));
    expect(whatsappNumbersSchema.safeParse({ numbers: many }).success).toBe(false);
  });
});
