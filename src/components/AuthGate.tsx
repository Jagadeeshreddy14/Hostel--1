import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Building2, Database, KeyRound, Layers, Lock, ShieldCheck, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getClientDeviceMetadata,
  listOfflineTrustedProfiles,
  type OfflineAuthProfileRecord,
} from '../lib/offlineDb';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input, Label } from './ui/input';
import { Phase1BlueprintModal } from './Phase1BlueprintModal';

type AuthView = 'LOGIN' | 'FORGOT_PASSWORD' | 'RESET_PASSWORD' | 'OFFLINE_LOGIN';

export const AuthGate: React.FC = () => {
  const {
    bootstrap,
    loadingBootstrap,
    restoringSession,
    refreshBootstrap,
    setSession,
    offlineLogin,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [showBlueprint, setShowBlueprint] = useState(false);
  const [view, setView] = useState<AuthView>(() => {
    if (location.pathname === '/forgot-password') return 'FORGOT_PASSWORD';
    if (location.pathname === '/reset-password') return 'RESET_PASSWORD';
    return 'LOGIN';
  });

  // Setup state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [hostelName, setHostelName] = useState('Sri Srinivasa Boys Hostel');
  const [hostelLocation, setHostelLocation] = useState('Dilsukhnagar, Hyderabad');
  const [capacity, setCapacity] = useState('150');
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginPortal, setLoginPortal] = useState<'STAFF' | 'RESIDENT'>(() => {
    const params = new URLSearchParams(location.search);
    return params.get('portal') === 'resident' ? 'RESIDENT' : 'STAFF';
  });
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot & Reset password state
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [issuedDevToken, setIssuedDevToken] = useState<string | null>(null);

  // Offline profiles on this terminal
  const [offlineProfiles, setOfflineProfiles] = useState<OfflineAuthProfileRecord[]>([]);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('portal') === 'resident') {
      setLoginPortal('RESIDENT');
    }
    if (location.pathname === '/forgot-password') setView('FORGOT_PASSWORD');
    else if (location.pathname === '/reset-password') setView('RESET_PASSWORD');
    else if (location.pathname === '/login') setView('LOGIN');
  }, [location.pathname, location.search]);

  useEffect(() => {
    void listOfflineTrustedProfiles().then(setOfflineProfiles);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setView('OFFLINE_LOGIN');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (showBlueprint) {
    return <Phase1BlueprintModal onBack={() => setShowBlueprint(false)} />;
  }

  const switchView = (next: AuthView, routePath?: string) => {
    setView(next);
    if (routePath) navigate(routePath);
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const deviceMeta = getClientDeviceMetadata();
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          name: fullName,
          email,
          phone: mobile,
          password,
          hostelName,
          location: hostelLocation,
          capacity: Number(capacity) || 150,
          ...deviceMeta,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Setup failed');
        return;
      }
      setSession(data.token, data.user, password);
      toast.success('Hostel organization and Super Admin initialized.');
    } catch {
      toast.error('Unable to reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const deviceMeta = getClientDeviceMetadata();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          identifier,
          password: loginPassword,
          ...deviceMeta,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Invalid credentials');
        return;
      }
      setSession(data.token, data.user, loginPassword);
      toast.success(`Signed in as ${data.user.name || data.user.fullName}`);
    } catch {
      toast.error('Unable to reach backend server. If offline, switch to Trusted Offline Sign-In.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOfflineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const verifiedUser = await offlineLogin(identifier, loginPassword);
      toast.success(`Offline trusted session unlocked for ${verifiedUser.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Offline sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({ identifier: forgotIdentifier }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        devResetToken?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Could not process reset request.');
        return;
      }
      toast.success(data.message || 'Password reset instructions generated.');
      if (data.devResetToken) {
        setIssuedDevToken(data.devResetToken);
        setResetToken(data.devResetToken);
      }
    } catch {
      toast.error('Unable to reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetNewPassword !== resetConfirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          token: resetToken,
          newPassword: resetNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to reset password.');
        return;
      }
      toast.success(data.message || 'Password reset complete. Sign in with your new password.');
      setResetToken('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setIssuedDevToken(null);
      switchView('LOGIN', '/login');
    } catch {
      toast.error('Unable to reach backend server.');
    } finally {
      setSubmitting(false);
    }
  };

  const showOfflineCard =
    view === 'OFFLINE_LOGIN' ||
    ((!isOnline || !bootstrap?.dbConnected) && offlineProfiles.length > 0 && view === 'LOGIN');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0B1F3A] text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-[#0B1F3A]">
            Sri Srinivasa Boys Hostel · Management System
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
            Hostel Home
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowBlueprint(true)}>
            <Layers className="h-3.5 w-3.5" />
            Phase 1 Architecture
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        {loadingBootstrap || restoringSession ? (
          <Card className="w-full max-w-md p-6">
            <p className="text-sm text-slate-600">
              Checking backend security status and session state...
            </p>
          </Card>
        ) : showOfflineCard ? (
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <WifiOff className="h-4 w-4 text-amber-600" />
                <CardTitle>Offline Trusted Device Sign-In</CardTitle>
              </div>
              <CardDescription>
                Unlock locally cached hostel workspace using encrypted credentials from a prior online sign-in.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {offlineProfiles.length > 0 && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1.5">
                  <div className="font-semibold text-[#0B1F3A]">
                    Trusted Local Profiles on This Device
                  </div>
                  {offlineProfiles.map((p) => (
                    <button
                      key={p.identifierKey}
                      type="button"
                      onClick={() => setIdentifier(p.identifierKey)}
                      className="flex w-full items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:border-emerald-500"
                    >
                      <div>
                        <div className="font-medium text-[#0B1F3A]">{p.userSummary.name}</div>
                        <div className="text-[11px] text-slate-500">{p.userSummary.roleLabel}</div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        {p.identifierKey}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleOfflineLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="offline-id">Email or 10-Digit Mobile</Label>
                  <Input
                    id="offline-id"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@srisrinivasahostel.in or 9876543210"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="offline-pass">Password</Label>
                  <Input
                    id="offline-pass"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Decrypting Profile...' : 'Unlock Offline Session'}
                </Button>
              </form>

              {isOnline && bootstrap?.dbConnected && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => switchView('LOGIN', '/login')}
                >
                  Back to Online Sign-In
                </Button>
              )}
            </CardContent>
          </Card>
        ) : !bootstrap?.dbConfigured || !bootstrap?.dbConnected ? (
          <Card className="w-full max-w-xl">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <Database className="h-5 w-5 text-[#059669]" />
                <CardTitle>MongoDB Cloud Database Connection Required</CardTitle>
              </div>
              <CardDescription>
                Backend API is active, waiting for <span className="font-mono">MONGODB_URI</span> in environment variables.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-700">
              <p className="leading-relaxed">
                To protect credentials, MongoDB never connects directly from React. Configure your MongoDB Atlas or local MongoDB connection string in the backend environment before initializing hostel records.
              </p>
              <div className="rounded-md border border-slate-200 bg-[#0B1F3A] p-4 font-mono text-xs text-slate-100 overflow-x-auto">
                <div># .env or AI Studio Secrets</div>
                <div className="mt-1 text-emerald-300">
                  MONGODB_URI=&quot;mongodb+srv://&lt;user&gt;:&lt;password&gt;@cluster.mongodb.net/sri_srinivasa_hms&quot;
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button variant="emerald" onClick={() => void refreshBootstrap()}>
                  Retry MongoDB Connection
                </Button>
                {offlineProfiles.length > 0 && (
                  <Button variant="outline" onClick={() => setView('OFFLINE_LOGIN')}>
                    Sign In Offline (Trusted Device)
                  </Button>
                )}
                <Button variant="outline" onClick={() => setShowBlueprint(true)}>
                  View Phase 1 Architecture
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : bootstrap.needsInitialSetup ? (
          <Card className="w-full max-w-lg">
            <CardHeader>
              <CardTitle>Initialize Hostel &amp; Super Admin Account</CardTitle>
              <CardDescription>
                First-run setup for {hostelName}. Creates your organization, hostel tenant, 8 RBAC roles, and primary Super Admin in MongoDB.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSetup} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-name">Admin Full Name</Label>
                    <Input
                      id="setup-name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Srinivas Rao"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-mobile">Mobile Number</Label>
                    <Input
                      id="setup-mobile"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit Indian mobile"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-email">Admin Email</Label>
                    <Input
                      id="setup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@srisrinivasahostel.in"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-password">Password (min 8, letters + digits)</Label>
                    <Input
                      id="setup-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-slate-200 pt-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="setup-hostel">Hostel Name</Label>
                    <Input
                      id="setup-hostel"
                      required
                      value={hostelName}
                      onChange={(e) => setHostelName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-cap">Capacity</Label>
                    <Input
                      id="setup-cap"
                      type="number"
                      required
                      min={10}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="setup-loc">Location</Label>
                  <Input
                    id="setup-loc"
                    required
                    value={hostelLocation}
                    onChange={(e) => setHostelLocation(e.target.value)}
                  />
                </div>

                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Initializing MongoDB...' : 'Create Admin & Enter Dashboard'}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : view === 'FORGOT_PASSWORD' ? (
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <KeyRound className="h-4 w-4 text-[#059669]" />
                <CardTitle>Forgot Password</CardTitle>
              </div>
              <CardDescription>
                Enter your registered email address or 10-digit mobile number to issue a reset token.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-id">Email or Mobile Number</Label>
                  <Input
                    id="forgot-id"
                    required
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder="email@domain.in or 9876543210"
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Generating Token...' : 'Request Password Reset'}
                </Button>
              </form>

              {issuedDevToken && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950 space-y-2">
                  <div className="font-semibold">Development Reset Token Issued (15m TTL)</div>
                  <div className="font-mono break-all bg-white border border-emerald-200 p-2 rounded">
                    {issuedDevToken}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="emerald"
                    className="w-full"
                    onClick={() => switchView('RESET_PASSWORD', '/reset-password')}
                  >
                    Proceed to Reset Password
                  </Button>
                </div>
              )}

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => switchView('LOGIN', '/login')}
                  className="text-slate-600 hover:text-[#0B1F3A] underline"
                >
                  Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView('RESET_PASSWORD', '/reset-password')}
                  className="text-[#059669] hover:underline"
                >
                  Already have a reset token?
                </button>
              </div>
            </CardContent>
          </Card>
        ) : view === 'RESET_PASSWORD' ? (
          <Card className="w-full max-w-md">
            <CardHeader>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <CardTitle>Reset Account Password</CardTitle>
              </div>
              <CardDescription>
                Enter your 15-minute reset token and choose a new password. All existing sessions will be signed out.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-token">Reset Token</Label>
                  <Input
                    id="reset-token"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reset-new-pw">New Password</Label>
                  <Input
                    id="reset-new-pw"
                    type="password"
                    required
                    minLength={8}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reset-confirm-pw">Confirm New Password</Label>
                  <Input
                    id="reset-confirm-pw"
                    type="password"
                    required
                    minLength={8}
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting ? 'Updating Password...' : 'Reset Password'}
                </Button>
              </form>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => switchView('LOGIN', '/login')}
                  className="text-slate-600 hover:text-[#0B1F3A] underline"
                >
                  Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView('FORGOT_PASSWORD', '/forgot-password')}
                  className="text-[#059669] hover:underline"
                >
                  Request New Token
                </button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="w-full max-w-md">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <Lock className="h-4 w-4 text-[#059669]" />
                <CardTitle>
                  {loginPortal === 'RESIDENT'
                    ? 'Resident Self-Service Login'
                    : 'Sign In to Hostel Management'}
                </CardTitle>
              </div>
              <CardDescription>
                Sri Srinivasa Boys Hostel · Dilsukhnagar, Hyderabad
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                className="grid grid-cols-2 gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 text-xs font-medium"
                role="tablist"
                aria-label="Select sign-in portal"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginPortal === 'STAFF'}
                  onClick={() => setLoginPortal('STAFF')}
                  className={`rounded px-3 py-1.5 transition-colors ${
                    loginPortal === 'STAFF'
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  Staff &amp; Admin
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={loginPortal === 'RESIDENT'}
                  onClick={() => setLoginPortal('RESIDENT')}
                  className={`rounded px-3 py-1.5 transition-colors ${
                    loginPortal === 'RESIDENT'
                      ? 'bg-[#059669] text-white'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  Resident Login
                </button>
              </div>

              {loginPortal === 'RESIDENT' && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-slate-700 leading-relaxed">
                  Sign in with your <span className="font-semibold text-[#0B1F3A]">10-digit registered mobile number</span> or email and the portal password activated by the hostel office. View your room &amp; bed, rent dues, KYC docs, mess menu, and maintenance requests.
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-identifier">
                    {loginPortal === 'RESIDENT'
                      ? 'Registered Mobile Number or Email'
                      : 'Email or Mobile Number'}
                  </Label>
                  <Input
                    id="login-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      loginPortal === 'RESIDENT'
                        ? '9876543210 or resident@email.com'
                        : 'email@domain.in or 9876543210'
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">Password</Label>
                    <button
                      type="button"
                      onClick={() => switchView('FORGOT_PASSWORD', '/forgot-password')}
                      className="text-xs text-[#059669] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <Input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="emerald" className="w-full" disabled={submitting}>
                  {submitting
                    ? 'Verifying...'
                    : loginPortal === 'RESIDENT'
                    ? 'Sign In to Resident Portal'
                    : 'Sign In'}
                </Button>
              </form>

              {offlineProfiles.length > 0 && (
                <div className="border-t border-slate-200 pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => setView('OFFLINE_LOGIN')}
                  >
                    <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                    Sign In Offline (Trusted Device)
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};
