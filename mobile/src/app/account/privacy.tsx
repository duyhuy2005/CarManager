import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { authApi } from '@/api';
import { useAuth } from '@/state/auth';
import { useAction } from '@/state/queries';
import { Button, FormError, Screen, Section, Txt } from '@/ui';

const TERMS = [
  'Người thuê phải có GPLX hạng B trở lên còn hạn và trực tiếp nhận xe.',
  'Đơn được giữ khi nhân viên duyệt và khách đặt cọc. Cọc hoàn lại sau khi trả xe, trừ phụ phí và hư hỏng có biên bản.',
  'Huỷ trước giờ nhận xe từ 72 giờ được hoàn đủ cọc, từ 24 đến dưới 72 giờ hoàn một nửa, dưới 24 giờ không hoàn.',
  'Bên cho thuê không giao được xe thì hoàn 100% tiền cọc.',
];
const PRIVACY = [
  ['Dữ liệu cơ sở thu', 'Họ tên, ngày sinh, số điện thoại, email, địa chỉ; số CCCD, thông tin và ảnh giấy phép lái xe; lịch sử đặt xe, hợp đồng, biên bản giao nhận và các khoản thanh toán.'],
  ['Mục đích', 'Xác minh người thuê đủ điều kiện lái xe theo Luật Trật tự, an toàn giao thông đường bộ 2024, lập và thực hiện hợp đồng thuê xe, liên hệ khi giao nhận hoặc quá hạn, giải quyết khiếu nại và lưu chứng từ kế toán.'],
  ['Ai được xem', 'Nhân viên và quản trị viên của cơ sở, khi xử lý đơn, giao nhận xe hoặc duyệt giấy tờ; mỗi lần xem ảnh GPLX và mỗi thay đổi đều ghi nhật ký. Nhân viên chỉ thấy số CCCD đã che bớt. Cơ sở không bán hay chia sẻ dữ liệu cho bên thứ ba, trừ khi cơ quan nhà nước có thẩm quyền yêu cầu theo luật.'],
  ['Lưu trong bao lâu', 'Hợp đồng và chứng từ thanh toán lưu theo thời hạn của Luật Kế toán. Tài khoản chưa từng thuê xe bị xoá giấy tờ và email ngay khi bạn xoá tài khoản.'],
  ['Máy ảnh và thư viện ảnh', 'Ứng dụng chỉ mở máy ảnh hoặc thư viện khi bạn bấm chụp hay chọn ảnh, và chỉ gửi đúng ảnh bạn chọn. Vị trí chụp trong ảnh được bỏ đi trước khi gửi.'],
  ['Quyền của bạn', 'Xem và sửa thông tin trong mục Tài khoản, đổi mật khẩu, đăng xuất mọi thiết bị, xoá tài khoản và tải bản sao dữ liệu cơ sở đang giữ về bạn. Mỗi lần tải được ghi nhật ký.'],
];

export default function PrivacyScreen() {
  const { user } = useAuth();
  const { busy, error, run } = useAction();
  const exportData = () => run(async () => {
    const text = JSON.stringify(await authApi.exportData(), null, 2);
    if (Platform.OS === 'web') {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      link.download = 'du-lieu-cua-toi.json';
      link.click();
      URL.revokeObjectURL(link.href);
      return;
    }
    const file = new File(Paths.cache, 'du-lieu-cua-toi.json');
    try {
      if (file.exists) file.delete();
      file.create();
      await file.write(text);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Lưu dữ liệu của tôi' });
    } finally {
      if (file.exists) file.delete(); // không để bản sao dữ liệu cá nhân nằm lại trong máy
    }
  });
  return (
    <Screen>
      <Section title="Điều khoản thuê xe">{TERMS.map((t) => <Txt key={t}>{t}</Txt>)}</Section>
      <Section title="Bảo vệ dữ liệu cá nhân">
        <Txt>Cơ sở xử lý dữ liệu cá nhân theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.</Txt>
        {PRIVACY.map(([title, body]) => <Section key={title} style={{ gap: 4 }}><Txt v="name">{title}</Txt><Txt>{body}</Txt></Section>)}
      </Section>
      <FormError text={error} />
      {user ? <Button title="Tải dữ liệu của tôi" kind="secondary" busy={busy} onPress={exportData} /> : null}
    </Screen>
  );
}
