import { useRef, useState } from 'react';
import { View } from 'react-native';
import { partnersApi, type PartnerStatus } from '@/api';
import { errorText } from '@/api';
import { toDataUrl, type LocalImage } from '@/lib/images';
import { dateTime, now, parsePlainDate } from '@/lib/format';
import { checkName, checkOptionalEmail, checkPhone } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Badge, Button, Card, CheckRow, Choice, DateField, Field, FormError, Notice, NumberField, PhotoSlot, Row, Screen, Section, Stepper, Txt, type SlotState } from '@/ui';

const options = (...values: string[]) => values.map((v) => ({ value: v, label: v }));
const MAKES = options('Toyota', 'Hyundai', 'Kia', 'Honda', 'Mazda', 'VinFast', 'Ford', 'Mitsubishi', 'Khác');
const SEATS = [4, 5, 7, 8].map((n) => ({ value: n, label: `${n} chỗ` }));
const CAR_PHOTOS = [
  ['frontPhotoUrl', 'Đầu xe'], ['rearPhotoUrl', 'Đuôi xe'], ['leftSidePhotoUrl', 'Bên trái'], ['rightSidePhotoUrl', 'Bên phải'], ['interiorPhotoUrl', 'Nội thất'], ['odometerPhotoUrl', 'Đồng hồ ODO'],
] as const;
const DOCUMENTS = [
  ['registrationDocUrl', 'Đăng ký xe (cà-vẹt)'], ['inspectionCertificateUrl', 'Giấy đăng kiểm'], ['proofOfOwnershipDocUrl', 'Giấy uỷ quyền (nếu có)'], ['insuranceDocUrl', 'Bảo hiểm xe'],
] as const;
const STEPS = ['Chủ xe', 'Phương tiện', 'Giấy tờ', 'Mong muốn'];
const BENEFITS = [
  ['Chủ xe nhận 70% – 85%', 'Chia theo doanh thu thuê thuần thực tế, không tính tiền cọc.'],
  ['Cơ sở lo vận hành', 'Cơ sở xét người thuê, lập hợp đồng điện tử và biên bản bàn giao xe.'],
  ['Đối soát ngày 05 hằng tháng', 'Chốt số liệu từng chuyến rồi chuyển khoản cho chủ xe.'],
];
const PRIVACY = [
  'Mục đích: xác minh chủ xe, quyền khai thác xe, ký hợp đồng hợp tác và chuyển tiền đối soát.',
  'Phạm vi: chỉ dùng trong cơ sở và cung cấp cho cơ quan có thẩm quyền hoặc bảo hiểm khi xử lý sự cố; không chia sẻ thương mại cho bên thứ ba.',
  'Thời gian lưu: suốt hợp đồng và 05 đến 10 năm sau khi chấm dứt, phục vụ kế toán, thuế và giải quyết tranh chấp.',
  'Người được xem: quản trị viên có thẩm quyền xem đầy đủ; nhân viên chỉ xem dữ liệu đã che một phần.',
];

export default function PartnerScreen() {
  const { user } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [step, setStep] = useState(0);
  const [code, setCode] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '', phoneNumber: user?.phoneNumber ?? '', citizenId: '', birth: '', email: user?.email ?? '', permanentAddress: '', contactAddress: '',
    bankAccountNumber: '', bankName: '', bankBranch: '',
    model: '', variant: '', licensePlate: '', color: '', vehicleDescription: '', specialRequests: '', notes: '',
  });
  const [make, setMake] = useState<string | null>(null);
  const [year, setYear] = useState(2023);
  const [seats, setSeats] = useState(5);
  const [gear, setGear] = useState('Tự động');
  const [fuel, setFuel] = useState('Xăng');
  const [odo, setOdo] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [duration, setDuration] = useState('1 năm');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeData, setAgreeData] = useState(false);
  const [slots, setSlots] = useState<Record<string, SlotState | undefined>>({});
  const files = useRef<Record<string, string>>({});
  const thisYear = now().year();

  const text = (key: keyof typeof form) => ({ value: form[key], onChangeText: (v: string) => setForm((f) => ({ ...f, [key]: v })) });
  const attach = (key: string) => async (image: LocalImage) => {
    delete files.current[key];
    setSlots((s) => ({ ...s, [key]: { status: 'uploading', localUri: image.uri } }));
    try {
      files.current[key] = await toDataUrl(image);
      setSlots((s) => ({ ...s, [key]: { status: 'done', localUri: image.uri } }));
    } catch (e) {
      setSlots((s) => ({ ...s, [key]: { status: 'failed', localUri: image.uri, error: errorText(e) } }));
    }
  };

  const problemAt = (n: number): string | null => {
    if (n === 0) {
      return checkName(form.fullName) ?? checkPhone(form.phoneNumber)
        ?? (/^\d{12}$/.test(form.citizenId.trim()) ? null : 'Số CCCD gồm 12 chữ số.')
        ?? (!form.birth.trim() || parsePlainDate(form.birth) ? null : 'Ngày sinh ghi dạng ngày/tháng/năm.')
        ?? checkOptionalEmail(form.email) ?? (form.permanentAddress.trim() ? null : 'Nhập địa chỉ thường trú.');
    }
    if (n === 1) {
      return (make ? null : 'Chọn hãng xe.') ?? (form.model.trim() ? null : 'Nhập dòng xe.') ?? (form.licensePlate.trim() ? null : 'Nhập biển số xe.')
        ?? (odo === null || odo > 1_000_000 ? 'Nhập số km trên đồng hồ, tối đa 1.000.000.' : null)
        ?? (price === null || price < 100_000 || price > 20_000_000 ? 'Giá mong muốn từ 100.000 đ đến 20.000.000 đ một ngày.' : null);
    }
    if (n === 3) return agreeTerms && agreeData ? null : 'Cần xác nhận cam đoan và đồng ý xử lý dữ liệu cá nhân.';
    return null;
  };
  const loading = Object.values(slots).some((x) => x?.status === 'uploading');

  const next = () => {
    const problem = problemAt(step) ?? (loading ? 'Đợi ảnh xử lý xong rồi tiếp tục.' : null);
    setError(problem);
    if (!problem) setStep(step + 1);
  };
  const submit = async () => {
    const wrong = [0, 1, 3].find((n) => problemAt(n));
    if (wrong !== undefined) { setStep(wrong); setError(problemAt(wrong)); return; }
    const { birth, ...rest } = form;
    // Ô để trống thì không gửi, máy chủ tự hiểu là chưa khai
    const filled = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v.trim() || undefined])) as Partial<typeof rest>;
    await run(async () => {
      const res = await partnersApi.submit({
        ...filled, ...files.current,
        fullName: rest.fullName.trim(), phoneNumber: rest.phoneNumber.trim(), citizenId: rest.citizenId.trim(), permanentAddress: rest.permanentAddress.trim(),
        contactAddress: rest.contactAddress.trim() || rest.permanentAddress.trim(), dateOfBirth: parsePlainDate(birth) ?? undefined,
        make: make!, model: rest.model.trim(), licensePlate: rest.licensePlate.trim().toUpperCase(), yearOfManufacture: year, seats, transmission: gear, fuelType: fuel,
        currentOdometerKm: odo!, expectedRentalPricePerDay: price!, expectedCooperationDuration: duration, agreeTerms, agreeDataProcessing: agreeData, registrationSource: 'Mobile',
      });
      setCode(res.registrationCode);
    });
  };

  if (code) {
    return (
      <Screen>
        <Notice tone="good" title="Đã nhận hồ sơ ký gửi">Nhân viên sẽ liên hệ xác minh giấy tờ và hẹn lịch kiểm tra xe. Lưu lại mã hồ sơ để tra cứu.</Notice>
        <Card><Txt v="small">Mã hồ sơ của bạn</Txt><Txt v="title" selectable tabular>{code}</Txt></Card>
        <Lookup initialCode={code} initialPhone={form.phoneNumber} />
      </Screen>
    );
  }

  return (
    <Screen
      key={step}
      footer={(
        <>
          <FormError text={error} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {step ? <Button title="Quay lại" kind="secondary" disabled={busy} onPress={() => { setError(null); setStep(step - 1); }} /> : null}
            <Button title={step < 3 ? 'Tiếp tục' : 'Gửi hồ sơ'} busy={busy} onPress={step < 3 ? next : submit} style={{ flex: 1 }} />
          </View>
        </>
      )}
    >
      {step === 0 ? (
        <>
          <View style={{ gap: 4 }}>
            <Txt v="title" accessibilityRole="header">Đăng ký ký gửi xe cho thuê</Txt>
            <Txt>Cơ sở Mỹ Hào tìm khách, giao nhận xe và lập hợp đồng; bạn nhận phần chia doanh thu mỗi tháng.</Txt>
          </View>
          <Card>{BENEFITS.map(([name, desc]) => <View key={name}><Txt v="label">{name}</Txt><Txt v="small">{desc}</Txt></View>)}</Card>
          <Lookup />
        </>
      ) : null}
      <Txt v="name">Bước {step + 1}/4: {STEPS[step]}</Txt>

      {step === 0 ? (
        <>
          <Field label="Họ và tên chủ xe" {...text('fullName')} autoCapitalize="words" autoComplete="name" />
          <Field label="Số điện thoại liên hệ" {...text('phoneNumber')} keyboardType="phone-pad" maxLength={10} />
          <Field label="Số CCCD" {...text('citizenId')} keyboardType="number-pad" maxLength={12} />
          <DateField label="Ngày sinh (không bắt buộc)" placeholder="25/12/1999" {...text('birth')} />
          <Field label="Email nhận thông báo (không bắt buộc)" {...text('email')} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Địa chỉ thường trú (theo CCCD)" {...text('permanentAddress')} multiline maxLength={255} />
          <Field label="Nơi đỗ xe" hint="Để trống sẽ lấy theo địa chỉ thường trú" {...text('contactAddress')} multiline maxLength={255} />
          <Section title="Tài khoản nhận tiền đối soát">
            <Field label="Số tài khoản (không bắt buộc)" {...text('bankAccountNumber')} keyboardType="number-pad" maxLength={30} />
            <Field label="Tên ngân hàng" {...text('bankName')} />
            <Field label="Chi nhánh" {...text('bankBranch')} />
          </Section>
        </>
      ) : step === 1 ? (
        <>
          <Choice label="Hãng xe" options={MAKES} value={make} onChange={setMake} />
          <Field label="Dòng xe" placeholder="Vios, Accent, CX-5" {...text('model')} />
          <Field label="Phiên bản (không bắt buộc)" placeholder="1.5G, Premium" {...text('variant')} />
          <Field label="Biển số xe" placeholder="89A-123.45" {...text('licensePlate')} autoCapitalize="characters" autoCorrect={false} />
          <Stepper label="Năm sản xuất" value={year} onChange={setYear} min={thisYear - 15} max={thisYear + 1} />
          <Field label="Màu sắc (không bắt buộc)" placeholder="Trắng, đen, bạc" {...text('color')} />
          <Choice label="Số chỗ" options={SEATS} value={seats} onChange={setSeats} />
          <Choice label="Hộp số" options={options('Tự động', 'Số sàn')} value={gear} onChange={setGear} />
          <Choice label="Nhiên liệu" options={options('Xăng', 'Dầu (Diesel)', 'Điện', 'Hybrid')} value={fuel} onChange={setFuel} />
          <NumberField label="Số km hiện tại" suffix="km" value={odo} onChange={setOdo} />
          <NumberField label="Giá thuê mong muốn mỗi ngày" suffix="đ" value={price} onChange={setPrice} />
          <Field label="Tình trạng xe (không bắt buộc)" {...text('vehicleDescription')} multiline maxLength={2000} />
          <Section title="Ảnh xe thực tế"><Slots items={CAR_PHOTOS} slots={slots} attach={attach} /></Section>
        </>
      ) : step === 2 ? (
        <>
          <Notice tone="info">Giấy tờ lưu trong kho riêng của cơ sở, chỉ dùng để xác minh và không chia sẻ cho bên thứ ba. Bạn có thể gửi hồ sơ trước, bổ sung giấy tờ sau.</Notice>
          <Slots items={DOCUMENTS} slots={slots} attach={attach} />
        </>
      ) : (
        <>
          <Choice label="Thời gian hợp tác dự kiến" options={options('6 tháng', '1 năm', '2 năm', 'Lâu dài')} value={duration} onChange={setDuration} />
          <Field label="Yêu cầu riêng (không bắt buộc)" placeholder="Chỉ cho thuê trong tuần" {...text('specialRequests')} multiline maxLength={1000} />
          <Field label="Ghi chú cho cơ sở (không bắt buộc)" {...text('notes')} multiline maxLength={1000} />
          <Section title="Thông báo bảo vệ dữ liệu cá nhân">
            <Txt v="small">Theo Luật số 91/2025/QH15.</Txt>
            {PRIVACY.map((line, i) => <Txt key={line} v="small">{i + 1}. {line}</Txt>)}
          </Section>
          <Card style={{ gap: 4 }}>
            <CheckRow checked={agreeTerms} onChange={setAgreeTerms}>Tôi cam đoan thông tin là chính xác; xe thuộc quyền sở hữu hoặc khai thác hợp pháp, không có tranh chấp, không bị kê biên hoặc hạn chế sử dụng.</CheckRow>
            <CheckRow checked={agreeData} onChange={setAgreeData}>Tôi đã đọc thông báo trên và đồng ý để cơ sở liên hệ xác minh, thẩm định xe.</CheckRow>
          </Card>
        </>
      )}
    </Screen>
  );
}

function Slots({ items, slots, attach }: { items: readonly (readonly [string, string])[]; slots: Record<string, SlotState | undefined>; attach: (key: string) => (image: LocalImage) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{items.map(([key, label]) => <PhotoSlot key={key} label={label} state={slots[key]} onPicked={attach(key)} />)}</View>;
}

/** Tra cứu tiến độ hồ sơ đã nộp bằng mã và số điện thoại */
function Lookup({ initialCode = '', initialPhone = '' }: { initialCode?: string; initialPhone?: string }) {
  const { busy, error, setError, run } = useAction();
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState(initialPhone);
  const [open, setOpen] = useState(!!initialCode);
  const [found, setFound] = useState<PartnerStatus | null>(null);
  const find = async () => {
    if (!code.trim() || !phone.trim()) { setError('Nhập mã hồ sơ và số điện thoại đã dùng khi đăng ký.'); return; }
    setFound(null);
    await run(async () => setFound(await partnersApi.status(code.trim(), phone.trim())));
  };
  if (!open) return <Button title="Tra cứu hồ sơ đã nộp" kind="secondary" onPress={() => setOpen(true)} />;
  return (
    <Section title="Tra cứu hồ sơ đã nộp">
      <Card style={{ gap: 14 }}>
        <Field label="Mã hồ sơ" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} />
        <Field label="Số điện thoại đăng ký" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} />
        <FormError text={error} />
        <Button title="Tra cứu" kind="secondary" busy={busy} onPress={find} />
        {found ? (
          <>
            <Row label="Trạng thái"><Badge label={found.statusText || found.status} tone={found.status === 'Approved' ? 'good' : found.status === 'Rejected' ? 'bad' : 'info'} /></Row>
            <Row label="Chủ xe" value={found.fullName} />
            <Row label="Xe" value={`${found.carTitle} (${found.licensePlate})`} />
            <Row label="Gửi lúc" value={dateTime(found.createdAt)} />
            {found.assignedStaffName ? <Row label="Nhân viên phụ trách" value={found.assignedStaffName} /> : null}
            {found.supplementNotes ? <Notice tone="warn" title="Cơ sở cần bổ sung">{found.supplementNotes}</Notice> : null}
            {found.rejectionReason ? <Notice tone="bad" title="Lý do từ chối">{found.rejectionReason}</Notice> : null}
          </>
        ) : null}
      </Card>
    </Section>
  );
}
