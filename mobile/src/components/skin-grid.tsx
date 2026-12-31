import type { Href } from 'expo-router';
import { useCallback } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SkinTile } from '@/components/skin-tile';
import type { SkinSummary } from '@/lib/catalog';
import { palette } from '@/lib/theme';
import { useWatchlist } from '@/lib/watchlist-store';

/** A two- or three-column grid of skins that follows the screen width. */
export function SkinGrid({
  hrefFor,
  onRefresh,
  refreshing = false,
  skins,
}: {
  readonly hrefFor: (skin: SkinSummary) => Href;
  readonly onRefresh?: () => void;
  readonly refreshing?: boolean;
  readonly skins: readonly SkinSummary[];
}) {
  const { width } = useWindowDimensions();
  const { isWatched, toggle } = useWatchlist();
  const columns = width >= 700 ? 4 : width >= 430 ? 3 : 2;

  const onToggle = useCallback(
    async (skinUuid: string) => {
      const error = await toggle(skinUuid);
      if (error) Alert.alert('Watchlist not updated', error);
    },
    [toggle],
  );

  return (
    <FlatList
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      data={skins}
      key={columns}
      keyExtractor={(skin) => skin.skinUuid}
      numColumns={columns}
      refreshControl={
        onRefresh ? (
          <RefreshControl onRefresh={onRefresh} refreshing={refreshing} tintColor={palette.textMuted} />
        ) : undefined
      }
      renderItem={({ item }) => (
        // A fixed share of the row, so a last row with one skin keeps its size.
        <View style={{ width: `${100 / columns}%` }}>
          <SkinTile
            href={hrefFor(item)}
            onToggle={onToggle}
            skin={item}
            watched={isWatched(item.skinUuid)}
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32, paddingHorizontal: 10 },
});
