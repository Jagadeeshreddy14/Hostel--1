# REST API & RBAC Specification (Phases 1–6)

## 1. Base URL & Security Headers
- Base path: `/api`
- Authentication: `Authorization: Bearer <short_lived_jwt>` (15-minute access token + rotated 7-day opaque refresh token via `Session` store with device binding).
- Tenant Isolation: Every query derives `organizationId` and `hostelId` from the verified JWT/session context (`SUPER_ADMIN` and `HOSTEL_OWNER` may switch between authorized hostels with explicit audit logging).
- Audit Logging: All authentication events, RBAC updates, device revocations, hostel profile changes, building/floor edits, rent plan revisions, payment settings updates, policy publications, and protected KYC document decryptions are recorded in `AuditLog`.

## 2. Eight-Role Access Matrix
| Module / Action | Super Admin | Hostel Owner | Hostel Admin | Hostel Manager | Accountant | Receptionist | Warden | Resident |
|---|---|---|---|---|---|---|---|---|
| SaaS Orgs & Subscriptions | Full | — | — | — | — | — | — | — |
| Users, Roles & Devices | Full | Full | Users/Devices | — | — | — | — | Own Devices |
| Hostel Profile & General Settings | Full | Full | Full | — | — | — | — | — |
| Buildings & Floors | Full | Full | Full | View | — | — | — | — |
| Hostel Facilities | Full | Full | Full | View | View | View | View | View |
| Rent Plans & Pricing Revisions | Full | Full | Full | — | View | View | — | — |
| Payment Settings (Bank Account) | Full (Unmasked) | Full (Unmasked) | Full (Unmasked) | — | View (Unmasked) | View (Masked) | — | View (Masked) |
| Hostel Policies | Full (All) | Full (All) | Full (All) | View | View | View | View | View (Published) |
| Rooms, Beds & Transfers | Full | Full | Full | Full | View | Allocate & View | Maint. & View | Own Room & Bed |
| Resident Admissions, KYC & Vacating | Full | Full | Full | Full | View (No KYC Write) | Onboard & Upload KYC | View | Own Profile & KYC |
| Payments & Financial Approvals | Full | Full | Full | — | Approve | Submit | — | Submit Proof |
| Expenses, Staff, Attendance, Visitors | Full | Full | Full | Ops/Staff | Expenses/Reports | Visitors | Attendance/Visitors | Maintenance |

## 3. Core Endpoint Groups

### Authentication, Users & Devices (Phase 3)
- `POST /api/auth/login` (email or 10-digit mobile + password + device fingerprint; locks on 5th failed attempt with HTTP `423`)
- `POST /api/auth/refresh` (refresh token rotation with replay/revocation detection)
- `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET/POST /api/users`, `PATCH /api/users/:id`, `POST /api/users/:id/deactivate`
- `GET /api/roles`, `PATCH /api/roles/:id`, `GET /api/permissions`
- `GET /api/devices`, `DELETE /api/devices/:id`

### Hostel Configuration & Business Settings (Phase 4)
- `GET/POST /api/hostels`, `GET/PATCH /api/hostels/:id` (hostel profile, branding, address, business GSTIN/reg, working hours, visitor timings, emergency contacts, reminders, `INR` / `DD-MM-YYYY` / `Asia/Kolkata`)
- `GET/POST /api/buildings`, `PATCH/DELETE /api/buildings/:id` (prevents delete/archive with HTTP `409` if active room allocations exist)
- `GET/POST /api/floors`, `PATCH /api/floors/:id` (supports basement `-5..-1`, ground `0`, and upper floors with live room & bed occupancy summary)
- `GET/POST /api/facilities`, `POST /api/facilities/seed-defaults`, `PATCH /api/facilities/:id` (12 built-in + custom facilities with descriptions & images)
- `GET/POST /api/rent-plans`, `PATCH /api/rent-plans/:id` (1–4 sharing & custom tier labels; revisions automatically preserve prior plan as `HISTORICAL` without altering existing `RentInvoice` records)
- `GET/PATCH /api/payment-settings` (UPI ID, bank details, QR image, payment methods, instructions; masks account numbers `****1234` for unauthorized roles and enforces verification before completion)
- `GET/POST /api/hostel-policies`, `PATCH /api/hostel-policies/:id` (8 policy sections, resident portal visibility when `PUBLISHED`, versioned revision history marking superseded revisions `SUPERSEDED`)

### Room & Bed Management (Phase 5)
- `GET /api/rooms`, `GET /api/rooms/:id`, `POST /api/rooms`, `PUT/PATCH /api/rooms/:id`, `PATCH /api/rooms/:id/status`, `DELETE /api/rooms/:id` (delete blocked with HTTP `409` if active allocations or invoice/admission dependencies exist)
- `GET /api/beds`, `GET /api/beds/:id`, `GET /api/rooms/:roomId/beds`, `POST /api/beds`, `PUT/PATCH /api/beds/:id`, `PATCH /api/beds/:id/status` (validates room capacity and prevents duplicate bed codes)
- `GET /api/allocations`, `GET /api/allocations/:id`, `POST /api/allocations` (atomic claim with concurrency & double-booking guards, plus authorized override for `RESERVED`), `POST /api/allocations/:id/vacate`, `GET /api/residents/:residentId/allocations`
- `POST /api/bed-transfers`, `GET /api/bed-transfers`, `GET /api/residents/:residentId/bed-transfers` (transactional transfer preserving prior allocation history)
- `GET /api/dashboard/room-occupancy`, `GET /api/dashboard/available-beds`

### Resident Management, Admissions & Encrypted KYC (Phase 6)
- `GET /api/residents/stats/summary` (total, active, notice period, vacated archive, pending/verified KYC, monthly admissions)
- `GET /api/residents`, `GET /api/residents/:id`, `POST /api/residents`, `PATCH /api/residents/:id` (stores masked ID + AES-256-GCM encrypted ID cipher; `RESIDENT` role strictly isolated to own record)
- `POST /api/residents/:id/notice` (transitions `ACTIVE` → `NOTICE_PERIOD` with expected vacating date)
- `POST /api/residents/:id/vacate` (soft-vacate archive with deposit settlement breakdown, bed release to `AVAILABLE`, and permanent retention of resident/financial/allocation records)
- `GET/POST /api/residents/:id/documents`, `GET /api/documents/:id/download`, `PATCH /api/residents/:id/kyc` (AES-256-GCM encryption at rest, SHA-256 checksum verification, RBAC + self-resident ownership check, and `VIEW_PROTECTED_DOCUMENT` audit logging)
- `GET/POST /api/admissions`, `POST /api/admissions/:id/cancel` (transactional admission confirmation with `ADM-YYYY-XXXX` numbering, rent plan binding, and atomic bed lock)

### Operations, Finance & Sync (Phase 2 & Offline Push)
- `GET /api/dashboard/summary`, `GET /api/settings`, `PATCH /api/settings`
- `GET/POST /api/payments`, `POST /api/payments/:id/approve`, `POST /api/payments/:id/reject`
- `GET/POST /api/expenses`, `GET/POST /api/staff`, `GET/POST /api/attendance`, `GET/POST /api/maintenance`, `GET/POST /api/visitors`, `GET/POST /api/food-menu`
- `GET /api/reports/summary`, `GET /api/notifications`, `GET /api/audit-logs`, `POST /api/sync/push` (supports `RESIDENT`, `ADMISSION`, `BED_ALLOCATION`, `ROOM`, `BED`, `VISITOR`, `MAINTENANCE`, `EXPENSE`, `ATTENDANCE`), `POST /api/sync/batch`

