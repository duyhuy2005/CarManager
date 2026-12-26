import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, authApi, errorText, type User } from '@/api';
import { loadServerUrl } from '@/api/baseUrl';
import { setSessionExpiredHandler } from '@/api/client';
import { clearToken, loadToken, saveToken } from '@/api/session';
import { toast } from '@/ui/feedback';
import { clearDrafts } from './draft';

interface Auth {
  user: User | null;
  /** Đang đọc phiên đã lưu lúc mở ứng dụng */
  loading: boolean;
  /** Có phiên đã lưu nhưng chưa hỏi được máy chủ (mất mạng, sai địa chỉ) */
  startError: string | null;
  isStaff: boolean;
  isAdmin: boolean;
  isCustomer: boolean;
  signIn: (session: { token: string; user: User }) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Giữ phiên khi máy chủ cấp token mới (đổi mật khẩu, đăng xuất thiết bị khác) */
  replaceToken: (token: string) => Promise<void>;
  start: () => Promise<void>;
}
const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth phải nằm trong AuthProvider');
  return auth;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);

  const endSession = useCallback(async () => {
    await clearToken();
    setUser(null);
    setStartError(null);
    // Dữ liệu của người vừa đăng xuất không được còn lại cho người dùng máy kế tiếp
    queryClient.clear();
  }, [queryClient]);
  const signOut = useCallback(async () => { await Promise.all([endSession(), clearDrafts()]); }, [endSession]);

  const load = useCallback(async () => {
    try {
      await loadServerUrl();
      if (await loadToken()) setUser(await authApi.me());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await clearToken();
      else setStartError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const start = useCallback(async () => { setLoading(true); setStartError(null); await load(); }, [load]);

  // Mọi setState trong load đều chạy sau khi đọc bộ nhớ máy, không đồng bộ trong effect
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    // Hết phiên giữa chừng thì vẫn giữ bản nháp biên bản, đăng nhập lại làm tiếp
    setSessionExpiredHandler(() => { void endSession(); toast('Phiên đăng nhập đã hết hạn, đăng nhập lại để tiếp tục'); });
    return () => setSessionExpiredHandler(null);
  }, [endSession]);

  const value = useMemo<Auth>(() => ({
    user, loading, startError, start, signOut,
    isStaff: user?.role === 'Staff' || user?.role === 'Admin',
    isAdmin: user?.role === 'Admin',
    isCustomer: user?.role === 'Customer',
    signIn: async (session) => {
      queryClient.clear();
      await saveToken(session.token);
      setUser(session.user);
    },
    refresh: async () => {
      const next = await authApi.me();
      // Không đổi gì thì giữ nguyên, tránh vẽ lại cả ứng dụng
      setUser((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    },
    replaceToken: saveToken,
  }), [user, loading, startError, start, signOut, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
