import React, { useState } from 'react';
import { Mail, User, UserPlus, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { getClientDeviceMetadata } from '../../lib/offlineDb';
import {
  AccountTypeSelector,
  ApprovalStatus,
  AuthButton,
  AuthFooter,
  AuthHeader,
  AuthInput,
  PasswordInput,
  PasswordStrength,
  PhoneInput,
  type ApprovalStatusInfo,
} from '../../components/auth/AuthFormPrimitives';
import { Button } from '../../components/ui/button';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[6-9]\d{9}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const SignUpPage: React.FC = () => {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountType, setAccountType] = useState<'RESIDENT' | 'STAFF'>('RESIDENT');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingInfo, setPendingInfo] = useState<ApprovalStatusInfo | null>(null);

  const errors = {
    name:
      touched.name && fullName.trim().length < 2
        ? 'Enter your full name (at least 2 characters).'
        : undefined,
    mobile:
      touched.mobile && !PHONE_RE.test(mobile)
        ? 'Enter a valid 10-digit Indian mobile number.'
        : undefined,
    email:
      touched.email && !EMAIL_RE.test(email.trim())
        ? 'Enter a valid email address.'
        : undefined,
    password:
      touched.password && !PASSWORD_RE.test(password)
        ? 'Password must be 8+ characters with letters and numbers.'
        : undefined,
    confirm:
      touched.confirm && confirmPassword !== password
        ? 'Passwords do not match.'
        : undefined,
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, mobile: true, email: true, password: true, confirm: true });
    setFormError(null);

    if (
      fullName.trim().length < 2 ||
      !PHONE_RE.test(mobile) ||
      !EMAIL_RE.test(email.trim()) ||
      !PASSWORD_RE.test(password) ||
      confirmPassword !== password
    ) {
      return;
    }

    if (!agreedTerms) {
      const msg = 'Please agree to the Terms and Conditions to create your account.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const deviceMeta = getClientDeviceMetadata();
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-HMS-Client': 'web' },
        body: JSON.stringify({
          name: fullName.trim(),
          email: email.trim(),
          phone: mobile,
          password,
          accountType,
          ...deviceMeta,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        const msg = data.error || 'Could not complete registration.';
        setFormError(msg);
        toast.error(msg);
        return;
      }

      if (data.requiresApproval) {
        setPendingInfo({
          status: 'PENDING_APPROVAL',
          name: data.user?.name || fullName.trim(),
          email: data.user?.email || email.trim(),
          requestedAccountType:
            data.requestedAccountType === 'STAFF' ? 'Staff Member' : 'Resident',
          message: data.message,
        });
        toast.success('Registration submitted for administrator approval.');
        return;
      }

      setSession(data.token, data.user, password);
      toast.success(`Welcome to Sri Srinivasa Boys Hostel, ${data.user.name}!`);
    } catch {
      const msg = 'Unable to reach backend server right now.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (pendingInfo) {
    return (
      <ApprovalStatus
        info={pendingInfo}
        onBackToSignIn={() => navigate('/login')}
        onTryAnother={() => {
          setPendingInfo(null);
          setFullName('');
          setMobile('');
          setEmail('');
          setPassword('');
          setConfirmPassword('');
          setTouched({});
        }}
      />
    );
  }

  return (
    <div className="auth-fade-in">
      <AuthHeader
        title="Create Your Account"
        subtitle="Get started with your hostel experience."
      />

      {formError && (
        <div
          role="alert"
          className="mb-3.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <AuthInput
          id="signup-name"
          label="Full Name"
          icon={User}
          type="text"
          autoComplete="name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
          placeholder="Full Name"
          error={errors.name}
        />

        <PhoneInput
          id="signup-phone"
          value={mobile}
          onChange={setMobile}
          onBlur={() => setTouched((t) => ({ ...t, mobile: true }))}
          error={errors.mobile}
        />

        <AuthInput
          id="signup-email"
          label="Email Address"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          placeholder="Email Address"
          error={errors.email}
        />

        <PasswordInput
          id="signup-password"
          label="Password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          placeholder="Password"
          error={errors.password}
        />

        <PasswordInput
          id="signup-confirm"
          label="Confirm Password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          placeholder="Confirm Password"
          error={errors.confirm}
        />

        <AccountTypeSelector value={accountType} onChange={setAccountType} />

        <PasswordStrength password={password} />

        <label className="flex items-center gap-2 pt-0.5 text-xs text-slate-600 select-none cursor-pointer">
          <input
            type="checkbox"
            checked={agreedTerms}
            onChange={(e) => setAgreedTerms(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-[#0A2558]"
          />
          <span>
            I agree to the{' '}
            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              className="font-medium text-[#2563EB] hover:underline"
            >
              Terms and Conditions
            </button>
          </span>
        </label>

        <AuthButton
          type="submit"
          loading={submitting}
          loadingText="Creating Account..."
          icon={<UserPlus className="h-4 w-4" />}
        >
          Create Account
        </AuthButton>
      </form>

      <AuthFooter
        promptText="Already have an account?"
        linkLabel="Sign In"
        to="/login"
      />

      {showTermsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-dialog-title"
        >
          <div className="auth-fade-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="terms-dialog-title" className="text-base font-bold text-[#0A2558]">
                Hostel Portal Terms &amp; Rules
              </h2>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close terms dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed text-slate-600">
              <p>
                1. New registrations (and all staff account requests) require administrator verification before full portal access is unlocked.
              </p>
              <p>
                2. Monthly rent is due by the 5th of every month; PhonePe UPI receipts and UTR references remain subject to accountant audit.
              </p>
              <p>
                3. Residents agree to comply with gate curfew timings, 30-day vacating notice rules, and campus visitor guidelines.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowTermsModal(false)}>
                Close
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-[#0A2558] text-white hover:bg-[#071B42]"
                onClick={() => {
                  setAgreedTerms(true);
                  setShowTermsModal(false);
                }}
              >
                Accept Terms
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
