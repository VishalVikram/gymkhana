import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import { parseJsonBody } from "@/lib/security/parse-json-body";
import { getWhatsAppQueue, markQueueItemSent } from "@/domains/communications/whatsapp-queue";

const logger = createLogger("api-whatsapp-queue");

const sentSchema = z.object({
  kind: z.enum(["WORKOUT", "RENEWAL", "BILL"]),
  refId: z.string().min(1),
});

/** Messages staff still have to send by hand: due workout cards, renewal reminders, receipts. */
export async function GET(request: NextRequest) {
  const rl = withRateLimit(request, "lenient");
  if (rl) return rl;
  try {
    const session = await auth();
    if (!session?.user) return ApiErrors.unauthorized();
    try {
      requirePermission(session, "canViewMembers");
    } catch (error) {
      if (error instanceof PermissionError) return ApiErrors.forbidden();
      throw error;
    }
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;
    return successResponse({ items: await getWhatsAppQueue(gymId) });
  } catch (error) {
    logger.error("Error loading WhatsApp queue:", error as Error);
    return ApiErrors.internal("Failed to load the WhatsApp queue");
  }
}

/** Mark one queued message as sent. Any staff who can see members may do this. */
export async function POST(request: NextRequest) {
  const rl = withRateLimit(request, "strict");
  if (rl) return rl;
  try {
    const session = await auth();
    if (!session?.user) return ApiErrors.unauthorized();
    try {
      requirePermission(session, "canViewMembers");
    } catch (error) {
      if (error instanceof PermissionError) return ApiErrors.forbidden();
      throw error;
    }
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;
    const parsed = await parseJsonBody(request, sentSchema);
    if (!parsed.ok) return parsed.response;
    const ok = await markQueueItemSent(gymId, parsed.data.kind, parsed.data.refId);
    if (!ok) return ApiErrors.notFound("Queue item");
    return successResponse({ sent: true });
  } catch (error) {
    logger.error("Error marking queue item sent:", error as Error);
    return ApiErrors.internal("Failed to mark as sent");
  }
}
