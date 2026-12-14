# Sri Srinivasa Boys Hostel — Management System (Phase 2)

Commercial-grade, offline-capable, multi-device Hostel Management System for **Sri Srinivasa Boys Hostel, Dilsukhnagar, Hyderabad** (150-bed initial capacity, multi-hostel SaaS ready).

## Technology Stack (Phase 2)
- **Frontend**: React 19, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack React Query, Recharts, Lucide Icons, IndexedDB (`idb`)
- **Backend**: Node.js, Express.js, TypeScript, MongoDB + Mongoose (23 tenant-scoped models with compound & partial unique indexes)
- **Desktop & Mobile Targets**: Electron + SQLite (`apps/desktop`) & Installable Android PWA + IndexedDB (`apps/mobile`)

## Environment Setup
1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Set `MONGODB_URI` in `.env` (or AI Studio Secrets) to your MongoDB Atlas or local MongoDB instance:
   ```env
   MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/sri_srinivasa_hms?retryWrites=true&w=majority"
   ```
3. Optionally configure `JWT_ACCESS_SECRET` (if unset in dev, an ephemeral cryptographic key is generated per process).

## Commands
```bash
# Install dependencies
npm install

# Run full-stack Express + Vite server on port 3000
npm run dev

# TypeScript check
npm run lint

# Run Phase 2 automated test suite (Mongoose models, indexes, RBAC, isolation, HTTP routes)
npm run test:phase2

# Production build
npm run build
```

## Phase Status
- **Phase 1**: Project architecture and setup *(Completed)*
- **Phase 2**: Hostel Management Dashboard + MongoDB Integration *(Completed — awaiting verification/approval before Phase 3)*
