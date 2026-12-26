import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileText, IdCard, MessageSquare, Phone } from 'lucide-react-native';
import { Linking, View } from 'react-native';
import { DamageList, HandoverView, PriceSection, TransactionsSection } from '@/features/rentalParts';
import { StepStrip } from '@/features/trip/steps';
import { StaffActions } from '@/features/staff/actions';
import { dateTime, shortDateTime } from '@/lib/format';
import { customerName, customerPhone, followUpTitle, handover, isOverdue, isSigned, LICENCE_STATUS, RENTAL_STATUS, rentalPlate, rentalVehicle } from '@/lib/rental';
import { useFollowUps, useRental } from '@/state/queries';
import { Badge, Button, Card, List, ListItem, Notice, PrivatePhotos, QueryView, Row, Screen, Section, Txt } from '@/ui';

export default function StaffRentalScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const router = useRouter();
  const query = useRental(id);
  const followUps = useFollowUps(id);
  return (
    <Screen onRefresh={() => Promise.all([query.refetch(), followUps.refetch()])}>
      <QueryView query={query}>
        {(r) => {
          const phone = customerPhone(r);
          const delivery = handover(r, 'Delivery');
          const returned = handover(r, 'Return');
          const licence = LICENCE_STATUS[r.customer?.drivingLicenseStatus ?? 'None'];
          return (
            <>
              <Card>
                <Txt v="heading" accessibilityRole="header">{rentalVehicle(r)}</Txt>
                <Txt v="small" selectable>{rentalPlate(r)} · {r.bookingCode}</Txt>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Badge {...RENTAL_STATUS[r.status]} />
                  {isOverdue(r) ? <Badge label="Quá giờ trả" tone="bad" /> : null}
                </View>
                {r.status === 'Cancelled' || r.status === 'Rejected' ? <Txt>{r.rejectionReason}</Txt> : null}
              </Card>
              {r.status === 'Cancelled' || r.status === 'Rejected' ? null : <StepStrip rental={r} />}
              <StaffActions rental={r} />
              <Section title="Khách thuê">
                <Card>
                  <Txt v="name">{customerName(r)}</Txt>
                  <Row label="Số điện thoại" value={phone ? `${phone}${r.customerPhoneVerified ? ', đã xác nhận' : ''}` : undefined} />
                  <Row label="Giấy phép lái xe"><Badge {...licence} /></Row>
                  {r.customerRiskNote ? <Notice tone="warn" title="Lưu ý về khách">{r.customerRiskNote}</Notice> : null}
                  {phone ? <Button title="Gọi khách" icon={Phone} kind="secondary" onPress={() => void Linking.openURL(`tel:${phone}`)} /> : null}
                  <Button title="Hồ sơ và GPLX" icon={IdCard} kind="secondary" onPress={() => router.push({ pathname: '/staff/customer/[id]', params: { id: r.customerId } })} />
                </Card>
              </Section>
              <Section title="Lịch thuê">
                <Card>
                  <Row label="Nhận xe" value={dateTime(r.startDate)} />
                  <Row label="Trả xe" value={dateTime(r.endDate)} />
                  <Row label="Nơi nhận" value={r.deliveryMethod === 'DoorDelivery' ? `${r.deliveryAddress || 'Giao tận nơi, chưa ghi địa chỉ'}${r.deliveryDistanceKm ? ` (${r.deliveryDistanceKm} km)` : ''}` : 'Tại cơ sở'} />
                  <Row label="Người phụ trách" value={r.assignedStaffName ?? 'Chưa có'} />
                  {r.customerNotes ? <Row label="Khách nhắn" value={r.customerNotes} /> : null}
                  {r.staffNotes ? <Row label="Ghi chú nội bộ" value={r.staffNotes} /> : null}
                  {r.returnNotifiedAt ? <Row label="Khách báo trả xe" value={shortDateTime(r.returnNotifiedAt)} /> : null}
                </Card>
              </Section>
              <PriceSection rental={r} />
              {r.hasDepositProof ? <Section title="Biên lai cọc khách gửi"><Card><PrivatePhotos photos={[{ url: `/api/rentals/${r.id}/deposit-proof`, label: 'Biên lai' }]} /></Card></Section> : null}
              {delivery ? <Section title="Biên bản giao xe"><HandoverView rentalId={r.id} record={delivery} /></Section> : null}
              {returned ? <Section title="Phiếu nghiệm thu trả xe"><HandoverView rentalId={r.id} record={returned} /><DamageList rental={r} /></Section> : null}
              <TransactionsSection rental={r} />
              {isSigned(r) ? <List><ListItem icon={FileText} title="Hợp đồng đã ký" sub={`Ký lúc ${dateTime(r.contract?.signedAt)}`} onPress={() => router.push({ pathname: '/contract/[id]', params: { id: r.id } })} /></List> : null}
              <Section title="Nhật ký liên hệ">
                <QueryView query={followUps}>
                  {(rows) => rows.length ? (
                    <Card style={{ gap: 14 }}>
                      {rows.map((f) => (
                        <View key={f.id} style={{ flexDirection: 'row', gap: 12 }}>
                          <MessageSquare size={18} color="#5b6b62" strokeWidth={1.75} style={{ marginTop: 2 }} />
                          <View style={{ flex: 1 }}>
                            <Txt v="label">{followUpTitle(f)}</Txt>
                            {f.note ? <Txt>{f.note}</Txt> : null}
                            {f.promisedAt ? <Txt v="small">Hẹn {shortDateTime(f.promisedAt)}</Txt> : null}
                            <Txt v="small">{f.createdBy}, {shortDateTime(f.createdAt)}</Txt>
                          </View>
                        </View>
                      ))}
                    </Card>
                  ) : <Txt>Chưa ghi lần liên hệ nào.</Txt>}
                </QueryView>
              </Section>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
