import { useRouter } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { matches } from '@/lib/format';
import { LICENCE_STATUS } from '@/lib/rental';
import { useCustomers } from '@/state/queries';
import { Badge, Empty, Field, FilterBar, List, ListItem, QueryView, Screen } from '@/ui';

export default function CustomersScreen() {
  const router = useRouter();
  const query = useCustomers();
  const [filter, setFilter] = useState<'pending' | 'all' | null>(null);
  const [search, setSearch] = useState('');
  return (
    <Screen onRefresh={query.refetch}>
      <QueryView query={query}>
        {(all) => {
          const pending = all.filter((c) => c.drivingLicenseStatus === 'Pending' && c.hasLicensePhoto);
          const shown = filter ?? (pending.length ? 'pending' : 'all');
          const list = (search.trim() || shown === 'all' ? all : pending).filter((c) => matches(search, c.fullName, c.phoneNumber, c.username));
          return (
            <View style={{ gap: 16, flexGrow: 1 }}>
              <Field label="Tìm khách" placeholder="Tên hoặc số điện thoại" value={search} onChangeText={setSearch} autoCorrect={false} />
              <FilterBar options={[{ value: 'pending', label: 'GPLX chờ duyệt', count: pending.length }, { value: 'all', label: 'Tất cả khách' }]} value={shown} onChange={setFilter} />
              {list.length ? <List>{list.map((c) => <ListItem key={c.id} title={c.fullName} sub={c.phoneNumber} right={<Badge {...LICENCE_STATUS[c.drivingLicenseStatus ?? 'None']} />} onPress={() => router.push({ pathname: '/staff/customer/[id]', params: { id: c.id } })} />)}</List>
                : <Empty icon={SearchX} title={shown === 'pending' && !search ? 'Không có giấy phép chờ duyệt' : 'Không tìm thấy khách'} />}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
