# REST API & RBAC Specification

## 1. Base URL & Security Headers
- Base path: `/api/v1`
- Authentication: `Authorization: Bearer <short_lived_jwt>` (15-minute access token + HTTP-only/rotated 7-day refresh token).
- Tenant Isolation: Every query derives `hostelId` from the verified JWT/session context (Super Admin may switch hostels with explicit audit log entry).
- Idempotency: Mutating sync/payment/admission endpoints accept `Idempotency-Key: <uuid-v4>`.

## 2. Seven-Role Access Matrix
| Module / Action | Super Admin | Hostel Admin | Manager | Accountant | Receptionist | Warden | Resident |
|---|---|---|---|---|---|---|---|
| Multi-Hostel Provisioning | Full | — | — | — | — | — | — |
| Buildings, Rooms & Beds | Full | Full | Manage | View | View | Status | Own Room |
| Resident Admissions & Transfers | Full | Full | Full | View | Create/Edit | View | Own Profile |
| Aadhaar Document View | Full | Full | View | — | Upload Only | — | Own Only |
| Rent Generation & Payment Approval | Full | Full | — | Full | Entry Only | — | Submit Proof |
| Expenses & Salary Ledger | Full | Full | — | Full | — | — | — |
| Staff Attendance & Permissions | Full | Full | Manage | Salary View | — | — | — |
| Maintenance, Complaints & Visitors | Full | Full | Full | — | Visitors | Full | Submit Own |
| Encrypted Backup & Restore | Full | Full | — | — | — | — | — |

## 3. Core Endpoint Groups
- `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /devices/register`
- `GET/POST /hostels`, `PATCH /hostels/:id/upi-config`
- `GET/POST /buildings`, `GET/POST /rooms`, `PATCH /beds/:id/status`, `POST /allocations/transfer`
- `GET/POST /residents`, `POST /residents/:id/vacate`, `POST /residents/:id/documents`, `GET /documents/:docId/stream`
- `POST /billing/generate-monthly`, `GET/POST /payments`, `POST /payments/:id/approve`, `POST /payments/:id/reject`
- `GET/POST /expenses`, `GET /reports/monthly`, `GET /reports/quarterly`, `GET /exports/excel`
- `POST /sync/push`, `GET /sync/pull`, `GET /sync/conflicts`, `POST /sync/conflicts/:id/resolve`
- `POST /backups/create`, `GET /backups/history`, `POST /backups/:id/verify`, `POST /backups/:id/restore`
