import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { gymKeyWhere } from "@/domains/platform/settings/service";
import {
  billCodePrefixKey,
  billCodeSequenceKey,
  DEFAULT_BILL_PREFIX,
  DEFAULT_MEMBER_PREFIX,
  memberCodePrefixKey,
  memberCodeSequenceKey,
} from "./keys";

async function getSetting(gymId: string, key: string): Promise<string | null> {
  const row = await prisma.setting.findUnique({
    where: gymKeyWhere(gymId, key),
  });
  return row?.value ?? null;
}

/**
 * Atomically take the next number in a gym's sequence. Pass the transaction client so the number is
 * given back if the save that uses it fails, and two saves at once cannot get the same number.
 */
async function nextSequence(
  gymId: string,
  key: string,
  initial = 0,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number> {
  const rows = await db.$queryRaw<{ value: string }[]>`
    INSERT INTO "Setting" ("id", "gymId", "key", "value", "updatedAt")
    VALUES (gen_random_uuid()::text, ${gymId}::uuid, ${key}, ${String(initial + 1)}, NOW())
    ON CONFLICT ("gymId", "key")
    DO UPDATE SET "value" = (CASE WHEN "Setting"."value" ~ '^[0-9]+$' THEN "Setting"."value"::bigint ELSE ${initial}::bigint END + 1)::text,
                  "updatedAt" = NOW()
    RETURNING "value"`;
  return parseInt(rows[0].value, 10);
}

export async function getMemberCodePrefix(gymId: string): Promise<string> {
  return (await getSetting(gymId, memberCodePrefixKey(gymId))) || DEFAULT_MEMBER_PREFIX;
}

export async function getBillCodePrefix(gymId: string): Promise<string> {
  return (await getSetting(gymId, billCodePrefixKey(gymId))) || DEFAULT_BILL_PREFIX;
}

/** Next human member code using gym-configurable prefix + sequence. */
export async function generateNextMemberCode(
  gymId: string,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<string> {
  const prefix = await getMemberCodePrefix(gymId);
  const seq = await nextSequence(gymId, memberCodeSequenceKey(gymId), 609, db);
  return `${prefix}${seq}`;
}

/** Next bill number: PREFIX-YYYYMM-#### */
export async function generateNextBillNumber(gymId: string): Promise<string> {
  const prefix = await getBillCodePrefix(gymId);
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth() + 1).padStart(2, "0");
  const seq = await nextSequence(gymId, billCodeSequenceKey(gymId), 0);
  const sequence = String(seq).padStart(4, "0");
  return `${prefix}${year}${month}-${sequence}`;
}
