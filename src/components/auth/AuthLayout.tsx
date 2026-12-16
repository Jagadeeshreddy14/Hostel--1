import React from 'react';
import { Home, Layers } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AuthBrandPanel, type BrandPanelVariant } from './AuthBrandPanel';
import { HostelBrandCrest } from './AuthBrandLogo';
import { AuthTrustStrip } from './AuthFormPrimitives';

interface AuthLayoutProps {
  variant: BrandPanelVariant;
  activeRoute: 'LOGIN' | 'SIGNUP' | 'FORGOT_PASSWORD' | 'OTHER';
  showNavModeSwitch?: boolean;
  onOpenBlueprint?: () => void;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  variant,
  activeRoute,
  showNavModeSwitch = true,
  onOpenBlueprint,
  children,
}) => {
  const navigate = useNavigate();

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-x-hidden bg-[#EEF4FB] text-slate-900">
      {/* Ambient Soft Canvas Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-24 h-96 w-96 rounded-full bg-[#0A2558]/[0.06]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-10 -right-24 h-80 w-80 rounded-full bg-[#2563EB]/[0.07]"
      />

      {/* Quiet Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1040px] items-center justify-between gap-3 px-4 pt-4 pb-2 sm:px-6">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0A2558] transition-colors whitespace-nowrap shrink-0"
        >
          <Home className="h-3.5 w-3.5" />
          <span>Hostel Home</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3">
          {onOpenBlueprint && (
            <button
              type="button"
              onClick={onOpenBlueprint}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0A2558] transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Architecture</span>
            </button>
          )}
          {showNavModeSwitch && (
            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeRoute === 'LOGIN'
                    ? 'bg-[#0A2558] text-white'
                    : 'text-slate-600 hover:text-[#0A2558]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeRoute === 'SIGNUP'
                    ? 'bg-[#0A2558] text-white'
                    : 'text-slate-600 hover:text-[#0A2558]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Responsive Split-Screen Card: 45% Left Visual / 55% Right Auth Card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-3 py-3 sm:px-6 sm:py-6">
        <div className="auth-fade-in w-full max-w-[1020px] overflow-hidden rounded-[20px] border border-slate-200/80 bg-white shadow-[0_24px_60px_-15px_rgba(10,37,88,0.18)]">
          <div className="grid grid-cols-1 md:grid-cols-[38fr_62fr] lg:grid-cols-[45fr_55fr] min-h-[580px]">
            <AuthBrandPanel variant={variant} />

            {/* Right Form Container (55% Desktop / 62% Tablet / 100% Mobile) */}
            <section className="flex flex-col justify-center bg-white px-5 py-7 sm:px-10 sm:py-10">
              {/* Compact Mobile-only Top Brand Pill-less Identity */}
              <div className="mb-4 flex items-center justify-center gap-2.5 md:hidden">
                <HostelBrandCrest size="sm" />
                <div className="text-left">
                  <div className="text-sm font-bold leading-tight text-[#0A2558]">
                    Sri Srinivasa Boys Hostel
                  </div>
                  <div className="text-[11px] text-slate-500">Dilsukhnagar, Hyderabad</div>
                </div>
              </div>

              <div className="mx-auto w-full max-w-[440px]">{children}</div>
            </section>
          </div>
        </div>
      </main>

      <AuthTrustStrip />
    </div>
  );
};
