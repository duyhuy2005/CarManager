import type { DrivingLicenseStatus } from './licenceStatus';
export interface User {
  id: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  address?: string;
  citizenId?: string;
  drivingLicenseNumber?: string;
  drivingLicenseName?: string;
  drivingLicenseDob?: string;
  drivingLicenseClass?: string;
  drivingLicenseExpiry?: string;
  dateOfBirth?: string;
  gender?: string;
  avatarUrl?: string;
  completedTripsCount?: number;
  isPhoneVerified?: boolean;
  isEmailVerified?: boolean;
  facebookUrl?: string;
  googleId?: string;
  drivingLicenseFrontImageUrl?: string;
  drivingLicenseStatus?: DrivingLicenseStatus;
  refundBankName?: string | null;
  refundAccountNumber?: string | null;
  refundAccountName?: string | null;
  role: 'Admin' | 'Staff' | 'Customer';
  createdAt?: string;
}

export type VehiclePhotoGroup = 'exterior' | 'interior' | 'trunk' | 'damage';

/** Góc chụp khi giao nhận xe */
export type HandoverSlot = 'front' | 'rear' | 'left' | 'right' | 'dashboard';

export interface VehiclePhoto {
  url: string;
  group: VehiclePhotoGroup;
  note?: string;
  /** Góc giao nhận mà ảnh này làm mẫu được */
  angles?: HandoverSlot[] | null;
  /** Chỉ có với ảnh cơ sở tải lên */
  addedAt?: string;
}

export interface Vehicle {
  id: number;
  /** Số đơn đã hoàn tất của xe, chỉ có ở GET /vehicles/{id} */
  completedTrips?: number;
  licensePlate: string;
  make: string;
  model: string;
  year: number;
  color: string;
  seats: number;
  transmission: string;
  fuelType: string;
  currentOdometerKm: number;
  fuelLevelPercent: number;
  dailyRate: number;
  requiredDeposit: number;
  ownershipType: 'Company' | 'Partner';
  partnerName?: string;
  partnerPhone?: string;
  physicalStatus: 'Available' | 'Rented' | 'InMaintenance' | 'UnderRepair' | 'Decommissioned' | 'WithOwner';
  thumbnailUrl?: string;
  /** Mọi ảnh của xe, ảnh bìa đứng đầu */
  photos?: VehiclePhoto[];
  featuresJson?: string;
  description?: string;
  isAvailableForPeriod?: boolean;
  unavailableReason?: string;
}

export interface Rental {
  id: number;
  bookingCode: string;
  customerId: number;
  customerName?: string;
  customerPhone?: string;
  customerRiskLevel?: number;
  customerRiskNote?: string;
  vehicleId: number;
  vehicleName?: string;
  vehicleThumbnail?: string;
  startDate: string;
  endDate: string;
  deliveryMethod: 'SelfPickup' | 'DoorDelivery';
  deliveryAddress?: string;
  deliveryDistanceKm: number;
  deliveryFee: number;
  rentalDays: number;
  dailyRateSnapshot: number;
  baseRentalFee: number;
  depositAmount: number;
  /** Hạn đặt cọc của đơn đã duyệt; quá hạn đơn tự huỷ */
  depositDueAt?: string | null;
  /** Khách chọn đóng cọc tiền mặt tại cơ sở */
  depositCashRequestedAt?: string | null;
  depositReportedAt?: string | null;
  depositReportReference?: string | null;
  hasDepositProof?: boolean;
  customerPhoneVerified?: boolean;
  myReviewRating?: number | null;
  hasInvoice?: boolean;
  /** Tài khoản nhận hoàn cọc khách khai (chỉ nhân viên nhận được) */
  customerRefundBankName?: string | null;
  customerRefundAccountNumber?: string | null;
  customerRefundAccountName?: string | null;
  totalPenaltyAmount?: number;
  depositDeductedAmount?: number;
  depositRefundAmount?: number;
  isDepositRefunded?: boolean;
  depositReconcilePending?: boolean;
  isPartnerVehicle?: boolean;
  partnerShareAmount?: number;
  insuranceFee?: number;
  extraServiceFee?: number;
  addOnPassengerInsurance?: boolean;
  addOnChildSeat?: boolean;
  addOnExtendedDistanceKm?: number;
  /** Tình trạng tiền: true khi nhân viên đã ghi nhận giao dịch thật */
  depositPaid?: boolean;
  rentPaid?: boolean;
  rentPaidAmount?: number;
  /** Khách báo đã trả tiền thuê, chờ nhân viên xác nhận */
  rentReportedAt?: string | null;
  rentReportedCash?: boolean;
  refundPaid?: boolean;
  extraPaid?: boolean;
  /** Lúc khách khiếu nại phiếu nghiệm thu */
  settlementDisputedAt?: string | null;
  settlementDisputeReason?: string | null;
  disputeResolvedAt?: string | null;
  disputeResolution?: string | null;
  settlementDueAt?: string | null;
  overdueEscalatedAt?: string | null;
  assignedStaffId?: number | null;
  assignedStaffName?: string | null;
  lastContactAt?: string | null;
  extensionRequestedTo?: string | null;
  totalAmount: number;
  status: 'PendingConfirmation' | 'Confirmed' | 'Deposited' | 'InProgress' | 'Completed' | 'Cancelled' | 'Rejected';
  customerNotes?: string;
  staffNotes?: string;
  createdAt: string;
  confirmedAt?: string;
  customerSignatureName?: string;
  customerSignedAt?: string;
  /** Lúc khách báo đã mang xe về điểm trả, chờ cơ sở nghiệm thu */
  returnNotifiedAt?: string;
  vehicleOdometerKm?: number;
  vehicleFuelLevelPercent?: number;
  lastVehicleReturn?: { handoverTime: string; odometerKm: number; fuelLevelPercent: number; vehicleConditionNote?: string; bookingCode: string } | null;
  lastVehicleAccessories?: string | null;
  vehiclePlate?: string;
  vehicle?: Vehicle;
  contract?: {
    id: number;
    contractCode: string;
    status: string;
    signedAt?: string;
    customerSignatureName?: string;
    customerSignedAt?: string;
    documentFileName?: string;
  };
  handovers?: Array<{
    id: number;
    type: 'Delivery' | 'Return';
    handoverTime: string;
    recipientName: string;
    recipientPhone: string;
    odometerKm: number;
    fuelLevelPercent: number;
    vehicleConditionNote: string;
    includedAccessories?: string;
    staffSignatureNote?: string;
    customerSignatureNote?: string;
    frontImageUrl?: string;
    rearImageUrl?: string;
    leftSideImageUrl?: string;
    rightSideImageUrl?: string;
    dashboardImageUrl?: string;
    customerConfirmedAt?: string;
    createdAt?: string;
  }>;
  transactions?: any[];
  damages?: any[];
}

export interface Partner {
  id: number;
  fullName: string;
  phoneNumber: string;
  email?: string;
  address?: string;
  citizenId?: string;
  bankAccountNumber?: string;
  bankName?: string;
  bankBranch?: string;
  revenueSharePercentage: number;
  agreementTerms?: string;
  vehicleCount: number;
  vehicles: Array<{
    id: number;
    licensePlate: string;
    make: string;
    model: string;
    dailyRate: number;
    physicalStatus: string;
  }>;
}

export interface FinancialSummary {
  accountingRule: string;
  formula: string;
  totalActualRevenue: number;
  rentalRevenue: number;
  extraFeeRevenue: number;
  depositTracking: {
    totalDepositReceived: number;
    totalDepositRefunded: number;
    totalDepositDeducted: number;
    currentHoldingDeposit: number;
  };
}

export interface SystemUser {
  id: number;
  username: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  role: 'Admin' | 'Staff' | 'Customer';
  address?: string;
  citizenId?: string;
  drivingLicenseNumber?: string;
  drivingLicenseName?: string;
  drivingLicenseDob?: string;
  drivingLicenseClass?: string;
  drivingLicenseExpiry?: string;
  drivingLicenseStatus?: DrivingLicenseStatus;
  hasLicensePhoto?: boolean;
  isPhoneVerified?: boolean;
  isActive: boolean;
  createdAt: string;
  /** Khách cần lưu ý: 0 không, 1 cảnh báo nhân viên, 2 chặn đặt xe mới */
  riskLevel?: number;
  riskNote?: string;
  riskFlaggedAt?: string;
}

export interface VehicleTimelineItem {
  id: number;
  licensePlate: string;
  make: string;
  model: string;
  year: number;
  seats: number;
  transmission: string;
  fuelType: string;
  dailyRate: number;
  requiredDeposit: number;
  ownershipType: 'Company' | 'Partner';
  partnerName?: string;
  physicalStatus: string;
  thumbnailUrl?: string;
  currentOdometerKm: number;
  fuelLevelPercent: number;
  rentals: Array<{
    id: number;
    bookingCode: string;
    vehicleId: number;
    customerName: string;
    customerPhone: string;
    startDate: string;
    endDate: string;
    status: string;
    deliveryAddress?: string;
  }>;
  maintenanceBlocks: Array<{
    id: number;
    vehicleId: number;
    startTime: string;
    endTime: string;
    blockType: string;
    reason: string;
    serviceProvider?: string;
    status: string;
  }>;
}

export type PartnerRegistrationStatus =
  | 'Pending'
  | 'Verifying'
  | 'SupplementRequired'
  | 'PendingInspection'
  | 'Inspected'
  | 'PendingContract'
  | 'ContractSigned'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled';

export type PartnerContractStatus =
  | 'Draft'
  | 'Active'
  | 'Suspended'
  | 'Expired'
  | 'Terminated';

export interface PartnerRegistration {
  id: number;
  registrationCode: string;
  fullName: string;
  dateOfBirth?: string;
  citizenId: string;
  citizenIdIssueDate?: string;
  citizenIdIssuePlace?: string;
  phoneNumber: string;
  email?: string;
  permanentAddress?: string;
  contactAddress?: string;
  bankAccountNumber?: string;
  bankName?: string;
  bankBranch?: string;

  make: string;
  model: string;
  variant?: string;
  licensePlate: string;
  vinNumber?: string;
  engineNumber?: string;
  yearOfManufacture: number;
  color?: string;
  seats: number;
  transmission: string;
  fuelType: string;
  currentOdometerKm: number;
  expectedRentalPricePerDay: number;
  vehicleDescription?: string;

  frontPhotoUrl?: string;
  rearPhotoUrl?: string;
  leftSidePhotoUrl?: string;
  rightSidePhotoUrl?: string;
  interiorPhotoUrl?: string;
  odometerPhotoUrl?: string;
  engineBayPhotoUrl?: string;
  registrationDocUrl?: string;
  inspectionCertificateUrl?: string;
  proofOfOwnershipDocUrl?: string;
  insuranceDocUrl?: string;

  expectedCooperationDuration?: string;
  specialRequests?: string;
  notes?: string;

  status: PartnerRegistrationStatus;
  statusText?: string;
  assignedStaffId?: number;
  assignedStaffName?: string;
  approvedByAdminId?: number;
  approvedByAdminName?: string;
  rejectionReason?: string;
  supplementNotes?: string;
  agreedCommissionRate?: number;
  partnerId?: number;
  partnerName?: string;
  vehicleId?: number;
  vehiclePlate?: string;

  createdAt: string;
  updatedAt?: string;
  approvedAt?: string;
  rejectedAt?: string;

  carTitle?: string;
  inspectionCount?: number;
  latestInspectionPassed?: boolean;
  inspections?: VehicleInspectionRecord[];
  contract?: PartnerContract;
}

export interface VehicleInspectionRecord {
  id: number;
  inspectionDate: string;
  inspectorStaffName?: string;
  exteriorStatus: string;
  interiorStatus: string;
  tireStatus: string;
  engineAndTransmissionStatus: string;
  electricalAndLightingStatus: string;
  airConditioningStatus: string;
  safetyEquipmentStatus: string;
  actualOdometerKm: number;
  actualFuelPercent: number;
  result: 'Passed' | 'Failed' | 'ConditionalPass';
  isPassed: boolean;
  overallEvaluation: string;
  recommendations?: string;
  inspectionPhotosJson?: string;
}

export interface PartnerContract {
  id: number;
  contractCode: string;
  partnerId: number;
  partnerName?: string;
  partnerPhone?: string;
  vehicleId?: number;
  vehiclePlate?: string;
  carTitle?: string;
  startDate: string;
  endDate: string;
  commissionRate: number;
  companyRate: number;
  paymentCycle: string;
  termsAndConditions?: string;
  status: PartnerContractStatus;
  signedDate?: string;
  contractDocumentUrl?: string;
  createdAt: string;
}

export interface PartnerSettlement {
  id: number;
  settlementCode: string;
  periodStartDate: string;
  periodEndDate: string;
  totalRentalRevenue: number;
  revenueShareRate: number;
  sharedAmount: number;
  deductions: number;
  netPayableAmount: number;
  status: 'Draft' | 'Confirmed' | 'Paid' | 'Cancelled';
  paidAt?: string;
  paymentReceiptReference?: string;
  notes?: string;
  createdAt: string;
}

