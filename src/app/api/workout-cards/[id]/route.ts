import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import { deleteWorkoutCard } from "@/domains/fitness/workout-cards";

const logger = createLogger("api-workout-cards-id");

export async function DELETE(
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
    const deleted = await deleteWorkoutCard(gymId, id);
    if (!deleted) return ApiErrors.notFound("Workout card");
    return successResponse({ deleted: true });
  } catch (error) {
    logger.error("Error deleting workout card:", error as Error);
    return ApiErrors.internal("Failed to delete workout card");
  }
}
