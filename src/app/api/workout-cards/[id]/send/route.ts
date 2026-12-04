import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import { sendWorkoutCard, type SendMode } from "@/domains/fitness/workout-cards";

const logger = createLogger("api-workout-cards-send");

/** Send this card to the member on WhatsApp now. Body {mode: "today" | "full"} is optional. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const rl = withRateLimit(request, "strict");
  if (rl) return rl;
  try {
    const session = await auth();
    if (!session?.user) return ApiErrors.unauthorized();
    try {
      requirePermission(session, "canEditMembers");
    } catch (error) {
      if (error instanceof PermissionError) return ApiErrors.forbidden();
      throw error;
    }
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const mode: SendMode | undefined =
      body?.mode === "today" || body?.mode === "full" ? body.mode : undefined;
    const result = await sendWorkoutCard(gymId, id, new Date(), mode);
    if (!result.ok) {
      return result.error === "Card not found"
        ? ApiErrors.notFound("Workout card")
        : ApiErrors.badRequest(result.error);
    }
    return successResponse({ sent: true });
  } catch (error) {
    logger.error("Error sending workout card:", error as Error);
    return ApiErrors.internal("Failed to send workout card");
  }
}
