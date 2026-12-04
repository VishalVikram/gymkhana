/**
 * PT enrollments: personal training bought on top of the gym membership.
 * Stored apart from Membership, so a PT plan never changes the member's gym expiry or renewal date.
 */
import { z } from "zod";
import { PaymentMethod, PlanType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeStorageCalendarDate } from "@/lib/crud-business-validation";
import { createPayment } from "@/lib/services/payment.service";

export const createPtEnrollmentSchema = z.object({
  memberId: z.string().min(1),
  planId: z.string().min(1),
  startDate: z
    .string()
    .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), "Invalid date"),
  /** Defaults to the plan price. */
  amount: z.coerce.number().positive().optional(),
  /** False when the PT fee was already collected, for example in the admission payment. */
  recordPayment: z.boolean().default(true),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  reference: z.string().trim().max(120).nullish(),
});
export type CreatePtEnrollmentInput = z.infer<typeof createPtEnrollmentSchema>;

export class PtEnrollmentError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "VALIDATION",
  ) {
    super(message);
    this.name = "PtEnrollmentError";
  }
}

/** Calendar months a PT plan lasts: 30 days is 1 month, 60 days is 2, 180 days is 6. */
export function ptMonths(durationDays: number): number {
  return Math.max(1, Math.round(durationDays / 30));
}

/**
 * Last day of a PT period: the same day of the month, N months later. A plan starting 10 Dec for
 * 1 month ends 10 Jan. When that day does not exist (31 Jan + 1 month) it ends on the last day of the month.
 */
export function ptEndDate(start: Date, durationDays: number): Date {
  const months = ptMonths(durationDays);
  const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return target;
}

export async function createPtEnrollment(
  gymId: string,
  userId: string,
  input: CreatePtEnrollmentInput,
) {
  const [member, plan] = await Promise.all([
    prisma.member.findFirst({
      where: { id: input.memberId, gymId, deletedAt: null },
      select: { id: true },
    }),
    prisma.plan.findFirst({
      where: { id: input.planId, gymId, planType: PlanType.PT, isActive: true },
    }),
  ]);
  if (!member) throw new PtEnrollmentError("Member not found", "NOT_FOUND");
  if (!plan) throw new PtEnrollmentError("PT plan not found", "NOT_FOUND");
  if (input.recordPayment && !input.paymentMethod) {
    throw new PtEnrollmentError("Payment method is required", "VALIDATION");
  }

  const startDate = normalizeStorageCalendarDate(input.startDate);
  const endDate = ptEndDate(startDate, plan.durationDays);
  const amount = input.amount ?? Number(plan.price);

  return prisma.$transaction(
    async (tx) => {
      let paymentId: string | null = null;
      if (input.recordPayment && input.paymentMethod) {
        // recordOnly keeps the money in revenue without creating or extending a gym membership.
        const result = await createPayment(
          {
            memberId: member.id,
            gymId,
            amount,
            paymentMethod: input.paymentMethod,
            paymentDate: startDate,
            planId: plan.id,
            userId,
            notes: `Personal training: ${plan.name}`,
            reference: input.reference ?? null,
            recordOnly: true,
            skipDuplicateCheck: true,
            isPersonalTrainer: true,
          },
          { tx },
        );
        paymentId = result.payment.id;
      }
      return tx.ptEnrollment.create({
        data: {
          gymId,
          memberId: member.id,
          planId: plan.id,
          startDate,
          endDate,
          amount,
          paymentId,
          createdById: userId,
        },
      });
    },
    { timeout: 30000 },
  );
}
