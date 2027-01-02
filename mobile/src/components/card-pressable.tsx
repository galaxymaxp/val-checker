import type { ComponentProps } from 'react';
import { Pressable, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// A quick, lightly damped spring: the card dips on touch and settles back.
const PRESS_SPRING = { damping: 18, mass: 0.6, stiffness: 420 } as const;

/**
 * A pressable card that is safe as the child of `<Link asChild>`.
 *
 * Link merges its own props into its child by spreading the child's `style`,
 * so a style function or a list of styles ends up as no style at all. `style`
 * is therefore one plain object here (spread several into one), and the
 * pressed state is added inside, past the merge.
 *
 * Pressing shrinks the card a little on a spring, like a system card. With
 * Reduce Motion on, it only dims.
 */
export function CardPressable({
  onPressIn,
  onPressOut,
  style,
  ...props
}: Omit<ComponentProps<typeof Pressable>, 'style'> & { readonly style: ViewStyle }) {
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);

  const pressedStyle = useAnimatedStyle(() => {
    const amount = pressed.get();
    return reduceMotion
      ? { opacity: 1 - amount * 0.3 }
      : { opacity: 1 - amount * 0.1, transform: [{ scale: 1 - amount * 0.035 }] };
  });

  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        pressed.set(reduceMotion ? 1 : withSpring(1, PRESS_SPRING));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(reduceMotion ? 0 : withSpring(0, PRESS_SPRING));
        onPressOut?.(event);
      }}
      style={[style, pressedStyle]}
    />
  );
}
