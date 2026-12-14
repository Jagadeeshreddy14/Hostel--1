# Testing, Sync Verification & Backup Strategy

## 1. Automated Verification Matrix
- **Unit Tests**: Validation schemas (`@hms/validation`), RBAC guard rules, rent balance & partial payment math, idempotency key deduplication.
- **API Integration Tests**: Supertest against isolated test PostgreSQL schema verifying:
  - Concurrent bed allocation attempts fail safely (`409 Conflict`) without double-booking.
  - Payment screenshot upload does not reduce pending balance until Admin approval.
  - Vacated resident records reject hard deletion and preserve ledger integrity.
  - Aadhaar endpoints return `401`/`403` without valid role-authorized JWT.
- **Offline & Conflict Simulation**:
  - Desktop SQLite outbox queues mutations offline, reconnects, deduplicates via `Idempotency-Key`, and surfaces conflicts rather than overwriting.
- **Electron Security Tests**:
  - Assert `contextIsolation: true`, `nodeIntegration: false`, and strict IPC channel allowlists.

## 2. Encrypted Backup & Restore Architecture
- **Local Desktop Backups**: Scheduled daily SQLite hot-backup (`VACUUM INTO`) compressed and encrypted with AES-256-GCM + SHA-256 integrity checksum.
- **Cloud Backups**: Automated nightly PostgreSQL snapshot encrypted with `BACKUP_ENCRYPTION_KEY` and checksum-verified.
- **Manual Backup & Verification**: Admin can trigger an on-demand backup, run cryptographic checksum & decryption dry-run verification, and restore into a staging validation pass before cutover.
