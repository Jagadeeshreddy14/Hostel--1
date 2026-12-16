import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, KeyRound, Mail, Send } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AuthButton,
  AuthHeader,
  AuthInput,
  PasswordInput,
  PasswordStrength,
} from '../../components/auth/AuthFormPrimitives';

const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const ForgotPasswordPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'FORGOT' | 'RESET'>(() =>
    location.pathname === '/reset-password' ? 'RESET' : 'FORGOT'
  );

  const [identifier, setIdentifier] = useState('');
  const [issuedDevToken, setIssuedDevToken] = useState<string | null>(null);
  const [recoveryFeedback, setRecoveryFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(location.pathname === '/reset-password' ? 'RESET' : 'FORGOT');
  }, [location.pathname]);

  const handleRequestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setRecoveryFeedback(null);

    if (identifier.trim().length < 3) {
      setErrorBanner('Enter a valid email address or 10-digit mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        devResetToken?: string;
      };
      if (!res.ok) {
        const msg = data.error || 'Could not process recovery request.';
        setErrorBanner(msg);
        toast.error(msg);
        return;
      }

      const successMsg =
        data.message ||
        'Recovery instructions have been generated for matching accounts (15-minute validity).';
      setRecoveryFeedback(successMsg);
      toast.success(successMsg);

      if (data.devResetToken) {
        setIssuedDevToken(data.devResetToken);
        setResetToken(data.devResetToken);
      }
    } catch {
      const msg = 'Unable to reach backend server.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (resetToken.trim().length < 16) {
      setErrorBanner('Enter the full recovery token.');
      return;
    }
    if (!PASSWORD_RE.test(newPassword)) {
      setErrorBanner('New password must be at least 8 characters with letters and numbers.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorBanner('New password and confirmation do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          token: resetToken.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Failed to reset password.';
        setErrorBanner(msg);
        toast.error(msg);
        return;
      }

      toast.success(data.message || 'Password updated. Please sign in with your new password.');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setIssuedDevToken(null);
      navigate('/login');
    } catch {
      const msg = 'Unable to reach backend server.';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'RESET') {
    return (
      <div className="auth-fade-in space-y-4">
        <AuthHeader
          iconMode="LOCK"
          title="Reset Password"
          subtitle="Enter your recovery token and choose a strong new password."
        />

        {errorBanner && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {errorBanner}
          </div>
        )}

        <form onSubmit={handleResetPassword} className="space-y-3.5" noValidate>
          <AuthInput
            id="reset-token"
            label="Recovery Token"
            icon={KeyRound}
            type="text"
            required
            value={resetToken}
            onChange={(e) => setResetToken(e.target.value)}
            placeholder="Paste recovery token"
            className="font-mono text-xs"
          />

          <PasswordInput
            id="reset-new-pw"
            label="New Password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password"
          />

          <PasswordInput
            id="reset-confirm-pw"
            label="Confirm New Password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm New Password"
          />

          <PasswordStrength password={newPassword} />

          <AuthButton type="submit" loading={submitting} loadingText="Updating Password...">
            Update Password
          </AuthButton>
        </form>

        <div className="flex items-center justify-between pt-2 text-xs">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="inline-flex items-center gap-1.5 font-semibold text-[#0A2558] hover:text-[#2563EB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('FORGOT');
              navigate('/forgot-password');
            }}
            className="font-medium text-[#2563EB] hover:underline"
          >
            Request New Token
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-fade-in space-y-4">
      <AuthHeader
        iconMode="LOCK"
        title="Forgot Password?"
        subtitle="Enter your email or mobile number and we'll send you recovery instructions."
      />

      {errorBanner && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {errorBanner}
        </div>
      )}

      {recoveryFeedback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{recoveryFeedback}</p>
        </div>
      )}

      <form onSubmit={handleRequestRecovery} className="space-y-4" noValidate>
        <AuthInput
          id="forgot-id"
          label="Email Address or Mobile Number"
          icon={Mail}
          type="text"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="Email Address or Mobile Number"
        />

        <AuthButton
          type="submit"
          loading={submitting}
          loadingText="Sending Instructions..."
          icon={<Send className="h-4 w-4" />}
        >
          Send Recovery Instructions
        </AuthButton>
      </form>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs text-[#1E3A8A]">
        <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-white">
          <Info className="h-3 w-3" />
        </div>
        <p className="leading-relaxed">
          You&apos;ll receive a 15-minute recovery token via email or verified account recovery workflow.
        </p>
      </div>

      {issuedDevToken && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-2.5">
          <div className="font-semibold">Development Reset Token Issued (15m TTL)</div>
          <div className="font-mono break-all rounded-lg border border-emerald-200 bg-white p-2.5">
            {issuedDevToken}
          </div>
          <AuthButton
            type="button"
            className="bg-[#16A34A] hover:bg-[#15803D]"
            onClick={() => {
              setMode('RESET');
              navigate('/reset-password');
            }}
          >
            Proceed to Reset Password
          </AuthButton>
        </div>
      )}

      <div className="flex items-center justify-between pt-2 text-xs">
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 font-semibold text-[#0A2558] hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('RESET');
            navigate('/reset-password');
          }}
          className="font-medium text-[#2563EB] hover:underline"
        >
          Already have a token?
        </button>
      </div>
    </div>
  );
};
