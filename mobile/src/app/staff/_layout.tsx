import { Stack } from 'expo-router';
import { color, font } from '@/ui';

export const unstable_settings = { anchor: '(tabs)' };

export default function StaffLayout() {
  return (
    <Stack screenOptions={{
      headerTintColor: color.ink, headerTitleStyle: { fontFamily: font.semibold, fontSize: 17 }, headerStyle: { backgroundColor: color.surface },
      headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: color.bg },
    }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Việc cần làm' }} />
      <Stack.Screen name="rental/[id]" options={{ title: 'Đơn thuê' }} />
      <Stack.Screen name="deliver/[id]" options={{ title: 'Biên bản giao xe' }} />
      <Stack.Screen name="return/[id]" options={{ title: 'Nghiệm thu trả xe' }} />
      <Stack.Screen name="customers" options={{ title: 'Khách hàng' }} />
      <Stack.Screen name="customer/[id]" options={{ title: 'Hồ sơ khách' }} />
      <Stack.Screen name="cash" options={{ title: 'Quỹ trong ngày' }} />
      <Stack.Screen name="shifts" options={{ title: 'Giao ca' }} />
      <Stack.Screen name="shift-new" options={{ title: 'Lập phiếu giao ca' }} />
      <Stack.Screen name="deposit-account" options={{ title: 'Tài khoản nhận cọc' }} />
      <Stack.Screen name="maintenance" options={{ title: 'Bảo dưỡng xe' }} />
    </Stack>
  );
}
