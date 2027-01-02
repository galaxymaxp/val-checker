import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { NativeButton } from '@/components/native-button';
import { ErrorState, Loading, NoRiotAccount } from '@/components/states';
import { useAsync } from '@/hooks/use-async';
import { loadSkinDetail } from '@/lib/catalog';
import { palette, radius } from '@/lib/theme';
import { useWatchlist } from '@/lib/watchlist-store';

/**
 * One skin: its art, its variants, and the Watch button. Shared by the
 * Store, Collection, Watchlist and Search stacks so each keeps its own back stack.
 */
export default function SkinDetailScreen() {
  const { skinUuid } = useLocalSearchParams<{ skinUuid: string }>();
  const { isWatched, selectedAccount, toggle } = useWatchlist();
  const detail = useAsync(() => loadSkinDetail(skinUuid), [skinUuid]);
  const [chromaIndex, setChromaIndex] = useState(0);

  if (detail.loading && !detail.data) return <Loading />;
  if (detail.error || !detail.data) {
    return <ErrorState message={detail.error ?? 'This skin could not be loaded.'} onRetry={detail.reload} />;
  }

  const skin = detail.data;
  const chroma = skin.chromas[chromaIndex];
  const art = chroma?.fullRender ?? skin.fullRender ?? chroma?.displayIcon ?? skin.displayIcon;
  const watched = isWatched(skin.skinUuid);

  async function onToggle() {
    const error = await toggle(skin.skinUuid);
    if (error) Alert.alert('Watchlist not updated', error);
  }

  return (
    <>
      <Stack.Screen options={{ headerLargeTitle: false, title: skin.weaponName || 'Skin' }} />
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <Link.AppleZoomTarget>
          <View
            accessibilityLabel={`${skin.displayName}${chroma && skin.chromas.length > 1 ? `, ${chroma.name}` : ''}`}
            accessibilityRole="image"
            accessible
            style={styles.stage}>
            {art ? (
              <Image
                contentFit="contain"
                source={{ uri: art }}
                style={StyleSheet.absoluteFill}
                transition={220}
              />
            ) : null}
          </View>
        </Link.AppleZoomTarget>

        <View style={styles.titleBlock}>
          <Text accessibilityRole="header" style={styles.title}>
            {skin.displayName}
          </Text>
          {skin.tier ? (
            <View style={styles.tierRow}>
              {skin.tier.icon ? <Image source={{ uri: skin.tier.icon }} style={styles.tierIcon} /> : null}
              <Text style={styles.tierName}>{skin.tier.name}</Text>
              <View style={[styles.tierRail, { backgroundColor: skin.tier.color ?? palette.line }]} />
            </View>
          ) : null}
        </View>

        {selectedAccount ? (
          <View style={styles.watchBlock}>
            <NativeButton
              fullWidth
              label={watched ? 'Watching' : 'Watch this skin'}
              onPress={onToggle}
              systemImage={watched ? 'star.fill' : 'star'}
              variant={watched ? 'glassProminent' : 'glass'}
            />
            <Text style={styles.caption}>
              {watched
                ? `The website emails you when it shows up in ${selectedAccount.name}'s store.`
                : `Get an email when it shows up in ${selectedAccount.name}'s store.`}
            </Text>
          </View>
        ) : (
          <View style={styles.noAccount}>
            <NoRiotAccount />
          </View>
        )}

        {skin.chromas.length > 1 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Variants</Text>
            <ScrollView contentContainerStyle={styles.chromas} horizontal showsHorizontalScrollIndicator={false}>
              {skin.chromas.map((item, index) => (
                <Pressable
                  accessibilityLabel={item.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: index === chromaIndex }}
                  hitSlop={6}
                  key={item.chromaUuid}
                  onPress={() => {
                    if (index === chromaIndex) return;
                    void Haptics.selectionAsync();
                    setChromaIndex(index);
                  }}
                  style={({ pressed }) => [
                    styles.chroma,
                    index === chromaIndex && styles.chromaSelected,
                    pressed && styles.chromaPressed,
                  ]}>
                  {item.swatch ? (
                    <Image source={{ uri: item.swatch }} style={styles.swatch} />
                  ) : (
                    <Text style={styles.chromaLabel}>{index + 1}</Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.caption}>{chroma?.name}</Text>
          </View>
        ) : null}

      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  caption: { color: palette.textMuted, fontSize: 15 },
  chroma: {
    alignItems: 'center',
    borderColor: palette.line,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    height: 52,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 52,
  },
  chromaLabel: { color: palette.text, fontSize: 17, fontWeight: '600' },
  chromaPressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },
  chromaSelected: { borderColor: palette.tint, borderWidth: 2 },
  chromas: { gap: 12, paddingVertical: 4 },
  content: { gap: 20, paddingBottom: 48, paddingHorizontal: 20 },
  noAccount: { minHeight: 260 },
  section: { gap: 10 },
  sectionTitle: { color: palette.text, fontSize: 20, fontWeight: '600' },
  stage: {
    aspectRatio: 1.9,
    backgroundColor: palette.inset,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    overflow: 'hidden',
    width: '100%',
  },
  swatch: { height: '100%', width: '100%' },
  tierIcon: { height: 20, width: 20 },
  tierName: { color: palette.textMuted, fontSize: 15, fontWeight: '500' },
  tierRail: { borderRadius: 1, height: 2, width: 28 },
  tierRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  // No fixed line height, so long names grow with the iPhone's text size.
  title: { color: palette.text, fontSize: 28, fontWeight: '700' },
  titleBlock: { gap: 8 },
  watchBlock: { gap: 10 },
});
