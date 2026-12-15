import crypto from 'node:crypto';
import type { SqliteDriverLike } from './localRoomStore.ts';

export interface LocalSyncedResident {
  id: string;
  hostelId: string;
  residentCode: string;
  fullName: string;
  mobile: string;
  emergencyContact: string;
  guardianName?: string;
  email?: string;
  idProofType: string;
  idNumberMasked?: string;
  kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  status: 'ACTIVE' | 'NOTICE_PERIOD' | 'VACATED';
  roomNumber?: string | null;
  bedCode?: string | null;
  monthlyRent: number;
  securityDeposit: number;
  joiningDate: string;
  updatedAt: string;
}

export interface ProvisionalAdmissionRecord {
  id: string;
  idempotencyKey: string;
  hostelId: string;
  fullName: string;
  mobile: string;
  emergencyContact: string;
  requestedBedId?: string | null;
  monthlyRent: number;
  securityDeposit: number;
  status: 'PENDING_PROVISIONAL' | 'SYNCED' | 'CONFLICT';
  conflictMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export class DesktopLocalResidentStore {
  private readonly db: SqliteDriverLike;

  constructor(db: SqliteDriverLike) {
    this.db = db;
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS local_residents (
        id TEXT PRIMARY KEY,
        hostel_id TEXT NOT NULL,
        resident_code TEXT NOT NULL,
        full_name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        emergency_contact TEXT NOT NULL,
        guardian_name TEXT,
        email TEXT,
        id_proof_type TEXT NOT NULL DEFAULT 'AADHAAR',
        id_number_masked TEXT,
        kyc_status TEXT NOT NULL DEFAULT 'PENDING',
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        room_number TEXT,
        bed_code TEXT,
        monthly_rent REAL NOT NULL DEFAULT 0,
        security_deposit REAL NOT NULL DEFAULT 0,
        joining_date TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS provisional_admissions (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE NOT NULL,
        hostel_id TEXT NOT NULL,
        full_name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        emergency_contact TEXT NOT NULL,
        requested_bed_id TEXT,
        monthly_rent REAL NOT NULL DEFAULT 0,
        security_deposit REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'PENDING_PROVISIONAL',
        conflict_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  public upsertSyncedResidents(hostelId: string, residents: LocalSyncedResident[]): void {
    this.db.prepare('DELETE FROM local_residents WHERE hostel_id = ?').run(hostelId);
    const ins = this.db.prepare(`
      INSERT INTO local_residents (
        id, hostel_id, resident_code, full_name, mobile, emergency_contact, guardian_name,
        email, id_proof_type, id_number_masked, kyc_status, status, room_number, bed_code,
        monthly_rent, security_deposit, joining_date, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of residents) {
      ins.run(
        r.id,
        hostelId,
        r.residentCode,
        r.fullName,
        r.mobile,
        r.emergencyContact,
        r.guardianName ?? null,
        r.email ?? null,
        r.idProofType || 'AADHAAR',
        r.idNumberMasked ?? null,
        r.kycStatus || 'PENDING',
        r.status || 'ACTIVE',
        r.roomNumber ?? null,
        r.bedCode ?? null,
        r.monthlyRent,
        r.securityDeposit,
        r.joiningDate,
        r.updatedAt
      );
    }
  }

  public listOfflineResidents(
    hostelId: string,
    filters?: { search?: string; status?: string; kycStatus?: string }
  ): {
    residents: LocalSyncedResident[];
    provisionalAdmissions: ProvisionalAdmissionRecord[];
  } {
    const rows = this.db
      .prepare('SELECT * FROM local_residents WHERE hostel_id = ? ORDER BY joining_date DESC')
      .all(hostelId) as Array<Record<string, unknown>>;

    let residents: LocalSyncedResident[] = rows.map((r) => ({
      id: String(r.id),
      hostelId: String(r.hostel_id),
      residentCode: String(r.resident_code),
      fullName: String(r.full_name),
      mobile: String(r.mobile),
      emergencyContact: String(r.emergency_contact),
      guardianName: r.guardian_name ? String(r.guardian_name) : undefined,
      email: r.email ? String(r.email) : undefined,
      idProofType: String(r.id_proof_type || 'AADHAAR'),
      idNumberMasked: r.id_number_masked ? String(r.id_number_masked) : undefined,
      kycStatus: String(r.kyc_status) as LocalSyncedResident['kycStatus'],
      status: String(r.status) as LocalSyncedResident['status'],
      roomNumber: r.room_number ? String(r.room_number) : null,
      bedCode: r.bed_code ? String(r.bed_code) : null,
      monthlyRent: Number(r.monthly_rent),
      securityDeposit: Number(r.security_deposit),
      joiningDate: String(r.joining_date),
      updatedAt: String(r.updated_at),
    }));

    if (filters?.status) {
      residents = residents.filter((r) => r.status === filters.status);
    }
    if (filters?.kycStatus) {
      residents = residents.filter((r) => r.kycStatus === filters.kycStatus);
    }
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      residents = residents.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.residentCode.toLowerCase().includes(q) ||
          r.mobile.includes(q)
      );
    }

    const provisionalAdmissions = this.listProvisionalAdmissions(hostelId);
    return { residents, provisionalAdmissions };
  }

  public queueProvisionalAdmission(
    hostelId: string,
    input: {
      fullName: string;
      mobile: string;
      emergencyContact: string;
      requestedBedId?: string;
      monthlyRent: number;
      securityDeposit: number;
    }
  ): ProvisionalAdmissionRecord {
    const existingCloud = this.db
      .prepare(
        "SELECT id FROM local_residents WHERE hostel_id = ? AND mobile = ? AND status != 'VACATED'"
      )
      .get(hostelId, input.mobile);
    if (existingCloud) {
      throw new Error(`Active resident with mobile ${input.mobile} already exists in local directory.`);
    }

    const existingProv = this.db
      .prepare(
        "SELECT id FROM provisional_admissions WHERE hostel_id = ? AND mobile = ? AND status = 'PENDING_PROVISIONAL'"
      )
      .get(hostelId, input.mobile);
    if (existingProv) {
      throw new Error(`A provisional admission for mobile ${input.mobile} is already queued.`);
    }

    const id = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO provisional_admissions (
          id, idempotency_key, hostel_id, full_name, mobile, emergency_contact,
          requested_bed_id, monthly_rent, security_deposit, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PROVISIONAL', ?, ?)
      `)
      .run(
        id,
        idempotencyKey,
        hostelId,
        input.fullName.trim(),
        input.mobile.trim(),
        input.emergencyContact.trim(),
        input.requestedBedId ?? null,
        input.monthlyRent,
        input.securityDeposit,
        now,
        now
      );

    return {
      id,
      idempotencyKey,
      hostelId,
      fullName: input.fullName.trim(),
      mobile: input.mobile.trim(),
      emergencyContact: input.emergencyContact.trim(),
      requestedBedId: input.requestedBedId ?? null,
      monthlyRent: input.monthlyRent,
      securityDeposit: input.securityDeposit,
      status: 'PENDING_PROVISIONAL',
      createdAt: now,
      updatedAt: now,
    };
  }

  public listProvisionalAdmissions(hostelId: string): ProvisionalAdmissionRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM provisional_admissions WHERE hostel_id = ? ORDER BY created_at DESC')
      .all(hostelId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      idempotencyKey: String(r.idempotency_key),
      hostelId: String(r.hostel_id),
      fullName: String(r.full_name),
      mobile: String(r.mobile),
      emergencyContact: String(r.emergency_contact),
      requestedBedId: r.requested_bed_id ? String(r.requested_bed_id) : null,
      monthlyRent: Number(r.monthly_rent),
      securityDeposit: Number(r.security_deposit),
      status: String(r.status) as ProvisionalAdmissionRecord['status'],
      conflictMessage: r.conflict_message ? String(r.conflict_message) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public reconcileSyncResults(
    results: Array<{ idempotencyKey: string; status: string; message?: string }>
  ): void {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      'UPDATE provisional_admissions SET status = ?, conflict_message = ?, updated_at = ? WHERE idempotency_key = ?'
    );
    for (const r of results) {
      if (r.status === 'APPLIED' || r.status === 'DEDUPLICATED') {
        stmt.run('SYNCED', null, now, r.idempotencyKey);
      } else if (r.status === 'CONFLICT' || r.status === 'FAILED') {
        stmt.run('CONFLICT', r.message || 'Conflict detected on cloud validation', now, r.idempotencyKey);
      }
    }
  }
}
