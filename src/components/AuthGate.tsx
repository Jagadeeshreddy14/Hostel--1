import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Database, Lock, User, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import {
  getClientDeviceMetadata,
  listOfflineTrustedProfiles,
  type OfflineAuthProfileRecord,
} from '../lib/offlineDb';
import { AuthLayout } from './auth/AuthLayout';
import type { BrandPanelVariant } from './auth/AuthBrandPanel';
import { AuthButton, AuthHeader, AuthInput, PasswordInput } from './auth/AuthFormPrimitives';
import { SignInPage } from '../pages/auth/SignInPage';
import { SignUpPage } from '../pages/auth/SignUpPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';
import { HostelBrandCrest } from './auth/AuthBrandLogo';
import { Input, Label } from './ui/input';
import { Phase1BlueprintModal } from './Phase1BlueprintModal';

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

  const [showBlueprint, setShowBlueprint] = useState(false);
  const [forceOfflineView, setForceOfflineView] = useState(false);

  // First-Run Setup state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [hostelName, setHostelName] = useState('Sri Srinivasa Boys Hostel');
  const [hostelLocation, setHostelLocation] = useState('Dilsukhnagar, Hyderabad');
  const [capacity, setCapacity] = useState('150');
  const [submitting, setSubmitting] = useState(false);

  // Offline Login state
  const [offlineProfiles, setOfflineProfiles] = useState<OfflineAuthProfileRecord[]>([]);
  const [offlineIdentifier, setOfflineIdentifier] = useState('');
  const [offlinePassword, setOfflinePassword] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    void listOfflineTrustedProfiles().then(setOfflineProfiles);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setForceOfflineView(true);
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

  const handleOfflineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const verifiedUser = await offlineLogin(offlineIdentifier, offlinePassword);
      toast.success(`Offline trusted session unlocked for ${verifiedUser.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Offline sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const isSignupPath = location.pathname === '/signup';
  const isRecoveryPath =
    location.pathname === '/forgot-password' || location.pathname === '/reset-password';

  const showOfflineCard =
    forceOfflineView ||
    ((!isOnline || !bootstrap?.dbConnected) &&
      offlineProfiles.length > 0 &&
      !isSignupPath &&
      !isRecoveryPath);

  const canShowModeSwitch =
    !loadingBootstrap &&
    !restoringSession &&
    !showOfflineCard &&
    Boolean(bootstrap?.dbConfigured && bootstrap?.dbConnected && !bootstrap?.needsInitialSetup);

  let panelVariant: BrandPanelVariant = 'SIGN_IN';
  let activeRoute: 'LOGIN' | 'SIGNUP' | 'FORGOT_PASSWORD' | 'OTHER' = 'LOGIN';

  if (showOfflineCard) {
    panelVariant = 'OFFLINE';
    activeRoute = 'OTHER';
  } else if (bootstrap?.needsInitialSetup) {
    panelVariant = 'SETUP';
    activeRoute = 'OTHER';
  } else if (isSignupPath) {
    panelVariant = 'SIGN_UP';
    activeRoute = 'SIGNUP';
  } else if (isRecoveryPath) {
    panelVariant = 'FORGOT_PASSWORD';
    activeRoute = 'FORGOT_PASSWORD';
  }

  return (
    <AuthLayout
      variant={panelVariant}
      activeRoute={activeRoute}
      showNavModeSwitch={canShowModeSwitch}
      onOpenBlueprint={() => setShowBlueprint(true)}
    >
      {loadingBootstrap || restoringSession ? (
        <div className="py-12 text-center space-y-3">
          <div className="flex justify-center">
            <HostelBrandCrest size="md" />
          </div>
          <p className="text-sm text-slate-600">
            Checking backend security status and session state...
          </p>
        </div>
      ) : showOfflineCard ? (
        <div className="auth-fade-in space-y-5">
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <WifiOff className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-bold text-[#09204A]">Offline Trusted Sign-In</h1>
            <p className="text-xs text-slate-500">
              Unlock locally cached hostel workspace using encrypted credentials from a prior online sign-in.
            </p>
          </div>

          {offlineProfiles.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1.5">
              <div className="font-semibold text-[#0A2558]">
                Trusted Local Profiles on This Device
              </div>
              {offlineProfiles.map((p) => (
                <button
                  key={p.identifierKey}
                  type="button"
                  onClick={() => setOfflineIdentifier(p.identifierKey)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left hover:border-emerald-500"
                >
                  <div>
                    <div className="font-medium text-[#0A2558]">{p.userSummary.name}</div>
                    <div className="text-[11px] text-slate-500">{p.userSummary.roleLabel}</div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{p.identifierKey}</span>
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleOfflineLogin} className="space-y-4">
            <AuthInput
              id="offline-id"
              label="Email or 10-Digit Mobile"
              icon={User}
              required
              value={offlineIdentifier}
              onChange={(e) => setOfflineIdentifier(e.target.value)}
              placeholder="Email or 10-Digit Mobile"
            />
            <PasswordInput
              id="offline-pass"
              label="Password"
              required
              value={offlinePassword}
              onChange={(e) => setOfflinePassword(e.target.value)}
              placeholder="Password"
            />
            <AuthButton type="submit" loading={submitting} loadingText="Decrypting Profile...">
              Unlock Offline Session
            </AuthButton>
          </form>

          {isOnline && bootstrap?.dbConnected && (
            <button
              type="button"
              onClick={() => setForceOfflineView(false)}
              className="w-full text-center text-xs font-medium text-[#2563EB] hover:underline"
            >
              Back to Online Sign-In
            </button>
          )}
        </div>
      ) : !bootstrap?.dbConfigured || !bootstrap?.dbConnected ? (
        <div className="auth-fade-in space-y-5">
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-[#059669]">
              <Database className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-[#09204A]">
              MongoDB Database Connection Required
            </h1>
            <p className="text-xs text-slate-500">
              Configure <span className="font-mono">MONGODB_URI</span> in backend environment variables to initialize hostel records.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#0A2558] p-4 font-mono text-xs text-slate-100 overflow-x-auto">
            <div># .env or AI Studio Secrets</div>
            <div className="mt-1 text-emerald-300">
              MONGODB_URI=&quot;mongodb+srv://&lt;user&gt;:&lt;password&gt;@cluster.mongodb.net/sri_srinivasa_hms&quot;
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <AuthButton type="button" onClick={() => void refreshBootstrap()}>
              Retry Connection
            </AuthButton>
            {offlineProfiles.length > 0 && (
              <button
                type="button"
                onClick={() => setForceOfflineView(true)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Offline Sign-In
              </button>
            )}
          </div>
        </div>
      ) : bootstrap.needsInitialSetup ? (
        <div className="auth-fade-in space-y-4">
          <AuthHeader
            title="Initialize Hostel & Super Admin"
            subtitle={`First-run setup for ${hostelName}. Creates your hostel tenant and Super Admin account.`}
          />

          <form onSubmit={handleSetup} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="setup-name" className="text-xs">
                  Admin Full Name
                </Label>
                <Input
                  id="setup-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Srinivas Rao"
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="setup-mobile" className="text-xs">
                  10-Digit Mobile
                </Label>
                <Input
                  id="setup-mobile"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="setup-email" className="text-xs">
                  Admin Email
                </Label>
                <Input
                  id="setup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@srisrinivasahostel.in"
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="setup-password" className="text-xs">
                  Password
                </Label>
                <Input
                  id="setup-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, A-Z & 0-9"
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-slate-100 pt-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="setup-hostel" className="text-xs">
                  Hostel Name
                </Label>
                <Input
                  id="setup-hostel"
                  required
                  value={hostelName}
                  onChange={(e) => setHostelName(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="setup-cap" className="text-xs">
                  Capacity
                </Label>
                <Input
                  id="setup-cap"
                  type="number"
                  required
                  min={10}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="setup-loc" className="text-xs">
                Location
              </Label>
              <Input
                id="setup-loc"
                required
                value={hostelLocation}
                onChange={(e) => setHostelLocation(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>

            <AuthButton
              type="submit"
              loading={submitting}
              loadingText="Initializing MongoDB..."
              icon={<Lock className="h-4 w-4" />}
            >
              Create Admin &amp; Enter Dashboard
            </AuthButton>
          </form>
        </div>
      ) : isSignupPath ? (
        <SignUpPage />
      ) : isRecoveryPath ? (
        <ForgotPasswordPage />
      ) : (
        <SignInPage
          hasOfflineProfiles={offlineProfiles.length > 0}
          onSwitchToOffline={() => setForceOfflineView(true)}
        />
      )}
    </AuthLayout>
  );
};
