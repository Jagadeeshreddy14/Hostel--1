import { Router } from 'express';
import mongoose from 'mongoose';
import {
  Admission,
  AuditLog,
  Bed,
  Building,
  Expense,
  Floor,
  Payment,
  RentInvoice,
  RentPlan,
  Resident,
  Room,
  VacatingRecord,
} from '../models/index.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import {
  AVAILABLE_BED_STATUSES,
  isBedAvailableStatus,
  resolveResidentSelfId,
} from '../services/roomOccupancy.ts';

const router = Router();

router.use(requireDatabase, requireAuth);

router.get('/summary', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const hostelObjectId = new mongoose.Types.ObjectId(hostelId);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      const [residentProfile, ownPayments, ownInvoices] = selfId
        ? await Promise.all([
            Resident.findOne({ _id: selfId, hostelId: hostelObjectId })
              .select('-idNumberEncrypted -idNumberIv -idNumberAuthTag')
              .populate(
                'roomId',
                'roomNumber roomName building floor sharingType monthlyRent securityDeposit attachedBathroom ac balcony'
              )
              .populate('bedId', 'bedCode bedNumber bedType status')
              .lean(),
            Payment.find({ hostelId: hostelObjectId, residentId: selfId })
              .sort({ paymentDate: -1 })
              .limit(8)
              .populate('residentId', 'fullName residentCode mobile')
              .lean(),
            RentInvoice.find({
              hostelId: hostelObjectId,
              residentId: selfId,
              status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
            })
              .sort({ dueDate: 1 })
              .limit(6)
              .populate('residentId', 'fullName residentCode mobile')
              .lean(),
          ])
        : [null, [], []];

      const pendingRent = ownInvoices.reduce((sum, inv) => sum + Number(inv.balanceDue || 0), 0);
      const totalVerifiedPaid = ownPayments
        .filter((p) => p.verificationStatus === 'VERIFIED_APPROVED')
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);

      res.json({
        residentSelfService: true,
        residentProfile,
        stats: {
          totalResidents: residentProfile ? 1 : 0,
          activeResidents: residentProfile && residentProfile.status !== 'VACATED' ? 1 : 0,
          totalRooms: residentProfile?.roomId ? 1 : 0,
          totalBeds: residentProfile?.bedId ? 1 : 0,
          occupiedBeds: residentProfile?.bedId ? 1 : 0,
          vacantBeds: 0,
          newAdmissionsThisMonth: 0,
          vacatedResidentsThisMonth: 0,
          monthlyRentCollection: Number(residentProfile?.monthlyRent ?? 0),
          pendingRent,
          monthlyExpenses: 0,
          totalIncome: totalVerifiedPaid,
        },
        recentAdmissions: [],
        recentPayments: ownPayments,
        upcomingRentReminders: ownInvoices,
      });
      return;
    }

    const [
      totalResidents,
      activeResidents,
      totalRooms,
      totalBeds,
      occupiedBeds,
      vacantBeds,
      newAdmissionsThisMonth,
      vacatedResidentsThisMonth,
      monthlyCollectionAgg,
      totalIncomeAgg,
      pendingRentAgg,
      monthlyExpensesAgg,
      recentAdmissions,
      recentPayments,
      upcomingRentReminders,
      pendingApprovalCount,
      recentActivities,
      noticeResidents,
      recentVacatedRecords,
    ] = await Promise.all([
      Resident.countDocuments({ hostelId: hostelObjectId }),
      Resident.countDocuments({
        hostelId: hostelObjectId,
        status: { $in: ['ACTIVE', 'NOTICE_PERIOD'] },
      }),
      Room.countDocuments({ hostelId: hostelObjectId }),
      Bed.countDocuments({ hostelId: hostelObjectId }),
      Bed.countDocuments({ hostelId: hostelObjectId, status: 'OCCUPIED' }),
      Bed.countDocuments({ hostelId: hostelObjectId, status: { $in: [...AVAILABLE_BED_STATUSES] } }),
      Admission.countDocuments({
        hostelId: hostelObjectId,
        admissionDate: { $gte: monthStart, $lt: nextMonthStart },
      }),
      VacatingRecord.countDocuments({
        hostelId: hostelObjectId,
        vacatedAt: { $gte: monthStart, $lt: nextMonthStart },
      }),
      Payment.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            verificationStatus: 'VERIFIED_APPROVED',
            paymentDate: { $gte: monthStart, $lt: nextMonthStart },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Payment.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            verificationStatus: 'VERIFIED_APPROVED',
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      RentInvoice.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
          },
        },
        { $group: { _id: null, total: { $sum: '$balanceDue' } } },
      ]),
      Expense.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            expenseDate: { $gte: monthStart, $lt: nextMonthStart },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Admission.find({ hostelId: hostelObjectId })
        .sort({ admissionDate: -1 })
        .limit(6)
        .populate('residentId', 'fullName residentCode mobile')
        .populate('roomId', 'roomNumber building')
        .populate('bedId', 'bedCode')
        .lean(),
      Payment.find({ hostelId: hostelObjectId })
        .sort({ paymentDate: -1 })
        .limit(6)
        .populate('residentId', 'fullName residentCode mobile')
        .lean(),
      RentInvoice.find({
        hostelId: hostelObjectId,
        status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
      })
        .sort({ dueDate: 1 })
        .limit(6)
        .populate('residentId', 'fullName residentCode mobile')
        .lean(),
      Payment.countDocuments({
        hostelId: hostelObjectId,
        verificationStatus: 'PENDING_APPROVAL',
      }),
      AuditLog.find({ hostelId: hostelObjectId })
        .sort({ timestamp: -1 })
        .limit(8)
        .populate('userId', 'name roleName')
        .lean(),
      Resident.find({
        hostelId: hostelObjectId,
        status: 'NOTICE_PERIOD',
      })
        .sort({ expectedVacateDate: 1, updatedAt: -1 })
        .limit(5)
        .populate('roomId', 'roomNumber')
        .populate('bedId', 'bedCode')
        .select('fullName residentCode mobile expectedVacateDate status roomId bedId')
        .lean(),
      VacatingRecord.find({ hostelId: hostelObjectId })
        .sort({ vacatedAt: -1 })
        .limit(5)
        .populate('residentId', 'fullName residentCode mobile')
        .lean(),
    ]);

    res.json({
      stats: {
        totalResidents,
        activeResidents,
        totalRooms,
        totalBeds,
        occupiedBeds,
        vacantBeds,
        newAdmissionsThisMonth,
        vacatedResidentsThisMonth,
        monthlyRentCollection: monthlyCollectionAgg[0]?.total ?? 0,
        pendingRent: pendingRentAgg[0]?.total ?? 0,
        pendingApprovalCount,
        monthlyExpenses: monthlyExpensesAgg[0]?.total ?? 0,
        totalIncome: totalIncomeAgg[0]?.total ?? 0,
      },
      recentAdmissions,
      recentPayments,
      upcomingRentReminders,
      recentActivities,
      vacatingResidents: [
        ...noticeResidents.map((r) => ({
          _id: String(r._id),
          fullName: r.fullName,
          residentCode: r.residentCode,
          mobile: r.mobile,
          roomNumber: (r.roomId as { roomNumber?: string } | null)?.roomNumber || '—',
          bedCode: (r.bedId as { bedCode?: string } | null)?.bedCode || '—',
          date: r.expectedVacateDate || null,
          stage: 'NOTICE_PERIOD' as const,
        })),
        ...recentVacatedRecords.map((v) => ({
          _id: String(v._id),
          fullName: (v.residentId as { fullName?: string } | null)?.fullName || 'Resident',
          residentCode: (v.residentId as { residentCode?: string } | null)?.residentCode || '',
          mobile: (v.residentId as { mobile?: string } | null)?.mobile || '',
          roomNumber: '—',
          bedCode: '—',
          date: v.vacatedAt,
          stage: 'VACATED' as const,
        })),
      ].slice(0, 6),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load dashboard summary.',
    });
  }
});

router.get('/occupancy', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot access hostel-wide occupancy metrics.' });
      return;
    }
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);

    const [byStatus, byFloor] = await Promise.all([
      Bed.aggregate([
        { $match: { hostelId: hostelObjectId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Room.aggregate([
        { $match: { hostelId: hostelObjectId } },
        {
          $lookup: {
            from: 'beds',
            localField: '_id',
            foreignField: 'roomId',
            as: 'beds',
          },
        },
        {
          $group: {
            _id: '$floor',
            rooms: { $sum: 1 },
            totalBeds: { $sum: { $size: '$beds' } },
            occupiedBeds: {
              $sum: {
                $size: {
                  $filter: {
                    input: '$beds',
                    as: 'b',
                    cond: { $eq: ['$$b.status', 'OCCUPIED'] },
                  },
                },
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    res.json({
      statusBreakdown: byStatus.map((s) => ({ status: s._id, count: s.count })),
      floorOccupancy: byFloor.map((f) => ({
        floor: `Floor ${f._id}`,
        rooms: f.rooms,
        totalBeds: f.totalBeds,
        occupiedBeds: f.occupiedBeds,
        vacantBeds: Math.max(0, f.totalBeds - f.occupiedBeds),
      })),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load occupancy metrics.',
    });
  }
});

router.get('/income', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot access hostel-wide financial analytics.' });
      return;
    }
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [paymentsSeries, expensesSeries, pendingSeries] = await Promise.all([
      Payment.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            verificationStatus: 'VERIFIED_APPROVED',
            paymentDate: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            income: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Expense.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            expenseDate: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$expenseDate' },
              month: { $month: '$expenseDate' },
            },
            expenses: { $sum: '$amount' },
          },
        },
      ]),
      Payment.aggregate([
        {
          $match: {
            hostelId: hostelObjectId,
            verificationStatus: 'PENDING_APPROVAL',
            paymentDate: { $gte: sixMonthsAgo },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$paymentDate' },
              month: { $month: '$paymentDate' },
            },
            pendingAmount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const months: Array<{
      key: string;
      label: string;
      income: number;
      expenses: number;
      pendingApproval: number;
      collectionsCount: number;
    }> = [];

    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const label = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });

      const pMatch = paymentsSeries.find((p) => p._id.year === year && p._id.month === month);
      const eMatch = expensesSeries.find((e) => e._id.year === year && e._id.month === month);
      const pendMatch = pendingSeries.find((p) => p._id.year === year && p._id.month === month);

      months.push({
        key,
        label,
        income: pMatch?.income ?? 0,
        expenses: eMatch?.expenses ?? 0,
        pendingApproval: pendMatch?.pendingAmount ?? 0,
        collectionsCount: pMatch?.count ?? 0,
      });
    }

    res.json({ monthlySeries: months });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load income analytics.',
    });
  }
});

router.get('/room-occupancy', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const hostelObjectId = new mongoose.Types.ObjectId(hostelId);
    const isResident = req.auth!.roleName === 'RESIDENT';
    const selfResidentId = isResident ? await resolveResidentSelfId(req.auth!, hostelId) : null;

    const [buildings, floors, rooms, beds] = await Promise.all([
      Building.find({ hostelId: hostelObjectId, status: { $ne: 'ARCHIVED' } }).sort({ name: 1 }).lean(),
      Floor.find({ hostelId: hostelObjectId, status: { $ne: 'ARCHIVED' } })
        .populate('buildingId', 'name code')
        .sort({ floorNumber: 1 })
        .lean(),
      Room.find({ hostelId: hostelObjectId })
        .populate('buildingId', 'name code')
        .populate('floorId', 'floorNumber floorName')
        .sort({ building: 1, floor: 1, roomNumber: 1 })
        .lean(),
      Bed.find({ hostelId: hostelObjectId })
        .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent')
        .populate('currentResidentId', 'fullName residentCode mobile status')
        .sort({ bedCode: 1 })
        .lean(),
    ]);

    if (isResident) {
      const ownBed = selfResidentId
        ? beds.find(
            (b) =>
              String((b.currentResidentId as { _id?: unknown } | null)?._id || b.currentResidentId || '') ===
              selfResidentId
          )
        : null;
      const ownRoom = ownBed
        ? rooms.find((r) => String(r._id) === String((ownBed.roomId as { _id?: unknown })?._id || ownBed.roomId))
        : null;
      res.json({
        residentSelfService: true,
        summary: {
          totalBuildings: buildings.length,
          totalFloors: floors.length,
          totalRooms: ownRoom ? 1 : 0,
          totalBeds: ownBed ? 1 : 0,
          occupiedBeds: ownBed ? 1 : 0,
          availableBeds: 0,
          reservedBeds: 0,
          maintenanceBeds: 0,
          inactiveBeds: 0,
          activeBeds: ownBed ? 1 : 0,
          occupancyPercentage: ownBed ? 100 : 0,
          totalOccupiedRooms: ownRoom ? 1 : 0,
          partiallyOccupiedRooms: 0,
          fullyOccupiedRooms: 0,
        },
        roomWiseOccupancy: ownRoom
          ? [
              {
                roomId: String(ownRoom._id),
                roomNumber: ownRoom.roomNumber,
                building: ownRoom.building,
                floor: ownRoom.floor,
                sharingType: ownRoom.sharingType,
                monthlyRent: ownRoom.monthlyRent,
                status: ownRoom.status,
                totalBeds: 1,
                activeBeds: 1,
                occupiedBeds: 1,
                availableBeds: 0,
                maintenanceBeds: 0,
                occupancyPercentage: 100,
              },
            ]
          : [],
        buildingWiseOccupancy: [],
        floorWiseOccupancy: [],
        availableBedsList: [],
        occupiedBedsList: ownBed ? [ownBed] : [],
        maintenanceBedsList: [],
      });
      return;
    }

    const totalBeds = beds.length;
    const occupiedBeds = beds.filter((b) => b.status === 'OCCUPIED').length;
    const availableBeds = beds.filter((b) => isBedAvailableStatus(b.status)).length;
    const reservedBeds = beds.filter((b) => b.status === 'RESERVED').length;
    const maintenanceBeds = beds.filter((b) => b.status === 'MAINTENANCE').length;
    const inactiveBeds = beds.filter((b) => b.status === 'INACTIVE').length;
    const activeBeds = Math.max(0, totalBeds - inactiveBeds);
    const occupancyPercentage =
      activeBeds > 0 ? Math.round((occupiedBeds / activeBeds) * 1000) / 10 : 0;

    let totalOccupiedRooms = 0;
    let partiallyOccupiedRooms = 0;
    let fullyOccupiedRooms = 0;

    const roomWiseOccupancy = rooms.map((room) => {
      const rBeds = beds.filter(
        (b) => String((b.roomId as { _id?: unknown })?._id || b.roomId) === String(room._id)
      );
      const rInactive = rBeds.filter((b) => b.status === 'INACTIVE').length;
      const rActive = Math.max(0, rBeds.length - rInactive);
      const rOccupied = rBeds.filter((b) => b.status === 'OCCUPIED').length;
      const rAvailable = rBeds.filter((b) => isBedAvailableStatus(b.status)).length;
      const rMaint = rBeds.filter((b) => b.status === 'MAINTENANCE').length;

      if (rOccupied > 0) {
        totalOccupiedRooms += 1;
        if (rActive > 0 && rOccupied >= rActive) {
          fullyOccupiedRooms += 1;
        } else {
          partiallyOccupiedRooms += 1;
        }
      }

      return {
        roomId: String(room._id),
        roomNumber: room.roomNumber,
        roomName: room.roomName || '',
        building: room.building,
        floor: room.floor,
        sharingType: room.sharingType,
        monthlyRent: room.monthlyRent,
        status: room.status,
        totalBeds: rBeds.length,
        activeBeds: rActive,
        occupiedBeds: rOccupied,
        availableBeds: rAvailable,
        maintenanceBeds: rMaint,
        occupancyPercentage: rActive > 0 ? Math.round((rOccupied / rActive) * 1000) / 10 : 0,
      };
    });

    const buildingKeys = Array.from(
      new Set([
        ...buildings.map((b) => b.name),
        ...rooms.map((r) => r.building).filter(Boolean),
      ])
    );

    const buildingWiseOccupancy = buildingKeys.map((bName) => {
      const bRooms = roomWiseOccupancy.filter((r) => r.building === bName);
      const bActiveBeds = bRooms.reduce((sum, r) => sum + r.activeBeds, 0);
      const bOccupied = bRooms.reduce((sum, r) => sum + r.occupiedBeds, 0);
      const bAvailable = bRooms.reduce((sum, r) => sum + r.availableBeds, 0);
      const bMaint = bRooms.reduce((sum, r) => sum + r.maintenanceBeds, 0);
      return {
        building: bName,
        roomsCount: bRooms.length,
        activeBeds: bActiveBeds,
        occupiedBeds: bOccupied,
        availableBeds: bAvailable,
        maintenanceBeds: bMaint,
        occupancyPercentage:
          bActiveBeds > 0 ? Math.round((bOccupied / bActiveBeds) * 1000) / 10 : 0,
      };
    });

    const floorGroupsMap = new Map<
      string,
      {
        building: string;
        floor: number;
        floorName: string;
        roomsCount: number;
        activeBeds: number;
        occupiedBeds: number;
        availableBeds: number;
      }
    >();

    for (const r of roomWiseOccupancy) {
      const key = `${r.building}::${r.floor}`;
      const matchedFloor = floors.find((f) => {
        const bObj = f.buildingId as { name?: string } | null;
        return f.floorNumber === r.floor && (!bObj?.name || bObj.name === r.building);
      });
      const existing = floorGroupsMap.get(key) || {
        building: r.building,
        floor: r.floor,
        floorName:
          matchedFloor?.floorName ||
          (r.floor === 0 ? 'Ground Floor' : r.floor < 0 ? `Basement ${Math.abs(r.floor)}` : `Floor ${r.floor}`),
        roomsCount: 0,
        activeBeds: 0,
        occupiedBeds: 0,
        availableBeds: 0,
      };
      existing.roomsCount += 1;
      existing.activeBeds += r.activeBeds;
      existing.occupiedBeds += r.occupiedBeds;
      existing.availableBeds += r.availableBeds;
      floorGroupsMap.set(key, existing);
    }

    const floorWiseOccupancy = Array.from(floorGroupsMap.values())
      .sort((a, b) => a.building.localeCompare(b.building) || a.floor - b.floor)
      .map((f) => ({
        ...f,
        occupancyPercentage:
          f.activeBeds > 0 ? Math.round((f.occupiedBeds / f.activeBeds) * 1000) / 10 : 0,
      }));

    const availableBedsList = beds.filter((b) => isBedAvailableStatus(b.status));
    const occupiedBedsList = beds.filter((b) => b.status === 'OCCUPIED');
    const maintenanceBedsList = beds.filter((b) => b.status === 'MAINTENANCE');

    res.json({
      residentSelfService: false,
      summary: {
        totalBuildings: Math.max(buildings.length, buildingKeys.length),
        totalFloors: Math.max(floors.length, floorWiseOccupancy.length),
        totalRooms: rooms.length,
        totalBeds,
        occupiedBeds,
        availableBeds,
        reservedBeds,
        maintenanceBeds,
        inactiveBeds,
        activeBeds,
        occupancyPercentage,
        totalOccupiedRooms,
        partiallyOccupiedRooms,
        fullyOccupiedRooms,
      },
      roomWiseOccupancy,
      buildingWiseOccupancy,
      floorWiseOccupancy,
      availableBedsList,
      occupiedBedsList,
      maintenanceBedsList,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load room occupancy dashboard.',
    });
  }
});

router.get('/available-beds', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    if (req.auth!.roleName === 'RESIDENT') {
      res.status(403).json({ error: 'Forbidden: Residents cannot browse hostel-wide available beds.' });
      return;
    }

    const includeReserved = req.query.includeReserved === 'true';
    const statuses = includeReserved
      ? [...AVAILABLE_BED_STATUSES, 'RESERVED']
      : [...AVAILABLE_BED_STATUSES];

    const [beds, rentPlans] = await Promise.all([
      Bed.find({ hostelId, status: { $in: statuses } })
        .populate('roomId', 'roomNumber roomName building floor sharingType monthlyRent securityDeposit rentPlanId attachedBathroom ac balcony status')
        .sort({ bedCode: 1 })
        .lean(),
      RentPlan.find({ hostelId, status: 'ACTIVE' }).lean(),
    ]);

    const items = beds
      .filter((b) => {
        const r = b.roomId as { status?: string } | null;
        return !r || (r.status !== 'MAINTENANCE' && r.status !== 'INACTIVE');
      })
      .map((b) => {
        const r = b.roomId as { sharingType?: number; rentPlanId?: unknown } | null;
        const matchedPlan =
          rentPlans.find((p) => r?.rentPlanId && String(p._id) === String(r.rentPlanId)) ||
          rentPlans.find((p) => p.sharingType === r?.sharingType) ||
          null;
        return {
          ...b,
          applicableRentPlan: matchedPlan,
        };
      });

    res.json({ items, total: items.length });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load available beds.',
    });
  }
});

export default router;
