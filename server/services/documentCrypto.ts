import crypto from 'node:crypto';

/**
 * Server-side AES-256-GCM encryption for Protected KYC Documents (Aadhaar, PAN, Photos, Agreements)
 * and Aadhaar/ID number masking. Never stores or exposes raw encryption keys to the browser.
 */
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getDocumentEncryptionKey(): Buffer {
  const configured = (process.env.DOCUMENT_ENCRYPTION_KEY ?? '').trim();
  if (!configured) {
    return EPHEMERAL_FALLBACK_KEY;
  }
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }
  return crypto.createHash('sha256').update(configured, 'utf8').digest();
}

export interface EncryptedDocumentPayload {
  encryptedDataB64: string;
  ivHex: string;
  authTagHex: string;
  checksumSha256: string;
  byteSize: number;
}

export function encryptDocumentContent(plainTextOrB64: string): EncryptedDocumentPayload {
  const key = getDocumentEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const inputBuffer = Buffer.from(plainTextOrB64, 'utf8');
  const encrypted = Buffer.concat([cipher.update(inputBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const checksumSha256 = crypto.createHash('sha256').update(inputBuffer).digest('hex');

  return {
    encryptedDataB64: encrypted.toString('base64'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    checksumSha256,
    byteSize: inputBuffer.byteLength,
  };
}

export function decryptDocumentContent(payload: {
  encryptedDataB64: string;
  ivHex: string;
  authTagHex: string;
}): string {
  const key = getDocumentEncryptionKey();
  const iv = Buffer.from(payload.ivHex, 'hex');
  const authTag = Buffer.from(payload.authTagHex, 'hex');
  const encrypted = Buffer.from(payload.encryptedDataB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskIdNumber(rawIdNumber: string): string {
  const clean = rawIdNumber.replace(/[\s-]/g, '').trim();
  if (!clean) return '';
  if (clean.length <= 4) {
    return `XXXX-${clean}`;
  }
  const last4 = clean.slice(-4);
  if (/^\d{12}$/.test(clean)) {
    return `XXXX-XXXX-${last4}`;
  }
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${last4}`;
}
