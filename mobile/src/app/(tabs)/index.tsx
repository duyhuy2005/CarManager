import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { CONTACT_EMAIL, FACILITY_NAME, HOME_PHOTOS, OPEN_HOURS, SHORT_ADDRESS } from '@/features/facility';
import { openDirections } from '@/features/openDirections';
import { TimeField } from '@/features/tripSearch';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { VehicleCard, VehicleGrid } from '@/features/VehicleCard';
import { errorText } from '@/api';
import { million, money, toApi } from '@/lib/format';
import { fleetFacts } from '@/lib/pricing';
import { useAuth } from '@/state/auth';
import { useNotifications, usePolicy, useVehicles } from '@/state/queries';
import { useTripSearch } from '@/state/search';
import { Button, color, CONTENT_WIDTH, Empty, font, IconButton, Loading, Txt, useAccent } from '@/ui';

/** Trang chủ của khách, cùng thứ tự nội dung với trang chủ trên web */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accent = useAccent();
  const { user } = useAuth();
  const { policy } = usePolicy();
  const { range } = useTripSearch();
  const period = { start: toApi(range.start), end: toApi(range.end) };
  const vehicles = useVehicles({ startDate: period.start, endDate: period.end });
  const favorites = useFavoriteToggle();
  const unread = useNotifications().data?.unread;
  const [refreshing, setRefreshing] = useState(false);

  const all = vehicles.data ?? [];
  const facts = fleetFacts(all);
  const featured = [...all.filter((v) => v.isAvailableForPeriod !== false), ...all.filter((v) => v.isAvailableForPeriod === false)].slice(0, 4);
  const findCars = () => router.navigate('/search');
  const refresh = async () => { setRefreshing(true); try { await vehicles.refetch(); } finally { setRefreshing(false); } };

  return (
    <View style={{ flex: 1, backgroundColor: color.white }}>
      <View style={[s.bar, { paddingTop: insets.top + 6 }]}>
        <Svg width={24} height={24} viewBox="0 0 24 24">
          {[[12, 6.6], [17.4, 12], [12, 17.4], [6.6, 12]].map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={5} fill={color.ink} />)}
          <Circle cx={12} cy={12} r={4} fill={color.white} />
        </Svg>
        <Txt v="name" style={{ flex: 1 }}>{FACILITY_NAME}</Txt>
        {user ? <IconButton icon={Bell} label="Thông báo" badge={unread} onPress={() => router.push('/notifications')} /> : <Button title="Đăng nhập" kind="quiet" compact onPress={() => router.push('/login')} />}
      </View>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={accent.main} colors={[accent.main]} />}>
        <Band>
          <Image source={HOME_PHOTOS.hero} contentFit="cover" transition={200} style={[s.photo, { aspectRatio: 1.15 }]} />
          <Txt style={s.h1} accessibilityRole="header">Thuê ô tô tự lái ở Mỹ Hào, Hưng Yên</Txt>
          <Txt style={s.lead}>{facts ? `${facts.count} xe ${facts.seats.min} đến ${facts.seats.max} chỗ` : 'Xe 5 và 7 chỗ'}, giao tận nơi trong bán kính 20 km. Mở cửa 07:00 đến 21:00 mỗi ngày.</Txt>
          <TimeField />
          <Button title="Tìm xe trống" onPress={findCars} />
        </Band>

        <Band title="Nhận xe tại cơ sở Mỹ Hào" sub="Hoặc chọn giao xe tận nhà, cơ quan, nhà ga trong bán kính 20 km">
          <View style={{ backgroundColor: accent.soft, padding: 20, gap: 14 }}>
            <Txt v="heading">{policy.facilityAddress || SHORT_ADDRESS}</Txt>
            <Button title="Xem đường đi" kind="secondary" compact onPress={() => openDirections(policy.facilityAddress)} style={{ alignSelf: 'flex-start' }} />
            <View>
              <Line name="Mở cửa mỗi ngày" value={OPEN_HOURS} />
              <Line name="Giao xe tận nơi" value="25.000 đ/km" />
              <Line name="Giấy tờ khi nhận xe" value="CCCD gắn chip và GPLX" />
              {policy.hotline ? <Line name="Điện thoại" value={policy.hotline} /> : null}
            </View>
          </View>
          <Image source={HOME_PHOTOS.visit} contentFit="cover" transition={200} style={[s.photo, { aspectRatio: 4 / 3 }]} />
        </Band>

        <Band title="Xe còn trống cho lịch của bạn" sub={`Từ ${range.start.format('HH:mm DD/MM')} đến ${range.end.format('HH:mm DD/MM')}`} link={facts ? `Xem cả ${facts.count} xe` : undefined} onLink={findCars}>
          {featured.length ? (
            <VehicleGrid>{featured.map((v) => <VehicleCard key={v.id} vehicle={v} favorite={favorites.has(v.id)} onFavorite={favorites.toggle} range={period} />)}</VehicleGrid>
          ) : vehicles.isPending ? <Loading label="Đang tải danh sách xe" />
            : <Empty title="Chưa tải được danh sách xe" body={vehicles.isError ? errorText(vehicles.error) : undefined} action={<Button title="Tải lại danh sách xe" kind="secondary" onPress={() => vehicles.refetch()} />} />}
        </Band>

        <Band tint title="Bảng giá và tiền cọc" sub="Giá tính theo giờ nhận xe, chưa gồm phí giao xe" link="So sánh giá từng xe" onLink={findCars}>
          <View>
            <Line name="Tự lái theo ngày" value={facts ? `từ ${money(facts.rate.min)}` : '—'} desc="Nhận tại cơ sở" />
            <Line name="Tiền cọc" value={facts ? `${million(facts.deposit.min)} – ${million(facts.deposit.max)}` : '—'} desc="Hoàn lại sau khi trả xe, trừ phụ phí nếu có" />
            <Line name="Giao xe tận nơi" value="25.000 đ/km" desc="Trong bán kính 20 km, tối thiểu 50.000 đ" />
            <Line name="Vượt quãng đường" value={`${money(policy.excessKmRate)}/km`} desc={`Khi đi quá ${policy.kmLimitPerDay} km cho mỗi ngày thuê`} />
            <Line name="Huỷ đơn" value="hoàn 100% cọc" desc="Khi huỷ trước giờ nhận xe từ 72 giờ; từ 24 đến dưới 72 giờ hoàn 50%" />
          </View>
          <Image source={HOME_PHOTOS.prices} contentFit="cover" transition={200} style={[s.photo, { aspectRatio: 4 / 3 }]} />
        </Band>

        <Band title="Mỗi xe được rửa và kiểm tra trước khi giao">
          <Txt style={s.lead}>Nhân viên chụp xe ở 5 góc, ghi số km và mức nhiên liệu vào biên bản bàn giao. Khi trả xe, hai bên đối chiếu cùng biên bản đó rồi hoàn cọc.</Txt>
          <View style={s.facts}>
            <Fact name="Xe của cơ sở" value={facts ? `${facts.company} xe` : '—'} />
            <Fact name="Xe ký gửi từ chủ xe" value={facts ? `${facts.partner} xe` : '—'} />
            <Fact name="Đời xe" value={facts ? `${facts.year.min} – ${facts.year.max}` : '—'} />
            <Fact name="Chủ xe nhận về" value="70% – 85% doanh thu" />
          </View>
          <Button title="Đăng ký ký gửi xe" kind="secondary" onPress={() => router.push('/partner')} />
          <Image source={HOME_PHOTOS.story} contentFit="cover" transition={200} style={[s.photo, { aspectRatio: 4 / 3 }]} />
        </Band>

        <View style={{ backgroundColor: accent.dark }}>
          <View style={[s.band, { gap: 20 }]}>
            <Txt style={[s.h2, s.light]} accessibilityRole="header">Chọn giờ nhận xe, cơ sở giữ xe cho bạn</Txt>
            <Txt style={s.pale}>Nhân viên xác nhận đơn trong giờ mở cửa, 07:00 đến 21:00</Txt>
            <Button title="Tìm xe trống" onPress={findCars} style={{ borderColor: '#5f8d73' }} />
            <View style={{ gap: 4, marginTop: 12 }}>
              <FooterLink title={policy.facilityAddress || SHORT_ADDRESS} onPress={() => openDirections(policy.facilityAddress)} />
              <FooterLink title={CONTACT_EMAIL} onPress={() => void Linking.openURL(`mailto:${CONTACT_EMAIL}`)} />
              <FooterLink title="Ký gửi xe" onPress={() => router.push('/partner')} />
              <FooterLink title="Điều khoản và dữ liệu cá nhân" onPress={() => router.push('/account/privacy')} />
            </View>
            <Txt v="small" style={s.pale}>{FACILITY_NAME} · Đồ án tốt nghiệp, dữ liệu mô phỏng. Ảnh minh hoạ: Unsplash.</Txt>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Band({ title, sub, link, onLink, tint, children }: { title?: string; sub?: string; link?: string; onLink?: () => void; tint?: boolean; children: ReactNode }) {
  const accent = useAccent();
  return (
    <View style={tint && { backgroundColor: accent.soft }}>
      <View style={[s.band, !title && { paddingTop: 12 }]}>
        {title ? (
          <View style={{ gap: 6 }}>
            <Txt style={s.h2} accessibilityRole="header">{title}</Txt>
            {sub ? <Txt>{sub}</Txt> : null}
            {link ? <Pressable accessibilityRole="link" onPress={onLink} hitSlop={6} style={s.link}><Txt v="label" style={s.linkText}>{link} →</Txt></Pressable> : null}
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

const Line = ({ name, value, desc }: { name: string; value: string; desc?: string }) => (
  <View style={s.line}>
    <View style={{ flexDirection: 'row', gap: 16 }}>
      <Txt v="label" style={{ flex: 1, fontSize: 15 }}>{name}</Txt>
      <Txt tabular style={{ color: color.ink, flexShrink: 1, textAlign: 'right' }}>{value}</Txt>
    </View>
    {desc ? <Txt v="small" style={{ fontSize: 14 }}>{desc}</Txt> : null}
  </View>
);
const Fact = ({ name, value }: { name: string; value: string }) => <View style={{ width: '47%' }}><Txt v="small">{name}</Txt><Txt v="name" tabular>{value}</Txt></View>;
const FooterLink = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable accessibilityRole="link" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}><Txt style={s.light}>{title}</Txt></Pressable>
);

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, paddingBottom: 6, minHeight: 56, backgroundColor: color.white, borderBottomWidth: 1, borderBottomColor: color.line },
  band: { width: '100%', maxWidth: CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 36, gap: 16 },
  photo: { width: '100%', backgroundColor: color.sunken },
  h1: { fontFamily: font.regular, fontSize: 31, lineHeight: 38, letterSpacing: -0.7, color: color.ink, marginTop: 4 },
  h2: { fontFamily: font.regular, fontSize: 26, lineHeight: 33, letterSpacing: -0.5, color: color.ink },
  lead: { fontSize: 17, lineHeight: 26 },
  link: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  linkText: { fontSize: 15, textDecorationLine: 'underline' },
  line: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.lineStrong, gap: 2 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  light: { color: color.white },
  pale: { color: '#b9d3c3' },
});
