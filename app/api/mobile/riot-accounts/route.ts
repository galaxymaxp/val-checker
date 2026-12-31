import {
  mobileBearerToken,
  mobileJson,
  mobileUnauthorized,
  verifyMobileUser,
} from "@/src/lib/mobile/request";
import { riotAccountDisplayName } from "@/src/lib/riot/account-display";
import { loadRiotAccountsWithClient } from "@/src/lib/riot/connection-state";
import { createAdminSupabaseClient } from "@/src/lib/supabase/server-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Which Riot accounts this login has connected, so the VAL Checker iOS app can
 * scope a watchlist and a store to one of them.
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

interface MobileRiotAccount {
  readonly authStatus: string;
  readonly id: string;
  readonly name: string;
  readonly region: string | null;
}

export async function GET(request: Request): Promise<Response> {
  const token = mobileBearerToken(request);

  if (!token) {
    return mobileUnauthorized();
  }

  try {
    const admin = createAdminSupabaseClient();
    const userId = await verifyMobileUser(admin, token);

    if (!userId) {
      return mobileUnauthorized();
    }

    const accounts = await loadRiotAccountsWithClient(admin, userId);

    return mobileJson(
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
    return mobileJson({ error: "Your Riot accounts could not be loaded." }, 503);
  }
}
