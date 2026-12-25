import { useLocalSearchParams } from 'expo-router';
import { Phone, UserX } from 'lucide-react-native';
import { useState } from 'react';
import { Linking } from 'react-native';
import { customersApi, type CustomerRow } from '@/api';
import { now, plainDate, withoutAccents } from '@/lib/format';
import { LICENCE_STATUS } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { useAction, useCustomers, useRentals } from '@/state/queries';
import { Badge, Button, Card, confirm, Empty, Field, FormError, Notice, PrivatePhotos, QueryView, Row, Screen, Section, Sheet, Txt } from '@/ui';

export default function CustomerScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useCustomers();
  return (
    <Screen onRefresh={query.refetch}>
      <QueryView query={query}>{(all) => { const c = all.find((x) => x.id === id); return c ? <Body customer={c} /> : <Empty icon={UserX} title="Không tìm thấy khách này" />; }}</QueryView>
    </Screen>
  );
}

function Body({ customer: c }: { customer: CustomerRow }) {
  const licence = useAction();
  const phone = useAction();
  // Danh sách khách từ máy chủ không kèm số chuyến, đếm từ đơn thuê
  const trips = useRentals().data?.filter((r) => r.customerId === c.id && r.status === 'Completed').length;
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const expired = !!c.drivingLicenseExpiry && c.drivingLicenseExpiry.slice(0, 10) < now().format('YYYY-MM-DD');
  const nameDiffers = !!c.drivingLicenseName && withoutAccents(c.drivingLicenseName).toLowerCase().trim() !== withoutAccents(c.fullName).toLowerCase().trim();
  const complete = c.hasLicensePhoto && c.drivingLicenseNumber && c.drivingLicenseClass && c.drivingLicenseExpiry && !expired;

  const approve = async () => {
    if (await confirm({ title: 'Duyệt giấy phép này?', body: 'Bạn đã so ảnh với số, hạng, hạn và họ tên khách khai.', action: 'Duyệt giấy phép' })) await licence.run(() => customersApi.reviewLicence(c.id, true), 'Đã duyệt giấy phép');
  };
  const reject = async () => {
    const problem = checkText(5, 500, 'Lý do')(note);
    if (problem) { licence.setError(problem); return; }
    if (await licence.run(() => customersApi.reviewLicence(c.id, false, note.trim()), 'Đã từ chối, khách được báo gửi lại')) setRejecting(false);
  };
  const verifyPhone = async () => {
    if (await confirm({ title: 'Xác nhận số điện thoại?', body: `Bạn đã gọi ${c.phoneNumber} và đúng là khách nghe máy.`, action: 'Đã gọi, đúng số' })) await phone.run(() => customersApi.verifyPhone(c.id), 'Đã xác nhận số điện thoại');
  };

  return (
    <>
      <Card>
        <Txt v="heading" accessibilityRole="header">{c.fullName}</Txt>
        {c.isActive ? null : <Badge label="Đã khoá" tone="bad" />}
        <Row label="Số điện thoại" value={c.phoneNumber} />
        <Row label="Đã gọi xác nhận"><Badge label={c.isPhoneVerified ? 'Rồi' : 'Chưa'} tone={c.isPhoneVerified ? 'good' : 'warn'} /></Row>
        <Row label="Email" value={c.email} />
        <Row label="Số CCCD" value={c.citizenId} />
        <Row label="Địa chỉ" value={c.address} />
        <Row label="Chuyến đã hoàn tất" value={trips === undefined ? '' : String(trips)} />
        {c.riskNote ? <Notice tone="warn" title="Lưu ý">{c.riskNote}</Notice> : null}
        <FormError text={phone.error} />
        {c.phoneNumber ? <Button title="Gọi khách" icon={Phone} kind="secondary" onPress={() => void Linking.openURL(`tel:${c.phoneNumber}`)} /> : null}
        {c.phoneNumber && !c.isPhoneVerified ? <Button title="Xác nhận đã gọi đúng số" kind="secondary" busy={phone.busy} onPress={verifyPhone} /> : null}
      </Card>
      <Section title="Giấy phép lái xe" action={<Badge {...LICENCE_STATUS[c.drivingLicenseStatus ?? 'None']} />}>
        <Card>
          <Row label="Số" value={c.drivingLicenseNumber} />
          <Row label="Họ tên trên giấy phép" value={c.drivingLicenseName} tone={nameDiffers ? 'bad' : undefined} />
          <Row label="Ngày sinh" value={plainDate(c.drivingLicenseDob)} />
          <Row label="Hạng" value={c.drivingLicenseClass} />
          <Row label="Có giá trị đến" value={plainDate(c.drivingLicenseExpiry)} tone={expired ? 'bad' : undefined} />
          {nameDiffers ? <Notice tone="warn">Họ tên trên giấy phép khác họ tên tài khoản.</Notice> : null}
          {expired ? <Notice tone="bad">Giấy phép đã hết hạn.</Notice> : null}
          {c.hasLicensePhoto ? <PrivatePhotos photos={[{ url: `/api/auth/users/${c.id}/license-photo`, label: 'Mặt trước' }]} /> : <Txt v="small">Khách chưa gửi ảnh.</Txt>}
          {rejecting ? null : <FormError text={licence.error} />}
          {c.drivingLicenseStatus === 'Pending' ? (
            <>
              {complete ? <Button title="Duyệt giấy phép" busy={licence.busy} onPress={approve} /> : <Txt v="small">Thiếu ảnh, số, hạng hoặc hạn sử dụng nên chưa duyệt được.</Txt>}
              <Button title="Từ chối" kind="danger" disabled={licence.busy} onPress={() => { licence.setError(null); setRejecting(true); }} />
            </>
          ) : null}
        </Card>
      </Section>
      <Sheet visible={rejecting} title="Từ chối giấy phép" onClose={() => setRejecting(false)}>
        <Field label="Lý do gửi khách" placeholder="Ảnh mờ, không đọc được số" value={note} onChangeText={setNote} multiline maxLength={500} />
        <FormError text={licence.error} />
        <Button title="Từ chối" kind="danger" busy={licence.busy} onPress={reject} />
      </Sheet>
    </>
  );
}
