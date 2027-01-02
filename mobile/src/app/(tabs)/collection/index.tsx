import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useAccountMenu } from '@/components/account-menu';
import { CardPressable } from '@/components/card-pressable';
import { ErrorState, Loading } from '@/components/states';
import { StatusBarScrim, TabStateScreen, TabTitle } from '@/components/tab-title';
import { useTextSizeStep } from '@/hooks/use-text-size';
import { useAsync } from '@/hooks/use-async';
import { loadWeapons, type Weapon } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';

/** Every weapon as a square grid, in the in-game collection screen's order. */
export default function Collection() {
  const accountMenu = useAccountMenu();
  const weapons = useAsync(loadWeapons, []);
  const { width } = useWindowDimensions();
  // Four across on an iPhone; an iPad fits twice as many at a similar size.
  // Larger text sizes drop to three, then two, so weapon names stay whole.
  const textStep = useTextSizeStep();
  const columns = (width >= 700 ? 8 : 4) - textStep;
  const header = <TabTitle menu={accountMenu} title="Collection" />;

  // The tab draws its own title under the status bar, so the empty top row of
  // the navigation bar's large title is gone.
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: 'Collection' }} />
      {weapons.loading && !weapons.data ? (
        <TabStateScreen header={header}>
          <Loading />
        </TabStateScreen>
      ) : weapons.error && !weapons.data ? (
        <TabStateScreen header={header}>
          <ErrorState message={weapons.error} onRetry={weapons.reload} />
        </TabStateScreen>
      ) : (
        <FlatList
          ListHeaderComponent={header}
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
      <StatusBarScrim />
    </>
  );
}

function WeaponCard({ weapon }: { readonly weapon: Weapon }) {
  return (
    <Link
      asChild
      href={{ params: { weaponUuid: weapon.weaponUuid }, pathname: '/collection/weapon/[weaponUuid]' }}>
      <CardPressable
        accessibilityHint="Shows this weapon's skins"
        accessibilityLabel={weapon.displayName}
        accessibilityRole="button"
        style={styles.card}>
        <View style={styles.art}>
          {weapon.displayIcon ? (
            <Image
              contentFit="contain"
              source={{ uri: weapon.displayIcon }}
              style={StyleSheet.absoluteFill}
              accessible={false}
              transition={160}
            />
          ) : null}
        </View>
        <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.name}>
          {weapon.displayName}
        </Text>
      </CardPressable>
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
});
