import type { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { ApiErrors } from "@/lib/api-handler";

/**
 * Owner-level routes (salaries, expenses, refunds, bulk messaging) accept ADMIN only.
 * Returns a 401 or 403 response to send back, or null when the caller is an admin.
 */
export function adminDenied(session: Session | null | undefined): NextResponse | null {
  if (!session?.user?.id) return ApiErrors.unauthorized();
  if (session.user.role !== "ADMIN") return ApiErrors.forbidden("Admin required");
  return null;
}
