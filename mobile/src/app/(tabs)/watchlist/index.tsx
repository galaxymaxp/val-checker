import { Stack } from 'expo-router';

import { useAccountMenu } from '@/components/account-menu';
import { SectionedSkinGrid } from '@/components/skin-grid';
import { ErrorState, Loading, NoRiotAccount, Unavailable } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadWatchedSkinsByWeapon } from '@/lib/watchlist';
import { useWatchlist } from '@/lib/watchlist-store';

/**
 * The skins the selected Riot account is watching, grouped by weapon in the
 * same order as Collection.
 */
export default function Watchlist() {
  const { accounts, accountsError, loading, reload, revision, selectedAccount } = useWatchlist();
  const accountMenu = useAccountMenu();
  const accountId = selectedAccount?.id ?? null;
  const watched = useAsync(
    () => (accountId ? loadWatchedSkinsByWeapon(accountId) : Promise.resolve([])),
    [accountId, revision],
  );

  let body;
  if (loading && accounts.length === 0) {
    body = <Loading />;
  } else if (accountsError && accounts.length === 0) {
    body = <ErrorState message={accountsError} onRetry={() => void reload()} />;
  } else if (!selectedAccount) {
    body = <NoRiotAccount />;
  } else if (watched.loading && !watched.data) {
    body = <Loading />;
  } else if (watched.error && !watched.data) {
    body = <ErrorState message={watched.error} onRetry={watched.reload} />;
  } else if ((watched.data ?? []).length === 0) {
    body = (
      <Unavailable
        description="Open a skin in Collection or Search and tap Watch. The website emails you when it shows up in your store."
        systemImage="star"
        title="Nothing watched yet"
      />
    );
  } else {
    body = (
      <SectionedSkinGrid
        hrefFor={(skin) => ({
          params: { skinUuid: skin.skinUuid },
          pathname: '/watchlist/skin/[skinUuid]',
        })}
        onRefresh={watched.reload}
        refreshing={watched.refreshing}
        sections={watched.data ?? []}
      />
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerRight: accountMenu, title: 'Watchlist' }} />
      {body}
    </>
  );
}
