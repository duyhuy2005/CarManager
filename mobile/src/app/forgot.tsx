import { useState } from 'react';
import { authApi } from '@/api';
import { checkEmail } from '@/lib/validate';
import { useAction } from '@/state/queries';
import { Button, Field, FormError, Notice, Screen, Txt } from '@/ui';

export default function ForgotScreen() {
  const { busy, error, setError, run } = useAction();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    const problem = checkEmail(email);
    if (problem) { setError(problem); return; }
    if (await run(() => authApi.forgotPassword(email.trim()))) setSent(true);
  };
  return (
    <Screen>
      <Txt>Nhập email đã khai trong tài khoản. Cơ sở gửi một liên kết đặt lại mật khẩu vào email đó, liên kết mở bằng trình duyệt.</Txt>
      <Field label="Email" value={email} onChangeText={(v) => { setEmail(v); setSent(false); }} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={submit} />
      <FormError text={error} />
      {sent ? <Notice tone="good" title="Đã gửi yêu cầu">Nếu email này có trong hệ thống, bạn sẽ nhận được thư trong ít phút. Không thấy thì xem cả mục thư rác.</Notice> : null}
      <Button title={sent ? 'Gửi lại' : 'Gửi liên kết'} busy={busy} onPress={submit} />
      <Txt v="small">Tài khoản không khai email thì gọi cơ sở để được cấp lại mật khẩu.</Txt>
    </Screen>
  );
}
