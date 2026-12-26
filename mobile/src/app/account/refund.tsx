import { useState } from 'react';
import { authApi } from '@/api';
import { withoutAccents } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, Choice, confirm, Field, FormError, Screen, Txt } from '@/ui';

const BANKS = ['Vietcombank', 'VietinBank', 'BIDV', 'Agribank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank', 'TPBank', 'Sacombank', 'HDBank', 'VIB', 'SHB', 'OCB', 'MSB', 'SeABank', 'LPBank', 'Nam A Bank', 'Bac A Bank', 'Cake', 'Timo'].map((b) => ({ value: b, label: b }));

export default function RefundScreen() {
  const { user, refresh } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [bank, setBank] = useState<string | null>(user?.refundBankName ?? null);
  const [number, setNumber] = useState(user?.refundAccountNumber ?? '');
  const [owner, setOwner] = useState(user?.refundAccountName ?? withoutAccents(user?.fullName ?? '').toUpperCase());

  const save = async () => {
    const problem = !bank ? 'Chọn ngân hàng.' : !/^\d{6,19}$/.test(number) ? 'Số tài khoản gồm 6 đến 19 chữ số.' : owner.trim().length < 2 ? 'Nhập tên chủ tài khoản.' : null;
    if (problem || !bank) { setError(problem); return; }
    await run(async () => {
      await authApi.saveRefundAccount({ bankName: bank, accountNumber: number, accountName: withoutAccents(owner).trim().toUpperCase() });
      await refresh();
    }, 'Đã lưu tài khoản nhận hoàn cọc');
  };
  const clear = async () => {
    if (!(await confirm({ title: 'Xoá tài khoản nhận hoàn cọc?', body: 'Cơ sở sẽ hỏi lại số tài khoản khi hoàn cọc cho bạn.', action: 'Xoá', danger: true }))) return;
    if (await run(async () => { await authApi.saveRefundAccount({}); await refresh(); }, 'Đã xoá')) { setBank(null); setNumber(''); }
  };
  return (
    <Screen>
      <Txt>Đây là tài khoản của bạn để nhận lại tiền cọc sau khi trả xe, phải đứng tên bạn. Tài khoản để khách chuyển cọc vào do quản trị viên của cơ sở khai riêng.</Txt>
      <Choice label="Ngân hàng" options={BANKS} value={bank} onChange={setBank} />
      <Field label="Số tài khoản" value={number} onChangeText={(v) => setNumber(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={19} />
      <Field label="Tên chủ tài khoản" hint="Chữ in hoa không dấu, như ngân hàng hiển thị" value={owner} onChangeText={setOwner} autoCapitalize="characters" maxLength={100} />
      <FormError text={error} />
      <Button title="Lưu tài khoản" busy={busy} onPress={save} />
      {user?.refundAccountNumber ? <Button title="Xoá tài khoản này" kind="danger" disabled={busy} onPress={clear} /> : null}
    </Screen>
  );
}
