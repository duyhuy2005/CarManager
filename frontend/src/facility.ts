import { useEffect, useState } from 'react';
import { settingsApi } from './api';
import type { FacilityPolicy } from './api';

/** Địa chỉ dùng khi chưa tải được cài đặt; trùng giá trị mặc định ở máy chủ */
export const DEFAULT_FACILITY_ADDRESS = 'Đường Nguyễn Văn Linh, phường Bần Yên Nhân, TX Mỹ Hào, Hưng Yên';
export const DEFAULT_FACILITY_NAME = 'Cơ sở cho thuê ô tô CarRental Mỹ Hào';

let cache: Promise<FacilityPolicy | null> | null = null;

/** Tải thông tin cơ sở một lần cho cả trang; force sau khi quản trị lưu cài đặt */
export const loadFacility = (force = false) => {
  if (!cache || force) cache = settingsApi.getPolicy().catch(() => null);
  return cache;
};

export function useFacility() {
  const [facility, setFacility] = useState<FacilityPolicy | null>(null);
  useEffect(() => {
    let live = true;
    loadFacility().then((p) => { if (live) setFacility(p); });
    return () => { live = false; };
  }, []);
  return facility;
}

export const facilityAddress = (f?: { facilityAddress?: string | null } | null) => f?.facilityAddress || DEFAULT_FACILITY_ADDRESS;
