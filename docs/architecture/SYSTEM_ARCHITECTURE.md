# System Architecture — Sri Srinivasa Boys Hostel Management System

## 1. Business & Tenant Baseline
- **Initial Hostel**: Sri Srinivasa Boys Hostel
- **Location**: Dilsukhnagar, Hyderabad
- **Initial Capacity**: 150 beds (1, 2, 3, and 4-sharing rooms across buildings & floors)
- **Architecture Model**: Multi-hostel SaaS (`hostel_id` row-level isolation across all operational tables) enabling future branch onboarding without schema changes.

## 2. Monorepo Topology
```
sri-srinivasa-hms-monorepo/
├── apps/
│   ├── desktop/        # Electron + React + TypeScript + SQLite (Windows .exe via Electron Builder)
│   ├── mobile/         # Installable Android PWA (React + TypeScript + Workbox + IndexedDB)
│   └── api/            # Node.js + Express + Prisma + PostgreSQL central REST & Sync server
├── packages/
│   ├── shared/         # Domain enums, RBAC role matrix, multi-hostel tenant contracts
│   ├── database/       # Database adapter interfaces & engine policies (Postgres, SQLite, IndexedDB)
│   ├── validation/     # Shared Zod/domain validation rules (Aadhaar, mobile, sharing rules)
│   ├── sync-engine/    # Transactional outbox, idempotency keys, optimistic versioning & conflict rules
│   └── ui/             # Shared design tokens (Deep Navy #0B1F3A, White #FFFFFF, Emerald #059669)
├── docs/
│   ├── architecture/   # System topology & Electron IPC security model
│   ├── database/       # Cloud PostgreSQL, Desktop SQLite & Mobile IndexedDB schema plan
│   ├── api/            # REST API routes, RBAC matrix, JWT rotation & payment verification flow
│   └── testing/        # Testing pyramid, conflict simulation & encrypted backup strategy
└── src/                # AI Studio Phase 1 interactive architecture blueprint explorer
```

## 3. Multi-Device & Offline-First Synchronization Flow
1. **Desktop Client (`apps/desktop`)**:
   - Electron Main process hosts an isolated SQLite database (`better-sqlite3`, WAL mode) and encrypted local document/backup cache.
   - Electron Renderer (`React + TypeScript`) has `contextIsolation: true`, `nodeIntegration: false`, and communicates exclusively through a strictly typed `preload` IPC bridge.
   - Zero database credentials or signing secrets ever ship inside the Electron renderer bundle.
2. **Mobile PWA (`apps/mobile`)**:
   - Installable Android Progressive Web App (`manifest.webmanifest` + Workbox service worker).
   - Stores cached rooms, resident directory, pending tasks, and offline outbox entries in IndexedDB (`idb`).
3. **Central Cloud Server (`apps/api`)**:
   - Node.js + Express REST API backed by central PostgreSQL.
   - Acts as the **single source of truth** for:
     - **Bed Allocation** (prevents race-condition double-booking across offline laptops/phones via `SELECT ... FOR UPDATE` and unique partial index on `active` allocations).
     - **Payment Verification** (payment screenshots uploaded by residents/staff remain `SUBMITTED_SCREENSHOT` / `PENDING_APPROVAL` until an authorized Admin/Accountant explicitly verifies against bank/UPI settlement).
4. **Transactional Outbox & Idempotency**:
   - Offline mutations write business data + an outbox record inside one local SQLite/IndexedDB transaction (`idempotencyKey`, `deviceId`, `expectedVersion`, `operation`).
   - On connectivity restoration, the sync worker pushes batches with `Idempotency-Key` headers.
   - Version mismatches (`server.version !== expectedVersion`) or bed conflicts return `409 Conflict` and enter a **Conflict Review Queue**—never silently overwriting server data.
