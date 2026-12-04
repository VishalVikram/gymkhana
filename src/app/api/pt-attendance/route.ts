import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors, successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { getGymContext, GymContextError } from "@/domains/tenancy";
import { getPtAttendance } from "@/domains/attendance/pt-attendance";

const logger = createLogger("api-pt-attendance");

/** PT members with the number of days they attended during their PT plan. Optional ?memberId=. */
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

    const { gymId } = await getGymContext(request);
    const memberId = request.nextUrl.searchParams.get("memberId") ?? undefined;
    return successResponse({ items: await getPtAttendance(gymId, { memberId }) });
  } catch (error) {
    if (error instanceof GymContextError) {
      return ApiErrors.badRequest(error.message);
    }
    logger.error("Error fetching PT attendance:", error as Error);
    return ApiErrors.internal("Failed to fetch PT attendance");
  }
}
