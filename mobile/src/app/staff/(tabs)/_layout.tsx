import { Tabs } from 'expo-router/js-tabs';
import { CalendarRange, ClipboardList, ListChecks, Menu } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRentals, useShiftPreview } from '@/state/queries';
import { useAccent } from '@/ui';
import { tabOptions } from '@/ui/tabs';

export default function StaffTabs() {
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const pending = useRentals().data?.filter((r) => r.status === 'PendingConfirmation').length;
  const incoming = useShiftPreview().data?.incomingPending;
  return (
    <Tabs screenOptions={tabOptions(accent.main, insets.bottom)}>
      <Tabs.Screen name="index" options={{ title: 'Việc cần làm', tabBarIcon: ({ color }) => <ListChecks size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="rentals" options={{ title: 'Đơn thuê', tabBarBadge: pending || undefined, tabBarIcon: ({ color }) => <ClipboardList size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="schedule" options={{ title: 'Lịch xe', tabBarIcon: ({ color }) => <CalendarRange size={22} color={color} strokeWidth={1.75} /> }} />
      <Tabs.Screen name="more" options={{ title: 'Thêm', tabBarBadge: incoming || undefined, tabBarIcon: ({ color }) => <Menu size={22} color={color} strokeWidth={1.75} /> }} />
    </Tabs>
  );
}
