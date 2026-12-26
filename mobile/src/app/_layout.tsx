import { useFonts, WorkSans_400Regular, WorkSans_500Medium, WorkSans_600SemiBold } from '@expo-google-fonts/work-sans';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { CloudOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/state/auth';
import { useCustomerSync } from '@/state/customerSync';
import { queryClient } from '@/state/queries';
import { AccentContext, Button, color, CUSTOMER_ACCENT, Empty, FeedbackHost, font, Screen, STAFF_ACCENT } from '@/ui';
import { ServerForm } from '@/features/ServerForm';

void SplashScreen.preventAutoHideAsync();

export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ WorkSans_400Regular, WorkSans_500Medium, WorkSans_600SemiBold });
  // Quay lại ứng dụng thì tải lại dữ liệu đã cũ
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider><Root /></AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Root() {
  const { user, loading, startError, start, signOut, isStaff, isCustomer } = useAuth();
  useCustomerSync();
  useEffect(() => { if (!loading) void SplashScreen.hideAsync(); }, [loading]);
  const accent = isStaff ? STAFF_ACCENT : CUSTOMER_ACCENT;

  if (loading) return null;
  if (startError) {
    return (
      <Screen topInset>
        <Empty icon={CloudOff} title="Chưa kết nối được cơ sở" body={startError} action={<Button title="Thử lại" onPress={start} />} />
        {__DEV__ ? <ServerForm onSaved={start} /> : null}
        <Button title="Đăng xuất khỏi máy này" kind="quiet" onPress={signOut} />
      </Screen>
    );
  }

  return (
    <AccentContext.Provider value={accent}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerTintColor: color.ink, headerTitleStyle: { fontFamily: font.semibold, fontSize: 17 }, headerStyle: { backgroundColor: color.surface },
            headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: color.bg },
          }}
        >
          <Stack.Protected guard={!isStaff} redirectTo="staff">
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'CarRental Mỹ Hào' }} />
          </Stack.Protected>
          <Stack.Protected guard={isStaff} redirectTo="(tabs)">
            <Stack.Screen name="staff" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={isCustomer} redirectTo="login">
            <Stack.Screen name="book/[id]" options={{ title: 'Đặt xe' }} />
            <Stack.Screen name="trip/[id]" options={{ title: 'Chuyến thuê' }} />
            <Stack.Screen name="deposit/[id]" options={{ title: 'Đặt cọc' }} />
            <Stack.Screen name="account/licence" options={{ title: 'Giấy phép lái xe' }} />
            <Stack.Screen name="account/refund" options={{ title: 'Tài khoản nhận hoàn cọc' }} />
            <Stack.Screen name="account/delete" options={{ title: 'Xoá tài khoản' }} />
          </Stack.Protected>
          <Stack.Protected guard={!!user} redirectTo="login">
            <Stack.Screen name="contract/[id]" options={{ title: 'Hợp đồng thuê xe' }} />
            <Stack.Screen name="invoice/[id]" options={{ title: 'Hoá đơn' }} />
            <Stack.Screen name="notifications" options={{ title: 'Thông báo' }} />
            <Stack.Screen name="account/profile" options={{ title: 'Thông tin cá nhân' }} />
            <Stack.Screen name="account/security" options={{ title: 'Mật khẩu và thiết bị' }} />
          </Stack.Protected>
          <Stack.Screen name="vehicle/[id]" options={{ title: 'Chi tiết xe' }} />
          <Stack.Screen name="partner" options={{ title: 'Ký gửi xe' }} />
          <Stack.Screen name="account/privacy" options={{ title: 'Điều khoản và dữ liệu cá nhân' }} />
          <Stack.Screen name="account/server" options={{ title: 'Địa chỉ máy chủ' }} />
          <Stack.Screen name="login" options={{ title: 'Đăng nhập' }} />
          <Stack.Screen name="register" options={{ title: 'Tạo tài khoản' }} />
          <Stack.Screen name="forgot" options={{ title: 'Quên mật khẩu' }} />
        </Stack>
        <FeedbackHost />
      </View>
    </AccentContext.Provider>
  );
}
