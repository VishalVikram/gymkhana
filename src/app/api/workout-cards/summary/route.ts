import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import { getWorkoutCardSummary } from "@/domains/fitness/workout-cards";

const logger = createLogger("api-workout-cards-summary");

/** One row per active member: how far their workout card is updated and whether it needs attention. */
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
    return successResponse({ items: await getWorkoutCardSummary(gymId) });
  } catch (error) {
    logger.error("Error loading workout card summary:", error as Error);
    return ApiErrors.internal("Failed to load workout cards");
  }
}
