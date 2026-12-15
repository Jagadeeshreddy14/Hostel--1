import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Electron Windows Desktop Secure Token & Trusted Offline Credential Store.
 * Integrates with Electron `safeStorage` (Windows DPAPI) via IPC while enforcing
 * `contextIsolation: true` and `nodeIntegration: false` in the BrowserWindow preload.
 */
export interface ElectronSafeStorage {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export interface SecureSessionVaultRecord {
  deviceId: string;
  userId: string;
  encryptedRefreshTokenB64: string;
  offlineCredentialSaltHex: string;
  offlineCredentialIvHex: string;
  offlineCredentialCipherHex: string;
  offlineExpiresAt: number;
  updatedAt: string;
}

export interface OfflineDesktopUserPayload {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  permissions: string[];
  organizationId: string;
  hostelId: string;
  hostelIds: string[];
  hostelName: string;
  hostelLocation: string;
}

export class DesktopSecureAuthStore {
  private readonly vaultPath: string;
  private readonly safeStorage?: ElectronSafeStorage;

  constructor(userDataDir: string, safeStorage?: ElectronSafeStorage) {
    this.vaultPath = path.join(userDataDir, 'hms-secure-auth.json');
    this.safeStorage = safeStorage;
  }

  private readVault(): Record<string, SecureSessionVaultRecord> {
    if (!fs.existsSync(this.vaultPath)) return {};
    try {
      const raw = fs.readFileSync(this.vaultPath, 'utf8');
      return JSON.parse(raw) as Record<string, SecureSessionVaultRecord>;
    } catch {
      return {};
    }
  }

  private writeVault(data: Record<string, SecureSessionVaultRecord>): void {
    fs.mkdirSync(path.dirname(this.vaultPath), { recursive: true });
    fs.writeFileSync(this.vaultPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  }

  private protectRefreshToken(rawToken: string): string {
    if (this.safeStorage?.isEncryptionAvailable()) {
      return this.safeStorage.encryptString(rawToken).toString('base64');
    }
    throw new Error('OS DPAPI / safeStorage encryption is required to store desktop refresh tokens.');
  }

  private unprotectRefreshToken(encoded: string): string {
    if (!encoded) return '';
    if (this.safeStorage?.isEncryptionAvailable()) {
      return this.safeStorage.decryptString(Buffer.from(encoded, 'base64'));
    }
    throw new Error('OS DPAPI / safeStorage encryption unavailable.');
  }

  public saveTrustedSession(params: {
    identifier: string;
    password: string;
    refreshToken: string;
    deviceId: string;
    user: OfflineDesktopUserPayload;
    offlineTtlMs?: number;
  }): void {
    const key = params.identifier.trim().toLowerCase();
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const derivedKey = crypto.scryptSync(params.password, salt, 32, { N: 16384, r: 8, p: 1 });
    const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
    const serialized = JSON.stringify({ user: params.user, deviceId: params.deviceId });
    const encrypted = Buffer.concat([cipher.update(serialized, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const combinedCipher = Buffer.concat([encrypted, authTag]);

    const vault = this.readVault();
    vault[key] = {
      deviceId: params.deviceId,
      userId: params.user.id,
      encryptedRefreshTokenB64: this.protectRefreshToken(params.refreshToken),
      offlineCredentialSaltHex: salt.toString('hex'),
      offlineCredentialIvHex: iv.toString('hex'),
      offlineCredentialCipherHex: combinedCipher.toString('hex'),
      offlineExpiresAt: Date.now() + (params.offlineTtlMs ?? 72 * 60 * 60 * 1000),
      updatedAt: new Date().toISOString(),
    };
    this.writeVault(vault);
  }

  public getRefreshToken(identifier: string): string | null {
    const record = this.readVault()[identifier.trim().toLowerCase()];
    if (!record) return null;
    return this.unprotectRefreshToken(record.encryptedRefreshTokenB64);
  }

  public verifyOfflineDesktopLogin(
    identifier: string,
    password: string
  ): { user: OfflineDesktopUserPayload; deviceId: string } {
    const key = identifier.trim().toLowerCase();
    const vault = this.readVault();
    const record = vault[key];
    if (!record) {
      throw new Error('This device has not been previously authenticated for offline sign-in.');
    }
    if (Date.now() > record.offlineExpiresAt) {
      delete vault[key];
      this.writeVault(vault);
      throw new Error('Offline desktop trust window expired. Connect to internet to re-verify.');
    }

    const salt = Buffer.from(record.offlineCredentialSaltHex, 'hex');
    const iv = Buffer.from(record.offlineCredentialIvHex, 'hex');
    const combined = Buffer.from(record.offlineCredentialCipherHex, 'hex');
    const encrypted = combined.subarray(0, combined.length - 16);
    const authTag = combined.subarray(combined.length - 16);

    const derivedKey = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as { user: OfflineDesktopUserPayload; deviceId: string };
  }

  public revokeUserSession(userId: string): void {
    const vault = this.readVault();
    let changed = false;
    for (const [key, record] of Object.entries(vault)) {
      if (record.userId === userId) {
        delete vault[key];
        changed = true;
      }
    }
    if (changed) this.writeVault(vault);
  }

  public clearAll(): void {
    if (fs.existsSync(this.vaultPath)) {
      fs.unlinkSync(this.vaultPath);
    }
  }
}

export const DESKTOP_AUTH_IPC_CHANNELS = {
  SAVE_TRUSTED_SESSION: 'hms:auth:save-trusted-session',
  GET_REFRESH_TOKEN: 'hms:auth:get-refresh-token',
  VERIFY_OFFLINE_LOGIN: 'hms:auth:verify-offline-login',
  REVOKE_USER_SESSION: 'hms:auth:revoke-user-session',
  CLEAR_ALL: 'hms:auth:clear-all',
} as const;
