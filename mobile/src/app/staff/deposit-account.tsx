import { useState } from 'react';
import { settingsApi, type FacilityPolicy } from '@/api';
import { withoutAccents } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { useAction, usePolicy } from '@/state/queries';
import { Button, Choice, confirm, Field, FormError, Notice, QueryView, Screen, Txt } from '@/ui';

/** Mã ngân hàng (BIN) theo NAPAS để tạo mã VietQR, cùng danh sách với trang quản trị trên web */
const BANKS = [
  { value: '970436', label: 'Vietcombank' }, { value: '970415', label: 'VietinBank' }, { value: '970418', label: 'BIDV' },
  { value: '970405', label: 'Agribank' }, { value: '970407', label: 'Techcombank' }, { value: '970422', label: 'MB Bank' },
  { value: '970416', label: 'ACB' }, { value: '970432', label: 'VPBank' }, { value: '970403', label: 'Sacombank' }, { value: '970423', label: 'TPBank' },
];

export default function DepositAccountScreen() {
  const { isAdmin } = useAuth();
  const { query } = usePolicy();
  return (
    <Screen>
      {isAdmin ? <QueryView query={query}>{(p) => <Form policy={p} />}</QueryView> : <Notice tone="neutral">Chỉ quản trị viên đổi được tài khoản nhận cọc.</Notice>}
    </Screen>
  );
}

function Form({ policy }: { policy: FacilityPolicy }) {
  const { busy, error, setError, run } = useAction();
  const [bin, setBin] = useState<string | null>(policy.depositBankBin ?? null);
  const [number, setNumber] = useState(policy.depositAccountNumber ?? '');
  const [owner, setOwner] = useState(policy.depositAccountName ?? '');

  // Máy chủ ghi đè cả bộ cài đặt, nên lấy bản mới nhất rồi chỉ thay phần tài khoản để không mất mức phí vừa sửa trên web
  const write = (account: Pick<FacilityPolicy, 'depositBankBin' | 'depositBankName' | 'depositAccountNumber' | 'depositAccountName'>, done: string) =>
    run(async () => settingsApi.savePolicy({ ...(await settingsApi.policy()), ...account }), done);

  const save = async () => {
    const bank = BANKS.find((b) => b.value === bin);
    const name = withoutAccents(owner).toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
    const problem = !bank ? 'Chọn ngân hàng.' : !/^\d{6,19}$/.test(number) ? 'Số tài khoản gồm 6 đến 19 chữ số.' : name.length < 3 ? 'Nhập tên chủ tài khoản, ít nhất 3 chữ.' : null;
    if (problem || !bank) { setError(problem); return; }
    if (!(await confirm({ title: 'Lưu tài khoản nhận cọc?', body: `Khách sẽ chuyển cọc vào ${bank.label}, số ${number}, tên ${name}. Kiểm tra kỹ trước khi lưu.`, action: 'Lưu' }))) return;
    if (await write({ depositBankBin: bank.value, depositBankName: bank.label, depositAccountNumber: number, depositAccountName: name }, 'Đã lưu, khách đặt cọc qua mạng được ngay')) setOwner(name);
  };
  const clear = async () => {
    if (!(await confirm({ title: 'Ngừng nhận cọc qua mạng?', body: 'Khách sẽ chỉ đóng cọc trực tiếp tại cơ sở.', action: 'Ngừng nhận', danger: true }))) return;
    if (await write({ depositBankBin: undefined, depositBankName: undefined, depositAccountNumber: undefined, depositAccountName: undefined }, 'Đã ngừng nhận cọc qua mạng')) { setBin(null); setNumber(''); setOwner(''); }
  };
  return (
    <>
      <Notice tone={policy.hasDepositAccount ? 'good' : 'warn'} title={policy.hasDepositAccount ? 'Đang nhận cọc qua mạng' : 'Khách chưa thấy mã QR'}>
        {policy.hasDepositAccount ? 'Trang đặt cọc của khách hiện mã QR vào tài khoản dưới đây.' : 'Khách vẫn báo chuyển khoản được nhưng phải hỏi số tài khoản. Khai dưới đây thì trang đặt cọc của khách hiện mã QR, số tiền và nội dung điền sẵn.'}
      </Notice>
      <Choice label="Ngân hàng" options={BANKS} value={bin} onChange={setBin} />
      <Field label="Số tài khoản" value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={19} />
      <Field label="Tên chủ tài khoản" hint="Chữ in hoa không dấu, như ngân hàng hiển thị" value={owner} onChangeText={setOwner} autoCapitalize="characters" maxLength={50} />
      <Txt v="small">Hợp đồng đã ký giữ tài khoản ghi lúc ký; trang đặt cọc luôn dùng tài khoản mới nhất.</Txt>
      <FormError text={error} />
      <Button title="Lưu tài khoản" busy={busy} onPress={save} />
      {policy.hasDepositAccount ? <Button title="Ngừng nhận cọc qua mạng" kind="danger" disabled={busy} onPress={clear} /> : null}
    </>
  );
}
