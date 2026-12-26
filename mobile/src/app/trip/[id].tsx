import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Images, MapPin, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { FACILITY_ADDRESS, openDirections } from '@/features/openDirections';
import { DamageList, HandoverView, TransactionsSection } from '@/features/rentalParts';
import { CancelButton, NextStep } from '@/features/trip/actions';
import { hasStepAction, StepAction } from '@/features/trip/footer';
import { StepStrip } from '@/features/trip/steps';
import { Plate } from '@/features/VehicleCard';
import { dateTime, money } from '@/lib/format';
import { canCancel, depositStatus, handover, isReturned, isSigned, photosOf, photoLabel, RENTAL_STATUS, rentalPlate, rentalThumb, rentalVehicle, VEHICLE_STATUS } from '@/lib/rental';
import type { Rental } from '@/api';
import { useAuth } from '@/state/auth';
import { usePolicy, useRental, useVehicle } from '@/state/queries';
import { Badge, Button, Card, Divider, List, ListItem, Photo, QueryView, Row, Screen, Section, Txt, Viewer } from '@/ui';

export default function TripScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const router = useRouter();
  const { user, refresh } = useAuth();
  const { policy, query: policyQuery } = usePolicy();
  const query = useRental(id);
  const trip = query.data;
  return (
    <Screen
      footer={trip && hasStepAction(trip, user?.drivingLicenseStatus) ? <StepAction rental={trip} /> : undefined}
      onRefresh={() => Promise.all([query.refetch(), policyQuery.refetch(), refresh().catch(() => undefined)])}
    >
      {query.data ? <Stack.Screen options={{ title: `Chuyến #${query.data.bookingCode}` }} /> : null}
      <QueryView query={query}>
        {(r) => {
          const delivery = handover(r, 'Delivery');
          const ended = r.status === 'Cancelled' || r.status === 'Rejected';
          const door = r.deliveryMethod === 'DoorDelivery';
          return (
            <>
              {ended ? null : <StepStrip rental={r} />}
              <NextStep rental={r} />
              <CarCard rental={r} />
              <Section title="Thời gian và nơi nhận xe">
                <Card>
                  <Row label="Nhận xe" value={dateTime(r.startDate)} />
                  <Row label="Trả xe" value={dateTime(r.endDate)} />
                  <Row label="Tổng thời gian" value={`${r.rentalDays} ngày`} />
                  <Divider />
                  <Row label="Hình thức" value={door ? 'Giao xe tận nơi' : 'Nhận tại cơ sở Mỹ Hào'} />
                  <Txt>{door ? r.deliveryAddress || 'Chưa ghi địa chỉ giao xe' : policy.facilityAddress || FACILITY_ADDRESS}</Txt>
                  {door ? <Row label="Khoảng cách" value={`${r.deliveryDistanceKm} km`} /> : null}
                  {r.customerNotes ? <Row label="Lời nhắn" value={r.customerNotes} /> : null}
                </Card>
              </Section>
              <MoneySection rental={r} />
              {r.contract && isSigned(r) ? (
                <Section title="Hợp đồng điện tử">
                  <Card>
                    <Row label="Số hợp đồng" value={r.contract.contractCode} />
                    <Row label="Trạng thái" value={`Đã ký lúc ${dateTime(r.contract.signedAt)}`} tone="good" />
                    <Button title="Xem hợp đồng" kind="secondary" onPress={() => router.push({ pathname: '/contract/[id]', params: { id: r.id } })} />
                  </Card>
                </Section>
              ) : null}
              {/* Lúc nhận xe và lúc quyết toán, biên bản đã hiện ở phần việc cần làm */}
              {delivery && r.status !== 'Deposited' ? <Section title="Biên bản giao xe"><HandoverView rentalId={r.id} record={delivery} /></Section> : null}
              {r.status === 'Completed' && isReturned(r) ? <Section title="Phiếu nghiệm thu trả xe"><HandoverView rentalId={r.id} record={handover(r, 'Return')!} /><DamageList rental={r} /></Section> : null}
              <TransactionsSection rental={r} />
              <List>
                <ListItem icon={MapPin} title="Chỉ đường đến cơ sở" onPress={() => openDirections(policy.facilityAddress)} />
                {policy.hotline ? <ListItem icon={Phone} title="Gọi cơ sở" sub={policy.hotline} onPress={() => void Linking.openURL(`tel:${policy.hotline}`)} /> : null}
              </List>
              {canCancel(r) ? <CancelButton rental={r} /> : null}
              {ended ? <Button title="Tìm xe khác" onPress={() => { router.dismissAll(); router.navigate('/search'); }} /> : null}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

function CarCard({ rental: r }: { rental: Rental }) {
  const car = useVehicle(r.vehicleId).data;
  const [open, setOpen] = useState<number | null>(null);
  const photos = photosOf(car).map((p) => ({ url: p.url, label: photoLabel(p) }));
  const v = car ?? r.vehicle;
  return (
    <Card>
      <Photo path={rentalThumb(r)} style={{ width: '100%', aspectRatio: 1.8, marginBottom: 2 }} />
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt v="heading" accessibilityRole="header">{rentalVehicle(r)}</Txt>
          <Plate>{rentalPlate(r)}</Plate>
        </View>
        <Badge {...RENTAL_STATUS[r.status]} />
      </View>
      {v?.seats ? <Txt v="small">{[`${v.seats} chỗ`, v.transmission, v.fuelType].filter(Boolean).join(' · ')}</Txt> : null}
      {v?.physicalStatus ? <Row label="Tình trạng xe" value={v.physicalStatus === 'Available' ? 'Tại cơ sở' : VEHICLE_STATUS[v.physicalStatus].label} /> : null}
      {photos.length ? <Button title={`Xem ảnh chi tiết xe (${photos.length})`} icon={Images} kind="secondary" compact onPress={() => setOpen(0)} /> : null}
      <Viewer photos={photos} index={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

function MoneySection({ rental: r }: { rental: Rental }) {
  const deposit = depositStatus(r);
  const extras = [r.addOnChildSeat && 'Ghế trẻ em', r.addOnExtendedDistanceKm && `${r.addOnExtendedDistanceKm} km mua thêm`].filter(Boolean).join(', ');
  return (
    <Section title="Khoản mục tài chính">
      <Card>
        <Row label={`Tiền thuê xe (${r.rentalDays} ngày × ${money(r.dailyRateSnapshot)})`} value={money(r.baseRentalFee)} />
        {r.deliveryFee ? <Row label={`Phí giao xe tận nơi (${r.deliveryDistanceKm} km)`} value={money(r.deliveryFee)} /> : null}
        {r.insuranceFee ? <Row label="Bảo hiểm người trên xe" value={money(r.insuranceFee)} /> : null}
        {r.extraServiceFee ? <Row label={extras || 'Dịch vụ thêm'} value={money(r.extraServiceFee)} /> : null}
        <Divider />
        <Row label="Tổng tiền thuê xe" value={money(r.totalAmount)} strong />
        <Row label="Đã trả tiền thuê" value={money(r.rentPaidAmount)} />
        <Divider />
        <Row label="Tiền cọc bảo đảm" value={money(r.depositAmount)} strong />
        <Row label="Trạng thái cọc" value={deposit.label} tone={deposit.tone === 'neutral' ? undefined : deposit.tone} />
      </Card>
    </Section>
  );
}
