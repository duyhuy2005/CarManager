import { useRouter } from 'expo-router';
import { UserRound } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, Empty } from '@/ui';

export function SignInPrompt({ body }: { body: string }) {
  const router = useRouter();
  return (
    <Empty icon={UserRound} title="Bạn chưa đăng nhập" body={body} action={
      <View style={{ gap: 10, alignSelf: 'stretch', maxWidth: 360, width: '100%', marginHorizontal: 'auto', marginTop: 8 }}>
        <Button title="Đăng nhập" onPress={() => router.push('/login')} />
        <Button title="Tạo tài khoản" kind="secondary" onPress={() => router.push('/register')} />
      </View>
    } />
  );
}
