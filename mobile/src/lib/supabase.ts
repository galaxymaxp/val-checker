import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { config } from './config';
import { secureStorage } from './secure-storage';

/**
 * The app's only Supabase client, signed in as the user with the public key.
 * Every read and write goes through the website's existing RLS policies:
 * the catalog is readable by any signed-in user and the watchlist only by its
 * owner. Riot connections are not readable here at all; the website's
 * /api/mobile/riot-accounts route lists them.
 */
export const supabase: SupabaseClient | null = config
  ? createClient(config.supabaseUrl, config.supabaseKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        persistSession: true,
        storage: secureStorage,
      },
    })
  : null;

// Refresh tokens only while the app is in front, as Supabase advises for
// React Native, so a backgrounded app keeps no timer running.
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error('VAL Checker is not configured.');
  }
  return supabase;
}
