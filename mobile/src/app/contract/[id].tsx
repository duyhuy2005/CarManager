import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { rentalsApi, type ContractContent, type FacilityPolicy, type Rental } from '@/api';
import { buildContract, contractHtml } from '@/lib/contract';
import { dateTime, withoutAccents } from '@/lib/format';
import { sharePdf } from '@/lib/print';
import { checkAddress, checkCitizenId, checkLicenceNumber } from '@/lib/validate';
import { useAuth } from '@/state/auth';
import { useAction, useContract, usePolicy, useRental } from '@/state/queries';
import { Button, Card, CheckRow, confirm, Field, FormError, Notice, QueryView, Row, Screen, Section, Txt } from '@/ui';

export default function ContractScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const rental = useRental(id);
  const contract = useContract(id);
  // Chưa tải được bảng phí thì không cho đọc và ký theo số mặc định
  const { query: policy } = usePolicy();
  return (
    <QueryView query={rental}>
      {(r) => <QueryView query={contract}>{(c) => <QueryView query={policy}>{(p) => <Body rental={r} content={c} policy={p} />}</QueryView>}</QueryView>}
    </QueryView>
  );
}

function Body({ rental: r, content, policy }: { rental: Rental; content: ContractContent; policy: FacilityPolicy }) {
  const router = useRouter();
  const { isCustomer, refresh } = useAuth();
  const { busy, error, setError, run } = useAction();
  const [citizenId, setCitizenId] = useState(content.customer.citizenId ?? '');
  const [licence, setLicence] = useState(content.customer.drivingLicenseNumber ?? '');
  const [address, setAddress] = useState(content.customer.address ?? '');
  const [read, setRead] = useState(false);
  const signed = !!content.signedAt;
  const canSign = isCustomer && !signed && r.status === 'Confirmed';
  const doc = buildContract(r, content, policy, { citizenId, licence, address });

  const sign = async () => {
    // Số GPLX trong hồ sơ là số cơ sở đã đối chiếu (có thể theo mẫu cũ) và ô này bị khoá, nên chỉ kiểm tra số khách vừa nhập
    const problem = checkCitizenId(citizenId) ?? (content.customer.drivingLicenseNumber ? null : checkLicenceNumber(licence)) ?? checkAddress(address) ?? (read ? null : 'Đọc hết hợp đồng rồi đánh dấu đồng ý.');
    if (problem) { setError(problem); return; }
    if (!(await confirm({ title: 'Ký hợp đồng?', body: `${doc.signer} ký điện tử hợp đồng ${doc.number}. Nội dung được khoá lại sau khi ký.`, action: 'Ký hợp đồng' }))) return;
    const ok = await run(async () => {
      await rentalsApi.sign(r.id, {
        // Chữ ký dạng gõ tên, cùng khuôn với trang web để hai nơi đọc được bản ký của nhau
        signatureDataUrl: `SIGNED_TEXT_NORMAL_${withoutAccents(doc.signer).toUpperCase().replace(/\s+/g, '_')}_CCCD_${citizenId.trim()}`,
        citizenId: citizenId.trim(), drivingLicenseNumber: licence.trim(), address: address.trim(),
        feesStamp: content.fees.stamp,
      });
      await refresh().catch(() => undefined);
    }, 'Đã ký hợp đồng, tiếp theo là đặt cọc');
    if (ok) router.replace({ pathname: '/deposit/[id]', params: { id: r.id } });
  };
  const share = () => run(() => sharePdf(contractHtml(doc, content), `Hợp đồng ${r.bookingCode}`));

  return (
    <Screen footer={canSign ? <><FormError text={error} /><Button title="Ký hợp đồng" busy={busy} disabled={!read} onPress={sign} /></> : undefined}>
      {content.intact === false ? <Notice tone="bad" title="Không dùng bản này">Nội dung không khớp mã băm lúc ký. Báo cơ sở kiểm tra.</Notice> : null}
      {signed ? <Notice tone="good" title={`Đã ký lúc ${dateTime(content.signedAt)}`}>{content.snapshot ? 'Bản dưới đây là nội dung đúng lúc ký.' : 'Hợp đồng ký trước khi hệ thống lưu nội dung lúc ký, nên bên dưới lấy theo dữ liệu hiện tại.'}</Notice> : null}
      <Section>
        <Txt v="title" accessibilityRole="header">Hợp đồng thuê xe ô tô tự lái</Txt>
        <Txt v="small" selectable>Số {doc.number}</Txt>
      </Section>
      <Section title="Căn cứ" style={{ gap: 4 }}>{content.legalBases.map((b) => <Txt key={b} v="small">{b}</Txt>)}</Section>
      <Section title="Bên cho thuê (Bên A)"><Card>{doc.partyA.map(([a, b]) => <Row key={a} label={a} value={b} />)}</Card></Section>
      <Section title="Bên thuê xe (Bên B)">
        <Card style={{ gap: 16 }}>
          {canSign ? (
            <>
              <Row label="Họ và tên" value={doc.signer} />
              <Field label="Số CCCD" hint="Đối chiếu với bản gốc khi giao xe" value={citizenId} onChangeText={setCitizenId} keyboardType="number-pad" maxLength={12} editable={!content.customer.citizenId} />
              <Field label="Số giấy phép lái xe" value={licence} onChangeText={setLicence} keyboardType="number-pad" maxLength={12} editable={!content.customer.drivingLicenseNumber} />
              <Field label="Địa chỉ thường trú" value={address} onChangeText={setAddress} multiline maxLength={255} />
            </>
          ) : doc.partyB.map(([a, b]) => <Row key={a} label={a} value={b} />)}
        </Card>
      </Section>
      {doc.articles.map((a) => <Section key={a.title} title={a.title} style={{ gap: 8 }}>{a.lines.map((l) => <Txt key={l}>{l}</Txt>)}</Section>)}
      {signed && content.signatureSha256 ? <Txt v="small" selectable>Mã băm nội dung lúc ký: {content.signatureSha256}</Txt> : null}
      {canSign ? <CheckRow checked={read} onChange={setRead}>Tôi đã đọc hết hợp đồng, hiểu và đồng ý với các điều khoản</CheckRow> : null}
      {!canSign ? <FormError text={error} /> : null}
      {signed ? <Button title="Lưu hoặc gửi bản PDF" kind="secondary" busy={busy} onPress={share} /> : null}
      {!signed && !canSign ? <Notice tone="info">Khách ký hợp đồng sau khi đơn được duyệt. Nhân viên không ký thay khách.</Notice> : null}
    </Screen>
  );
}
