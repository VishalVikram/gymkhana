/**
 * The gym's own WhatsApp numbers, each with a name (for example "Sales" or "Updates and marketing").
 * Stored as JSON in the per-gym Setting table, so no schema change is needed.
 * Staff pick which number they are sending from on the WhatsApp queue page, and the choice is
 * logged with each message. WhatsApp links cannot force the sender: staff must have that number's
 * WhatsApp open on their phone or WhatsApp Web.
 */
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { MAX_WHATSAPP_NUMBERS } from "./whatsapp-numbers-shared";

export { MAX_WHATSAPP_NUMBERS } from "./whatsapp-numbers-shared";

/** Last 10 digits of an Indian mobile number, or null when it is not one. */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const last10 = digits.slice(-10);
  return /^[6-9]\d{9}$/.test(last10) ? last10 : null;
}

export const whatsappNumberSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1, "Give the number a name").max(40),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const n = normalizeIndianMobile(v);
      if (!n) ctx.addIssue({ code: "custom", message: "Enter a 10 digit mobile number" });
      return n ?? "";
    }),
});

export const whatsappNumbersSchema = z
  .object({ numbers: z.array(whatsappNumberSchema).max(MAX_WHATSAPP_NUMBERS) })
  .superRefine((value, ctx) => {
    const phones = new Set<string>();
    const labels = new Set<string>();
    for (const n of value.numbers) {
      if (phones.has(n.phone)) ctx.addIssue({ code: "custom", message: `${n.phone} is listed twice` });
      if (labels.has(n.label.toLowerCase())) ctx.addIssue({ code: "custom", message: `Two numbers are named ${n.label}` });
      phones.add(n.phone);
      labels.add(n.label.toLowerCase());
    }
  });

export type WhatsAppNumber = z.infer<typeof whatsappNumberSchema>;

const keyFor = (gymId: string) => `whatsapp_numbers:${gymId}`;

export async function getWhatsAppNumbers(gymId: string): Promise<WhatsAppNumber[]> {
  const row = await prisma.setting.findUnique({
    where: { gymId_key: { gymId, key: keyFor(gymId) } },
    select: { value: true },
  });
  if (!row) return [];
  try {
    const parsed = z.array(whatsappNumberSchema).safeParse(JSON.parse(row.value));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function saveWhatsAppNumbers(gymId: string, numbers: WhatsAppNumber[]): Promise<void> {
  const value = JSON.stringify(numbers);
  await prisma.setting.upsert({
    where: { gymId_key: { gymId, key: keyFor(gymId) } },
    create: { gymId, key: keyFor(gymId), value, description: "Named WhatsApp numbers staff send from" },
    update: { value },
  });
}
