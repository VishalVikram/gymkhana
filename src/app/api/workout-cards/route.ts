import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors } from "@/lib/api-handler";
import { successResponse } from "@/lib/api-response";
import { parseJsonBody } from "@/lib/security/parse-json-body";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { requireApiGymId } from "@/lib/api/gym-context";
import {
  createWorkoutCardSchema,
  createWorkoutCards,
  listWorkoutCards,
} from "@/domains/fitness/workout-cards";

const logger = createLogger("api-workout-cards");

/** List workout cards for the gym. Optional ?memberId=. */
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
    const memberId = request.nextUrl.searchParams.get("memberId") ?? undefined;
    return successResponse({ items: await listWorkoutCards(gymId, { memberId }) });
  } catch (error) {
    logger.error("Error listing workout cards:", error as Error);
    return ApiErrors.internal("Failed to load workout cards");
  }
}

/** Create the same card for one or more members. */
export async function POST(request: NextRequest) {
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
    const parsed = await parseJsonBody(request, createWorkoutCardSchema);
    if (!parsed.ok) return parsed.response;
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;
    const result = await createWorkoutCards(gymId, session.user.id ?? null, parsed.data);
    if (result.created === 0) return ApiErrors.notFound("Member");
    return successResponse(result, 201);
  } catch (error) {
    logger.error("Error creating workout cards:", error as Error);
    return ApiErrors.internal("Failed to create workout cards");
  }
}
