import { useWindowDimensions } from 'react-native';

/**
 * How far past the default the iPhone's text size is set (Settings > Display &
 * Brightness > Text Size, or Accessibility > Larger Text):
 * 0 up to "xxLarge", 1 from the largest standard size, 2 from the second
 * accessibility size. Grids drop columns as this grows, so names stay readable
 * instead of being cut off.
 */
export function useTextSizeStep(): 0 | 1 | 2 {
  const { fontScale } = useWindowDimensions();
  if (fontScale >= 1.9) return 2;
  if (fontScale >= 1.3) return 1;
  return 0;
}
