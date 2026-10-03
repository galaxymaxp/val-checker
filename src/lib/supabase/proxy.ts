import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { getPublicSupabaseConfig } from "./public-env";

function copyResponseCookies(source: NextResponse, destination: NextResponse) {
  for (const cookie of source.cookies.getAll()) {
    destination.cookies.set(cookie);
  }
}

function redirectKeepingCookies(
  response: NextResponse,
  destination: URL,
): NextResponse {
  const redirectResponse = NextResponse.redirect(destination);
  copyResponseCookies(response, redirectResponse);
  return redirectResponse;
}

/**
 * Runs before every page so a session refresh always reaches the browser.
 *
 * Supabase rotates the refresh token on every refresh and treats a second use
 * of the old one as token theft, revoking the whole session. A Server
 * Component can read the session but cannot write cookies, so a page outside
 * this proxy that found the hour-long access token expired would refresh it,
 * lose the rotated token, and leave the browser holding the spent one. The next
 * request then signed the player out. Refreshing here, where the response
 * cookies can be written, means pages only ever see a fresh token.
 */
export async function refreshAuthSession(request: NextRequest) {
  const isDashboard = request.nextUrl.pathname.startsWith("/dashboard");
  let config: ReturnType<typeof getPublicSupabaseConfig>;
  try {
    config = getPublicSupabaseConfig();
  } catch (error) {
    // Public pages render without Supabase configured (a fresh local clone has
    // no .env.local); only the dashboard genuinely needs it.
    if (isDashboard) throw error;
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }

        response = NextResponse.next({ request });

        for (const { name, options, value } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub);

  if (!signedIn && isDashboard) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("next", request.nextUrl.pathname);
    return redirectKeepingCookies(response, signInUrl);
  }

  // The landing page's only action is "Sign in". Showing it to someone who
  // already is made a live session look like it had expired.
  if (signedIn && request.nextUrl.pathname === "/") {
    return redirectKeepingCookies(response, new URL("/dashboard", request.url));
  }

  return response;
}
