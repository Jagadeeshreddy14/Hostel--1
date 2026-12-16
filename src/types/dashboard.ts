export interface DashboardResidentProfile {
  _id: string;
  residentCode: string;
  fullName: string;
  mobile: string;
  email?: string;
  status: string;
  kycStatus: string;
  joiningDate: string;
  monthlyRent: number;
  securityDeposit: number;
  roomId?: {
    roomNumber: string;
    roomName?: string;
    building?: string;
    floor?: number;
    sharingType?: number;
    attachedBathroom?: boolean;
    ac?: boolean;
    balcony?: boolean;
  } | null;
  bedId?: {
    bedCode: string;
    bedType?: string;
    status?: string;
  } | null;
}

export interface DashboardSummaryResponse {
  residentSelfService?: boolean;
  residentProfile?: DashboardResidentProfile | null;
  stats: {
    totalResidents: number;
    activeResidents: number;
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    newAdmissionsThisMonth: number;
    vacatedResidentsThisMonth: number;
    monthlyRentCollection: number;
    pendingRent: number;
    pendingApprovalCount?: number;
    monthlyExpenses: number;
    totalIncome: number;
  };
  recentAdmissions: Array<{
    _id: string;
    admissionDate: string;
    monthlyRent: number;
    residentId?: { fullName: string; residentCode: string; mobile: string };
    roomId?: { roomNumber: string; building: string };
    bedId?: { bedCode: string };
  }>;
  recentPayments: Array<{
    _id: string;
    amount: number;
    mode: string;
    paymentType?: string;
    paymentDate: string;
    verificationStatus: string;
    residentId?: { fullName: string; residentCode: string };
  }>;
  upcomingRentReminders: Array<{
    _id: string;
    billingMonth: string;
    balanceDue: number;
    dueDate: string;
    status: string;
    residentId?: { fullName: string; residentCode: string; mobile: string };
  }>;
  recentActivities?: Array<{
    _id: string;
    action: string;
    resource: string;
    resourceId: string;
    actorRole: string;
    timestamp: string;
    userId?: { name?: string; roleName?: string } | null;
  }>;
  vacatingResidents?: Array<{
    _id: string;
    fullName: string;
    residentCode?: string;
    mobile?: string;
    roomNumber: string;
    bedCode: string;
    date: string | null;
    stage: 'NOTICE_PERIOD' | 'VACATED';
  }>;
}

export interface FoodMenuResponse {
  items: Array<{
    _id: string;
    dayOfWeek: string;
    breakfast: string;
    lunch: string;
    snacks: string;
    dinner: string;
  }>;
}

export interface OccupancyResponse {
  statusBreakdown: Array<{ status: string; count: number }>;
  floorOccupancy: Array<{
    floor: string;
    rooms: number;
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
  }>;
}

export interface IncomeResponse {
  monthlySeries: Array<{
    key: string;
    label: string;
    income: number;
    expenses: number;
    pendingApproval: number;
    collectionsCount: number;
  }>;
}
