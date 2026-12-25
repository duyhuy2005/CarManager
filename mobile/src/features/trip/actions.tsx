import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Copy, FileText } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { rentalsApi, type Rental } from '@/api';
import type { LocalImage } from '@/lib/images';
import { dateTime, money, now, shortDateTime, toApi, vn } from '@/lib/format';
import { handover, isDisputed, isOverdue, isReturned, isSigned, LICENCE_STATUS, nextForCustomer, rentDue } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { transferNote, vietQrPayload } from '@/lib/vietqr';
import { useAuth } from '@/state/auth';
import { useAction, usePolicy } from '@/state/queries';
import { Button, Card, Choice, color, confirm, DateTimeField, Field, FormError, Notice, PickSheet, QrCode, Row, Section, Sheet, toast, Txt, useAccent } from '@/ui';
import { DamageList, HandoverView, SettlementCard } from '../rentalParts';

/** Việc khách cần làm ở đúng bước hiện tại; mỗi bước chỉ có một nút chính */
export function NextStep({ rental: r }: { rental: Rental }) {
  switch (r.status) {
    case 'PendingConfirmation': return <PendingInfo rental={r} />;
    case 'Confirmed': return isSigned(r) ? <DepositStep rental={r} /> : <SignStep rental={r} />;
    case 'Deposited': return handover(r, 'Delivery') ? <ReceiveStep rental={r} /> : <PickupInfo rental={r} />;
    case 'InProgress': return isReturned(r) ? <SettleStep rental={r} /> : <DrivingStep rental={r} />;
    case 'Completed': return <ReviewStep rental={r} />;
    case 'Cancelled': return <Notice tone="neutral" title="Đơn đã huỷ">{r.depositReconcilePending ? 'Cơ sở đang đối chiếu khoản cọc bạn đã chuyển.' : r.depositRefundAmount ? `Cọc được hoàn: ${money(r.depositRefundAmount)}${r.refundPaid ? ', đã chuyển' : ', chờ chuyển khoản'}.` : 'Bạn có thể đặt xe khác bất cứ lúc nào.'}</Notice>;
    case 'Rejected': return <Notice tone="bad" title="Cơ sở không nhận đơn này">{r.rejectionReason ?? 'Gọi cơ sở để biết thêm.'}</Notice>;
  }
}

function SignStep({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { user } = useAuth();
  const ready = user?.drivingLicenseStatus === 'Pending' || user?.drivingLicenseStatus === 'Verified';
  return (
    <Section title="Ký hợp đồng thuê xe">
      <Card>
        <Txt>Đơn đã được duyệt. Đọc kỹ hợp đồng rồi ký để chuyển sang bước đặt cọc.</Txt>
        {r.depositDueAt ? <Notice tone="warn">{`Ký hợp đồng và đặt cọc trước ${shortDateTime(r.depositDueAt)}. Quá hạn này đơn tự huỷ.`}</Notice> : null}
        {ready ? <Button title="Đọc và ký hợp đồng" icon={FileText} onPress={() => router.push({ pathname: '/contract/[id]', params: { id: r.id } })} />
          : <><Notice tone="warn">Cần gửi ảnh giấy phép lái xe trước khi ký.</Notice><Button title="Gửi giấy phép lái xe" onPress={() => router.push('/account/licence')} /></>}
      </Card>
    </Section>
  );
}

function CopyRow({ label, value, copy }: { label: string; value: string; copy: string }) {
  const accent = useAccent();
  return (
    <Row label={label}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Chép ${label.toLowerCase()} ${value}`} hitSlop={12} onPress={async () => { await Clipboard.setStringAsync(copy); toast(`Đã chép ${label.toLowerCase()}`); }} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexShrink: 1 }}>
        <Txt v="label" tabular style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Txt>
        <Copy size={16} color={accent.main} strokeWidth={1.75} />
      </Pressable>
    </Row>
  );
}

function DepositStep({ rental: r }: { rental: Rental }) {
  const { policy: p, loaded } = usePolicy();
  const { busy, error, run } = useAction();
  const [picking, setPicking] = useState(false);
  const note = transferNote(`COC ${r.bookingCode}`);

  if (r.depositReportedAt) return <Notice tone="info" title="Cơ sở đang đối chiếu tiền cọc">{`Bạn báo đã chuyển lúc ${shortDateTime(r.depositReportedAt)}. Đơn chuyển sang bước nhận xe ngay khi cơ sở thấy tiền về.`}</Notice>;
  if (loaded && !p.hasDepositAccount) {
    return <Notice tone="info" title="Đặt cọc tại cơ sở">{`Mang ${money(r.depositAmount)} đến cơ sở để đặt cọc${r.depositDueAt ? ` trước ${shortDateTime(r.depositDueAt)}` : ''}, nhân viên ghi nhận ngay vào đơn này.`}</Notice>;
  }
  const upload = (image: LocalImage) => run(() => rentalsApi.uploadDepositProof(r.id, image), 'Đã gửi ảnh biên lai');
  const report = async () => {
    if (!(await confirm({ title: 'Báo đã chuyển cọc?', body: `Cơ sở sẽ tìm khoản ${money(r.depositAmount)} trong sao kê để đối chiếu.`, action: 'Tôi đã chuyển' }))) return;
    await run(() => rentalsApi.reportDeposit(r.id, note), 'Đã báo cho cơ sở');
  };
  return (
    <Section title="Chuyển tiền cọc">
      <Card>
        {r.depositDueAt ? <Notice tone="warn">{`Xe được giữ đến ${shortDateTime(r.depositDueAt)}. Quá hạn này chưa đặt cọc, đơn tự huỷ.`}</Notice> : null}
        <Txt>Mở ứng dụng ngân hàng, quét mã hoặc chép thông tin bên dưới. Ghi đúng nội dung để cơ sở đối chiếu nhanh.</Txt>
        {p.depositBankBin && p.depositAccountNumber ? (
          <QrCode size={232} value={vietQrPayload(p.depositBankBin, p.depositAccountNumber, r.depositAmount, note)} label={`Mã VietQR chuyển ${money(r.depositAmount)}`} />
        ) : null}
        <Row label="Ngân hàng" value={p.depositBankName} />
        <CopyRow label="Số tài khoản" value={p.depositAccountNumber ?? ''} copy={p.depositAccountNumber ?? ''} />
        <Row label="Chủ tài khoản" value={p.depositAccountName} />
        <CopyRow label="Số tiền" value={money(r.depositAmount)} copy={String(r.depositAmount)} />
        <CopyRow label="Nội dung" value={note} copy={note} />
        <FormError text={error} />
        <Button title={r.hasDepositProof ? 'Đổi ảnh biên lai' : 'Gửi ảnh biên lai'} kind={r.hasDepositProof ? 'secondary' : 'primary'} busy={busy && !r.hasDepositProof} disabled={busy} onPress={() => setPicking(true)} />
        {r.hasDepositProof ? <Button title="Tôi đã chuyển khoản" busy={busy} onPress={report} /> : <Txt v="small">Gửi ảnh biên lai xong thì báo cơ sở đã chuyển.</Txt>}
      </Card>
      <PickSheet visible={picking} title="Ảnh biên lai chuyển cọc" onClose={() => setPicking(false)} onPicked={upload} />
    </Section>
  );
}

function PickupInfo({ rental: r }: { rental: Rental }) {
  return (
    <Notice tone="good" title="Đã nhận cọc, xe được giữ cho bạn">
      {`${r.deliveryMethod === 'DoorDelivery' ? 'Cơ sở giao xe đến địa chỉ của bạn' : 'Đến cơ sở nhận xe'} lúc ${dateTime(r.startDate)}. Mang giấy phép lái xe và CCCD gốc, chuẩn bị ${money(rentDue(r))} tiền thuê.`}
    </Notice>
  );
}

function ReceiveStep({ rental: r }: { rental: Rental }) {
  const { busy, error, run } = useAction();
  const record = handover(r, 'Delivery');
  if (!record) return null;
  const receive = async () => {
    if (!(await confirm({ title: 'Xác nhận đã nhận xe?', body: 'Bạn đồng ý với số km, mức nhiên liệu và tình trạng xe trong biên bản.', action: 'Tôi đã nhận xe' }))) return;
    await run(() => rentalsApi.confirmDelivery(r.id), 'Đã nhận xe, chúc bạn đi đường an toàn');
  };
  return (
    <Section title="Kiểm tra trước khi nhận xe">
      <Txt>Đi một vòng quanh xe, so từng ảnh và số liệu dưới đây với xe thật. Thấy vết xước chưa ghi thì báo nhân viên bổ sung trước khi xác nhận.</Txt>
      <HandoverView rentalId={r.id} record={record} />
      <FormError text={error} />
      {r.rentPaid ? <Button title="Tôi đã nhận xe" busy={busy} onPress={receive} /> : <Notice tone="warn" title={`Còn ${money(rentDue(r))} tiền thuê`}>Trả tiền thuê cho nhân viên. Nút nhận xe hiện ra khi khoản này được ghi nhận.</Notice>}
    </Section>
  );
}

const EXTEND_REASON = 300;
function DrivingStep({ rental: r }: { rental: Rental }) {
  const extend = useAction();
  const notify = useAction();
  const [sheet, setSheet] = useState<'extend' | 'return' | null>(null);
  const [until, setUntil] = useState(() => vn(r.endDate).add(1, 'day'));
  const [note, setNote] = useState('');
  const late = isOverdue(r);

  const sendExtension = async () => {
    if (await extend.run(() => rentalsApi.requestExtension(r.id, toApi(until), note.trim() || undefined), 'Đã gửi yêu cầu gia hạn')) setSheet(null);
  };
  const sendReturn = async () => { if (await notify.run(() => rentalsApi.notifyReturn(r.id, note.trim() || undefined), 'Đã báo cơ sở')) setSheet(null); };
  const open = (which: 'extend' | 'return') => { setNote(''); extend.setError(null); notify.setError(null); setSheet(which); };

  return (
    <Section title="Đang thuê xe">
      <Notice tone={late ? 'bad' : 'info'} title={late ? 'Đã quá giờ trả xe' : `Trả xe trước ${dateTime(r.endDate)}`}>
        {late ? 'Gọi cơ sở ngay để báo giờ trả. Phí trả muộn tính theo hợp đồng.' : 'Cần thêm thời gian thì gửi yêu cầu gia hạn trước giờ trả.'}
      </Notice>
      {r.extensionRequestedTo ? <Notice tone="info">{`Đang chờ cơ sở trả lời yêu cầu gia hạn đến ${dateTime(r.extensionRequestedTo)}.`}</Notice> : null}
      {r.returnNotifiedAt ? <Notice tone="good">{`Bạn đã báo trả xe lúc ${shortDateTime(r.returnNotifiedAt)}. Nhân viên lập phiếu nghiệm thu khi nhận xe.`}</Notice>
        : <Button title="Báo sắp trả xe" onPress={() => open('return')} />}
      <Button title={r.extensionRequestedTo ? 'Đổi giờ xin gia hạn' : 'Xin gia hạn'} kind="secondary" onPress={() => open('extend')} />

      <Sheet visible={sheet === 'extend'} title="Xin gia hạn" onClose={() => setSheet(null)}>
        <Txt>Giờ trả hiện tại: {dateTime(r.endDate)}. Cơ sở kiểm tra lịch xe rồi báo lại tiền thuê thêm.</Txt>
        <DateTimeField label="Giờ trả mới" value={until} onChange={setUntil} min={(vn(r.endDate).isAfter(now()) ? vn(r.endDate) : now()).add(30, 'minute')} max={vn(r.endDate).add(30, 'day')} />
        <Field label="Lý do (không bắt buộc)" value={note} onChangeText={setNote} multiline maxLength={EXTEND_REASON} />
        <FormError text={extend.error} />
        <Button title="Gửi yêu cầu" busy={extend.busy} onPress={sendExtension} />
      </Sheet>
      <Sheet visible={sheet === 'return'} title="Báo sắp trả xe" onClose={() => setSheet(null)}>
        <Txt>Nhân viên sẽ chuẩn bị nhận xe. Phiếu nghiệm thu chỉ lập khi xe về đến cơ sở.</Txt>
        <Field label="Lời nhắn (không bắt buộc)" placeholder="Khoảng 15 giờ tôi đến" value={note} onChangeText={setNote} multiline maxLength={300} />
        <FormError text={notify.error} />
        <Button title="Báo cơ sở" busy={notify.busy} onPress={sendReturn} />
      </Sheet>
    </Section>
  );
}

function SettleStep({ rental: r }: { rental: Rental }) {
  const { busy, error, setError, run } = useAction();
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState('');
  const record = handover(r, 'Return');
  const disputed = isDisputed(r);
  const agree = async () => {
    if (!(await confirm({ title: 'Đồng ý quyết toán?', body: 'Sau khi đồng ý, chuyến kết thúc và cơ sở chuyển lại phần cọc còn lại.', action: 'Tôi đồng ý' }))) return;
    await run(() => rentalsApi.confirmSettlement(r.id), 'Đã quyết toán chuyến thuê');
  };
  const dispute = async () => {
    const problem = checkText(10, 500, 'Nội dung khiếu nại')(reason);
    if (problem) { setError(problem); return; }
    if (await run(() => rentalsApi.dispute(r.id, reason.trim()), 'Đã gửi khiếu nại')) setDisputing(false);
  };
  return (
    <Section title="Phiếu nghiệm thu trả xe">
      {disputed || !r.settlementDueAt ? null : <Notice tone="info">{`Xem và trả lời trước ${dateTime(r.settlementDueAt)}. Quá hạn này, phiếu được coi là đã đồng ý.`}</Notice>}
      <SettlementCard rental={r} />
      <DamageList rental={r} />
      {record ? <HandoverView rentalId={r.id} record={record} /> : null}
      {r.disputeResolution ? <Notice tone="info" title="Cơ sở trả lời khiếu nại">{r.disputeResolution}</Notice> : null}
      {!disputing ? <FormError text={error} /> : null}
      {disputed ? <Notice tone="warn" title="Đang xem lại theo khiếu nại của bạn">{r.settlementDisputeReason ?? ''}</Notice> : (
        <>
          {rentDue(r) ? <Notice tone="warn">{`Còn ${money(rentDue(r))} tiền thuê chưa ghi nhận. Trả khoản này rồi mới quyết toán được.`}</Notice> : <Button title="Đồng ý quyết toán" busy={busy} onPress={agree} />}
          <Button title="Không đồng ý với phiếu này" kind="secondary" disabled={busy} onPress={() => { setError(null); setDisputing(true); }} />
        </>
      )}
      <Sheet visible={disputing} title="Khiếu nại phiếu nghiệm thu" onClose={() => setDisputing(false)}>
        <Txt>Nói rõ khoản nào chưa đúng và vì sao. Quyết toán tạm dừng đến khi cơ sở trả lời.</Txt>
        <Field label="Nội dung" value={reason} onChangeText={setReason} multiline maxLength={500} />
        <FormError text={error} />
        <Button title="Gửi khiếu nại" busy={busy} onPress={dispute} />
      </Sheet>
    </Section>
  );
}

const RATINGS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: ['Rất tệ', 'Tệ', 'Tạm được', 'Tốt', 'Rất tốt'][n - 1] }));
function ReviewStep({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { busy, error, setError, run } = useAction();
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const send = async () => {
    if (!rating) { setError('Chọn mức đánh giá.'); return; }
    await run(() => rentalsApi.review(r.id, rating, comment.trim() || undefined), 'Đã gửi đánh giá');
  };
  return (
    <Section title="Chuyến đã hoàn tất">
      <SettlementCard rental={r} />
      {r.depositRefundAmount > 0 ? <Notice tone={r.refundPaid ? 'good' : 'info'}>{r.refundPaid ? `Cơ sở đã hoàn ${money(r.depositRefundAmount)} tiền cọc.` : `Cơ sở sẽ chuyển ${money(r.depositRefundAmount)} vào tài khoản nhận hoàn cọc của bạn.`}</Notice> : null}
      {r.depositRefundAmount > 0 && !r.refundPaid && !r.customerRefundAccountNumber ? <Button title="Khai tài khoản nhận hoàn cọc" kind="secondary" onPress={() => router.push('/account/refund')} /> : null}
      {r.hasInvoice ? <Button title="Xem hoá đơn" kind="secondary" onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: r.id } })} /> : null}
      {r.myReviewRating ? <Txt v="small">Bạn đã đánh giá {r.myReviewRating} trên 5.</Txt> : (
        <Card style={{ gap: 16 }}>
          <Choice label="Chiếc xe này thế nào" options={RATINGS} value={rating} onChange={setRating} />
          <Field label="Nhận xét (không bắt buộc)" value={comment} onChangeText={setComment} multiline maxLength={500} />
          <FormError text={error} />
          <Button title="Gửi đánh giá" busy={busy} onPress={send} />
        </Card>
      )}
    </Section>
  );
}

/** Huỷ đơn: cho khách thấy số tiền mất trước khi quyết định */
export function CancelButton({ rental: r }: { rental: Rental }) {
  const { busy, error, setError, run } = useAction();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof rentalsApi.cancelPreview>> | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const show = async () => {
    setPreview(null);
    setOpen(true);
    await run(async () => setPreview(await rentalsApi.cancelPreview(r.id)));
  };
  const cancel = async () => {
    if (reason.trim().length < 5) { setError('Ghi ngắn gọn lý do huỷ.'); return; }
    if (await run(() => rentalsApi.cancel(r.id, reason.trim()), 'Đã huỷ đơn')) setOpen(false);
  };
  return (
    <View>
      <Button title="Huỷ đơn" kind="danger" onPress={show} />
      <Sheet visible={open} title="Huỷ đơn này?" onClose={() => setOpen(false)}>
        {preview ? (
          <>
            {preview.heldDeposit ? (
              <Card style={{ backgroundColor: color.bg }}>
                <Row label="Cọc cơ sở đang giữ" value={money(preview.heldDeposit)} />
                <Row label="Phí huỷ" value={money(preview.fee)} tone={preview.fee ? 'bad' : undefined} />
                <Row label="Bạn được hoàn" value={money(preview.refund)} strong />
              </Card>
            ) : null}
            <Txt>{preview.rule}</Txt>
            {preview.awaitingReconcile ? <Notice tone="warn">Bạn đã báo chuyển cọc. Cơ sở đối chiếu sao kê xong sẽ hoàn theo quy định trên.</Notice> : null}
            <Field label="Lý do huỷ" value={reason} onChangeText={setReason} multiline maxLength={300} />
          </>
        ) : null}
        <FormError text={error} />
        {preview ? <Button title="Huỷ đơn" kind="danger" busy={busy} onPress={cancel} /> : <Button title="Xem lại phí huỷ" kind="secondary" busy={busy} onPress={show} />}
        <Button title="Giữ đơn" kind="secondary" onPress={() => setOpen(false)} />
      </Sheet>
    </View>
  );
}

function PendingInfo({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { user } = useAuth();
  const licence = user?.drivingLicenseStatus ?? 'None';
  if (licence === 'Verified' || licence === 'Pending') {
    return <Notice tone="info" title={nextForCustomer(r)}>Bạn sẽ nhận thông báo khi đơn được duyệt. Giữ điện thoại để nhân viên gọi xác nhận.</Notice>;
  }
  return (
    <Notice
      tone="warn"
      title={`Giấy phép lái xe: ${LICENCE_STATUS[licence].label.toLowerCase()}`}
      action={<Button title="Gửi giấy phép lái xe" kind="secondary" compact onPress={() => router.push('/account/licence')} />}
    >
      Cơ sở đã nhận đơn nhưng chỉ duyệt khi giấy phép lái xe của bạn được xác thực.
    </Notice>
  );
}
