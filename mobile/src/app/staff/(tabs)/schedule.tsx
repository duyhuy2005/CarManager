import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { vehiclesApi, type TimelineVehicle } from '@/api';
import { matches, now, number, shortDateTime, toApi, vn } from '@/lib/format';
import { customerName, isOverdue, MAINTENANCE_TYPES, RENTAL_STATUS, VEHICLE_STATUS, vehicleName } from '@/lib/rental';
import { useRentals } from '@/state/queries';
import { Badge, Card, Choice, color, Empty, Field, IconButton, QueryView, radius, Screen, toneColor, Txt, useAccent } from '@/ui';

const DAYS = 7;

export default function ScheduleScreen() {
  const router = useRouter();
  const accent = useAccent();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState<'all' | 'free' | 'busy'>('all');
  const [search, setSearch] = useState('');
  const from = now().startOf('day').add(offset * DAYS, 'day');
  const to = from.add(DAYS, 'day');
  const query = useQuery({ queryKey: ['timeline', from.valueOf()], queryFn: () => vehiclesApi.timeline(from.toISOString(), to.toISOString()), placeholderData: (previous) => previous });
  const rentals = useRentals();
  const span = to.diff(from);
  const inside = (a: string, b: string) => vn(a).isBefore(to) && vn(b).isAfter(from);
  // Xe quá hạn chưa về vẫn đang bận, dù giờ hẹn trả nằm ngoài tuần đang xem
  const late = (v: TimelineVehicle) => (rentals.data ?? []).filter((r) => r.vehicleId === v.id && isOverdue(r) && vn(r.startDate).isBefore(to) && now().isAfter(from));
  const events = (v: TimelineVehicle) => [
    ...late(v).map((r) => ({ key: `r${r.id}`, id: r.id, start: r.startDate, end: toApi(now()), tone: 'bad' as const, text: `${customerName(r)}, quá giờ trả, xe chưa về` })),
    ...v.rentals.filter((r) => !late(v).some((l) => l.id === r.id)).map((r) => ({ key: `r${r.id}`, id: r.id, start: r.startDate, end: r.endDate, tone: RENTAL_STATUS[r.status]?.tone ?? 'neutral', text: `${r.customerName}, ${RENTAL_STATUS[r.status]?.label.toLowerCase()}` })),
    ...v.maintenanceBlocks.filter((m) => m.status !== 'Cancelled' && m.status !== 'Completed').map((m) => ({ key: `m${m.id}`, id: 0, start: m.startTime, end: m.endTime, tone: 'warn' as const, text: `${MAINTENANCE_TYPES.find((t) => t.key === m.blockType)?.label ?? 'Bảo dưỡng'}: ${m.reason}` })),
  ].filter((e) => inside(e.start, e.end)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const share = (t: string) => Math.min(100, Math.max(0, (vn(t).diff(from) / span) * 100));

  return (
    <Screen topInset inTab onRefresh={() => Promise.all([query.refetch(), rentals.refetch()])}>
      <Txt v="title" accessibilityRole="header">Lịch xe</Txt>
      <View style={s.week}>
        <IconButton icon={ChevronLeft} label="7 ngày trước" onPress={() => setOffset(offset - 1)} />
        <Pressable accessibilityRole="button" accessibilityHint="Về tuần này" onPress={() => setOffset(0)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt v="name" tabular>{from.format('DD/MM')} đến {to.subtract(1, 'day').format('DD/MM')}</Txt>
        </Pressable>
        <IconButton icon={ChevronRight} label="7 ngày sau" onPress={() => setOffset(offset + 1)} />
      </View>
      <Choice options={[{ value: 'all', label: 'Tất cả' }, { value: 'free', label: 'Rảnh cả tuần' }, { value: 'busy', label: 'Có lịch' }]} value={status} onChange={setStatus} />
      <Field label="Tìm xe" placeholder="Tên xe hoặc biển số" value={search} onChangeText={setSearch} autoCorrect={false} />
      <QueryView query={query}>
        {(all) => {
          const list = all.filter((v) => matches(search, `${v.make} ${v.model}`, v.licensePlate) && (status === 'all' || (events(v).length > 0) === (status === 'busy')));
          if (!list.length) return <Empty icon={SearchX} title="Không có xe phù hợp" />;
          return (
            <View style={{ gap: 12, opacity: query.isPlaceholderData ? 0.5 : 1 }}>
              {list.map((v) => {
                const rows = events(v);
                return (
                  <Card key={v.id} style={{ gap: 10 }}>
                    <View style={s.week}>
                      <View style={{ flex: 1 }}>
                        <Txt v="name">{vehicleName(v)}</Txt>
                        <Txt v="small" tabular>{v.licensePlate} · {number(v.currentOdometerKm)} km · nhiên liệu {v.fuelLevelPercent}%</Txt>
                      </View>
                      <Badge {...VEHICLE_STATUS[v.physicalStatus]} />
                    </View>
                    <View style={s.track} importantForAccessibility="no-hide-descendants">
                      {rows.map((e) => <View key={e.key} style={[s.bar, { left: `${share(e.start)}%`, width: `${Math.max(1.5, share(e.end) - share(e.start))}%`, backgroundColor: toneColor[e.tone].fg }]} />)}
                      {Array.from({ length: DAYS - 1 }, (_, i) => <View key={i} style={[s.tick, { left: `${((i + 1) / DAYS) * 100}%` }]} />)}
                    </View>
                    {rows.length ? rows.map((e) => (
                      <Pressable key={e.key} disabled={!e.id} accessibilityRole={e.id ? 'button' : undefined} onPress={() => router.push({ pathname: '/staff/rental/[id]', params: { id: e.id } })} style={s.event}>
                        <View style={[s.dot, { backgroundColor: toneColor[e.tone].fg }]} />
                        <View style={{ flex: 1 }}>
                          <Txt v="label" style={e.id ? { color: accent.main } : undefined}>{e.text}</Txt>
                          <Txt v="small" tabular>{shortDateTime(e.start)} đến {e.tone === 'bad' ? 'nay' : shortDateTime(e.end)}</Txt>
                        </View>
                      </Pressable>
                    )) : <Txt v="small">Không có lịch trong 7 ngày này.</Txt>}
                  </Card>
                );
              })}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
const s = StyleSheet.create({
  week: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  track: { height: 14, borderRadius: radius.control, backgroundColor: color.sunken, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: color.surface },
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
