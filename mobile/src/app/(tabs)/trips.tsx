import { useRouter } from 'expo-router';
import { CarFront } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { RentalCard } from '@/features/RentalCard';
import { SignInPrompt } from '@/features/SignInPrompt';
import { isOpen, nextForCustomer } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useRentals } from '@/state/queries';
import { Button, Empty, FilterBar, QueryView, Screen, Txt } from '@/ui';

export default function TripsScreen() {
  const router = useRouter();
  const { isCustomer } = useAuth();
  const rentals = useRentals(isCustomer);
  const [tab, setTab] = useState<'open' | 'past'>('open');
  return (
    <Screen topInset inTab onRefresh={isCustomer ? rentals.refetch : undefined}>
      <Txt v="title" accessibilityRole="header">Chuyến của tôi</Txt>
      {!isCustomer ? <SignInPrompt body="Đăng nhập để theo dõi đơn đặt xe, ký hợp đồng và đặt cọc." /> : (
        <QueryView query={rentals}>
          {(all) => {
            const open = all.filter(isOpen);
            const list = tab === 'open' ? open : all.filter((r) => !isOpen(r));
            return (
              <View style={s.list}>
                <FilterBar options={[{ value: 'open', label: 'Đang diễn ra', count: open.length }, { value: 'past', label: 'Đã kết thúc' }]} value={tab} onChange={setTab} />
                {list.map((r) => <RentalCard key={r.id} rental={r} line={nextForCustomer(r)} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: r.id } })} />)}
                {!list.length ? <Empty icon={CarFront} title={tab === 'open' ? 'Chưa có chuyến nào' : 'Chưa có chuyến đã kết thúc'} action={tab === 'open' ? <Button title="Tìm xe" onPress={() => router.navigate('/')} /> : undefined} /> : null}
              </View>
            );
          }}
        </QueryView>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({ list: { gap: 16, flexGrow: 1 } });
