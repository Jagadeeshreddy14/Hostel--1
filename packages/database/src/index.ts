export type DatabaseEngineTarget = 'POSTGRESQL_CLOUD' | 'SQLITE_DESKTOP' | 'INDEXEDDB_MOBILE';

export interface TenantScopedRecord {
  id: string;
  hostelId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
}

export interface DatabaseConnectionPolicy {
  engine: DatabaseEngineTarget;
  supportsTransactions: boolean;
  authoritativeForBedAllocation: boolean;
  authoritativeForPaymentVerification: boolean;
  encryptionAtRest: boolean;
}

export const DATABASE_POLICIES: Record<DatabaseEngineTarget, DatabaseConnectionPolicy> = {
  POSTGRESQL_CLOUD: {
    engine: 'POSTGRESQL_CLOUD',
    supportsTransactions: true,
    authoritativeForBedAllocation: true,
    authoritativeForPaymentVerification: true,
    encryptionAtRest: true,
  },
  SQLITE_DESKTOP: {
    engine: 'SQLITE_DESKTOP',
    supportsTransactions: true,
    authoritativeForBedAllocation: false,
    authoritativeForPaymentVerification: false,
    encryptionAtRest: true,
  },
  INDEXEDDB_MOBILE: {
    engine: 'INDEXEDDB_MOBILE',
    supportsTransactions: true,
    authoritativeForBedAllocation: false,
    authoritativeForPaymentVerification: false,
    encryptionAtRest: false,
  },
};
