import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Laptop, LogOut, Smartphone, Globe, ShieldX } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface DeviceItem {
  _id: string;
  deviceId: string;
  deviceName: string;
  deviceType: 'WINDOWS_DESKTOP' | 'ANDROID_PWA' | 'WEB';
  lastSeenAt: string;
  isTrusted: boolean;
  userId?: { _id: string; name: string; email: string; role: string };
}

interface SessionItem {
  _id: string;
  deviceId: string;
  expiresAt: string;
  revokedAt: string | null;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  isActive: boolean;
  userId?: { name: string; email: string; role: string };
}

interface DevicesResponse {
  currentDeviceId: string;
  currentSessionId: string;
  devices: DeviceItem[];
  sessions: SessionItem[];
}

export const DevicesSessionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { authMode, logoutAllDevices } = useAuth();
  const [revokeTarget, setRevokeTarget] = useState<DeviceItem | null>(null);

  const devicesQuery = useQuery({
    queryKey: ['devices-sessions'],
    queryFn: () => apiGet<DevicesResponse>('/api/devices'),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/devices/${id}`, 'DELETE'),
    onSuccess: () => {
      toast.success('Device untrusted and all active sessions on that device revoked.');
      setRevokeTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['devices-sessions'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Revoke failed.'),
  });

  const renderDeviceIcon = (type: DeviceItem['deviceType']) => {
    if (type === 'WINDOWS_DESKTOP') return <Laptop className="h-4 w-4 text-[#082B59]" />;
    if (type === 'ANDROID_PWA') return <Smartphone className="h-4 w-4 text-[#16A36A]" />;
    return <Globe className="h-4 w-4 text-[#5E6C84]" />;
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#082B59]">
              Trusted Devices &amp; Active Sessions
            </h2>
            <p className="text-xs text-[#5E6C84]">
              Remotely untrust any Windows desktop, Android PWA, or browser session to immediately block future requests.
            </p>
          </div>
          <Button
            variant="destructive"
            size="sm"
            disabled={authMode === 'OFFLINE_TRUSTED'}
            onClick={() => void logoutAllDevices()}
            className="whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out All My Devices
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Registered Devices</CardTitle>
          <CardDescription>
            Revoking a device sets <span className="font-mono">isTrusted = false</span> and invalidates all active sessions for that device.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Device</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Platform</TableHead>
                <TableHead>Last Seen</TableHead>
                <TableHead>Trust Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devicesQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (devicesQuery.data?.devices.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    No registered devices found.
                  </TableCell>
                </TableRow>
              ) : (
                devicesQuery.data?.devices.map((d) => {
                  const isCurrent = d.deviceId === devicesQuery.data?.currentDeviceId;
                  return (
                    <TableRow key={d._id}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          {renderDeviceIcon(d.deviceType)}
                          <div>
                            <div className="font-medium text-[#082B59]">
                              {d.deviceName}{' '}
                              {isCurrent && (
                                <span className="ml-1 font-mono text-[11px] text-[#16A36A]">
                                  (This Device)
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">{d.deviceId}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-slate-900">
                          {d.userId?.name || 'User'}
                        </div>
                        <div className="text-[11px] text-slate-500">{d.userId?.role}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{d.deviceType}</TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {formatDateShort(d.lastSeenAt)}
                      </TableCell>
                      <TableCell
                        className={
                          d.isTrusted ? 'font-medium text-[#16A36A]' : 'font-medium text-red-600'
                        }
                      >
                        {d.isTrusted ? 'TRUSTED' : 'REVOKED'}
                      </TableCell>
                      <TableCell className="text-right">
                        {d.isTrusted && authMode === 'ONLINE' && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setRevokeTarget(d)}
                          >
                            <ShieldX className="h-3.5 w-3.5" />
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Session History</CardTitle>
          <CardDescription>Recent rotating refresh token sessions across terminals.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Device ID</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>State</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {devicesQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (devicesQuery.data?.sessions.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    No recorded sessions.
                  </TableCell>
                </TableRow>
              ) : (
                devicesQuery.data?.sessions.map((s) => (
                  <TableRow key={s._id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">{s.userId?.name || 'User'}</div>
                      <div className="text-[11px] text-slate-500">{s.userId?.role}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{s.deviceId}</TableCell>
                    <TableCell className="font-mono text-xs">{s.ipAddress || '—'}</TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {formatDateShort(s.createdAt)}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {formatDateShort(s.expiresAt)}
                    </TableCell>
                    <TableCell
                      className={
                        s.isActive ? 'font-medium text-[#16A36A]' : 'font-medium text-slate-500'
                      }
                    >
                      {s.isActive ? 'ACTIVE' : 'REVOKED / EXPIRED'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!revokeTarget} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Device Trust</DialogTitle>
            <DialogDescription>
              Revoking {revokeTarget?.deviceName} immediately invalidates all refresh and access sessions on that terminal.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={revokeMutation.isPending}
              onClick={() => revokeTarget && revokeMutation.mutate(revokeTarget._id)}
            >
              Revoke Device
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
