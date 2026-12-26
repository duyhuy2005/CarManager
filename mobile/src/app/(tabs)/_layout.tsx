import { Tabs } from 'expo-router/js-tabs';
import { CarFront, Heart, House, Search, UserRound } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextForCustomer } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useRentals } from '@/state/queries';
import { tabOptions } from '@/ui/tabs';
import { useAccent } from '@/ui';

export default function CustomerTabs() {
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const { isCustomer } = useAuth();
  const { data } = useRentals(isCustomer);
  // Số chuyến đang chờ chính khách làm gì đó
  const waiting = data?.filter((r) => /^(Ký|Đặt cọc|Kiểm tra)/.test(nextForCustomer(r))).length;
  return (
    <Tabs screenOptions={tabOptions(accent.main, insets.bottom)}>
      <Tabs.Screen name="index" options={{ title: 'Trang chủ', tabBarIcon: ({ color }) => <House size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="search" options={{ title: 'Tìm xe', tabBarIcon: ({ color }) => <Search size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="trips" options={{ title: 'Chuyến', tabBarBadge: waiting || undefined, tabBarIcon: ({ color }) => <CarFront size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="favorites" options={{ title: 'Yêu thích', tabBarIcon: ({ color }) => <Heart size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="account" options={{ title: 'Tài khoản', tabBarIcon: ({ color }) => <UserRound size={22} color={color} strokeWidth={1.75} /> }} />
    </Tabs>
  );
}
