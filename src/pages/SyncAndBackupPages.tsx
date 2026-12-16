import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend, flushOfflineOutbox } from '../lib/apiClient';
import {
  getSyncMetadata,
  listPendingOutbox,
  resolveOutboxConflict,
  type OutboxMutation,
} from '../lib/offlineDb';
import { formatDateShort } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

export const SyncCenterPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [outboxItems, setOutboxItems] = useState<OutboxMutation[]>([]);
  const [syncMeta, setSyncMeta] = useState<{
    lastSyncAt: string | null;
    pendingCount: number;
    conflictCount: number;
  }>({ lastSyncAt: null, pendingCount: 0, conflictCount: 0 });
  const [isSyncing, setIsSyncing] = useState(false);

  const loadLocalOutbox = async () => {
    const [items, meta] = await Promise.all([listPendingOutbox(), getSyncMetadata()]);
    setOutboxItems(items);
    setSyncMeta(meta);
  };

  useEffect(() => {
    void loadLocalOutbox();
  }, []);

  const syncStatusQuery = useQuery({
    queryKey: ['sync-status'],
    queryFn: () =>
      apiGet<{
        devices: Array<{
          _id: string;
          deviceName: string;
          deviceType: string;
          lastSyncAt: string | null;
          isTrusted: boolean;
        }>;
        recentEvents: Array<{
          _id: string;
          entityType: string;
          operation: string;
          status: 'APPLIED' | 'CONFLICT' | 'FAILED';
          conflictReason: string;
          syncedAt: string;
        }>;
      }>('/api/sync/status'),
  });

  const handlePushNow = async () => {
    setIsSyncing(true);
    try {
      const result = await flushOfflineOutbox();
      await loadLocalOutbox();
      await queryClient.invalidateQueries({ queryKey: ['sync-status'] });
      toast.success(
        `Sync finished: ${result.applied} applied, ${result.conflicts} conflict(s) flagged.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync push failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDismiss = async (id: string) => {
    await resolveOutboxConflict(id);
    await loadLocalOutbox();
    toast.success('Local queue entry cleared.');
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082B59]">
              Offline Queue &amp; Conflict Resolution
            </h2>
            <p className="text-xs text-[#5E6C84]">
              Idempotent multi-device synchronization with cloud precedence conflict safety.
            </p>
          </div>
          <Button
            variant="emerald"
            onClick={() => void handlePushNow()}
            disabled={isSyncing || (typeof navigator !== 'undefined' && !navigator.onLine)}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Outbox Now'}</span>
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Local Pending Operations</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#082B59]">
              {syncMeta.pendingCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Flagged Local Conflicts</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
              {syncMeta.conflictCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Last Cloud Sync</div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-[#16A36A]">
              {syncMeta.lastSyncAt ? formatDateShort(syncMeta.lastSyncAt) : 'Not synced yet'}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Browser IndexedDB Outbox</CardTitle>
          <CardDescription>
            Offline mutations queued on this terminal awaiting or requiring resolution
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entity</TableHead>
                <TableHead>Operation</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Details / Conflict Reason</TableHead>
                <TableHead>Queued At</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outboxItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                    All local operations are synchronized with cloud storage.
                  </TableCell>
                </TableRow>
              ) : (
                outboxItems.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium text-[#082B59]">{item.entityType}</TableCell>
                    <TableCell className="font-mono text-xs">{item.operation}</TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-semibold ${
                          item.status === 'PENDING' ? 'text-[#16A36A]' : 'text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 max-w-sm truncate">
                      {item.errorMessage || JSON.stringify(item.payload)}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {formatDateShort(item.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDismiss(item.id)}
                        title="Discard local queue item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Dismiss</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cloud Sync Audit Log</CardTitle>
          <CardDescription>
            Recent idempotent sync events processed by the hostel API server
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entity</TableHead>
                <TableHead>Operation</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Conflict / Reason</TableHead>
                <TableHead>Synced At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(syncStatusQuery.data?.recentEvents.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-slate-500">
                    No cloud sync events recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                syncStatusQuery.data?.recentEvents.map((ev) => (
                  <TableRow key={ev._id}>
                    <TableCell className="font-medium text-[#082B59]">{ev.entityType}</TableCell>
                    <TableCell className="font-mono text-xs">{ev.operation}</TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-semibold ${
                          ev.status === 'APPLIED'
                            ? 'text-[#16A36A]'
                            : ev.status === 'CONFLICT'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {ev.conflictReason || 'Synced cleanly'}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {formatDateShort(ev.syncedAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

interface BackupEnvelopePreview {
  format: 'SSBH_ENCRYPTED_BACKUP_V1';
  algorithm: 'AES-256-GCM';
  createdAt: string;
  hostelId: string;
  checksumSha256: string;
  ivHex: string;
  authTagHex: string;
  cipherTextB64: string;
  byteSize?: number;
  recordCounts?: Record<string, number>;
}

export const BackupsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState('');
  const [uploadedEnvelope, setUploadedEnvelope] = useState<BackupEnvelopePreview | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    hostelName?: string;
    exportedAt?: string;
    checksumSha256?: string;
    recordCounts?: Record<string, number>;
    error?: string;
  } | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const backupsQuery = useQuery({
    queryKey: ['backups-history'],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          fileName: string;
          algorithm: string;
          checksumSha256: string;
          byteSize: number;
          totalRecords: number;
          status: string;
          notes: string;
          createdAt: string;
          createdBy?: { name?: string };
        }>;
      }>('/api/backups'),
  });

  const exportMutation = useMutation({
    mutationFn: () =>
      apiSend<{
        backupRecord: { fileName: string; totalRecords: number };
        encryptedBackup: BackupEnvelopePreview;
      }>('/api/backups/export', 'POST', { notes }),
    onSuccess: (res) => {
      const json = JSON.stringify(res.encryptedBackup, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.backupRecord.fileName;
      a.click();
      URL.revokeObjectURL(url);
      setNotes('');
      toast.success(`Encrypted backup exported (${res.backupRecord.totalRecords} records).`);
      void queryClient.invalidateQueries({ queryKey: ['backups-history'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Backup export failed.'),
  });

  const verifyMutation = useMutation({
    mutationFn: () =>
      apiSend<{
        valid: boolean;
        hostelName: string;
        exportedAt: string;
        checksumSha256: string;
        recordCounts: Record<string, number>;
      }>('/api/backups/verify', 'POST', { encryptedBackup: uploadedEnvelope }),
    onSuccess: (res) => {
      setVerifyResult(res);
      toast.success('AES-256-GCM & SHA-256 integrity verification passed.');
      void queryClient.invalidateQueries({ queryKey: ['backups-history'] });
    },
    onError: (err) => {
      setVerifyResult({
        valid: false,
        error: err instanceof Error ? err.message : 'Integrity verification failed.',
      });
      toast.error(err instanceof Error ? err.message : 'Backup verification failed.');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () =>
      apiSend<{ restored: boolean; restoredCounts: Record<string, number> }>(
        '/api/backups/restore',
        'POST',
        { encryptedBackup: uploadedEnvelope, confirmRestore: true }
      ),
    onSuccess: () => {
      toast.success('Verified backup restored cleanly to hostel database.');
      setConfirmRestore(false);
      void queryClient.invalidateQueries();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Restore failed.'),
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupEnvelopePreview;
      if (parsed.format !== 'SSBH_ENCRYPTED_BACKUP_V1' || !parsed.cipherTextB64) {
        throw new Error('Unrecognized file format. Select a .ssbh.json encrypted backup archive.');
      }
      setUploadedEnvelope(parsed);
      setUploadedFileName(file.name);
      setVerifyResult(null);
      setConfirmRestore(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to parse backup file.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DatabaseBackup className="h-4 w-4 text-[#16A36A]" />
              <span>Export Encrypted Hostel Snapshot</span>
            </CardTitle>
            <CardDescription>
              Generates an AES-256-GCM encrypted archive with SHA-256 checksum verification. Passwords and raw tokens are automatically excluded.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Backup Notes (Optional)</Label>
              <Input
                placeholder="e.g. Monthly Pre-Billing Archive - Dec 2026"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button
              variant="emerald"
              onClick={() => exportMutation.mutate()}
              disabled={exportMutation.isPending}
              className="w-full sm:w-auto"
            >
              <Download className="h-4 w-4" />
              <span>
                {exportMutation.isPending
                  ? 'Encrypting Snapshot...'
                  : 'Create & Download AES-256 Backup'}
              </span>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#082B59]" />
              <span>Verify Integrity &amp; Restore Archive</span>
            </CardTitle>
            <CardDescription>
              Validate AES-256-GCM auth tag and SHA-256 checksum before restoring records safely.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Select Encrypted Backup File (.ssbh.json)</Label>
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:border-[#16A36A]">
                <Upload className="h-4 w-4 text-slate-500" />
                <span className="truncate">
                  {uploadedFileName || 'Choose .ssbh.json encrypted backup...'}
                </span>
                <input
                  type="file"
                  accept=".json,.ssbh.json,application/json"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedEnvelope && (
              <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="font-mono text-[11px] text-slate-600 break-all">
                  SHA-256: {uploadedEnvelope.checksumSha256}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => verifyMutation.mutate()}
                    disabled={verifyMutation.isPending}
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    <span>{verifyMutation.isPending ? 'Verifying...' : 'Verify Checksum'}</span>
                  </Button>
                </div>

                {verifyResult && (
                  <div
                    className={`rounded border p-2.5 text-xs ${
                      verifyResult.valid
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    {verifyResult.valid ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verified: {verifyResult.hostelName}</span>
                        </div>
                        <div className="text-[11px]">
                          Exported {verifyResult.exportedAt ? formatDateShort(verifyResult.exportedAt) : ''} ·{' '}
                          {Object.values(verifyResult.recordCounts || {}).reduce((s, n) => s + n, 0)} records intact
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{verifyResult.error}</span>
                      </div>
                    )}
                  </div>
                )}

                {verifyResult?.valid && (
                  <div className="space-y-2 border-t border-slate-200 pt-2">
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={confirmRestore}
                        onChange={(e) => setConfirmRestore(e.target.checked)}
                        className="accent-[#16A36A]"
                      />
                      <span>Restore missing operational records from this verified archive</span>
                    </label>
                    <Button
                      type="button"
                      variant="emerald"
                      size="sm"
                      disabled={!confirmRestore || restoreMutation.isPending}
                      onClick={() => restoreMutation.mutate()}
                    >
                      {restoreMutation.isPending ? 'Restoring...' : 'Restore Verified Snapshot'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Encrypted Backup Audit History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Archive File</TableHead>
                <TableHead>Encryption</TableHead>
                <TableHead>Records</TableHead>
                <TableHead>SHA-256 Digest</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(backupsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-slate-500">
                    No encrypted backups created yet.
                  </TableCell>
                </TableRow>
              ) : (
                backupsQuery.data?.items.map((b) => (
                  <TableRow key={b._id}>
                    <TableCell className="font-medium text-[#082B59]">{b.fileName}</TableCell>
                    <TableCell className="font-mono text-xs">{b.algorithm}</TableCell>
                    <TableCell className="tabular-nums">{b.totalRecords}</TableCell>
                    <TableCell className="font-mono text-xs text-slate-600">
                      {b.checksumSha256.slice(0, 16)}...
                    </TableCell>
                    <TableCell className="font-medium text-[#16A36A]">{b.status}</TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {formatDateShort(b.createdAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
