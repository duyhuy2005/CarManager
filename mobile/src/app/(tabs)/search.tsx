import { CloudOff, SearchX, SlidersHorizontal } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText, type Vehicle } from '@/api';
import { AreaField, TimeField } from '@/features/tripSearch';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { VehicleCard } from '@/features/VehicleCard';
import { matches, money, toApi } from '@/lib/format';
import { fleetFacts } from '@/lib/pricing';
import { gearbox } from '@/lib/rental';
import { useVehicles } from '@/state/queries';
import { useTripSearch } from '@/state/search';
import { Button, CheckRow, Choice, color, CONTENT_WIDTH, Empty, Field, FilterBar, Loading, Notice, Sheet, Txt, useAccent } from '@/ui';

const SEATS = [{ value: 'all', label: 'Tất cả' }, { value: '5', label: '4–5 chỗ' }, { value: '7', label: '7–8 chỗ' }] as const;
type Seats = (typeof SEATS)[number]['value'];
const OWNERS = [{ value: 'all', label: 'Tất cả' }, { value: 'Company', label: 'Cơ sở' }, { value: 'Partner', label: 'Chủ xe ký gửi' }];
const SORTS = [{ value: 'default', label: 'Mặc định' }, { value: 'low', label: 'Giá thấp đến cao' }, { value: 'high', label: 'Giá cao đến thấp' }, { value: 'seats', label: 'Nhiều chỗ trước' }];
const ORDER: Record<string, (a: Vehicle, b: Vehicle) => number> = {
  low: (a, b) => a.dailyRate - b.dailyRate, high: (a, b) => b.dailyRate - a.dailyRate, seats: (a, b) => b.seats - a.seats,
};
const NO_FILTER = { make: 'all', transmission: 'all', fuel: 'all', owner: 'all', price: 0, freeOnly: false, sort: 'default' };

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { range } = useTripSearch();
  const [seats, setSeats] = useState<Seats>('all');
  const [filter, setFilter] = useState(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState('');
  const start = toApi(range.start);
  const end = toApi(range.end);
  const vehicles = useVehicles({ startDate: start, endDate: end });
  const favorites = useFavoriteToggle();

  const list = useMemo(() => {
    const rows = (vehicles.data ?? []).filter((v) => (seats === 'all' || (seats === '5' ? v.seats <= 5 : v.seats >= 7))
      && (filter.make === 'all' || v.make === filter.make)
      && (filter.transmission === 'all' || gearbox(v) === filter.transmission)
      && (filter.fuel === 'all' || v.fuelType === filter.fuel)
      && (filter.owner === 'all' || v.ownershipType === filter.owner)
      && (!filter.price || v.dailyRate <= filter.price)
      && (!filter.freeOnly || v.isAvailableForPeriod !== false)
      && matches(search, v.make, v.model, `${v.make} ${v.model}`));
    // Xe rảnh đứng trước, trong mỗi nhóm theo cách sắp xếp đã chọn
    return rows.sort((a, b) => Number(a.isAvailableForPeriod === false) - Number(b.isAvailableForPeriod === false) || (ORDER[filter.sort]?.(a, b) ?? 0));
  }, [vehicles.data, seats, filter, search]);
  const free = list.filter((v) => v.isAvailableForPeriod !== false).length;
  const active = (Object.keys(NO_FILTER) as (keyof typeof NO_FILTER)[]).filter((k) => filter[k] !== NO_FILTER[k]).length;
  const values = (read: (v: Vehicle) => string) => [{ value: 'all', label: 'Tất cả' }, ...[...new Set((vehicles.data ?? []).map(read))].sort().map((v) => ({ value: v, label: v }))];

  // Mức giá lấy theo xe đang có, không chào mức chẳng lọc được gì
  const top = fleetFacts(vehicles.data)?.rate.max ?? 0;
  const prices = [{ value: 0, label: 'Không giới hạn' }];
  for (let p = 800_000; p < top; p += p < 1_000_000 ? 200_000 : 500_000) prices.push({ value: p, label: `Đến ${money(p)}` });

  const clear = () => { setFilter(NO_FILTER); setSeats('all'); setSearch(''); };
  const header = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
      <TimeField />
      <AreaField />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="Tìm theo tên xe" placeholder="Vios, CX-5, Xpander" value={search} onChangeText={setSearch} returnKeyType="search" autoCorrect={false} /></View>
        <Button title={active ? `Lọc (${active})` : 'Lọc'} icon={SlidersHorizontal} kind="secondary" onPress={() => setFilterOpen(true)} />
      </View>
      <FilterBar options={SEATS} value={seats} onChange={setSeats} />
      {vehicles.isError && vehicles.data ? <Notice tone="warn">Chưa cập nhật được lịch xe. Kéo xuống để thử lại.</Notice> : null}
      {vehicles.data ? <Txt accessibilityLiveRegion="polite" style={s.count}>{list.length} xe <Txt style={[s.count, { color: color.muted }]}>· {free} còn trống cho lịch này</Txt></Txt> : null}
    </View>
  );

  return (
    <>
      <FlatList
        style={{ backgroundColor: color.white }} data={list} numColumns={2} columnWrapperStyle={{ justifyContent: 'space-between' }} keyExtractor={(v) => String(v.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.list, { paddingTop: insets.top + 12 }]} ListHeaderComponent={header}
        renderItem={({ item }) => <VehicleCard vehicle={item} favorite={favorites.has(item.id)} onFavorite={favorites.toggle} range={{ start, end }} />}
        ListEmptyComponent={vehicles.isPending ? <Loading label="Đang tải danh sách xe" />
          : vehicles.isError ? <Empty icon={CloudOff} title="Chưa tải được danh sách xe" body={errorText(vehicles.error)} action={<Button title="Thử lại" kind="secondary" onPress={() => vehicles.refetch()} />} />
          : <Empty icon={SearchX} title="Không có xe khớp với bộ lọc này" body="Thử bỏ bớt một điều kiện, hoặc đổi giờ nhận xe." action={<Button title="Xoá bộ lọc" kind="secondary" onPress={clear} />} />}
        refreshControl={<RefreshControl refreshing={vehicles.isRefetching && !vehicles.isPlaceholderData} onRefresh={() => void vehicles.refetch()} tintColor={accent.main} colors={[accent.main]} />}
      />
      <Sheet visible={filterOpen} title="Lọc xe" onClose={() => setFilterOpen(false)} footer={<Button title={`Xem ${list.length} xe`} onPress={() => setFilterOpen(false)} />}>
        <CheckRow checked={filter.freeOnly} onChange={(freeOnly) => setFilter({ ...filter, freeOnly })}>Chỉ xe còn trống</CheckRow>
        <Choice label="Hãng" options={values((v) => v.make)} value={filter.make} onChange={(make) => setFilter({ ...filter, make })} />
        {values(gearbox).length > 2 ? <Choice label="Hộp số" options={values(gearbox)} value={filter.transmission} onChange={(transmission) => setFilter({ ...filter, transmission })} /> : null}
        <Choice label="Nhiên liệu" options={values((v) => v.fuelType)} value={filter.fuel} onChange={(fuel) => setFilter({ ...filter, fuel })} />
        <Choice label="Giá tối đa mỗi ngày" options={prices} value={filter.price} onChange={(price) => setFilter({ ...filter, price })} />
        <Choice label="Xe của" options={OWNERS} value={filter.owner} onChange={(owner) => setFilter({ ...filter, owner })} />
        <Choice label="Sắp xếp" options={SORTS} value={filter.sort} onChange={(sort) => setFilter({ ...filter, sort })} />
        <Button title="Xoá bộ lọc" kind="quiet" onPress={() => setFilter(NO_FILTER)} />
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  list: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24, gap: 12, flexGrow: 1 },
  count: { fontSize: 20, lineHeight: 28, color: color.ink },
});
