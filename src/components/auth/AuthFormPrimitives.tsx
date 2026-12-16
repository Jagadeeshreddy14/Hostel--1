import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Phone,
  ShieldAlert,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ForgotLockCrest, HostelBrandCrest } from './AuthBrandLogo';

/* 1. AuthHeader */
interface AuthHeaderProps {
  title: string;
  subtitle: string;
  iconMode?: 'BRAND' | 'LOCK';
}

export const AuthHeader: React.FC<AuthHeaderProps> = ({
  title,
  subtitle,
  iconMode = 'BRAND',
}) => (
  <div className="text-center space-y-1.5 mb-5">
    <div className="hidden md:flex justify-center">
      {iconMode === 'LOCK' ? <ForgotLockCrest /> : <HostelBrandCrest size="md" />}
    </div>
    {iconMode === 'LOCK' && (
      <div className="flex md:hidden justify-center">
        <ForgotLockCrest />
      </div>
    )}
    <h1 className="text-2xl font-bold tracking-tight text-[#09204A]">{title}</h1>
    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{subtitle}</p>
  </div>
);

/* 2. AuthInput */
interface AuthInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  error?: string;
}

export const AuthInput: React.FC<AuthInputProps> = ({
  label,
  id,
  icon: Icon,
  error,
  className = '',
  ...props
}) => (
  <div className="space-y-1">
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <div className="relative">
      <Icon
        className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
          error ? 'text-rose-500' : 'text-slate-400'
        }`}
      />
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-11 w-full rounded-xl border bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-150 focus:outline-none focus:ring-2 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
            : 'border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/20'
        } ${className}`}
        {...props}
      />
    </div>
    {error && (
      <p id={`${id}-error`} className="flex items-center gap-1 text-[11px] font-medium text-rose-600">
        <AlertCircle className="h-3 w-3 shrink-0" />
        <span>{error}</span>
      </p>
    )}
  </div>
);

/* 3. PasswordInput */
interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  id: string;
  error?: string;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  label,
  id,
  error,
  className = '',
  ...props
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <Lock
          className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors ${
            error ? 'text-rose-500' : 'text-slate-400'
          }`}
        />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-11 w-full rounded-xl border bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-150 focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-[#2563EB] focus:ring-[#2563EB]/20'
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="flex items-center gap-1 text-[11px] font-medium text-rose-600">
          <AlertCircle className="h-3 w-3 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

/* 4. PhoneInput */
interface PhoneInputProps {
  id: string;
  label?: string;
  value: string;
  onChange: (digitsOnly: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
}

export const PhoneInput: React.FC<PhoneInputProps> = ({
  id,
  label = 'Mobile Number',
  value,
  onChange,
  onBlur,
  placeholder = 'Mobile Number',
  required = true,
  error,
}) => (
  <div className="space-y-1">
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <div
      className={`flex h-11 items-center overflow-hidden rounded-xl border bg-white transition-all duration-150 focus-within:ring-2 ${
        error
          ? 'border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-500/20'
          : 'border-slate-300 focus-within:border-[#2563EB] focus-within:ring-[#2563EB]/20'
      }`}
    >
      <div className="flex h-full items-center gap-1.5 border-r border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 shrink-0">
        <Phone className="h-3.5 w-3.5 text-slate-400" />
        <span>+91</span>
      </div>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        required={required}
        maxLength={10}
        value={value}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="h-full w-full bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
      />
    </div>
    {error && (
      <p id={`${id}-error`} className="flex items-center gap-1 text-[11px] font-medium text-rose-600">
        <AlertCircle className="h-3 w-3 shrink-0" />
        <span>{error}</span>
      </p>
    )}
  </div>
);

/* 5. AuthButton */
interface AuthButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: string;
  icon?: React.ReactNode;
}

export const AuthButton: React.FC<AuthButtonProps> = ({
  loading = false,
  loadingText = 'Please wait...',
  icon,
  children,
  className = '',
  disabled,
  ...props
}) => (
  <button
    disabled={disabled || loading}
    className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0A2558] px-4 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#0D3175] hover:shadow active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 whitespace-nowrap shrink-0 ${className}`}
    {...props}
  >
    {loading ? (
      <>
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{loadingText}</span>
      </>
    ) : (
      <>
        {icon}
        <span>{children}</span>
      </>
    )}
  </button>
);

/* 6. FormDivider */
export const FormDivider: React.FC<{ label?: string }> = ({ label = 'OR' }) => (
  <div className="relative flex items-center py-0.5">
    <div className="flex-grow border-t border-slate-200" />
    <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
      {label}
    </span>
    <div className="flex-grow border-t border-slate-200" />
  </div>
);

/* 7. SocialLogin (Real secondary access options — no fake Google auth) */
interface SocialLoginProps {
  hasOfflineProfiles: boolean;
  onOfflineClick: () => void;
  onExploreHomeClick: () => void;
}

export const SocialLogin: React.FC<SocialLoginProps> = ({
  hasOfflineProfiles,
  onOfflineClick,
  onExploreHomeClick,
}) => (
  <div className="space-y-2">
    {hasOfflineProfiles ? (
      <button
        type="button"
        onClick={onOfflineClick}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
      >
        <WifiOff className="h-4 w-4 text-amber-600" />
        <span>Sign In with Trusted Offline Device</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={onExploreHomeClick}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
      >
        <Building2 className="h-4 w-4 text-[#0A2558]" />
        <span>View Hostel Rooms &amp; Tariff</span>
      </button>
    )}
  </div>
);

/* 8. PasswordStrength */
export function getPasswordStrengthInfo(pw: string) {
  if (!pw) {
    return { score: 0, label: 'Use 8+ chars with letters & digits', colorClass: 'bg-slate-200', textClass: 'text-slate-400' };
  }
  let checks = 0;
  if (pw.length >= 8) checks += 1;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) checks += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) checks += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) checks += 1;

  if (checks <= 1) {
    return { score: 1, label: 'Weak', colorClass: 'bg-rose-500', textClass: 'text-rose-600' };
  }
  if (checks === 2) {
    return { score: 2, label: 'Fair', colorClass: 'bg-amber-500', textClass: 'text-amber-600' };
  }
  if (checks === 3) {
    return { score: 3, label: 'Good', colorClass: 'bg-emerald-500', textClass: 'text-emerald-600' };
  }
  return { score: 4, label: 'Strong', colorClass: 'bg-emerald-600', textClass: 'text-emerald-700' };
}

export const PasswordStrength: React.FC<{ password: string }> = ({ password }) => {
  const info = useMemo(() => getPasswordStrengthInfo(password), [password]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-600">Password Strength:</span>
        <span className={`font-semibold ${info.textClass}`}>{info.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((lvl) => (
          <div
            key={lvl}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              info.score >= lvl ? info.colorClass : 'bg-slate-200'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

/* 9. AccountTypeSelector (Strictly Resident & Staff — NEVER exposes Admin) */
interface AccountTypeSelectorProps {
  value: 'RESIDENT' | 'STAFF';
  onChange: (next: 'RESIDENT' | 'STAFF') => void;
}

export const AccountTypeSelector: React.FC<AccountTypeSelectorProps> = ({ value, onChange }) => (
  <div className="space-y-1.5">
    <div className="text-xs font-semibold text-slate-700">Account Type</div>
    <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Account type">
      <button
        type="button"
        role="radio"
        aria-checked={value === 'RESIDENT'}
        onClick={() => onChange('RESIDENT')}
        className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-all ${
          value === 'RESIDENT'
            ? 'border-[#0A2558] bg-[#0A2558] text-white shadow-xs'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <UserCheck className="h-3.5 w-3.5" />
        <span>Resident</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={value === 'STAFF'}
        onClick={() => onChange('STAFF')}
        className={`flex h-10 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-all ${
          value === 'STAFF'
            ? 'border-[#0A2558] bg-[#0A2558] text-white shadow-xs'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        <Users className="h-3.5 w-3.5" />
        <span>Staff</span>
      </button>
    </div>
    <p className="text-[11px] text-slate-500 leading-snug">
      {value === 'STAFF'
        ? 'Staff requests require Hostel Admin review and role assignment before activation.'
        : 'Pre-admitted residents unlock instantly; new inquiries are reviewed by your Hostel Admin.'}
    </p>
  </div>
);

/* 10. ApprovalStatus */
export interface ApprovalStatusInfo {
  status: 'PENDING_APPROVAL' | 'REJECTED';
  name?: string;
  email?: string;
  requestedAccountType?: string;
  remarks?: string;
  message?: string;
}

interface ApprovalStatusProps {
  info: ApprovalStatusInfo;
  onBackToSignIn: () => void;
  onTryAnother: () => void;
}

export const ApprovalStatus: React.FC<ApprovalStatusProps> = ({
  info,
  onBackToSignIn,
  onTryAnother,
}) => {
  const isRejected = info.status === 'REJECTED';

  return (
    <div className="auth-fade-in space-y-5 text-center">
      <div
        className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
          isRejected ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
        }`}
      >
        {isRejected ? <ShieldAlert className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
      </div>

      <div className="space-y-1.5">
        <h2 className="text-xl font-bold text-[#09204A]">
          {isRejected ? 'Registration Declined' : 'Account Pending Approval'}
        </h2>
        <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
          {info.message ||
            (isRejected
              ? 'Your registration request was declined by the hostel administrator.'
              : 'Your registration request has been submitted safely. A Hostel Administrator will review and approve your access before you can open the portal.')}
        </p>
      </div>

      <div
        className={`rounded-xl border p-4 text-left text-xs space-y-1.5 ${
          isRejected
            ? 'border-rose-200 bg-rose-50/70 text-rose-950'
            : 'border-amber-200 bg-amber-50/70 text-amber-950'
        }`}
      >
        {info.name && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Applicant</span>
            <span className="font-semibold">{info.name}</span>
          </div>
        )}
        {info.email && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Email</span>
            <span className="font-mono">{info.email}</span>
          </div>
        )}
        {info.requestedAccountType && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Requested Access</span>
            <span className="font-semibold">{info.requestedAccountType}</span>
          </div>
        )}
        {isRejected && info.remarks && (
          <div className="border-t border-rose-200 pt-2 mt-1">
            <span className="font-semibold">Admin Note: </span>
            <span>{info.remarks}</span>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <AuthButton type="button" onClick={onBackToSignIn}>
          Back to Sign In
        </AuthButton>
        <button
          type="button"
          onClick={onTryAnother}
          className="text-xs font-medium text-[#2563EB] hover:underline"
        >
          Register a different account
        </button>
      </div>
    </div>
  );
};

/* 11. AuthFooter */
interface AuthFooterProps {
  promptText: string;
  linkLabel: string;
  to: string;
  onClick?: () => void;
}

export const AuthFooter: React.FC<AuthFooterProps> = ({
  promptText,
  linkLabel,
  to,
  onClick,
}) => (
  <p className="mt-5 text-center text-xs text-slate-600">
    {promptText}{' '}
    <Link
      to={to}
      onClick={onClick}
      className="font-semibold text-[#2563EB] hover:underline"
    >
      {linkLabel}
    </Link>
  </p>
);

export const AuthTrustStrip: React.FC = () => (
  <footer className="relative z-10 mx-auto flex w-full max-w-[1020px] flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 pb-5 pt-2 text-xs text-slate-600">
    <span className="inline-flex items-center gap-1.5">
      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
      Secure Authentication
    </span>
    <span className="inline-flex items-center gap-1.5">
      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
      Responsive Experience
    </span>
    <span className="inline-flex items-center gap-1.5">
      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
      Trusted by Residents
    </span>
    <span className="hidden sm:inline text-slate-400">·</span>
    <span className="font-medium text-[#0A2558]">
      Sri Srinivasa Boys Hostel · Your Home Away From Home
    </span>
  </footer>
);
