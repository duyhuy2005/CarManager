import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@/state/auth';
import { useFavorites } from '@/state/queries';

/** Khách chưa đăng nhập bấm yêu thích thì mời đăng nhập */
export function useFavoriteToggle() {
  const router = useRouter();
  const { isCustomer } = useAuth();
  const favorites = useFavorites();
  const latest = useRef(favorites.toggle);
  useEffect(() => { latest.current = favorites.toggle; });
  const toggle = useCallback((id: number) => { if (isCustomer) latest.current(id); else router.push('/login'); }, [isCustomer, router]);
  return { ...favorites, toggle };
}
