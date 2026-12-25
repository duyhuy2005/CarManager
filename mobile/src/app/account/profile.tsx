import { useState } from 'react';
import { authApi } from '@/api';
import { parsePlainDate, plainDate } from '@/lib/format';
import { checkEmail, checkName, checkPhone } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Badge, Button, Card, Choice, DateField, Field, FormError, Screen, Section, Txt } from '@/ui';

const GENDERS = ['Nam', 'Nữ', 'Khác'].map((g) => ({ value: g, label: g }));

export default function ProfileScreen() {
  const { user, isCustomer } = useAuth();
  return (
    <Screen>
      <Identity />
      <PhoneForm key={`p${user?.phoneNumber}`} />
      {isCustomer || user?.email ? <EmailForm key={`e${user?.email}`} /> : null}
    </Screen>
  );
}

function Identity() {
  const { user, refresh } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [name, setName] = useState(user?.fullName ?? '');
  const [birth, setBirth] = useState(plainDate(user?.dateOfBirth));
  const [gender, setGender] = useState<string | null>(user?.gender ?? null);
  const [address, setAddress] = useState(user?.address ?? '');

  const save = async () => {
    const problem = checkName(name);
    const iso = birth.trim() ? parsePlainDate(birth) : undefined;
    if (problem) { setError(problem); return; }
    if (iso === null) { setError('Ngày sinh ghi dạng ngày/tháng/năm, ví dụ 25/12/1999.'); return; }
    await run(async () => {
      await authApi.updateProfile({ fullName: name.trim(), dateOfBirth: iso, gender: gender ?? undefined, address: address.trim() });
      await refresh();
    }, 'Đã lưu thông tin');
  };
  return (
    <Section title="Người thuê">
      <Card style={{ gap: 16 }}>
        <Field label="Họ và tên" hint="Đúng như trên CCCD" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
        <DateField label="Ngày sinh" placeholder="25/12/1999" value={birth} onChangeText={setBirth} />
        <Choice label="Giới tính" options={GENDERS} value={gender} onChange={setGender} />
        <Field label="Địa chỉ thường trú" value={address} onChangeText={setAddress} maxLength={255} multiline />
        <FormError text={error} />
        <Button title="Lưu thông tin" busy={busy} onPress={save} />
      </Card>
    </Section>
  );
}

function PhoneForm() {
  const { user, refresh } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [phone, setPhone] = useState(user?.phoneNumber ?? '');
  const save = async () => {
    const problem = checkPhone(phone);
    if (problem) { setError(problem); return; }
    await run(async () => { await authApi.updatePhone(phone.trim()); await refresh(); }, 'Đã lưu số điện thoại');
  };
  return (
    <Section title="Số điện thoại" action={<Badge label={user?.isPhoneVerified ? 'Đã xác nhận' : 'Chưa xác nhận'} tone={user?.isPhoneVerified ? 'good' : 'warn'} />}>
      <Card style={{ gap: 16 }}>
        <Field label="Số điện thoại" hint="Nhân viên gọi xác nhận số này khi duyệt đơn" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} autoComplete="tel" />
        <FormError text={error} />
        <Button title="Đổi số điện thoại" kind="secondary" busy={busy} disabled={phone.trim() === (user?.phoneNumber ?? '')} onPress={save} />
      </Card>
    </Section>
  );
}

function EmailForm() {
  const { user, refresh } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [email, setEmail] = useState(user?.email ?? '');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const changed = email.trim() !== (user?.email ?? '');

  const save = async () => {
    const problem = checkEmail(email);
    if (problem) { setError(problem); return; }
    await run(async () => { await authApi.updateEmail(email.trim()); await refresh(); }, 'Đã lưu email');
  };
  const send = async () => { if (await run(authApi.sendEmailCode, 'Đã gửi mã vào email')) setCodeSent(true); };
  const verify = async () => {
    if (!/^\d{6}$/.test(code)) { setError('Mã xác nhận gồm 6 chữ số.'); return; }
    await run(async () => { await authApi.verifyEmail(code); await refresh(); setCodeSent(false); }, 'Đã xác nhận email');
  };
  return (
    <Section title="Email" action={user?.email ? <Badge label={user.isEmailVerified ? 'Đã xác nhận' : 'Chưa xác nhận'} tone={user.isEmailVerified ? 'good' : 'warn'} /> : undefined}>
      <Card style={{ gap: 16 }}>
        <Field label="Email" hint="Dùng để lấy lại mật khẩu" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        {codeSent && !changed ? <Field label="Mã xác nhận" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" /> : null}
        <FormError text={error} />
        {changed ? <Button title="Lưu email" kind="secondary" busy={busy} onPress={save} />
          : user?.email && !user.isEmailVerified ? (
            <>
              {codeSent ? <Button title="Xác nhận email" busy={busy} onPress={verify} /> : null}
              <Button title={codeSent ? 'Gửi lại mã' : 'Gửi mã xác nhận'} kind="secondary" busy={busy && !codeSent} disabled={busy} onPress={send} />
              {codeSent ? <Txt v="small">Mỗi lần gửi lại cách nhau ít nhất 1 phút.</Txt> : null}
            </>
          ) : null}
      </Card>
    </Section>
  );
}
