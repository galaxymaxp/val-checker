import * as SecureStore from 'expo-secure-store';

/**
 * Supabase session storage in the iOS Keychain.
 *
 * A Supabase session (access token, refresh token, user) is larger than the
 * 2 KB that SecureStore keeps comfortably in one item, so each value is split
 * into numbered chunks with a count item beside it. Nothing here ever holds
 * Riot session material: the app never receives any.
 */

const CHUNK_SIZE = 1800;
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

function safeKey(key: string): string {
  // SecureStore keys allow only alphanumerics, ".", "-" and "_".
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

async function chunkCount(key: string): Promise<number | null> {
  const value = await SecureStore.getItemAsync(`${key}.count`, OPTIONS);
  if (value === null) return null;
  const count = Number(value);
  return Number.isInteger(count) && count >= 0 ? count : null;
}

async function removeChunks(key: string): Promise<void> {
  const count = (await chunkCount(key)) ?? 0;

  await Promise.all(
    Array.from({ length: count }, (_, index) =>
      SecureStore.deleteItemAsync(`${key}.${index}`, OPTIONS),
    ),
  );
  await SecureStore.deleteItemAsync(`${key}.count`, OPTIONS);
}

export const secureStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = safeKey(rawKey);
    const count = await chunkCount(key);

    if (count === null) {
      return null;
    }

    const parts = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        SecureStore.getItemAsync(`${key}.${index}`, OPTIONS),
      ),
    );

    // A half-written value is treated as absent rather than as a broken
    // session; Supabase then asks for a fresh sign-in.
    if (parts.some((part) => part === null)) {
      return null;
    }

    return parts.join('');
  },

  async removeItem(rawKey: string): Promise<void> {
    await removeChunks(safeKey(rawKey));
  },

  async setItem(rawKey: string, value: string): Promise<void> {
    const key = safeKey(rawKey);
    await removeChunks(key);

    const chunks: string[] = [];
    for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
      chunks.push(value.slice(offset, offset + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map((chunk, index) =>
        SecureStore.setItemAsync(`${key}.${index}`, chunk, OPTIONS),
      ),
    );
    // The count goes last, so a crash mid-write leaves no readable value.
    await SecureStore.setItemAsync(`${key}.count`, String(chunks.length), OPTIONS);
  },
};

/** Small app preferences, such as the last selected Riot account. */
export const preferences = {
  get: (key: string) => SecureStore.getItemAsync(safeKey(`pref.${key}`), OPTIONS),
  remove: (key: string) => SecureStore.deleteItemAsync(safeKey(`pref.${key}`), OPTIONS),
  set: (key: string, value: string) =>
    SecureStore.setItemAsync(safeKey(`pref.${key}`), value, OPTIONS),
};
