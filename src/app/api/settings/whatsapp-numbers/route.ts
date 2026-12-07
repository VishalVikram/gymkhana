import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import { adminDenied } from "@/lib/require-admin";
import { parseJsonBody } from "@/lib/security/parse-json-body";
import {
  getWhatsAppNumbers,
  saveWhatsAppNumbers,
  whatsappNumbersSchema,
} from "@/domains/communications/whatsapp-numbers";

const logger = createLogger("api-whatsapp-numbers");

/** The gym's named WhatsApp numbers. Staff read them to pick a sender on the queue page. */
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
    return successResponse({ numbers: await getWhatsAppNumbers(gymId) });
  } catch (error) {
    logger.error("Error loading WhatsApp numbers:", error as Error);
    return ApiErrors.internal("Failed to load WhatsApp numbers");
  }
}

/** Replace the list of numbers. Admin only. Body: { numbers: [{ id, label, phone }] } */
export async function PUT(request: NextRequest) {
  const rl = withRateLimit(request, "strict");
  if (rl) return rl;
  try {
    const session = await auth();
    const denied = adminDenied(session);
    if (denied) return denied;
    if (!session) return ApiErrors.unauthorized();
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;
    const parsed = await parseJsonBody(request, whatsappNumbersSchema);
    if (!parsed.ok) return parsed.response;
    await saveWhatsAppNumbers(gymId, parsed.data.numbers);
    return successResponse({ numbers: parsed.data.numbers });
  } catch (error) {
    logger.error("Error saving WhatsApp numbers:", error as Error);
    return ApiErrors.internal("Failed to save WhatsApp numbers");
  }
}
