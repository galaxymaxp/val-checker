import { ScrollView, StyleSheet, Text } from 'react-native';

import { palette } from '@/lib/theme';

/** Shown only to a developer whose build has no .env.local values. */
export default function Setup() {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      style={styles.screen}>
      <Text style={styles.title}>VAL Checker is not configured</Text>
      <Text style={styles.body}>
        Copy mobile/.env.example to mobile/.env.local, fill in the Supabase URL, the
        publishable key and the website address, then restart Expo with npx expo start
        --clear.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { color: palette.textMuted, fontSize: 17, lineHeight: 24 },
  content: { gap: 12, padding: 24, paddingTop: 96 },
  screen: { backgroundColor: palette.background, flex: 1 },
  title: { color: palette.text, fontSize: 28, fontWeight: '700' },
});
