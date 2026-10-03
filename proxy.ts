import { NextResponse, type NextRequest } from "next/server";

import { isDevPreview } from "@/src/lib/dev/preview";
import { refreshAuthSession } from "@/src/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Local preview has no Supabase session to refresh, and calling for one
  // without credentials fails the request before any page renders.
  if (isDevPreview()) {
    return NextResponse.next();
  }

  return refreshAuthSession(request);
}

export const config = {
  // Every page, so no Server Component ever refreshes the Supabase session
  // where it cannot save the rotated token (see refreshAuthSession). Left out:
  // API routes (cron, extension hand-off, and route handlers that write their
  // own cookies), the sign-in callback that creates the session, and static
  // files.
  matcher: [
    "/((?!api/|auth/confirm|_next/static|_next/image|favicon\\.ico|.*\\.(?:avif|gif|ico|jpe?g|mp4|png|svg|webp|xpi|zip)$).*)",
  ],
};
