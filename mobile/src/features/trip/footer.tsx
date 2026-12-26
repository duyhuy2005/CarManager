import { useRouter } from 'expo-router';
import { useState } from 'react';
import { rentalsApi, type Rental } from '@/api';
import { FACILITY_ADDRESS } from '@/features/openDirections';
import { dateTime, money, now } from '@/lib/format';
import { handover, isDisputed, isReturned, isSigned, licenceSent, rentalPlate, rentalVehicle, rentDue } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useAction, usePolicy } from '@/state/queries';
import { Button, confirm, Field, FormError, Notice, Row, Sheet } from '@/ui';

/** Bước này khách có việc phải bấm hay chỉ chờ cơ sở; thanh nút cuối màn hình chỉ hiện khi có việc */
export function hasStepAction(r: Rental, licenceStatus?: string) {
  switch (r.status) {
    case 'PendingConfirmation': return !licenceSent(licenceStatus);
    case 'Confirmed': return !isSigned(r) || (!r.depositPaid && !r.depositReportedAt);
    case 'Deposited': return !!handover(r, 'Delivery') && !!r.rentPaid;
    case 'InProgress': return isReturned(r) ? !isDisputed(r) && !rentDue(r) : !r.returnNotifiedAt;
    default: return false;
  }
}

/** Nút chính của bước đang đứng, luôn ở cuối màn hình để khách đi liền mạch từ bước này sang bước sau */
export function StepAction({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { user } = useAuth();
  const { busy, error, run } = useAction();
  const [returning, setReturning] = useState(false);
  const sendLicence = <Button title="Gửi giấy phép lái xe" onPress={() => router.push({ pathname: '/account/licence', params: { trip: r.id } })} />;

  if (r.status === 'PendingConfirmation') return sendLicence;
  if (r.status === 'Confirmed') {
    if (isSigned(r)) return <Button title={r.depositCashRequestedAt ? 'Xem cách đóng cọc' : `Đặt cọc ${money(r.depositAmount)}`} onPress={() => router.push({ pathname: '/deposit/[id]', params: { id: r.id } })} />;
    return licenceSent(user?.drivingLicenseStatus) ? <Button title="Đọc và ký hợp đồng" onPress={() => router.push({ pathname: '/contract/[id]', params: { id: r.id } })} /> : sendLicence;
  }
  if (r.status === 'Deposited') {
    const receive = async () => {
      if (!(await confirm({ title: 'Xác nhận đã nhận xe?', body: 'Bạn đồng ý với số km, mức nhiên liệu và tình trạng xe trong biên bản.', action: 'Tôi đã nhận xe' }))) return;
      await run(() => rentalsApi.confirmDelivery(r.id), 'Đã nhận xe, chúc bạn đi đường an toàn');
    };
    return <><FormError text={error} /><Button title="Tôi đã kiểm tra và nhận xe" busy={busy} onPress={receive} /></>;
  }
  if (isReturned(r)) {
    const agree = async () => {
      if (!(await confirm({ title: 'Đồng ý phiếu nghiệm thu?', body: 'Bạn xác nhận số phụ phí trên phiếu và chuyến thuê hoàn tất.', action: 'Tôi đồng ý' }))) return;
      await run(() => rentalsApi.confirmSettlement(r.id), 'Đã quyết toán chuyến thuê');
    };
    return <><FormError text={error} /><Button title="Tôi đồng ý phiếu nghiệm thu" busy={busy} onPress={agree} /></>;
  }
  return (
    <>
      <Button title="Bàn giao trả xe" onPress={() => setReturning(true)} />
      {returning ? <ReturnSheet rental={r} onClose={() => setReturning(false)} /> : null}
    </>
  );
}

function ReturnSheet({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const { policy } = usePolicy();
  const { busy, error, run } = useAction();
  const [note, setNote] = useState('');
  const send = async () => { if (await run(() => rentalsApi.notifyReturn(r.id, note.trim() || undefined), 'Đã báo cơ sở nghiệm thu xe')) onClose(); };
  return (
    <Sheet visible title="Bàn giao trả xe" onClose={onClose}>
      <Row label="Xe trả" value={`${rentalVehicle(r)} (${rentalPlate(r)})`} />
      <Row label="Nơi trả" value={policy.facilityAddress || FACILITY_ADDRESS} />
      <Row label="Lúc này" value={dateTime(now().toISOString())} />
      <Field label="Lời nhắn (không bắt buộc)" placeholder="Xe đỗ ở bãi cơ sở, chìa khoá gửi nhân viên trực" value={note} onChangeText={setNote} multiline maxLength={300} />
      <Notice tone="info">Bấm khi bạn đã mang xe về cơ sở. Nhân viên kiểm tra thân vỏ, số km, nhiên liệu rồi lập phiếu nghiệm thu để bạn xem lại và nhận hoàn cọc.</Notice>
      <FormError text={error} />
      <Button title="Tôi đã trả xe" busy={busy} onPress={send} />
    </Sheet>
  );
}
