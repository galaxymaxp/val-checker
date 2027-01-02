import * as Haptics from 'expo-haptics';
import { AccessibilityInfo } from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { preferences } from './secure-storage';
import { signOut } from './session';
import {
  loadRiotAccounts,
  loadWatchedSkinUuids,
  setSkinWatched,
  SignInRequiredError,
  type RiotAccount,
} from './watchlist';

const SELECTED_ACCOUNT_KEY = 'selected-riot-account';

interface WatchlistState {
  readonly accounts: readonly RiotAccount[];
  readonly accountsError: string | null;
  readonly isWatched: (skinUuid: string) => boolean;
  readonly loading: boolean;
  /** Bumps after every watchlist change, so lists can reload. */
  readonly revision: number;
  readonly reload: () => Promise<void>;
  readonly selectAccount: (accountId: string) => void;
  readonly selectedAccount: RiotAccount | null;
  readonly toggle: (skinUuid: string) => Promise<string | null>;
  readonly watchedCount: number;
}

const WatchlistContext = createContext<WatchlistState | null>(null);

export function WatchlistProvider({ children }: { readonly children: ReactNode }) {
  const [accounts, setAccounts] = useState<readonly RiotAccount[]>([]);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Keyed by Riot account, so a switch never shows another account's stars.
  const [watchedState, setWatched] = useState<{
    readonly accountId: string | null;
    readonly uuids: ReadonlySet<string>;
  }>({ accountId: null, uuids: new Set() });
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const pending = useRef(new Set<string>());

  const loadAccounts = useCallback(async () => {
    try {
      const [list, saved] = await Promise.all([
        loadRiotAccounts(),
        preferences.get(SELECTED_ACCOUNT_KEY),
      ]);
      setAccounts(list);
      setAccountsError(null);
      setSelectedId((current) => {
        const wanted = current ?? saved;
        return list.find((account) => account.id === wanted)?.id ?? list[0]?.id ?? null;
      });
    } catch (error) {
      if (error instanceof SignInRequiredError) {
        await signOut();
        return;
      }
      setAccountsError(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Deferred to a task so the first load never sets state during the effect.
    const timer = setTimeout(() => void loadAccounts(), 0);
    return () => clearTimeout(timer);
  }, [loadAccounts]);

  useEffect(() => {
    if (!selectedId) return;

    let active = true;
    loadWatchedSkinUuids(selectedId)
      .then((uuids) => {
        if (active) setWatched({ accountId: selectedId, uuids });
      })
      .catch(() => {
        if (active) setWatched({ accountId: selectedId, uuids: new Set() });
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  const watched = useMemo(
    () => (watchedState.accountId === selectedId ? watchedState.uuids : new Set<string>()),
    [selectedId, watchedState],
  );

  const selectAccount = useCallback((accountId: string) => {
    setSelectedId(accountId);
    void preferences.set(SELECTED_ACCOUNT_KEY, accountId);
    void Haptics.selectionAsync();
  }, []);

  const toggle = useCallback(
    async (skinUuid: string): Promise<string | null> => {
      if (!selectedId) return 'Connect a Riot account on the website first.';
      if (pending.current.has(skinUuid)) return null;

      const next = !watched.has(skinUuid);
      pending.current.add(skinUuid);

      // Optimistic: the toggle answers at once, and rolls back on failure.
      const account = selectedId;
      setWatched((current) => {
        if (current.accountId !== account) return current;
        const copy = new Set(current.uuids);
        if (next) copy.add(skinUuid);
        else copy.delete(skinUuid);
        return { accountId: account, uuids: copy };
      });
      void Haptics.impactAsync(
        next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
      );

      try {
        await setSkinWatched(selectedId, skinUuid, next);
        setRevision((value) => value + 1);
        // The star changes without moving focus, so VoiceOver says what happened.
        AccessibilityInfo.announceForAccessibility(
          next ? 'Added to your watchlist' : 'Removed from your watchlist',
        );
        return null;
      } catch (error) {
        setWatched((current) => {
          if (current.accountId !== account) return current;
          const copy = new Set(current.uuids);
          if (next) copy.delete(skinUuid);
          else copy.add(skinUuid);
          return { accountId: account, uuids: copy };
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        if (error instanceof SignInRequiredError) {
          await signOut();
        }
        return error instanceof Error ? error.message : 'Your watchlist could not be updated.';
      } finally {
        pending.current.delete(skinUuid);
      }
    },
    [selectedId, watched],
  );

  const value = useMemo<WatchlistState>(
    () => ({
      accounts,
      accountsError,
      isWatched: (skinUuid) => watched.has(skinUuid),
      loading,
      reload: loadAccounts,
      revision,
      selectAccount,
      selectedAccount: accounts.find((account) => account.id === selectedId) ?? null,
      toggle,
      watchedCount: watched.size,
    }),
    [accounts, accountsError, loadAccounts, loading, revision, selectAccount, selectedId, toggle, watched],
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlist(): WatchlistState {
  const value = useContext(WatchlistContext);
  if (!value) throw new Error('useWatchlist must be used inside WatchlistProvider.');
  return value;
}
