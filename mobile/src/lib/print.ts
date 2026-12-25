import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Tạo PDF rồi mở bảng chia sẻ để lưu, gửi hoặc in */
export async function sharePdf(html: string, title: string) {
  if (Platform.OS === 'web') {
    // expo-print trên web chỉ in trang đang mở, nên mở nội dung ở cửa sổ riêng
    const page = window.open('', '_blank');
    if (!page) throw new Error('Trình duyệt chặn cửa sổ in. Cho phép cửa sổ bật lên rồi thử lại.');
    page.document.write(html);
    page.document.close();
    page.print();
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}
