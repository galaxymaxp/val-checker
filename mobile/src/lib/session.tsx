import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

interface SessionState {
  readonly loading: boolean;
  readonly session: Session | null;
}

const SessionContext = createContext<SessionState>({ loading: true, session: null });

export function SessionProvider({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ loading: supabase !== null, session: null });

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setState({ loading: false, session: data.session });
      })
      .catch(() => {
        if (active) setState({ loading: false, session: null });
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ loading: false, session });
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}

/**
 * Email sign-in with the one-time code from the website's sign-in email.
 * shouldCreateUser is false: new accounts start on the website, where the
 * Riot connection lives.
 */
export async function sendSignInCode(email: string): Promise<void> {
  if (!supabase) throw new Error('VAL Checker is not configured.');

  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false },
  });

  if (error) {
    throw new Error(
      error.status === 429
        ? 'Too many codes were requested. Try again in a few minutes.'
        : 'No code could be sent. Use the email you signed up with on the website.',
    );
  }
}

export async function verifySignInCode(email: string, code: string): Promise<void> {
  if (!supabase) throw new Error('VAL Checker is not configured.');

  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: code.trim(),
    type: 'email',
  });

  if (error) {
    throw new Error('That code did not work. Check it, or ask for a new one.');
  }
}

export async function signOut(): Promise<void> {
  // Local scope signs out this iPhone only; the website stays signed in.
  await supabase?.auth.signOut({ scope: 'local' });
}
