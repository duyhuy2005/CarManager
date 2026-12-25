import { useRouter } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api';
import { checkAddress, checkName, checkOptionalEmail, checkPassword, checkPhone, checkUsername, collect } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, CheckRow, Field, FormError, Screen, Txt } from '@/ui';

const EMPTY = { fullName: '', phoneNumber: '', email: '', address: '', username: '', password: '', again: '' };

export default function RegisterScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [form, setForm] = useState(EMPTY);
  const [agreed, setAgreed] = useState(false);
  const [tried, setTried] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const errors = collect({
    fullName: checkName(form.fullName), phoneNumber: checkPhone(form.phoneNumber), email: checkOptionalEmail(form.email), address: checkAddress(form.address),
    username: checkUsername(form.username), password: checkPassword(form.password), again: form.again === form.password ? null : 'Hai lần nhập mật khẩu chưa giống nhau.',
  });
  const shown = tried ? errors : {};

  const submit = async () => {
    setTried(true);
    if (Object.keys(errors).length) { setError('Sửa các ô báo đỏ rồi thử lại.'); return; }
    if (!agreed) { setError('Đọc và đồng ý điều khoản trước khi tạo tài khoản.'); return; }
    await run(async () => {
      const session = await authApi.register({
        username: form.username.trim(), password: form.password, fullName: form.fullName.trim(), phoneNumber: form.phoneNumber.trim(),
        email: form.email.trim() || undefined, address: form.address.trim(), acceptTerms: true,
      });
      // Đóng cả màn tạo tài khoản lẫn màn đăng nhập phía sau
      if (router.canDismiss()) router.dismissAll(); else router.replace('/');
      await signIn(session);
    }, 'Đã tạo tài khoản');
  };

  return (
    <Screen>
      <Txt>Họ tên phải đúng như trên CCCD và giấy phép lái xe, vì sẽ in vào hợp đồng.</Txt>
      <Field label="Họ và tên" value={form.fullName} onChangeText={set('fullName')} error={shown.fullName} autoComplete="name" textContentType="name" autoCapitalize="words" />
      <Field label="Số điện thoại" value={form.phoneNumber} onChangeText={set('phoneNumber')} error={shown.phoneNumber} keyboardType="phone-pad" autoComplete="tel" maxLength={10} />
      <Field label="Email (không bắt buộc)" hint="Dùng để lấy lại mật khẩu" value={form.email} onChangeText={set('email')} error={shown.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field label="Địa chỉ thường trú" value={form.address} onChangeText={set('address')} error={shown.address} autoComplete="street-address" maxLength={255} />
      <Field label="Tên đăng nhập" value={form.username} onChangeText={set('username')} error={shown.username} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" />
      <Field label="Mật khẩu" hint="Từ 8 ký tự, có cả chữ và số" value={form.password} onChangeText={set('password')} error={shown.password} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
      <Field label="Nhập lại mật khẩu" value={form.again} onChangeText={set('again')} error={shown.again} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" />
      <CheckRow checked={agreed} onChange={setAgreed}>Tôi đã đọc và đồng ý điều khoản sử dụng, chính sách đặt cọc, huỷ đơn và xử lý dữ liệu cá nhân của cơ sở</CheckRow>
      <Button title="Đọc điều khoản" kind="quiet" onPress={() => router.push('/account/privacy')} />
      <FormError text={error} />
      <Button title="Tạo tài khoản" busy={busy} onPress={submit} />
    </Screen>
  );
}
