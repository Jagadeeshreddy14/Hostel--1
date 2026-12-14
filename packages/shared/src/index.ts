export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  HOSTEL_ADMIN = 'HOSTEL_ADMIN',
  MANAGER = 'MANAGER',
  ACCOUNTANT = 'ACCOUNTANT',
  RECEPTIONIST = 'RECEPTIONIST',
  WARDEN = 'WARDEN',
  RESIDENT = 'RESIDENT',
}

export enum SharingType {
  SINGLE = 1,
  DOUBLE = 2,
  TRIPLE = 3,
  FOUR_SHARING = 4,
}

export enum BedStatus {
  VACANT = 'VACANT',
  OCCUPIED = 'OCCUPIED',
  RESERVED = 'RESERVED',
  MAINTENANCE = 'MAINTENANCE',
}

export enum ResidentStatus {
  ACTIVE = 'ACTIVE',
  VACATED = 'VACATED',
}

export enum PaymentVerificationStatus {
  DRAFT_LOCAL = 'DRAFT_LOCAL',
  SUBMITTED_SCREENSHOT = 'SUBMITTED_SCREENSHOT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  VERIFIED_APPROVED = 'VERIFIED_APPROVED',
  REJECTED = 'REJECTED',
}

export interface HostelTenantContext {
  hostelId: string;
  hostelCode: string;
  name: string;
  location: string;
  initialCapacity: number;
}

export const INITIAL_HOSTEL_PROFILE: HostelTenantContext = {
  hostelId: 'hostel_ssbh_dilsukhnagar',
  hostelCode: 'SSBH-DILSUKHNAGAR',
  name: 'Sri Srinivasa Boys Hostel',
  location: 'Dilsukhnagar, Hyderabad',
  initialCapacity: 150,
};

export interface MonorepoPhase {
  phaseNumber: number;
  title: string;
  scope: string;
  status: 'COMPLETED' | 'ACTIVE' | 'PLANNED';
}
