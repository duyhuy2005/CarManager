import { Linking } from 'react-native';

export const FACILITY_ADDRESS = 'Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên';
export const openDirections = (address?: string) =>
  void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address || FACILITY_ADDRESS)}`);
