import { useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { useFavoriteToggle } from '@/features/useFavoriteToggle';
import { SignInPrompt } from '@/features/SignInPrompt';
import { VehicleCard, VehicleGrid } from '@/features/VehicleCard';
import { useAuth } from '@/state/auth';
import { useVehicles } from '@/state/queries';
import { Button, Empty, QueryView, Screen, Txt } from '@/ui';

export default function FavoritesScreen() {
  const router = useRouter();
  const { isCustomer } = useAuth();
  const vehicles = useVehicles();
  const favorites = useFavoriteToggle();
  return (
    <Screen topInset inTab onRefresh={() => Promise.all([vehicles.refetch(), isCustomer ? favorites.query.refetch() : null])}>
      <Txt v="title" accessibilityRole="header">Xe yêu thích</Txt>
      {!isCustomer ? <SignInPrompt body="Đăng nhập để lưu những xe bạn muốn thuê lại." /> : (
        <QueryView query={favorites.query}>
          {(ids) => (
            <QueryView query={vehicles}>
              {(all) => {
                const list = all.filter((v) => ids.includes(v.id));
                return list.length ? <VehicleGrid>{list.map((v) => <VehicleCard key={v.id} vehicle={v} favorite onFavorite={favorites.toggle} />)}</VehicleGrid>
                  : <Empty icon={Heart} title="Chưa lưu xe nào" body="Bấm hình trái tim trên ảnh xe để lưu vào đây." action={<Button title="Tìm xe" onPress={() => router.navigate('/search')} />} />;
              }}
            </QueryView>
          )}
        </QueryView>
      )}
    </Screen>
  );
}
