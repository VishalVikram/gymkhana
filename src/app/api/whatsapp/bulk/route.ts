import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { adminDenied } from "@/lib/require-admin";
import { withRateLimit } from "@/lib/middleware/rate-limit";
import { bulkWhatsAppHandler } from "@/domains/communications/handlers/bulk-whatsapp";

export async function POST(request: NextRequest) {
  const rl = withRateLimit(request, "whatsappBulk");
  if (rl) return rl;
  const session = await auth();
  const denied = adminDenied(session);
  if (denied) return denied;
  return bulkWhatsAppHandler(request);
}
