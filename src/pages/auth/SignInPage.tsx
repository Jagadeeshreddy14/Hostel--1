import React, { useState } from 'react';
import { ArrowRight, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { getClientDeviceMetadata } from '../../lib/offlineDb';
import {
  ApprovalStatus,
  AuthButton,
  AuthFooter,
  AuthHeader,
  AuthInput,
  FormDivider,
  PasswordInput,
  SocialLogin,
  type ApprovalStatusInfo,
} from '../../components/auth/AuthFormPrimitives';

interface SignInPageProps {
  hasOfflineProfiles: boolean;
  onSwitchToOffline: () => void;
}

export const SignInPage: React.FC<SignInPageProps> = ({
  hasOfflineProfiles,
  onSwitchToOffline,
}) => {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState(() => {
    try {
      return localStorage.getItem('ssbh_remembered_id') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem('ssbh_remembered_id'));
    } catch {
      return true;
    }
  });
  const [touched, setTouched] = useState<{ identifier?: boolean; password?: boolean }>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState<ApprovalStatusInfo | null>(null);

  const validateIdentifier = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Enter your registered email address or mobile number.';
    const digits = trimmed.replace(/[\s\-+()]/g, '');
    const isPhoneCandidate = /^\d+$/.test(digits);
    if (isPhoneCandidate) {
      const normalized = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
      if (!/^[6-9]\d{9}$/.test(normalized)) {
        return 'Enter a valid 10-digit Indian mobile number.';
      }
    } else if (!trimmed.includes('@') || trimmed.length < 5) {
      return 'Enter a valid email address or 10-digit mobile number.';
    }
    return undefined;
  };

  const idError = touched.identifier ? validateIdentifier(identifier) : undefined;
  const pwError = touched.password && !password ? 'Password is required.' : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ identifier: true, password: true });
    setFormError(null);

    const nextIdError = validateIdentifier(identifier);
    if (nextIdError || !password) return;

    setSubmitting(true);
    try {
      const deviceMeta = getClientDeviceMetadata();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          ...deviceMeta,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (
          data?.code === 'ACCOUNT_PENDING_APPROVAL' ||
          data?.code === 'ACCOUNT_REJECTED'
        ) {
          setApprovalNotice({
            status: data.approvalStatus,
            name: data.userName,
            requestedAccountType: data.requestedAccountType,
            remarks: data.approvalRemarks,
            message: data.error,
          });
          return;
        }
        const msg = data.error || 'Invalid credentials.';
        setFormError(msg);
        toast.error(msg);
        return;
      }

      try {
        if (rememberMe) {
          localStorage.setItem('ssbh_remembered_id', identifier.trim());
        } else {
          localStorage.removeItem('ssbh_remembered_id');
        }
      } catch {
        // Ignore storage error
      }

      setSession(data.token, data.user, password);
      toast.success(`Signed in as ${data.user.name || data.user.fullName}`);
    } catch {
      const msg = 'Unable to reach backend server. Switch to Trusted Offline Sign-In if offline.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (approvalNotice) {
    return (
      <ApprovalStatus
        info={approvalNotice}
        onBackToSignIn={() => {
          setApprovalNotice(null);
          setPassword('');
        }}
        onTryAnother={() => navigate('/signup')}
      />
    );
  }

  return (
    <div className="auth-fade-in">
      <AuthHeader title="Welcome Back" subtitle="Sign in to access your account." />

      {formError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthInput
          id="login-identifier"
          label="Mobile Number or Email Address"
          icon={User}
          type="text"
          autoComplete="username"
          required
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            if (formError) setFormError(null);
          }}
          onBlur={() => setTouched((t) => ({ ...t, identifier: true }))}
          placeholder="Mobile Number or Email Address"
          error={idError}
        />

        <PasswordInput
          id="login-password"
          label="Password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (formError) setFormError(null);
          }}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          placeholder="Password"
          error={pwError}
        />

        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 text-slate-600 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#0A2558]"
            />
            <span>Remember me</span>
          </label>
          <Link
            to="/forgot-password"
            className="font-medium text-[#2563EB] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <AuthButton
          type="submit"
          loading={submitting}
          loadingText="Signing In..."
          icon={<ArrowRight className="h-4 w-4" />}
        >
          Sign In
        </AuthButton>
      </form>

      <div className="my-4">
        <FormDivider />
      </div>

      <SocialLogin
        hasOfflineProfiles={hasOfflineProfiles}
        onOfflineClick={onSwitchToOffline}
        onExploreHomeClick={() => navigate('/')}
      />

      <AuthFooter
        promptText="Don't have an account?"
        linkLabel="Create account"
        to="/signup"
      />
    </div>
  );
};
