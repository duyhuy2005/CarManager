import type { LocalImage } from '@/lib/images';
import { toFormData } from '@/lib/images';
import { api, type Ack } from './client';
import type {
  AppNotification, BlockedInterval, CancelPreview, CashClosing, CashLedger, ContractContent, ContractFees, CustomerRow, FacilityPolicy, FollowUp,
  Invoice, LicenceStatus, MaintenanceRow, Rental, Review, ShiftHandover, ShiftPreview, TimelineVehicle, User, Vehicle,
} from './types';

export * from './types';
export { ApiError, errorText, type Ack } from './client';
export { photoUrl } from './baseUrl';

interface Data<T> { success: boolean; data: T }
interface Session { success: boolean; token: string; user: User }
type AckToken = Ack & { token: string };

export interface RegisterInput {
  username: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  address: string;
  acceptTerms: boolean;
}

export interface BookingInput {
  vehicleId: number;
  startDate: string;
  endDate: string;
  deliveryMethod: Rental['deliveryMethod'];
  deliveryAddress?: string;
  deliveryDistanceKm: number;
  customerNotes?: string;
  addOnPassengerInsurance: boolean;
  addOnChildSeat: boolean;
  addOnExtendedDistanceKm: number;
}

/** 1 = tiền mặt, 2 = chuyển khoản, đúng enum PaymentMethod của máy chủ */
export type PayMethod = 1 | 2;

export interface HandoverPhotos {
  frontImageUrl?: string;
  rearImageUrl?: string;
  leftSideImageUrl?: string;
  rightSideImageUrl?: string;
  dashboardImageUrl?: string;
}

interface HandoverBase extends HandoverPhotos {
  recipientName?: string;
  recipientPhone?: string;
  odometerKm: number | null;
  fuelLevelPercent: number | null;
  vehicleConditionNote: string;
  customerSignedOnPaper?: boolean;
  customerSignerName?: string;
}

export interface DeliveryInput extends HandoverBase {
  includedAccessories?: string;
  autoActivate: boolean;
}

export interface ReturnInput extends HandoverBase {
  cleaningPenalty: number;
  deodorize: boolean;
  damages: { description: string; cost: number; photoPath?: string; quoteRef?: string }[];
  finalizeNow: boolean;
}

const data = <T>(p: Promise<Data<T>>) => p.then((r) => r.data);

export const authApi = {
  login: (username: string, password: string) => api.post<Session>('/auth/login', { username, password }),
  register: (input: RegisterInput) => api.post<Session>('/auth/register', input),
  me: () => api.get<{ user: User }>('/auth/me').then((r) => r.user),
  exportData: () => api.get<object>('/auth/me/export'),
  updateProfile: (input: { fullName: string; dateOfBirth?: string; gender?: string; address?: string }) => api.put('/auth/profile', input),
  updatePhone: (phoneNumber: string) => api.put('/auth/profile/phone', { phoneNumber }),
  updateEmail: (email: string) => api.put('/auth/profile/email', { email }),
  sendEmailCode: () => api.post('/auth/email/send-code'),
  verifyEmail: (code: string) => api.post('/auth/email/verify', { code }),
  updateLicence: (input: { drivingLicenseNumber: string; drivingLicenseName: string; drivingLicenseDob?: string; drivingLicenseClass: string; drivingLicenseExpiry?: string }) =>
    api.put('/auth/profile/license', input),
  uploadLicencePhoto: async (image: LocalImage) =>
    api.upload<Ack & { drivingLicenseStatus: LicenceStatus }>('/auth/profile/license-photo', await toFormData(image)),
  saveRefundAccount: (input: { bankName?: string; accountNumber?: string; accountName?: string }) => api.put('/auth/profile/refund-account', input),
  changePassword: (currentPassword: string, newPassword: string) => api.put<AckToken>('/auth/password', { currentPassword, newPassword }),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  logoutAll: () => api.post<AckToken>('/auth/logout-all'),
  deleteAccount: (password: string, reason?: string) => api.post('/auth/delete-account', { password, reason }),
  favorites: () => data(api.get<Data<{ vehicleId: number }[]>>('/auth/favorites')).then((rows) => rows.map((r) => r.vehicleId)),
  addFavorite: (id: number) => api.post(`/auth/favorites/${id}`),
  removeFavorite: (id: number) => api.delete(`/auth/favorites/${id}`),
};

export const vehiclesApi = {
  list: (range?: { startDate: string; endDate: string }) => data(api.get<Data<Vehicle[]>>('/vehicles', range)),
  detail: (id: number) => data(api.get<Data<Vehicle>>(`/vehicles/${id}`)),
  reviews: (id: number) => api.get<{ count: number; average: number; data: Review[] }>(`/vehicles/${id}/reviews`),
  blocked: (id: number, fromDate: string, toDate: string) =>
    api.get<{ blockedIntervals: BlockedInterval[] }>(`/vehicles/${id}/availability`, { fromDate, toDate }).then((r) => r.blockedIntervals),
  timeline: (fromDate: string, toDate: string) => data(api.get<Data<TimelineVehicle[]>>('/vehicles/schedule-timeline', { fromDate, toDate })),
  maintenance: () => data(api.get<Data<MaintenanceRow[]>>('/vehicles/maintenance')),
  scheduleMaintenance: (vehicleId: number, input: { blockType: number; startTime: string; endTime: string; reason: string; serviceProvider?: string; estimatedCost: number }) =>
    api.post(`/vehicles/${vehicleId}/maintenance`, input),
  startMaintenance: (id: number) => api.post(`/vehicles/maintenance/${id}/start`),
  completeMaintenance: (id: number, input: { actualCost: number; odometerKm: number; invoiceRef?: string; note?: string; paidByCash: boolean }) =>
    api.post(`/vehicles/maintenance/${id}/complete`, input),
  cancelMaintenance: (id: number, reason: string) => api.post(`/vehicles/maintenance/${id}/cancel`, { reason }),
};

export interface PartnerInput {
  fullName: string; phoneNumber: string; citizenId: string; dateOfBirth?: string; email?: string; permanentAddress: string; contactAddress: string;
  bankAccountNumber?: string; bankName?: string; bankBranch?: string;
  make: string; model: string; variant?: string; licensePlate: string; yearOfManufacture: number; color?: string; seats: number; transmission: string; fuelType: string;
  currentOdometerKm: number; expectedRentalPricePerDay: number; vehicleDescription?: string;
  expectedCooperationDuration: string; specialRequests?: string; notes?: string; agreeTerms: boolean; agreeDataProcessing: boolean; registrationSource: string;
}
export interface PartnerStatus {
  registrationCode: string; fullName: string; licensePlate: string; carTitle: string; status: string; statusText: string; createdAt: string;
  assignedStaffName?: string; supplementNotes?: string; rejectionReason?: string;
}
/** Hồ sơ ký gửi xe của chủ xe, không cần đăng nhập */
export const partnersApi = {
  submit: (input: PartnerInput & Record<string, unknown>) => api.post<Ack & { registrationCode: string }>('/partner-registrations/submit', input),
  status: (code: string, phone: string) => data(api.get<Data<PartnerStatus>>(`/partner-registrations/status/${encodeURIComponent(code)}`, { phone })),
};

export const settingsApi = {
  policy: () => data(api.get<Data<FacilityPolicy>>('/settings/policy')),
  savePolicy: (policy: FacilityPolicy) => api.put('/settings/policy', policy),
};

export const notificationsApi = {
  list: (take = 60) => api.get<{ unread: number; data: AppNotification[] }>('/notifications', { take }),
  read: (id: number) => api.post(`/notifications/${id}/read`),
  readAll: () => api.post('/notifications/read-all'),
};

export const rentalsApi = {
  list: () => data(api.get<Data<Rental[]>>('/rentals')),
  detail: (id: number) => data(api.get<Data<Rental>>(`/rentals/${id}`)),
  /** Bảng phụ phí của riêng đơn này, theo hợp đồng đã ký */
  fees: (id: number) => data(api.get<Data<ContractFees>>(`/rentals/${id}/fees`)),
  contract: (id: number) => api.get<ContractContent>(`/rentals/${id}/contract-content`),
  invoice: (id: number) => data(api.get<Data<Invoice>>(`/rentals/${id}/invoice`)),
  cancelPreview: (id: number, facilityFault = false) => api.get<CancelPreview>(`/rentals/${id}/cancel-preview`, { facilityFault }),
  cancel: (id: number, reason: string, facilityFault = false) => api.post(`/rentals/${id}/cancel`, { reason, facilityFault }),

  // Khách
  create: (input: BookingInput) => api.post<Ack & { bookingCode: string; rentalId: number }>('/rentals', input),
  sign: (id: number, input: { signatureDataUrl: string; citizenId: string; drivingLicenseNumber: string; address: string; feesStamp: string }) => api.post(`/rentals/${id}/sign-contract`, input),
  uploadDepositProof: async (id: number, image: LocalImage) => api.upload<Ack>(`/rentals/${id}/deposit-proof`, await toFormData(image)),
  reportDeposit: (id: number, referenceCode: string) => api.post(`/rentals/${id}/record-deposit`, { paymentMethod: 2, referenceCode }),
  requestCashDeposit: (id: number) => api.post(`/rentals/${id}/deposit-cash-request`),
  reportRent: (id: number, cash: boolean) => api.post(`/rentals/${id}/rent-report`, { cash }),
  confirmDelivery: (id: number) => api.post(`/rentals/${id}/confirm-delivery-handover`),
  requestExtension: (id: number, newEndDate: string, note?: string) => api.post(`/rentals/${id}/extension-request`, { newEndDate, note }),
  notifyReturn: (id: number, note?: string) => api.post(`/rentals/${id}/notify-return`, { note }),
  confirmSettlement: (id: number) => api.post(`/rentals/${id}/confirm-settlement`),
  dispute: (id: number, reason: string) => api.post(`/rentals/${id}/dispute-settlement`, { reason }),
  review: (id: number, rating: number, comment?: string) => api.post(`/rentals/${id}/review`, { rating, comment }),

  // Nhân viên
  confirm: (id: number, staffNotes?: string) => api.post(`/rentals/${id}/confirm`, { staffNotes }),
  reject: (id: number, reason: string) => api.post(`/rentals/${id}/reject`, { reason }),
  recordDeposit: (id: number, amount: number, paymentMethod: PayMethod, referenceCode?: string) =>
    api.post(`/rentals/${id}/record-deposit`, { amount, paymentMethod, referenceCode }),
  rejectRentReport: (id: number, reason: string) => api.post(`/rentals/${id}/reject-rent-report`, { reason }),
  rejectDepositReport: (id: number, reason: string) => api.post(`/rentals/${id}/reject-deposit-report`, { reason }),
  reconcileDeposit: (id: number, received: boolean, reference: string) => api.post(`/rentals/${id}/reconcile-deposit`, { received, reference }),
  recordMoney: (id: number, kind: 'Rent' | 'Refund' | 'Extra', paymentMethod: PayMethod, reference?: string) =>
    api.post(`/rentals/${id}/record-money`, { kind, paymentMethod, reference }),
  uploadHandoverPhoto: async (id: number, image: LocalImage) =>
    api.upload<{ path: string }>(`/rentals/${id}/handover-photo`, await toFormData(image)).then((r) => r.path),
  handoverDelivery: (id: number, input: DeliveryInput) => api.post(`/rentals/${id}/handover-delivery`, input),
  handoverReturn: (id: number, input: ReturnInput) => api.post(`/rentals/${id}/handover-return`, input),
  extend: (id: number, newEndDate: string, reason: string, channel: string) => api.post(`/rentals/${id}/extend`, { newEndDate, reason, channel }),
  declineExtension: (id: number, note: string) => api.post(`/rentals/${id}/extension-request/decline`, { note }),
  resolveDispute: (id: number, note: string) => api.post(`/rentals/${id}/resolve-dispute`, { note }),
  assign: (id: number, staffId: number | null) => api.post(`/rentals/${id}/assign`, { staffId }),
  followUps: (id: number) => data(api.get<Data<FollowUp[]>>(`/rentals/${id}/follow-ups`)),
  addFollowUp: (id: number, input: { kind: 'Contact' | 'Escalation' | 'Recovery'; channel?: string; outcome?: string; note: string; promisedAt?: string }) =>
    api.post(`/rentals/${id}/follow-ups`, input),

  // Quỹ
  cashLedger: (date: string) => api.get<CashLedger>('/rentals/cash-ledger', { date }),
  cashClosings: () => api.get<{ data: CashClosing[]; unclosed: { staffId: number; staffName: string; businessDate: string }[] }>('/rentals/cash-closings'),
  closeCash: (date: string, countedCash: number, note?: string) => api.post('/rentals/cash-closings', { date, countedCash, note }),
  reviewClosing: (id: number, decision: 'confirm' | 'reopen', note?: string) => api.post(`/rentals/cash-closings/${id}/${decision}`, { note }),
};

export const customersApi = {
  list: () => data(api.get<Data<CustomerRow[]>>('/auth/users')).then((rows) => rows.filter((r) => r.role === 'Customer')),
  reviewLicence: (id: number, approve: boolean, note?: string) => api.post(`/auth/users/${id}/license-review`, { approve, note }),
  verifyPhone: (id: number) => api.post(`/auth/users/${id}/verify-phone`),
};

export const shiftsApi = {
  preview: () => api.get<ShiftPreview>('/shift-handovers/preview'),
  list: () => data(api.get<Data<ShiftHandover[]>>('/shift-handovers', { days: 30 })),
  create: (input: { toStaffId: number; note: string; items: { rentalId: number; note?: string }[] }) => api.post('/shift-handovers', input),
  accept: (id: number, note?: string) => api.post(`/shift-handovers/${id}/accept`, { note }),
  reject: (id: number, note: string) => api.post(`/shift-handovers/${id}/reject`, { note }),
  cancel: (id: number) => api.post(`/shift-handovers/${id}/cancel`),
};
