export type OutboxOperationStatus =
  | 'PENDING'
  | 'IN_FLIGHT'
  | 'SYNCED'
  | 'CONFLICT_REQUIRES_REVIEW'
  | 'FAILED_RETRYABLE';

export type SyncEntityType =
  | 'RESIDENT'
  | 'BED_ALLOCATION'
  | 'PAYMENT_ENTRY'
  | 'EXPENSE'
  | 'MAINTENANCE_REQUEST'
  | 'COMPLAINT'
  | 'VISITOR_LOG'
  | 'STAFF_ATTENDANCE';

export interface TransactionalOutboxEntry<TPayload = Record<string, unknown>> {
  outboxId: string;
  idempotencyKey: string;
  hostelId: string;
  deviceId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'CREATE' | 'UPDATE' | 'TRANSFER';
  expectedVersion: number;
  payload: TPayload;
  status: OutboxOperationStatus;
  retryCount: number;
  createdAt: string;
  lastAttemptAt?: string | null;
  conflictReason?: string | null;
}

export interface SyncSafetyRules {
  requireServerValidationForBedAllocation: true;
  requireServerApprovalForPayments: true;
  forbidSilentConflictOverwrite: true;
  maxExponentialBackoffAttempts: number;
}

export const DEFAULT_SYNC_SAFETY_RULES: SyncSafetyRules = {
  requireServerValidationForBedAllocation: true,
  requireServerApprovalForPayments: true,
  forbidSilentConflictOverwrite: true,
  maxExponentialBackoffAttempts: 5,
};
