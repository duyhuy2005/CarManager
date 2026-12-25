import { useState } from 'react';
import { authApi } from '@/api';
import { checkPassword } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, Card, confirm, Field, FormError, Screen, Section, Txt } from '@/ui';

export default function SecurityScreen() {
  const { replaceToken } = useAuth();
  const change = useAction();
  const devices = useAction();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');

  const save = async () => {
    const problem = !current ? 'Nhập mật khẩu hiện tại.' : checkPassword(next) ?? (next !== again ? 'Hai lần nhập mật khẩu mới chưa giống nhau.' : next === current ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : null);
    if (problem) { change.setError(problem); return; }
    if (await change.run(async () => replaceToken((await authApi.changePassword(current, next)).token), 'Đã đổi mật khẩu')) { setCurrent(''); setNext(''); setAgain(''); }
  };
  const logoutOthers = async () => {
    if (!(await confirm({ title: 'Đăng xuất mọi thiết bị khác?', body: 'Máy này vẫn giữ đăng nhập. Các máy khác phải nhập lại mật khẩu.', action: 'Đăng xuất thiết bị khác' }))) return;
    await devices.run(async () => replaceToken((await authApi.logoutAll()).token), 'Đã đăng xuất các thiết bị khác');
  };
  return (
    <Screen>
      <Section title="Đổi mật khẩu">
        <Card style={{ gap: 16 }}>
          <Field label="Mật khẩu hiện tại" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
          <Field label="Mật khẩu mới" hint="Từ 8 ký tự, có cả chữ và số" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
          <Field label="Nhập lại mật khẩu mới" value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
          <FormError text={change.error} />
          <Button title="Đổi mật khẩu" busy={change.busy} onPress={save} />
        </Card>
      </Section>
      <Section title="Thiết bị khác">
        <Card>
          <Txt>Mất điện thoại hoặc từng đăng nhập ở máy lạ thì đăng xuất hết các thiết bị khác.</Txt>
          <FormError text={devices.error} />
          <Button title="Đăng xuất thiết bị khác" kind="secondary" busy={devices.busy} onPress={logoutOthers} />
        </Card>
      </Section>
    </Screen>
  );
}
