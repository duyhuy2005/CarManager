import { useState } from 'react';
import { authApi } from '@/api';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, confirm, Field, FormError, Notice, Screen } from '@/ui';

export default function DeleteAccountScreen() {
  const { signOut } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const remove = async () => {
    if (!password) { setError('Nhập mật khẩu để xác nhận.'); return; }
    if (!(await confirm({ title: 'Xoá tài khoản này?', body: 'Bạn không đăng nhập lại được nữa và không khôi phục được.', action: 'Xoá tài khoản', danger: true }))) return;
    await run(async () => { await authApi.deleteAccount(password, reason.trim() || undefined); await signOut(); }, 'Đã xoá tài khoản');
  };
  return (
    <Screen>
      <Notice tone="warn" title="Trước khi xoá">Còn đơn chưa kết thúc thì chưa xoá được. Hợp đồng và chứng từ thanh toán vẫn lưu theo thời hạn của Luật Kế toán.</Notice>
      <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      <Field label="Lý do (không bắt buộc)" value={reason} onChangeText={setReason} multiline maxLength={300} />
      <FormError text={error} />
      <Button title="Xoá tài khoản" kind="danger" busy={busy} onPress={remove} />
    </Screen>
  );
}
