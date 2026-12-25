import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { authApi } from '@/api';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, Field, FormError, Screen, Txt } from '@/ui';

export default function LoginScreen() {
  const router = useRouter();
  const { username: known } = useLocalSearchParams<{ username?: string }>();
  const { signIn } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [username, setUsername] = useState(known ?? '');
  const [password, setPassword] = useState('');

  const submit = async () => {
    if (!username.trim() || !password) { setError('Nhập tên đăng nhập và mật khẩu.'); return; }
    await run(async () => {
      const session = await authApi.login(username.trim(), password);
      // Tài khoản nhân viên được bộ điều hướng tự đưa sang khu làm việc khi phiên đổi
      const staff = session.user.role !== 'Customer';
      if (!staff) { if (router.canGoBack()) router.back(); else router.replace('/'); }
      await signIn(session);
      if (staff) router.replace('/staff');
    });
  };

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <Txt v="title">Đăng nhập</Txt>
        <Txt>Dùng chung tài khoản với trang web của cơ sở.</Txt>
      </View>
      <Field label="Tên đăng nhập" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" />
      <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
      <FormError text={error} />
      <Button title="Đăng nhập" busy={busy} onPress={submit} />
      <Button title="Tạo tài khoản khách hàng" kind="secondary" onPress={() => router.push('/register')} />
      <Button title="Quên mật khẩu" kind="quiet" onPress={() => router.push('/forgot')} />
    </Screen>
  );
}
