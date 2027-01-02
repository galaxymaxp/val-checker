import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CardPressable } from '@/components/card-pressable';
import { WatchedBadge } from '@/components/watched-badge';
import type { SkinSummary } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';

/**
 * One skin in a grid. Tapping opens the skin with the iOS zoom transition;
 * touching and holding shows a preview with a Watch or Stop watching action,
 * the same native context menu the system apps use. VoiceOver gets the same
 * Watch or Stop watching as an action (swipe up or down on the tile), since it
 * can't reach the touch-and-hold menu.
 */
export const SkinTile = memo(function SkinTile({
  href,
  onToggle,
  skin,
  watched,
}: {
  readonly href: Href;
  readonly onToggle: (skinUuid: string) => void;
  readonly skin: SkinSummary;
  readonly watched: boolean;
}) {
  const art = skin.displayIcon ?? skin.fullRender;

  return (
    <Link href={href} asChild>
      <Link.Trigger withAppleZoom>
        <CardPressable
          accessibilityActions={[
            { label: watched ? 'Stop watching' : 'Watch', name: 'toggleWatch' },
          ]}
          accessibilityHint="Opens the skin"
          accessibilityLabel={[skin.displayName, skin.tier?.name, watched ? 'watching' : null]
            .filter(Boolean)
            .join(', ')}
          accessibilityRole="button"
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'toggleWatch') onToggle(skin.skinUuid);
          }}
          style={styles.tile}>
          <View style={styles.art}>
            {art ? (
              <Image
                contentFit="contain"
                recyclingKey={skin.skinUuid}
                source={{ uri: art }}
                style={StyleSheet.absoluteFill}
                accessible={false}
                transition={180}
              />
            ) : null}
          </View>
          <View
            style={[
              styles.rail,
              { backgroundColor: skin.tier?.color ?? 'rgba(255,255,255,0.12)' },
            ]}
          />
          <Text numberOfLines={2} style={styles.name}>
            {skin.displayName}
          </Text>
          <WatchedBadge watched={watched} />
        </CardPressable>
      </Link.Trigger>
      <Link.Preview />
      <Link.Menu>
        <Link.MenuAction
          icon={watched ? 'star.slash' : 'star'}
          onPress={() => onToggle(skin.skinUuid)}>
          {watched ? 'Stop watching' : 'Watch'}
        </Link.MenuAction>
      </Link.Menu>
    </Link>
  );
});

const styles = StyleSheet.create({
  art: {
    aspectRatio: 2,
    marginBottom: 10,
    width: '100%',
  },
  // No fixed line height, so the name grows with the iPhone's text size.
  name: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rail: {
    borderRadius: 1,
    height: 2,
    marginBottom: 8,
    width: 28,
  },
  tile: {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    margin: 6,
    minHeight: 44,
    padding: 14,
  },
});
