import type { ComponentProps } from 'react';
import { Pressable, type ViewStyle } from 'react-native';

/**
 * A pressable that is safe as the child of `<Link asChild>`.
 *
 * Link merges its own props into its child by spreading the child's `style`,
 * so a style function or a list of styles ends up as no style at all. `style`
 * is therefore one plain object here (spread several into one), and
 * the pressed state is added inside, past the merge.
 */
export function CardPressable({
  style,
  ...props
}: Omit<ComponentProps<typeof Pressable>, 'style'> & { readonly style: ViewStyle }) {
  return <Pressable {...props} style={({ pressed }) => [style, pressed && { opacity: 0.7 }]} />;
}
