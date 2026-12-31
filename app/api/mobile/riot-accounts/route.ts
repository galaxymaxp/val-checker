import { riotAccountDisplayName } from "@/src/lib/riot/account-display";
import { loadRiotAccountsWithClient } from "@/src/lib/riot/connection-state";
import { createAdminSupabaseClient } from "@/src/lib/supabase/server-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * The VAL Checker iOS app's one server read: which Riot accounts this login
 * has connected, so the app can scope a watchlist to one of them.
 *
 * riot_connections stays service-role only. The app signs in to Supabase
 * itself and sends its access token as a bearer token; the token is verified
 * with Supabase Auth before any row is read, and the owner comes from the
 * verified user, never from the request. Only presentation fields leave the
 * server: no PUUID, shard, session material, key version, or lease state.
 *
 * Catalog and watchlist reads and writes need no route: the app makes them
 * directly under the existing owner-scoped RLS policies.
 */

// A Supabase access token is a JWT of a few hundred bytes to a few KB.
const MAX_TOKEN_LENGTH = 8_192;
const UNAUTHORIZED_MESSAGE = "Please sign in again.";

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  const match = header?.match(/^Bearer ([A-Za-z0-9._~+/-]+=*)$/);
  const token = match?.[1];

  if (!token || token.length > MAX_TOKEN_LENGTH) {
    return null;
  }

  return token;
}

interface MobileRiotAccount {
  readonly authStatus: string;
  readonly id: string;
  readonly name: string;
  readonly region: string | null;
}

export async function GET(request: Request): Promise<Response> {
  const token = bearerToken(request);

  if (!token) {
    return json({ error: UNAUTHORIZED_MESSAGE }, 401);
  }

  try {
    const admin = createAdminSupabaseClient();
    const { data, error } = await admin.auth.getUser(token);
    const userId = data.user?.id;

    if (error || typeof userId !== "string") {
      return json({ error: UNAUTHORIZED_MESSAGE }, 401);
    }

    const accounts = await loadRiotAccountsWithClient(admin, userId);

    return json(
      {
        accounts: accounts.map(
          (account, index): MobileRiotAccount => ({
            authStatus: account.authStatus,
            id: account.id,
            name: riotAccountDisplayName(account, index),
            region: account.region,
          }),
        ),
      },
      200,
    );
  } catch {
    return json({ error: "Your Riot accounts could not be loaded." }, 503);
  }
}
