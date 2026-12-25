import { useRouter } from 'expo-router';
import { CloudOff, SearchX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, type Rental } from '@/api';
import { RentalCard } from '@/features/RentalCard';
import { matches } from '@/lib/format';
import { customerName, customerPhone, isOverdue, rentalPlate, rentalVehicle } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useRentals } from '@/state/queries';
import { Button, CheckRow, color, CONTENT_WIDTH, Empty, Field, FilterBar, Loading, Txt, useAccent } from '@/ui';

const GROUPS: { value: string; label: string; test: (r: Rental) => boolean }[] = [
  { value: 'pending', label: 'Chờ duyệt', test: (r) => r.status === 'PendingConfirmation' },
  { value: 'confirmed', label: 'Chờ cọc', test: (r) => r.status === 'Confirmed' },
  { value: 'deposited', label: 'Chờ giao', test: (r) => r.status === 'Deposited' },
  { value: 'active', label: 'Đang thuê', test: (r) => r.status === 'InProgress' },
  { value: 'refund', label: 'Chờ hoàn cọc', test: (r) => (r.status === 'Completed' || r.status === 'Cancelled') && r.depositRefundAmount > 0 && !r.refundPaid },
  { value: 'closed', label: 'Đã đóng', test: (r) => ['Completed', 'Cancelled', 'Rejected'].includes(r.status) },
  { value: 'all', label: 'Tất cả', test: () => true },
];

export default function StaffRentalsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { user } = useAuth();
  const rentals = useRentals();
  const [picked, setGroup] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const all = useMemo(() => rentals.data ?? [], [rentals.data]);
  // Lần đầu mở vào nhóm đầu tiên có đơn, khỏi thấy danh sách trống
  const group = picked ?? GROUPS.find((g) => all.some(g.test))?.value ?? 'pending';
  const list = useMemo(() => {
    // Đang tìm thì tìm trong mọi trạng thái
    const test = search.trim() ? () => true : GROUPS.find((g) => g.value === group)!.test;
    return all.filter((r) => test(r) && (!mine || r.assignedStaffId === user?.id) && matches(search, r.bookingCode, customerName(r), customerPhone(r), rentalPlate(r), rentalPlate(r).replace(/[^A-Za-z0-9]/g, ''), rentalVehicle(r)));
  }, [all, group, mine, search, user?.id]);

  return (
    <FlatList
      style={{ backgroundColor: color.bg }} data={list} keyExtractor={(r) => String(r.id)} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[s.list, { paddingTop: insets.top + 16 }]}
      ListHeaderComponent={(
        <View style={{ gap: 14 }}>
          <Txt v="title" accessibilityRole="header">Đơn thuê</Txt>
          <Field label="Tìm đơn" placeholder="Mã đơn, tên khách, số điện thoại, biển số" value={search} onChangeText={setSearch} autoCorrect={false} returnKeyType="search" />
          <FilterBar options={GROUPS.map((g) => ({ value: g.value, label: g.label, count: g.value === 'all' || g.value === 'closed' ? undefined : all.filter(g.test).length }))} value={group} onChange={setGroup} />
          <CheckRow checked={mine} onChange={setMine}>Chỉ đơn tôi phụ trách</CheckRow>
        </View>
      )}
      renderItem={({ item: r }) => (
        <RentalCard rental={r} sub={`${customerName(r)} · ${r.bookingCode}`} line={isOverdue(r) ? 'Quá giờ trả xe' : [rentalPlate(r), r.assignedStaffName ?? 'chưa ai phụ trách'].join(', ')} onPress={() => router.push({ pathname: '/staff/rental/[id]', params: { id: r.id } })} />
      )}
      ListEmptyComponent={rentals.isPending ? <Loading /> : rentals.isError ? <Empty icon={CloudOff} title="Chưa tải được đơn thuê" body={errorText(rentals.error)} action={<Button title="Thử lại" kind="secondary" onPress={() => rentals.refetch()} />} /> : <Empty icon={SearchX} title="Không có đơn nào" />}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void rentals.refetch()} tintColor={accent.main} colors={[accent.main]} />}
    />
  );
}
const s = StyleSheet.create({ list: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24, gap: 12, flexGrow: 1 } });
