import crypto from 'node:crypto';

/**
 * Minimal synchronous SQLite driver interface compatible with both Electron's
 * `better-sqlite3` and Node.js built-in `node:sqlite` (`DatabaseSync`).
 */
export interface SqliteStatementLike {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

export interface SqliteDriverLike {
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatementLike;
}

export interface LocalSyncedRoom {
  id: string;
  hostelId: string;
  buildingId?: string;
  building: string;
  floorId?: string;
  floor: number;
  floorLocation?: string;
  roomNumber: string;
  roomName?: string;
  roomType: string;
  sharingType: number;
  capacity: number;
  monthlyRent: number;
  securityDeposit: number;
  attachedBathroom: boolean;
  ac: boolean;
  balcony: boolean;
  status: string;
  updatedAt: string;
}

export interface LocalSyncedBed {
  id: string;
  hostelId: string;
  roomId: string;
  bedCode: string;
  bedNumber: string;
  bedType: string;
  status: string;
  currentResidentId?: string | null;
  currentResidentName?: string | null;
  notes?: string;
  updatedAt: string;
}

export interface ProvisionalAllocationRecord {
  id: string;
  idempotencyKey: string;
  hostelId: string;
  residentId: string;
  residentName: string;
  roomId: string;
  roomNumber: string;
  bedId: string;
  bedCode: string;
  allocationDate: string;
  monthlyRent: number;
  depositAmount: number;
  remarks: string;
  status: 'PENDING_PROVISIONAL' | 'SYNCED' | 'CONFLICT';
  conflictMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalSyncOutboxRecord {
  id: string;
  idempotencyKey: string;
  hostelId: string;
  entityType: 'ROOM' | 'BED' | 'BED_ALLOCATION';
  operation: 'CREATE' | 'UPDATE';
  expectedVersion: number;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'CONFLICT' | 'FAILED';
  errorMessage?: string | null;
  createdAt: string;
}

export class DesktopLocalRoomStore {
  private readonly db: SqliteDriverLike;

  constructor(db: SqliteDriverLike) {
    this.db = db;
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS local_rooms (
        id TEXT PRIMARY KEY,
        hostel_id TEXT NOT NULL,
        building_id TEXT,
        building TEXT NOT NULL,
        floor_id TEXT,
        floor INTEGER NOT NULL,
        floor_location TEXT,
        room_number TEXT NOT NULL,
        room_name TEXT,
        room_type TEXT NOT NULL,
        sharing_type INTEGER NOT NULL,
        capacity INTEGER NOT NULL,
        monthly_rent REAL NOT NULL DEFAULT 0,
        security_deposit REAL NOT NULL DEFAULT 0,
        attached_bathroom INTEGER NOT NULL DEFAULT 0,
        ac INTEGER NOT NULL DEFAULT 0,
        balcony INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_beds (
        id TEXT PRIMARY KEY,
        hostel_id TEXT NOT NULL,
        room_id TEXT NOT NULL,
        bed_code TEXT NOT NULL,
        bed_number TEXT NOT NULL,
        bed_type TEXT NOT NULL DEFAULT 'SINGLE',
        status TEXT NOT NULL,
        current_resident_id TEXT,
        current_resident_name TEXT,
        notes TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS provisional_allocations (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE NOT NULL,
        hostel_id TEXT NOT NULL,
        resident_id TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        room_id TEXT NOT NULL,
        room_number TEXT NOT NULL,
        bed_id TEXT NOT NULL,
        bed_code TEXT NOT NULL,
        allocation_date TEXT NOT NULL,
        monthly_rent REAL NOT NULL DEFAULT 0,
        deposit_amount REAL NOT NULL DEFAULT 0,
        remarks TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'PENDING_PROVISIONAL',
        conflict_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS local_sync_outbox (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT UNIQUE NOT NULL,
        hostel_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        operation TEXT NOT NULL,
        expected_version INTEGER NOT NULL DEFAULT 1,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        error_message TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  public upsertSyncedSnapshot(
    hostelId: string,
    rooms: LocalSyncedRoom[],
    beds: LocalSyncedBed[]
  ): void {
    const delBeds = this.db.prepare('DELETE FROM local_beds WHERE hostel_id = ?');
    const delRooms = this.db.prepare('DELETE FROM local_rooms WHERE hostel_id = ?');
    delBeds.run(hostelId);
    delRooms.run(hostelId);

    const insRoom = this.db.prepare(`
      INSERT INTO local_rooms (
        id, hostel_id, building_id, building, floor_id, floor, floor_location,
        room_number, room_name, room_type, sharing_type, capacity,
        monthly_rent, security_deposit, attached_bathroom, ac, balcony, status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of rooms) {
      insRoom.run(
        r.id,
        hostelId,
        r.buildingId ?? null,
        r.building,
        r.floorId ?? null,
        r.floor,
        r.floorLocation ?? null,
        r.roomNumber,
        r.roomName ?? null,
        r.roomType,
        r.sharingType,
        r.capacity,
        r.monthlyRent,
        r.securityDeposit,
        r.attachedBathroom ? 1 : 0,
        r.ac ? 1 : 0,
        r.balcony ? 1 : 0,
        r.status,
        r.updatedAt
      );
    }

    const insBed = this.db.prepare(`
      INSERT INTO local_beds (
        id, hostel_id, room_id, bed_code, bed_number, bed_type, status,
        current_resident_id, current_resident_name, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const b of beds) {
      insBed.run(
        b.id,
        hostelId,
        b.roomId,
        b.bedCode,
        b.bedNumber,
        b.bedType || 'SINGLE',
        b.status,
        b.currentResidentId ?? null,
        b.currentResidentName ?? null,
        b.notes ?? null,
        b.updatedAt
      );
    }
  }

  /**
   * Returns locally cached rooms and beds for offline viewing.
   * Critical safety rule: Offline provisional allocations are returned separately
   * (`provisionalAllocations`) and NEVER mutate cached bed status to `OCCUPIED`.
   */
  public listOfflineRooms(
    hostelId: string,
    filters?: { search?: string; building?: string; floor?: number; status?: string }
  ): {
    rooms: Array<
      LocalSyncedRoom & {
        beds: Array<LocalSyncedBed & { provisionalRequest?: ProvisionalAllocationRecord | null }>;
      }
    >;
    provisionalAllocations: ProvisionalAllocationRecord[];
  } {
    const rawRooms = this.db
      .prepare('SELECT * FROM local_rooms WHERE hostel_id = ? ORDER BY building, floor, room_number')
      .all(hostelId) as Array<Record<string, unknown>>;

    const rawBeds = this.db
      .prepare('SELECT * FROM local_beds WHERE hostel_id = ? ORDER BY bed_code')
      .all(hostelId) as Array<Record<string, unknown>>;

    const provisionals = this.listProvisionalAllocations(hostelId);
    const activeProvisionalByBed = new Map<string, ProvisionalAllocationRecord>();
    for (const p of provisionals) {
      if (p.status === 'PENDING_PROVISIONAL') {
        activeProvisionalByBed.set(p.bedId, p);
      }
    }

    const mappedBeds: Array<LocalSyncedBed & { provisionalRequest?: ProvisionalAllocationRecord | null }> =
      rawBeds.map((b) => ({
        id: String(b.id),
        hostelId: String(b.hostel_id),
        roomId: String(b.room_id),
        bedCode: String(b.bed_code),
        bedNumber: String(b.bed_number),
        bedType: String(b.bed_type || 'SINGLE'),
        status: String(b.status),
        currentResidentId: b.current_resident_id ? String(b.current_resident_id) : null,
        currentResidentName: b.current_resident_name ? String(b.current_resident_name) : null,
        notes: b.notes ? String(b.notes) : undefined,
        updatedAt: String(b.updated_at),
        provisionalRequest: activeProvisionalByBed.get(String(b.id)) || null,
      }));

    let mappedRooms = rawRooms.map((r) => ({
      id: String(r.id),
      hostelId: String(r.hostel_id),
      buildingId: r.building_id ? String(r.building_id) : undefined,
      building: String(r.building),
      floorId: r.floor_id ? String(r.floor_id) : undefined,
      floor: Number(r.floor),
      floorLocation: r.floor_location ? String(r.floor_location) : undefined,
      roomNumber: String(r.room_number),
      roomName: r.room_name ? String(r.room_name) : undefined,
      roomType: String(r.room_type),
      sharingType: Number(r.sharing_type),
      capacity: Number(r.capacity),
      monthlyRent: Number(r.monthly_rent),
      securityDeposit: Number(r.security_deposit),
      attachedBathroom: Boolean(r.attached_bathroom),
      ac: Boolean(r.ac),
      balcony: Boolean(r.balcony),
      status: String(r.status),
      updatedAt: String(r.updated_at),
      beds: mappedBeds.filter((b) => b.roomId === String(r.id)),
    }));

    if (filters?.building) {
      mappedRooms = mappedRooms.filter((r) => r.building === filters.building);
    }
    if (filters?.floor !== undefined) {
      mappedRooms = mappedRooms.filter((r) => r.floor === filters.floor);
    }
    if (filters?.status) {
      mappedRooms = mappedRooms.filter((r) => r.status === filters.status);
    }
    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      mappedRooms = mappedRooms.filter(
        (r) =>
          r.roomNumber.toLowerCase().includes(q) ||
          (r.roomName && r.roomName.toLowerCase().includes(q)) ||
          r.building.toLowerCase().includes(q)
      );
    }

    return { rooms: mappedRooms, provisionalAllocations: provisionals };
  }

  public queueProvisionalRoom(
    hostelId: string,
    payload: {
      building: string;
      buildingId?: string;
      floor: number;
      floorId?: string;
      roomNumber: string;
      roomName?: string;
      sharingType: number;
      monthlyRent: number;
      securityDeposit?: number;
    }
  ): LocalSyncOutboxRecord {
    const duplicate = this.db
      .prepare(
        'SELECT id FROM local_rooms WHERE hostel_id = ? AND LOWER(building) = LOWER(?) AND LOWER(room_number) = LOWER(?)'
      )
      .get(hostelId, payload.building.trim(), payload.roomNumber.trim());
    if (duplicate) {
      throw new Error(`Room ${payload.roomNumber} already exists locally in ${payload.building}.`);
    }

    const id = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO local_sync_outbox (
          id, idempotency_key, hostel_id, entity_type, operation, expected_version, payload_json, status, created_at
        ) VALUES (?, ?, ?, 'ROOM', 'CREATE', 1, ?, 'PENDING', ?)
      `)
      .run(id, idempotencyKey, hostelId, JSON.stringify(payload), now);

    return {
      id,
      idempotencyKey,
      hostelId,
      entityType: 'ROOM',
      operation: 'CREATE',
      expectedVersion: 1,
      payload,
      status: 'PENDING',
      createdAt: now,
    };
  }

  public queueProvisionalBed(
    hostelId: string,
    payload: { roomId: string; bedNumber: string; bedType?: string }
  ): LocalSyncOutboxRecord {
    const room = this.db
      .prepare('SELECT id, room_number, capacity FROM local_rooms WHERE id = ? AND hostel_id = ?')
      .get(payload.roomId, hostelId) as { id: string; room_number: string; capacity: number } | undefined;
    if (!room) {
      throw new Error('Room not found in offline cache.');
    }

    const existingBeds = this.db
      .prepare('SELECT bed_code FROM local_beds WHERE room_id = ? AND hostel_id = ?')
      .all(payload.roomId, hostelId) as Array<{ bed_code: string }>;

    if (
      existingBeds.some(
        (b) => b.bed_code.trim().toLowerCase() === payload.bedNumber.trim().toLowerCase()
      )
    ) {
      throw new Error(`Bed ${payload.bedNumber} already exists in room ${room.room_number}.`);
    }

    if (existingBeds.length >= room.capacity) {
      throw new Error(`Room ${room.room_number} capacity (${room.capacity}) reached.`);
    }

    const id = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO local_sync_outbox (
          id, idempotency_key, hostel_id, entity_type, operation, expected_version, payload_json, status, created_at
        ) VALUES (?, ?, ?, 'BED', 'CREATE', 1, ?, 'PENDING', ?)
      `)
      .run(id, idempotencyKey, hostelId, JSON.stringify(payload), now);

    return {
      id,
      idempotencyKey,
      hostelId,
      entityType: 'BED',
      operation: 'CREATE',
      expectedVersion: 1,
      payload,
      status: 'PENDING',
      createdAt: now,
    };
  }

  /**
   * Queues a provisional bed allocation while offline.
   * NEVER writes `OCCUPIED` to `local_beds` — marks `provisional_allocations.status = 'PENDING_PROVISIONAL'`
   * until cloud reconciliation validates availability.
   */
  public queueProvisionalAllocation(
    hostelId: string,
    input: {
      residentId: string;
      residentName: string;
      bedId: string;
      allocationDate?: string;
      monthlyRent: number;
      depositAmount: number;
      remarks?: string;
    }
  ): ProvisionalAllocationRecord {
    const bed = this.db
      .prepare('SELECT id, room_id, bed_code, status FROM local_beds WHERE id = ? AND hostel_id = ?')
      .get(input.bedId, hostelId) as
      | { id: string; room_id: string; bed_code: string; status: string }
      | undefined;

    if (!bed) {
      throw new Error('Bed not found in local SQLite cache. Sync online before allocating offline.');
    }
    if (!['AVAILABLE', 'VACANT'].includes(bed.status)) {
      throw new Error(`Bed ${bed.bed_code} cannot be provisionally allocated (cached status: ${bed.status}).`);
    }

    const pendingBed = this.db
      .prepare(
        "SELECT id FROM provisional_allocations WHERE hostel_id = ? AND bed_id = ? AND status = 'PENDING_PROVISIONAL'"
      )
      .get(hostelId, input.bedId);
    if (pendingBed) {
      throw new Error(`Bed ${bed.bed_code} already has a pending offline provisional allocation.`);
    }

    const pendingResident = this.db
      .prepare(
        "SELECT id FROM provisional_allocations WHERE hostel_id = ? AND resident_id = ? AND status = 'PENDING_PROVISIONAL'"
      )
      .get(hostelId, input.residentId);
    if (pendingResident) {
      throw new Error(`${input.residentName} already has a pending offline provisional allocation.`);
    }

    const room = this.db
      .prepare('SELECT id, room_number FROM local_rooms WHERE id = ?')
      .get(bed.room_id) as { id: string; room_number: string } | undefined;

    const id = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const now = new Date().toISOString();
    const allocationDate = input.allocationDate || now;

    this.db
      .prepare(`
        INSERT INTO provisional_allocations (
          id, idempotency_key, hostel_id, resident_id, resident_name,
          room_id, room_number, bed_id, bed_code, allocation_date,
          monthly_rent, deposit_amount, remarks, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PROVISIONAL', ?, ?)
      `)
      .run(
        id,
        idempotencyKey,
        hostelId,
        input.residentId,
        input.residentName,
        bed.room_id,
        room?.room_number || '—',
        bed.id,
        bed.bed_code,
        allocationDate,
        input.monthlyRent,
        input.depositAmount,
        input.remarks || '',
        now,
        now
      );

    const outboxPayload = {
      residentId: input.residentId,
      bedId: input.bedId,
      allocationDate,
      monthlyRent: input.monthlyRent,
      depositAmount: input.depositAmount,
      remarks: input.remarks || '',
    };

    this.db
      .prepare(`
        INSERT INTO local_sync_outbox (
          id, idempotency_key, hostel_id, entity_type, operation, expected_version, payload_json, status, created_at
        ) VALUES (?, ?, ?, 'BED_ALLOCATION', 'CREATE', 1, ?, 'PENDING', ?)
      `)
      .run(crypto.randomUUID(), idempotencyKey, hostelId, JSON.stringify(outboxPayload), now);

    return {
      id,
      idempotencyKey,
      hostelId,
      residentId: input.residentId,
      residentName: input.residentName,
      roomId: bed.room_id,
      roomNumber: room?.room_number || '—',
      bedId: bed.id,
      bedCode: bed.bed_code,
      allocationDate,
      monthlyRent: input.monthlyRent,
      depositAmount: input.depositAmount,
      remarks: input.remarks || '',
      status: 'PENDING_PROVISIONAL',
      createdAt: now,
      updatedAt: now,
    };
  }

  public listPendingOutbox(hostelId: string): LocalSyncOutboxRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM local_sync_outbox WHERE hostel_id = ? AND status = 'PENDING' ORDER BY created_at")
      .all(hostelId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      idempotencyKey: String(r.idempotency_key),
      hostelId: String(r.hostel_id),
      entityType: r.entity_type as LocalSyncOutboxRecord['entityType'],
      operation: r.operation as 'CREATE' | 'UPDATE',
      expectedVersion: Number(r.expected_version),
      payload: JSON.parse(String(r.payload_json)) as Record<string, unknown>,
      status: r.status as LocalSyncOutboxRecord['status'],
      errorMessage: r.error_message ? String(r.error_message) : null,
      createdAt: String(r.created_at),
    }));
  }

  public listProvisionalAllocations(hostelId: string): ProvisionalAllocationRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM provisional_allocations WHERE hostel_id = ? ORDER BY created_at DESC')
      .all(hostelId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      idempotencyKey: String(r.idempotency_key),
      hostelId: String(r.hostel_id),
      residentId: String(r.resident_id),
      residentName: String(r.resident_name),
      roomId: String(r.room_id),
      roomNumber: String(r.room_number),
      bedId: String(r.bed_id),
      bedCode: String(r.bed_code),
      allocationDate: String(r.allocation_date),
      monthlyRent: Number(r.monthly_rent),
      depositAmount: Number(r.deposit_amount),
      remarks: String(r.remarks || ''),
      status: r.status as ProvisionalAllocationRecord['status'],
      conflictMessage: r.conflict_message ? String(r.conflict_message) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public reconcileSyncResults(
    results: Array<{ idempotencyKey: string; status: string; message?: string }>
  ): void {
    const now = new Date().toISOString();
    const deleteOutbox = this.db.prepare('DELETE FROM local_sync_outbox WHERE idempotency_key = ?');
    const markOutboxConflict = this.db.prepare(
      'UPDATE local_sync_outbox SET status = ?, error_message = ? WHERE idempotency_key = ?'
    );
    const updateProvisional = this.db.prepare(
      'UPDATE provisional_allocations SET status = ?, conflict_message = ?, updated_at = ? WHERE idempotency_key = ?'
    );

    for (const r of results) {
      if (r.status === 'APPLIED' || r.status === 'DEDUPLICATED') {
        deleteOutbox.run(r.idempotencyKey);
        updateProvisional.run('SYNCED', null, now, r.idempotencyKey);
      } else if (r.status === 'CONFLICT' || r.status === 'FAILED') {
        const nextStatus = r.status === 'CONFLICT' ? 'CONFLICT' : 'FAILED';
        markOutboxConflict.run(nextStatus, r.message || 'Conflict requires manual review', r.idempotencyKey);
        updateProvisional.run('CONFLICT', r.message || 'Conflict requires manual review', now, r.idempotencyKey);
      }
    }
  }

  public dismissProvisionalRecord(idempotencyKey: string): void {
    this.db.prepare('DELETE FROM local_sync_outbox WHERE idempotency_key = ?').run(idempotencyKey);
    this.db.prepare('DELETE FROM provisional_allocations WHERE idempotency_key = ?').run(idempotencyKey);
  }
}
