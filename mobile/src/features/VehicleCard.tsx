import { useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Vehicle } from '@/api';
import { money } from '@/lib/format';
import { gearbox, vehicleName } from '@/lib/rental';
import { Badge, color, IconButton, Photo, radius, Txt, useAccent } from '@/ui';

interface Props { vehicle: Vehicle; favorite: boolean; onFavorite: (id: number) => void; range?: { start: string; end: string } }
export const VehicleCard = memo(function VehicleCard({ vehicle: v, favorite, onFavorite, range }: Props) {
  const router = useRouter();
  const accent = useAccent();
  const busy = v.isAvailableForPeriod === false;
  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${vehicleName(v)}, ${money(v.dailyRate)} một ngày${busy ? ', bận trong thời gian đã chọn' : ''}`}
        onPress={() => router.push({ pathname: '/vehicle/[id]', params: { id: v.id, ...range } })} style={({ pressed }) => pressed && { opacity: 0.85 }}
      >
        <Photo path={v.thumbnailUrl} style={[s.photo, busy && { opacity: 0.55 }]} />
        <View style={s.body}>
          <Txt v="name">{vehicleName(v)}</Txt>
          <Txt v="small">{[`${v.seats} chỗ`, gearbox(v), v.fuelType].join(' · ')}</Txt>
          <View style={s.price}>
            <Txt v="name" tabular style={{ color: accent.main }}>{money(v.dailyRate)}<Txt v="small"> /ngày</Txt></Txt>
            {busy ? <Badge label="Bận lịch bạn chọn" tone="warn" /> : null}
          </View>
        </View>
      </Pressable>
      <IconButton icon={Heart} label={favorite ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích'} active={favorite} onPress={() => onFavorite(v.id)} style={s.heart} />
    </View>
  );
});

const s = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.card, borderWidth: 1, borderColor: color.line, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 16 / 10 },
  body: { padding: 16, gap: 4 },
  price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  heart: { position: 'absolute', top: 10, right: 10, backgroundColor: color.surface },
});
