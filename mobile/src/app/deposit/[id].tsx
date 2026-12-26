import { useLocalSearchParams, useRouter } from 'expo-router';
import { DepositAction, DepositPayment, useDepositMethod } from '@/features/trip/actions';
import { isSigned, rentalPlate, rentalVehicle } from '@/lib/rental';
import { usePolicy, useRental } from '@/state/queries';
import { Button, Card, Notice, QueryView, Screen, Txt } from '@/ui';

export default function DepositScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const router = useRouter();
  const query = useRental(id);
  // Cơ sở vừa khai tài khoản nhận cọc thì mã QR hiện ngay, khách không phải mở lại ứng dụng
  const { query: policyQuery } = usePolicy({ live: true });
  const rental = query.data;
  const { method, setMethod } = useDepositMethod(rental);
  const paying = !!rental && rental.status === 'Confirmed' && isSigned(rental) && !rental.depositReportedAt && !rental.depositPaid;
  const back = <Button title="Về chuyến xe" kind={paying ? 'secondary' : 'primary'} onPress={() => router.dismissTo({ pathname: '/trip/[id]', params: { id } })} />;
  return (
    <Screen onRefresh={() => Promise.all([query.refetch(), policyQuery.refetch()])} footer={paying ? <DepositAction rental={rental} method={method} /> : rental ? back : undefined}>
      <QueryView query={query}>
        {(r) => (
          <>
            <Card style={{ gap: 14 }}>
              <Txt v="name">{rentalVehicle(r)} · {rentalPlate(r)}</Txt>
              {r.status === 'Confirmed' && isSigned(r) ? <DepositPayment rental={r} method={method} onMethod={setMethod} />
                : r.depositPaid ? <Notice tone="good" title="Đã nhận cọc">Cơ sở đã ghi nhận tiền cọc của đơn này.</Notice>
                  : <Notice tone="neutral">Đơn này hiện không cần đặt cọc.</Notice>}
            </Card>
            {paying ? back : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
