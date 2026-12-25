import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const KEY = 'server_url';
const API_PORT = 5050;

let override: string | null = null;

/** Máy đang chạy "npm start" cũng là máy chạy backend, nên lấy địa chỉ của nó làm mặc định */
function fromDevServer(): string | null {
  const host = Constants.expoConfig?.hostUri?.split('/')[0]?.split(':')[0];
  return host ? `http://${host}:${API_PORT}/api` : null;
}

export const defaultApiUrl = () =>
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, '') || fromDevServer() || `http://localhost:${API_PORT}/api`;

export const apiBaseUrl = () => override ?? defaultApiUrl();

/** Chấp nhận "192.168.1.10", "192.168.1.10:5050" hoặc địa chỉ đầy đủ; null nếu sai */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim().replace(/\/+$/, '');
  if (!text) return null;
  const withScheme = /^https?:\/\//i.test(text) ? text : `http://${text}`;
  const match = /^(https?):\/\/([a-z0-9.-]+)(:\d{1,5})?(\/.*)?$/i.exec(withScheme);
  if (!match) return null;
  const [, scheme, host, port, path] = match;
  const usePort = port ?? (scheme.toLowerCase() === 'http' ? `:${API_PORT}` : '');
  return `${scheme.toLowerCase()}://${host}${usePort}${path ?? '/api'}`;
}

export async function loadServerUrl() {
  override = await AsyncStorage.getItem(KEY).catch(() => null);
}

export async function saveServerUrl(url: string | null) {
  override = url;
  if (url) await AsyncStorage.setItem(KEY, url);
  else await AsyncStorage.removeItem(KEY);
}

/** Địa chỉ đầy đủ của ảnh công khai; ảnh do API trả bắt đầu bằng /api/ */
export function photoUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^(https?|data|file|blob):/i.test(path)) return path;
  const origin = apiBaseUrl().replace(/\/api$/, '');
  return `${origin}${path.startsWith('/') ? '' : '/'}${path}`;
}
