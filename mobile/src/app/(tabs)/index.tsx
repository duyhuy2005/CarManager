import { useRouter } from 'expo-router';
import { Bell, CalendarDays, CloudOff, SearchX, SlidersHorizontal } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, type Vehicle } from '@/api';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { VehicleCard } from '@/features/VehicleCard';
import { matches, toApi } from '@/lib/format';
import { gearbox } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useNotifications, useVehicles } from '@/state/queries';
import { Button, Choice, color, CONTENT_WIDTH, defaultRange, Empty, Field, FilterBar, IconButton, Loading, Notice, radius, RangeSheet, rangeProblem, Sheet, TAP, Txt, useAccent } from '@/ui';

const SEATS = [{ value: 'all', label: 'Tất cả' }, { value: '5', label: '4 đến 5 chỗ' }, { value: '7', label: '7 chỗ' }, { value: '16', label: 'Từ 8 chỗ' }] as const;
type Seats = (typeof SEATS)[number]['value'];
const seatMatch = (v: Vehicle, s: Seats) => s === 'all' || (s === '5' ? v.seats <= 5 : s === '7' ? v.seats > 5 && v.seats <= 7 : v.seats > 7);

const NO_FILTER = { transmission: 'all', fuel: 'all', price: 0, sort: 'default' };
const PRICES = [{ value: 0, label: 'Mọi mức giá' }, { value: 700_000, label: 'Dưới 700.000 đ' }, { value: 1_000_000, label: 'Dưới 1.000.000 đ' }, { value: 1_500_000, label: 'Dưới 1.500.000 đ' }];

export default function FindScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { user } = useAuth();
  const [chosen, setRange] = useState(defaultRange);
  // Ứng dụng mở qua đêm thì giờ đã chọn có thể trôi qua
  const range = rangeProblem(chosen) ? defaultRange() : chosen;
  const [pickTime, setPickTime] = useState(false);
  const [seats, setSeats] = useState<Seats>('all');
  const [filter, setFilter] = useState(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const start = toApi(range.start);
  const end = toApi(range.end);
  const vehicles = useVehicles({ startDate: start, endDate: end });
  const favorites = useFavoriteToggle();
  const unread = useNotifications().data?.unread;

  const list = useMemo(() => {
    const rows = (vehicles.data ?? []).filter((v) => seatMatch(v, seats)
      && (filter.transmission === 'all' || gearbox(v) === filter.transmission)
      && (filter.fuel === 'all' || v.fuelType === filter.fuel)
      && (!filter.price || v.dailyRate <= filter.price)
      && matches(search, v.make, v.model, `${v.make} ${v.model}`));
    // Xe rảnh đứng trước, trong mỗi nhóm theo cách sắp xếp đã chọn
    const order = filter.sort === 'low' ? (a: Vehicle, b: Vehicle) => a.dailyRate - b.dailyRate : filter.sort === 'high' ? (a: Vehicle, b: Vehicle) => b.dailyRate - a.dailyRate : () => 0;
    return rows.sort((a, b) => Number(a.isAvailableForPeriod === false) - Number(b.isAvailableForPeriod === false) || order(a, b));
  }, [vehicles.data, seats, filter, search]);
  const free = list.filter((v) => v.isAvailableForPeriod !== false).length;
  const active = Object.keys(NO_FILTER).filter((k) => filter[k as keyof typeof NO_FILTER] !== NO_FILTER[k as keyof typeof NO_FILTER]).length;
  const values = (read: (v: Vehicle) => string) => [{ value: 'all', label: 'Tất cả' }, ...[...new Set((vehicles.data ?? []).map(read))].sort().map((v) => ({ value: v, label: v }))];

  const header = (
    <View style={{ gap: 16 }}>
      <View style={s.top}>
        <View style={{ flex: 1 }}>
          <Txt v="title" accessibilityRole="header">Thuê xe tự lái</Txt>
          <Txt v="small">CarRental Mỹ Hào, Hưng Yên</Txt>
        </View>
        {user ? <IconButton icon={Bell} label="Thông báo" badge={unread} onPress={() => router.push('/notifications')} /> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Đổi thời gian thuê" onPress={() => setPickTime(true)} style={({ pressed }) => [s.time, pressed && { opacity: 0.8 }]}>
        <CalendarDays size={22} color={accent.main} strokeWidth={1.75} />
        <View style={{ flex: 1 }}><Txt v="small">Nhận xe</Txt><Txt v="label" tabular>{range.start.format('HH:mm, DD/MM')}</Txt></View>
        <View style={{ flex: 1 }}><Txt v="small">Trả xe</Txt><Txt v="label" tabular>{range.end.format('HH:mm, DD/MM')}</Txt></View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="Tìm theo tên xe" placeholder="Vios, CX-5, Xpander" value={search} onChangeText={setSearch} returnKeyType="search" autoCorrect={false} /></View>
        <Button title={active ? `Lọc (${active})` : 'Lọc'} icon={SlidersHorizontal} kind="secondary" onPress={() => setFilterOpen(true)} />
      </View>
      <FilterBar options={SEATS} value={seats} onChange={setSeats} />
      {vehicles.isError && vehicles.data ? <Notice tone="warn">Chưa cập nhật được lịch xe. Kéo xuống để thử lại.</Notice> : null}
      {vehicles.data ? <Txt v="small" accessibilityLiveRegion="polite">{free} xe rảnh trong thời gian bạn chọn</Txt> : null}
    </View>
  );

  return (
    <>
      <FlatList
        style={{ backgroundColor: color.bg }} data={list} keyExtractor={(v) => String(v.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.list, { paddingTop: insets.top + 16 }]} ListHeaderComponent={header}
        renderItem={({ item }) => <VehicleCard vehicle={item} favorite={favorites.has(item.id)} onFavorite={favorites.toggle} range={{ start, end }} />}
        ListEmptyComponent={vehicles.isPending ? <Loading label="Đang tải danh sách xe" />
          : vehicles.isError ? <Empty icon={CloudOff} title="Chưa tải được danh sách xe" body={errorText(vehicles.error)} action={<Button title="Thử lại" kind="secondary" onPress={() => vehicles.refetch()} />} />
          : <Empty icon={SearchX} title="Không có xe phù hợp" body="Bỏ bớt bộ lọc hoặc đổi thời gian thuê." action={<Button title="Bỏ bộ lọc" kind="secondary" onPress={() => { setFilter(NO_FILTER); setSeats('all'); setSearch(''); }} />} />}
        refreshControl={<RefreshControl refreshing={vehicles.isRefetching && !vehicles.isPlaceholderData} onRefresh={() => void vehicles.refetch()} tintColor={accent.main} colors={[accent.main]} />}
      />
      <RangeSheet visible={pickTime} value={range} onClose={() => setPickTime(false)} onApply={setRange} />
      <Sheet visible={filterOpen} title="Lọc xe" onClose={() => setFilterOpen(false)} footer={<Button title={`Xem ${list.length} xe`} onPress={() => setFilterOpen(false)} />}>
        {values(gearbox).length > 2 ? <Choice label="Hộp số" options={values(gearbox)} value={filter.transmission} onChange={(transmission) => setFilter({ ...filter, transmission })} /> : null}
        <Choice label="Nhiên liệu" options={values((v) => v.fuelType)} value={filter.fuel} onChange={(fuel) => setFilter({ ...filter, fuel })} />
        <Choice label="Giá mỗi ngày" options={PRICES} value={filter.price} onChange={(price) => setFilter({ ...filter, price })} />
        <Choice label="Sắp xếp" options={[{ value: 'default', label: 'Mặc định' }, { value: 'low', label: 'Giá thấp trước' }, { value: 'high', label: 'Giá cao trước' }]} value={filter.sort} onChange={(sort) => setFilter({ ...filter, sort })} />
        <Button title="Bỏ bộ lọc" kind="quiet" onPress={() => setFilter(NO_FILTER)} />
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  list: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24, gap: 16, flexGrow: 1 },
  top: { flexDirection: 'row', alignItems: 'center' },
  time: { minHeight: TAP + 20, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.lineStrong },
});
