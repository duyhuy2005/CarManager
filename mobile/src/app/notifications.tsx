import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { BellOff } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { notificationsApi, type AppNotification } from '@/api';
import { relative } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { useAction, useNotifications } from '@/state/queries';
import { Button, Card, Empty, QueryView, Screen, toneColor, Txt } from '@/ui';

export default function NotificationsScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { isStaff } = useAuth();
  const query = useNotifications();
  const all = useAction();

  const open = (n: AppNotification) => {
    // Đánh dấu đã đọc chạy ngầm; lỗi mạng thì lần sau vẫn hiện chưa đọc, không cần báo
    if (!n.readAt) void notificationsApi.read(n.id).then(() => client.invalidateQueries({ queryKey: ['notifications'] })).catch(() => undefined);
    if (n.rentalId) router.push({ pathname: isStaff ? '/staff/rental/[id]' : '/trip/[id]', params: { id: n.rentalId } });
  };
  return (
    <Screen onRefresh={query.refetch}>
      <QueryView query={query}>
        {({ unread, data }) => !data.length ? <Empty icon={BellOff} title="Chưa có thông báo" /> : (
          <View style={{ gap: 12 }}>
            {unread ? <Button title="Đánh dấu đã đọc hết" kind="secondary" busy={all.busy} onPress={() => all.run(notificationsApi.readAll)} /> : null}
            {data.map((n) => (
              <Card key={n.id} onPress={() => open(n)} label={`${n.readAt ? '' : 'Chưa đọc. '}${n.title}. ${n.body}`} style={{ gap: 4 }}>
                <View style={s.head}>
                  {n.readAt ? null : <View style={s.dot} />}
                  <Txt v="name" style={{ flex: 1 }}>{n.title}</Txt>
                </View>
                <Txt>{n.body}</Txt>
                <Txt v="small">{relative(n.createdAt)}</Txt>
              </Card>
            ))}
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: toneColor.bad.fg },
});
