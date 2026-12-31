import { Stack, useLocalSearchParams } from 'expo-router';

import { useAccountMenu } from '@/components/account-menu';
import { SkinGrid } from '@/components/skin-grid';
import { ErrorState, Loading } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadWeaponSkins } from '@/lib/catalog';

/** One weapon's skins. Touch and hold a skin to watch it without opening it. */
export default function WeaponSkins() {
  const { weaponUuid } = useLocalSearchParams<{ weaponUuid: string }>();
  const accountMenu = useAccountMenu();
  const result = useAsync(() => loadWeaponSkins(weaponUuid), [weaponUuid]);

  return (
    <>
      <Stack.Screen
        options={{ headerRight: accountMenu, title: result.data?.weaponName ?? 'Weapon' }}
      />
      {result.loading && !result.data ? (
        <Loading />
      ) : result.error || !result.data ? (
        <ErrorState message={result.error ?? 'Skins could not be loaded.'} onRetry={result.reload} />
      ) : (
        <SkinGrid
          hrefFor={(skin) => ({
            params: { skinUuid: skin.skinUuid },
            pathname: '/collection/skin/[skinUuid]',
          })}
          onRefresh={result.reload}
          refreshing={result.refreshing}
          skins={result.data.skins}
        />
      )}
    </>
  );
}
