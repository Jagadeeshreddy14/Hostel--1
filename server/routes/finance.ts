import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Expense,
  Notification,
  Payment,
  RentInvoice,
  Resident,
  Room,
  Bed,
} from '../models/index.ts';
import { runInTransaction } from '../db/connection.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requirePermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { parsePagination, validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import { resolveResidentSelfId } from '../services/roomOccupancy.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const CreatePaymentSchema = z.object({
  residentId: z.string().min(1),
  invoiceId: z.string().optional(),
  amount: z.number().min(1),
  paymentType: z.enum(['MONTHLY_RENT', 'SECURITY_DEPOSIT', 'ADVANCE', 'PARTIAL']).default('MONTHLY_RENT'),
  mode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CARD']),
  utrRef: z.string().max(120).optional(),
  paymentDate: z.string().optional(),
  notes: z.string().max(300).optional(),
  idempotencyKey: z.string().optional(),
  hasScreenshot: z.boolean().optional(),
});

const CreateExpenseSchema = z.object({
  category: z.enum(['GROCERIES', 'ELECTRICITY', 'WATER', 'MAINTENANCE', 'SALARY', 'INTERNET', 'RENT', 'OTHER']),
  description: z.string().trim().min(2).max(300),
  amount: z.number().min(1),
  expenseDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('UPI'),
  vendorName: z.string().max(120).optional(),
});

router.get('/payments', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelId = req.scopedHostelId!;
    const filter: Record<string, unknown> = { hostelId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({ items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } });
        return;
      }
      filter.residentId = selfId;
    }

    if (typeof req.query.status === 'string' && req.query.status) {
      filter.verificationStatus = req.query.status;
    }
    if (req.query.from || req.query.to) {
      const range: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) range.$gte = new Date(req.query.from);
      if (typeof req.query.to === 'string' && req.query.to) range.$lte = new Date(req.query.to);
      filter.paymentDate = range;
    }

    const [itemsRaw, total] = await Promise.all([
      Payment.find(filter)
        .sort({ paymentDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode mobile')
        .lean(),
      Payment.countDocuments(filter),
    ]);

    const items = search
      ? itemsRaw.filter((p) => {
          const r = p.residentId as { fullName?: string; residentCode?: string } | null;
          const q = search.toLowerCase();
          return (
            (r?.fullName ?? '').toLowerCase().includes(q) ||
            (r?.residentCode ?? '').toLowerCase().includes(q) ||
            (p.utrRef ?? '').toLowerCase().includes(q)
          );
        })
      : itemsRaw;

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load payments.' });
  }
});

router.post(
  '/payments',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'RESIDENT'),
  requirePermissions('payments:submit'),
  validateBody(CreatePaymentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreatePaymentSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(payload.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only submit rent payments for their own resident profile.',
          });
          return;
        }
      }

      if (payload.idempotencyKey) {
        const duplicate = await Payment.findOne({
          hostelId,
          idempotencyKey: payload.idempotencyKey,
        }).lean();
        if (duplicate) {
          res.status(200).json({ payment: duplicate, deduplicated: true });
          return;
        }
      }

      const resident = await Resident.findOne({ _id: payload.residentId, hostelId });
      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }

      // Screenshots or resident submissions remain PENDING_APPROVAL until Admin/Accountant verifies
      const payment = await Payment.create({
        organizationId,
        hostelId,
        residentId: resident._id,
        invoiceId: payload.invoiceId || null,
        amount: payload.amount,
        paymentType: payload.paymentType,
        mode: payload.mode,
        utrRef: payload.utrRef ?? '',
        paymentDate: payload.paymentDate ? new Date(payload.paymentDate) : new Date(),
        verificationStatus: 'PENDING_APPROVAL',
        notes: payload.notes ?? '',
        idempotencyKey: payload.idempotencyKey ?? null,
        recordedBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'PAYMENT_SUBMITTED_PENDING',
        entityType: 'Payment',
        entityId: String(payment._id),
        details: { amount: payload.amount, mode: payload.mode, residentId: String(resident._id) },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ payment });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Payment submission failed.' });
    }
  }
);

router.post(
  '/payments/:id/approve',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const updated = await runInTransaction(async (session) => {
        const payment = await Payment.findOne({ _id: req.params.id, hostelId }).session(session);
        if (!payment) throw new Error('Payment record not found.');
        if (payment.verificationStatus === 'VERIFIED_APPROVED') {
          return payment;
        }

        payment.verificationStatus = 'VERIFIED_APPROVED';
        payment.verifiedBy = new mongoose.Types.ObjectId(req.auth!.userId);
        payment.verifiedAt = new Date();
        await payment.save({ session: session ?? undefined });

        if (payment.invoiceId) {
          const invoice = await RentInvoice.findOne({ _id: payment.invoiceId, hostelId }).session(session);
          if (invoice) {
            invoice.paidAmount += payment.amount;
            invoice.balanceDue = Math.max(0, invoice.rentAmount - invoice.paidAmount);
            invoice.status = invoice.balanceDue === 0 ? 'PAID' : 'PARTIAL';
            await invoice.save({ session: session ?? undefined });
          }
        }

        await Notification.create(
          [
            {
              organizationId,
              hostelId,
              title: 'Payment Verified',
              message: `Payment of INR ${payment.amount.toLocaleString('en-IN')} verified and credited.`,
              category: 'PAYMENT',
            },
          ],
          { session: session ?? undefined }
        );

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'PAYMENT_VERIFIED_APPROVED',
          entityType: 'Payment',
          entityId: String(payment._id),
          details: { amount: payment.amount, residentId: String(payment.residentId) },
          ipAddress: req.ip || '',
          session,
        });

        return payment;
      });

      res.json({ payment: updated });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Approval failed.' });
    }
  }
);

router.post(
  '/payments/:id/reject',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payment = await Payment.findOneAndUpdate(
        { _id: req.params.id, hostelId: req.scopedHostelId },
        {
          $set: {
            verificationStatus: 'REJECTED',
            verifiedBy: req.auth!.userId,
            verifiedAt: new Date(),
          },
        },
        { new: true }
      );
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'PAYMENT_REJECTED',
        entityType: 'Payment',
        entityId: String(payment._id),
        details: { amount: payment.amount },
        ipAddress: req.ip || '',
      });
      res.json({ payment });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Rejection failed.' });
    }
  }
);

router.get('/expenses', requirePermissions('expenses:read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const filter: Record<string, unknown> = { hostelId: req.scopedHostelId };
    if (typeof req.query.category === 'string' && req.query.category) {
      filter.category = req.query.category;
    }
    if (search) {
      filter.$or = [
        { description: { $regex: search, $options: 'i' } },
        { vendorName: { $regex: search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      Expense.find(filter).sort({ expenseDate: -1 }).skip(skip).limit(limit).lean(),
      Expense.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load expenses.' });
  }
});

router.post(
  '/expenses',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'HOSTEL_MANAGER'),
  requirePermissions('expenses:write'),
  validateBody(CreateExpenseSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateExpenseSchema>;
      const expense = await Expense.create({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        category: payload.category,
        description: payload.description,
        amount: payload.amount,
        expenseDate: payload.expenseDate ? new Date(payload.expenseDate) : new Date(),
        paymentMode: payload.paymentMode,
        vendorName: payload.vendorName ?? '',
        recordedBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId: req.scopedHostelId!,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_EXPENSE',
        entityType: 'Expense',
        entityId: String(expense._id),
        details: { category: payload.category, amount: payload.amount },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ expense });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Expense entry failed.' });
    }
  }
);

router.get('/reports', requirePermissions('reports:view'), async (req: AuthenticatedRequest, res) => {
  try {
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);

    const [incomeTotal, pendingTotal, expenseTotal, roomsCount, bedsStats, activeResidents] =
      await Promise.all([
        Payment.aggregate([
          { $match: { hostelId: hostelObjectId, verificationStatus: 'VERIFIED_APPROVED' } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Payment.aggregate([
          { $match: { hostelId: hostelObjectId, verificationStatus: 'PENDING_APPROVAL' } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Expense.aggregate([
          { $match: { hostelId: hostelObjectId } },
          { $group: { _id: '$category', total: { $sum: '$amount' } } },
          { $sort: { total: -1 } },
        ]),
        Room.countDocuments({ hostelId: hostelObjectId }),
        Bed.aggregate([
          { $match: { hostelId: hostelObjectId } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        Resident.countDocuments({ hostelId: hostelObjectId, status: 'ACTIVE' }),
      ]);

    const totalVerifiedIncome = incomeTotal[0]?.total ?? 0;
    const totalExpenses = expenseTotal.reduce((sum, item) => sum + item.total, 0);

    res.json({
      financialSummary: {
        totalVerifiedIncome,
        pendingApprovalAmount: pendingTotal[0]?.total ?? 0,
        totalExpenses,
        netSurplus: totalVerifiedIncome - totalExpenses,
      },
      expenseByCategory: expenseTotal.map((e) => ({ category: e._id, total: e.total })),
      occupancySummary: {
        roomsCount,
        activeResidents,
        bedsByStatus: bedsStats.map((b) => ({ status: b._id, count: b.count })),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to generate report.' });
  }
});

export default router;
