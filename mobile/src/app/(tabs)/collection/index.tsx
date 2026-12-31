import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useAccountMenu } from '@/components/account-menu';
import { ErrorState, Loading } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadWeapons, type Weapon } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';

/** Every weapon as a square grid, in the in-game collection screen's order. */
export default function Collection() {
  const accountMenu = useAccountMenu();
  const weapons = useAsync(loadWeapons, []);
  const { width } = useWindowDimensions();
  // Four across on an iPhone; an iPad fits twice as many at a similar size.
  const columns = width >= 700 ? 8 : 4;

  return (
    <>
      <Stack.Screen options={{ headerRight: accountMenu, title: 'Collection' }} />
      {weapons.loading && !weapons.data ? (
        <Loading />
      ) : weapons.error && !weapons.data ? (
        <ErrorState message={weapons.error} onRetry={weapons.reload} />
      ) : (
        <FlatList
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={weapons.data ?? []}
          key={columns}
          keyExtractor={(weapon) => weapon.weaponUuid}
          numColumns={columns}
          refreshControl={
            <RefreshControl
              onRefresh={weapons.reload}
              refreshing={weapons.refreshing}
              tintColor={palette.textMuted}
            />
          }
          renderItem={({ item }) => (
            // A fixed share of the row, so a short last row keeps its size.
            <View style={[styles.cell, { width: `${100 / columns}%` }]}>
              <WeaponCard weapon={item} />
            </View>
          )}
        />
      )}
    </>
  );
}

function WeaponCard({ weapon }: { readonly weapon: Weapon }) {
  return (
    <Link
      asChild
      href={{ params: { weaponUuid: weapon.weaponUuid }, pathname: '/collection/weapon/[weaponUuid]' }}>
      <Pressable
        accessibilityHint="Shows this weapon's skins"
        accessibilityLabel={weapon.displayName}
        accessibilityRole="button"
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={styles.art}>
          {weapon.displayIcon ? (
            <Image
              contentFit="contain"
              source={{ uri: weapon.displayIcon }}
              style={StyleSheet.absoluteFill}
              transition={160}
            />
          ) : null}
        </View>
        <Text adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={styles.name}>
          {weapon.displayName}
        </Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  art: { flex: 1, width: '100%' },
  card: {
    alignItems: 'center',
    aspectRatio: 1,
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
    padding: 8,
  },
  cell: { padding: 4 },
  content: { paddingBottom: 32, paddingHorizontal: 12 },
  name: { color: palette.text, fontSize: 12, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
