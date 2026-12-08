import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { createLogger } from "@/lib/logger";
import { ApiErrors, successResponse } from "@/lib/api-response";
import { requirePermission, PermissionError } from "@/lib/permissions";
import { getGymContext, GymContextError } from "@/domains/tenancy";
import { getTodayVisits, processEndedVisits } from "@/domains/attendance/visit-limit";
import { syncGymAccess } from "@/lib/biometric/service";

const logger = createLogger("api-visit-limits");

/**
 * Today's gym visits against the visit limit. Ends any visit whose limit ran out first
 * (closes it, blocks re-entry, sends the workout card), so the dashboard always shows the latest state.
 */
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
    try {
      const { processed } = await processEndedVisits(gymId);
      // Remove door access on every floor's device right away, not at the next periodic sync.
      if (processed > 0) await syncGymAccess(gymId);
    } catch (e) {
      logger.error("processEndedVisits failed", e as Error);
    }
    return successResponse(await getTodayVisits(gymId));
  } catch (error) {
    if (error instanceof GymContextError) return ApiErrors.badRequest(error.message);
    logger.error("Error loading visit limits:", error as Error);
    return ApiErrors.internal("Failed to load gym visits");
  }
}
