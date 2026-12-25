import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'carrental_token';
let token: string | null = null;

export const getToken = () => token;

// Điện thoại lưu token trong Keychain / Keystore. Bản xem trên trình duyệt chỉ giữ trong phiên của thẻ.
const store = Platform.OS === 'web'
  ? {
      get: async () => sessionStorage.getItem(KEY),
      set: async (value: string) => sessionStorage.setItem(KEY, value),
      remove: async () => sessionStorage.removeItem(KEY),
    }
  : {
      get: () => SecureStore.getItemAsync(KEY),
      set: (value: string) => SecureStore.setItemAsync(KEY, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
      remove: () => SecureStore.deleteItemAsync(KEY),
    };

export async function loadToken() {
  token = await store.get().catch(() => null);
  return token;
}

export async function saveToken(value: string) {
  token = value;
  await store.set(value);
}

export async function clearToken() {
  token = null;
  await store.remove().catch(() => undefined);
}
