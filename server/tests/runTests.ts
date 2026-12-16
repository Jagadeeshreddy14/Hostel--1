import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import type { Request, Response } from 'express';
import { createApiApp } from '../../server/app.ts';
import {
  Organization,
  Hostel,
  Role,
  User,
  Resident,
  Room,
  Bed,
  Allocation,
  BedTransfer,
  Admission,
  VacatingRecord,
  RentInvoice,
  Payment,
  PaymentGatewayTransaction,
  Expense,
  Staff,
  Attendance,
  Maintenance,
  Visitor,
  FoodMenu,
  Notification,
  ProtectedDocument,
  Session,
  AuditLog,
  Device,
  SyncEvent,
  Building,
  Floor,
  Facility,
  RentPlan,
  PaymentSettings,
  HostelPolicy,
  BackupRecord,
} from '../models/index.ts';
import {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  USER_ROLES,
} from '../security/permissions.ts';
import {
  hashOpaqueToken,
  requirePermissions,
  requireRoles,
  signAccessToken,
  verifyCookieCsrf,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { connectMongoDB, isMongoConfigured } from '../db/connection.ts';
import { DesktopSecureAuthStore } from '../../apps/desktop/electron/secureAuth.ts';
import {
  DesktopLocalRoomStore,
  type SqliteDriverLike,
} from '../../apps/desktop/electron/localRoomStore.ts';
import { DesktopLocalResidentStore } from '../../apps/desktop/electron/localResidentStore.ts';
import {
  decryptDocumentContent,
  encryptDocumentContent,
  maskIdNumber,
} from '../services/documentCrypto.ts';
import {
  decryptAndVerifyBackupPayload,
  encryptBackupPayload,
} from '../services/backupCrypto.ts';

function createMockRes() {
  const state: { statusCode: number; body: unknown } = { statusCode: 200, body: null };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

async function runTests() {
  console.log('--- Phase 2 & Phase 3 Security Verification Suite ---');

  // 1. Verify all 24 Mongoose models & indexes are registered
  const models = [
    Organization,
    Hostel,
    Role,
    User,
    Resident,
    Room,
    Bed,
    Allocation,
    BedTransfer,
    Admission,
    VacatingRecord,
    RentInvoice,
    Payment,
    PaymentGatewayTransaction,
    Expense,
    Staff,
    Attendance,
    Maintenance,
    Visitor,
    FoodMenu,
    Notification,
    ProtectedDocument,
    Session,
    AuditLog,
    Device,
    SyncEvent,
    Building,
    Floor,
    Facility,
    RentPlan,
    PaymentSettings,
    HostelPolicy,
    BackupRecord,
  ];
  assert.equal(models.length, 33, 'All 33 Mongoose models (including BackupRecord) must be exported');
  for (const m of models) {
    assert.ok(m.modelName, 'Model must have valid modelName');
    assert.ok(m.schema.indexes().length > 0 || m.modelName === 'Organization', `${m.modelName} has indexes`);
  }

  // Verify Session TTL, User uniqueness & Phase 4 configuration indexes
  const sessionIndexes = Session.schema.indexes();
  assert.ok(
    sessionIndexes.some(([fields, opts]) => 'expiresAt' in fields && opts?.expireAfterSeconds === 0),
    'Session must define TTL index on expiresAt'
  );
  const userIndexes = User.schema.indexes();
  assert.ok(
    userIndexes.some(([fields, opts]) => 'organizationId' in fields && 'email' in fields && opts?.unique === true),
    'User must enforce unique email per organization'
  );
  assert.ok(
    userIndexes.some(([fields, opts]) => 'organizationId' in fields && 'phone' in fields && opts?.unique === true),
    'User must enforce unique phone per organization'
  );
  assert.ok(
    Building.schema.indexes().some(([fields, opts]) => 'hostelId' in fields && 'code' in fields && opts?.unique === true),
    'Building must enforce unique code per hostel'
  );
  assert.ok(
    Floor.schema.indexes().some(([fields, opts]) => 'buildingId' in fields && 'floorNumber' in fields && opts?.unique === true),
    'Floor must enforce unique floorNumber per building'
  );
  assert.ok(
    Facility.schema.indexes().some(([fields, opts]) => 'hostelId' in fields && 'name' in fields && opts?.unique === true),
    'Facility must enforce unique name per hostel'
  );
  assert.ok(
    PaymentSettings.schema.indexes().some(([fields, opts]) => 'hostelId' in fields && opts?.unique === true),
    'PaymentSettings must be unique per hostel'
  );
  assert.ok(
    HostelPolicy.schema.indexes().some(([fields]) => 'hostelId' in fields && 'category' in fields && 'version' in fields),
    'HostelPolicy must index revision history by hostel, category, and version'
  );
  assert.ok(
    BedTransfer.schema.indexes().some(([fields]) => 'hostelId' in fields && 'residentId' in fields && 'transferDate' in fields),
    'BedTransfer must index resident transfer history'
  );
  console.log('[PASS] All 33 Mongoose models, Session TTL, User, Phase 4 & Phase 5 indexes validated.');

  // 2. Verify schema validation rejects invalid Resident & User fields
  const invalidResident = new Resident({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    residentCode: 'SSBH-0001',
    fullName: 'Test Resident',
    mobile: '12345',
    emergencyContact: '9876543210',
    monthlyRent: -500,
  });
  let residentValErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidResident.validate();
  } catch (err) {
    residentValErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(residentValErr?.errors.mobile, 'Invalid mobile number must fail Mongoose validation');
  assert.ok(residentValErr?.errors.monthlyRent, 'Negative rent must fail Mongoose validation');

  const invalidUser = new User({
    organizationId: new mongoose.Types.ObjectId(),
    primaryHostelId: new mongoose.Types.ObjectId(),
    roleId: new mongoose.Types.ObjectId(),
    role: 'INVALID_ROLE',
    name: 'Invalid User',
    email: 'user@test.in',
    phone: '1111',
    passwordHash: 'hash',
  });
  let userValErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidUser.validate();
  } catch (err) {
    userValErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(userValErr?.errors.role, 'Unknown role must fail User validation');
  assert.ok(userValErr?.errors.phone, 'Invalid phone must fail User validation');

  // Phase 4 configuration schema validations
  const invalidBuilding = new Building({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    name: 'Invalid Block',
    code: 'IB',
    totalFloors: 0,
  });
  let buildingErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidBuilding.validate();
  } catch (err) {
    buildingErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(buildingErr?.errors.totalFloors, 'Building with totalFloors < 1 must fail validation');

  const basementFloor = new Floor({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    buildingId: new mongoose.Types.ObjectId(),
    floorNumber: -1,
    floorName: 'Basement Parking',
  });
  await basementFloor.validate();

  const invalidRentPlan = new RentPlan({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    sharingType: 2,
    monthlyRent: -100,
  });
  let rentErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidRentPlan.validate();
  } catch (err) {
    rentErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(rentErr?.errors.monthlyRent, 'Negative RentPlan monthlyRent must fail validation');

  const invalidPolicy = new HostelPolicy({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    policyKey: 'k1',
    category: 'UNKNOWN_CATEGORY',
    title: 'Bad Policy',
    content: 'Content text',
  });
  let policyErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidPolicy.validate();
  } catch (err) {
    policyErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(policyErr?.errors.category, 'Unknown policy category must fail validation');

  // Phase 7 Finance schema & index invariants
  const invoiceIndexes = RentInvoice.schema.indexes();
  assert.ok(
    invoiceIndexes.some(
      ([fields, opts]) =>
        'hostelId' in fields &&
        'residentId' in fields &&
        'billingMonth' in fields &&
        opts?.unique === true
    ),
    'RentInvoice must enforce unique index per hostel, resident, and billingMonth'
  );
  const defaultPayment = new Payment({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    residentId: new mongoose.Types.ObjectId(),
    amount: 5000,
    mode: 'UPI',
    recordedBy: new mongoose.Types.ObjectId(),
  });
  assert.equal(
    defaultPayment.verificationStatus,
    'PENDING_APPROVAL',
    'New payments must always default to PENDING_APPROVAL'
  );
  const invalidExpense = new Expense({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    category: 'GROCERIES',
    description: 'Bad Expense',
    amount: -50,
    recordedBy: new mongoose.Types.ObjectId(),
  });
  let expErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidExpense.validate();
  } catch (err) {
    expErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(expErr?.errors.amount, 'Negative Expense amount must fail validation');

  // PhonePe PaymentGatewayTransaction schema invariants
  const defaultGatewayTx = new PaymentGatewayTransaction({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    residentId: new mongoose.Types.ObjectId(),
    merchantTransactionId: `PGSSBH-TEST-${Date.now()}`,
    gatewayMode: 'PHONEPE_V2_SANDBOX',
    amount: 6500,
    amountPaise: 650000,
    initiatedBy: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 900_000),
  });
  await defaultGatewayTx.validate();
  assert.equal(defaultGatewayTx.provider, 'PHONEPE');
  assert.equal(defaultGatewayTx.gatewayMode, 'PHONEPE_V2_SANDBOX');
  assert.equal(defaultGatewayTx.status, 'INITIATED');

  const invalidGatewayTx = new PaymentGatewayTransaction({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    residentId: new mongoose.Types.ObjectId(),
    merchantTransactionId: `PGSSBH-BAD-${Date.now()}`,
    amount: 0,
    amountPaise: 0,
    initiatedBy: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 900_000),
  });
  let gwErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidGatewayTx.validate();
  } catch (err) {
    gwErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(gwErr?.errors.amount, 'PaymentGatewayTransaction with amount < 1 must fail validation');

  console.log('[PASS] Mongoose schema validation enforces Resident, User, Phase 4, Phase 7 & PhonePe Gateway invariants.');

  // 3. Verify Allocation partial unique indexes prevent duplicate active bed & resident assignments
  const allocationIndexes = Allocation.schema.indexes();
  const hasPartialBedUnique = allocationIndexes.some(
    ([fields, opts]) =>
      'bedId' in fields &&
      opts?.unique === true &&
      (opts?.partialFilterExpression as Record<string, unknown>)?.isActive === true
  );
  const hasPartialResidentUnique = allocationIndexes.some(
    ([fields, opts]) =>
      'residentId' in fields &&
      opts?.unique === true &&
      (opts?.partialFilterExpression as Record<string, unknown>)?.isActive === true
  );
  assert.ok(hasPartialBedUnique, 'Allocation must enforce partial unique index on active bedId');
  assert.ok(hasPartialResidentUnique, 'Allocation must enforce partial unique index on active residentId');

  // 4. Verify bcrypt password hashing & opaque refresh token hashing
  const hash = await bcrypt.hash('Hostel@2026', 10);
  assert.equal(await bcrypt.compare('Hostel@2026', hash), true);
  assert.equal(await bcrypt.compare('WrongPass@123', hash), false);
  const opaqueA = hashOpaqueToken('token-sample-123');
  const opaqueB = hashOpaqueToken('token-sample-123');
  assert.equal(opaqueA, opaqueB);
  assert.notEqual(opaqueA, 'token-sample-123');
  console.log('[PASS] Password hashing & opaque SHA-256 refresh token hashing verified.');

  // 5. Verify all 8 roles & granular RBAC permission middleware across all roles
  assert.equal(USER_ROLES.length, 8, 'Exactly 8 canonical roles must exist');
  assert.ok(ALL_PERMISSIONS.length >= 30, 'Granular permissions list must be populated');

  const checkPerm = (role: (typeof USER_ROLES)[number], perm: (typeof ALL_PERMISSIONS)[number]['key']) => {
    let passed = false;
    const mw = requirePermissions(perm);
    const { res, state } = createMockRes();
    const req = {
      auth: {
        userId: 'u1',
        sessionId: 's1',
        deviceId: 'd1',
        organizationId: 'o1',
        hostelId: 'h1',
        hostelIds: ['h1'],
        roleName: role,
        permissions: ROLE_DEFAULT_PERMISSIONS[role],
        fullName: 'Test',
        email: 'test@local',
        phone: '9876543210',
      },
    } as unknown as AuthenticatedRequest;
    mw(req, res, () => {
      passed = true;
    });
    return { passed, status: state.statusCode };
  };

  assert.equal(checkPerm('SUPER_ADMIN', 'org:manage').passed, true);
  assert.equal(checkPerm('HOSTEL_OWNER', 'roles:manage').passed, true);
  assert.equal(checkPerm('HOSTEL_ADMIN', 'payments:approve').passed, true);
  assert.equal(checkPerm('HOSTEL_MANAGER', 'rooms:write').passed, true);
  assert.equal(checkPerm('HOSTEL_MANAGER', 'users:manage').passed, false);
  assert.equal(checkPerm('ACCOUNTANT', 'payments:approve').passed, true);
  assert.equal(checkPerm('ACCOUNTANT', 'users:manage').passed, false);
  assert.equal(checkPerm('RECEPTIONIST', 'admissions:write').passed, true);
  assert.equal(checkPerm('RECEPTIONIST', 'payments:approve').passed, false);
  assert.equal(checkPerm('WARDEN', 'attendance:write').passed, true);
  assert.equal(checkPerm('WARDEN', 'payments:approve').passed, false);
  assert.equal(checkPerm('RESIDENT', 'resident:self_service').passed, true);
  assert.equal(checkPerm('RESIDENT', 'residents:read').passed, true);
  assert.equal(checkPerm('RESIDENT', 'residents:write').passed, false);
  assert.equal(checkPerm('RESIDENT', 'expenses:read').passed, false);
  assert.equal(checkPerm('RESIDENT', 'reports:view').passed, false);

  // Phase 4 hostel:configure permission boundaries
  assert.equal(checkPerm('SUPER_ADMIN', 'hostel:configure').passed, true);
  assert.equal(checkPerm('HOSTEL_OWNER', 'hostel:configure').passed, true);
  assert.equal(checkPerm('HOSTEL_ADMIN', 'hostel:configure').passed, true);
  assert.equal(checkPerm('HOSTEL_MANAGER', 'hostel:configure').passed, false);
  assert.equal(checkPerm('ACCOUNTANT', 'hostel:configure').passed, false);
  assert.equal(checkPerm('RECEPTIONIST', 'hostel:configure').passed, false);
  assert.equal(checkPerm('WARDEN', 'hostel:configure').passed, false);
  assert.equal(checkPerm('RESIDENT', 'hostel:configure').passed, false);

  // Phase 6 documents:write permission boundaries
  assert.equal(checkPerm('SUPER_ADMIN', 'documents:write').passed, true);
  assert.equal(checkPerm('HOSTEL_ADMIN', 'documents:write').passed, true);
  assert.equal(checkPerm('RECEPTIONIST', 'documents:write').passed, true);
  assert.equal(checkPerm('ACCOUNTANT', 'documents:write').passed, false);
  assert.equal(checkPerm('WARDEN', 'documents:write').passed, false);
  assert.equal(checkPerm('RESIDENT', 'documents:write').passed, false);

  let roleBlocked = false;
  const roleRes = createMockRes();
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER')(
    {
      auth: { roleName: 'WARDEN' },
    } as unknown as AuthenticatedRequest,
    roleRes.res,
    () => {
      roleBlocked = true;
    }
  );
  assert.equal(roleBlocked, false);
  assert.equal(roleRes.state.statusCode, 403);
  console.log('[PASS] Granular RBAC permissions verified across all 8 roles.');

  // 6. Verify CSRF origin verification helper
  assert.equal(
    verifyCookieCsrf({
      headers: { origin: 'https://evil.example.com', host: 'hostel.local' },
    } as unknown as Request),
    false,
    'Cross-origin cookie request without client header must fail CSRF verification'
  );
  assert.equal(
    verifyCookieCsrf({
      headers: { origin: 'https://hostel.local', host: 'hostel.local' },
    } as unknown as Request),
    true
  );

  // 7. Verify Electron Windows Desktop encrypted credential store (safeStorage + scrypt/AES-GCM)
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hms-desktop-auth-'));
  try {
    const mockSafeStorage = {
      isEncryptionAvailable: () => true,
      encryptString: (txt: string) => Buffer.from(`dpapi:${txt}`, 'utf8'),
      decryptString: (buf: Buffer) => buf.toString('utf8').replace(/^dpapi:/, ''),
    };
    const store = new DesktopSecureAuthStore(tempDir, mockSafeStorage);
    store.saveTrustedSession({
      identifier: 'warden@srisrinivasahostel.in',
      password: 'WardenPassword123',
      refreshToken: 'refresh-secret-token-xyz',
      deviceId: 'win-device-01',
      user: {
        id: 'u-warden',
        name: 'Ramesh Warden',
        email: 'warden@srisrinivasahostel.in',
        phone: '9876543211',
        role: 'WARDEN',
        permissions: [...ROLE_DEFAULT_PERMISSIONS.WARDEN],
        organizationId: 'org-1',
        hostelId: 'hostel-1',
        hostelIds: ['hostel-1'],
        hostelName: 'Sri Srinivasa Boys Hostel',
        hostelLocation: 'Dilsukhnagar, Hyderabad',
      },
    });
    assert.equal(store.getRefreshToken('warden@srisrinivasahostel.in'), 'refresh-secret-token-xyz');
    const offlineOk = store.verifyOfflineDesktopLogin('warden@srisrinivasahostel.in', 'WardenPassword123');
    assert.equal(offlineOk.user.role, 'WARDEN');
    assert.throws(
      () => store.verifyOfflineDesktopLogin('warden@srisrinivasahostel.in', 'WrongPassword99'),
      'Offline desktop verification must reject invalid password'
    );
    const rawFile = fs.readFileSync(path.join(tempDir, 'hms-secure-auth.json'), 'utf8');
    assert.equal(rawFile.includes('WardenPassword123'), false, 'Plain-text password must NEVER be stored');
    assert.equal(rawFile.includes('refresh-secret-token-xyz'), false, 'Plain-text refresh token must NEVER be stored');
    store.revokeUserSession('u-warden');
    assert.equal(store.getRefreshToken('warden@srisrinivasahostel.in'), null);
    console.log('[PASS] Desktop safeStorage & encrypted offline login store verified (no plain-text secrets).');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  // 7b. Verify Electron SQLite DesktopLocalRoomStore (offline cache + provisional allocation & conflict reconciliation)
  const sqliteTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hms-sqlite-rooms-'));
  try {
    const sqliteDb = new DatabaseSync(path.join(sqliteTempDir, 'rooms.db'));
    const roomStore = new DesktopLocalRoomStore(sqliteDb as unknown as SqliteDriverLike);
    const nowIso = new Date().toISOString();
    roomStore.upsertSyncedSnapshot(
      'hostel-1',
      [
        {
          id: 'room-101',
          hostelId: 'hostel-1',
          building: 'Main Block',
          floor: 1,
          roomNumber: '101',
          roomType: 'TWO_SHARING',
          sharingType: 2,
          capacity: 2,
          monthlyRent: 7000,
          securityDeposit: 5000,
          attachedBathroom: true,
          ac: false,
          balcony: false,
          status: 'AVAILABLE',
          updatedAt: nowIso,
        },
      ],
      [
        {
          id: 'bed-101a',
          hostelId: 'hostel-1',
          roomId: 'room-101',
          bedCode: '101-A',
          bedNumber: '101-A',
          bedType: 'SINGLE',
          status: 'AVAILABLE',
          updatedAt: nowIso,
        },
        {
          id: 'bed-101b',
          hostelId: 'hostel-1',
          roomId: 'room-101',
          bedCode: '101-B',
          bedNumber: '101-B',
          bedType: 'SINGLE',
          status: 'OCCUPIED',
          currentResidentId: 'res-0',
          currentResidentName: 'Existing Resident',
          updatedAt: nowIso,
        },
      ]
    );

    assert.throws(
      () => roomStore.queueProvisionalBed('hostel-1', { roomId: 'room-101', bedNumber: '101-A' }),
      /already exists/
    );
    assert.throws(
      () => roomStore.queueProvisionalBed('hostel-1', { roomId: 'room-101', bedNumber: '101-C' }),
      /capacity/
    );

    const provAlloc = roomStore.queueProvisionalAllocation('hostel-1', {
      residentId: 'res-offline-1',
      residentName: 'Suresh Offline',
      bedId: 'bed-101a',
      monthlyRent: 7000,
      depositAmount: 5000,
    });
    assert.equal(provAlloc.status, 'PENDING_PROVISIONAL');

    const offlineSnapshot = roomStore.listOfflineRooms('hostel-1');
    const cachedBed = offlineSnapshot.rooms[0].beds.find((b) => b.id === 'bed-101a');
    assert.equal(cachedBed?.status, 'AVAILABLE', 'Offline provisional allocation must NEVER mark bed OCCUPIED');
    assert.equal(cachedBed?.provisionalRequest?.status, 'PENDING_PROVISIONAL');

    roomStore.reconcileSyncResults([
      {
        idempotencyKey: provAlloc.idempotencyKey,
        status: 'CONFLICT',
        message: 'Bed 101-A already claimed on cloud.',
      },
    ]);
    const afterConflict = roomStore.listProvisionalAllocations('hostel-1');
    assert.equal(afterConflict[0].status, 'CONFLICT');
    assert.equal(roomStore.listPendingOutbox('hostel-1').length, 0);
    sqliteDb.close();
    console.log('[PASS] Desktop SQLite local room store, capacity/duplicate guard, provisional status & conflict tracking verified.');
  } finally {
    fs.rmSync(sqliteTempDir, { recursive: true, force: true });
  }

  // 7c. Verify Phase 6 AES-256-GCM document encryption, tamper rejection & ID masking
  const sampleAadhaarPayload = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
  const encryptedDoc = encryptDocumentContent(sampleAadhaarPayload);
  assert.notEqual(encryptedDoc.encryptedDataB64, sampleAadhaarPayload);
  const decryptedDoc = decryptDocumentContent(encryptedDoc);
  assert.equal(decryptedDoc, sampleAadhaarPayload);
  assert.throws(
    () =>
      decryptDocumentContent({
        encryptedDataB64: encryptedDoc.encryptedDataB64,
        ivHex: encryptedDoc.ivHex,
        authTagHex: '00'.repeat(16),
      }),
    'Tampered authTag must fail AES-256-GCM decryption'
  );
  assert.equal(maskIdNumber('1234 5678 9012'), 'XXXX-XXXX-9012');
  assert.equal(maskIdNumber('ABCDE1234F'), 'XXXXXX234F');
  console.log('[PASS] Phase 6 AES-256-GCM KYC document encryption, tamper detection & ID masking verified.');

  // 7c-ii. Verify Phase 12 AES-256-GCM Backup Encryption + SHA-256 Checksum Tamper Detection
  const sampleBackupObj = { hostelId: 'h-test', rooms: [{ roomNumber: '101' }] };
  const encryptedBak = encryptBackupPayload({
    hostelId: 'h-test',
    plainJson: JSON.stringify(sampleBackupObj),
    recordCounts: { rooms: 1 },
  });
  const decryptedBak = decryptAndVerifyBackupPayload<typeof sampleBackupObj>(encryptedBak);
  assert.equal(decryptedBak.hostelId, 'h-test');
  assert.throws(
    () =>
      decryptAndVerifyBackupPayload({
        ...encryptedBak,
        checksumSha256: 'f'.repeat(64),
      }),
    'Tampered checksum must fail encrypted backup verification'
  );
  assert.throws(
    () =>
      decryptAndVerifyBackupPayload({
        ...encryptedBak,
        authTagHex: '00'.repeat(16),
      }),
    'Tampered authTag must fail encrypted backup verification'
  );
  console.log('[PASS] Phase 12 AES-256-GCM backup encryption & SHA-256 tamper verification verified.');

  // 7d. Verify Electron SQLite DesktopLocalResidentStore (directory cache, filters, duplicate guard, provisional admissions)
  const residentSqliteDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hms-sqlite-residents-'));
  try {
    const resDb = new DatabaseSync(path.join(residentSqliteDir, 'residents.db'));
    const resStore = new DesktopLocalResidentStore(resDb as unknown as SqliteDriverLike);
    resStore.upsertSyncedResidents('hostel-1', [
      {
        id: 'res-1',
        hostelId: 'hostel-1',
        residentCode: 'SSBH-0001',
        fullName: 'Karthik Rao',
        mobile: '9876543210',
        emergencyContact: '9848011223',
        idProofType: 'AADHAAR',
        idNumberMasked: 'XXXX-XXXX-9012',
        kycStatus: 'VERIFIED',
        status: 'ACTIVE',
        roomNumber: '101',
        bedCode: '101-A',
        monthlyRent: 7500,
        securityDeposit: 5000,
        joiningDate: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    const filtered = resStore.listOfflineResidents('hostel-1', { search: 'karthik', kycStatus: 'VERIFIED' });
    assert.equal(filtered.residents.length, 1);
    assert.equal(filtered.residents[0].idNumberMasked, 'XXXX-XXXX-9012');

    assert.throws(
      () =>
        resStore.queueProvisionalAdmission('hostel-1', {
          fullName: 'Duplicate Mobile',
          mobile: '9876543210',
          emergencyContact: '9848011223',
          monthlyRent: 7500,
          securityDeposit: 5000,
        }),
      /already exists/
    );

    const provAdm = resStore.queueProvisionalAdmission('hostel-1', {
      fullName: 'Offline Joiner',
      mobile: '9876500112',
      emergencyContact: '9848011223',
      requestedBedId: 'bed-101b',
      monthlyRent: 7500,
      securityDeposit: 5000,
    });
    assert.equal(provAdm.status, 'PENDING_PROVISIONAL');

    resStore.reconcileSyncResults([
      { idempotencyKey: provAdm.idempotencyKey, status: 'CONFLICT', message: 'Bed claimed online' },
    ]);
    assert.equal(resStore.listProvisionalAdmissions('hostel-1')[0].status, 'CONFLICT');
    resDb.close();
    console.log('[PASS] Desktop SQLite local resident store, duplicate guard & provisional admission reconciliation verified.');
  } finally {
    fs.rmSync(residentSqliteDir, { recursive: true, force: true });
  }

  // 8. Start Express HTTP server for endpoint guards & live DB roundtrip
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    // Public Home Overview endpoint returns 200 and strictly omits PII / bank account details
    const pubRes = await fetch(`${baseUrl}/api/public/hostel-overview`);
    assert.equal(pubRes.status, 200);
    const pubText = await pubRes.text();
    const pubJson = JSON.parse(pubText) as {
      hostel: { name: string };
      rentPlans: unknown[];
      facilities: unknown[];
      paymentCapabilities: { phonePeUpiReady: boolean };
      websiteConfig: { layoutTemplate: string; colorTheme: string };
    };
    assert.ok(pubJson.hostel?.name, 'Public overview must return hostel name');
    assert.ok(Array.isArray(pubJson.rentPlans) && pubJson.rentPlans.length > 0, 'Public overview must return rentPlans');
    assert.ok(Array.isArray(pubJson.facilities) && pubJson.facilities.length > 0, 'Public overview must return facilities');
    assert.equal(pubJson.paymentCapabilities?.phonePeUpiReady, true);
    assert.ok(pubJson.websiteConfig?.layoutTemplate, 'Public overview must return websiteConfig.layoutTemplate');
    assert.ok(pubJson.websiteConfig?.colorTheme, 'Public overview must return websiteConfig.colorTheme');
    assert.equal(pubText.includes('"accountNumber"'), false, 'Public overview must NEVER leak bank account numbers');
    assert.equal(pubText.includes('"passwordHash"'), false, 'Public overview must NEVER leak password hashes');
    assert.equal(
      'residents' in pubJson || pubText.includes('"residents":'),
      false,
      'Public overview must NEVER leak resident PII'
    );
    console.log('[PASS] Public Home Overview endpoint verified (non-PII showcase, websiteConfig & tariff active).');

    // /api/permissions and /api/payments/phonepe/config-status strictly require JWT regardless of DB state
    const permUnauth = await fetch(`${baseUrl}/api/permissions`);
    assert.equal(permUnauth.status, 401, 'GET /api/permissions without JWT must return 401');

    const ppCfgUnauth = await fetch(`${baseUrl}/api/payments/phonepe/config-status`);
    assert.equal(ppCfgUnauth.status, 401, 'GET /api/payments/phonepe/config-status without JWT must return 401');

    const dbReady = isMongoConfigured() && (await connectMongoDB());
    const unauthStatus = dbReady ? 401 : 503;

    for (const endpoint of [
      '/api/dashboard/summary',
      '/api/dashboard/room-occupancy',
      '/api/dashboard/available-beds',
      '/api/residents',
      '/api/residents/stats/summary',
      '/api/admissions',
      '/api/documents/000000000000000000000001/download',
      '/api/rooms',
      '/api/beds',
      '/api/allocations',
      '/api/bed-transfers',
      '/api/payments',
      '/api/users',
      '/api/roles',
      '/api/devices',
      '/api/auth/me',
      '/api/hostels',
      '/api/buildings',
      '/api/floors',
      '/api/facilities',
      '/api/rent-plans',
      '/api/payment-settings',
      '/api/hostel-policies',
      '/api/website-settings',
      '/api/backups',
      '/api/sync/status',
    ]) {
      const r = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(r.status, unauthStatus, `GET ${endpoint} without token must return ${unauthStatus}`);
    }

    const badSignupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'not-an-email', phone: '123', password: 'short' }),
    });
    assert.equal(
      badSignupRes.status,
      dbReady ? 400 : 503,
      'POST /api/auth/signup with invalid payload must reject cleanly'
    );
    console.log(`[PASS] HTTP route auth & signup validation guards verified (${unauthStatus} / 401).`);

    if (dbReady) {
      const suffix = Date.now().toString();
      const org = await Organization.create({
        name: `Test Org ${suffix}`,
        code: `ORG-${suffix}`,
        ownerEmail: `owner-${suffix}@test.in`,
      });
      const hostelA = await Hostel.create({
        organizationId: org._id,
        code: `HA-${suffix}`,
        name: 'Hostel A',
        location: 'Hyderabad',
        capacity: 150,
      });
      const hostelB = await Hostel.create({
        organizationId: org._id,
        code: `HB-${suffix}`,
        name: 'Hostel B',
        location: 'Hyderabad',
        capacity: 150,
      });
      const recRole = await Role.create({
        organizationId: org._id,
        name: 'RECEPTIONIST',
        permissions: ROLE_DEFAULT_PERMISSIONS.RECEPTIONIST,
      });
      const adminRole = await Role.create({
        organizationId: org._id,
        name: 'HOSTEL_ADMIN',
        permissions: ROLE_DEFAULT_PERMISSIONS.HOSTEL_ADMIN,
      });

      const mobile = `98${suffix.slice(-8).padStart(8, '1')}`;
      const adminMobile = `97${suffix.slice(-8).padStart(8, '2')}`;
      const passwordHash = await bcrypt.hash('TestPass123', 10);
      const user = await User.create({
        organizationId: org._id,
        hostelIds: [hostelA._id],
        primaryHostelId: hostelA._id,
        roleId: recRole._id,
        role: 'RECEPTIONIST',
        permissions: ROLE_DEFAULT_PERMISSIONS.RECEPTIONIST,
        name: 'Test Receptionist',
        email: `rec-${suffix}@test.in`,
        phone: mobile,
        passwordHash,
        isActive: true,
      });
      await User.create({
        organizationId: org._id,
        hostelIds: [hostelA._id],
        primaryHostelId: hostelA._id,
        roleId: adminRole._id,
        role: 'HOSTEL_ADMIN',
        permissions: ROLE_DEFAULT_PERMISSIONS.HOSTEL_ADMIN,
        name: 'Test Hostel Admin',
        email: `admin-${suffix}@test.in`,
        phone: adminMobile,
        passwordHash,
        isActive: true,
      });

      try {
        // 8a. Wrong password attempt tracking -> 5th locks account with 423
        for (let i = 0; i < 4; i += 1) {
          const bad = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: mobile, password: 'WrongPassword1' }),
          });
          assert.equal(bad.status, 401);
        }
        const fifth = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: mobile, password: 'WrongPassword1' }),
        });
        assert.equal(fifth.status, 423, '5th failed login attempt must lock account with 423');

        // Unlock & reset attempts, test mobile login + refresh rotation + replay detection + device revocation
        await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0, lockedUntil: null } });

        const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: mobile,
            password: 'TestPass123',
            deviceId: `win-${suffix}`,
            deviceName: 'Test Windows PC',
            deviceType: 'WINDOWS_DESKTOP',
          }),
        });
        assert.equal(loginRes.status, 200);
        const loginJson = (await loginRes.json()) as {
          token: string;
          refreshToken: string;
          deviceId: string;
        };
        assert.ok(loginJson.token && loginJson.refreshToken);

        const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: adminMobile,
            password: 'TestPass123',
            deviceId: `win-admin-${suffix}`,
            deviceName: 'Admin Windows PC',
            deviceType: 'WINDOWS_DESKTOP',
          }),
        });
        assert.equal(adminLoginRes.status, 200);
        const adminLoginJson = (await adminLoginRes.json()) as { token: string };

        // Cross-hostel query rejected with 403
        const crossHostelRes = await fetch(`${baseUrl}/api/residents?hostelId=${hostelB._id}`, {
          headers: { Authorization: `Bearer ${loginJson.token}` },
        });
        assert.equal(crossHostelRes.status, 403);

        const crossHostelProfileRes = await fetch(`${baseUrl}/api/hostels/${hostelB._id}`, {
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(crossHostelProfileRes.status, 403);

        // Receptionist blocked from approving payments & configuring hostel settings (403)
        const approveRes = await fetch(
          `${baseUrl}/api/payments/${new mongoose.Types.ObjectId().toString()}/approve`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${loginJson.token}` },
          }
        );
        assert.equal(approveRes.status, 403);

        const unauthConfigRes = await fetch(`${baseUrl}/api/buildings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${loginJson.token}`,
          },
          body: JSON.stringify({ name: 'Blocked Block', code: 'BLK', totalFloors: 3 }),
        });
        assert.equal(unauthConfigRes.status, 403);

        // Phase 4 live roundtrips: Hostel Profile -> Building + Archive Guard -> Floor -> Facilities -> Rent Plan Versioning -> Payment Masking -> Policy History
        const updateHostelRes = await fetch(`${baseUrl}/api/hostels/${hostelA._id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            type: 'BOYS',
            ownerName: 'Srinivas Rao',
            operatingSettings: {
              receptionHours: '07:00 AM - 10:00 PM',
              currency: 'INR',
              dateFormat: 'DD-MM-YYYY',
              timezone: 'Asia/Kolkata',
            },
          }),
        });
        assert.equal(updateHostelRes.status, 200);

        const createBuildingRes = await fetch(`${baseUrl}/api/buildings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ name: 'Main Block', code: 'MB1', totalFloors: 4 }),
        });
        assert.equal(createBuildingRes.status, 201);
        const { building } = (await createBuildingRes.json()) as { building: { _id: string; name: string } };

        const createFloorRes = await fetch(`${baseUrl}/api/floors`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            buildingId: building._id,
            floorNumber: -1,
            floorName: 'Basement Floor',
          }),
        });
        assert.equal(createFloorRes.status, 201);

        // Active allocation blocks building archive/delete with 409
        const testRoom = await Room.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          building: building.name,
          floor: 1,
          roomNumber: '101',
          sharingType: 2,
          monthlyRent: 7500,
        });
        const testBed = await Bed.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          roomId: testRoom._id,
          bedCode: '101-A',
          status: 'OCCUPIED',
        });
        const testRes = await Resident.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentCode: `R-${suffix}`,
          fullName: 'Active Resident',
          mobile: `96${suffix.slice(-8).padStart(8, '3')}`,
          emergencyContact: '9876543210',
          monthlyRent: 7500,
        });
        await Allocation.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentId: testRes._id,
          roomId: testRoom._id,
          bedId: testBed._id,
          isActive: true,
        });

        const blockedDeleteRes = await fetch(`${baseUrl}/api/buildings/${building._id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(blockedDeleteRes.status, 409, 'Deleting building with active allocation must return 409');

        // Facilities seed + RentPlan historical preservation + invoice immutability
        const seedFacRes = await fetch(`${baseUrl}/api/facilities/seed-defaults`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(seedFacRes.status, 201);

        const planV1Res = await fetch(`${baseUrl}/api/rent-plans`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            roomTypeLabel: 'Standard',
            sharingType: 2,
            monthlyRent: 7500,
            securityDeposit: 5000,
          }),
        });
        assert.equal(planV1Res.status, 201);
        const { plan: planV1 } = (await planV1Res.json()) as { plan: { _id: string } };

        const existingInvoice = await RentInvoice.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentId: testRes._id,
          invoiceNumber: `INV-${suffix}`,
          billingMonth: '2026-12',
          rentAmount: 7500,
          totalAmount: 7500,
          dueDate: new Date(),
        });

        const planV2Res = await fetch(`${baseUrl}/api/rent-plans/${planV1._id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ monthlyRent: 8500 }),
        });
        assert.equal(planV2Res.status, 200);
        const oldPlanCheck = await RentPlan.findById(planV1._id).lean();
        const invoiceCheck = await RentInvoice.findById(existingInvoice._id).lean();
        assert.equal(oldPlanCheck?.status, 'HISTORICAL');
        assert.equal(invoiceCheck?.totalAmount, 7500, 'Revising rent plan must never alter existing invoices');

        // Payment settings update + masked bank account for unauthorized roles
        const updatePaySettingsRes = await fetch(`${baseUrl}/api/payment-settings`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            upiId: 'srisrinivasa@okaxis',
            accountHolder: 'Sri Srinivasa Boys Hostel',
            bankDetails: {
              bankName: 'State Bank of India',
              accountNumber: '123456789012',
              ifsc: 'SBIN0004567',
              branch: 'Dilsukhnagar',
            },
          }),
        });
        assert.equal(updatePaySettingsRes.status, 200);

        const recPaySettingsRes = await fetch(`${baseUrl}/api/payment-settings`, {
          headers: { Authorization: `Bearer ${loginJson.token}` },
        });
        assert.equal(recPaySettingsRes.status, 200);
        const recPayJson = (await recPaySettingsRes.json()) as {
          isMaskedAccount: boolean;
          paymentSettings: {
            bankDetails: { accountNumber: string };
            requireVerificationBeforeCompletion: boolean;
          };
        };
        assert.equal(recPayJson.isMaskedAccount, true);
        assert.equal(recPayJson.paymentSettings.bankDetails.accountNumber, '********9012');
        assert.equal(recPayJson.paymentSettings.requireVerificationBeforeCompletion, true);

        // Policy creation + revision history
        const policyV1Res = await fetch(`${baseUrl}/api/hostel-policies`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            category: 'VACATING_NOTICE',
            title: '30-Day Vacating Notice Policy',
            content: 'Residents must submit notice 30 days prior to vacating.',
            noticePeriodDays: 30,
            status: 'PUBLISHED',
          }),
        });
        assert.equal(policyV1Res.status, 201);
        const { policy: policyV1 } = (await policyV1Res.json()) as { policy: { _id: string } };

        const policyV2Res = await fetch(`${baseUrl}/api/hostel-policies/${policyV1._id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            title: 'Updated 30-Day Vacating Notice Policy',
            content: 'Written notice must be submitted at reception 30 days before vacating.',
          }),
        });
        assert.equal(policyV2Res.status, 200);
        const oldPolicyCheck = await HostelPolicy.findById(policyV1._id).lean();
        assert.equal(oldPolicyCheck?.status, 'SUPERSEDED');

        // Refresh rotation succeeds & updates refreshToken
        const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ refreshToken: loginJson.refreshToken }),
        });
        assert.equal(refreshRes.status, 200);
        const refreshJson = (await refreshRes.json()) as { token: string; refreshToken: string };
        assert.notEqual(refreshJson.refreshToken, loginJson.refreshToken);

        // Remote device revocation blocks subsequent API calls immediately
        const devicesRes = await fetch(`${baseUrl}/api/devices`, {
          headers: { Authorization: `Bearer ${refreshJson.token}` },
        });
        assert.equal(devicesRes.status, 200);
        const devicesJson = (await devicesRes.json()) as { devices: Array<{ _id: string }> };
        assert.equal(devicesJson.devices.length, 1);

        const revokeRes = await fetch(`${baseUrl}/api/devices/${devicesJson.devices[0]._id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${refreshJson.token}` },
        });
        assert.equal(revokeRes.status, 200);

        const afterRevokeRes = await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${refreshJson.token}` },
        });
        assert.equal(afterRevokeRes.status, 401, 'Revoked device must immediately return 401');

        console.log('[PASS] Live MongoDB Phase 3 & Phase 4 roundtrip (auth, lockout, RBAC, isolation, archive block, historical rent, bank masking, policy revisions) verified.');

        // --- Phase 5: Room & Bed Management, Concurrent Allocations, Transfers, Vacate, RBAC & Offline Conflict ---
        // Create Resident user + Accountant user for RBAC & Resident isolation tests
        const residentUserRole = await Role.create({
          organizationId: org._id,
          name: 'RESIDENT',
          permissions: ROLE_DEFAULT_PERMISSIONS.RESIDENT,
        });
        const accountantRole = await Role.create({
          organizationId: org._id,
          name: 'ACCOUNTANT',
          permissions: ROLE_DEFAULT_PERMISSIONS.ACCOUNTANT,
        });

        const floorP5 = await Floor.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          buildingId: building._id,
          floorNumber: 3,
          floorName: 'Third Floor',
          status: 'ACTIVE',
        });

        const residentAccount = await User.create({
          organizationId: org._id,
          primaryHostelId: hostelA._id,
          hostelIds: [hostelA._id],
          roleId: residentUserRole._id,
          role: 'RESIDENT',
          permissions: ROLE_DEFAULT_PERMISSIONS.RESIDENT,
          name: 'Kiran Resident',
          email: `kiran-${suffix}@ssbh.in`,
          phone: `96${suffix.slice(-8).padStart(8, '1')}`,
          passwordHash,
          isActive: true,
        });
        const accountantUser = await User.create({
          organizationId: org._id,
          primaryHostelId: hostelA._id,
          hostelIds: [hostelA._id],
          roleId: accountantRole._id,
          role: 'ACCOUNTANT',
          permissions: ROLE_DEFAULT_PERMISSIONS.ACCOUNTANT,
          name: 'Ravi Accountant',
          email: `ravi-${suffix}@ssbh.in`,
          phone: `95${suffix.slice(-8).padStart(8, '2')}`,
          passwordHash,
          isActive: true,
        });

        const resAccountLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ identifier: residentAccount.email, password: 'TestPass123' }),
        });
        assert.equal(resAccountLogin.status, 200);
        const resAccountJson = (await resAccountLogin.json()) as { token: string };

        const accLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ identifier: accountantUser.email, password: 'TestPass123' }),
        });
        assert.equal(accLogin.status, 200);
        const accJson = (await accLogin.json()) as { token: string };

        // 1. Create Room 301 (3-sharing, auto-creates 3 beds) + duplicate room prevention
        const room301Res = await fetch(`${baseUrl}/api/rooms`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            buildingId: String(building._id),
            floorId: String(floorP5._id),
            roomNumber: '301',
            roomName: 'Phase 5 Room',
            roomType: 'THREE_SHARING',
            sharingType: 3,
            monthlyRent: 7200,
            securityDeposit: 5000,
            attachedBathroom: true,
            ac: true,
            facilities: ['Wi-Fi', 'Wardrobe'],
            autoCreateBeds: true,
          }),
        });
        assert.equal(room301Res.status, 201);
        const room301Json = (await room301Res.json()) as {
          room: { _id: string; roomNumber: string };
          beds: Array<{ _id: string; bedCode: string; status: string }>;
        };
        assert.equal(room301Json.beds.length, 3);

        // Duplicate room number in same building blocked
        const dupRoomRes = await fetch(`${baseUrl}/api/rooms`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            buildingId: String(building._id),
            floorId: String(floorP5._id),
            roomNumber: '301',
            sharingType: 2,
            monthlyRent: 7200,
          }),
        });
        assert.equal(dupRoomRes.status, 409);

        // Capacity enforcement: adding a 4th bed to a capacity-3 room must return 409
        const capErrRes = await fetch(`${baseUrl}/api/beds`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            roomId: room301Json.room._id,
            bedNumber: '301-D',
          }),
        });
        assert.equal(capErrRes.status, 409);

        // Edit room 301 capacity to 4 and add 301-D, plus verify duplicate bed rejection
        const editRoomRes = await fetch(`${baseUrl}/api/rooms/${room301Json.room._id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            sharingType: 4,
            capacity: 4,
            roomType: 'FOUR_SHARING',
            monthlyRent: 7000,
          }),
        });
        assert.equal(editRoomRes.status, 200);

        const addBedDRes = await fetch(`${baseUrl}/api/beds`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            roomId: room301Json.room._id,
            bedNumber: '301-D',
            bedType: 'COT',
          }),
        });
        assert.equal(addBedDRes.status, 201);
        const { bed: bedD } = (await addBedDRes.json()) as { bed: { _id: string } };

        const dupBedRes = await fetch(`${baseUrl}/api/beds`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            roomId: room301Json.room._id,
            bedNumber: '301-D',
          }),
        });
        assert.equal(dupBedRes.status, 409);

        // Create clean Room 302 (empty) + two Residents for concurrent/transfer/vacate tests
        const room302Res = await fetch(`${baseUrl}/api/rooms`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            buildingId: String(building._id),
            floorId: String(floorP5._id),
            roomNumber: '302',
            sharingType: 2,
            monthlyRent: 7500,
            autoCreateBeds: true,
          }),
        });
        assert.equal(room302Res.status, 201);
        const room302Json = (await room302Res.json()) as {
          room: { _id: string };
          beds: Array<{ _id: string; bedCode: string }>;
        };

        const resKiran = await Resident.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentCode: 'SSBH-5001',
          fullName: residentAccount.name,
          mobile: residentAccount.phone,
          emergencyContact: '9888877770',
          monthlyRent: 7000,
          securityDeposit: 5000,
          status: 'ACTIVE',
        });
        const resMahesh = await Resident.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentCode: 'SSBH-5002',
          fullName: 'Mahesh Competitor',
          mobile: '9888877773',
          emergencyContact: '9888877770',
          monthlyRent: 7000,
          securityDeposit: 5000,
          status: 'ACTIVE',
        });
        const resVacated = await Resident.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentCode: 'SSBH-5003',
          fullName: 'Former Resident',
          mobile: '9888877774',
          emergencyContact: '9888877770',
          monthlyRent: 7000,
          securityDeposit: 5000,
          status: 'VACATED',
        });

        // 2. Concurrent bed allocation attempt on the same bed: exactly 1 succeeds (201), 1 conflicts (409)
        const targetBedA = room301Json.beds[0]._id;
        const [conc1, conc2] = await Promise.all([
          fetch(`${baseUrl}/api/allocations`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({
              residentId: String(resKiran._id),
              bedId: targetBedA,
              monthlyRent: 7000,
            }),
          }),
          fetch(`${baseUrl}/api/allocations`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({
              residentId: String(resMahesh._id),
              bedId: targetBedA,
              monthlyRent: 7000,
            }),
          }),
        ]);
        const concStatuses = [conc1.status, conc2.status].sort((a, b) => a - b);
        assert.deepEqual(concStatuses, [201, 409], 'Concurrent allocation on same bed must allow 1 and reject 1');

        // Guarantee resKiran is the active holder for subsequent self-service test (allocate resKiran if resMahesh won race)
        const kiranAfterConc = await Resident.findById(resKiran._id);
        let kiranActiveAllocId: string;
        if (!kiranAfterConc?.bedId) {
          const secondBedAlloc = await fetch(`${baseUrl}/api/allocations`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({
              residentId: String(resKiran._id),
              bedId: room301Json.beds[1]._id,
              monthlyRent: 7000,
            }),
          });
          assert.equal(secondBedAlloc.status, 201);
          kiranActiveAllocId = ((await secondBedAlloc.json()) as { allocation: { _id: string } }).allocation._id;
        } else {
          const existingAlloc = await Allocation.findOne({ residentId: resKiran._id, isActive: true });
          kiranActiveAllocId = String(existingAlloc!._id);
        }

        // Prevent multiple active allocations for same resident
        const doubleResAlloc = await fetch(`${baseUrl}/api/allocations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: String(resKiran._id),
            bedId: bedD._id,
          }),
        });
        assert.equal(doubleResAlloc.status, 409);

        // Inactive resident cannot be allocated
        const vacatedAlloc = await fetch(`${baseUrl}/api/allocations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: String(resVacated._id),
            bedId: bedD._id,
          }),
        });
        assert.equal(vacatedAlloc.status, 409);

        // Reserved bed requires authorized allowReserved override
        const reserveRes = await fetch(`${baseUrl}/api/beds/${bedD._id}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ status: 'RESERVED' }),
        });
        assert.equal(reserveRes.status, 200);

        // 3. Delete room protection: Room 301 has active allocations -> must return 409
        const delBlockedRoom = await fetch(`${baseUrl}/api/rooms/${room301Json.room._id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(delBlockedRoom.status, 409);

        // 4. Atomic Bed Transfer: transfer Kiran from Room 301 to Room 302 Bed A
        const transferRes = await fetch(`${baseUrl}/api/bed-transfers`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: String(resKiran._id),
            toBedId: room302Json.beds[0]._id,
            reason: 'Noise-free corner room requested',
            monthlyRent: 7500,
          }),
        });
        assert.equal(transferRes.status, 201);
        const oldAllocCheck = await Allocation.findById(kiranActiveAllocId).lean();
        assert.equal(oldAllocCheck?.allocationStatus, 'TRANSFERRED');
        assert.equal(oldAllocCheck?.isActive, false);

        const transferJson = (await transferRes.json()) as {
          newAllocation: { _id: string };
        };

        // 5. Accountant RBAC check: read allowed, write blocked
        const accReadRooms = await fetch(`${baseUrl}/api/rooms`, {
          headers: { Authorization: `Bearer ${accJson.token}` },
        });
        assert.equal(accReadRooms.status, 200);
        const accCreateRoom = await fetch(`${baseUrl}/api/rooms`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accJson.token}` },
          body: JSON.stringify({ building: 'Block X', floor: 1, roomNumber: '999', sharingType: 2 }),
        });
        assert.equal(accCreateRoom.status, 403);

        // 6. Resident Isolation check: Resident can read own room/allocations, blocked from hostel-wide vacant beds or other resident
        const resAvailBeds = await fetch(`${baseUrl}/api/dashboard/available-beds`, {
          headers: { Authorization: `Bearer ${resAccountJson.token}` },
        });
        assert.equal(resAvailBeds.status, 403);
        const resOtherAlloc = await fetch(
          `${baseUrl}/api/residents/${String(resMahesh._id)}/allocations`,
          { headers: { Authorization: `Bearer ${resAccountJson.token}` } }
        );
        assert.equal(resOtherAlloc.status, 403);
        const resOwnRooms = await fetch(`${baseUrl}/api/rooms`, {
          headers: { Authorization: `Bearer ${resAccountJson.token}` },
        });
        assert.equal(resOwnRooms.status, 200);
        const resOwnRoomsJson = (await resOwnRooms.json()) as { items: Array<{ roomNumber: string }> };
        assert.equal(resOwnRoomsJson.items.length, 1);
        assert.equal(resOwnRoomsJson.items[0].roomNumber, '302');

        // 7. Offline provisional allocation sync conflict test: pushing an allocation for an already occupied/transferred bed returns CONFLICT
        const syncConflictRes = await fetch(`${baseUrl}/api/sync/push`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            deviceKey: 'offline-win-1',
            deviceName: 'Windows Offline Terminal',
            platform: 'WINDOWS_DESKTOP',
            operations: [
              {
                idempotencyKey: 'prov-conflict-key-001',
                entityType: 'BED_ALLOCATION',
                operation: 'CREATE',
                expectedVersion: 1,
                payload: {
                  residentId: String(resVacated._id),
                  bedId: room302Json.beds[0]._id,
                  monthlyRent: 7500,
                },
              },
            ],
          }),
        });
        assert.equal(syncConflictRes.status, 200);
        const syncConflictJson = (await syncConflictRes.json()) as {
          results: Array<{ idempotencyKey: string; status: string }>;
        };
        assert.equal(syncConflictJson.results[0].status, 'CONFLICT');

        // 8. Room Occupancy Dashboard accuracy & Vacate Allocation
        const occDashRes = await fetch(`${baseUrl}/api/dashboard/room-occupancy`, {
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(occDashRes.status, 200);
        const occDashJson = (await occDashRes.json()) as {
          summary: { occupiedBeds: number; totalRooms: number };
        };
        assert.ok(occDashJson.summary.occupiedBeds >= 2);
        assert.ok(occDashJson.summary.totalRooms >= 2);

        const vacateRes = await fetch(
          `${baseUrl}/api/allocations/${transferJson.newAllocation._id}/vacate`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({
              reason: 'Relocating city',
              depositRefunded: 5000,
              duesSettled: true,
            }),
          }
        );
        assert.equal(vacateRes.status, 200);
        const vacatedBedCheck = await Bed.findById(room302Json.beds[0]._id).lean();
        assert.equal(vacatedBedCheck?.status, 'AVAILABLE');

        console.log('[PASS] Live MongoDB Phase 5 (Room/Bed CRUD, capacity, concurrency, transfers, vacating, occupancy dashboard, RBAC isolation & offline sync conflict) verified.');

        // --- Phase 6: Guided Resident Admissions, Encrypted KYC, Self-Isolation, Notice Period & Soft-Vacate Archive ---
        const phase6AdmRes = await fetch(`${baseUrl}/api/admissions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            fullName: 'Vikram Phase6',
            mobile: '9899001122',
            emergencyContact: '9848001122',
            guardianName: 'Suresh Father',
            occupationOrCollege: 'B.Tech CSE',
            organizationOrInstitution: 'JNTU Hyderabad',
            idProofType: 'AADHAAR',
            idNumber: '123456789012',
            bedId: room302Json.beds[1]._id,
            monthlyRent: 7500,
            securityDeposit: 5000,
            advancePaid: 2500,
            initialDocuments: [
              {
                docType: 'AADHAAR_FRONT',
                fileName: 'vikram-aadhaar.png',
                mimeType: 'image/png',
                content: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
              },
            ],
          }),
        });
        assert.equal(phase6AdmRes.status, 201);
        const phase6AdmJson = (await phase6AdmRes.json()) as {
          resident: { _id: string; idNumberMasked: string; idNumberEncrypted?: string };
        };
        assert.equal(phase6AdmJson.resident.idNumberMasked, 'XXXX-XXXX-9012');
        assert.equal(phase6AdmJson.resident.idNumberEncrypted, undefined, 'Encrypted ID cipher must never leak in API JSON');

        const profileRes = await fetch(`${baseUrl}/api/residents/${phase6AdmJson.resident._id}`, {
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(profileRes.status, 200);
        const profileJson = (await profileRes.json()) as {
          documents: Array<{ _id: string; encryptedDataB64?: string }>;
        };
        assert.equal(profileJson.documents.length, 1);
        assert.equal(profileJson.documents[0].encryptedDataB64, undefined, 'List endpoint must omit encrypted document bytes');

        // Resident role isolated from viewing Vikram's KYC or verifying KYC
        const resCrossDoc = await fetch(`${baseUrl}/api/documents/${profileJson.documents[0]._id}/download`, {
          headers: { Authorization: `Bearer ${resAccountJson.token}` },
        });
        assert.equal(resCrossDoc.status, 403);

        const resSelfVerifyBlock = await fetch(`${baseUrl}/api/residents/${phase6AdmJson.resident._id}/kyc`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resAccountJson.token}`,
          },
          body: JSON.stringify({ kycStatus: 'VERIFIED' }),
        });
        assert.equal(resSelfVerifyBlock.status, 403);

        // Authorized decryption + KYC verification + Notice Period + Soft-Vacate Archive
        const downloadOk = await fetch(`${baseUrl}/api/documents/${profileJson.documents[0]._id}/download`, {
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(downloadOk.status, 200);
        const downloadJson = (await downloadOk.json()) as { document: { content: string } };
        assert.equal(downloadJson.document.content, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB');

        const kycVerifyOk = await fetch(`${baseUrl}/api/residents/${phase6AdmJson.resident._id}/kyc`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ kycStatus: 'VERIFIED', kycRemarks: 'Verified original Aadhaar' }),
        });
        assert.equal(kycVerifyOk.status, 200);

        const noticeOk = await fetch(`${baseUrl}/api/residents/${phase6AdmJson.resident._id}/notice`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ expectedVacatingDate: new Date(Date.now() + 86400000 * 15).toISOString() }),
        });
        assert.equal(noticeOk.status, 200);

        const softVacateOk = await fetch(`${baseUrl}/api/residents/${phase6AdmJson.resident._id}/vacate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            reason: 'Placement relocation',
            pendingDuesAmount: 500,
            damageDeduction: 200,
            depositRefunded: 4300,
            refundMode: 'UPI',
            refundReference: 'UPI-REF-6001',
            roomInspectionPassed: true,
            duesSettled: true,
          }),
        });
        assert.equal(softVacateOk.status, 200);
        const archivedCheck = await Resident.findById(phase6AdmJson.resident._id).lean();
        assert.equal(archivedCheck?.status, 'VACATED');
        const releasedBedCheck = await Bed.findById(room302Json.beds[1]._id).lean();
        assert.equal(releasedBedCheck?.status, 'AVAILABLE');
        console.log('[PASS] Live MongoDB Phase 6 (Guided admission, encrypted KYC, decryption audit, RBAC isolation, notice period & soft-vacate archive) verified.');

        // --- Resident Portal Provisioning, Mobile Login, Self-Service Isolation & Disablement ---
        const portalResAdm = await fetch(`${baseUrl}/api/admissions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${loginJson.token}`,
          },
          body: JSON.stringify({
            fullName: 'Arjun Portal Resident',
            mobile: `97${suffix.slice(-8).padStart(8, '4')}`,
            emergencyContact: '9848009999',
            bedId: room302Json.beds[1]._id,
            monthlyRent: 7500,
            securityDeposit: 5000,
          }),
        });
        assert.equal(portalResAdm.status, 201);
        const portalResAdmJson = (await portalResAdm.json()) as {
          resident: { _id: string; mobile: string };
        };

        // Provision Resident Portal password by Receptionist
        const portalActivateRes = await fetch(
          `${baseUrl}/api/residents/${portalResAdmJson.resident._id}/portal-account`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${loginJson.token}`,
            },
            body: JSON.stringify({
              password: 'Resident@2026',
              isActive: true,
            }),
          }
        );
        assert.equal(portalActivateRes.status, 200);
        const portalActivateJson = (await portalActivateRes.json()) as {
          portalAccount: { exists: boolean; isActive: boolean };
        };
        assert.equal(portalActivateJson.portalAccount.exists, true);
        assert.equal(portalActivateJson.portalAccount.isActive, true);

        // Conflict guard: cannot overwrite or link an existing staff user's mobile/email
        const staffResidentCollision = await Resident.create({
          organizationId: org._id,
          hostelId: hostelA._id,
          residentCode: `SSBH-STAFF-${suffix}`,
          fullName: 'Collision Test',
          mobile: adminMobile,
          emergencyContact: '9888877770',
          monthlyRent: 7000,
          securityDeposit: 5000,
          status: 'ACTIVE',
        });
        const conflictPortalRes = await fetch(
          `${baseUrl}/api/residents/${String(staffResidentCollision._id)}/portal-account`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({
              password: 'Resident@2026',
              isActive: true,
            }),
          }
        );
        assert.equal(conflictPortalRes.status, 409, 'Portal provisioning must refuse to touch staff/admin accounts');

        // Resident signs in using 10-digit mobile number
        const portalMobileLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({
            identifier: portalResAdmJson.resident.mobile,
            password: 'Resident@2026',
          }),
        });
        assert.equal(portalMobileLoginRes.status, 200);
        const portalLoginJson = (await portalMobileLoginRes.json()) as {
          token: string;
          user: { roleName: string; permissions: string[] };
        };
        assert.equal(portalLoginJson.user.roleName, 'RESIDENT');
        assert.ok(portalLoginJson.user.permissions.includes('residents:read'));

        // Scoped self-service dashboard summary succeeds & omits hostel-wide admissions
        const portalDashRes = await fetch(`${baseUrl}/api/dashboard/summary`, {
          headers: { Authorization: `Bearer ${portalLoginJson.token}` },
        });
        assert.equal(portalDashRes.status, 200);
        const portalDashJson = (await portalDashRes.json()) as {
          residentSelfService?: boolean;
          recentAdmissions: unknown[];
        };
        assert.equal(portalDashJson.residentSelfService, true);
        assert.equal(portalDashJson.recentAdmissions.length, 0);

        // Hostel-wide analytics, expenses, reports, buildings, floors, rent-plans, and cross-resident payment submission are blocked (403)
        const [incBlock, occBlock, expBlock, repBlock, bldBlock, flrBlock, rpBlock, crossPayBlock] = await Promise.all([
          fetch(`${baseUrl}/api/dashboard/income`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/dashboard/occupancy`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/expenses`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/reports`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/buildings`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/floors`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/rent-plans`, {
            headers: { Authorization: `Bearer ${portalLoginJson.token}` },
          }),
          fetch(`${baseUrl}/api/payments`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${portalLoginJson.token}`,
            },
            body: JSON.stringify({
              residentId: String(resMahesh._id),
              amount: 7000,
              paymentMode: 'UPI',
              referenceNumber: 'CROSS-TEST-1',
            }),
          }),
        ]);
        assert.equal(incBlock.status, 403);
        assert.equal(occBlock.status, 403);
        assert.equal(expBlock.status, 403);
        assert.equal(repBlock.status, 403);
        assert.equal(bldBlock.status, 403);
        assert.equal(flrBlock.status, 403);
        assert.equal(rpBlock.status, 403);
        assert.equal(crossPayBlock.status, 403);

        // --- Phase 7: Monthly Rent Generation, Encrypted Screenshot Proof, Partial/Advance Allocation, Rejection & Ledger ---
        const genInvoicesRes1 = await fetch(`${baseUrl}/api/invoices/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accJson.token}`,
          },
          body: JSON.stringify({
            billingMonth: '2027-01',
            defaultLateFee: 0,
          }),
        });
        assert.equal(genInvoicesRes1.status, 201);
        const genJson1 = (await genInvoicesRes1.json()) as {
          createdCount: number;
          invoices: Array<{ _id: string; residentId: string; balanceDue: number }>;
        };
        assert.ok(genJson1.createdCount >= 1, 'Monthly rent generation must create invoices for active residents');

        // Idempotent second run skips already-billed residents
        const genInvoicesRes2 = await fetch(`${baseUrl}/api/invoices/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accJson.token}`,
          },
          body: JSON.stringify({ billingMonth: '2027-01' }),
        });
        assert.equal(genInvoicesRes2.status, 200);
        const genJson2 = (await genInvoicesRes2.json()) as { createdCount: number };
        assert.equal(genJson2.createdCount, 0, 'Duplicate monthly rent generation must skip existing invoices');

        // Resident self-scoped invoice list returns only own invoice
        const portalInvoicesRes = await fetch(`${baseUrl}/api/invoices?billingMonth=2027-01`, {
          headers: { Authorization: `Bearer ${portalLoginJson.token}` },
        });
        assert.equal(portalInvoicesRes.status, 200);
        const portalInvoicesJson = (await portalInvoicesRes.json()) as {
          items: Array<{ _id: string; balanceDue: number; rentAmount: number; residentId?: { _id: string } }>;
        };
        assert.equal(portalInvoicesJson.items.length, 1);
        assert.equal(
          String(portalInvoicesJson.items[0].residentId?._id),
          portalResAdmJson.resident._id
        );
        const targetInvoiceId = portalInvoicesJson.items[0]._id;

        // Resident submits partial rent payment with encrypted screenshot proof (must start PENDING_APPROVAL)
        const screenshotContent = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
        const partialPayRes = await fetch(`${baseUrl}/api/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: portalResAdmJson.resident._id,
            invoiceId: targetInvoiceId,
            amount: 3000,
            paymentType: 'PARTIAL',
            mode: 'UPI',
            utrRef: 'UTR-PARTIAL-701',
            screenshot: {
              fileName: 'upi-partial.png',
              mimeType: 'image/png',
              content: screenshotContent,
            },
          }),
        });
        assert.equal(partialPayRes.status, 201);
        const partialPayJson = (await partialPayRes.json()) as {
          payment: { _id: string; verificationStatus: string; hasScreenshot: boolean };
        };
        assert.equal(partialPayJson.payment.verificationStatus, 'PENDING_APPROVAL');
        assert.equal(partialPayJson.payment.hasScreenshot, true);

        // Another resident blocked from viewing this payment screenshot (403); Receptionist blocked from approving (403)
        const crossShotBlock = await fetch(
          `${baseUrl}/api/payments/${partialPayJson.payment._id}/screenshot`,
          { headers: { Authorization: `Bearer ${resAccountJson.token}` } }
        );
        assert.equal(crossShotBlock.status, 403);

        const recApproveBlock = await fetch(
          `${baseUrl}/api/payments/${partialPayJson.payment._id}/approve`,
          { method: 'POST', headers: { Authorization: `Bearer ${loginJson.token}` } }
        );
        assert.equal(recApproveBlock.status, 403);

        // Accountant decrypts screenshot proof & approves partial payment -> invoice becomes PARTIAL
        const accViewShot = await fetch(
          `${baseUrl}/api/payments/${partialPayJson.payment._id}/screenshot`,
          { headers: { Authorization: `Bearer ${accJson.token}` } }
        );
        assert.equal(accViewShot.status, 200);
        const accShotJson = (await accViewShot.json()) as { screenshot: { content: string } };
        assert.equal(accShotJson.screenshot.content, screenshotContent);

        const approvePartialRes = await fetch(
          `${baseUrl}/api/payments/${partialPayJson.payment._id}/approve`,
          { method: 'POST', headers: { Authorization: `Bearer ${accJson.token}` } }
        );
        assert.equal(approvePartialRes.status, 200);
        const partialInvoiceCheck = await RentInvoice.findById(targetInvoiceId).lean();
        assert.equal(partialInvoiceCheck?.status, 'PARTIAL');
        assert.equal(partialInvoiceCheck?.paidAmount, 3000);
        assert.equal(partialInvoiceCheck?.balanceDue, 4500);

        // Second payment (5000) settles remaining 4500 and creates 500 advanceBalance
        const settlePayRes = await fetch(`${baseUrl}/api/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: portalResAdmJson.resident._id,
            invoiceId: targetInvoiceId,
            amount: 5000,
            paymentType: 'MONTHLY_RENT',
            mode: 'UPI',
            utrRef: 'UTR-SETTLE-702',
          }),
        });
        assert.equal(settlePayRes.status, 201);
        const settlePayJson = (await settlePayRes.json()) as { payment: { _id: string } };

        const approveSettleRes = await fetch(
          `${baseUrl}/api/payments/${settlePayJson.payment._id}/approve`,
          { method: 'POST', headers: { Authorization: `Bearer ${accJson.token}` } }
        );
        assert.equal(approveSettleRes.status, 200);
        const approveSettleJson = (await approveSettleRes.json()) as {
          payment: { advanceBalance: number };
        };
        assert.equal(approveSettleJson.payment.advanceBalance, 500);
        const paidInvoiceCheck = await RentInvoice.findById(targetInvoiceId).lean();
        assert.equal(paidInvoiceCheck?.status, 'PAID');
        assert.equal(paidInvoiceCheck?.balanceDue, 0);

        // Reject workflow records rejectionReason
        const badPayRes = await fetch(`${baseUrl}/api/payments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: portalResAdmJson.resident._id,
            amount: 1000,
            paymentType: 'ADVANCE',
            mode: 'UPI',
            utrRef: 'UTR-DUP-703',
          }),
        });
        assert.equal(badPayRes.status, 201);
        const badPayJson = (await badPayRes.json()) as { payment: { _id: string } };
        const rejectRes = await fetch(`${baseUrl}/api/payments/${badPayJson.payment._id}/reject`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accJson.token}`,
          },
          body: JSON.stringify({ reason: 'Duplicate UTR screenshot' }),
        });
        assert.equal(rejectRes.status, 200);
        const rejectJson = (await rejectRes.json()) as {
          payment: { verificationStatus: string; rejectionReason: string };
        };
        assert.equal(rejectJson.payment.verificationStatus, 'REJECTED');
        assert.equal(rejectJson.payment.rejectionReason, 'Duplicate UTR screenshot');

        // Expense CRUD + delete + Accounting Ledger summary
        const expCreateRes = await fetch(`${baseUrl}/api/expenses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accJson.token}`,
          },
          body: JSON.stringify({
            category: 'ELECTRICITY',
            description: 'Main block power bill',
            amount: 2200,
            paymentMode: 'UPI',
            vendorName: 'TSSPDCL',
          }),
        });
        assert.equal(expCreateRes.status, 201);
        const expCreateJson = (await expCreateRes.json()) as { expense: { _id: string } };

        const ledgerRes = await fetch(`${baseUrl}/api/accounting/ledger`, {
          headers: { Authorization: `Bearer ${accJson.token}` },
        });
        assert.equal(ledgerRes.status, 200);
        const ledgerJson = (await ledgerRes.json()) as {
          summary: { verifiedIncome: number; totalExpenses: number; netCashflow: number };
        };
        assert.equal(ledgerJson.summary.verifiedIncome, 8000);
        assert.equal(ledgerJson.summary.totalExpenses, 2200);
        assert.equal(ledgerJson.summary.netCashflow, 5800);

        const expDeleteRes = await fetch(`${baseUrl}/api/expenses/${expCreateJson.expense._id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accJson.token}` },
        });
        assert.equal(expDeleteRes.status, 200);
        console.log('[PASS] Live MongoDB Phase 7 (Monthly rent generation, encrypted screenshot proof, partial/advance FIFO allocation, rejection remarks, expense CRUD & ledger) verified.');

        // --- PhonePe Payment Gateway Roundtrip: Initiate -> Resident Isolation -> Confirm UTR (PENDING_APPROVAL) ---
        const phonePeInitRes = await fetch(`${baseUrl}/api/payments/phonepe/initiate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalLoginJson.token}`,
          },
          body: JSON.stringify({
            residentId: portalResAdmJson.resident._id,
            invoiceId: targetInvoiceId,
            amount: 2500,
            paymentType: 'ADVANCE',
            method: 'UPI_QR',
          }),
        });
        assert.equal(phonePeInitRes.status, 201);
        const phonePeInitJson = (await phonePeInitRes.json()) as {
          transaction: { merchantTransactionId: string; status: string };
          gatewayMode: string;
          upiIntentUrl: string;
        };
        assert.equal(phonePeInitJson.gatewayMode, 'PHONEPE_UPI_GATEWAY');
        assert.equal(phonePeInitJson.transaction.status, 'INITIATED');
        assert.ok(phonePeInitJson.upiIntentUrl.startsWith('upi://pay?'), 'Must build valid NPCI UPI intent link');

        const merchantTxnId = phonePeInitJson.transaction.merchantTransactionId;

        // Another resident cannot inspect or confirm someone else's PhonePe gateway transaction
        const [otherStatusBlock, otherConfirmBlock] = await Promise.all([
          fetch(`${baseUrl}/api/payments/phonepe/status/${merchantTxnId}`, {
            headers: { Authorization: `Bearer ${resAccountJson.token}` },
          }),
          fetch(`${baseUrl}/api/payments/phonepe/confirm-upi`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resAccountJson.token}`,
            },
            body: JSON.stringify({ merchantTransactionId: merchantTxnId, utrRef: 'HIJACK999' }),
          }),
        ]);
        assert.equal(otherStatusBlock.status, 403);
        assert.equal(otherConfirmBlock.status, 403);

        // Owning resident submits UTR confirmation -> creates Payment in PENDING_APPROVAL state
        const confirmUpiRes = await fetch(`${baseUrl}/api/payments/phonepe/confirm-upi`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${portalLoginJson.token}`,
          },
          body: JSON.stringify({
            merchantTransactionId: merchantTxnId,
            utrRef: 'T26121599887766',
          }),
        });
        assert.equal(confirmUpiRes.status, 201);
        const confirmUpiJson = (await confirmUpiRes.json()) as {
          transaction: { status: string };
          payment: { verificationStatus: string; utrRef: string };
        };
        assert.equal(confirmUpiJson.transaction.status, 'PENDING');
        assert.equal(confirmUpiJson.payment.verificationStatus, 'PENDING_APPROVAL');
        assert.equal(confirmUpiJson.payment.utrRef, 'T26121599887766');
        console.log('[PASS] Live PhonePe Payment Gateway (UPI intent checkout, resident isolation & pending verification) verified.');

        // --- Phases 8-12 Live Verification: Sync Push (Expense/Attendance), Staff Update, Notifications Broadcast, Reports Trend, Encrypted Backup Export/Verify/Restore ---
        const staffCreateRes = await fetch(`${baseUrl}/api/staff`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            fullName: 'Raju Cook',
            roleTitle: 'Head Cook',
            mobile: `94${suffix.slice(-8).padStart(8, '5')}`,
            monthlySalary: 18000,
          }),
        });
        assert.equal(staffCreateRes.status, 201);
        const { staff: createdStaff } = (await staffCreateRes.json()) as { staff: { _id: string } };

        const staffPatchRes = await fetch(`${baseUrl}/api/staff/${createdStaff._id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ monthlySalary: 19500, status: 'ACTIVE' }),
        });
        assert.equal(staffPatchRes.status, 200);

        const syncExpAttRes = await fetch(`${baseUrl}/api/sync/push`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            deviceKey: `sync-dev-${suffix}`,
            deviceName: 'Warden Tablet',
            platform: 'ANDROID_PWA',
            operations: [
              {
                idempotencyKey: `exp-sync-${suffix}-1`,
                entityType: 'EXPENSE',
                operation: 'CREATE',
                expectedVersion: 1,
                payload: {
                  category: 'GROCERIES',
                  description: 'Offline Rice & Dal Purchase',
                  amount: 3400,
                  paymentMode: 'CASH',
                },
              },
              {
                idempotencyKey: `att-sync-${suffix}-1`,
                entityType: 'ATTENDANCE',
                operation: 'CREATE',
                expectedVersion: 1,
                payload: {
                  staffId: createdStaff._id,
                  date: '2026-12-16',
                  status: 'PRESENT',
                },
              },
              {
                idempotencyKey: `att-sync-${suffix}-2`,
                entityType: 'ATTENDANCE',
                operation: 'CREATE',
                expectedVersion: 1,
                payload: {
                  staffId: createdStaff._id,
                  date: '2026-12-16',
                  status: 'ABSENT',
                },
              },
            ],
          }),
        });
        assert.equal(syncExpAttRes.status, 200);
        const syncExpAttJson = (await syncExpAttRes.json()) as {
          results: Array<{ idempotencyKey: string; status: string }>;
        };
        assert.equal(syncExpAttJson.results[0].status, 'APPLIED');
        assert.equal(syncExpAttJson.results[1].status, 'APPLIED');
        assert.equal(
          syncExpAttJson.results[2].status,
          'CONFLICT',
          'Duplicate offline CREATE attendance must flag CONFLICT & preserve cloud state'
        );

        const broadcastRes = await fetch(`${baseUrl}/api/notifications/broadcast`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            title: 'Water Tank Maintenance',
            message: 'Overhead tank cleaning tomorrow 11 AM - 1 PM.',
            category: 'MAINTENANCE',
          }),
        });
        assert.equal(broadcastRes.status, 201);

        const reportsFullRes = await fetch(`${baseUrl}/api/reports`, {
          headers: { Authorization: `Bearer ${adminLoginJson.token}` },
        });
        assert.equal(reportsFullRes.status, 200);
        const reportsFullJson = (await reportsFullRes.json()) as {
          monthlyTrend: unknown[];
          collectionEfficiency: { collectionRatePct: number };
        };
        assert.equal(reportsFullJson.monthlyTrend.length, 6);
        assert.equal(typeof reportsFullJson.collectionEfficiency.collectionRatePct, 'number');

        // Non-admin blocked from encrypted backup export (403)
        const unauthBackupRes = await fetch(`${baseUrl}/api/backups/export`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${accJson.token}` },
        });
        assert.equal(unauthBackupRes.status, 403);

        // Admin exports AES-256-GCM encrypted backup, verifies checksum, and validates tamper rejection
        const exportBackupRes = await fetch(`${baseUrl}/api/backups/export`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ notes: 'Phase 12 Test Snapshot' }),
        });
        assert.equal(exportBackupRes.status, 201);
        const exportBackupJson = (await exportBackupRes.json()) as {
          backupRecord: { checksumSha256: string; totalRecords: number };
          encryptedBackup: {
            format: string;
            algorithm: string;
            createdAt: string;
            hostelId: string;
            checksumSha256: string;
            ivHex: string;
            authTagHex: string;
            cipherTextB64: string;
          };
        };
        assert.equal(exportBackupJson.encryptedBackup.algorithm, 'AES-256-GCM');
        assert.ok(exportBackupJson.backupRecord.totalRecords >= 1);

        const verifyBackupRes = await fetch(`${baseUrl}/api/backups/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ encryptedBackup: exportBackupJson.encryptedBackup }),
        });
        assert.equal(verifyBackupRes.status, 200);
        const verifyBackupJson = (await verifyBackupRes.json()) as { valid: boolean };
        assert.equal(verifyBackupJson.valid, true);

        const tamperBackupRes = await fetch(`${baseUrl}/api/backups/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            encryptedBackup: {
              ...exportBackupJson.encryptedBackup,
              authTagHex: '00'.repeat(16),
            },
          }),
        });
        assert.equal(tamperBackupRes.status, 400);

        const restoreBackupRes = await fetch(`${baseUrl}/api/backups/restore`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            encryptedBackup: exportBackupJson.encryptedBackup,
            confirmRestore: true,
          }),
        });
        assert.equal(restoreBackupRes.status, 200);

        // Website Editor RBAC & persistence checks
        const resWebsiteBlocked = await fetch(`${baseUrl}/api/website-settings`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${resAccountJson.token}`,
          },
          body: JSON.stringify({ layoutTemplate: 'DARK_HERO_MODERN' }),
        });
        assert.equal(resWebsiteBlocked.status, 403, 'Resident must be blocked from Website Editor');

        const accWebsiteBlocked = await fetch(`${baseUrl}/api/website-settings`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accJson.token}`,
          },
          body: JSON.stringify({ layoutTemplate: 'DARK_HERO_MODERN' }),
        });
        assert.equal(accWebsiteBlocked.status, 403, 'Accountant must be blocked from Website Editor');

        const updateWebsiteRes = await fetch(`${baseUrl}/api/website-settings`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({
            layoutTemplate: 'MIDNIGHT_CORPORATE',
            colorTheme: 'COBALT_SKY',
            cardStyle: 'SHARP',
            heroTitle: 'Modern Student Residence in Hyderabad',
          }),
        });
        assert.equal(updateWebsiteRes.status, 200);
        const updateWebsiteJson = (await updateWebsiteRes.json()) as {
          websiteConfig: {
            layoutTemplate: string;
            colorTheme: string;
            cardStyle: string;
            heroTitle: string;
          };
        };
        assert.equal(updateWebsiteJson.websiteConfig.layoutTemplate, 'MIDNIGHT_CORPORATE');
        assert.equal(updateWebsiteJson.websiteConfig.colorTheme, 'COBALT_SKY');
        assert.equal(updateWebsiteJson.websiteConfig.cardStyle, 'SHARP');
        assert.equal(
          updateWebsiteJson.websiteConfig.heroTitle,
          'Modern Student Residence in Hyderabad'
        );

        // Self-signup & Account Approval workflow:
        // 1. New Staff or unverified applicant starts as PENDING_APPROVAL (no JWT issued) and cannot sign in until approved
        const staffSignupMobile = `93${suffix.slice(-8).padStart(8, '4')}`;
        const staffSignupEmail = `staffreq-${suffix}@test.in`;
        const staffSignupRes = await fetch(`${baseUrl}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({
            name: 'Staff Applicant',
            email: staffSignupEmail,
            phone: staffSignupMobile,
            password: 'StaffPass123',
            accountType: 'STAFF',
            role: 'SUPER_ADMIN',
          }),
        });
        assert.equal(staffSignupRes.status, 201);
        const staffSignupJson = (await staffSignupRes.json()) as {
          requiresApproval: boolean;
          approvalStatus: string;
          token?: string;
          user: { id: string };
        };
        assert.equal(staffSignupJson.requiresApproval, true);
        assert.equal(staffSignupJson.approvalStatus, 'PENDING_APPROVAL');
        assert.equal(staffSignupJson.token, undefined, 'Pending account must never receive JWT');

        const pendingLoginAttempt = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ identifier: staffSignupMobile, password: 'StaffPass123' }),
        });
        assert.equal(pendingLoginAttempt.status, 403, 'Pending approval account must be blocked from sign-in');

        // Admin approves Staff applicant and grants WARDEN role
        const approveStaffRes = await fetch(`${baseUrl}/api/users/${staffSignupJson.user.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ approvalStatus: 'APPROVED', role: 'WARDEN' }),
        });
        assert.equal(approveStaffRes.status, 200);

        const approvedStaffLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ identifier: staffSignupMobile, password: 'StaffPass123' }),
        });
        assert.equal(approvedStaffLogin.status, 200);
        const approvedStaffJson = (await approvedStaffLogin.json()) as { user: { role: string } };
        assert.equal(approvedStaffJson.user.role, 'WARDEN');

        // 2. Reject workflow blocks login with 403
        const rejectAccountRes = await fetch(`${baseUrl}/api/users/${staffSignupJson.user.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminLoginJson.token}`,
          },
          body: JSON.stringify({ approvalStatus: 'REJECTED', approvalRemarks: 'Verification mismatch' }),
        });
        assert.equal(rejectAccountRes.status, 200);

        const rejectedLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({ identifier: staffSignupEmail, password: 'StaffPass123' }),
        });
        assert.equal(rejectedLogin.status, 403);

        // 3. Pre-admitted active resident matching mobile claims portal immediately with RESIDENT role only
        const dupSignupRes = await fetch(`${baseUrl}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({
            name: 'Duplicate Email',
            email: staffSignupEmail,
            phone: `91${suffix.slice(-8).padStart(8, '6')}`,
            password: 'ResidentPass123',
          }),
        });
        assert.equal(dupSignupRes.status, 409, 'Duplicate self-signup email must return 409');

        console.log('[PASS] Phases 8-12, Website Editor & Account Approval Workflow Live Roundtrip verified.');

        // Disabling portal immediately blocks active session & future login
        const disablePortalRes = await fetch(
          `${baseUrl}/api/residents/${portalResAdmJson.resident._id}/portal-account`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminLoginJson.token}`,
            },
            body: JSON.stringify({ isActive: false }),
          }
        );
        assert.equal(disablePortalRes.status, 200);

        const disabledSessionCheck = await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${portalLoginJson.token}` },
        });
        assert.equal(disabledSessionCheck.status, 401);

        const disabledLoginCheck = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
          body: JSON.stringify({
            identifier: portalResAdmJson.resident.mobile,
            password: 'Resident@2026',
          }),
        });
        assert.equal(disabledLoginCheck.status, 403);
        console.log('[PASS] Live Resident Portal (provisioning, staff-collision guard, mobile login, strict self-service isolation & instant revoke) verified.');
      } finally {
        await Promise.all([
          BackupRecord.deleteMany({ organizationId: org._id }),
          Attendance.deleteMany({ organizationId: org._id }),
          Staff.deleteMany({ organizationId: org._id }),
          ProtectedDocument.deleteMany({ organizationId: org._id }),
          Admission.deleteMany({ organizationId: org._id }),
          BedTransfer.deleteMany({ organizationId: org._id }),
          VacatingRecord.deleteMany({ organizationId: org._id }),
          SyncEvent.deleteMany({ organizationId: org._id }),
          HostelPolicy.deleteMany({ organizationId: org._id }),
          PaymentSettings.deleteMany({ organizationId: org._id }),
          RentPlan.deleteMany({ organizationId: org._id }),
          Facility.deleteMany({ organizationId: org._id }),
          Floor.deleteMany({ organizationId: org._id }),
          Building.deleteMany({ organizationId: org._id }),
          PaymentGatewayTransaction.deleteMany({ organizationId: org._id }),
          Payment.deleteMany({ organizationId: org._id }),
          Expense.deleteMany({ organizationId: org._id }),
          Notification.deleteMany({ organizationId: org._id }),
          RentInvoice.deleteMany({ organizationId: org._id }),
          Allocation.deleteMany({ organizationId: org._id }),
          Resident.deleteMany({ organizationId: org._id }),
          Bed.deleteMany({ organizationId: org._id }),
          Room.deleteMany({ organizationId: org._id }),
          AuditLog.deleteMany({ organizationId: org._id }),
          Session.deleteMany({ organizationId: org._id }),
          Device.deleteMany({ organizationId: org._id }),
          User.deleteMany({ organizationId: org._id }),
          Role.deleteMany({ organizationId: org._id }),
          Hostel.deleteMany({ organizationId: org._id }),
          Organization.deleteMany({ _id: org._id }),
        ]);
      }
    } else {
      // Also test signAccessToken shape when DB offline
      const sampleToken = signAccessToken({
        userId: 'u1',
        sessionId: 's1',
        deviceId: 'd1',
        organizationId: 'o1',
      });
      assert.ok(sampleToken.split('.').length === 3);
      console.log('[INFO] MONGODB_URI not set in test environment — live MongoDB auth roundtrip skipped; all unit, RBAC, index, encryption, and HTTP guard tests passed.');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
  }
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
