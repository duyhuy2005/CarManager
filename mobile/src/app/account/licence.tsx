import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { authApi } from '@/api';
import type { LocalImage } from '@/lib/images';
import { now, parsePlainDate, plainDate } from '@/lib/format';
import { LICENCE_STATUS, licenceSent } from '@/lib/rental';
import { checkLicenceNumber, checkName } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Badge, Button, Card, Choice, DateField, Field, FormError, Notice, PickSheet, PrivatePhotos, Screen, Section, Txt } from '@/ui';

/** Hạng phổ biến khi thuê xe con; hạng khác nhập tay để không bày 20 nút */
const COMMON = ['B', 'B1', 'B2', 'C1', 'C', 'D1', 'D2', 'D'].map((c) => ({ value: c, label: c }));

export default function LicenceScreen() {
  // Mở từ một chuyến đang chờ thì gửi xong đưa khách về đúng chuyến đó
  const trip = useLocalSearchParams<{ trip?: string }>().trip;
  const router = useRouter();
  const { user, refresh } = useAuth();
  const form = useAction();
  const photo = useAction();
  const [number, setNumber] = useState(user?.drivingLicenseNumber ?? '');
  const [name, setName] = useState(user?.drivingLicenseName ?? user?.fullName ?? '');
  const [birth, setBirth] = useState(plainDate(user?.drivingLicenseDob ?? user?.dateOfBirth));
  const [grade, setGrade] = useState(user?.drivingLicenseClass ?? '');
  const [expiry, setExpiry] = useState(plainDate(user?.drivingLicenseExpiry));
  const [picking, setPicking] = useState(false);
  const [version, setVersion] = useState(0);
  if (!user) return null;
  const status = user.drivingLicenseStatus ?? 'None';
  const hasPhoto = !!user.drivingLicenseFrontImageUrl;
  const missing = !user.drivingLicenseClass || !user.drivingLicenseExpiry;

  const save = async () => {
    const dob = birth.trim() ? parsePlainDate(birth) : undefined;
    const exp = parsePlainDate(expiry);
    const problem = checkLicenceNumber(number) ?? checkName(name)
      ?? (grade.trim() ? null : 'Chọn hạng giấy phép lái xe.')
      ?? (dob === null ? 'Ngày sinh ghi dạng ngày/tháng/năm, ví dụ 25/12/1999.' : null)
      ?? (exp ? null : 'Ngày hết hạn ghi dạng ngày/tháng/năm, đúng như trên giấy phép.')
      ?? (exp && exp < now().format('YYYY-MM-DD') ? 'Giấy phép đã hết hạn nên chưa thuê được xe.' : null);
    if (problem) { form.setError(problem); return; }
    await form.run(async () => {
      await authApi.updateLicence({ drivingLicenseNumber: number.trim(), drivingLicenseName: name.trim(), drivingLicenseDob: dob ?? undefined, drivingLicenseClass: grade.trim().toUpperCase(), drivingLicenseExpiry: exp ?? undefined });
      await refresh();
    }, 'Đã lưu thông tin giấy phép');
  };
  const upload = (image: LocalImage) => photo.run(async () => {
    await authApi.uploadLicencePhoto(image);
    await refresh();
    setVersion((v) => v + 1);
  }, 'Đã gửi ảnh, chờ cơ sở duyệt');

  return (
    <Screen onRefresh={refresh} footer={trip && licenceSent(status) ? <Button title="Tiếp tục chuyến thuê" onPress={() => router.dismissTo({ pathname: '/trip/[id]', params: { id: trip } })} /> : undefined}>
      <Notice tone={LICENCE_STATUS[status].tone} title={LICENCE_STATUS[status].label}>
        {{
          None: 'Điền thông tin và gửi ảnh mặt trước. Cần có ảnh thì mới ký được hợp đồng.',
          Pending: 'Cơ sở đang đối chiếu. Bạn vẫn đặt xe và ký hợp đồng được; giao xe khi giấy phép đã duyệt.',
          Verified: 'Bạn nhận xe được. Sửa thông tin thì cơ sở phải duyệt lại và bạn cần gửi lại ảnh.',
          Rejected: 'Kiểm tra lại thông tin, chụp ảnh rõ cả bốn góc rồi gửi lại.',
        }[status]}
      </Notice>
      {hasPhoto && missing ? <Notice tone="warn" title="Còn thiếu hạng hoặc ngày hết hạn">Điền hai mục này rồi lưu, cơ sở mới duyệt được giấy phép của bạn.</Notice> : null}
      <Section title="Thông tin trên giấy phép">
        <Card style={{ gap: 16 }}>
          <Field label="Số giấy phép" value={number} onChangeText={setNumber} keyboardType="number-pad" maxLength={12} />
          <Field label="Họ và tên" value={name} onChangeText={setName} autoCapitalize="words" />
          <DateField label="Ngày sinh" placeholder="25/12/1999" value={birth} onChangeText={setBirth} />
          <Choice label="Hạng" options={COMMON} value={grade} onChange={setGrade} />
          <Field label="Hạng khác" hint="Ví dụ BE, C1E, FC" value={COMMON.some((c) => c.value === grade) ? '' : grade} onChangeText={setGrade} autoCapitalize="characters" maxLength={4} />
          <DateField label="Có giá trị đến" placeholder="25/12/2032" value={expiry} onChangeText={setExpiry} />
          <FormError text={form.error} />
          <Button title="Lưu thông tin" busy={form.busy} onPress={save} />
        </Card>
      </Section>
      <Section title="Ảnh mặt trước" action={hasPhoto ? <Badge label="Đã có ảnh" tone="good" /> : undefined}>
        <Card>
          <Txt v="small">Đặt giấy phép trên nền tối, chụp thẳng, thấy đủ bốn góc và đọc được số. Ảnh lưu riêng, chỉ nhân viên xử lý đơn mở được và mỗi lần xem đều ghi nhật ký.</Txt>
          {hasPhoto ? <PrivatePhotos key={version} photos={[{ url: `/api/auth/users/${user.id}/license-photo?v=${version}`, label: 'Mặt trước' }]} /> : null}
          <FormError text={photo.error} />
          <Button title={hasPhoto ? 'Gửi ảnh khác' : 'Gửi ảnh giấy phép'} kind={hasPhoto ? 'secondary' : 'primary'} busy={photo.busy} onPress={() => setPicking(true)} />
        </Card>
      </Section>
      <PickSheet visible={picking} title="Ảnh giấy phép lái xe" onClose={() => setPicking(false)} onPicked={upload} />
    </Screen>
  );
}
