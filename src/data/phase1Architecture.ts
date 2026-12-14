export type SectionId =
  | 'overview'
  | 'packages'
  | 'database-sync'
  | 'security-rbac'
  | 'setup-roadmap';

export interface WorkspaceNode {
  path: string;
  packageName: string;
  category: 'Application' | 'Shared Package' | 'Documentation';
  runtime: string;
  purpose: string;
  keyDependencies: string[];
  buildTarget: string;
}

export interface SchemaDomain {
  domain: string;
  tables: string[];
  isolationKey: string;
  authoritativeStore: string;
  offlineBehavior: string;
}

export interface RolePermissionRow {
  module: string;
  superAdmin: string;
  hostelAdmin: string;
  manager: string;
  accountant: string;
  receptionist: string;
  warden: string;
  resident: string;
}

export interface PhaseItem {
  phase: number;
  title: string;
  deliverables: string;
  state: 'Completed (Phase 1)' | 'Awaiting Approval' | 'Queued';
}

export interface EnvTemplate {
  id: 'root' | 'api' | 'desktop' | 'mobile';
  label: string;
  filePath: string;
  content: string;
}

export const HOSTEL_BLUEPRINT = {
  businessName: 'Sri Srinivasa Boys Hostel',
  location: 'Dilsukhnagar, Hyderabad',
  initialCapacity: 150,
  tenantCode: 'SSBH-DILSUKHNAGAR',
  architectureModel: 'Multi-Hostel SaaS + Offline-First Hybrid',
} as const;

export const WORKSPACE_NODES: WorkspaceNode[] = [
  {
    path: 'apps/desktop',
    packageName: '@hms/desktop',
    category: 'Application',
    runtime: 'Electron 34 + React 19 + SQLite',
    purpose: 'Windows desktop client (.exe) with local SQLite WAL storage, encrypted backups, and offline outbox.',
    keyDependencies: ['better-sqlite3', 'electron-builder', 'recharts', 'react'],
    buildTarget: 'Windows NSIS Installer (.exe)',
  },
  {
    path: 'apps/mobile',
    packageName: '@hms/mobile',
    category: 'Application',
    runtime: 'Installable Android PWA + IndexedDB',
    purpose: 'Installable mobile web app for wardens, managers, and residents with Workbox precaching and IndexedDB queue.',
    keyDependencies: ['vite-plugin-pwa', 'idb', 'react'],
    buildTarget: 'Android PWA Standalone Bundle',
  },
  {
    path: 'apps/api',
    packageName: '@hms/api',
    category: 'Application',
    runtime: 'Node.js + Express + Prisma + PostgreSQL',
    purpose: 'Authoritative central REST API, RBAC enforcement, bed locking, payment verification, and sync reconciliation.',
    keyDependencies: ['@prisma/client', 'express', 'jsonwebtoken', 'bcryptjs', 'zod'],
    buildTarget: 'Node.js Production Server',
  },
  {
    path: 'packages/shared',
    packageName: '@hms/shared',
    category: 'Shared Package',
    runtime: 'TypeScript ESM',
    purpose: 'Canonical 7-role enum, sharing capacities (1-4), payment verification states, and hostel tenant interfaces.',
    keyDependencies: ['typescript'],
    buildTarget: 'dist/index.js + .d.ts',
  },
  {
    path: 'packages/database',
    packageName: '@hms/database',
    category: 'Shared Package',
    runtime: 'TypeScript ESM',
    purpose: 'Storage policy contracts across PostgreSQL cloud, SQLite desktop, and IndexedDB mobile mirrors.',
    keyDependencies: ['@hms/shared'],
    buildTarget: 'dist/index.js + .d.ts',
  },
  {
    path: 'packages/validation',
    packageName: '@hms/validation',
    category: 'Shared Package',
    runtime: 'TypeScript ESM',
    purpose: 'Shared input constraints for Indian mobile numbers, 12-digit Aadhaar validation, and document upload limits.',
    keyDependencies: ['@hms/shared'],
    buildTarget: 'dist/index.js + .d.ts',
  },
  {
    path: 'packages/sync-engine',
    packageName: '@hms/sync-engine',
    category: 'Shared Package',
    runtime: 'TypeScript ESM',
    purpose: 'Transactional outbox contract, idempotency key model, optimistic version check, and conflict queue rules.',
    keyDependencies: ['@hms/shared'],
    buildTarget: 'dist/index.js + .d.ts',
  },
  {
    path: 'packages/ui',
    packageName: '@hms/ui',
    category: 'Shared Package',
    runtime: 'TypeScript ESM',
    purpose: 'Unified design tokens: deep navy (#0B1F3A), crisp white (#FFFFFF), emerald accent (#059669), neutral grey (#E2E8F0).',
    keyDependencies: ['typescript'],
    buildTarget: 'dist/index.js + .d.ts',
  },
  {
    path: 'docs/architecture',
    packageName: 'SYSTEM_ARCHITECTURE.md',
    category: 'Documentation',
    runtime: 'Markdown Specification',
    purpose: 'Multi-device topology, Electron preload IPC boundary, and hybrid offline synchronization design.',
    keyDependencies: [],
    buildTarget: 'Engineering Blueprint',
  },
  {
    path: 'docs/database',
    packageName: 'DATABASE_ARCHITECTURE.md',
    category: 'Documentation',
    runtime: 'Markdown Specification',
    purpose: 'Relational schema domains, non-deletion of vacated residents, and encrypted document storage spec.',
    keyDependencies: [],
    buildTarget: 'Schema Specification',
  },
  {
    path: 'docs/api',
    packageName: 'API_SPECIFICATION.md',
    category: 'Documentation',
    runtime: 'Markdown Specification',
    purpose: 'REST endpoint groups, 7-role RBAC matrix, JWT refresh rotation, and idempotency header contracts.',
    keyDependencies: [],
    buildTarget: 'API Contract',
  },
  {
    path: 'docs/testing',
    packageName: 'TESTING_AND_BACKUP_STRATEGY.md',
    category: 'Documentation',
    runtime: 'Markdown Specification',
    purpose: 'Conflict simulation test plan, Electron security assertions, and AES-256-GCM encrypted backup verification.',
    keyDependencies: [],
    buildTarget: 'QA & DR Plan',
  },
];

export const SCHEMA_DOMAINS: SchemaDomain[] = [
  {
    domain: 'Tenancy & Security',
    tables: ['hostels', 'users', 'refresh_tokens', 'devices', 'audit_logs'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'PostgreSQL Cloud',
    offlineBehavior: 'Read-only cached session & device registration metadata',
  },
  {
    domain: 'Rooms & Bed Inventory',
    tables: ['buildings', 'floors', 'rooms', 'beds', 'bed_allocations'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'PostgreSQL Cloud (Row-Locked)',
    offlineBehavior: 'Cached inventory; tentative allocations validated server-side before commit',
  },
  {
    domain: 'Residents & Protected KYC',
    tables: ['residents', 'resident_documents'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'PostgreSQL + AES-256 Encrypted Store',
    offlineBehavior: 'Queue new admissions offline; vacated records are archived, never deleted',
  },
  {
    domain: 'Billing, Screenshots & Ledger',
    tables: ['rent_invoices', 'payments', 'expenses', 'upi_configs'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'PostgreSQL Cloud',
    offlineBehavior: 'Screenshots stay Pending Approval; never treated as verified payment automatically',
  },
  {
    domain: 'Staff & Operations',
    tables: ['staff_profiles', 'staff_attendance', 'staff_salaries', 'maintenance_requests', 'complaints', 'visitor_logs', 'food_menus', 'facilities'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'PostgreSQL Cloud',
    offlineBehavior: 'Outbox queued with idempotency keys & optimistic version counters',
  },
  {
    domain: 'Sync & Encrypted Backups',
    tables: ['sync_outbox', 'sync_idempotency_keys', 'sync_history', 'backup_records'],
    isolationKey: 'hostel_id',
    authoritativeStore: 'Local SQLite/IDB + Cloud Postgres',
    offlineBehavior: 'Transactional outbox persists locally until acknowledged by server',
  },
];

export const ROLE_PERMISSION_MATRIX: RolePermissionRow[] = [
  {
    module: 'Multi-Hostel Provisioning',
    superAdmin: 'Full',
    hostelAdmin: 'None',
    manager: 'None',
    accountant: 'None',
    receptionist: 'None',
    warden: 'None',
    resident: 'None',
  },
  {
    module: 'Rooms, Floors & Bed Allocation',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'Manage',
    accountant: 'View',
    receptionist: 'View',
    warden: 'Maintenance',
    resident: 'Own Bed',
  },
  {
    module: 'Resident Admissions & Transfers',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'Full',
    accountant: 'View',
    receptionist: 'Create / Edit',
    warden: 'View',
    resident: 'Own Profile',
  },
  {
    module: 'Aadhaar Front/Back Documents',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'View',
    accountant: 'None',
    receptionist: 'Upload Only',
    warden: 'None',
    resident: 'Own Only',
  },
  {
    module: 'Rent Generation & Payment Approval',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'None',
    accountant: 'Full',
    receptionist: 'Draft Entry',
    warden: 'None',
    resident: 'Submit Proof',
  },
  {
    module: 'Expenses & Staff Salaries',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'None',
    accountant: 'Full',
    receptionist: 'None',
    warden: 'None',
    resident: 'None',
  },
  {
    module: 'Maintenance, Complaints & Visitors',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'Full',
    accountant: 'None',
    receptionist: 'Visitors',
    warden: 'Full',
    resident: 'Submit Own',
  },
  {
    module: 'Encrypted Backup & Restore',
    superAdmin: 'Full',
    hostelAdmin: 'Full',
    manager: 'None',
    accountant: 'None',
    receptionist: 'None',
    warden: 'None',
    resident: 'None',
  },
];

export const PHASE_ROADMAP: PhaseItem[] = [
  { phase: 1, title: 'Project architecture and setup', deliverables: 'Monorepo tree, workspace manifests, TypeScript base, env templates, architecture & DB docs', state: 'Completed (Phase 1)' },
  { phase: 2, title: 'Dashboard and UI', deliverables: 'Responsive navy/white/emerald shell, KPI cards, Recharts income/expense visuals, tables', state: 'Awaiting Approval' },
  { phase: 3, title: 'Authentication and permissions', deliverables: 'JWT + refresh token rotation, 7-role RBAC middleware, hostel tenant isolation, audit logs', state: 'Queued' },
  { phase: 4, title: 'Hostel configuration', deliverables: 'Sri Srinivasa Boys Hostel profile, multi-hostel SaaS switcher, UPI QR configuration', state: 'Queued' },
  { phase: 5, title: 'Room and bed management', deliverables: 'Buildings, floors, 1-4 sharing rooms, bed status, transfers, duplicate allocation lock', state: 'Queued' },
  { phase: 6, title: 'Resident management', deliverables: 'Admissions, encrypted Aadhaar/photo uploads, emergency contacts, soft-vacate archive', state: 'Queued' },
  { phase: 7, title: 'Payments and accounting', deliverables: 'Monthly rent generation, partial/advance payments, screenshot approval workflow, expenses', state: 'Queued' },
  { phase: 8, title: 'Offline database', deliverables: 'SQLite WAL desktop schema, IndexedDB mobile store, local transactional outbox', state: 'Queued' },
  { phase: 9, title: 'Cloud synchronization', deliverables: 'Idempotent sync worker, conflict detection queue, retry backoff, sync history log', state: 'Queued' },
  { phase: 10, title: 'Mobile PWA', deliverables: 'Installable Android PWA, Workbox service worker, install prompt, offline status banner', state: 'Queued' },
  { phase: 11, title: 'Reports and notifications', deliverables: 'Staff/visitor/food/facility modules, PDF receipts, Excel exports, monthly/quarterly reports', state: 'Queued' },
  { phase: 12, title: 'Backup and restore', deliverables: 'Automated local & cloud encrypted backups, checksum verification, restore workflow', state: 'Queued' },
  { phase: 13, title: 'Security and testing', deliverables: 'Rate limiting, Electron IPC hardening, integration & conflict test suites', state: 'Queued' },
  { phase: 14, title: 'Windows installer', deliverables: 'Electron Builder NSIS configuration, code-signing readiness, .exe build pipeline', state: 'Queued' },
];

export const ENV_TEMPLATES: EnvTemplate[] = [
  {
    id: 'root',
    label: 'Root Workspace (.env.example)',
    filePath: '/.env.example',
    content: `DATABASE_URL="postgresql://hms_app:CHANGE_ME_STRONG_PASSWORD@localhost:5432/sri_srinivasa_hms?schema=public"
JWT_ACCESS_SECRET="REPLACE_WITH_64_CHAR_RANDOM_HEX_SECRET"
JWT_REFRESH_SECRET="REPLACE_WITH_DIFFERENT_64_CHAR_RANDOM_HEX_SECRET"
DOCUMENT_ENCRYPTION_KEY="REPLACE_WITH_32_BYTE_HEX_KEY"
BACKUP_ENCRYPTION_KEY="REPLACE_WITH_32_BYTE_HEX_KEY"
DEFAULT_HOSTEL_NAME="Sri Srinivasa Boys Hostel"
DEFAULT_HOSTEL_CAPACITY="150"`,
  },
  {
    id: 'api',
    label: 'Central API (apps/api/.env.example)',
    filePath: '/apps/api/.env.example',
    content: `NODE_ENV="development"
PORT="4000"
DATABASE_URL="postgresql://hms_app:CHANGE_ME_STRONG_PASSWORD@localhost:5432/sri_srinivasa_hms?schema=public"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"
BCRYPT_ROUNDS="12"
SECURE_STORAGE_DIR="./storage/encrypted"
RATE_LIMIT_MAX_REQUESTS="300"`,
  },
  {
    id: 'desktop',
    label: 'Windows Desktop (apps/desktop/.env.example)',
    filePath: '/apps/desktop/.env.example',
    content: `VITE_API_BASE_URL="http://localhost:4000/api/v1"
VITE_HOSTEL_DEFAULT_CODE="SSBH-DILSUKHNAGAR"
SQLITE_DB_FILENAME="sri_srinivasa_local.db"
LOCAL_BACKUP_RETENTION_DAYS="30"
SYNC_POLL_INTERVAL_MS="30000"`,
  },
  {
    id: 'mobile',
    label: 'Mobile PWA (apps/mobile/.env.example)',
    filePath: '/apps/mobile/.env.example',
    content: `VITE_API_BASE_URL="http://localhost:4000/api/v1"
VITE_PWA_NAME="Sri Srinivasa HMS"
VITE_PWA_SHORT_NAME="SSBH HMS"
VITE_INDEXEDDB_NAME="sri_srinivasa_mobile_db"
VITE_INDEXEDDB_VERSION="1"`,
  },
];

export const SETUP_COMMANDS = [
  {
    step: '01',
    title: 'Install monorepo workspace dependencies',
    command: 'npm install',
  },
  {
    step: '02',
    title: 'Create local environment files from templates',
    command:
      'cp .env.example .env && cp apps/api/.env.example apps/api/.env && cp apps/desktop/.env.example apps/desktop/.env && cp apps/mobile/.env.example apps/mobile/.env',
  },
  {
    step: '03',
    title: 'Compile shared TypeScript packages',
    command: 'npm run build:packages',
  },
  {
    step: '04',
    title: 'Verify TypeScript types across the workspace',
    command: 'npm run lint',
  },
  {
    step: '05',
    title: 'Launch Phase 1 Architecture Preview on port 3000',
    command: 'npm run dev',
  },
] as const;
