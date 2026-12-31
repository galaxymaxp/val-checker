/**
 * Public configuration, read from EXPO_PUBLIC_* variables at bundle time.
 * Only public values belong here: the Supabase URL, the publishable (or
 * legacy anon) key, and the website's address. Never put a Supabase secret
 * or service-role key, a Resend key, or a session encryption key in this app.
 */

export interface AppConfig {
  readonly supabaseKey: string;
  readonly supabaseUrl: string;
  /** The VAL Checker website, which does Riot sync, sessions and alerts. */
  readonly websiteUrl: string;
}

function trimmed(value: string | undefined): string {
  return value?.trim().replace(/\/$/, '') ?? '';
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\/[^\s/]+/.test(value);
}

export function readConfig(): AppConfig | null {
  // Expo inlines EXPO_PUBLIC_* only when each is written out in full.
  const supabaseUrl = trimmed(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const supabaseKey =
    trimmed(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    trimmed(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  const websiteUrl = trimmed(process.env.EXPO_PUBLIC_VAL_CHECKER_URL);

  if (!supabaseUrl || !supabaseKey || !websiteUrl) {
    return null;
  }

  if (!isHttpUrl(supabaseUrl) || !isHttpUrl(websiteUrl)) {
    return null;
  }

  return { supabaseKey, supabaseUrl, websiteUrl };
}

export const config = readConfig();
