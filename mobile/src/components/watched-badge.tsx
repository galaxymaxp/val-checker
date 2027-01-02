import { SymbolView } from 'expo-symbols';
import { StyleSheet } from 'react-native';
import Animated, { LayoutAnimationConfig, ReduceMotion, ZoomIn, ZoomOut } from 'react-native-reanimated';

import { palette } from '@/lib/theme';

const enter = ZoomIn.springify().damping(12).stiffness(260).reduceMotion(ReduceMotion.System);
const exit = ZoomOut.duration(140).reduceMotion(ReduceMotion.System);

/**
 * The star on a watched skin. It pops in when the skin is watched and shrinks
 * away when it is not, but stays still when a list first appears, so a full
 * grid doesn't pop all at once. Reduce Motion turns the animation off.
 * The card's own VoiceOver label already says "watching".
 */
export function WatchedBadge({ watched }: { readonly watched: boolean }) {
  return (
    <LayoutAnimationConfig skipEntering>
      {watched ? (
        <Animated.View
          accessibilityElementsHidden
          entering={enter}
          exiting={exit}
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.badge}>
          <SymbolView name="star.fill" size={13} tintColor={palette.background} />
        </Animated.View>
      ) : null}
    </LayoutAnimationConfig>
  );
}

const styles = StyleSheet.create({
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
});
