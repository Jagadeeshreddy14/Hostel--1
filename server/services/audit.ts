import type { ClientSession } from 'mongoose';
import { AuditLog } from '../models/index.ts';

interface AuditInput {
  organizationId: string;
  hostelId: string;
  actorId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  session?: ClientSession | null;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const doc = new AuditLog({
      organizationId: input.organizationId,
      hostelId: input.hostelId,
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      details: input.details ?? {},
      ipAddress: input.ipAddress ?? '',
    });
    await doc.save({ session: input.session ?? undefined });
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit entry:', err instanceof Error ? err.message : err);
  }
}
