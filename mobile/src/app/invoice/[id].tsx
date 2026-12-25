import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { rentalsApi } from '@/api';
import { dateTime, money } from '@/lib/format';
import { Card, Divider, QueryView, Row, Screen, Section, Txt } from '@/ui';

export default function InvoiceScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const query = useQuery({ queryKey: ['invoice', id], queryFn: () => rentalsApi.invoice(id) });
  return (
    <Screen onRefresh={query.refetch}>
      <QueryView query={query}>
        {(v) => (
          <>
            <Section>
              <Txt v="title" accessibilityRole="header">Hoá đơn {v.invoiceNo}</Txt>
              <Txt v="small">Lập lúc {dateTime(v.issuedAt)}, đơn {v.bookingCode}</Txt>
            </Section>
            <Section title="Bên bán"><Card><Row label="Đơn vị" value={v.seller.name} /><Row label="Địa chỉ" value={v.seller.address} />{v.seller.businessRegistration ? <Row label="Đăng ký kinh doanh" value={v.seller.businessRegistration} /> : null}</Card></Section>
            <Section title="Bên mua"><Card><Row label="Tên" value={v.buyerName} />{v.buyerTaxCode ? <Row label="Mã số thuế" value={v.buyerTaxCode} /> : null}{v.buyerAddress ? <Row label="Địa chỉ" value={v.buyerAddress} /> : null}</Card></Section>
            <Section title="Nội dung">
              <Card>
                <Txt>{v.description || v.vehicle}</Txt>
                <Divider />
                <Row label="Tiền trước thuế" value={money(v.amountBeforeTax)} />
                <Row label={`Thuế GTGT ${v.vatRate}%`} value={money(v.vatAmount)} />
                <Row label="Tổng cộng" value={money(v.totalAmount)} strong />
              </Card>
            </Section>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
