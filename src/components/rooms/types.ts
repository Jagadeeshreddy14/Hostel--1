export interface BuildingOption {
  _id: string;
  name: string;
  code: string;
  status: string;
  totalFloors?: number;
}

export interface FloorOption {
  _id: string;
  buildingId: string | { _id: string; name: string; code: string };
  floorNumber: number;
  floorName: string;
  status: string;
}

export interface RentPlanOption {
  _id: string;
  roomTypeLabel: string;
  sharingType: number;
  monthlyRent: number;
  securityDeposit: number;
  isActive?: boolean;
}

export interface BedResidentRef {
  _id: string;
  fullName: string;
  residentCode: string;
  mobile?: string;
  status?: string;
}

export interface BedItem {
  _id: string;
  roomId: string | { _id: string; roomNumber: string; building?: string; floor?: number; monthlyRent?: number };
  bedCode: string;
  bedNumber?: string;
  bedType?: string;
  status: 'AVAILABLE' | 'VACANT' | 'RESERVED' | 'OCCUPIED' | 'MAINTENANCE' | 'INACTIVE' | string;
  currentResidentId?: BedResidentRef | null;
  allocationDate?: string | null;
  notes?: string;
}

export interface RoomItem {
  _id: string;
  buildingId?: { _id: string; name: string; code: string; status?: string } | string | null;
  floorId?: { _id: string; floorNumber: number; floorName: string; status?: string } | string | null;
  rentPlanId?: { _id: string; roomTypeLabel: string; sharingType: number; monthlyRent: number; securityDeposit: number } | string | null;
  building: string;
  floor: number;
  floorLocation?: string;
  roomNumber: string;
  roomName?: string;
  roomType?: string;
  sharingType: number;
  capacity: number;
  numberOfBeds: number;
  monthlyRent: number;
  securityDeposit?: number;
  attachedBathroom?: boolean;
  ac?: boolean;
  balcony?: boolean;
  facilities?: string[];
  description?: string;
  photographs?: string[];
  status: string;
  occupiedBeds: number;
  vacantBeds: number;
  availableBeds: number;
  reservedBeds: number;
  maintenanceBeds: number;
  inactiveBeds: number;
  occupancyRate: number;
  beds: BedItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AllocationRecord {
  _id: string;
  residentId: {
    _id: string;
    fullName: string;
    residentCode: string;
    mobile?: string;
    status?: string;
  };
  roomId: {
    _id: string;
    roomNumber: string;
    roomName?: string;
    building?: string;
    floor?: number;
  };
  bedId: {
    _id: string;
    bedCode: string;
    bedNumber?: string;
    bedType?: string;
    status?: string;
  };
  allocationDate?: string;
  allocatedAt?: string;
  vacatedAt?: string | null;
  vacatingDate?: string | null;
  monthlyRent: number;
  depositAmount?: number;
  allocationStatus: 'ACTIVE' | 'TRANSFERRED' | 'VACATED' | 'CANCELLED' | string;
  isActive: boolean;
  remarks?: string;
  vacateReason?: string;
  transferFromAllocationId?: string | null;
}

export interface BedTransferRecord {
  _id: string;
  residentId: { _id: string; fullName: string; residentCode: string; mobile?: string };
  fromRoomId: { _id: string; roomNumber: string; building?: string; floor?: number };
  toRoomId: { _id: string; roomNumber: string; building?: string; floor?: number };
  fromBedId: { _id: string; bedCode: string; bedNumber?: string };
  toBedId: { _id: string; bedCode: string; bedNumber?: string };
  transferDate: string;
  reason: string;
  remarks?: string;
}

export interface RoomOccupancyDashboardData {
  summary: {
    totalBuildings: number;
    totalFloors: number;
    totalRooms: number;
    totalBeds: number;
    activeBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    reservedBeds: number;
    maintenanceBeds: number;
    inactiveBeds: number;
    occupancyPercentage: number;
    occupiedRooms: number;
    partiallyOccupiedRooms: number;
    fullRooms: number;
    vacantRooms: number;
    maintenanceRooms: number;
  };
  buildingWise: Array<{
    building: string;
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    reservedBeds: number;
    maintenanceBeds: number;
    inactiveBeds: number;
    occupancyPercentage: number;
  }>;
  floorWise: Array<{
    building: string;
    floor: number;
    floorLocation: string;
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyPercentage: number;
  }>;
  roomWise: Array<{
    _id: string;
    building: string;
    floor: number;
    roomNumber: string;
    roomName?: string;
    roomType?: string;
    sharingType: number;
    monthlyRent: number;
    status: string;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    reservedBeds: number;
    maintenanceBeds: number;
    inactiveBeds: number;
    occupancyPercentage: number;
  }>;
  bedLists: {
    available: Array<{
      _id: string;
      bedCode: string;
      bedType?: string;
      roomNumber: string;
      building: string;
      floor: number;
      monthlyRent: number;
    }>;
    occupied: Array<{
      _id: string;
      bedCode: string;
      roomNumber: string;
      building: string;
      residentName: string;
      residentCode: string;
      residentMobile: string;
    }>;
    maintenance: Array<{
      _id: string;
      bedCode: string;
      roomNumber: string;
      building: string;
      notes: string;
    }>;
  };
}

export interface ResidentChoice {
  _id: string;
  residentCode: string;
  fullName: string;
  mobile: string;
  status: 'ACTIVE' | 'NOTICE_PERIOD' | 'VACATED';
  monthlyRent: number;
  securityDeposit: number;
  roomId?: { _id?: string; roomNumber: string; building?: string } | null;
  bedId?: { _id?: string; bedCode: string } | null;
}

export function normalizeBedStatusLabel(status: string): string {
  const upper = String(status || '').toUpperCase();
  if (upper === 'VACANT' || upper === 'AVAILABLE') return 'Available';
  if (upper === 'OCCUPIED') return 'Occupied';
  if (upper === 'RESERVED') return 'Reserved';
  if (upper === 'MAINTENANCE') return 'Maintenance';
  if (upper === 'INACTIVE') return 'Inactive';
  return status;
}

export function isAvailableBedStatus(status: string): boolean {
  const upper = String(status || '').toUpperCase();
  return upper === 'AVAILABLE' || upper === 'VACANT';
}
