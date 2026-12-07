import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  readRequestedGymIdFromRequest,
  resolveGymIdForUser,
} from "@/lib/gym-scope";
import { resourceBelongsToGym } from "@/domains/tenancy";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { ApiErrors } from "@/lib/api-handler";
import { WORKOUT_PLANS } from "@/domains/billing/constants";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rl = withRateLimit(request, "lenient");
  if (rl) return rl;

  const session = await auth();
  if (!session?.user?.id) return ApiErrors.unauthorized();

  const gymId = await resolveGymIdForUser(
    session.user.id,
    readRequestedGymIdFromRequest(request)
  );
  if (!gymId) return ApiErrors.badRequest("No gym selected.");

  const { id } = await params;
  const bill = await prisma.bill.findFirst({
    where: { id, gymId, deletedAt: null },
    include: {
      Member: { select: { id: true, name: true, phone: true } },
      Gym: { select: { name: true, address: true, phone: true, currencyCode: true } },
      InvoiceTransaction: { orderBy: { occurredAt: "desc" } },
    },
  });
  if (!bill) return ApiErrors.notFound("Bill");

  if (!resourceBelongsToGym(bill, gymId)) return ApiErrors.notFound("Bill");

  const workoutPlan = (() => {
    try {
      return JSON.parse(bill.workoutPlan);
    } catch {
      return WORKOUT_PLANS[bill.programType as keyof typeof WORKOUT_PLANS];
    }
  })();

  const total = Number(bill.subscriptionFee ?? bill.amount ?? 0) + Number(bill.tax ?? 0) - Number(bill.discountAmount ?? 0);
  // Helvetica in a PDF has no rupee glyph, so print "Rs " instead.
  const symbol = bill.Gym.currencyCode === "USD" ? "$" : "Rs ";

  const lines = [
    `Invoice ${bill.billNumber}`,
    `Gym: ${bill.Gym.name}`,
    `Member: ${bill.Member.name} (${bill.Member.id})`,
    `Status: ${bill.status}`,
    `Period: ${bill.validFrom.toISOString().split("T")[0]} to ${bill.validTo.toISOString().split("T")[0]}`,
    `Subtotal: ${symbol}${Number(bill.subscriptionFee ?? bill.amount ?? 0)}`,
    `Tax: ${symbol}${Number(bill.tax ?? 0)}`,
    `Discount: ${symbol}${Number(bill.discountAmount ?? 0)}`,
    `Total: ${symbol}${total}`,
    `Paid: ${symbol}${Number(bill.paidAmount)}`,
    `Due: ${symbol}${Number(bill.dueAmount)}`,
    "",
    "Workout plan:",
    ...(Array.isArray(workoutPlan) ? workoutPlan.map((w: string) => `- ${w}`) : []),
  ];

  const escapePdfText = (t: string) =>
    t.replace(/[^\x20-\x7E]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  // 14 TL sets the line spacing that T* uses; without it every line prints on the same row.
  const content = `BT /F1 12 Tf 14 TL 50 740 Td ${lines
    .map((l) => `(${escapePdfText(l)}) Tj T*`)
    .join(" ")} ET`;

  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${content.length}>>\nstream\n${content}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let pdfBody = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdfBody.length);
    pdfBody += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdfBody.length;
  pdfBody += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    pdfBody += `${String(o).padStart(10, "0")} 00000 n \n`;
  });
  pdfBody += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF`;

  return new NextResponse(pdfBody, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${bill.billNumber}.pdf"`,
    },
  });
}
