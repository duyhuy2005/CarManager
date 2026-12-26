import { View } from 'react-native';
import type { Handover, Penalty, Rental } from '@/api';
import { dateTime, money, number } from '@/lib/format';
import { cleanNote, HANDOVER_ANGLES, PAYMENT_LABEL, TRANSACTION_LABEL } from '@/lib/rental';
import { Card, Divider, handoverPhotoUrl, PrivatePhotos, Row, Section, Txt } from '@/ui';

export function HandoverView({ rentalId, record }: { rentalId: number; record: Handover }) {
  const photos = HANDOVER_ANGLES.flatMap(({ key, label }) => (record[key] ? [{ url: handoverPhotoUrl(rentalId, record[key]), label: record[key].includes('/mau/') ? `${label} (ảnh mẫu)` : label }] : []));
  return (
    <Card>
      <Row label="Lập lúc" value={dateTime(record.handoverTime)} />
      <Row label="Số km trên đồng hồ" value={`${number(record.odometerKm)} km`} />
      <Row label="Mức nhiên liệu" value={`${record.fuelLevelPercent}%`} />
      {record.includedAccessories ? <Row label="Phụ kiện, giấy tờ" value={record.includedAccessories} /> : null}
      <Divider />
      <Txt>{cleanNote(record.vehicleConditionNote) || 'Không ghi tình trạng xe.'}</Txt>
      <PrivatePhotos photos={photos} />
    </Card>
  );
}

export function PenaltyRows({ penalty: p }: { penalty: Penalty }) {
  if (!p.totalPenalty) return <Txt>Không có phụ phí.</Txt>;
  return (
    <>
      {p.excessKmPenalty ? <Row label={`Vượt ${number(p.excessKm)} km`} value={money(p.excessKmPenalty)} /> : null}
      {p.fuelPenalty ? <Row label={`Thiếu ${p.fuelShortagePercent}% nhiên liệu`} value={money(p.fuelPenalty)} /> : null}
      {p.latePenalty ? <Row label={`Trả muộn ${p.lateHours} giờ`} value={money(p.latePenalty)} /> : null}
      {p.cleaningPenalty ? <Row label="Vệ sinh, khử mùi" value={money(p.cleaningPenalty)} /> : null}
      {p.damagePenalty ? <Row label="Bồi thường hư hỏng" value={money(p.damagePenalty)} /> : null}
      <Divider />
      <Row label="Tổng phụ phí" value={money(p.totalPenalty)} strong />
    </>
  );
}

/** Từng vết hỏng tính vào phiếu: mô tả, số tiền, báo giá và ảnh chụp */
export function DamageList({ rental: r }: { rental: Rental }) {
  if (!r.damages?.length) return null;
  return (
    <Card style={{ gap: 14 }}>
      {r.damages.map((d, i) => (
        <View key={d.id} style={{ gap: 8 }}>
          {i ? <Divider /> : null}
          <Row label={d.description} value={money(d.cost)} />
          {d.repairQuoteRef ? <Txt v="small">Báo giá {d.repairQuoteRef}</Txt> : null}
          <PrivatePhotos photos={d.photos.map((p) => ({ url: handoverPhotoUrl(r.id, p), label: `Vết hỏng ${i + 1}` }))} />
        </View>
      ))}
    </Card>
  );
}

/** Cọc trừ phụ phí: số được hoàn hoặc còn phải trả thêm */
export function SettlementCard({ rental: r }: { rental: Rental }) {
  const penalty = r.handovers?.find((h) => h.type === 'Return')?.penalty;
  const total = penalty?.totalPenalty ?? r.totalPenaltyAmount;
  const extra = Math.max(0, total - r.depositAmount);
  return (
    <Card>
      {penalty ? <PenaltyRows penalty={penalty} /> : <Row label="Phụ phí" value={money(total)} />}
      <Divider />
      <Row label="Tiền cọc đang giữ" value={money(r.depositAmount)} />
      <Row label={extra ? 'Khách trả thêm' : 'Hoàn cọc cho khách'} value={money(extra || r.depositAmount - total)} strong tone={extra ? 'bad' : 'good'} />
    </Card>
  );
}

export function PriceSection({ rental: r }: { rental: Rental }) {
  return (
    <Section title="Chi phí">
      <Card>
        <Row label={`Thuê ${r.rentalDays} ngày × ${money(r.dailyRateSnapshot)}`} value={money(r.baseRentalFee)} />
        {r.deliveryFee ? <Row label="Giao xe tận nơi" value={money(r.deliveryFee)} /> : null}
        {r.insuranceFee ? <Row label="Bảo hiểm người ngồi" value={money(r.insuranceFee)} /> : null}
        {r.extraServiceFee ? <Row label={[r.addOnChildSeat && 'Ghế trẻ em', r.addOnExtendedDistanceKm && `${r.addOnExtendedDistanceKm} km mua thêm`].filter(Boolean).join(', ') || 'Dịch vụ thêm'} value={money(r.extraServiceFee)} /> : null}
        <Divider />
        <Row label="Tổng tiền thuê" value={money(r.totalAmount)} strong />
        <Row label="Đã trả tiền thuê" value={money(r.rentPaidAmount)} />
        <Row label="Tiền cọc" value={`${money(r.depositAmount)}, ${r.depositPaid ? 'đã nhận' : 'chưa nhận'}`} />
      </Card>
    </Section>
  );
}

export function TransactionsSection({ rental }: { rental: Rental }) {
  if (!rental.transactions?.length) return null;
  return (
    <Section title="Các khoản đã ghi nhận">
      <Card>
        {rental.transactions.map((t) => (
          <Row key={t.id} label={`${TRANSACTION_LABEL[t.type]}\n${dateTime(t.transactionTime)}, ${PAYMENT_LABEL[t.paymentMethod]?.toLowerCase()}`} value={money(t.amount)} tone={t.type === 'DepositRefund' ? 'warn' : undefined} />
        ))}
      </Card>
    </Section>
  );
}
