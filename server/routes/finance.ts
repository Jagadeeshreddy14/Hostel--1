import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Bed,
  Expense,
  Notification,
  Payment,
  ProtectedDocument,
  RentInvoice,
  RentPlan,
  Resident,
  Room,
  User,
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
import { decryptDocumentContent, encryptDocumentContent } from '../services/documentCrypto.ts';
import { resolveResidentSelfId } from '../services/roomOccupancy.ts';

const router = Router();
router.use(requireDatabase, requireAuth);

const ALLOWED_SCREENSHOT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function validateAndEncryptScreenshot(input: { mimeType: string; content: string }) {
  const mime = input.mimeType.trim().toLowerCase();
  if (!ALLOWED_SCREENSHOT_MIMES.has(mime)) {
    throw new Error('Unsupported screenshot format. Allowed: JPEG, PNG, WebP, or PDF.');
  }
  if (!input.content || input.content.length < 10) {
    throw new Error('Screenshot content is empty.');
  }
  if (!/^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(input.content)) {
    throw new Error('Screenshot payload must be a valid base64 image or PDF data URI.');
  }
  if (Buffer.byteLength(input.content, 'utf8') > 3_800_000) {
    throw new Error('Screenshot exceeds maximum allowed size (2.5 MB).');
  }
  return encryptDocumentContent(input.content);
}

async function resolveResidentPortalUserId(
  organizationId: string,
  residentId: mongoose.Types.ObjectId | string
): Promise<mongoose.Types.ObjectId | null> {
  const resident = await Resident.findById(residentId).select('mobile email').lean();
  if (!resident) return null;
  const clauses: Array<Record<string, unknown>> = [];
  if (resident.mobile) clauses.push({ phone: resident.mobile });
  if (resident.email) clauses.push({ email: String(resident.email).toLowerCase() });
  if (clauses.length === 0) return null;
  const user = await User.findOne({
    organizationId,
    role: 'RESIDENT',
    isActive: true,
    $or: clauses,
  })
    .select('_id')
    .lean();
  return user?._id ? new mongoose.Types.ObjectId(String(user._id)) : null;
}

const ScreenshotPayloadSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(3).max(80),
  content: z.string().min(10).max(3_800_000),
});

const GenerateInvoicesSchema = z.object({
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Billing month must be YYYY-MM format'),
  dueDate: z.string().optional(),
  includeNoticePeriod: z.boolean().default(true),
  defaultLateFee: z.number().min(0).max(50000).default(0),
  notes: z.string().max(300).optional(),
});

const CreateSingleInvoiceSchema = z.object({
  residentId: z.string().min(1),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'Billing month must be YYYY-MM format'),
  rentAmount: z.number().min(1),
  lateFee: z.number().min(0).default(0),
  dueDate: z.string().optional(),
  notes: z.string().max(300).optional(),
});

const UpdateInvoiceStatusSchema = z.object({
  status: z.enum(['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE']).optional(),
  lateFee: z.number().min(0).max(50000).optional(),
  dueDate: z.string().optional(),
  notes: z.string().max(300).optional(),
});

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
  screenshot: ScreenshotPayloadSchema.optional(),
});

const RejectPaymentSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

const CreateExpenseSchema = z.object({
  category: z.enum(['GROCERIES', 'ELECTRICITY', 'WATER', 'MAINTENANCE', 'SALARY', 'INTERNET', 'RENT', 'OTHER']),
  description: z.string().trim().min(2).max(300),
  amount: z.number().min(1),
  expenseDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('UPI'),
  vendorName: z.string().max(120).optional(),
  receiptRef: z.string().max(120).optional(),
});

// ============================================================================
// RENT INVOICES & MONTHLY RENT GENERATION
// ============================================================================
router.get('/invoices', requirePermissions('invoices:read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelId = req.scopedHostelId!;
    const hostelObjectId = new mongoose.Types.ObjectId(hostelId);
    const filter: Record<string, unknown> = { hostelId: hostelObjectId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({
          items: [],
          summary: { totalBilled: 0, totalPaid: 0, totalOutstanding: 0, overdueCount: 0, unpaidCount: 0 },
          pagination: { page: 1, limit, total: 0, totalPages: 1 },
        });
        return;
      }
      filter.residentId = new mongoose.Types.ObjectId(selfId);
    } else if (typeof req.query.residentId === 'string' && mongoose.Types.ObjectId.isValid(req.query.residentId)) {
      filter.residentId = new mongoose.Types.ObjectId(req.query.residentId);
    }

    if (typeof req.query.billingMonth === 'string' && /^\d{4}-\d{2}$/.test(req.query.billingMonth)) {
      filter.billingMonth = req.query.billingMonth;
    }
    if (typeof req.query.status === 'string' && ['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [itemsRaw, total, summaryAgg] = await Promise.all([
      RentInvoice.find(filter)
        .sort({ billingMonth: -1, dueDate: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate({
          path: 'residentId',
          select: 'fullName residentCode mobile status roomId bedId',
          populate: [
            { path: 'roomId', select: 'roomNumber building' },
            { path: 'bedId', select: 'bedCode' },
          ],
        })
        .lean(),
      RentInvoice.countDocuments(filter),
      RentInvoice.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalBilled: { $sum: { $add: ['$rentAmount', { $ifNull: ['$lateFee', 0] }] } },
            totalPaid: { $sum: '$paidAmount' },
            totalOutstanding: { $sum: '$balanceDue' },
            overdueCount: {
              $sum: { $cond: [{ $eq: ['$status', 'OVERDUE'] }, 1, 0] },
            },
            unpaidCount: {
              $sum: { $cond: [{ $in: ['$status', ['UNPAID', 'PARTIAL', 'OVERDUE']] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const items = search
      ? itemsRaw.filter((inv) => {
          const r = inv.residentId as { fullName?: string; residentCode?: string; mobile?: string } | null;
          const q = search.toLowerCase();
          return (
            (r?.fullName ?? '').toLowerCase().includes(q) ||
            (r?.residentCode ?? '').toLowerCase().includes(q) ||
            (inv.invoiceNumber ?? '').toLowerCase().includes(q) ||
            inv.billingMonth.includes(q)
          );
        })
      : itemsRaw;

    const summary = summaryAgg[0] || {
      totalBilled: 0,
      totalPaid: 0,
      totalOutstanding: 0,
      overdueCount: 0,
      unpaidCount: 0,
    };

    res.json({
      items,
      summary: {
        totalBilled: summary.totalBilled ?? 0,
        totalPaid: summary.totalPaid ?? 0,
        totalOutstanding: summary.totalOutstanding ?? 0,
        overdueCount: summary.overdueCount ?? 0,
        unpaidCount: summary.unpaidCount ?? 0,
      },
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load rent invoices.' });
  }
});

router.post(
  '/invoices/generate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  validateBody(GenerateInvoicesSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof GenerateInvoicesSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const [yearStr, monthStr] = payload.billingMonth.split('-');
      const year = Number(yearStr);
      const monthIndex = Number(monthStr) - 1;

      const [activePlans, residents, existingInvoices] = await Promise.all([
        RentPlan.find({ hostelId, status: 'ACTIVE' }).lean(),
        Resident.find({
          hostelId,
          status: payload.includeNoticePeriod ? { $in: ['ACTIVE', 'NOTICE_PERIOD'] } : 'ACTIVE',
        })
          .populate('roomId', 'monthlyRent sharingType')
          .lean(),
        RentInvoice.find({ hostelId, billingMonth: payload.billingMonth })
          .select('residentId')
          .lean(),
      ]);

      const defaultDueDay = activePlans[0]?.rentDueDay ?? 5;
      const computedDueDate = payload.dueDate
        ? new Date(payload.dueDate)
        : new Date(year, monthIndex, Math.min(28, Math.max(1, defaultDueDay)));

      const alreadyBilledSet = new Set(existingInvoices.map((inv) => String(inv.residentId)));
      const docsToCreate: Array<Record<string, unknown>> = [];

      for (const resident of residents) {
        const residentIdStr = String(resident._id);
        if (alreadyBilledSet.has(residentIdStr)) continue;

        const roomInfo = resident.roomId as { monthlyRent?: number; sharingType?: number } | null;
        const planMatch = roomInfo?.sharingType
          ? activePlans.find((p) => p.sharingType === roomInfo.sharingType)
          : null;
        const rentAmount = Number(
          resident.monthlyRent || roomInfo?.monthlyRent || planMatch?.monthlyRent || 0
        );
        if (rentAmount <= 0) continue;

        const lateFee = Number(payload.defaultLateFee || 0);
        const totalAmount = rentAmount + lateFee;
        const suffixCode = (resident.residentCode || residentIdStr.slice(-6)).replace(/[^A-Za-z0-9-]/g, '');

        docsToCreate.push({
          organizationId,
          hostelId,
          residentId: resident._id,
          invoiceNumber: `INV-${payload.billingMonth.replace('-', '')}-${suffixCode}`,
          billingMonth: payload.billingMonth,
          rentAmount,
          lateFee,
          totalAmount,
          paidAmount: 0,
          balanceDue: totalAmount,
          dueDate: computedDueDate,
          status: 'UNPAID',
          notes: payload.notes ?? '',
          generatedBy: req.auth!.userId,
        });
      }

      const createdInvoices = docsToCreate.length > 0 ? await RentInvoice.insertMany(docsToCreate) : [];
      const skippedCount = residents.length - createdInvoices.length;

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'GENERATE_MONTHLY_INVOICES',
        entityType: 'RentInvoice',
        entityId: payload.billingMonth,
        details: {
          billingMonth: payload.billingMonth,
          createdCount: createdInvoices.length,
          skippedCount,
        },
        ipAddress: req.ip || '',
      });

      res.status(createdInvoices.length > 0 ? 201 : 200).json({
        billingMonth: payload.billingMonth,
        createdCount: createdInvoices.length,
        skippedCount,
        invoices: createdInvoices,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Monthly invoice generation failed.' });
    }
  }
);

router.post(
  '/invoices',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  validateBody(CreateSingleInvoiceSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof CreateSingleInvoiceSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      if (!mongoose.Types.ObjectId.isValid(payload.residentId)) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

      const resident = await Resident.findOne({ _id: payload.residentId, hostelId }).lean();
      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }

      const existing = await RentInvoice.findOne({
        hostelId,
        residentId: resident._id,
        billingMonth: payload.billingMonth,
      }).lean();
      if (existing) {
        res.status(409).json({
          error: `An invoice for ${payload.billingMonth} already exists for ${resident.fullName}.`,
        });
        return;
      }

      const [yearStr, monthStr] = payload.billingMonth.split('-');
      const totalAmount = payload.rentAmount + payload.lateFee;
      const invoice = await RentInvoice.create({
        organizationId,
        hostelId,
        residentId: resident._id,
        invoiceNumber: `INV-${payload.billingMonth.replace('-', '')}-${resident.residentCode}`,
        billingMonth: payload.billingMonth,
        rentAmount: payload.rentAmount,
        lateFee: payload.lateFee,
        totalAmount,
        paidAmount: 0,
        balanceDue: totalAmount,
        dueDate: payload.dueDate
          ? new Date(payload.dueDate)
          : new Date(Number(yearStr), Number(monthStr) - 1, 5),
        status: 'UNPAID',
        notes: payload.notes ?? '',
        generatedBy: req.auth!.userId,
      });

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'CREATE_RENT_INVOICE',
        entityType: 'RentInvoice',
        entityId: String(invoice._id),
        details: { billingMonth: payload.billingMonth, residentId: String(resident._id), totalAmount },
        ipAddress: req.ip || '',
      });

      res.status(201).json({ invoice });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invoice creation failed.' });
    }
  }
);

router.patch(
  '/invoices/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('payments:approve'),
  validateBody(UpdateInvoiceStatusSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof UpdateInvoiceStatusSchema>;
      const hostelId = req.scopedHostelId!;
      if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        res.status(400).json({ error: 'Invalid invoice ID.' });
        return;
      }

      const invoice = await RentInvoice.findOne({ _id: req.params.id, hostelId });
      if (!invoice) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      if (payload.lateFee !== undefined) {
        invoice.lateFee = payload.lateFee;
      }
      if (payload.dueDate) {
        invoice.dueDate = new Date(payload.dueDate);
      }
      if (payload.notes !== undefined) {
        invoice.notes = payload.notes;
      }

      invoice.totalAmount = invoice.rentAmount + (invoice.lateFee || 0);
      invoice.balanceDue = Math.max(0, invoice.totalAmount - invoice.paidAmount);

      if (payload.status) {
        invoice.status = payload.status;
      } else {
        invoice.status =
          invoice.balanceDue === 0 ? 'PAID' : invoice.paidAmount > 0 ? 'PARTIAL' : 'UNPAID';
      }

      await invoice.save();

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'UPDATE_RENT_INVOICE',
        entityType: 'RentInvoice',
        entityId: String(invoice._id),
        details: { status: invoice.status, lateFee: invoice.lateFee, balanceDue: invoice.balanceDue },
        ipAddress: req.ip || '',
      });

      res.json({ invoice });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invoice update failed.' });
    }
  }
);

// ============================================================================
// PAYMENTS, ENCRYPTED SCREENSHOT PROOF & APPROVAL WORKFLOW
// ============================================================================
router.get('/payments', async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelId = req.scopedHostelId!;
    const hostelObjectId = new mongoose.Types.ObjectId(hostelId);
    const filter: Record<string, unknown> = { hostelId: hostelObjectId };

    if (req.auth!.roleName === 'RESIDENT') {
      const selfId = await resolveResidentSelfId(req.auth!, hostelId);
      if (!selfId) {
        res.json({
          items: [],
          summary: { verifiedTotal: 0, pendingTotal: 0, pendingCount: 0, rejectedCount: 0 },
          pagination: { page: 1, limit, total: 0, totalPages: 1 },
        });
        return;
      }
      filter.residentId = new mongoose.Types.ObjectId(selfId);
    } else if (typeof req.query.residentId === 'string' && mongoose.Types.ObjectId.isValid(req.query.residentId)) {
      filter.residentId = new mongoose.Types.ObjectId(req.query.residentId);
    }

    if (
      typeof req.query.status === 'string' &&
      ['PENDING_APPROVAL', 'VERIFIED_APPROVED', 'REJECTED'].includes(req.query.status)
    ) {
      filter.verificationStatus = req.query.status;
    }
    if (
      typeof req.query.paymentType === 'string' &&
      ['MONTHLY_RENT', 'SECURITY_DEPOSIT', 'ADVANCE', 'PARTIAL'].includes(req.query.paymentType)
    ) {
      filter.paymentType = req.query.paymentType;
    }
    if (req.query.from || req.query.to) {
      const range: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) range.$gte = new Date(req.query.from);
      if (typeof req.query.to === 'string' && req.query.to) range.$lte = new Date(req.query.to);
      filter.paymentDate = range;
    }

    const scopeMatch: Record<string, unknown> = { hostelId: hostelObjectId };
    if (filter.residentId) {
      scopeMatch.residentId = filter.residentId;
    }

    const [itemsRaw, total, statsAgg] = await Promise.all([
      Payment.find(filter)
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('residentId', 'fullName residentCode mobile')
        .populate('invoiceId', 'billingMonth invoiceNumber rentAmount balanceDue status')
        .lean(),
      Payment.countDocuments(filter),
      Payment.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: '$verificationStatus',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const mappedItems = itemsRaw.map((p) => ({
      ...p,
      hasScreenshot: Boolean(p.screenshotDocumentId),
    }));

    const items = search
      ? mappedItems.filter((p) => {
          const r = p.residentId as { fullName?: string; residentCode?: string } | null;
          const q = search.toLowerCase();
          return (
            (r?.fullName ?? '').toLowerCase().includes(q) ||
            (r?.residentCode ?? '').toLowerCase().includes(q) ||
            (p.utrRef ?? '').toLowerCase().includes(q) ||
            p.mode.toLowerCase().includes(q)
          );
        })
      : mappedItems;

    const verifiedRow = statsAgg.find((s) => s._id === 'VERIFIED_APPROVED');
    const pendingRow = statsAgg.find((s) => s._id === 'PENDING_APPROVAL');
    const rejectedRow = statsAgg.find((s) => s._id === 'REJECTED');

    res.json({
      items,
      summary: {
        verifiedTotal: verifiedRow?.totalAmount ?? 0,
        pendingTotal: pendingRow?.totalAmount ?? 0,
        pendingCount: pendingRow?.count ?? 0,
        rejectedCount: rejectedRow?.count ?? 0,
      },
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

      if (!mongoose.Types.ObjectId.isValid(payload.residentId)) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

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

      let validInvoiceId: mongoose.Types.ObjectId | null = null;
      if (payload.invoiceId) {
        if (!mongoose.Types.ObjectId.isValid(payload.invoiceId)) {
          res.status(400).json({ error: 'Invalid invoice ID.' });
          return;
        }
        const invoice = await RentInvoice.findOne({
          _id: payload.invoiceId,
          hostelId,
          residentId: resident._id,
        }).lean();
        if (!invoice) {
          res.status(404).json({ error: 'Referenced rent invoice not found for this resident.' });
          return;
        }
        validInvoiceId = new mongoose.Types.ObjectId(String(invoice._id));
      }

      let encryptedScreenshot: ReturnType<typeof encryptDocumentContent> | null = null;
      if (payload.screenshot) {
        encryptedScreenshot = validateAndEncryptScreenshot({
          mimeType: payload.screenshot.mimeType,
          content: payload.screenshot.content,
        });
      }

      const createdPayment = await runInTransaction(async (session) => {
        // Screenshots or resident submissions remain PENDING_APPROVAL until Admin/Accountant verifies
        const [payment] = await Payment.create(
          [
            {
              organizationId,
              hostelId,
              residentId: resident._id,
              invoiceId: validInvoiceId,
              amount: payload.amount,
              paymentType: payload.paymentType,
              mode: payload.mode,
              utrRef: payload.utrRef ?? '',
              paymentDate: payload.paymentDate ? new Date(payload.paymentDate) : new Date(),
              verificationStatus: 'PENDING_APPROVAL',
              notes: payload.notes ?? '',
              idempotencyKey: payload.idempotencyKey ?? null,
              recordedBy: req.auth!.userId,
            },
          ],
          { session: session ?? undefined }
        );

        if (payload.screenshot && encryptedScreenshot) {
          const [doc] = await ProtectedDocument.create(
            [
              {
                organizationId,
                hostelId,
                ownerType: 'PAYMENT',
                ownerId: payment._id,
                docType: 'PAYMENT_SCREENSHOT',
                fileName: payload.screenshot.fileName,
                mimeType: payload.screenshot.mimeType.trim().toLowerCase(),
                storageRef: `db-aes256gcm://${crypto.randomUUID()}`,
                encryptedDataB64: encryptedScreenshot.encryptedDataB64,
                ivHex: encryptedScreenshot.ivHex,
                authTagHex: encryptedScreenshot.authTagHex,
                checksumSha256: encryptedScreenshot.checksumSha256,
                byteSize: encryptedScreenshot.byteSize,
                isProtected: true,
                verificationStatus: 'PENDING',
                remarks: payload.utrRef ? `UTR: ${payload.utrRef}` : '',
                uploadedBy: req.auth!.userId,
              },
            ],
            { session: session ?? undefined }
          );
          payment.screenshotDocumentId = doc._id;
          await payment.save({ session: session ?? undefined });
        }

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'PAYMENT_SUBMITTED_PENDING',
          entityType: 'Payment',
          entityId: String(payment._id),
          details: {
            amount: payload.amount,
            mode: payload.mode,
            paymentType: payload.paymentType,
            residentId: String(resident._id),
            hasScreenshot: Boolean(payload.screenshot),
          },
          ipAddress: req.ip || '',
          session,
        });

        return payment;
      });

      res.status(201).json({
        payment: {
          ...createdPayment.toObject(),
          hasScreenshot: Boolean(createdPayment.screenshotDocumentId),
        },
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Payment submission failed.' });
    }
  }
);

router.get(
  '/payments/:id/screenshot',
  requireRoles(
    'SUPER_ADMIN',
    'HOSTEL_OWNER',
    'HOSTEL_ADMIN',
    'ACCOUNTANT',
    'RECEPTIONIST',
    'HOSTEL_MANAGER',
    'RESIDENT'
  ),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }

      const payment = await Payment.findOne({ _id: req.params.id, hostelId }).lean();
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(payment.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only view screenshots for their own payments.',
          });
          return;
        }
      } else if (
        req.auth!.roleName !== 'SUPER_ADMIN' &&
        !req.auth!.permissions.includes('payments:approve') &&
        !req.auth!.permissions.includes('payments:submit') &&
        !req.auth!.permissions.includes('documents:read')
      ) {
        res.status(403).json({ error: 'Forbidden: Missing permission to view payment proof.' });
        return;
      }

      if (!payment.screenshotDocumentId) {
        res.status(404).json({ error: 'No payment screenshot attached to this entry.' });
        return;
      }

      const doc = await ProtectedDocument.findOne({
        _id: payment.screenshotDocumentId,
        hostelId,
      }).lean();

      if (!doc || !doc.encryptedDataB64 || !doc.ivHex || !doc.authTagHex) {
        res.status(404).json({ error: 'Encrypted payment screenshot payload unavailable.' });
        return;
      }

      const content = decryptDocumentContent({
        encryptedDataB64: doc.encryptedDataB64,
        ivHex: doc.ivHex,
        authTagHex: doc.authTagHex,
      });

      if (doc.checksumSha256) {
        const actualSha = crypto.createHash('sha256').update(content, 'utf8').digest('hex');
        if (actualSha !== doc.checksumSha256) {
          res.status(500).json({ error: 'Payment screenshot integrity check failed.' });
          return;
        }
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'VIEW_PAYMENT_SCREENSHOT',
        entityType: 'Payment',
        entityId: String(payment._id),
        details: { documentId: String(doc._id), residentId: String(payment.residentId) },
        ipAddress: req.ip || '',
      });

      res.json({
        screenshot: {
          _id: doc._id,
          paymentId: payment._id,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          verificationStatus: doc.verificationStatus,
          content,
          createdAt: doc.createdAt,
        },
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to load payment screenshot.' });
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
      if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }

      const updated = await runInTransaction(async (session) => {
        const payment = await Payment.findOne({ _id: req.params.id, hostelId }).session(session);
        if (!payment) throw new Error('Payment record not found.');
        if (payment.verificationStatus === 'VERIFIED_APPROVED') {
          return payment;
        }
        if (payment.verificationStatus === 'REJECTED') {
          throw new Error('Rejected payments cannot be approved. Submit a fresh payment entry.');
        }

        payment.verificationStatus = 'VERIFIED_APPROVED';
        payment.verifiedBy = new mongoose.Types.ObjectId(req.auth!.userId);
        payment.verifiedAt = new Date();
        payment.rejectionReason = '';

        if (payment.screenshotDocumentId) {
          await ProtectedDocument.updateOne(
            { _id: payment.screenshotDocumentId, hostelId },
            {
              $set: {
                verificationStatus: 'VERIFIED',
                verifiedBy: req.auth!.userId,
                verifiedAt: new Date(),
              },
            },
            { session: session ?? undefined }
          );
        }

        // Allocate partial / full / advance payment amounts to RentInvoice records
        let remainingToAllocate = Number(payment.amount);
        const allocations: Array<{
          invoiceId: mongoose.Types.ObjectId;
          billingMonth: string;
          appliedAmount: number;
        }> = [];

        if (payment.invoiceId) {
          const targetInvoice = await RentInvoice.findOne({
            _id: payment.invoiceId,
            hostelId,
          }).session(session);
          if (targetInvoice && targetInvoice.balanceDue > 0) {
            const applyAmt = Math.min(remainingToAllocate, Number(targetInvoice.balanceDue));
            if (applyAmt > 0) {
              const totalDue = Number(targetInvoice.totalAmount || targetInvoice.rentAmount) + (targetInvoice.totalAmount ? 0 : Number(targetInvoice.lateFee || 0));
              targetInvoice.paidAmount += applyAmt;
              targetInvoice.balanceDue = Math.max(0, totalDue - targetInvoice.paidAmount);
              targetInvoice.status = targetInvoice.balanceDue === 0 ? 'PAID' : 'PARTIAL';
              await targetInvoice.save({ session: session ?? undefined });
              allocations.push({
                invoiceId: targetInvoice._id,
                billingMonth: targetInvoice.billingMonth,
                appliedAmount: applyAmt,
              });
              remainingToAllocate -= applyAmt;
            }
          }
        }

        // Auto-apply FIFO to oldest open invoices when payment is rent/partial (and if surplus remains)
        if (
          remainingToAllocate > 0 &&
          (payment.paymentType === 'MONTHLY_RENT' || payment.paymentType === 'PARTIAL')
        ) {
          const openInvoices = await RentInvoice.find({
            hostelId,
            residentId: payment.residentId,
            status: { $in: ['OVERDUE', 'PARTIAL', 'UNPAID'] },
            ...(payment.invoiceId ? { _id: { $ne: payment.invoiceId } } : {}),
          })
            .sort({ billingMonth: 1, dueDate: 1 })
            .session(session);

          for (const inv of openInvoices) {
            if (remainingToAllocate <= 0) break;
            if (inv.balanceDue <= 0) continue;
            const applyAmt = Math.min(remainingToAllocate, Number(inv.balanceDue));
            if (applyAmt <= 0) continue;
            const totalDue = Number(inv.totalAmount || inv.rentAmount) + (inv.totalAmount ? 0 : Number(inv.lateFee || 0));
            inv.paidAmount += applyAmt;
            inv.balanceDue = Math.max(0, totalDue - inv.paidAmount);
            inv.status = inv.balanceDue === 0 ? 'PAID' : 'PARTIAL';
            await inv.save({ session: session ?? undefined });
            allocations.push({
              invoiceId: inv._id,
              billingMonth: inv.billingMonth,
              appliedAmount: applyAmt,
            });
            remainingToAllocate -= applyAmt;
          }
        }

        payment.allocatedInvoices = allocations as unknown as typeof payment.allocatedInvoices;
        payment.advanceBalance = Math.max(0, remainingToAllocate);
        await payment.save({ session: session ?? undefined });

        const recipientUserId = await resolveResidentPortalUserId(organizationId, payment.residentId);
        await Notification.create(
          [
            {
              organizationId,
              hostelId,
              recipientUserId,
              title: 'Payment Verified',
              message: `Payment of INR ${payment.amount.toLocaleString('en-IN')} (${payment.paymentType.replaceAll('_', ' ')}) verified and credited.`,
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
          details: {
            amount: payment.amount,
            residentId: String(payment.residentId),
            allocatedCount: allocations.length,
            advanceBalance: payment.advanceBalance,
          },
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
  validateBody(RejectPaymentSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;
      const { reason } = req.body as z.infer<typeof RejectPaymentSchema>;
      if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }

      const payment = await Payment.findOne({ _id: req.params.id, hostelId });
      if (!payment) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      if (payment.verificationStatus === 'VERIFIED_APPROVED') {
        res.status(400).json({ error: 'Already verified payments cannot be rejected.' });
        return;
      }

      payment.verificationStatus = 'REJECTED';
      payment.verifiedBy = new mongoose.Types.ObjectId(req.auth!.userId);
      payment.verifiedAt = new Date();
      payment.rejectionReason = reason || '';
      await payment.save();

      if (payment.screenshotDocumentId) {
        await ProtectedDocument.updateOne(
          { _id: payment.screenshotDocumentId, hostelId },
          {
            $set: {
              verificationStatus: 'REJECTED',
              remarks: reason || 'Payment entry rejected during verification',
              verifiedBy: req.auth!.userId,
              verifiedAt: new Date(),
            },
          }
        );
      }

      const recipientUserId = await resolveResidentPortalUserId(organizationId, payment.residentId);
      await Notification.create({
        organizationId,
        hostelId,
        recipientUserId,
        title: 'Payment Entry Rejected',
        message: `Payment of INR ${payment.amount.toLocaleString('en-IN')} was rejected${reason ? `: ${reason}` : '.'}`,
        category: 'PAYMENT',
      });

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'PAYMENT_REJECTED',
        entityType: 'Payment',
        entityId: String(payment._id),
        details: { amount: payment.amount, reason: reason || '' },
        ipAddress: req.ip || '',
      });

      res.json({ payment });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Rejection failed.' });
    }
  }
);

// ============================================================================
// EXPENSES & ACCOUNTING LEDGER
// ============================================================================
router.get('/expenses', requirePermissions('expenses:read'), async (req: AuthenticatedRequest, res) => {
  try {
    const { page, limit, skip, search } = parsePagination(req.query);
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);
    const filter: Record<string, unknown> = { hostelId: hostelObjectId };

    if (typeof req.query.category === 'string' && req.query.category) {
      filter.category = req.query.category;
    }
    if (req.query.from || req.query.to) {
      const range: Record<string, Date> = {};
      if (typeof req.query.from === 'string' && req.query.from) range.$gte = new Date(req.query.from);
      if (typeof req.query.to === 'string' && req.query.to) {
        const end = new Date(req.query.to);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      filter.expenseDate = range;
    }
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { description: { $regex: escapedSearch, $options: 'i' } },
        { vendorName: { $regex: escapedSearch, $options: 'i' } },
        { receiptRef: { $regex: escapedSearch, $options: 'i' } },
      ];
    }

    const [items, total, categorySummaryAgg] = await Promise.all([
      Expense.find(filter).sort({ expenseDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Expense.countDocuments(filter),
      Expense.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$category',
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { total: -1 } },
      ]),
    ]);

    const categoryTotals = categorySummaryAgg.map((c) => ({
      category: String(c._id),
      total: Number(c.total || 0),
      count: Number(c.count || 0),
    }));
    const filteredTotal = categoryTotals.reduce((sum, c) => sum + c.total, 0);

    res.json({
      items,
      summary: {
        filteredTotal,
        categoryTotals,
      },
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
        receiptRef: payload.receiptRef ?? '',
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

router.delete(
  '/expenses/:id',
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'),
  requirePermissions('expenses:write'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
        res.status(400).json({ error: 'Invalid expense ID.' });
        return;
      }

      const deleted = await Expense.findOneAndDelete({ _id: req.params.id, hostelId }).lean();
      if (!deleted) {
        res.status(404).json({ error: 'Expense entry not found.' });
        return;
      }

      await recordAuditLog({
        organizationId: req.auth!.organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'DELETE_EXPENSE',
        entityType: 'Expense',
        entityId: String(deleted._id),
        details: { category: deleted.category, amount: deleted.amount, description: deleted.description },
        ipAddress: req.ip || '',
      });

      res.json({ deletedId: String(deleted._id) });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to delete expense.' });
    }
  }
);

router.get('/accounting/ledger', requirePermissions('reports:view'), async (req: AuthenticatedRequest, res) => {
  try {
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);
    const monthParam =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : '';

    let dateRange: { $gte: Date; $lt: Date } | null = null;
    if (monthParam) {
      const [y, m] = monthParam.split('-').map(Number);
      dateRange = { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) };
    }

    const paymentFilter: Record<string, unknown> = {
      hostelId: hostelObjectId,
      verificationStatus: 'VERIFIED_APPROVED',
      ...(dateRange ? { paymentDate: dateRange } : {}),
    };
    const expenseFilter: Record<string, unknown> = {
      hostelId: hostelObjectId,
      ...(dateRange ? { expenseDate: dateRange } : {}),
    };
    const invoiceFilter: Record<string, unknown> = {
      hostelId: hostelObjectId,
      ...(monthParam ? { billingMonth: monthParam } : {}),
    };

    const [verifiedPayments, expenses, invoicesAgg, pendingApprovalsAgg] = await Promise.all([
      Payment.find(paymentFilter)
        .sort({ paymentDate: -1 })
        .limit(50)
        .populate('residentId', 'fullName residentCode')
        .lean(),
      Expense.find(expenseFilter).sort({ expenseDate: -1 }).limit(50).lean(),
      RentInvoice.aggregate([
        { $match: invoiceFilter },
        {
          $group: {
            _id: null,
            billedTotal: { $sum: { $add: ['$rentAmount', { $ifNull: ['$lateFee', 0] }] } },
            collectedTotal: { $sum: '$paidAmount' },
            receivablesTotal: { $sum: '$balanceDue' },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { hostelId: hostelObjectId, verificationStatus: 'PENDING_APPROVAL' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    const totalIncome = verifiedPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const totalAdvanceCredits = verifiedPayments.reduce((s, p) => s + Number(p.advanceBalance || 0), 0);

    const ledgerEntries = [
      ...verifiedPayments.map((p) => {
        const r = p.residentId as { fullName?: string; residentCode?: string } | null;
        return {
          _id: String(p._id),
          entryType: 'INCOME' as const,
          date: p.paymentDate,
          title: `${r?.fullName || 'Resident'} · ${p.paymentType.replaceAll('_', ' ')}`,
          subtitle: p.utrRef ? `${p.mode} · ${p.utrRef}` : p.mode,
          amount: Number(p.amount),
        };
      }),
      ...expenses.map((e) => ({
        _id: String(e._id),
        entryType: 'EXPENSE' as const,
        date: e.expenseDate,
        title: `${e.category} · ${e.description}`,
        subtitle: e.vendorName ? `${e.paymentMode} · ${e.vendorName}` : e.paymentMode,
        amount: Number(e.amount),
      })),
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 60);

    res.json({
      month: monthParam || 'ALL',
      summary: {
        verifiedIncome: totalIncome,
        totalExpenses,
        netCashflow: totalIncome - totalExpenses,
        billedRent: invoicesAgg[0]?.billedTotal ?? 0,
        openReceivables: invoicesAgg[0]?.receivablesTotal ?? 0,
        advanceCredits: totalAdvanceCredits,
        pendingApprovalAmount: pendingApprovalsAgg[0]?.total ?? 0,
        pendingApprovalCount: pendingApprovalsAgg[0]?.count ?? 0,
      },
      ledgerEntries,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load accounting ledger.' });
  }
});

router.get('/reports', requirePermissions('reports:view'), async (req: AuthenticatedRequest, res) => {
  try {
    const hostelObjectId = new mongoose.Types.ObjectId(req.scopedHostelId!);
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [
      incomeTotal,
      pendingTotal,
      expenseTotal,
      roomsCount,
      bedsStats,
      activeResidents,
      invoicesAgg,
      allInvoiceEfficiencyAgg,
      monthlyPaymentsAgg,
      monthlyExpensesAgg,
      overdueInvoicesRaw,
    ] = await Promise.all([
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
      RentInvoice.aggregate([
        { $match: { hostelId: hostelObjectId, status: { $in: ['UNPAID', 'PARTIAL', 'OVERDUE'] } } },
        { $group: { _id: null, total: { $sum: '$balanceDue' } } },
      ]),
      RentInvoice.aggregate([
        { $match: { hostelId: hostelObjectId } },
        {
          $group: {
            _id: null,
            totalBilled: { $sum: { $add: ['$rentAmount', { $ifNull: ['$lateFee', 0] }] } },
            totalCollected: { $sum: '$paidAmount' },
          },
        },
      ]),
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
            _id: { $dateToString: { format: '%Y-%m', date: '$paymentDate' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Expense.aggregate([
        { $match: { hostelId: hostelObjectId, expenseDate: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      RentInvoice.find({
        hostelId: hostelObjectId,
        status: { $in: ['OVERDUE', 'PARTIAL', 'UNPAID'] },
        balanceDue: { $gt: 0 },
      })
        .sort({ status: 1, dueDate: 1 })
        .limit(25)
        .populate('residentId', 'fullName residentCode mobile')
        .lean(),
    ]);

    const totalVerifiedIncome = incomeTotal[0]?.total ?? 0;
    const totalExpenses = expenseTotal.reduce((sum, item) => sum + item.total, 0);

    const payByMonth = new Map(monthlyPaymentsAgg.map((r) => [String(r._id), Number(r.total || 0)]));
    const expByMonth = new Map(monthlyExpensesAgg.map((r) => [String(r._id), Number(r.total || 0)]));
    const monthlyTrend: Array<{
      month: string;
      label: string;
      income: number;
      expenses: number;
      net: number;
    }> = [];
    const cursor = new Date(sixMonthsAgo);
    for (let i = 0; i < 6; i += 1) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const monthKey = `${y}-${m}`;
      const income = payByMonth.get(monthKey) ?? 0;
      const expenses = expByMonth.get(monthKey) ?? 0;
      monthlyTrend.push({
        month: monthKey,
        label: cursor.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
        income,
        expenses,
        net: income - expenses,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    const billedAll = Number(allInvoiceEfficiencyAgg[0]?.totalBilled ?? 0);
    const collectedAll = Number(allInvoiceEfficiencyAgg[0]?.totalCollected ?? 0);
    const collectionRatePct = billedAll > 0 ? Math.round((collectedAll / billedAll) * 100) : 100;

    res.json({
      financialSummary: {
        totalVerifiedIncome,
        pendingApprovalAmount: pendingTotal[0]?.total ?? 0,
        totalExpenses,
        netSurplus: totalVerifiedIncome - totalExpenses,
        openInvoiceReceivables: invoicesAgg[0]?.total ?? 0,
      },
      expenseByCategory: expenseTotal.map((e) => ({ category: e._id, total: e.total })),
      occupancySummary: {
        roomsCount,
        activeResidents,
        bedsByStatus: bedsStats.map((b) => ({ status: b._id, count: b.count })),
      },
      monthlyTrend,
      collectionEfficiency: {
        totalBilled: billedAll,
        totalCollected: collectedAll,
        collectionRatePct,
      },
      overdueInvoices: overdueInvoicesRaw.map((inv) => {
        const resDoc = inv.residentId as { fullName?: string; residentCode?: string; mobile?: string } | null;
        return {
          _id: String(inv._id),
          invoiceNumber: inv.invoiceNumber,
          billingMonth: inv.billingMonth,
          totalAmount: Number(inv.totalAmount || inv.rentAmount || 0),
          paidAmount: Number(inv.paidAmount || 0),
          balanceDue: Number(inv.balanceDue || 0),
          dueDate: inv.dueDate,
          status: inv.status,
          residentName: resDoc?.fullName || 'Resident',
          residentCode: resDoc?.residentCode || '—',
          residentMobile: resDoc?.mobile || '—',
        };
      }),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to generate report.' });
  }
});

export default router;
