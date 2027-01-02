import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { NativeButton } from '@/components/native-button';
import { config } from '@/lib/config';
import { sendSignInCode, verifySignInCode } from '@/lib/session';
import { palette, radius } from '@/lib/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Email sign-in with a one-time code. The account itself, and the Riot
 * connection, are made on the website; this screen only signs in to them.
 */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function requestCode() {
    if (!EMAIL.test(email.trim())) {
      setMessage('Enter the email you use on the VAL Checker website.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await sendSignInCode(email);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setStep('code');
      setMessage(`We sent a sign-in code to ${email.trim()}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No code could be sent.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode() {
    if (!/^\d{6,10}$/.test(code.trim())) {
      setMessage('Enter the code from the email.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await verifySignInCode(email, code);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // The session listener swaps this screen for the tabs.
    } catch (error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setCode('');
      setMessage(error instanceof Error ? error.message : 'That code did not work.');
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled">
        <Image
          accessibilityIgnoresInvertColors
          source={require('@/assets/images/icon.png')}
          style={styles.logo}
        />
        <Text accessibilityRole="header" style={styles.title}>
          VAL Checker
        </Text>
        <Text style={styles.subtitle}>
          Pick the skins you want. The website checks your store every day and emails you when
          one shows up.
        </Text>

        <View style={styles.form}>
          <TextInput
            accessibilityLabel="Email"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            editable={step === 'email' && !busy}
            inputMode="email"
            keyboardAppearance="dark"
            onChangeText={setEmail}
            onSubmitEditing={requestCode}
            placeholder="Email"
            placeholderTextColor={palette.textMuted}
            returnKeyType="next"
            style={[styles.input, step === 'code' && styles.inputDone]}
            textContentType="emailAddress"
            value={email}
          />

          {step === 'code' ? (
            <TextInput
              accessibilityLabel="Sign-in code"
              autoComplete="one-time-code"
              autoFocus
              editable={!busy}
              inputMode="numeric"
              keyboardAppearance="dark"
              maxLength={10}
              onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
              onSubmitEditing={submitCode}
              placeholder="Code from the email"
              placeholderTextColor={palette.textMuted}
              returnKeyType="go"
              style={[styles.input, styles.code]}
              textContentType="oneTimeCode"
              value={code}
            />
          ) : null}

          {message ? (
            <Text accessibilityLiveRegion="polite" style={styles.message}>
              {message}
            </Text>
          ) : null}

          {step === 'email' ? (
            <NativeButton
              fullWidth
              isDisabled={busy}
              label={busy ? 'Sending…' : 'Send sign-in code'}
              onPress={requestCode}
              systemImage="envelope"
              variant="glassProminent"
            />
          ) : (
            <View style={styles.buttons}>
              <NativeButton
                fullWidth
                isDisabled={busy}
                label={busy ? 'Signing in…' : 'Sign in'}
                onPress={submitCode}
                systemImage="arrow.right"
                variant="glassProminent"
              />
              <NativeButton
                isDisabled={busy}
                label="Use a different email"
                onPress={() => {
                  setStep('email');
                  setCode('');
                  setMessage(null);
                }}
                size="large"
                variant="borderless"
              />
            </View>
          )}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footnote}>New to VAL Checker? Create your account and connect Riot on the website.</Text>
          <NativeButton
            label="Open the website"
            onPress={() => {
              if (config) void WebBrowser.openBrowserAsync(config.websiteUrl);
            }}
            size="regular"
            systemImage="safari"
            variant="glass"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  buttons: { alignItems: 'center', gap: 8 },
  code: { fontSize: 24, fontVariant: ['tabular-nums'], letterSpacing: 6 },
  content: { gap: 12, paddingHorizontal: 24, paddingTop: 72, paddingBottom: 40 },
  footer: { alignItems: 'center', gap: 12, marginTop: 32 },
  footnote: { color: palette.textMuted, fontSize: 15, textAlign: 'center' },
  form: { gap: 14, marginTop: 24 },
  input: {
    backgroundColor: palette.card,
    borderColor: palette.line,
    borderCurve: 'continuous',
    borderRadius: radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    color: palette.text,
    fontSize: 17,
    minHeight: 52,
    paddingHorizontal: 16,
  },
  inputDone: { opacity: 0.6 },
  logo: { alignSelf: 'center', borderRadius: 28, height: 112, width: 112 },
  message: { color: palette.textMuted, fontSize: 15 },
  screen: { backgroundColor: palette.background, flex: 1 },
  subtitle: { color: palette.textMuted, fontSize: 17, textAlign: 'center' },
  title: { color: palette.text, fontSize: 34, fontWeight: '700', textAlign: 'center' },
});
