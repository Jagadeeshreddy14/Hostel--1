import { Router } from 'express';
import mongoose from 'mongoose';
import {
  Admission,
  Bed,
  Expense,
  Payment,
  RentInvoice,
  Resident,
  Room,
  VacatingRecord,
} from '../models/index.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.ts';

const router = Router();

router.use(requireDatabase, requireAuth);

router.get('/summary', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);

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
    ] = await Promise.all([
      Resident.countDocuments({ hostelId: hostelObjectId }),
      Resident.countDocuments({ hostelId: hostelObjectId, status: 'ACTIVE' }),
      Room.countDocuments({ hostelId: hostelObjectId }),
      Bed.countDocuments({ hostelId: hostelObjectId }),
      Bed.countDocuments({ hostelId: hostelObjectId, status: 'OCCUPIED' }),
      Bed.countDocuments({ hostelId: hostelObjectId, status: 'VACANT' }),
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
        .limit(5)
        .populate('residentId', 'fullName residentCode mobile')
        .populate('roomId', 'roomNumber building')
        .populate('bedId', 'bedCode')
        .lean(),
      Payment.find({ hostelId: hostelObjectId })
        .sort({ paymentDate: -1 })
        .limit(5)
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
        monthlyExpenses: monthlyExpensesAgg[0]?.total ?? 0,
        totalIncome: totalIncomeAgg[0]?.total ?? 0,
      },
      recentAdmissions,
      recentPayments,
      upcomingRentReminders,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load dashboard summary.',
    });
  }
});

router.get('/occupancy', async (req: AuthenticatedRequest, res) => {
  try {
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

export default router;
