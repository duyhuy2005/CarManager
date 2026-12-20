/** Trạng thái GPLX như API trả về (enum DrivingLicenseStatus ở backend) */
export type DrivingLicenseStatus = 'None' | 'Pending' | 'Verified' | 'Rejected';

export const LICENCE_STATUS_LABEL: Record<DrivingLicenseStatus, string> = {
  None: 'Chưa xác thực',
  Pending: 'Chờ duyệt',
  Verified: 'Đã xác thực',
  Rejected: 'Từ chối',
};

export const licenceStatusLabel = (s?: DrivingLicenseStatus | null) => LICENCE_STATUS_LABEL[s ?? 'None'] ?? LICENCE_STATUS_LABEL.None;
