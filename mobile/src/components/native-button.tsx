import { Button, Host, Text } from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  frame,
} from '@expo/ui/swift-ui/modifiers';
import type { StyleProp, ViewStyle } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

/**
 * A real SwiftUI button, so iOS draws it with the system's own button
 * styling: Liquid Glass on iOS 26 and the current system look on iOS 27.
 * No button in the app is drawn by React Native.
 */
export function NativeButton({
  fullWidth = false,
  isDisabled = false,
  label,
  onPress,
  role,
  size = 'large',
  style,
  systemImage,
  variant = 'glass',
}: {
  readonly fullWidth?: boolean;
  readonly isDisabled?: boolean;
  readonly label: string;
  readonly onPress: () => void;
  readonly role?: 'default' | 'cancel' | 'destructive';
  readonly size?: 'small' | 'regular' | 'large' | 'extraLarge';
  readonly style?: StyleProp<ViewStyle>;
  readonly systemImage?: SFSymbol;
  readonly variant?: 'glass' | 'glassProminent' | 'bordered' | 'borderless';
}) {
  const modifiers = [
    buttonStyle(variant),
    buttonBorderShape('capsule'),
    controlSize(size),
    disabled(isDisabled),
  ];

  return (
    <Host
      matchContents={fullWidth ? { vertical: true } : true}
      style={[fullWidth ? { alignSelf: 'stretch' } : null, style]}>
      {fullWidth ? (
        <Button modifiers={modifiers} onPress={onPress} role={role} systemImage={systemImage}>
          <Text modifiers={[frame({ maxWidth: 10_000 })]}>{label}</Text>
        </Button>
      ) : (
        <Button
          label={label}
          modifiers={modifiers}
          onPress={onPress}
          role={role}
          systemImage={systemImage}
        />
      )}
    </Host>
  );
}
