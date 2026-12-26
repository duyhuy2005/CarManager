import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Fuel, Gauge, Heart, MapPin, Settings2, Star, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { openDirections } from '@/features/openDirections';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { Plate, VehicleCard, VehicleGrid } from '@/features/VehicleCard';
import { date, money, number, toApi, vn } from '@/lib/format';
import type { Vehicle } from '@/api';
import { features, photoLabel, photosOf, vehicleName } from '@/lib/rental';
import { quote } from '@/lib/pricing';
import { useBlocked, usePolicy, useVehicle, useVehicleReviews, useVehicles } from '@/state/queries';
import { useAuth } from '@/state/auth';
import { Button, Card, color, CONTENT_WIDTH, defaultRange, FormError, IconButton, Photo, QueryView, RangeSheet, rangeProblem, Row, Screen, Section, Txt, Viewer, type Range } from '@/ui';

const RULES = ['Thanh toán tiền thuê khi nhận xe', 'Dùng xe đúng mục đích, không dùng vào việc trái pháp luật', 'Không cầm cố, thế chấp xe thuê', 'Không hút thuốc, không xả rác trong xe', 'Không chở hàng cấm, hàng dễ cháy nổ hoặc thực phẩm nặng mùi'];

export default function VehicleScreen() {
  const params = useLocalSearchParams<{ id: string; start?: string; end?: string }>();
  const id = Number(params.id);
  const router = useRouter();
  const { isStaff } = useAuth();
  const vehicle = useVehicle(id);
  const blocked = useBlocked(id);
  const reviews = useVehicleReviews(id);
  const { policy: p } = usePolicy();
  const favorites = useFavoriteToggle();
  const [range, setRange] = useState<Range>(() => {
    const passed = params.start && params.end ? { start: vn(params.start), end: vn(params.end) } : null;
    return passed && !rangeProblem(passed) ? passed : defaultRange();
  });
  const [picking, setPicking] = useState(false);
  const problem = rangeProblem(range, blocked.data);
  const v = vehicle.data;
  const q = v && quote(v, range.start.valueOf(), range.end.valueOf(), { deliveryKm: 0, insurance: false, childSeat: false, extraKm: 0 });

  const footer = v && q && !isStaff ? (
    <View style={s.footer}>
      <View style={{ flex: 1 }}>
        <Txt v="heading" tabular>{money(q.total)}</Txt>
        <Txt v="small">{q.days} ngày, chưa gồm cọc</Txt>
      </View>
      <Button title="Đặt xe này" disabled={!!problem} onPress={() => router.push({ pathname: '/book/[id]', params: { id, start: toApi(range.start), end: toApi(range.end) } })} />
    </View>
  ) : undefined;

  return (
    <Screen footer={footer} onRefresh={() => Promise.all([vehicle.refetch(), blocked.refetch(), reviews.refetch()])}>
      <Stack.Screen options={{ headerRight: () => (isStaff ? null : <IconButton icon={Heart} label={favorites.has(id) ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích'} active={favorites.has(id)} onPress={() => favorites.toggle(id)} />) }} />
      <QueryView query={vehicle}>
        {(car) => (
          <>
            <Gallery photos={photosOf(car).map((ph) => ({ url: ph.url, label: photoLabel(ph) }))} />
            <View style={{ gap: 6 }}>
              <Plate>{car.licensePlate}</Plate>
              <Txt v="title" accessibilityRole="header">{vehicleName(car)}</Txt>
              <Txt>{[car.color, car.completedTrips && `Đã cho thuê ${car.completedTrips} chuyến`].filter(Boolean).join(' · ')}</Txt>
              <Txt v="heading" tabular>{money(car.dailyRate)}<Txt> /ngày</Txt></Txt>
            </View>
            <Section title="Thời gian thuê">
              <Card>
                <Row label="Nhận xe" value={range.start.format('HH:mm, dddd DD/MM')} />
                <Row label="Trả xe" value={range.end.format('HH:mm, dddd DD/MM')} />
                <FormError text={problem} />
                <Button title="Đổi thời gian" icon={CalendarDays} kind="secondary" onPress={() => setPicking(true)} />
              </Card>
            </Section>
            <View style={s.specs}>
              {[
                { icon: Users, label: 'Số chỗ', value: `${car.seats} chỗ` }, { icon: Settings2, label: 'Hộp số', value: car.transmission },
                { icon: Fuel, label: 'Nhiên liệu', value: car.fuelType }, { icon: Gauge, label: 'Đã đi', value: `${number(car.currentOdometerKm)} km` },
              ].map(({ icon: Icon, label, value }) => (
                <View key={label} accessible style={s.spec}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon size={16} color={color.muted} strokeWidth={1.75} /><Txt v="small">{label}</Txt></View>
                  <Txt v="name" tabular>{value}</Txt>
                </View>
              ))}
            </View>
            {features(car).length ? <Section title="Tiện nghi trên xe"><Txt>{features(car).join(', ')}</Txt></Section> : null}
            {car.description ? <Section title="Về chiếc xe này"><Txt>{car.description}</Txt></Section> : null}
            <Damages car={car} />
            <Section title="Nhận xe ở đâu">
              <Card>
                <Txt>{car.ownershipType === 'Partner' ? 'Xe chủ ký gửi. Cơ sở kiểm tra, bàn giao và nhận lại xe.' : 'Xe của cơ sở CarRental Mỹ Hào. Cơ sở bảo dưỡng, bàn giao và nhận lại xe.'}</Txt>
                <Txt>{p.facilityAddress || 'Cơ sở CarRental Mỹ Hào'}</Txt>
                <Txt v="small">Có giao xe tận nơi trong 20 km, chọn khi đặt xe.</Txt>
                <Button title="Chỉ đường" icon={MapPin} kind="secondary" onPress={() => openDirections(p.facilityAddress)} />
              </Card>
            </Section>
            <Section title="Giấy tờ khi nhận xe">
              <Txt>Mang một trong hai bộ:</Txt>
              <Txt>1. Giấy phép lái xe và CCCD gắn chip, đối chiếu qua VNeID.</Txt>
              <Txt>2. Giấy phép lái xe để đối chiếu và hộ chiếu, cơ sở giữ lại đến khi trả xe.</Txt>
            </Section>
            <Section title="Tiền cọc và huỷ đơn">
              <Txt>Cọc {money(car.requiredDeposit)}, hoàn lại sau khi trả xe, trừ phụ phí và hư hỏng nếu có. Hư hỏng tính theo biên bản có ảnh; từ 2.000.000 đ trở lên kèm báo giá của gara.</Txt>
              <Txt>Huỷ trước giờ nhận xe từ 72 giờ hoàn toàn bộ cọc, từ 24 đến dưới 72 giờ giữ 50%, dưới 24 giờ không hoàn.</Txt>
            </Section>
            <Section title="Đánh giá của khách đã thuê">
              <QueryView query={reviews}>
                {(r) => !r.count ? <Txt>Xe chưa có đánh giá. Đánh giá chỉ đến từ khách đã hoàn tất chuyến.</Txt> : (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Stars value={r.average} /><Txt v="name">{r.average.toFixed(1).replace('.', ',')}</Txt><Txt>· {r.count} đánh giá</Txt></View>
                    {r.data.map((x) => (
                      <Card key={x.id} style={{ gap: 4 }}>
                        <Row label={`${x.reviewer ?? 'Khách thuê'}, ${date(x.createdAt)}`}><Stars value={x.rating} /></Row>
                        {x.comment ? <Txt>{x.comment}</Txt> : null}
                      </Card>
                    ))}
                  </>
                )}
              </QueryView>
            </Section>
            <Section title="Quy định khi thuê">{RULES.map((r, i) => <Txt key={r}>{i + 1}. {r}.</Txt>)}</Section>
            <Section title="Phụ phí có thể phát sinh">
              <Card>
                <Surcharge name="Vượt giới hạn quãng đường" value={`${money(p.excessKmRate)}/km`} desc={`Khi đi quá ${number(p.kmLimitPerDay)} km cho mỗi ngày thuê`} />
                <Surcharge name="Trả xe muộn" value={`${money(p.lateFeePerHour)}/giờ`} desc="Trễ đến 1 giờ không tính; trễ từ 5 giờ tính theo ngày thuê" />
                <Surcharge name="Vệ sinh xe" value={`${number(p.cleaningFeeMin)} – ${money(p.cleaningFeeMax)}`} desc="Khi xe trả về nhiều bùn đất, vết bẩn" />
                <Surcharge name="Khử mùi" value={money(p.deodorizeFee)} desc="Khi xe trả về ám mùi thuốc lá hoặc thực phẩm" />
                <Surcharge name="Bù nhiên liệu" value={`${money(p.fuelPricePerLitre)}/lít`} desc={`Trả xe với mức nhiên liệu thấp hơn lúc nhận, cộng phí nạp ${money(p.fuelServiceFee)}`} />
              </Card>
            </Section>
            <Similar car={car} range={{ start: toApi(range.start), end: toApi(range.end) }} />
          </>
        )}
      </QueryView>
      <RangeSheet visible={picking} value={range} onClose={() => setPicking(false)} onApply={setRange} blocked={blocked.data} />
    </Screen>
  );
}

const Surcharge = ({ name, value, desc }: { name: string; value: string; desc: string }) => (
  <View style={{ gap: 2 }}>
    <View style={{ flexDirection: 'row', gap: 12 }}><Txt v="label" style={{ flex: 1 }}>{name}</Txt><Txt v="label" tabular>{value}</Txt></View>
    <Txt v="small">{desc}</Txt>
  </View>
);

const Stars = ({ value }: { value: number }) => (
  <View accessible accessibilityLabel={`${value} trên 5 sao`} style={{ flexDirection: 'row', gap: 2 }}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} color={color.star} fill={n <= Math.round(value) ? color.star : 'none'} strokeWidth={1.5} />)}
  </View>
);

/** Vết xước cơ sở đã ghi nhận trước khi giao */
function Damages({ car }: { car: Vehicle }) {
  const [open, setOpen] = useState<number | null>(null);
  const photos = photosOf(car).filter((p) => p.group === 'damage').map((p) => ({ url: p.url, label: photoLabel(p) }));
  if (!photos.length) return null;
  return (
    <Section title="Vết trầy xước hiện có">
      <Txt>Cơ sở đã ghi nhận trước khi giao, đối chiếu lại cùng bạn lúc nhận xe.</Txt>
      <View style={s.damages}>
        {photos.map((p, i) => (
          <Pressable key={p.url} accessibilityRole="imagebutton" accessibilityLabel={`Xem ảnh ${p.label}`} onPress={() => setOpen(i)} style={{ width: '48.4%', gap: 4 }}>
            <Photo path={p.url} style={{ width: '100%', aspectRatio: 4 / 3 }} />
            <Txt v="small">{p.label}</Txt>
          </Pressable>
        ))}
      </View>
      <Viewer photos={photos} index={open} onClose={() => setOpen(null)} />
    </Section>
  );
}

/** Bốn xe gần nhất về số chỗ rồi đến giá */
function Similar({ car, range }: { car: Vehicle; range: { start: string; end: string } }) {
  const { data = [] } = useVehicles({ startDate: range.start, endDate: range.end });
  const list = data.filter((v) => v.id !== car.id)
    .sort((a, b) => Math.abs(a.seats - car.seats) - Math.abs(b.seats - car.seats) || Math.abs(a.dailyRate - car.dailyRate) - Math.abs(b.dailyRate - car.dailyRate)).slice(0, 4);
  if (!list.length) return null;
  return <Section title="Xe cùng cỡ"><VehicleGrid>{list.map((v) => <VehicleCard key={v.id} vehicle={v} range={range} />)}</VehicleGrid></Section>;
}

function Gallery({ photos }: { photos: { url: string; label: string }[] }) {
  const width = Math.min(useWindowDimensions().width, CONTENT_WIDTH);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return null;
  return (
    <View style={{ marginHorizontal: -16, marginTop: -16 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {photos.map((ph, i) => (
          <Pressable key={ph.url} accessibilityRole="imagebutton" accessibilityLabel={`Xem ảnh ${ph.label}`} onPress={() => setOpen(i)}>
            <Photo path={ph.url} style={{ width, aspectRatio: 4 / 3 }} />
          </Pressable>
        ))}
      </ScrollView>
      {photos.length > 1 ? <View style={s.count}><Txt v="small" style={{ color: color.white }}>{index + 1}/{photos.length}</Txt></View> : null}
      <Viewer photos={photos} index={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  specs: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderColor: color.line },
  spec: { width: '50%', gap: 2, paddingVertical: 12, borderBottomWidth: 1, borderColor: color.line },
  damages: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  count: { position: 'absolute', right: 12, bottom: 12, backgroundColor: color.scrim, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
});
