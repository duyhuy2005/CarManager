import { useLocalSearchParams, useRouter } from 'expo-router';
import { DepositPayment } from '@/features/trip/actions';
import { isSigned, rentalPlate, rentalVehicle } from '@/lib/rental';
import { usePolicy, useRental } from '@/state/queries';
import { Button, Card, Notice, QueryView, Screen, Txt } from '@/ui';

export default function DepositScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const router = useRouter();
  const query = useRental(id);
  const { query: policyQuery } = usePolicy();
  const back = () => router.dismissTo({ pathname: '/trip/[id]', params: { id } });
  return (
    <Screen onRefresh={() => Promise.all([query.refetch(), policyQuery.refetch()])}>
      <QueryView query={query}>
        {(r) => (
          <>
            <Card style={{ gap: 14 }}>
              <Txt v="name">{rentalVehicle(r)} · {rentalPlate(r)}</Txt>
              {r.status === 'Confirmed' && isSigned(r) ? <DepositPayment rental={r} />
                : r.depositPaid ? <Notice tone="good" title="Đã nhận cọc">Cơ sở đã ghi nhận tiền cọc của đơn này.</Notice>
                  : <Notice tone="neutral">Đơn này hiện không cần đặt cọc.</Notice>}
            </Card>
            <Button title="Về chuyến xe" kind="secondary" onPress={back} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}
