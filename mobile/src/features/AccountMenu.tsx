import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Banknote, Bell, CarFront, FileText, IdCard, LogOut, MapPin, Phone, Server, ShieldCheck, Trash2, UserRound } from 'lucide-react-native';
import { Linking, View } from 'react-native';
import { LICENCE_STATUS } from '@/lib/rental';
import { useAuth } from '@/state/auth';
import { useNotifications, usePolicy } from '@/state/queries';
import { Badge, Card, confirm, List, ListItem, Section, Txt } from '@/ui';
import { openDirections } from './openDirections';

const ROLE = { Admin: 'Quản trị viên', Staff: 'Nhân viên', Customer: 'Khách hàng' };

export function AccountMenu() {
  const router = useRouter();
  const { user, isCustomer, isStaff, signOut } = useAuth();
  const { policy } = usePolicy();
  const unread = useNotifications().data?.unread;
  const licence = LICENCE_STATUS[user?.drivingLicenseStatus ?? 'None'];

  const leave = async () => {
    if (await confirm({ title: 'Đăng xuất khỏi máy này?', body: 'Bạn cần nhập lại mật khẩu để vào lần sau.', action: 'Đăng xuất' })) await signOut();
  };

  return (
    <>
      {user ? (
        <Card>
          <Txt v="heading">{user.fullName}</Txt>
          <Txt v="small">{ROLE[user.role]}{user.phoneNumber ? ` · ${user.phoneNumber}` : ''}</Txt>
          {isCustomer ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Txt v="small">Giấy phép lái xe</Txt><Badge {...licence} /></View> : null}
        </Card>
      ) : null}
      {user ? (
        <List>
          <ListItem icon={Bell} title="Thông báo" sub={unread ? `${unread} chưa đọc` : undefined} onPress={() => router.push('/notifications')} />
          <ListItem icon={UserRound} title="Thông tin cá nhân" onPress={() => router.push('/account/profile')} />
          {isCustomer ? <ListItem icon={IdCard} title="Giấy phép lái xe" sub={licence.label} onPress={() => router.push('/account/licence')} /> : null}
          {isCustomer ? <ListItem icon={Banknote} title="Tài khoản nhận hoàn cọc" sub={user.refundBankName ?? 'Chưa khai'} onPress={() => router.push('/account/refund')} /> : null}
          <ListItem icon={ShieldCheck} title="Mật khẩu và thiết bị" onPress={() => router.push('/account/security')} />
        </List>
      ) : null}
      <Section title="Cơ sở">
        <List>
          <ListItem icon={MapPin} title="Chỉ đường đến cơ sở" sub={policy.facilityAddress} onPress={() => openDirections(policy.facilityAddress)} />
          {policy.hotline ? <ListItem icon={Phone} title="Gọi cơ sở" sub={policy.hotline} onPress={() => void Linking.openURL(`tel:${policy.hotline}`)} /> : null}
          {isStaff ? null : <ListItem icon={CarFront} title="Ký gửi xe" sub="Dành cho chủ xe muốn cho thuê" onPress={() => router.push('/partner')} />}
          <ListItem icon={FileText} title="Điều khoản và dữ liệu cá nhân" onPress={() => router.push('/account/privacy')} />
          {__DEV__ ? <ListItem icon={Server} title="Địa chỉ máy chủ" sub="Chỉ có trong bản chạy thử" onPress={() => router.push('/account/server')} /> : null}
        </List>
      </Section>
      {user ? (
        <List>
          <ListItem icon={LogOut} title="Đăng xuất" onPress={leave} />
          {isCustomer ? <ListItem icon={Trash2} title="Xoá tài khoản" danger onPress={() => router.push('/account/delete')} /> : null}
        </List>
      ) : null}
      <Txt v="small" style={{ textAlign: 'center' }}>Phiên bản {Constants.expoConfig?.version}</Txt>
    </>
  );
}
