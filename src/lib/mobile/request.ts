import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/src/types/database";

// A Supabase access token is a JWT of a few hundred bytes to a few KB.
const MAX_TOKEN_LENGTH = 8_192;

export function mobileJson(body: unknown, status: number): Response {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

export function mobileUnauthorized(): Response {
  return mobileJson({ error: "Please sign in again." }, 401);
}

export function mobileBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  const match = header?.match(/^Bearer ([A-Za-z0-9._~+/-]+=*)$/);
  const token = match?.[1];

  if (!token || token.length > MAX_TOKEN_LENGTH) {
    return null;
  }

  return token;
}

/**
 * The verified owner of a mobile request, or null. The owner always comes from
 * Supabase Auth's answer for the token, never from the request itself.
 */
export async function verifyMobileUser(
  admin: SupabaseClient<Database>,
  token: string,
): Promise<string | null> {
  const { data, error } = await admin.auth.getUser(token);
  const userId = data.user?.id;

  return error || typeof userId !== "string" ? null : userId;
}
