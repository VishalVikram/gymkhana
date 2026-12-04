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
  createPtEnrollment,
  createPtEnrollmentSchema,
  PtEnrollmentError,
} from "@/domains/attendance/pt-enrollments";

const logger = createLogger("api-pt-enrollments");

/** Add personal training to a member. The gym membership is not changed. */
export async function POST(request: NextRequest) {
  const rl = withRateLimit(request, "strict");
  if (rl) return rl;
  try {
    const session = await auth();
    if (!session?.user) return ApiErrors.unauthorized();
    const parsed = await parseJsonBody(request, createPtEnrollmentSchema);
    if (!parsed.ok) return parsed.response;
    try {
      requirePermission(session, "canEditMembers");
      if (parsed.data.recordPayment) requirePermission(session, "canEditPayments");
    } catch (error) {
      if (error instanceof PermissionError) return ApiErrors.forbidden();
      throw error;
    }
    const gymId = await requireApiGymId(session, request);
    if (gymId instanceof NextResponse) return gymId;

    const enrollment = await createPtEnrollment(gymId, session.user.id, parsed.data);
    return successResponse({ id: enrollment.id }, 201);
  } catch (error) {
    if (error instanceof PtEnrollmentError) {
      return error.code === "NOT_FOUND"
        ? ApiErrors.notFound(error.message)
        : ApiErrors.validationError(error.message);
    }
    logger.error("Error creating PT enrollment:", error as Error);
    return ApiErrors.internal("Failed to add personal training");
  }
}
