import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  CreditCard,
  Headphones,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { HostelBrandCrest } from './AuthBrandLogo';

export type BrandPanelVariant = 'SIGN_IN' | 'SIGN_UP' | 'FORGOT_PASSWORD' | 'SETUP' | 'OFFLINE';

const EXTERIOR_PHOTO = '/src/assets/images/hostel_exterior_hero_1797325657617.jpg';
const ROOM_INTERIOR_PHOTO = '/src/assets/images/hostel_room_interior_1797325656389.jpg';
const FALLBACK_COVER_PHOTO = '/assets/aistudio/sri_srinivasa_hostel_cover_1172kb_f33e8205.jpg';

interface AuthBrandPanelProps {
  variant: BrandPanelVariant;
  hostelName?: string;
  hostelLocation?: string;
}

export const AuthBrandPanel: React.FC<AuthBrandPanelProps> = ({
  variant,
  hostelName = 'Sri Srinivasa Boys Hostel',
  hostelLocation = 'Dilsukhnagar, Hyderabad',
}) => {
  const [useFallbackPhoto, setUseFallbackPhoto] = useState(false);

  useEffect(() => {
    setUseFallbackPhoto(false);
  }, [variant]);

  const photoSrc = useFallbackPhoto
    ? FALLBACK_COVER_PHOTO
    : variant === 'SIGN_UP'
    ? ROOM_INTERIOR_PHOTO
    : EXTERIOR_PHOTO;

  const isRecovery = variant === 'FORGOT_PASSWORD';

  return (
    <aside className="relative hidden md:flex flex-col justify-between overflow-hidden bg-[#0A2558] p-7 lg:p-9 text-white">
      <img
        src={photoSrc}
        alt={`${hostelName} campus showcase`}
        referrerPolicy="no-referrer"
        onError={() => {
          if (!useFallbackPhoto) setUseFallbackPhoto(true);
        }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-40 transition-opacity duration-300"
      />
      {/* Deep navy & electric blue scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#06183A]/92 via-[#0A2558]/82 to-[#0F357A]/90"
      />
      {/* Soft top-right ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-60 w-60 rounded-full bg-[#2563EB]/25 blur-3xl"
      />

      {/* Brand Logo & Hostel Identity */}
      <div className="relative z-10 flex items-center gap-3">
        <HostelBrandCrest onDark size="md" />
        <div>
          <div className="text-base lg:text-lg font-bold tracking-tight leading-tight text-white">
            {hostelName}
          </div>
          <div className="mt-0.5 text-xs text-sky-200/90">{hostelLocation}</div>
        </div>
      </div>

      {/* Main Promotional Copy */}
      <div className="relative z-10 my-auto py-8">
        {variant === 'SIGN_UP' ? (
          <>
            <h2 className="text-2xl lg:text-[2.05rem] font-bold leading-[1.15] tracking-tight text-white">
              Your Space.
              <br />
              Your <span className="text-[#22C55E]">Comfort.</span>
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-sky-100/90">
              Join our digital hostel community.
            </p>
          </>
        ) : isRecovery ? (
          <>
            <h2 className="text-2xl lg:text-[2.05rem] font-bold leading-[1.15] tracking-tight text-white">
              Don&apos;t Worry!
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-sky-100/90">
              We&apos;ll help you reset your password and get back access.
            </p>
          </>
        ) : variant === 'SETUP' ? (
          <>
            <h2 className="text-2xl lg:text-[2.05rem] font-bold leading-[1.15] tracking-tight text-white">
              Setup Your
              <br />
              Hostel <span className="text-[#22C55E]">Workspace.</span>
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-sky-100/90">
              Initialize your hostel tenant, RBAC roles, and primary Super Admin securely.
            </p>
          </>
        ) : variant === 'OFFLINE' ? (
          <>
            <h2 className="text-2xl lg:text-[2.05rem] font-bold leading-[1.15] tracking-tight text-white">
              Offline Ready.
              <br />
              Always <span className="text-[#22C55E]">Trusted.</span>
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-sky-100/90">
              Unlock cached hostel records safely on enrolled terminals during network outages.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-2xl lg:text-[2.05rem] font-bold leading-[1.15] tracking-tight text-white">
              Your Stay,
              <br />
              Managed <span className="text-[#22C55E]">Smarter.</span>
            </h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-sky-100/90">
              Experience a smarter way to manage your accommodation.
            </p>
          </>
        )}
      </div>

      {/* Bottom Highlights */}
      <div className="relative z-10 pb-6">
        {isRecovery ? (
          <div className="flex items-center gap-4 lg:gap-5">
            <div className="flex h-16 w-16 lg:h-20 lg:w-20 shrink-0 items-center justify-center rounded-full border-2 border-white/25 bg-white/10 backdrop-blur-sm">
              <ShieldCheck className="h-8 w-8 lg:h-9 lg:w-9 text-white" />
            </div>
            <ul className="space-y-2 text-xs lg:text-sm font-medium text-white">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" />
                <span>Secure &amp; Safe</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" />
                <span>Quick Recovery</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" />
                <span>Get Back Access</span>
              </li>
            </ul>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {(variant === 'SIGN_UP'
              ? [
                  { icon: BedDouble, title: 'Comfortable Rooms' },
                  { icon: ShieldCheck, title: 'Safe & Secure Environment' },
                  { icon: Headphones, title: '24/7 Support' },
                ]
              : [
                  { icon: BedDouble, title: 'Smart Room Management' },
                  { icon: CreditCard, title: 'Easy Rent Payments' },
                  { icon: Users, title: 'Seamless Resident Experience' },
                ]
            ).map((tile) => {
              const TileIcon = tile.icon;
              return (
                <div
                  key={tile.title}
                  className="flex flex-col items-center rounded-xl border border-white/15 bg-white/10 px-2 py-3 text-center backdrop-blur-sm transition-colors hover:bg-white/15"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white">
                    <TileIcon className="h-4 w-4" />
                  </div>
                  <span className="mt-2 text-[11px] font-medium leading-tight text-white">
                    {tile.title}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom sweeping wave accent */}
      <svg
        viewBox="0 0 600 90"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full"
      >
        <path
          d="M0,45 C140,88 320,8 600,62 L600,90 L0,90 Z"
          fill="#16A34A"
          fillOpacity="0.9"
        />
        <path
          d="M0,64 C180,25 380,92 600,38 L600,90 L0,90 Z"
          fill="#2563EB"
          fillOpacity="0.85"
        />
      </svg>
    </aside>
  );
};
