import { useQueryClient } from '@tanstack/react-query';
import { ServerForm } from '@/features/ServerForm';
import { Screen } from '@/ui';

export default function ServerScreen() {
  const client = useQueryClient();
  return <Screen><ServerForm onSaved={() => void client.invalidateQueries()} /></Screen>;
}
