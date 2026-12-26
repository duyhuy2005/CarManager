import { Image, type ImageProps } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowLeft, Camera, House, Images, RotateCcw } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { create } from 'qrcode/lib/core/qrcode';
import { errorText, photoUrl } from '@/api';
import { getToken } from '@/api/session';
import { pickImage, type ImageSource, type LocalImage } from '@/lib/images';
import { Button, FormError, Txt } from './base';
import { Sheet } from './sheet';
import { color, STAFF_ACCENT, toneColor, useAccent } from './theme';

/** Ảnh công khai của xe */
export function Photo({ path, style, ...rest }: Omit<ImageProps, 'source'> & { path?: string }) {
  return <Image source={photoUrl(path)} contentFit="cover" transition={150} {...rest} style={[{ backgroundColor: color.sunken }, style]} />;
}

export interface PrivatePhoto { url: string; label: string }
const withToken = (url: string) => ({ uri: photoUrl(url), headers: { Authorization: `Bearer ${getToken() ?? ''}` } });
/** Giữ nguyên một source qua các lần vẽ lại: source mới là tải lại ảnh, và mỗi lần tải ảnh giấy tờ đều ghi nhật ký */
function PrivateImage({ url, ...rest }: Omit<ImageProps, 'source'> & { url: string }) {
  const source = useMemo(() => withToken(url), [url]);
  return <Image source={source} cachePolicy="memory" {...rest} />;
}
/** Đường dẫn xem ảnh giao nhận; ảnh này chỉ người của đơn mở được */
export const handoverPhotoUrl = (rentalId: number, path: string) => `/api/rentals/${rentalId}/handover-photo?path=${encodeURIComponent(path)}`;

/** Lưới ảnh riêng tư, bấm để xem lớn. Không lưu đệm xuống đĩa vì có ảnh giấy tờ. */
export function PrivatePhotos({ photos }: { photos: PrivatePhoto[] }) {
  const accent = useAccent();
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return <Txt v="small">Chưa có ảnh.</Txt>;
  return (
    <>
      <View style={s.grid}>
        {photos.map((p, i) => (
          <Pressable key={p.url} accessibilityRole="imagebutton" accessibilityLabel={`Xem ảnh ${p.label}`} onPress={() => setOpen(i)} style={[s.cell, photos.length > 2 && s.third]}>
            <PrivateImage url={p.url} contentFit="cover" style={[s.thumb, { borderRadius: accent.radius.control }]} />
            <Txt v="small" style={{ textAlign: 'center' }}>{p.label}</Txt>
          </Pressable>
        ))}
      </View>
      <Viewer photos={photos} index={open} onClose={() => setOpen(null)} secure />
    </>
  );
}

export function Viewer({ photos, index, onClose, secure }: { photos: PrivatePhoto[]; index: number | null; onClose: () => void; secure?: boolean }) {
  return (
    <Modal visible={index !== null} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <SafeAreaProvider>{index !== null ? <ViewerBody photos={photos} index={index} onClose={onClose} secure={secure} /> : null}</SafeAreaProvider>
    </Modal>
  );
}
function ViewerBody({ photos, index, onClose, secure }: { photos: PrivatePhoto[]; index: number; onClose: () => void; secure?: boolean }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(index);
  const [height, setHeight] = useState(0);
  const router = useRouter();
  const home = useAccent() === STAFF_ACCENT ? '/staff' : '/';
  const goHome = () => {
    onClose();
    // Đợi khung ảnh đóng hẳn rồi mới chuyển trang: iOS không cho đổi màn khi khung còn đang mở
    setTimeout(() => {
      if (router.canDismiss()) router.dismissAll();
      router.navigate(home);
    }, 350);
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} extraData={height} data={photos} horizontal pagingEnabled initialScrollIndex={index} keyExtractor={(p) => p.url} showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={(e) => setCurrent(Math.min(photos.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width))))} scrollEventThrottle={32}
        renderItem={({ item }) => secure
          ? <PrivateImage url={item.url} contentFit="contain" accessibilityLabel={item.label} style={{ width, height }} />
          : <Image source={photoUrl(item.url)} contentFit="contain" accessibilityLabel={item.label} style={{ width, height }} />}
      />
      <View style={[s.viewerBar, { paddingTop: insets.top + 4 }]}>
        <Txt v="label" style={{ color: color.white, flex: 1 }}>{photos[current]?.label} · {current + 1}/{photos.length}</Txt>
      </View>
      <View style={[s.viewerFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button title="Thoát" icon={ArrowLeft} kind="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button title="Trang chủ" icon={House} onPress={goHome} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export type SlotState = { status: 'uploading' | 'done' | 'failed'; localUri: string; path?: string; error?: string };

/** Hỏi chụp mới hay chọn ảnh có sẵn */
export function PickSheet({ visible, title, onClose, onPicked }: { visible: boolean; title: string; onClose: () => void; onPicked: (image: LocalImage) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (source: ImageSource) => {
    setError(null);
    setBusy(true);
    try {
      const image = await pickImage(source);
      if (image) { onPicked(image); onClose(); }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <FormError text={error} />
      <Button title="Chụp ảnh" icon={Camera} busy={busy} onPress={() => pick('camera')} />
      <Button title="Chọn từ thư viện" icon={Images} kind="secondary" disabled={busy} onPress={() => pick('library')} />
    </Sheet>
  );
}

/** Ô chụp một góc xe: chọn ảnh, tự tải lên, lỗi thì bấm để gửi lại đúng ảnh đó */
export function PhotoSlot({ label, state, onPicked, style }: { label: string; state?: SlotState; onPicked: (image: LocalImage) => void; style?: StyleProp<ViewStyle> }) {
  const accent = useAccent();
  const [open, setOpen] = useState(false);
  const failed = state?.status === 'failed';
  const text = state?.status === 'uploading' ? 'đang tải lên' : failed ? 'gửi lỗi, bấm để thử lại' : state ? 'đã có, bấm để chụp lại' : 'chưa có';
  return (
    <View style={[s.cell, style]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`Ảnh ${label}: ${text}`} disabled={state?.status === 'uploading'}
        onPress={() => (failed ? onPicked({ uri: state.localUri }) : setOpen(true))}
        style={[s.slot, { borderRadius: accent.radius.control }, state?.status === 'done' && { borderColor: accent.main, borderStyle: 'solid' }, failed && { borderColor: toneColor.bad.fg }]}
      >
        {state ? <Image source={state.localUri} contentFit="cover" style={StyleSheet.absoluteFill} /> : <Camera size={24} color={color.muted} strokeWidth={1.75} />}
        {state?.status === 'uploading' || failed ? (
          <View style={s.cover}>{failed ? <RotateCcw size={24} color={color.white} strokeWidth={1.75} /> : <ActivityIndicator color={color.white} />}</View>
        ) : null}
      </Pressable>
      <Txt v="small" tone={failed ? 'bad' : undefined} style={{ textAlign: 'center' }}>{failed ? 'Gửi lại' : label}</Txt>
      <PickSheet visible={open} title={`Ảnh ${label.toLowerCase()}`} onClose={() => setOpen(false)} onPicked={onPicked} />
    </View>
  );
}

export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { path, box } = useMemo(() => {
    const { modules } = create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.data[y * modules.size + x]) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { path: d, box: modules.size + 8 };
  }, [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ backgroundColor: color.white, alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${box} ${box}`}><Path d={path} fill="#000" /></Svg>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexBasis: '48%', maxWidth: '48%', gap: 4 },
  third: { flexBasis: '31%' },
  thumb: { width: '100%', aspectRatio: 4 / 3, backgroundColor: color.sunken },
  slot: { width: '100%', aspectRatio: 4 / 3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.lineStrong, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: color.scrim, alignItems: 'center', justifyContent: 'center' },
  viewerFooter: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  viewerBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8, backgroundColor: 'rgba(0,0,0,0.5)' },
});
