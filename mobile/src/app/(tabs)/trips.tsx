import { useRouter } from 'expo-router';
import { CarFront } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Rental } from '@/api';
import { SignInPrompt } from '@/features/SignInPrompt';
import { TripCard } from '@/features/TripCard';
import { useAuth } from '@/state/auth';
import { useRentals } from '@/state/queries';
import { Button, Empty, FilterBar, QueryView, Screen, Txt } from '@/ui';

const TABS = [
  { value: 'all', label: 'Tất cả', has: () => true },
  { value: 'pending', label: 'Chờ duyệt', has: (r: Rental) => r.status === 'PendingConfirmation' },
  { value: 'active', label: 'Đang giữ lịch, đang đi', has: (r: Rental) => ['Confirmed', 'Deposited', 'InProgress'].includes(r.status) },
  { value: 'completed', label: 'Hoàn tất', has: (r: Rental) => r.status === 'Completed' },
  { value: 'cancelled', label: 'Đã huỷ', has: (r: Rental) => r.status === 'Cancelled' || r.status === 'Rejected' },
] as const;

export default function TripsScreen() {
  const router = useRouter();
  const { isCustomer } = useAuth();
  const rentals = useRentals(isCustomer);
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('all');
  return (
    <Screen topInset inTab onRefresh={isCustomer ? rentals.refetch : undefined}>
      <View style={{ gap: 4 }}>
        <Txt v="title" accessibilityRole="header">Chuyến của tôi</Txt>
        <Txt>Lịch trình, hợp đồng điện tử và tiền cọc của bạn</Txt>
      </View>
      {!isCustomer ? <SignInPrompt body="Đăng nhập để theo dõi đơn đặt xe, ký hợp đồng và đặt cọc." /> : (
        <QueryView query={rentals}>
          {(all) => {
            const list = all.filter(TABS.find((t) => t.value === tab)!.has);
            return (
              <View style={s.list}>
                <FilterBar options={TABS.map((t) => ({ value: t.value, label: t.label, count: all.filter(t.has).length }))} value={tab} onChange={setTab} />
                {list.map((r) => <TripCard key={r.id} rental={r} />)}
                {!list.length ? <Empty icon={CarFront} title="Không có chuyến nào trong mục này" action={<Button title="Tìm xe" onPress={() => router.navigate('/search')} />} /> : null}
              </View>
            );
          }}
        </QueryView>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({ list: { gap: 16, flexGrow: 1 } });
