import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Heart, MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { openDirections } from '@/features/openDirections';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { date, money, number, toApi, vn } from '@/lib/format';
import { features, PHOTO_GROUPS, photosOf, vehicleName } from '@/lib/rental';
import { quote } from '@/lib/pricing';
import { useBlocked, usePolicy, useVehicle, useVehicleReviews } from '@/state/queries';
import { useAuth } from '@/state/auth';
import { Button, Card, color, CONTENT_WIDTH, defaultRange, Divider, FormError, IconButton, Photo, QueryView, RangeSheet, rangeProblem, Row, Screen, Section, Txt, Viewer, type Range } from '@/ui';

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
            <Gallery photos={photosOf(car).map((ph) => ({ url: ph.url, label: ph.note || PHOTO_GROUPS.find((g) => g.key === ph.group)?.label || 'Ảnh xe' }))} />
            <View style={{ gap: 4 }}>
              <Txt v="title" accessibilityRole="header">{vehicleName(car)}</Txt>
              <Txt>{money(car.dailyRate)} mỗi ngày{car.completedTrips ? `, đã hoàn tất ${car.completedTrips} chuyến` : ''}</Txt>
            </View>
            <Section title="Thời gian thuê">
              <Card>
                <Row label="Nhận xe" value={range.start.format('HH:mm, dddd DD/MM')} />
                <Row label="Trả xe" value={range.end.format('HH:mm, dddd DD/MM')} />
                <FormError text={problem} />
                <Button title="Đổi thời gian" icon={CalendarDays} kind="secondary" onPress={() => setPicking(true)} />
              </Card>
            </Section>
            <Section title="Thông số">
              <Card>
                <Row label="Số chỗ" value={`${car.seats} chỗ`} />
                <Row label="Hộp số" value={car.transmission} />
                <Row label="Nhiên liệu" value={car.fuelType} />
                <Row label="Màu" value={car.color} />
                <Row label="Quãng đường mỗi ngày" value={`${number(p.kmLimitPerDay)} km`} />
                {features(car).length ? <><Divider /><Txt>{features(car).join(', ')}</Txt></> : null}
              </Card>
              {car.description ? <Txt>{car.description}</Txt> : null}
            </Section>
            <Section title="Nơi nhận xe">
              <Card>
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
            <Section title="Phụ phí có thể phát sinh">
              <Card>
                <Row label={`Vượt ${number(p.kmLimitPerDay)} km mỗi ngày`} value={`${money(p.excessKmRate)}/km`} />
                <Row label="Trả muộn quá 1 giờ" value={`${money(p.lateFeePerHour)}/giờ`} />
                <Row label="Trả muộn từ 5 giờ" value="Tính theo ngày thuê" />
                <Row label="Vệ sinh xe bẩn" value={`${number(p.cleaningFeeMin)} đến ${money(p.cleaningFeeMax)}`} />
                <Row label="Khử mùi" value={money(p.deodorizeFee)} />
                <Row label="Thiếu nhiên liệu" value={`${money(p.fuelPricePerLitre)}/lít và phí nạp ${money(p.fuelServiceFee)}`} />
              </Card>
            </Section>
            <Section title="Quy định khi thuê">{RULES.map((r, i) => <Txt key={r}>{i + 1}. {r}.</Txt>)}</Section>
            <Section title="Đánh giá của khách">
              <QueryView query={reviews}>
                {(r) => !r.count ? <Txt>Xe chưa có đánh giá.</Txt> : (
                  <>
                    <Txt v="name">{r.average.toFixed(1).replace('.', ',')} trên 5, từ {r.count} chuyến</Txt>
                    {r.data.map((x) => (
                      <Card key={x.id} style={{ gap: 4 }}>
                        <Row label={`${x.reviewer ?? 'Khách thuê'}, ${date(x.createdAt)}`} value={`${x.rating}/5`} />
                        {x.comment ? <Txt>{x.comment}</Txt> : null}
                      </Card>
                    ))}
                  </>
                )}
              </QueryView>
            </Section>
          </>
        )}
      </QueryView>
      <RangeSheet visible={picking} value={range} onClose={() => setPicking(false)} onApply={setRange} blocked={blocked.data} />
    </Screen>
  );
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
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  count: { position: 'absolute', right: 12, bottom: 12, backgroundColor: color.scrim, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
});
