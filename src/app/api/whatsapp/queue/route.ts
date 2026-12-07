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
import { getWhatsAppNumbers } from "@/domains/communications/whatsapp-numbers";
import {
  confirmQueueItemSent,
  getWhatsAppQueue,
  recordQueueItemOpened,
} from "@/domains/communications/whatsapp-queue";

const logger = createLogger("api-whatsapp-queue");

const sentSchema = z.object({
  kind: z.enum(["WORKOUT", "RENEWAL", "BILL"]),
  refId: z.string().min(1),
  /** OPENED: staff tapped Open WhatsApp. SENT: staff confirm they pressed Send. */
  action: z.enum(["OPENED", "SENT"]),
  /** Id of the gym's WhatsApp number staff are sending from (Settings > WhatsApp numbers). */
  senderId: z.string().optional(),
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

/** Log that a queued message was opened in WhatsApp, or confirmed as sent. Staff who can see members may do both. */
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
    const { kind, refId, action, senderId } = parsed.data;
    if (action === "OPENED") {
      const sender = senderId ? ((await getWhatsAppNumbers(gymId)).find((n) => n.id === senderId) ?? null) : null;
      const ok = await recordQueueItemOpened(gymId, session.user.id, kind, refId, sender);
      if (!ok) return ApiErrors.notFound("Queue item");
      return successResponse({ opened: true });
    }
    const result = await confirmQueueItemSent(gymId, session.user.id, kind, refId);
    if (result === "not_found") return ApiErrors.notFound("Queue item");
    if (result === "not_opened") {
      return ApiErrors.badRequest("Open WhatsApp for this member first, then confirm.");
    }
    return successResponse({ sent: true });
  } catch (error) {
    logger.error("Error marking queue item sent:", error as Error);
    return ApiErrors.internal("Failed to mark as sent");
  }
}
