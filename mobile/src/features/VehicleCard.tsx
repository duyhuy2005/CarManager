import { useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { memo, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Vehicle } from '@/api';
import { million, money } from '@/lib/format';
import { vehicleName } from '@/lib/rental';
import { color, font, IconButton, Photo, Txt } from '@/ui';

/** Biển số trong khung, như trên web */
export const Plate = ({ children }: { children?: string }) => (children ? <Text maxFontSizeMultiplier={1.3} style={s.plate}>{children}</Text> : null);

/** Hai ô xe mỗi hàng */
export const VehicleGrid = ({ children }: { children: ReactNode }) => <View style={s.grid}>{children}</View>;

interface Props { vehicle: Vehicle; favorite?: boolean; onFavorite?: (id: number) => void; range?: { start: string; end: string } }
export const VehicleCard = memo(function VehicleCard({ vehicle: v, favorite = false, onFavorite, range }: Props) {
  const router = useRouter();
  const busy = v.isAvailableForPeriod === false;
  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${vehicleName(v)}, ${money(v.dailyRate)} một ngày${busy ? ', chưa đặt được trong thời gian đã chọn' : ''}`}
        onPress={() => router.push({ pathname: '/vehicle/[id]', params: { id: v.id, ...range } })} style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.85 }]}
      >
        <View>
          <Photo path={v.thumbnailUrl} style={[s.photo, busy && { opacity: 0.6 }]} />
          {busy ? <Text maxFontSizeMultiplier={1.3} style={s.state}>Chưa đặt được</Text> : null}
        </View>
        <View style={s.body}>
          <Plate>{v.licensePlate}</Plate>
          <Txt v="label" style={{ fontSize: 15, lineHeight: 22 }}>{vehicleName(v)}</Txt>
          <Txt v="small">{v.seats} chỗ · {v.transmission} · {v.fuelType}</Txt>
          <View style={s.price}>
            <Txt v="label" tabular style={{ fontSize: 15 }}>{money(v.dailyRate)}<Txt v="small"> /ngày</Txt></Txt>
            <Txt v="small" tabular>Cọc {million(v.requiredDeposit)}</Txt>
          </View>
        </View>
      </Pressable>
      {onFavorite ? <IconButton icon={Heart} label={favorite ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích'} active={favorite} onPress={() => onFavorite(v.id)} style={s.heart} /> : null}
    </View>
  );
});

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  card: { width: '48.4%', backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  photo: { width: '100%', aspectRatio: 1 },
  state: { position: 'absolute', left: 8, bottom: 8, backgroundColor: color.white, color: color.ink, fontFamily: font.medium, fontSize: 12, lineHeight: 16, paddingHorizontal: 8, paddingVertical: 5 },
  body: { flex: 1, padding: 12, gap: 5 },
  price: { marginTop: 'auto', paddingTop: 8, borderTopWidth: 1, borderTopColor: color.line },
  plate: {
    alignSelf: 'flex-start', borderWidth: 1, borderColor: color.faint, borderRadius: 2, backgroundColor: color.white, paddingHorizontal: 7, paddingVertical: 2,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 12, lineHeight: 17, color: color.ink,
  },
  heart: { position: 'absolute', top: 6, right: 6, backgroundColor: color.surface, borderRadius: 2 },
});
