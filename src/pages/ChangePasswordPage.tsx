import React, { useState } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiSend } from '../lib/apiClient';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';

export const ChangePasswordPage: React.FC = () => {
  const { authMode, user, logoutAllDevices } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiSend<{ ok: boolean; message: string }>('/api/auth/change-password', 'POST', {
        currentPassword,
        newPassword,
      });
      toast.success(res.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      {authMode === 'OFFLINE_TRUSTED' && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <p className="font-semibold">Online Verification Required</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Password changes and global session revocation require an active internet connection to verify against the central authentication database.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-[#E5EAF2]">
          <div className="flex items-center gap-2 text-[#082B59]">
            <KeyRound className="h-4 w-4 text-[#16A36A]" />
            <CardTitle>Change Account Password</CardTitle>
          </div>
          <CardDescription>
            Signed in as {user?.name || user?.fullName} ({user?.email}). Changing your password automatically signs out all other active devices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cp-current">Current Password</Label>
              <Input
                id="cp-current"
                type="password"
                required
                disabled={authMode === 'OFFLINE_TRUSTED'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-new">New Password (min 8 chars, letters + numbers)</Label>
              <Input
                id="cp-new"
                type="password"
                required
                minLength={8}
                disabled={authMode === 'OFFLINE_TRUSTED'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-confirm">Confirm New Password</Label>
              <Input
                id="cp-confirm"
                type="password"
                required
                minLength={8}
                disabled={authMode === 'OFFLINE_TRUSTED'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={authMode === 'OFFLINE_TRUSTED'}
                onClick={() => void logoutAllDevices()}
              >
                Sign Out All Devices
              </Button>
              <Button
                type="submit"
                variant="emerald"
                disabled={saving || authMode === 'OFFLINE_TRUSTED'}
              >
                {saving ? 'Updating...' : 'Update Password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
