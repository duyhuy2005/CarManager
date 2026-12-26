import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { Rental } from '@/api';
import { dateTime, money, shortDateTime } from '@/lib/format';
import { actionLabel, canCancel, depositStatus, isOverdue, nextForCustomer, RENTAL_STATUS, rentalPlate, rentalThumb, rentalVehicle } from '@/lib/rental';
import { Badge, Button, Card, Divider, Photo, Row, Txt, useAccent } from '@/ui';
import { CancelButton } from './trip/actions';
import { Plate } from './VehicleCard';

/** Một chuyến trong danh sách, cùng thông tin và nút bấm với thẻ chuyến trên web */
export function TripCard({ rental: r }: { rental: Rental }) {
  const router = useRouter();
  const accent = useAccent();
  const deposit = depositStatus(r);
  return (
    <Card>
      <View style={s.head}>
        <Badge {...RENTAL_STATUS[r.status]} />
        {isOverdue(r) ? <Badge label="Quá giờ trả xe" tone="bad" /> : null}
        <Txt v="small" tabular style={{ flex: 1, textAlign: 'right' }}>#{r.bookingCode}</Txt>
      </View>
      <View style={s.car}>
        <Photo path={rentalThumb(r)} style={s.photo} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="name">{rentalVehicle(r)}</Txt>
          <Plate>{rentalPlate(r)}</Plate>
          <Txt v="small">Đặt lúc {dateTime(r.createdAt)}</Txt>
        </View>
      </View>
      {['Cancelled', 'Rejected'].includes(r.status) ? null : <Txt v="label" style={{ color: accent.main }}>{nextForCustomer(r)}</Txt>}
      <Divider />
      <View style={{ gap: 6 }}>
        <Row label={`Thuê ${r.rentalDays} ngày`} value={`${shortDateTime(r.startDate)} – ${shortDateTime(r.endDate)}`} />
        <Row label="Nhận xe" value={r.deliveryMethod === 'SelfPickup' ? 'Tại cơ sở Mỹ Hào' : `Giao tận nơi (${r.deliveryDistanceKm} km)`} />
        <Row label="Tổng tiền thuê" value={money(r.totalAmount)} strong />
        <Row label="Tiền cọc" value={money(r.depositAmount)} />
        <Txt v="small" tone={deposit.tone === 'neutral' ? undefined : deposit.tone} style={{ textAlign: 'right' }}>{deposit.label}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={actionLabel(r)} compact style={{ flex: 1 }} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: r.id } })} />
        {canCancel(r) ? <CancelButton rental={r} compact /> : null}
      </View>
    </Card>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  car: { flexDirection: 'row', gap: 14 },
  photo: { width: 112, height: 84, borderRadius: 2 },
});
