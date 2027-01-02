import type { Href } from 'expo-router';
import { useCallback, type ReactElement } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { SkinTile } from '@/components/skin-tile';
import { useTextSizeStep } from '@/hooks/use-text-size';
import type { SkinSummary } from '@/lib/catalog';
import { palette } from '@/lib/theme';
import { useWatchlist } from '@/lib/watchlist-store';

/**
 * A grid of skins that follows the screen width and the iPhone's text size:
 * two or three across normally, one across at the largest text sizes.
 */
export function SkinGrid({
  header,
  hrefFor,
  onRefresh,
  refreshing = false,
  skins,
}: {
  /** Shown above the grid, such as the tab's title. */
  readonly header?: ReactElement;
  readonly hrefFor: (skin: SkinSummary) => Href;
  readonly onRefresh?: () => void;
  readonly refreshing?: boolean;
  readonly skins: readonly SkinSummary[];
}) {
  const { width } = useWindowDimensions();
  const { isWatched, toggle } = useWatchlist();
  const textStep = useTextSizeStep();
  const columns = skinColumns(width, textStep);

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
      ListHeaderComponent={header}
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

/**
 * Two or three skins across on an iPhone, four on an iPad. The largest
 * standard text size drops one column (never below two), and the
 * accessibility sizes show one skin per row.
 */
function skinColumns(width: number, textStep: 0 | 1 | 2): number {
  const base = width >= 700 ? 4 : width >= 430 ? 3 : 2;
  if (textStep === 2) return width >= 700 ? 2 : 1;
  return textStep === 1 ? Math.max(2, base - 1) : base;
}

/** A group of skins under one heading, such as one weapon's watched skins. */
export interface SkinSection {
  readonly key: string;
  readonly skins: readonly SkinSummary[];
  readonly title: string;
}

type Row = readonly SkinSummary[];

interface RowSection {
  readonly count: number;
  readonly data: Row[];
  readonly key: string;
  readonly title: string;
}

function rows(skins: readonly SkinSummary[], columns: number): Row[] {
  const result: Row[] = [];
  for (let index = 0; index < skins.length; index += columns) {
    result.push(skins.slice(index, index + columns));
  }
  return result;
}

/**
 * The same grid as SkinGrid, split under headings (one per weapon on the
 * Watchlist). Each heading is a VoiceOver heading, so the rotor can jump
 * between weapons.
 */
export function SectionedSkinGrid({
  header,
  hrefFor,
  onRefresh,
  refreshing = false,
  sections,
}: {
  /** Shown above the grid, such as the tab's title. */
  readonly header?: ReactElement;
  readonly hrefFor: (skin: SkinSummary) => Href;
  readonly onRefresh?: () => void;
  readonly refreshing?: boolean;
  readonly sections: readonly SkinSection[];
}) {
  const { width } = useWindowDimensions();
  const textStep = useTextSizeStep();
  const { isWatched, toggle } = useWatchlist();
  const columns = skinColumns(width, textStep);

  const onToggle = useCallback(
    async (skinUuid: string) => {
      const error = await toggle(skinUuid);
      if (error) Alert.alert('Watchlist not updated', error);
    },
    [toggle],
  );

  const data: RowSection[] = sections.map((section) => ({
    count: section.skins.length,
    data: rows(section.skins, columns),
    key: section.key,
    title: section.title,
  }));

  return (
    <SectionList<Row, RowSection>
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      ListHeaderComponent={header}
      key={columns}
      keyExtractor={(row) => row.map((skin) => skin.skinUuid).join()}
      refreshControl={
        onRefresh ? (
          <RefreshControl onRefresh={onRefresh} refreshing={refreshing} tintColor={palette.textMuted} />
        ) : undefined
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          {item.map((skin) => (
            <View key={skin.skinUuid} style={{ width: `${100 / columns}%` }}>
              <SkinTile
                href={hrefFor(skin)}
                onToggle={onToggle}
                skin={skin}
                watched={isWatched(skin.skinUuid)}
              />
            </View>
          ))}
        </View>
      )}
      renderSectionHeader={({ section }) => (
        <View
          accessibilityLabel={`${section.title}, ${section.count} ${section.count === 1 ? 'skin' : 'skins'}`}
          accessibilityRole="header"
          accessible
          style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <Text style={styles.sectionCount}>{section.count}</Text>
        </View>
      )}
      sections={data}
      stickySectionHeadersEnabled={false}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 32, paddingHorizontal: 10 },
  row: { flexDirection: 'row' },
  sectionCount: { color: palette.textMuted, fontSize: 15, fontVariant: ['tabular-nums'] },
  sectionHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
    paddingHorizontal: 6,
    paddingTop: 18,
  },
  sectionTitle: { color: palette.text, fontSize: 20, fontWeight: '700' },
});
