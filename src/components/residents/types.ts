import type { AllocationRecord, BedTransferRecord } from '../rooms/types';

export interface PermanentAddress {
  line1?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}

export interface ResidentProfile {
  _id: string;
  residentCode: string;
  fullName: string;
  mobile: string;
  alternateMobile?: string;
  emergencyContact: string;
  emergencyContactName?: string;
  emergencyContactRelation?: string;
  guardianName?: string;
  guardianRelation?: string;
  guardianMobile?: string;
  email?: string;
  dateOfBirth?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  bloodGroup?: string;
  occupationOrCollege?: string;
  organizationOrInstitution?: string;
  permanentAddress?: PermanentAddress;
  idProofType?: 'AADHAAR' | 'PAN' | 'PASSPORT' | 'DRIVING_LICENSE' | 'COLLEGE_ID';
  idNumberMasked?: string;
  kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  kycRemarks?: string;
  kycVerifiedAt?: string | null;
  profilePhotoDocId?: string | null;
  joiningDate: string;
  noticeSubmittedAt?: string | null;
  expectedVacatingDate?: string | null;
  vacatedAt?: string | null;
  status: 'ACTIVE' | 'NOTICE_PERIOD' | 'VACATED';
  monthlyRent: number;
  securityDeposit: number;
  notes?: string;
  roomId?: {
    _id?: string;
    roomNumber: string;
    roomName?: string;
    building?: string;
    floor?: number;
    sharingType?: number;
  } | null;
  bedId?: {
    _id?: string;
    bedCode: string;
    bedType?: string;
    status?: string;
  } | null;
}

export interface ProtectedDocMeta {
  _id: string;
  docType: string;
  fileName: string;
  mimeType: string;
  byteSize?: number;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  remarks?: string;
  createdAt: string;
  verifiedAt?: string | null;
}

export interface VacatingRecordInfo {
  _id: string;
  noticeDate?: string | null;
  vacatedAt: string;
  reason: string;
  pendingDuesAmount: number;
  damageDeduction: number;
  depositRefunded: number;
  refundMode: string;
  refundReference?: string;
  roomInspectionPassed: boolean;
  duesSettled: boolean;
  remarks?: string;
}

export interface AdmissionRecordInfo {
  _id: string;
  admissionNumber?: string;
  admissionDate: string;
  monthlyRent: number;
  securityDeposit: number;
  advancePaid?: number;
  admissionSource?: string;
  status: 'CONFIRMED' | 'PENDING' | 'CANCELLED';
  notes?: string;
  cancelReason?: string;
  residentId?: {
    _id?: string;
    fullName: string;
    residentCode: string;
    mobile: string;
    kycStatus?: string;
    idNumberMasked?: string;
  };
  roomId?: {
    _id?: string;
    roomNumber: string;
    building?: string;
    sharingType?: number;
  };
  bedId?: {
    _id?: string;
    bedCode: string;
  };
  rentPlanId?: {
    _id?: string;
    roomTypeLabel: string;
    monthlyRent: number;
  } | null;
}

export interface PortalAccountInfo {
  exists: boolean;
  userId: string;
  email: string;
  phone: string;
  role: string;
  isActive: boolean;
  isLocked: boolean;
  lockedUntil?: string | null;
  failedLoginAttempts: number;
  lastLoginAt?: string | null;
}

export interface ResidentFullDetailResponse {
  resident: ResidentProfile;
  admission: AdmissionRecordInfo | null;
  vacatingRecord: VacatingRecordInfo | null;
  documents: ProtectedDocMeta[];
  allocations: AllocationRecord[];
  transfers: BedTransferRecord[];
  recentPayments: Array<{
    _id: string;
    amount: number;
    paymentType: string;
    mode: string;
    paymentDate: string;
    verificationStatus: string;
  }>;
  openInvoices: Array<{
    _id: string;
    billingMonth: string;
    rentAmount: number;
    paidAmount: number;
    balanceDue: number;
    status: string;
  }>;
  portalAccount?: PortalAccountInfo | null;
}

export interface ResidentStatsSummary {
  totalResidents: number;
  activeResidents: number;
  noticePeriodResidents: number;
  vacatedResidents: number;
  pendingKyc: number;
  verifiedKyc: number;
  monthAdmissions: number;
}
