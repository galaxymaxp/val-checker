import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SkinSummary } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';

/**
 * One skin in a grid. Tapping opens the skin with the iOS zoom transition;
 * touching and holding shows a preview with a Watch or Stop watching action,
 * the same native context menu the system apps use.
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
        <Pressable
          accessibilityHint="Opens the skin"
          accessibilityLabel={`${skin.displayName}${watched ? ', watching' : ''}`}
          accessibilityRole="button"
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
          <View style={styles.art}>
            {art ? (
              <Image
                contentFit="contain"
                recyclingKey={skin.skinUuid}
                source={{ uri: art }}
                style={StyleSheet.absoluteFill}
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
          {watched ? (
            <View style={styles.badge}>
              <SymbolView name="star.fill" size={13} tintColor={palette.background} />
            </View>
          ) : null}
        </Pressable>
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
  badge: {
    alignItems: 'center',
    backgroundColor: palette.tint,
    borderRadius: 12,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 8,
    top: 8,
    width: 24,
  },
  name: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    minHeight: 40,
  },
  pressed: {
    opacity: 0.7,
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
