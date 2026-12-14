import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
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
  Admission,
  VacatingRecord,
  RentInvoice,
  Payment,
  Expense,
  Staff,
  Attendance,
  Maintenance,
  Visitor,
  FoodMenu,
  Notification,
  ProtectedDocument,
  AuditLog,
  Device,
  SyncEvent,
} from '../models/index.ts';
import { signAccessToken } from '../middleware/auth.ts';
import { connectMongoDB, isMongoConfigured } from '../db/connection.ts';

async function runTests() {
  console.log('--- Phase 2 Verification Suite ---');

  // 1. Verify all 23 Mongoose models & indexes are registered
  const models = [
    Organization,
    Hostel,
    Role,
    User,
    Resident,
    Room,
    Bed,
    Allocation,
    Admission,
    VacatingRecord,
    RentInvoice,
    Payment,
    Expense,
    Staff,
    Attendance,
    Maintenance,
    Visitor,
    FoodMenu,
    Notification,
    ProtectedDocument,
    AuditLog,
    Device,
    SyncEvent,
  ];
  assert.equal(models.length, 23, 'All 23 Mongoose models must be exported');
  for (const m of models) {
    assert.ok(m.modelName, 'Model must have valid modelName');
    assert.ok(m.schema.indexes().length > 0 || m.modelName === 'Organization', `${m.modelName} has indexes`);
  }
  console.log('[PASS] All 23 Mongoose models and schema indexes validated.');

  // 2. Verify schema validation rejects invalid mobile number and negative rent
  const invalidResident = new Resident({
    organizationId: new mongoose.Types.ObjectId(),
    hostelId: new mongoose.Types.ObjectId(),
    residentCode: 'SSBH-0001',
    fullName: 'Test Resident',
    mobile: '12345', // invalid Indian mobile
    emergencyContact: '9876543210',
    monthlyRent: -500,
  });
  let validationErr: mongoose.Error.ValidationError | null = null;
  try {
    await invalidResident.validate();
  } catch (err) {
    validationErr = err as mongoose.Error.ValidationError;
  }
  assert.ok(validationErr?.errors.mobile, 'Invalid mobile number must fail Mongoose validation');
  assert.ok(validationErr?.errors.monthlyRent, 'Negative rent must fail Mongoose validation');
  console.log('[PASS] Mongoose schema validation enforces Indian mobile & non-negative rent.');

  // 3. Verify Allocation partial unique index prevents duplicate active bed assignment
  const allocationIndexes = Allocation.schema.indexes();
  const hasPartialBedUnique = allocationIndexes.some(
    ([fields, opts]) =>
      'bedId' in fields &&
      opts?.unique === true &&
      (opts?.partialFilterExpression as Record<string, unknown>)?.isActive === true
  );
  assert.ok(hasPartialBedUnique, 'Allocation must enforce partial unique index on active bedId');
  console.log('[PASS] Allocation partial unique index verified.');

  // 4. Start Express HTTP server for API, RBAC, and Hostel Isolation tests
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 4a. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');
    console.log('[PASS] GET /api/health returns 200 OK.');

    // 4b. Unauthenticated request blocked on protected dashboard & data endpoints
    const unauthStatus = isMongoConfigured() && (await connectMongoDB()) ? 401 : 503;
    for (const endpoint of [
      '/api/dashboard/summary',
      '/api/dashboard/occupancy',
      '/api/dashboard/income',
      '/api/residents',
      '/api/rooms',
      '/api/beds',
      '/api/payments',
      '/api/expenses',
      '/api/admissions',
      '/api/reports',
    ]) {
      const r = await fetch(`${baseUrl}${endpoint}`);
      assert.equal(
        r.status,
        unauthStatus,
        `GET ${endpoint} without token should return ${unauthStatus}, got ${r.status}`
      );
    }
    console.log(`[PASS] Protected API endpoints enforce auth/DB guard (${unauthStatus}).`);

    // 4c. Cross-hostel data isolation check & RBAC check (when DB connected)
    if (isMongoConfigured() && (await connectMongoDB())) {
      const orgId = new mongoose.Types.ObjectId().toString();
      const hostelA = new mongoose.Types.ObjectId().toString();
      const hostelB = new mongoose.Types.ObjectId().toString();

      const receptionistToken = signAccessToken({
        userId: new mongoose.Types.ObjectId().toString(),
        organizationId: orgId,
        hostelId: hostelA,
        roleName: 'RECEPTIONIST',
        fullName: 'Receptionist User',
        email: 'rec@test.local',
      });

      // Cross-hostel query rejected with 403 for non-Super Admin
      const crossHostelRes = await fetch(`${baseUrl}/api/residents?hostelId=${hostelB}`, {
        headers: { Authorization: `Bearer ${receptionistToken}` },
      });
      assert.equal(crossHostelRes.status, 403, 'Non-Super Admin cannot access another hostel');

      // RBAC blocks Receptionist from approving payments
      const approveRes = await fetch(
        `${baseUrl}/api/payments/${new mongoose.Types.ObjectId().toString()}/approve`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${receptionistToken}` },
        }
      );
      assert.equal(approveRes.status, 403, 'Receptionist must be blocked from approving payments');

      // Empty state summary returns zeroes cleanly
      const summaryRes = await fetch(`${baseUrl}/api/dashboard/summary`, {
        headers: { Authorization: `Bearer ${receptionistToken}` },
      });
      assert.equal(summaryRes.status, 200);
      const summaryBody = (await summaryRes.json()) as { stats: { totalResidents: number } };
      assert.equal(summaryBody.stats.totalResidents, 0);
      console.log('[PASS] Live MongoDB RBAC, hostel isolation, and empty state verified.');
    } else {
      console.log(
        '[INFO] MONGODB_URI not set in test environment — live MongoDB CRUD roundtrip skipped; schema/index/HTTP guard checks passed.'
      );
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
