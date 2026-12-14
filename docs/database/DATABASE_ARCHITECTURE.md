# Database Architecture — MongoDB Cloud & Offline Mirrors (Phase 2)

## 1. Three-Tier Storage Strategy
| Layer | Engine | ODM / Driver | Role |
|---|---|---|---|
| Central Cloud | MongoDB 7+ / Atlas | Mongoose 9 | Authoritative multi-hostel SaaS database |
| Windows Desktop | SQLite 3 (WAL) | `better-sqlite3` | Local offline-first operational mirror & outbox |
| Android Mobile PWA | IndexedDB | `idb` | Cached read models & offline mobile outbox |

## 2. Mongoose Collections & Indexes (`server/models/`)
Every hostel-scoped collection includes `organizationId` and `hostelId` ObjectId references with compound indexes:
- **Tenancy**: `Organization`, `Hostel` (`{ organizationId, code }` unique), `Role` (`{ organizationId, name }` unique), `User` (`{ organizationId, email }` unique)
- **Infrastructure**: `Room` (`{ hostelId, building, roomNumber }` unique), `Bed` (`{ hostelId, roomId, bedCode }` unique), `Allocation` (partial unique `{ bedId }` where `isActive: true` to block duplicate bed booking)
- **Residents & KYC**: `Resident` (`{ hostelId, residentCode }` unique, text index on name/mobile/code; vacated records archived, never deleted), `Admission`, `VacatingRecord`, `Document` (`{ hostelId, ownerType, ownerId }`)
- **Finance**: `RentInvoice` (`{ hostelId, residentId, billingMonth }` unique), `Payment` (partial unique `{ hostelId, idempotencyKey }`; unapproved screenshots remain `PENDING_APPROVAL`), `Expense`
- **Operations & Sync**: `Staff`, `Attendance` (`{ hostelId, staffId, date }` unique), `Maintenance`, `Visitor`, `FoodMenu` (`{ hostelId, dayOfWeek }` unique), `Notification`, `AuditLog`, `Device`, `SyncEvent` (`{ hostelId, idempotencyKey }` unique)
