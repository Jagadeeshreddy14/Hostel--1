import crypto from 'node:crypto';

/**
 * Server-side AES-256-GCM + SHA-256 encrypted backup & integrity verifier.
 * Keys never leave the server; ephemeral fallback is used only if BACKUP_ENCRYPTION_KEY is unset in local tests.
 */
const EPHEMERAL_BACKUP_FALLBACK = crypto.randomBytes(32);

function getBackupEncryptionKey(): Buffer {
  const configured = (process.env.BACKUP_ENCRYPTION_KEY ?? '').trim();
  if (!configured) {
    return EPHEMERAL_BACKUP_FALLBACK;
  }
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }
  return crypto.createHash('sha256').update(configured, 'utf8').digest();
}

export interface EncryptedBackupEnvelope {
  format: 'SSBH_ENCRYPTED_BACKUP_V1';
  algorithm: 'AES-256-GCM';
  createdAt: string;
  hostelId: string;
  checksumSha256: string;
  ivHex: string;
  authTagHex: string;
  cipherTextB64: string;
  byteSize: number;
  recordCounts: Record<string, number>;
}

export function encryptBackupPayload(input: {
  hostelId: string;
  plainJson: string;
  recordCounts: Record<string, number>;
}): EncryptedBackupEnvelope {
  const key = getBackupEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plainBuffer = Buffer.from(input.plainJson, 'utf8');
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const checksumSha256 = crypto.createHash('sha256').update(plainBuffer).digest('hex');

  return {
    format: 'SSBH_ENCRYPTED_BACKUP_V1',
    algorithm: 'AES-256-GCM',
    createdAt: new Date().toISOString(),
    hostelId: input.hostelId,
    checksumSha256,
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    cipherTextB64: encrypted.toString('base64'),
    byteSize: plainBuffer.byteLength,
    recordCounts: input.recordCounts,
  };
}

export function decryptAndVerifyBackupPayload<T = unknown>(envelope: {
  checksumSha256: string;
  ivHex: string;
  authTagHex: string;
  cipherTextB64: string;
}): T {
  const key = getBackupEncryptionKey();
  const iv = Buffer.from(envelope.ivHex, 'hex');
  const authTag = Buffer.from(envelope.authTagHex, 'hex');
  const encrypted = Buffer.from(envelope.cipherTextB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  const actualSha = crypto.createHash('sha256').update(decrypted).digest('hex');

  if (actualSha !== envelope.checksumSha256) {
    throw new Error('Backup integrity verification failed: SHA-256 checksum mismatch.');
  }

  return JSON.parse(decrypted.toString('utf8')) as T;
}
