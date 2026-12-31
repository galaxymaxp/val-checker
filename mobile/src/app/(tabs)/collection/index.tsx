import { Image } from 'expo-image';
import { Link, Stack } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';

import { AccountMenu } from '@/components/account-menu';
import { ErrorState, Loading } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadWeapons, type Weapon } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';

/** Every weapon, in the in-game collection screen's section order. */
export default function Collection() {
  const weapons = useAsync(loadWeapons, []);

  const sections = useMemo(() => {
    const byCategory = new Map<string, { ordinal: number; weapons: Weapon[] }>();
    for (const weapon of weapons.data ?? []) {
      const entry = byCategory.get(weapon.categoryLabel) ?? {
        ordinal: weapon.categoryOrdinal,
        weapons: [],
      };
      entry.weapons.push(weapon);
      byCategory.set(weapon.categoryLabel, entry);
    }
    return [...byCategory.entries()]
      .sort(([, first], [, second]) => first.ordinal - second.ordinal)
      .map(([title, entry]) => ({ data: pairs(entry.weapons), title }));
  }, [weapons.data]);

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <AccountMenu />, title: 'Collection' }} />
      {weapons.loading && !weapons.data ? (
        <Loading />
      ) : weapons.error && !weapons.data ? (
        <ErrorState message={weapons.error} onRetry={weapons.reload} />
      ) : (
        <SectionList
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyExtractor={(row) => row.map((weapon) => weapon.weaponUuid).join()}
          refreshControl={
            <RefreshControl
              onRefresh={weapons.reload}
              refreshing={weapons.refreshing}
              tintColor={palette.textMuted}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              {item.map((weapon) => (
                <WeaponCard key={weapon.weaponUuid} weapon={weapon} />
              ))}
              {item.length === 1 ? <View style={styles.spacer} /> : null}
            </View>
          )}
          renderSectionHeader={({ section }) => (
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {section.title}
            </Text>
          )}
          sections={sections}
          stickySectionHeadersEnabled={false}
        />
      )}
    </>
  );
}

function pairs<T>(items: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += 2) rows.push(items.slice(index, index + 2));
  return rows;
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
        <Text numberOfLines={1} style={styles.name}>
          {weapon.displayName}
        </Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  art: { aspectRatio: 2.4, marginBottom: 10, width: '100%' },
  card: {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    flex: 1,
    minHeight: 44,
    padding: 14,
  },
  content: { gap: 12, paddingBottom: 32, paddingHorizontal: 16 },
  name: { color: palette.text, fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  row: { flexDirection: 'row', gap: 12 },
  sectionTitle: {
    color: palette.textMuted,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    marginTop: 12,
    textTransform: 'uppercase',
  },
  spacer: { flex: 1 },
});
