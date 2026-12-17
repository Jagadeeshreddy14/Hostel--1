import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { getClientDeviceMetadata } from '../../lib/offlineDb';
import {
  AuthButton,
  AuthFooter,
  AuthHeader,
  AuthInput,
} from '../../components/auth/AuthFormPrimitives';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ForgotPasswordPage: React.FC = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);
    const trimmed = email.trim().toLowerCase();
    if (!EMAIL_RE.test(trimmed)) {
      setFormError('Enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/otp/request-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        throw new Error(data.error || 'Failed to send OTP.');
      }
      setOtpSent(true);
      setCooldown(data.cooldownSeconds ?? 45);
      toast.success(data.message || '6-digit OTP sent to your email.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send OTP.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!/^\d{6}$/.test(otp.trim())) {
      setFormError('Enter the 6-digit OTP sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      const deviceMeta = getClientDeviceMetadata();
      const res = await fetch('/api/auth/otp/verify-login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
          ...deviceMeta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP verification failed.');

      setSession(data.accessToken, data.user);
      toast.success(`Welcome back, ${data.user?.name || 'Resident'}`);
      const role = data.user?.roleName || data.user?.role;
      navigate(role === 'RESIDENT' ? '/resident/dashboard' : '/admin/dashboard', {
        replace: true,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'OTP verification failed.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <AuthHeader
        title="Recover Access via Email OTP"
        subtitle="Enter your registered email address to receive a 6-digit one-time verification code."
      />

      {formError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {formError}
        </div>
      )}

      <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-4">
        <AuthInput
          id="forgot-email"
          label="Registered Email Address"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (otpSent) {
              setOtpSent(false);
              setOtp('');
            }
          }}
          placeholder="resident@example.com"
          icon={Mail}
          autoComplete="email"
          required
        />

        {otpSent && (
          <div className="space-y-2">
            <AuthInput
              id="forgot-otp"
              label="6-Digit Email OTP"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              icon={KeyRound}
              autoComplete="one-time-code"
              required
            />
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>OTP expires in 5 minutes</span>
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => handleRequestOtp()}
                className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </div>
        )}

        <AuthButton type="submit" loading={submitting}>
          {otpSent ? 'Verify OTP & Sign In' : 'Send OTP'}
          <ArrowRight className="h-4 w-4" />
        </AuthButton>
      </form>

      <AuthFooter promptText="Remembered your access?" linkLabel="Back to Sign In" to="/login" />
    </div>
  );
};
