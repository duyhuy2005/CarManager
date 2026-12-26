import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Copy, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { rentalsApi, type Rental } from '@/api';
import type { LocalImage } from '@/lib/images';
import { dateTime, money, now, number, shortDateTime, toApi, vn } from '@/lib/format';
import { extraOwed, handover, isDisputed, isOverdue, isReturned, isSigned, LICENCE_STATUS, licenceSent, nextForCustomer, rentDue } from '@/lib/rental';
import { checkText } from '@/lib/validate';
import { transferNote, vietQrPayload } from '@/lib/vietqr';
import { useAuth } from '@/state/auth';
import { useAction, usePolicy, useRentalFees } from '@/state/queries';
import { Button, Card, Choice, color, confirm, DateTimeField, Field, FormError, Notice, PickSheet, QrCode, Row, Sheet, toast, Txt, useAccent } from '@/ui';
import { FACILITY_ADDRESS, openDirections } from '../openDirections';
import { DamageList, HandoverView, SettlementCard } from '../rentalParts';
import { StepCard } from './steps';

/** Việc khách cần làm ở đúng bước hiện tại; mỗi bước chỉ có một nút chính */
export function NextStep({ rental: r }: { rental: Rental }) {
  switch (r.status) {
    case 'PendingConfirmation': return <PendingInfo rental={r} />;
    case 'Confirmed': return isSigned(r) ? <DepositStep rental={r} /> : <SignStep rental={r} />;
    case 'Deposited': return handover(r, 'Delivery') ? <ReceiveStep rental={r} /> : <PickupInfo rental={r} />;
    case 'InProgress': return isReturned(r) ? <SettleStep rental={r} /> : <DrivingStep rental={r} />;
    case 'Completed': return <ReviewStep rental={r} />;
    case 'Cancelled': return (
      <>
        <Notice tone="neutral" title="Đơn đã huỷ">{r.rejectionReason ?? (r.depositReconcilePending ? 'Cơ sở đang đối chiếu khoản cọc bạn đã chuyển.' : 'Bạn có thể đặt xe khác bất cứ lúc nào.')}</Notice>
        {r.rejectionReason && r.depositReconcilePending ? <Notice tone="warn">Cơ sở đang đối chiếu khoản cọc bạn đã chuyển.</Notice> : null}
        <RefundInfo rental={r} />
      </>
    );
    case 'Rejected': return <Notice tone="bad" title="Cơ sở không nhận đơn này">{r.rejectionReason ?? 'Gọi cơ sở để biết thêm.'}</Notice>;
  }
}

function SignStep({ rental: r }: { rental: Rental }) {
  const { user } = useAuth();
  return (
    <StepCard step={6} title="Lập hợp đồng thuê xe" badge={{ label: 'Chưa ký', tone: 'warn' }}>
      <Txt>Cơ sở đã duyệt đơn. Đọc kỹ hợp đồng rồi ký điện tử; ký xong ứng dụng mở luôn phần đặt cọc.</Txt>
      {r.depositDueAt ? <Notice tone="warn">{`Ký hợp đồng và đặt cọc trước ${shortDateTime(r.depositDueAt)}. Quá hạn này đơn tự huỷ.`}</Notice> : null}
      {licenceSent(user?.drivingLicenseStatus) ? null : <Notice tone="warn">Cần gửi ảnh giấy phép lái xe trước khi ký.</Notice>}
    </StepCard>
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
  return (
    <StepCard step={7} title="Đặt cọc bảo đảm" badge={r.depositReportedAt ? { label: 'Chờ đối chiếu', tone: 'warn' } : r.depositCashRequestedAt ? { label: 'Chờ đóng tiền mặt', tone: 'warn' } : { label: 'Đã ký hợp đồng', tone: 'good' }}>
      <DepositPayment rental={r} />
    </StepCard>
  );
}

const depositNote = (r: Rental) => transferNote(`COC ${r.bookingCode}`);

export type DepositMethod = 'bank' | 'cash';
const DEPOSIT_METHODS: { value: DepositMethod; label: string }[] = [{ value: 'bank', label: 'Chuyển khoản' }, { value: 'cash', label: 'Tiền mặt' }];

/** Cách đặt cọc khách đang xem: chưa chọn thì theo việc đã báo, mặc định là chuyển khoản */
export function useDepositMethod(r?: Rental) {
  const [picked, setMethod] = useState<DepositMethod | null>(null);
  const method: DepositMethod = picked ?? (r?.depositCashRequestedAt ? 'cash' : 'bank');
  return { method, setMethod };
}

/** Phần trả tiền cọc: khung bước 7 chỉ tóm tắt, trang đặt cọc truyền thêm cách trả để khách chọn */
export function DepositPayment({ rental: r, method, onMethod }: { rental: Rental; method?: DepositMethod; onMethod?: (method: DepositMethod) => void }) {
  const accent = useAccent();
  const { policy: p, loaded } = usePolicy();
  const address = p.facilityAddress || FACILITY_ADDRESS;
  return (
    <>
      <Row label="Số tiền đặt cọc"><Txt v="heading" tabular style={{ color: accent.main }}>{money(r.depositAmount)}</Txt></Row>
      <Txt v="small">Tiền cọc bảo đảm cho hợp đồng (Điều 2). Cơ sở hoàn lại sau khi nhận xe và đối chiếu, trừ phụ phí, hư hỏng có biên bản và phí huỷ theo thời điểm huỷ.</Txt>
      {r.depositReportedAt ? (
        <Notice tone="info">{`Bạn đã báo chuyển khoản lúc ${dateTime(r.depositReportedAt)}. Nhân viên đang đối chiếu sao kê; đơn chuyển sang Đã đặt cọc sau khi được xác nhận.`}</Notice>
      ) : (
        <>
          {r.depositDueAt ? <Notice tone="warn">{`Xe được giữ đến ${dateTime(r.depositDueAt)}. Quá hạn này chưa đặt cọc, đơn tự huỷ.`}</Notice> : null}
          {r.depositCashRequestedAt ? <Notice tone="good" title="Đã báo đặt cọc tiền mặt">{`Cơ sở đang chờ bạn mang ${money(r.depositAmount)} đến ${address}. Đọc mã đơn cho nhân viên để ghi nhận.`}</Notice> : null}
          {!method || !onMethod ? (r.depositCashRequestedAt ? null : <Txt>Bạn đặt cọc bằng chuyển khoản hoặc tiền mặt.</Txt>)
            : !loaded ? <Txt v="small">Đang tải thông tin nhận cọc.</Txt> : (
              <>
                <Choice label="Cách đặt cọc" options={DEPOSIT_METHODS} value={method} onChange={onMethod} />
                {method === 'bank' ? <BankDeposit rental={r} /> : (
                  <>
                    {r.depositCashRequestedAt ? null : <Txt>{`Bấm nút đặt cọc để báo cơ sở, rồi mang tiền đến ${address}. Nhân viên ghi nhận và cấp phiếu thu, đơn tự chuyển sang bước nhận xe.`}</Txt>}
                    <CopyRow label="Mã đơn" value={r.bookingCode} copy={r.bookingCode} />
                  </>
                )}
              </>
            )}
        </>
      )}
    </>
  );
}

function BankDeposit({ rental: r }: { rental: Rental }) {
  const { user } = useAuth();
  const router = useRouter();
  const { policy: p } = usePolicy();
  const note = depositNote(r);
  return (
    <>
      {p.depositBankBin && p.depositAccountNumber ? (
        <View style={{ gap: 6 }}>
          <QrCode size={232} value={vietQrPayload(p.depositBankBin, p.depositAccountNumber, r.depositAmount, note)} label={`Mã VietQR chuyển ${money(r.depositAmount)}`} />
          <Txt v="small" style={{ textAlign: 'center' }}>Quét bằng ứng dụng ngân hàng, số tiền và nội dung điền sẵn</Txt>
        </View>
      ) : null}
      {p.hasDepositAccount ? (
        <>
          <Row label="Ngân hàng" value={p.depositBankName} />
          <CopyRow label="Số tài khoản" value={p.depositAccountNumber ?? ''} copy={p.depositAccountNumber ?? ''} />
          <Row label="Chủ tài khoản" value={p.depositAccountName} />
        </>
      ) : <Notice tone="info">Cơ sở chưa đăng số tài khoản ở đây. Hỏi nhân viên số tài khoản nhận cọc trước khi chuyển, chuyển xong gửi ảnh biên lai.</Notice>}
      {user?.refundAccountNumber ? <Row label="Tài khoản của bạn" value={`${user.refundBankName ?? ''} đuôi ${user.refundAccountNumber.slice(-4)}`} />
        : <Button title="Đăng ký tài khoản của bạn" kind="secondary" onPress={() => router.push('/account/refund')} />}
      <CopyRow label="Số tiền" value={money(r.depositAmount)} copy={String(r.depositAmount)} />
      <CopyRow label="Nội dung" value={note} copy={note} />
      <Txt v="small">{r.hasDepositProof ? 'Đã có ảnh biên lai. Bấm nút dưới để báo cơ sở.' : 'Chuyển khoản xong, chụp màn hình giao dịch rồi gửi ảnh biên lai. Cơ sở nhận được tiền sẽ báo lại cho bạn.'}</Txt>
    </>
  );
}

/** Nút của trang đặt cọc, theo cách khách đang chọn */
export function DepositAction({ rental: r, method }: { rental: Rental; method: DepositMethod }) {
  const { policy: p, loaded } = usePolicy();
  if (!loaded) return null;
  if (method === 'cash') return r.depositCashRequestedAt ? <Button title="Chỉ đường đến cơ sở" icon={MapPin} onPress={() => openDirections(p.facilityAddress)} /> : <CashDepositButton rental={r} />;
  return <TransferAction rental={r} />;
}

/** Khách chọn đóng tiền mặt: cơ sở được báo ngay, tiền chỉ được ghi khi nhân viên nhận đủ */
function CashDepositButton({ rental: r }: { rental: Rental }) {
  const { busy, error, run } = useAction();
  const request = async () => {
    if (!(await confirm({ title: 'Đặt cọc tiền mặt?', body: `Bạn mang ${money(r.depositAmount)} đến cơ sở${r.depositDueAt ? ` trước ${dateTime(r.depositDueAt)}` : ''}. Quá hạn này cơ sở chưa nhận được tiền thì đơn tự huỷ.`, action: 'Đặt cọc tiền mặt' }))) return;
    await run(() => rentalsApi.requestCashDeposit(r.id), 'Đã báo cơ sở, mang tiền đến là xong');
  };
  return <><FormError text={error} /><Button title={`Đặt cọc ${money(r.depositAmount)} tiền mặt`} busy={busy} onPress={request} /></>;
}

/** Gửi ảnh biên lai xong hỏi báo cơ sở luôn, khách không phải tìm thêm nút thứ hai */
function TransferAction({ rental: r }: { rental: Rental }) {
  const { busy, error, run } = useAction();
  const [picking, setPicking] = useState(false);
  const report = async () => {
    if (!(await confirm({ title: 'Báo đã chuyển cọc?', body: `Cơ sở sẽ tìm khoản ${money(r.depositAmount)} trong sao kê để đối chiếu.`, action: 'Tôi đã chuyển' }))) return;
    await run(() => rentalsApi.reportDeposit(r.id, depositNote(r)), 'Đã báo cho cơ sở');
  };
  const upload = async (image: LocalImage) => {
    if (!(await run(() => rentalsApi.uploadDepositProof(r.id, image), 'Đã gửi ảnh biên lai'))) return;
    // Đợi khung chọn ảnh đóng hẳn: iOS không hiện được hộp hỏi khi khung còn đang đóng
    await new Promise((done) => setTimeout(done, 500));
    await report();
  };
  return (
    <>
      <FormError text={error} />
      {r.hasDepositProof ? <Button title="Tôi đã chuyển khoản cọc" busy={busy} onPress={report} /> : null}
      <Button title={r.hasDepositProof ? 'Đổi ảnh biên lai' : 'Gửi ảnh biên lai'} kind={r.hasDepositProof ? 'secondary' : 'primary'} busy={busy && !r.hasDepositProof} disabled={busy} onPress={() => setPicking(true)} />
      <PickSheet visible={picking} title="Ảnh biên lai chuyển cọc" onClose={() => setPicking(false)} onPicked={upload} />
    </>
  );
}

function PickupInfo({ rental: r }: { rental: Rental }) {
  const { user } = useAuth();
  const router = useRouter();
  const verified = user?.drivingLicenseStatus === 'Verified';
  return (
    <StepCard step={7} title="Thanh toán tiền đặt cọc" badge={{ label: 'Đã đặt cọc', tone: 'good' }}>
      <Row label="Cơ sở đang giữ" value={money(r.depositAmount)} strong />
      <Txt>Cơ sở đang chuẩn bị xe và chụp ảnh hiện trạng 5 góc, ghi số km và mức nhiên liệu. Có đủ hồ sơ thì chuyển sang bước 8, nhận xe.</Txt>
      <Notice tone="info">{`${r.deliveryMethod === 'DoorDelivery' ? 'Cơ sở giao xe đến địa chỉ của bạn' : 'Đến cơ sở nhận xe'} lúc ${dateTime(r.startDate)}. Mang giấy phép lái xe và CCCD gốc${rentDue(r) ? `, chuẩn bị ${money(rentDue(r))} tiền thuê` : ''}.`}</Notice>
      {verified ? null : <Notice tone="warn" title="Giấy phép lái xe chưa được duyệt" action={<Button title="Xem giấy phép đã gửi" kind="secondary" compact onPress={() => router.push({ pathname: '/account/licence', params: { trip: r.id } })} />}>{user?.drivingLicenseClass && user.drivingLicenseExpiry ? 'Cơ sở chỉ giao xe khi giấy phép đã duyệt.' : 'Hồ sơ còn thiếu hạng hoặc ngày hết hạn nên cơ sở chưa duyệt được. Bổ sung để nhận xe đúng giờ.'}</Notice>}
    </StepCard>
  );
}

function ReceiveStep({ rental: r }: { rental: Rental }) {
  const record = handover(r, 'Delivery');
  if (!record) return null;
  // Chép tay nên không cắt 25 ký tự như nội dung trong mã QR, kẻo mất chữ cuối của mã đơn
  const note = `THUE ${r.bookingCode.replace(/-/g, ' ')}`;
  return (
    <StepCard step={8} title="Nhận xe" badge={r.rentPaid ? { label: 'Sẵn sàng bàn giao', tone: 'good' } : { label: 'Chờ trả tiền thuê', tone: 'warn' }}>
      <Txt>Đi một vòng quanh xe, so từng ảnh và số liệu dưới đây với xe thật. Thấy vết xước chưa ghi thì báo nhân viên bổ sung trước khi xác nhận.</Txt>
      <HandoverView rentalId={r.id} record={record} />
      {r.rentPaid ? null : (
        <>
          <Notice tone="warn" title={`Còn ${money(rentDue(r))} tiền thuê`}>{r.rentReportedAt ? `Bạn đã báo trả ${r.rentReportedCash ? 'tiền mặt' : 'chuyển khoản'} lúc ${dateTime(r.rentReportedAt)}. Nhân viên xác nhận xong thì nút nhận xe hiện ra.` : 'Trả tiền mặt cho nhân viên hoặc chuyển khoản với nội dung dưới đây, rồi bấm nút cuối màn hình để báo cơ sở.'}</Notice>
          <CopyRow label="Nội dung" value={note} copy={note} />
        </>
      )}
    </StepCard>
  );
}

const EXTEND_REASON = 300;
function DrivingStep({ rental: r }: { rental: Rental }) {
  const extend = useAction();
  const [asking, setAsking] = useState(false);
  const { policy } = usePolicy();
  // Định mức theo hợp đồng đã ký, không lấy mức cơ sở mới đổi sau này
  const kmPerDay = useRentalFees(r.id).data?.kmLimitPerDay ?? policy.kmLimitPerDay;
  const start = handover(r, 'Delivery');
  const [until, setUntil] = useState(() => vn(r.endDate).add(1, 'day'));
  const [note, setNote] = useState('');
  const late = isOverdue(r);

  const sendExtension = async () => {
    if (await extend.run(() => rentalsApi.requestExtension(r.id, toApi(until), note.trim() || undefined), 'Đã gửi yêu cầu gia hạn')) setAsking(false);
  };
  const openExtend = () => { setNote(''); extend.setError(null); setAsking(true); };

  return (
    <StepCard step={r.returnNotifiedAt ? 10 : 9} title={r.returnNotifiedAt ? 'Trả xe' : 'Đang sử dụng xe'} badge={late ? { label: 'Quá giờ trả xe', tone: 'bad' } : r.returnNotifiedAt ? { label: 'Chờ nghiệm thu', tone: 'warn' } : { label: 'Đang thuê', tone: 'good' }}>
      {r.returnNotifiedAt ? null : (
        <Notice tone={late ? 'bad' : 'info'} title={late ? 'Đã quá giờ trả xe' : `Trả xe trước ${dateTime(r.endDate)}`}>
          {late ? 'Gọi cơ sở ngay để báo giờ trả. Phí trả muộn tính theo hợp đồng.' : 'Cần thêm thời gian thì gửi yêu cầu gia hạn trước giờ trả.'}
        </Notice>
      )}
      {r.extensionRequestedTo ? <Notice tone="info">{`Đang chờ cơ sở trả lời yêu cầu gia hạn đến ${dateTime(r.extensionRequestedTo)}.`}</Notice> : null}
      <Row label="Số km lúc nhận" value={start ? `${number(start.odometerKm)} km` : 'Chưa ghi'} />
      <Row label="Nhiên liệu lúc nhận" value={start ? `${start.fuelLevelPercent}%` : 'Chưa ghi'} />
      <Row label="Quãng đường cả chuyến" value={`${number(r.rentalDays * kmPerDay + (r.addOnExtendedDistanceKm ?? 0))} km`} />
      {policy.hotline ? <Row label="Điện thoại, cứu hộ" value={policy.hotline} /> : null}
      {r.returnNotifiedAt ? (
        <Notice tone="good" title={`Bạn đã báo trả xe lúc ${shortDateTime(r.returnNotifiedAt)}`}>Nhân viên đang kiểm tra thân vỏ, nội thất, chốt số km và nhiên liệu, rồi lập phiếu nghiệm thu. Có phiếu thì chuyến chuyển sang bước 11 để bạn xem và quyết toán.</Notice>
      ) : (
        <Button title={r.extensionRequestedTo ? 'Đổi giờ xin gia hạn' : 'Xin gia hạn'} kind="secondary" onPress={openExtend} />
      )}

      <Sheet visible={asking} title="Xin gia hạn" onClose={() => setAsking(false)}>
        <Txt>Giờ trả hiện tại: {dateTime(r.endDate)}. Tiền thêm tính theo giá ngày trên hợp đồng, chỉ có hiệu lực khi cơ sở xác nhận.</Txt>
        <DateTimeField label="Giờ trả mới" value={until} onChange={setUntil} min={(vn(r.endDate).isAfter(now()) ? vn(r.endDate) : now()).add(30, 'minute')} max={vn(r.endDate).add(30, 'day')} />
        <Field label="Lý do (không bắt buộc)" value={note} onChangeText={setNote} multiline maxLength={EXTEND_REASON} />
        <FormError text={extend.error} />
        <Button title="Gửi yêu cầu" busy={extend.busy} onPress={sendExtension} />
      </Sheet>
    </StepCard>
  );
}

function SettleStep({ rental: r }: { rental: Rental }) {
  const { busy, error, setError, run } = useAction();
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState('');
  const record = handover(r, 'Return');
  const disputed = isDisputed(r);
  const dispute = async () => {
    const problem = checkText(10, 500, 'Nội dung khiếu nại')(reason);
    if (problem) { setError(problem); return; }
    if (await run(() => rentalsApi.dispute(r.id, reason.trim()), 'Đã gửi khiếu nại')) setDisputing(false);
  };
  return (
    <StepCard step={11} title="Phiếu nghiệm thu và quyết toán" badge={disputed ? { label: 'Đang khiếu nại', tone: 'warn' } : { label: 'Chờ bạn xác nhận', tone: 'info' }}>
      {disputed || !r.settlementDueAt ? null : <Notice tone="info">{`Xem và trả lời trước ${dateTime(r.settlementDueAt)}. Quá hạn này, phiếu được coi là đã đồng ý.`}</Notice>}
      <TripUsage rental={r} />
      <SettlementCard rental={r} />
      <DamageList rental={r} />
      {record ? <HandoverView rentalId={r.id} record={record} /> : null}
      {r.disputeResolution ? <Notice tone="info" title="Cơ sở trả lời khiếu nại">{r.disputeResolution}</Notice> : null}
      {!disputing ? <FormError text={error} /> : null}
      {disputed ? <Notice tone="warn" title="Đang xem lại theo khiếu nại của bạn">{r.settlementDisputeReason ?? ''}</Notice> : (
        <>
          {rentDue(r) ? <Notice tone="warn">{`Còn ${money(rentDue(r))} tiền thuê chưa ghi nhận. ${r.rentReportedAt ? 'Bạn đã báo trả, chờ nhân viên xác nhận.' : 'Trả khoản này và báo cơ sở rồi mới quyết toán được.'}`}</Notice> : <Txt v="small">Đồng ý là xác nhận số phụ phí trên phiếu. Sau đó cơ sở chuyển lại phần cọc còn lại, hoặc bạn trả phần vượt cọc nếu có.</Txt>}
          <Button title="Tôi không đồng ý, khiếu nại" kind="secondary" disabled={busy} onPress={() => { setError(null); setDisputing(true); }} />
        </>
      )}
      <Sheet visible={disputing} title="Khiếu nại phiếu nghiệm thu" onClose={() => setDisputing(false)}>
        <Txt>Nói rõ khoản nào chưa đúng và vì sao. Quyết toán tạm dừng đến khi cơ sở trả lời.</Txt>
        <Field label="Nội dung" value={reason} onChangeText={setReason} multiline maxLength={500} />
        <FormError text={error} />
        <Button title="Gửi khiếu nại" busy={busy} onPress={dispute} />
      </Sheet>
    </StepCard>
  );
}

const RATINGS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: ['Rất tệ', 'Tệ', 'Tạm được', 'Tốt', 'Rất tốt'][n - 1] }));
/** Tiền cọc sau khi đơn đóng: đã hoàn, đang chờ chuyển, và nhắc khai tài khoản nếu chưa có */
function RefundInfo({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const { user } = useAuth();
  if (!r.depositRefundAmount) return null;
  if (r.refundPaid) return <Notice tone="good">{`Cơ sở đã hoàn ${money(r.depositRefundAmount)} tiền cọc.`}</Notice>;
  return (
    <>
      <Notice tone="info">{`Cơ sở sẽ hoàn ${money(r.depositRefundAmount)} tiền cọc${user?.refundAccountNumber ? ` vào tài khoản ${user.refundBankName ?? ''} đuôi ${user.refundAccountNumber.slice(-4)}` : ''}.`}</Notice>
      {user?.refundAccountNumber ? null : <Button title="Khai tài khoản nhận hoàn cọc" kind="secondary" onPress={() => router.push('/account/refund')} />}
    </>
  );
}

/** Số km và nhiên liệu lúc giao so với lúc trả */
function TripUsage({ rental: r }: { rental: Rental }) {
  const start = handover(r, 'Delivery');
  const end = handover(r, 'Return');
  const { policy } = usePolicy();
  const kmPerDay = useRentalFees(r.id).data?.kmLimitPerDay ?? policy.kmLimitPerDay;
  if (!start || !end) return null;
  return (
    <Card style={{ backgroundColor: color.bg }}>
      <Row label="Số km giao, trả" value={`${number(start.odometerKm)} → ${number(end.odometerKm)} km`} />
      <Row label="Đã đi" value={`${number(Math.max(0, end.odometerKm - start.odometerKm))} trên ${number(r.rentalDays * kmPerDay + (r.addOnExtendedDistanceKm ?? 0))} km`} />
      <Row label="Nhiên liệu giao, trả" value={`${start.fuelLevelPercent}% → ${end.fuelLevelPercent}%`} tone={end.fuelLevelPercent < start.fuelLevelPercent ? 'warn' : undefined} />
    </Card>
  );
}

function ReviewStep({ rental: r }: { rental: Rental }) {
  const { busy, error, setError, run } = useAction();
  const router = useRouter();
  const extra = extraOwed(r);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const send = async () => {
    if (!rating) { setError('Chọn mức đánh giá.'); return; }
    await run(() => rentalsApi.review(r.id, rating, comment.trim() || undefined), 'Đã gửi đánh giá');
  };
  return (
    <StepCard step={12} title="Hoàn tất hợp đồng" badge={{ label: 'Đã hoàn tất', tone: 'good' }}>
      <SettlementCard rental={r} />
      <RefundInfo rental={r} />
      {extra ? <Notice tone="warn" title={`Còn ${money(extra)} phụ phí vượt tiền cọc`}>Trả cho nhân viên bằng tiền mặt hoặc chuyển khoản. Cơ sở ghi nhận xong thì khoản này tự mất.</Notice> : null}
      {r.hasInvoice ? <Button title="Xem hoá đơn" kind="secondary" onPress={() => router.push({ pathname: '/invoice/[id]', params: { id: r.id } })} /> : <Txt v="small">Cơ sở chưa xuất hoá đơn cho chuyến này.</Txt>}
      {r.myReviewRating ? <Txt v="small">Bạn đã đánh giá {r.myReviewRating} trên 5.</Txt> : (
        <Card style={{ gap: 16 }}>
          <Choice label="Chiếc xe này thế nào" options={RATINGS} value={rating} onChange={setRating} />
          <Field label="Nhận xét (không bắt buộc)" value={comment} onChangeText={setComment} multiline maxLength={500} />
          <FormError text={error} />
          <Button title="Gửi đánh giá" busy={busy} onPress={send} />
        </Card>
      )}
    </StepCard>
  );
}

const OTHER_REASON = 'Lý do khác';
const CANCEL_REASONS = ['Đổi kế hoạch di chuyển', 'Đặt nhầm ngày hoặc giờ', 'Muốn đổi sang xe khác', 'Tìm được phương án khác', OTHER_REASON].map((c) => ({ value: c, label: c }));

/** Huỷ đơn: cho khách thấy số tiền mất trước khi quyết định */
export function CancelButton({ rental: r, compact }: { rental: Rental; compact?: boolean }) {
  const { busy, error, setError, run } = useAction();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof rentalsApi.cancelPreview>> | null>(null);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [detail, setDetail] = useState('');
  const show = async () => {
    setPreview(null);
    setOpen(true);
    await run(async () => setPreview(await rentalsApi.cancelPreview(r.id)));
  };
  const cancel = async () => {
    const more = detail.trim();
    if (!picked) { setError('Chọn lý do huỷ.'); return; }
    if (picked === OTHER_REASON && more.length < 5) { setError('Ghi ngắn gọn lý do huỷ.'); return; }
    const reason = picked === OTHER_REASON ? more : more ? `${picked}: ${more}` : picked;
    if (await run(() => rentalsApi.cancel(r.id, reason), 'Đã huỷ đơn')) setOpen(false);
  };
  return (
    <View>
      <Button title="Huỷ đơn" kind="danger" compact={compact} onPress={show} />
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
            <Choice label="Lý do huỷ" options={CANCEL_REASONS} value={picked} onChange={setPicked} />
            <Field label={picked === OTHER_REASON ? 'Ghi lý do' : 'Ghi thêm (không bắt buộc)'} value={detail} onChangeText={setDetail} multiline maxLength={200} />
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
  const { user } = useAuth();
  const licence = user?.drivingLicenseStatus ?? 'None';
  return (
    <StepCard step={4} title="Chờ cơ sở duyệt đơn" badge={{ label: 'Đang chờ duyệt', tone: 'info' }}>
      <Txt>{nextForCustomer(r)}. Duyệt xong bạn nhận thông báo, hợp đồng hiện ngay tại đây để ký và đặt cọc.</Txt>
      {licenceSent(licence) ? null : <Notice tone="warn" title={`Giấy phép lái xe: ${LICENCE_STATUS[licence].label.toLowerCase()}`}>Gửi ảnh giấy phép ngay bây giờ để không phải chờ ở bước ký hợp đồng.</Notice>}
    </StepCard>
  );
}
