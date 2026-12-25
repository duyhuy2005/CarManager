import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileText, MapPin, Phone } from 'lucide-react-native';
import { Linking } from 'react-native';
import { openDirections } from '@/features/openDirections';
import { DamageList, HandoverView, PriceSection, TransactionsSection, TripProgress } from '@/features/rentalParts';
import { CancelButton, NextStep } from '@/features/trip/actions';
import { dateTime } from '@/lib/format';
import { canCancel, handover, isReturned, isSigned, RENTAL_STATUS, rentalPlate, rentalThumb, rentalVehicle } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { usePolicy, useRental } from '@/state/queries';
import { Badge, Button, Card, List, ListItem, Photo, QueryView, radius, Row, Screen, Section, Txt } from '@/ui';

export default function TripScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const router = useRouter();
  const { refresh } = useAuth();
  const { policy } = usePolicy();
  const query = useRental(id);
  return (
    <Screen onRefresh={() => Promise.all([query.refetch(), refresh().catch(() => undefined)])}>
      <QueryView query={query}>
        {(r) => {
          const delivery = handover(r, 'Delivery');
          const ended = r.status === 'Cancelled' || r.status === 'Rejected';
          return (
            <>
              <Card>
                <Photo path={rentalThumb(r)} style={{ width: '100%', aspectRatio: 2, borderRadius: radius.control }} />
                <Txt v="heading" accessibilityRole="header">{rentalVehicle(r)}</Txt>
                <Txt v="small">{rentalPlate(r)} · {r.bookingCode}</Txt>
                <Badge {...RENTAL_STATUS[r.status]} />
                {ended ? null : <TripProgress rental={r} />}
              </Card>
              <NextStep rental={r} />
              <Section title="Lịch thuê">
                <Card>
                  <Row label="Nhận xe" value={dateTime(r.startDate)} />
                  <Row label="Trả xe" value={dateTime(r.endDate)} />
                  <Row label="Nơi nhận" value={r.deliveryMethod === 'DoorDelivery' ? r.deliveryAddress || 'Giao tận nơi, chưa ghi địa chỉ' : 'Tại cơ sở'} />
                  {r.customerNotes ? <Row label="Lời nhắn" value={r.customerNotes} /> : null}
                </Card>
              </Section>
              <PriceSection rental={r} />
              {/* Lúc nhận xe và lúc quyết toán, biên bản đã hiện ở phần việc cần làm */}
              {delivery && r.status !== 'Deposited' ? <Section title="Biên bản giao xe"><HandoverView rentalId={r.id} record={delivery} /></Section> : null}
              {r.status === 'Completed' && isReturned(r) ? <Section title="Phiếu nghiệm thu trả xe"><HandoverView rentalId={r.id} record={handover(r, 'Return')!} /><DamageList rental={r} /></Section> : null}
              <TransactionsSection rental={r} />
              <List>
                {isSigned(r) ? <ListItem icon={FileText} title="Hợp đồng đã ký" sub={`Ký lúc ${dateTime(r.contract?.signedAt)}`} onPress={() => router.push({ pathname: '/contract/[id]', params: { id: r.id } })} /> : null}
                <ListItem icon={MapPin} title="Chỉ đường đến cơ sở" onPress={() => openDirections(policy.facilityAddress)} />
                {policy.hotline ? <ListItem icon={Phone} title="Gọi cơ sở" sub={policy.hotline} onPress={() => void Linking.openURL(`tel:${policy.hotline}`)} /> : null}
              </List>
              {canCancel(r) ? <CancelButton rental={r} /> : null}
              {ended ? <Button title="Tìm xe khác" onPress={() => { router.dismissAll(); router.navigate('/'); }} /> : null}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
