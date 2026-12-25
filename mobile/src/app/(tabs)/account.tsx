import { Screen, Txt } from '@/ui';
import { AccountMenu } from '@/features/AccountMenu';
import { SignInPrompt } from '@/features/SignInPrompt';
import { useAuth } from '@/state/auth';

export default function AccountScreen() {
  const { user, refresh } = useAuth();
  return (
    <Screen topInset inTab onRefresh={user ? refresh : undefined}>
      <Txt v="title" accessibilityRole="header">Tài khoản</Txt>
      {!user ? <SignInPrompt body="Đăng nhập để đặt xe và quản lý giấy tờ của bạn." /> : null}
      <AccountMenu />
    </Screen>
  );
}
