import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export interface LocalImage { uri: string }
export type ImageSource = 'camera' | 'library';

/** Cạnh dài tối đa. Đủ đọc chữ trên GPLX và số ODO, mà vẫn gửi nhanh bằng 4G. */
const MAX_EDGE = 1920;

/** null khi người dùng bấm huỷ. Báo lỗi khi chưa được cấp quyền. */
export async function pickImage(source: ImageSource): Promise<LocalImage | null> {
  if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Chưa được phép dùng máy ảnh. Mở Cài đặt của điện thoại, chọn CarRental rồi bật quyền Máy ảnh.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const result = await (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
  if (result.canceled) return null;
  const { uri, width, height } = result.assets[0];
  // Lưu lại thành JPEG: ảnh HEIC của iPhone không được máy chủ nhận, và bản lưu mới không kèm toạ độ chụp
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_EDGE) context.resize(width >= height ? { width: MAX_EDGE, height: null } : { width: null, height: MAX_EDGE });
  const saved = await (await context.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { uri: saved.uri };
}

export async function toFormData({ uri }: LocalImage): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(uri)).blob(), 'anh.jpg');
  else form.append('file', { uri, name: 'anh.jpg', type: 'image/jpeg' } as unknown as Blob); // dạng tệp riêng của React Native
  return form;
}
