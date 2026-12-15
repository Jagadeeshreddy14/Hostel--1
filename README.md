# Sri Srinivasa Boys Hostel — Management System (Phase 6)

Commercial-grade, offline-capable, multi-device Hostel Management System for **Sri Srinivasa Boys Hostel, Dilsukhnagar, Hyderabad** (150-bed initial capacity, multi-hostel SaaS ready).

## Technology Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS, shadcn/ui components, React Router, TanStack React Query, Recharts, Lucide Icons, IndexedDB (`idb`) + Web Crypto offline cache
- **Backend**: Node.js, Express.js, TypeScript, MongoDB Atlas + Mongoose (31 tenant-scoped models with compound, TTL, and partial unique indexes), Zod validation
- **Security**: JWT access tokens (15m), opaque refresh-token rotation with replay detection, bcryptjs password hashing, 8-role granular RBAC, account lockout, trusted device registry, bank account masking, AES-256-GCM KYC document & ID encryption
- **Desktop & Mobile Targets**: Electron + SQLite (`localRoomStore.ts`, `localResidentStore.ts` + `safeStorage`) (`apps/desktop`) & Installable Android PWA + IndexedDB (`apps/mobile`)

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Set `MONGODB_URI` in `.env` (or AI Studio Secrets) to your MongoDB Atlas or local MongoDB instance:
   ```env
   MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/sri_srinivasa_hms?retryWrites=true&w=majority"
   ```
3. Configure strong cryptographic secrets in `.env` for production:
   - `JWT_ACCESS_SECRET`
   - `JWT_REFRESH_SECRET`
   - `DOCUMENT_ENCRYPTION_KEY`
   - `BACKUP_ENCRYPTION_KEY`

## Commands
```bash
# Install dependencies
npm install

# Run full-stack Express + Vite server on port 3000
npm run dev

# TypeScript check
npm run lint

# Run automated verification suite (Models, Indexes, RBAC, Auth, Config, Room/Bed Allocation, Encrypted KYC, Soft-Vacate, SQLite, HTTP guards)
npm run test:phase6

# Production build
npm run build
```

## Phase Status
- **Phase 1**: Project architecture and setup *(Completed)*
- **Phase 2**: Hostel Management Dashboard + MongoDB Integration *(Completed)*
- **Phase 3**: Secure Authentication & Role-Based Access Control *(Completed)*
- **Phase 4**: Hostel Configuration and Business Settings *(Completed)*
- **Phase 5**: Room & Bed Management Module *(Completed)*
- **Phase 6**: Resident Management, Admissions & Encrypted KYC *(Completed — awaiting verification/approval before Phase 7)*
