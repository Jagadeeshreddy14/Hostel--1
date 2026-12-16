import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Admission,
  Allocation,
  Attendance,
  BackupRecord,
  Bed,
  BedTransfer,
  Building,
  Expense,
  Facility,
  Floor,
  FoodMenu,
  Hostel,
  HostelPolicy,
  Maintenance,
  Payment,
  RentInvoice,
  RentPlan,
  Resident,
  Room,
  Staff,
  VacatingRecord,
  Visitor,
} from '../models/index.ts';
import { runInTransaction } from '../db/connection.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requirePermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import {
  decryptAndVerifyBackupPayload,
  encryptBackupPayload,
} from '../services/backupCrypto.ts';

const router = Router();
router.use(
  requireDatabase,
  requireAuth,
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN'),
  requirePermissions('hostel:configure')
);

const EncryptedBackupEnvelopeSchema = z.object({
  format: z.literal('SSBH_ENCRYPTED_BACKUP_V1'),
  algorithm: z.literal('AES-256-GCM'),
  createdAt: z.string().min(1),
  hostelId: z.string().min(1),
  checksumSha256: z.string().regex(/^[0-9a-f]{64}$/i, 'Invalid SHA-256 checksum format'),
  ivHex: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid AES-GCM IV'),
  authTagHex: z.string().regex(/^[0-9a-f]{32}$/i, 'Invalid AES-GCM authTag'),
  cipherTextB64: z.string().min(8),
  byteSize: z.number().int().min(1).optional(),
  recordCounts: z.record(z.string(), z.number()).optional(),
});

const VerifyBackupSchema = z.object({
  encryptedBackup: EncryptedBackupEnvelopeSchema,
});

const RestoreBackupSchema = z.object({
  encryptedBackup: EncryptedBackupEnvelopeSchema,
  confirmRestore: z.literal(true),
});

interface BackupPlainPayload {
  schemaVersion: string;
  exportedAt: string;
  organizationId: string;
  hostelId: string;
  hostelName: string;
  collections: {
    buildings: Array<Record<string, unknown>>;
    floors: Array<Record<string, unknown>>;
    facilities: Array<Record<string, unknown>>;
    rentPlans: Array<Record<string, unknown>>;
    hostelPolicies: Array<Record<string, unknown>>;
    rooms: Array<Record<string, unknown>>;
    beds: Array<Record<string, unknown>>;
    residents: Array<Record<string, unknown>>;
    allocations: Array<Record<string, unknown>>;
    bedTransfers: Array<Record<string, unknown>>;
    admissions: Array<Record<string, unknown>>;
    vacatingRecords: Array<Record<string, unknown>>;
    rentInvoices: Array<Record<string, unknown>>;
    payments: Array<Record<string, unknown>>;
    expenses: Array<Record<string, unknown>>;
    staff: Array<Record<string, unknown>>;
    attendance: Array<Record<string, unknown>>;
    maintenance: Array<Record<string, unknown>>;
    visitors: Array<Record<string, unknown>>;
    foodMenus: Array<Record<string, unknown>>;
  };
}

router.get('/backups', async (req: AuthenticatedRequest, res) => {
  try {
    const items = await BackupRecord.find({ hostelId: req.scopedHostelId })
      .sort({ createdAt: -1 })
      .limit(30)
      .populate('createdBy', 'name role')
      .lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load backups.' });
  }
});

router.post('/backups/export', async (req: AuthenticatedRequest, res) => {
  try {
    const hostelId = req.scopedHostelId!;
    const organizationId = req.auth!.organizationId;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';

    const [
      hostel,
      buildings,
      floors,
      facilities,
      rentPlans,
      hostelPolicies,
      rooms,
      beds,
      residents,
      allocations,
      bedTransfers,
      admissions,
      vacatingRecords,
      rentInvoices,
      payments,
      expenses,
      staff,
      attendance,
      maintenance,
      visitors,
      foodMenus,
    ] = await Promise.all([
      Hostel.findById(hostelId).lean(),
      Building.find({ hostelId }).lean(),
      Floor.find({ hostelId }).lean(),
      Facility.find({ hostelId }).lean(),
      RentPlan.find({ hostelId }).lean(),
      HostelPolicy.find({ hostelId }).lean(),
      Room.find({ hostelId }).lean(),
      Bed.find({ hostelId }).lean(),
      // Mask encrypted ID strings from resident export payloads
      Resident.find({ hostelId }).select('-idNumberEncrypted').lean(),
      Allocation.find({ hostelId }).lean(),
      BedTransfer.find({ hostelId }).lean(),
      Admission.find({ hostelId }).lean(),
      VacatingRecord.find({ hostelId }).lean(),
      RentInvoice.find({ hostelId }).lean(),
      Payment.find({ hostelId }).lean(),
      Expense.find({ hostelId }).lean(),
      Staff.find({ hostelId }).lean(),
      Attendance.find({ hostelId }).lean(),
      Maintenance.find({ hostelId }).lean(),
      Visitor.find({ hostelId }).lean(),
      FoodMenu.find({ hostelId }).lean(),
    ]);

    if (!hostel) {
      res.status(404).json({ error: 'Hostel not found.' });
      return;
    }

    const payload: BackupPlainPayload = {
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      organizationId,
      hostelId,
      hostelName: hostel.name,
      collections: {
        buildings,
        floors,
        facilities,
        rentPlans,
        hostelPolicies,
        rooms,
        beds,
        residents,
        allocations,
        bedTransfers,
        admissions,
        vacatingRecords,
        rentInvoices,
        payments,
        expenses,
        staff,
        attendance,
        maintenance,
        visitors,
        foodMenus,
      },
    };

    const recordCounts: Record<string, number> = Object.fromEntries(
      Object.entries(payload.collections).map(([k, v]) => [k, v.length])
    );
    const totalRecords = Object.values(recordCounts).reduce((s, n) => s + n, 0);

    const encryptedBackup = encryptBackupPayload({
      hostelId,
      plainJson: JSON.stringify(payload),
      recordCounts,
    });

    const dateTag = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `${hostel.code || 'SSBH'}-encrypted-backup-${dateTag}.ssbh.json`;

    const backupRecord = await BackupRecord.create({
      organizationId,
      hostelId,
      createdBy: req.auth!.userId,
      fileName,
      algorithm: 'AES-256-GCM',
      checksumSha256: encryptedBackup.checksumSha256,
      ivHex: encryptedBackup.ivHex,
      authTagHex: encryptedBackup.authTagHex,
      byteSize: encryptedBackup.byteSize,
      totalRecords,
      recordCounts,
      status: 'COMPLETED',
      notes,
    });

    await recordAuditLog({
      organizationId,
      hostelId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'EXPORT_ENCRYPTED_BACKUP',
      entityType: 'BackupRecord',
      entityId: String(backupRecord._id),
      details: { fileName, checksumSha256: encryptedBackup.checksumSha256, totalRecords },
      ipAddress: req.ip || '',
    });

    res.status(201).json({
      backupRecord,
      encryptedBackup,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Encrypted backup export failed.' });
  }
});

router.post('/backups/verify', validateBody(VerifyBackupSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { encryptedBackup } = req.body as z.infer<typeof VerifyBackupSchema>;
    const hostelId = req.scopedHostelId!;

    const decrypted = decryptAndVerifyBackupPayload<BackupPlainPayload>(encryptedBackup);
    if (String(decrypted.hostelId) !== String(hostelId) || String(encryptedBackup.hostelId) !== String(hostelId)) {
      res.status(403).json({
        error: 'Backup hostel mismatch: this encrypted archive belongs to a different hostel.',
      });
      return;
    }

    const recordCounts = Object.fromEntries(
      Object.entries(decrypted.collections || {}).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
    );

    await BackupRecord.updateOne(
      { hostelId, checksumSha256: encryptedBackup.checksumSha256 },
      { $set: { status: 'VERIFIED', lastVerifiedAt: new Date() } }
    );

    await recordAuditLog({
      organizationId: req.auth!.organizationId,
      hostelId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'VERIFY_ENCRYPTED_BACKUP',
      entityType: 'BackupRecord',
      entityId: encryptedBackup.checksumSha256,
      details: { checksumSha256: encryptedBackup.checksumSha256, valid: true },
      ipAddress: req.ip || '',
    });

    res.json({
      valid: true,
      algorithm: 'AES-256-GCM',
      schemaVersion: decrypted.schemaVersion,
      hostelId: decrypted.hostelId,
      hostelName: decrypted.hostelName,
      exportedAt: decrypted.exportedAt,
      checksumSha256: encryptedBackup.checksumSha256,
      recordCounts,
    });
  } catch (error) {
    res.status(400).json({
      valid: false,
      error: error instanceof Error ? error.message : 'Encrypted backup verification failed.',
    });
  }
});

router.post('/backups/restore', validateBody(RestoreBackupSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { encryptedBackup } = req.body as z.infer<typeof RestoreBackupSchema>;
    const hostelId = req.scopedHostelId!;
    const organizationId = req.auth!.organizationId;

    const decrypted = decryptAndVerifyBackupPayload<BackupPlainPayload>(encryptedBackup);
    if (String(decrypted.hostelId) !== String(hostelId) || String(encryptedBackup.hostelId) !== String(hostelId)) {
      res.status(403).json({
        error: 'Backup hostel mismatch: cross-hostel restore is forbidden.',
      });
      return;
    }

    const restoreCollection = async (
      Model: mongoose.Model<any>,
      rows: Array<Record<string, unknown>>,
      session: mongoose.ClientSession | null
    ): Promise<number> => {
      if (!Array.isArray(rows) || rows.length === 0) return 0;
      let count = 0;
      for (const raw of rows) {
        if (!raw || !raw._id || !mongoose.Types.ObjectId.isValid(String(raw._id))) continue;
        const cleanDoc = {
          ...raw,
          organizationId: new mongoose.Types.ObjectId(organizationId),
          hostelId: new mongoose.Types.ObjectId(hostelId),
        };
        await Model.updateOne(
          { _id: raw._id, hostelId },
          { $setOnInsert: cleanDoc },
          { upsert: true, session: session ?? undefined }
        );
        count += 1;
      }
      return count;
    };

    const restoredCounts = await runInTransaction(async (session) => {
      const c = decrypted.collections;
      return {
        buildings: await restoreCollection(Building, c.buildings, session),
        floors: await restoreCollection(Floor, c.floors, session),
        facilities: await restoreCollection(Facility, c.facilities, session),
        rentPlans: await restoreCollection(RentPlan, c.rentPlans, session),
        rooms: await restoreCollection(Room, c.rooms, session),
        beds: await restoreCollection(Bed, c.beds, session),
        residents: await restoreCollection(Resident, c.residents, session),
        allocations: await restoreCollection(Allocation, c.allocations, session),
        rentInvoices: await restoreCollection(RentInvoice, c.rentInvoices, session),
        payments: await restoreCollection(Payment, c.payments, session),
        expenses: await restoreCollection(Expense, c.expenses, session),
        staff: await restoreCollection(Staff, c.staff, session),
        maintenance: await restoreCollection(Maintenance, c.maintenance, session),
        visitors: await restoreCollection(Visitor, c.visitors, session),
        foodMenus: await restoreCollection(FoodMenu, c.foodMenus, session),
      };
    });

    await BackupRecord.updateOne(
      { hostelId, checksumSha256: encryptedBackup.checksumSha256 },
      { $set: { status: 'RESTORED', lastRestoredAt: new Date() } }
    );

    await recordAuditLog({
      organizationId,
      hostelId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.roleName,
      action: 'RESTORE_ENCRYPTED_BACKUP',
      entityType: 'BackupRecord',
      entityId: encryptedBackup.checksumSha256,
      details: { checksumSha256: encryptedBackup.checksumSha256, restoredCounts },
      ipAddress: req.ip || '',
    });

    res.json({
      restored: true,
      checksumSha256: encryptedBackup.checksumSha256,
      restoredCounts,
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Encrypted backup restore failed.',
    });
  }
});

export default router;
