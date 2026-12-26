import { useRouter } from 'expo-router';
import { ArrowLeftRight, IdCard, Landmark, Wallet, Wrench } from 'lucide-react-native';
import { AccountMenu } from '@/features/AccountMenu';
import { useAuth } from '@/state/auth';
import { usePolicy, useShiftPreview } from '@/state/queries';
import { List, ListItem, Screen, Section, Txt } from '@/ui';

export default function MoreScreen() {
  const router = useRouter();
  const { isAdmin, refresh } = useAuth();
  const { policy } = usePolicy();
  const incoming = useShiftPreview().data?.incomingPending;
  return (
    <Screen topInset inTab onRefresh={refresh}>
      <Txt v="title" accessibilityRole="header">Thêm</Txt>
      <Section title="Công việc">
        <List>
          <ListItem icon={IdCard} title="Khách hàng và GPLX" sub="Duyệt giấy phép, xác nhận số điện thoại" onPress={() => router.push('/staff/customers')} />
          <ListItem icon={Wallet} title="Quỹ trong ngày" sub="Sổ thu chi và chốt quỹ" onPress={() => router.push('/staff/cash')} />
          <ListItem icon={ArrowLeftRight} title="Giao ca" sub={incoming ? `${incoming} phiếu chờ bạn nhận` : 'Bàn giao đơn cho người trực sau'} onPress={() => router.push('/staff/shifts')} />
          <ListItem icon={Wrench} title="Bảo dưỡng xe" sub="Đưa xe vào xưởng, ghi chi phí" onPress={() => router.push('/staff/maintenance')} />
          {isAdmin ? <ListItem icon={Landmark} title="Tài khoản nhận cọc" sub={policy.depositBankName ?? 'Chưa khai, khách chưa thấy mã QR'} onPress={() => router.push('/staff/deposit-account')} /> : null}
        </List>
        {isAdmin ? <Txt v="small">Tài chính, nhân viên, xe ký gửi, giá thuê và các cài đặt khác của cơ sở làm trên trang web quản trị.</Txt> : null}
      </Section>
      <AccountMenu />
    </Screen>
  );
}
