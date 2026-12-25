import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Rental } from '@/api';
import { shortDateTime } from '@/lib/format';
import { RENTAL_STATUS, rentalPlate, rentalThumb, rentalVehicle } from '@/lib/rental';
import { Badge, Card, Photo, radius, Txt } from '@/ui';

export const RentalCard = memo(function RentalCard({ rental: r, line, sub, onPress }: { rental: Rental; line?: string; sub?: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} label={`${rentalVehicle(r)}, ${RENTAL_STATUS[r.status].label}. ${line ?? ''}`}>
      <View style={s.top}>
        <Photo path={rentalThumb(r)} style={s.photo} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="name">{rentalVehicle(r)}</Txt>
          <Txt v="small">{sub ?? `${rentalPlate(r)} · ${r.bookingCode}`}</Txt>
          <Txt v="small" tabular>{shortDateTime(r.startDate)} đến {shortDateTime(r.endDate)}</Txt>
        </View>
      </View>
      <View style={s.bottom}>
        <Badge {...RENTAL_STATUS[r.status]} />
        {line ? <Txt v="label" style={{ flex: 1 }}>{line}</Txt> : null}
      </View>
    </Card>
  );
});
const s = StyleSheet.create({
  top: { flexDirection: 'row', gap: 14 },
  photo: { width: 96, height: 72, borderRadius: radius.control },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
