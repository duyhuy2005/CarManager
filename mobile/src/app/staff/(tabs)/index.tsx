import { useRouter } from 'expo-router';
import { Bell, CheckCheck, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { now } from '@/lib/format';
import { buildTodo } from '@/lib/todo';
import { useAuth } from '@/state/auth';
import { useMaintenance, useNotifications, usePolicy, useRentals } from '@/state/queries';
import { Badge, Button, Card, Empty, FilterBar, IconButton, Notice, QueryView, Screen, Txt } from '@/ui';

export default function TodoScreen() {
  const router = useRouter();
  const rentals = useRentals();
  const maintenance = useMaintenance();
  const { isAdmin } = useAuth();
  const { policy, loaded } = usePolicy();
  const unread = useNotifications().data?.unread;
  const [filter, setFilter] = useState('all');
  return (
    <Screen topInset inTab onRefresh={() => Promise.all([rentals.refetch(), maintenance.refetch()])}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Txt v="title" accessibilityRole="header">Việc cần làm</Txt>
          <Txt v="small">{now().format('dddd, DD/MM/YYYY')}</Txt>
        </View>
        <IconButton icon={Bell} label="Thông báo" badge={unread} onPress={() => router.push('/notifications')} />
      </View>
      {maintenance.isError ? <Notice tone="warn">Chưa tải được lịch bảo dưỡng, danh sách dưới đây chỉ có việc của đơn thuê.</Notice> : null}
      {isAdmin && loaded && !policy.hasDepositAccount ? (
        <Notice tone="warn" title="Khách chưa thấy mã QR đặt cọc" action={<Button title="Khai tài khoản nhận cọc" kind="secondary" compact onPress={() => router.push('/staff/deposit-account')} />}>Khách vẫn báo chuyển khoản được nhưng phải hỏi số tài khoản của cơ sở.</Notice>
      ) : null}
      <QueryView query={rentals}>
        {(rows) => {
          const todo = buildTodo(rows, maintenance.data ?? []);
          if (!todo.length) return <Empty icon={CheckCheck} title="Không còn việc chờ xử lý" body="Đơn mới và lịch giao nhận sẽ hiện ở đây." />;
          const urgent = todo.filter((t) => t.urgent);
          const groups = [...new Set(todo.map((t) => t.label))];
          const active = filter === 'all' || (filter === 'urgent' ? urgent.length : groups.includes(filter)) ? filter : 'all';
          const shown = active === 'all' ? todo : active === 'urgent' ? urgent : todo.filter((t) => t.label === active);
          return (
            <View style={{ gap: 12 }}>
              <FilterBar value={active} onChange={setFilter} options={[
                { value: 'all', label: 'Tất cả', count: todo.length }, ...(urgent.length ? [{ value: 'urgent', label: 'Gấp', count: urgent.length }] : []),
                ...groups.map((g) => ({ value: g, label: g, count: todo.filter((t) => t.label === g).length })),
              ]} />
              {shown.map((t) => (
                <Card key={t.key}>
                  <View style={s.head}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`${t.label}. ${t.title}. ${t.time}`} style={({ pressed }) => ({ flex: 1, gap: 6, opacity: pressed ? 0.7 : 1 })}
                      onPress={() => (t.rentalId ? router.push({ pathname: '/staff/rental/[id]', params: { id: t.rentalId } }) : router.push('/staff/maintenance'))}>
                      <Badge label={t.label} tone={t.urgent ? 'bad' : 'info'} />
                      <Txt v="name">{t.title}</Txt>
                      <Txt v="small">{t.sub}</Txt>
                      <Txt v="label" tone={t.urgent ? 'bad' : undefined}>{t.time}</Txt>
                    </Pressable>
                    {t.phone ? <IconButton icon={Phone} label={`Gọi ${t.sub}`} onPress={() => void Linking.openURL(`tel:${t.phone}`)} /> : null}
                  </View>
                </Card>
              ))}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
const s = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', gap: 8 } });
