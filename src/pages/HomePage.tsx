import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  LayoutDashboard,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Utensils,
} from 'lucide-react';
import { formatINR } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  DEFAULT_WEBSITE_CONFIG,
  WEBSITE_THEME_PALETTES,
  type PublicOverviewResponse,
  type WebsiteConfig,
} from '../types/website';

const SHARING_LABELS: Record<number, string> = {
  1: 'Single Sharing',
  2: 'Two Sharing',
  3: 'Three Sharing',
  4: 'Four Sharing',
};

export interface HomePageProps {
  previewConfig?: WebsiteConfig;
  embeddedPreview?: boolean;
  previewHostelOverride?: Partial<PublicOverviewResponse['hostel']>;
}

export const HomePage: React.FC<HomePageProps> = ({
  previewConfig,
  embeddedPreview = false,
  previewHostelOverride,
}) => {
  const { user } = useAuth();
  const overviewQuery = useQuery({
    queryKey: ['public-hostel-overview'],
    queryFn: async () => {
      const res = await fetch('/api/public/hostel-overview');
      if (!res.ok) throw new Error('Failed to load hostel overview');
      return res.json() as Promise<PublicOverviewResponse>;
    },
    staleTime: 30_000,
  });

  const data = overviewQuery.data;
  const cfg: WebsiteConfig = previewConfig ?? data?.websiteConfig ?? DEFAULT_WEBSITE_CONFIG;
  const palette =
    WEBSITE_THEME_PALETTES[cfg.colorTheme] ?? WEBSITE_THEME_PALETTES.NAVY_EMERALD;

  const isMidnightDark = cfg.layoutTemplate === 'MIDNIGHT_CORPORATE';
  const radiusCard = cfg.cardStyle === 'SHARP' ? 'rounded-sm' : 'rounded-xl';
  const radiusInner = cfg.cardStyle === 'SHARP' ? 'rounded-sm' : 'rounded-lg';

  const hostelName =
    previewHostelOverride?.name || data?.hostel.name || 'Sri Srinivasa Boys Hostel';
  const areaCity = `${previewHostelOverride?.area || data?.hostel.area || 'Dilsukhnagar'}, ${
    previewHostelOverride?.city || data?.hostel.city || 'Hyderabad'
  }`;
  const fullAddress =
    previewHostelOverride?.fullAddress ||
    data?.hostel.fullAddress ||
    'Dilsukhnagar, Hyderabad, Telangana 500060';
  const contactNumber =
    previewHostelOverride?.contactNumber || data?.hostel.contactNumber || '+91 98480 00000';
  const visitorTimings =
    previewHostelOverride?.visitorTimings ||
    data?.hostel.visitorTimings ||
    '09:00 AM - 08:00 PM';
  const receptionHours =
    previewHostelOverride?.receptionHours ||
    data?.hostel.receptionHours ||
    '07:00 AM - 10:00 PM';

  const availableBeds = data?.stats.availableBeds ?? 18;
  const totalBeds = data?.stats.totalBeds ?? 150;
  const totalRooms = data?.stats.totalRooms ?? 42;
  const startingRent = data?.stats.startingRent ?? 5800;

  const isResidentUser = (user?.roleName || user?.role) === 'RESIDENT';
  const dashboardRoute = isResidentUser ? '/resident/dashboard' : '/admin/dashboard';

  const navItems = [
    cfg.sections.showRooms ? { href: '#rooms', label: 'Rooms' } : null,
    cfg.sections.showFacilities ? { href: '#facilities', label: 'Facilities' } : null,
    cfg.sections.showPhonePe ? { href: '#pay-rent', label: 'PhonePe Pay' } : null,
    cfg.sections.showPolicies ? { href: '#policies', label: 'Hostel Rules' } : null,
  ].filter((item): item is { href: string; label: string } => Boolean(item));

  const renderPrimaryCta = (variant: 'accent' | 'light' = 'accent') => {
    const className = `inline-flex h-10 items-center justify-center gap-2 ${
      cfg.cardStyle === 'SHARP' ? 'rounded-sm' : 'rounded-md'
    } px-5 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0`;
    const style =
      variant === 'light'
        ? { backgroundColor: '#FFFFFF', color: palette.primaryHex }
        : { backgroundColor: palette.accentHex, color: '#FFFFFF' };

    if (embeddedPreview) {
      return (
        <span className={className} style={style}>
          {cfg.primaryCtaLabel}
          <ArrowRight className="h-4 w-4" />
        </span>
      );
    }
    return (
      <Link to="/login?portal=resident" className={className} style={style}>
        {cfg.primaryCtaLabel}
        <ArrowRight className="h-4 w-4" />
      </Link>
    );
  };

  const renderSecondaryCta = (onDark = false) => (
    <a
      href={embeddedPreview ? undefined : '#rooms'}
      onClick={(e) => {
        if (embeddedPreview) e.preventDefault();
      }}
      className={`inline-flex h-10 items-center justify-center border px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
        cfg.cardStyle === 'SHARP' ? 'rounded-sm' : 'rounded-md'
      } ${
        onDark
          ? 'border-white/25 text-white hover:bg-white/10'
          : 'border-slate-300 text-slate-800 hover:bg-slate-50'
      }`}
    >
      {cfg.secondaryCtaLabel}
    </a>
  );

  const renderWorkingHoursCard = (darkStyle: boolean) => (
    <div
      className={`${radiusInner} border p-5 ${
        darkStyle ? 'border-white/15 text-white' : 'border-slate-200 bg-slate-50 text-slate-900'
      }`}
      style={darkStyle ? { backgroundColor: palette.primaryHex } : undefined}
    >
      <div className="flex items-center justify-between gap-2 border-b pb-3 border-current/15">
        <span className="text-sm font-semibold">Reception &amp; Visiting Hours</span>
        <Clock
          className="h-4 w-4"
          style={{ color: darkStyle ? '#38BDF8' : palette.accentHex }}
        />
      </div>
      <div className="mt-3 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className={darkStyle ? 'text-slate-300' : 'text-slate-500'}>Office Desk</span>
          <span className="font-semibold tabular-nums">{receptionHours}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className={darkStyle ? 'text-slate-300' : 'text-slate-500'}>Visitor Hours</span>
          <span className="font-semibold tabular-nums">{visitorTimings}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className={darkStyle ? 'text-slate-300' : 'text-slate-500'}>PhonePe Support</span>
          <span className="font-semibold tabular-nums">24x7 Digital UPI</span>
        </div>
      </div>
      {!embeddedPreview && (
        <div className="mt-4">
          <Link
            to="/login?portal=resident"
            className={`inline-flex w-full items-center justify-center ${
              cfg.cardStyle === 'SHARP' ? 'rounded-sm' : 'rounded-md'
            } px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90`}
            style={{ backgroundColor: palette.accentHex }}
          >
            Pay Rent / Contact Office
          </Link>
        </div>
      )}
    </div>
  );

  const renderMetricBar = (onDarkHero = false) => (
    <div
      className={`mt-12 grid grid-cols-2 gap-6 lg:grid-cols-4 lg:gap-0 ${
        onDarkHero
          ? 'rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur-sm lg:divide-x lg:divide-white/10'
          : 'rounded-2xl border border-slate-200/80 bg-white p-6 shadow-lg shadow-slate-900/5 lg:divide-x lg:divide-slate-100'
      }`}
    >
      <div className="lg:pr-6">
        <div className={`text-xs font-medium uppercase tracking-wider ${onDarkHero ? 'text-slate-300' : 'text-slate-500'}`}>
          Available Beds Now
        </div>
        <div
          className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl"
          style={{ color: onDarkHero ? '#34D399' : palette.accentHex }}
        >
          {availableBeds} Beds
        </div>
      </div>
      <div className="lg:px-6">
        <div className={`text-xs font-medium uppercase tracking-wider ${onDarkHero ? 'text-slate-300' : 'text-slate-500'}`}>
          Monthly Tariff Starts At
        </div>
        <div
          className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl"
          style={{ color: onDarkHero ? '#FFFFFF' : palette.primaryHex }}
        >
          {formatINR(startingRent)}
        </div>
      </div>
      <div className="lg:px-6">
        <div className={`text-xs font-medium uppercase tracking-wider ${onDarkHero ? 'text-slate-300' : 'text-slate-500'}`}>
          Hostel Capacity
        </div>
        <div
          className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl"
          style={{ color: onDarkHero ? '#FFFFFF' : palette.primaryHex }}
        >
          {totalBeds} Residents
        </div>
      </div>
      <div className="lg:pl-6">
        <div className={`text-xs font-medium uppercase tracking-wider ${onDarkHero ? 'text-slate-300' : 'text-slate-500'}`}>
          Reception Hours
        </div>
        <div
          className="mt-1.5 text-lg font-semibold tracking-tight tabular-nums sm:text-xl"
          style={{ color: onDarkHero ? '#FFFFFF' : palette.primaryHex }}
        >
          {receptionHours}
        </div>
      </div>
    </div>
  );

  const renderKpiPlusHoursStrip = (darkCanvas: boolean) => (
    <section
      className={`py-10 ${
        darkCanvas
          ? 'border-y border-white/10'
          : 'border-y border-slate-200 bg-white'
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-3 gap-6 lg:col-span-7">
            <div>
              <div
                className="text-3xl font-bold tabular-nums sm:text-4xl"
                style={{ color: darkCanvas ? '#FFFFFF' : palette.primaryHex }}
              >
                {availableBeds}
              </div>
              <div className={`mt-1 text-xs ${darkCanvas ? 'text-slate-300' : 'text-slate-600'}`}>
                Available Beds
              </div>
            </div>
            <div>
              <div
                className="text-3xl font-bold tabular-nums sm:text-4xl"
                style={{ color: darkCanvas ? '#38BDF8' : palette.accentHex }}
              >
                {totalRooms}
              </div>
              <div className={`mt-1 text-xs ${darkCanvas ? 'text-slate-300' : 'text-slate-600'}`}>
                Furnished Rooms
              </div>
            </div>
            <div>
              <div
                className="text-3xl font-bold tabular-nums sm:text-4xl"
                style={{ color: darkCanvas ? '#FFFFFF' : palette.primaryHex }}
              >
                {totalBeds}+
              </div>
              <div className={`mt-1 text-xs ${darkCanvas ? 'text-slate-300' : 'text-slate-600'}`}>
                Total Capacity
              </div>
            </div>
          </div>
          <div className="lg:col-span-5">{renderWorkingHoursCard(true)}</div>
        </div>
      </div>
    </section>
  );

  const renderReferenceBentoBlock = (variant: 'DARK' | 'LIGHT') => {
    const isDark = variant === 'DARK';
    return (
      <section
        className={`py-16 ${isDark ? 'text-white' : 'border-t border-slate-200 bg-slate-50/70'}`}
        style={isDark ? { backgroundColor: palette.primaryHex } : undefined}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ color: isDark ? '#FFFFFF' : palette.primaryHex, textWrap: 'balance' }}
            >
              {cfg.bentoSectionTitle}
            </h2>
            <p className={`mt-2 text-sm ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {cfg.aboutSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div
                className={`relative h-full min-h-[260px] overflow-hidden ${radiusCard} border ${
                  isDark ? 'border-white/15 bg-slate-900' : 'border-slate-200 bg-white'
                }`}
              >
                <img
                  src="/src/assets/images/hostel_dining_study_1797325661757.jpg"
                  alt="Hostel dining and study facilities"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-5 text-white">
                  <div className="text-xs font-medium text-emerald-300">Daily Mess &amp; Study</div>
                  <div className="mt-0.5 text-sm font-semibold">
                    Three Fresh Meals &amp; Study Lounge
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {cfg.highlights.slice(0, 4).map((hl, idx) => (
                <div
                  key={`${hl.title}-${idx}`}
                  className={`${radiusInner} border p-5 flex flex-col justify-between ${
                    isDark
                      ? 'border-white/15 bg-white/[0.06] text-white'
                      : 'border-slate-200 bg-white text-slate-900'
                  }`}
                >
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold text-white"
                    style={{ backgroundColor: palette.accentHex }}
                  >
                    0{idx + 1}
                  </div>
                  <div className="mt-4">
                    <h3
                      className="text-base font-semibold"
                      style={{ color: isDark ? '#FFFFFF' : palette.primaryHex }}
                    >
                      {hl.title}
                    </h3>
                    <p
                      className={`mt-1.5 text-xs leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {hl.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div
      className={`min-h-screen ${isMidnightDark ? 'text-white' : 'bg-white text-slate-900'}`}
      style={isMidnightDark ? { backgroundColor: palette.primaryDarkHex } : undefined}
    >
      {/* Optional Announcement Strip */}
      {cfg.sections.showAnnouncement && cfg.announcementText.trim().length > 0 && (
        <div
          className="px-4 py-2 text-center text-xs font-medium text-white"
          style={{ backgroundColor: palette.primaryHex }}
        >
          {cfg.announcementText}
        </div>
      )}

      {/* Strict 3-zone Top Bar Contract */}
      <header
        className={`${embeddedPreview ? '' : 'sticky top-0 z-30'} border-b ${
          isMidnightDark
            ? 'border-white/10 text-white'
            : 'border-slate-200 bg-white/95 backdrop-blur-sm text-slate-900'
        }`}
        style={isMidnightDark ? { backgroundColor: palette.primaryHex } : undefined}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {embeddedPreview ? (
            <span
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
              style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                style={{ backgroundColor: palette.accentHex }}
              >
                <Building2 className="h-4 w-4" />
              </span>
              {cfg.brandShortName}
            </span>
          ) : (
            <Link
              to="/home"
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
              style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
                style={{ backgroundColor: palette.accentHex }}
              >
                <Building2 className="h-4 w-4" />
              </span>
              {cfg.brandShortName}
            </Link>
          )}

          <nav
            className={`hidden md:flex items-center gap-6 text-sm font-medium ${
              isMidnightDark ? 'text-slate-200' : 'text-slate-600'
            }`}
            aria-label="Primary Navigation"
          >
            {navItems.map((nav) => (
              <a
                key={nav.href}
                href={embeddedPreview ? undefined : nav.href}
                onClick={(e) => {
                  if (embeddedPreview) e.preventDefault();
                }}
                className={`${
                  isMidnightDark ? 'hover:text-white' : 'hover:text-slate-900'
                } hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
              >
                {nav.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!embeddedPreview && <PWAInstallButton variant="outline" />}
            {embeddedPreview ? (
              <span
                className="inline-flex h-9 items-center justify-center rounded-md px-3.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
                style={{ backgroundColor: palette.accentHex }}
              >
                Sign In
              </span>
            ) : user ? (
              <Button
                asChild
                variant="default"
                size="sm"
                className="whitespace-nowrap shrink-0"
                style={{ backgroundColor: palette.accentHex }}
              >
                <Link to={dashboardRoute}>
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Dashboard
                </Link>
              </Button>
            ) : (
              <Button
                asChild
                variant="default"
                size="sm"
                className="whitespace-nowrap shrink-0"
                style={{ backgroundColor: palette.accentHex }}
              >
                <Link to="/login">Sign In</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* 1. MIDNIGHT_CORPORATE (Screenshot Panel 1: Full Deep Navy Editorial) */}
        {cfg.layoutTemplate === 'MIDNIGHT_CORPORATE' && (
          <>
            <section
              className="border-b border-white/10 py-14 lg:py-16"
              style={{ backgroundColor: palette.primaryHex }}
            >
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
                  <div className="flex flex-col justify-between gap-6 lg:col-span-6">
                    <div className="space-y-4">
                      <p className="text-xs font-medium text-slate-300">
                        {hostelName} · {areaCity}
                      </p>
                      <h1
                        className="font-bold tracking-tight leading-[1.1] text-white"
                        style={{
                          fontSize: 'clamp(2.15rem, 4vw, 3.35rem)',
                          textWrap: 'balance',
                        }}
                      >
                        {cfg.heroTitle}{' '}
                        {cfg.heroHighlightAccent && (
                          <span style={{ color: '#38BDF8' }}>{cfg.heroHighlightAccent}</span>
                        )}
                      </h1>
                      <p className="max-w-xl text-base leading-relaxed text-slate-300">
                        {cfg.heroSubtitle}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        {renderPrimaryCta('accent')}
                        {renderSecondaryCta(true)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 border-t border-white/10 pt-4 text-xs text-slate-300">
                      <span>Best Monthly Pricing</span>
                      <span>Direct PhonePe UPI</span>
                      <span>24/7 Warden Desk</span>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div
                      className={`relative h-full min-h-[280px] overflow-hidden ${radiusCard} border border-white/15 bg-slate-900`}
                    >
                      <img
                        src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                        alt={`${hostelName} exterior`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 text-white">
                        <p className="text-xs text-sky-300">{fullAddress}</p>
                        <p className="mt-0.5 text-sm font-semibold">{cfg.heroPhotoCaption}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {cfg.sections.showAboutAndHours && (
              <section className="py-14">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <div className="space-y-5 lg:col-span-6">
                      <h2
                        className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
                        style={{ textWrap: 'balance' }}
                      >
                        {cfg.aboutTitle}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-300">{cfg.aboutSubtitle}</p>
                      <div className="grid grid-cols-1 gap-2 text-xs text-slate-200 sm:grid-cols-2">
                        <div className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-sky-400" />
                          <span>{cfg.missionTitle}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-sky-400" />
                          <span>{cfg.visionTitle}</span>
                        </div>
                      </div>
                      {renderWorkingHoursCard(true)}
                    </div>

                    <div className="lg:col-span-6">
                      <div
                        className={`relative h-[320px] overflow-hidden ${radiusCard} border border-white/15 bg-slate-900`}
                      >
                        <img
                          src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                          alt="Furnished hostel sharing bedroom"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <div className="absolute bottom-4 right-4 rounded-lg border border-white/15 bg-slate-950/90 px-4 py-3 text-white">
                          <div className="text-lg font-bold tabular-nums">{totalBeds}+</div>
                          <div className="text-[11px] text-slate-300">Managed Resident Beds</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {cfg.sections.showMetricsBar && renderKpiPlusHoursStrip(true)}
            {cfg.sections.showHighlights && renderReferenceBentoBlock('DARK')}
          </>
        )}

        {/* 2. SPLIT_HYBRID_NAVY (Screenshot Panel 2: Navy Hero Panel + White KPIs + Dark Bento) */}
        {cfg.layoutTemplate === 'SPLIT_HYBRID_NAVY' && (
          <>
            <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
                <div
                  className={`flex flex-col justify-between gap-6 ${radiusCard} p-8 text-white lg:col-span-6`}
                  style={{ backgroundColor: palette.primaryHex }}
                >
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-slate-300">
                      {hostelName} · {areaCity}
                    </p>
                    <h1
                      className="font-bold tracking-tight leading-[1.1] text-white"
                      style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.2rem)', textWrap: 'balance' }}
                    >
                      {cfg.heroTitle}{' '}
                      {cfg.heroHighlightAccent && (
                        <span style={{ color: '#38BDF8' }}>{cfg.heroHighlightAccent}</span>
                      )}
                    </h1>
                    <p className="text-sm leading-relaxed text-slate-200">{cfg.heroSubtitle}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {renderPrimaryCta('accent')}
                      {renderSecondaryCta(true)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-5 border-t border-white/15 pt-4 text-xs text-slate-300">
                    <span>Biometric Access</span>
                    <span>Three Daily Meals</span>
                    <span>PhonePe UPI Billing</span>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div
                    className={`relative h-full min-h-[280px] overflow-hidden ${radiusCard} border border-slate-200 bg-slate-100`}
                  >
                    <img
                      src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                      alt={`${hostelName} campus`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-5 text-white">
                      <p className="text-xs text-emerald-300">{fullAddress}</p>
                      <p className="mt-0.5 text-sm font-semibold">{cfg.heroPhotoCaption}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {cfg.sections.showMetricsBar && renderKpiPlusHoursStrip(false)}

            {cfg.sections.showAboutAndHours && (
              <section className="py-14 bg-white">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-6">
                      <h2
                        className="text-2xl font-bold tracking-tight sm:text-3xl"
                        style={{ color: palette.primaryHex }}
                      >
                        {cfg.aboutTitle}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-600">{cfg.aboutSubtitle}</p>
                      <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                        <div className="rounded-lg border border-slate-200 p-3.5">
                          <div
                            className="text-xs font-semibold"
                            style={{ color: palette.primaryHex }}
                          >
                            {cfg.missionTitle}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{cfg.missionText}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 p-3.5">
                          <div
                            className="text-xs font-semibold"
                            style={{ color: palette.primaryHex }}
                          >
                            {cfg.visionTitle}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{cfg.visionText}</p>
                        </div>
                      </div>
                    </div>
                    <div className="lg:col-span-6">
                      <div
                        className={`relative h-[300px] overflow-hidden ${radiusCard} border border-slate-200 bg-slate-100`}
                      >
                        <img
                          src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                          alt="Furnished hostel room"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {cfg.sections.showHighlights && renderReferenceBentoBlock('DARK')}
          </>
        )}

        {/* 3. FULL_BANNER_OVERLAY (Screenshot Panel 3: Full-Width Photo Hero Banner + Mission Split + Light Grid) */}
        {cfg.layoutTemplate === 'FULL_BANNER_OVERLAY' && (
          <>
            <section className="relative min-h-[420px] overflow-hidden bg-slate-950 text-white">
              <img
                src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                alt={`${hostelName} residence`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(7,22,48,0.72) 0%, rgba(7,22,48,0.82) 100%)',
                }}
              />
              <div className="relative mx-auto flex min-h-[420px] max-w-5xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6 lg:px-8">
                <p className="text-xs font-medium text-sky-300">
                  {hostelName} · {areaCity}
                </p>
                <h1
                  className="mt-3 font-bold tracking-tight leading-[1.1] text-white"
                  style={{ fontSize: 'clamp(2.25rem, 4.3vw, 3.6rem)', textWrap: 'balance' }}
                >
                  {cfg.heroTitle}{' '}
                  {cfg.heroHighlightAccent && (
                    <span className="block text-sky-300">{cfg.heroHighlightAccent}</span>
                  )}
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
                  {cfg.heroSubtitle}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {renderPrimaryCta('accent')}
                  {renderSecondaryCta(true)}
                </div>
              </div>
            </section>

            {cfg.sections.showAboutAndHours && (
              <section className="py-16 bg-white">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <div className="relative lg:col-span-5">
                      <div
                        className={`h-[320px] overflow-hidden ${radiusCard} border border-slate-200 bg-slate-100`}
                      >
                        <img
                          src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                          alt="Hostel study bedroom"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                      {cfg.yearsBadgeNumber && (
                        <div
                          className={`mt-4 inline-flex items-center gap-3 ${radiusInner} px-5 py-3 text-white sm:absolute sm:-bottom-4 sm:left-4 sm:mt-0`}
                          style={{ backgroundColor: palette.accentHex }}
                        >
                          <span className="text-2xl font-bold tabular-nums">
                            {cfg.yearsBadgeNumber}
                          </span>
                          <span className="text-xs font-medium">{cfg.yearsBadgeLabel}</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-5 lg:col-span-7">
                      <h2
                        className="text-2xl font-bold tracking-tight sm:text-3xl"
                        style={{ color: palette.primaryHex }}
                      >
                        {cfg.aboutTitle}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-600">{cfg.aboutSubtitle}</p>
                      <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
                        <div>
                          <h3
                            className="text-sm font-semibold"
                            style={{ color: palette.primaryHex }}
                          >
                            {cfg.missionTitle}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {cfg.missionText}
                          </p>
                        </div>
                        <div>
                          <h3
                            className="text-sm font-semibold"
                            style={{ color: palette.primaryHex }}
                          >
                            {cfg.visionTitle}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {cfg.visionText}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {cfg.sections.showMetricsBar && renderKpiPlusHoursStrip(false)}
            {cfg.sections.showHighlights && renderReferenceBentoBlock('LIGHT')}
          </>
        )}

        {/* 4. CLEAN_WHITE_BENTO (Screenshot Panel 4: Crisp Light White Studio + Hours Card + Light Bento) */}
        {cfg.layoutTemplate === 'CLEAN_WHITE_BENTO' && (
          <>
            <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
                <div className="flex flex-col justify-between gap-6 lg:col-span-6">
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-slate-500">
                      {hostelName} · {areaCity}
                    </p>
                    <h1
                      className="font-bold tracking-tight leading-[1.1]"
                      style={{
                        color: palette.primaryHex,
                        fontSize: 'clamp(2.15rem, 4vw, 3.35rem)',
                        textWrap: 'balance',
                      }}
                    >
                      {cfg.heroTitle}{' '}
                      {cfg.heroHighlightAccent && (
                        <span style={{ color: palette.accentHex }}>{cfg.heroHighlightAccent}</span>
                      )}
                    </h1>
                    <p className="max-w-xl text-base leading-relaxed text-slate-600">
                      {cfg.heroSubtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      {renderPrimaryCta('accent')}
                      {renderSecondaryCta(false)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 border-t border-slate-200 pt-4 text-xs text-slate-500">
                    <span>All-Inclusive Monthly Tariff</span>
                    <span>Instant PhonePe UPI</span>
                    <span>Daily Security &amp; Meals</span>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div
                    className={`relative h-full min-h-[280px] overflow-hidden ${radiusCard} border border-slate-200 bg-slate-100`}
                  >
                    <img
                      src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                      alt={`${hostelName} front view`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            {cfg.sections.showAboutAndHours && (
              <section className="border-t border-slate-200 bg-slate-50/50 py-14">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <div className="space-y-5 lg:col-span-6">
                      <h2
                        className="text-2xl font-bold tracking-tight sm:text-3xl"
                        style={{ color: palette.primaryHex }}
                      >
                        {cfg.aboutTitle}
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-600">{cfg.aboutSubtitle}</p>
                      {renderWorkingHoursCard(false)}
                    </div>
                    <div className="lg:col-span-6">
                      <div
                        className={`relative h-[310px] overflow-hidden ${radiusCard} border border-slate-200 bg-white`}
                      >
                        <img
                          src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                          alt="Clean furnished hostel beds"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {cfg.sections.showMetricsBar && renderKpiPlusHoursStrip(false)}
            {cfg.sections.showHighlights && renderReferenceBentoBlock('LIGHT')}
          </>
        )}

        {/* 5. ORIGINAL SPLIT_EXECUTIVE */}
        {cfg.layoutTemplate === 'SPLIT_EXECUTIVE' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="flex flex-col justify-between gap-8 lg:col-span-6">
                <div className="space-y-5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    <span>{hostelName}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">{areaCity}</span>
                  </div>
                  <h1
                    className="font-bold tracking-tight leading-[1.08]"
                    style={{
                      color: palette.primaryHex,
                      fontSize: 'clamp(2.25rem, 4.2vw, 3.5rem)',
                      textWrap: 'balance',
                    }}
                  >
                    {cfg.heroTitle}
                  </h1>
                  <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                    {cfg.heroSubtitle}
                  </p>
                </div>

                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-3.5">
                    {renderPrimaryCta('accent')}
                    {renderSecondaryCta(false)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Zero Brokerage
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Instant PhonePe Receipts
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      24/7 CCTV &amp; Security
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div
                  className={`relative h-full min-h-[300px] overflow-hidden ${radiusCard} border border-slate-200/80 bg-slate-100 shadow-xl shadow-slate-900/10`}
                >
                  <img
                    src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                    alt={`${hostelName} building exterior`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover lg:h-full"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="pointer-events-none absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-900 shadow-md backdrop-blur-sm">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    <span className="tabular-nums">{availableBeds} Beds Available</span>
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6 text-white">
                    <p className="text-xs font-medium text-emerald-300">{fullAddress}</p>
                    <p className="mt-1 text-sm font-semibold">{cfg.heroPhotoCaption}</p>
                  </div>
                </div>
              </div>
            </div>

            {cfg.sections.showMetricsBar && renderMetricBar(false)}
          </section>
        )}

        {/* 6. ORIGINAL CENTERED_SHOWCASE */}
        {cfg.layoutTemplate === 'CENTERED_SHOWCASE' && (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <div className="mx-auto max-w-3xl text-center space-y-5">
              <p className="text-xs font-medium text-slate-500">
                {hostelName}
                <span aria-hidden="true"> · </span>
                {areaCity}
              </p>
              <h1
                className="mx-auto font-bold tracking-tight leading-[1.1]"
                style={{
                  color: palette.primaryHex,
                  fontSize: 'clamp(2.2rem, 4.2vw, 3.5rem)',
                  textWrap: 'balance',
                }}
              >
                {cfg.heroTitle}
              </h1>
              <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-600">
                {cfg.heroSubtitle}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                {renderPrimaryCta('accent')}
                {renderSecondaryCta(false)}
              </div>
            </div>

            <div
              className={`mt-10 relative h-[320px] sm:h-[400px] overflow-hidden ${radiusCard} border border-slate-200 bg-slate-100`}
            >
              <img
                src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                alt={`${hostelName} campus`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-between gap-2 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-6 text-white sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-medium text-emerald-300">{fullAddress}</p>
                  <p className="mt-1 text-base font-semibold">{cfg.heroPhotoCaption}</p>
                </div>
                <span className="text-xs font-medium text-slate-200 tabular-nums">
                  Starting {formatINR(startingRent)} / month
                </span>
              </div>
            </div>

            {cfg.sections.showMetricsBar && renderMetricBar(false)}
          </section>
        )}

        {/* 7. ORIGINAL DARK_HERO_MODERN */}
        {cfg.layoutTemplate === 'DARK_HERO_MODERN' && (
          <section style={{ backgroundColor: palette.primaryHex }} className="text-white">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
              <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
                <div className="flex flex-col justify-between gap-6 lg:col-span-7">
                  <div className="space-y-5">
                    <p className="text-xs font-medium text-slate-300 tracking-wide">
                      {hostelName}
                      <span aria-hidden="true"> · </span>
                      {areaCity}
                    </p>
                    <h1
                      className="font-bold tracking-tight leading-[1.1] text-white"
                      style={{
                        fontSize: 'clamp(2.15rem, 4vw, 3.4rem)',
                        textWrap: 'balance',
                      }}
                    >
                      {cfg.heroTitle}{' '}
                      {cfg.heroHighlightAccent && (
                        <span className="text-emerald-300">{cfg.heroHighlightAccent}</span>
                      )}
                    </h1>
                    <p className="max-w-xl text-base leading-relaxed text-slate-200 tracking-[0.01em]">
                      {cfg.heroSubtitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    {renderPrimaryCta('accent')}
                    {renderSecondaryCta(true)}
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div
                    className={`relative h-full min-h-[260px] overflow-hidden ${radiusInner} border border-white/15 bg-slate-900`}
                  >
                    <img
                      src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                      alt={`${hostelName} entrance`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 text-white">
                      <p className="text-xs font-medium text-emerald-300">{fullAddress}</p>
                      <p className="mt-0.5 text-sm font-semibold">{cfg.heroPhotoCaption}</p>
                    </div>
                  </div>
                </div>
              </div>

              {cfg.sections.showMetricsBar && renderMetricBar(true)}
            </div>
          </section>
        )}

        {/* Highlights strip for original 3 templates */}
        {(cfg.layoutTemplate === 'SPLIT_EXECUTIVE' ||
          cfg.layoutTemplate === 'CENTERED_SHOWCASE' ||
          cfg.layoutTemplate === 'DARK_HERO_MODERN') &&
          cfg.sections.showHighlights &&
          cfg.highlights.length > 0 && (
            <section className="border-t border-slate-200 bg-white py-10">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {cfg.highlights.slice(0, 4).map((hl, idx) => (
                    <div
                      key={`${hl.title}-${idx}`}
                      className={`${radiusInner} border border-slate-200 bg-slate-50/60 p-4`}
                    >
                      <h3 className="text-sm font-semibold" style={{ color: palette.primaryHex }}>
                        {hl.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {hl.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

        {/* 01. Rooms & Rent Plans */}
        {cfg.sections.showRooms && (
          <section
            id="rooms"
            className={`border-t py-16 ${
              isMidnightDark
                ? 'border-white/10 text-white'
                : 'border-slate-200 bg-slate-50/60 text-slate-900'
            }`}
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl">
                <h2
                  className="text-2xl font-bold tracking-tight sm:text-3xl"
                  style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                >
                  {cfg.roomsSectionTitle}
                </h2>
                <p
                  className={`mt-2 text-sm ${
                    isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {cfg.roomsSectionSubtitle}
                </p>
              </div>

              <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                  {(data?.rentPlans || []).slice(0, 4).map((plan, idx) => (
                    <div
                      key={`${plan.sharingType}-${plan.roomTypeLabel}-${idx}`}
                      className={`flex flex-col justify-between ${radiusInner} border p-5 ${
                        isMidnightDark
                          ? 'border-white/15 bg-white/[0.04]'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div>
                        <div
                          className={`flex items-center justify-between text-xs ${
                            isMidnightDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          <span>
                            {SHARING_LABELS[plan.sharingType] || `${plan.sharingType} Sharing`}
                          </span>
                          <span className="tabular-nums">Due by {plan.rentDueDay ?? 5}th</span>
                        </div>
                        <h3
                          className="mt-1.5 text-base font-semibold"
                          style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                        >
                          {plan.roomTypeLabel}
                        </h3>
                      </div>

                      <div
                        className={`mt-5 border-t pt-4 ${
                          isMidnightDark ? 'border-white/10' : 'border-slate-100'
                        }`}
                      >
                        <div className="flex items-baseline justify-between">
                          <span
                            className="text-2xl font-bold tabular-nums"
                            style={{ color: isMidnightDark ? '#38BDF8' : palette.primaryHex }}
                          >
                            {formatINR(plan.monthlyRent)}
                          </span>
                          <span
                            className={`text-xs ${
                              isMidnightDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            per month
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-xs tabular-nums ${
                            isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          Refundable Security Deposit: {formatINR(plan.securityDeposit)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="lg:col-span-5">
                  <div
                    className={`flex h-full flex-col overflow-hidden ${radiusInner} border ${
                      isMidnightDark
                        ? 'border-white/15 bg-white/[0.04]'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="relative flex-1 min-h-[240px] bg-slate-800">
                      <img
                        src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                        alt="Furnished hostel room interior"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <div
                      className={`border-t p-5 ${
                        isMidnightDark ? 'border-white/10' : 'border-slate-200'
                      }`}
                    >
                      <div
                        className="flex items-center gap-2 text-sm font-semibold"
                        style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                      >
                        <BedDouble className="h-4 w-4" style={{ color: palette.accentHex }} />
                        <span>Furnished Cots, Lockers &amp; Study Desks</span>
                      </div>
                      <p
                        className={`mt-1.5 text-xs leading-relaxed ${
                          isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        Every resident is allocated a dedicated numbered bed, personal wardrobe locker, individual charging socket, and study space with optional AC rooms.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 02. Facilities & Dining */}
        {cfg.sections.showFacilities && (
          <section
            id="facilities"
            className={`border-t py-16 ${
              isMidnightDark ? 'border-white/10 text-white' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <div
                    className={`flex h-full flex-col overflow-hidden ${radiusInner} border ${
                      isMidnightDark
                        ? 'border-white/15 bg-white/[0.04]'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="relative flex-1 min-h-[240px] bg-slate-800">
                      <img
                        src="/src/assets/images/hostel_dining_study_1797325661757.jpg"
                        alt="Hostel dining hall and study lounge"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <div
                      className={`border-t p-5 ${
                        isMidnightDark ? 'border-white/10' : 'border-slate-200'
                      }`}
                    >
                      <div
                        className="flex items-center gap-2 text-sm font-semibold"
                        style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                      >
                        <Utensils className="h-4 w-4" style={{ color: palette.accentHex }} />
                        <span>Three Daily Meals &amp; Study Hall</span>
                      </div>
                      <p
                        className={`mt-1.5 text-xs leading-relaxed ${
                          isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        Weekly rotating mess menu published directly inside the Resident Portal with clean dining seating and evening snacks.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-center lg:col-span-7">
                  <h2
                    className="text-2xl font-bold tracking-tight sm:text-3xl"
                    style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                  >
                    {cfg.facilitiesSectionTitle}
                  </h2>
                  <p
                    className={`mt-2 text-sm ${
                      isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {cfg.facilitiesSectionSubtitle}
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(data?.facilities || []).slice(0, 6).map((fac, idx) => (
                      <div
                        key={`${fac.name}-${idx}`}
                        className={`${radiusInner} border p-4 ${
                          isMidnightDark
                            ? 'border-white/15 bg-white/[0.04]'
                            : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div
                          className={`text-xs ${
                            isMidnightDark ? 'text-sky-300' : 'text-slate-500'
                          }`}
                        >
                          0{idx + 1}. {fac.category}
                        </div>
                        <div
                          className="mt-1 text-sm font-semibold"
                          style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                        >
                          {fac.name}
                        </div>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {fac.description ||
                            'Maintained daily by hostel housekeeping and operations staff.'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 03. PhonePe Payment Gateway Integration Showcase */}
        {cfg.sections.showPhonePe && (
          <section
            id="pay-rent"
            className={`border-t py-16 ${
              isMidnightDark ? 'border-white/10 text-white' : 'border-slate-200 bg-slate-50/60'
            }`}
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-7">
                  <p
                    className={`text-xs font-semibold ${
                      isMidnightDark ? 'text-purple-300' : 'text-[#5F259F]'
                    }`}
                  >
                    PhonePe UPI &amp; Digital Rent Gateway
                  </p>
                  <h2
                    className="text-2xl font-bold tracking-tight sm:text-3xl"
                    style={{
                      color: isMidnightDark ? '#FFFFFF' : palette.primaryHex,
                      textWrap: 'balance',
                    }}
                  >
                    {cfg.phonePeSectionTitle}
                  </h2>
                  <p
                    className={`text-sm leading-relaxed ${
                      isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {cfg.phonePeSectionSubtitle}
                  </p>

                  <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
                    {[
                      {
                        icon: Smartphone,
                        title: '1. Sign In',
                        desc: 'Log in with your registered 10-digit mobile number.',
                        accent: '#5F259F',
                      },
                      {
                        icon: QrCode,
                        title: '2. Scan PhonePe QR',
                        desc: 'Dynamic NPCI QR generated with exact invoice amount.',
                        accent: '#5F259F',
                      },
                      {
                        icon: CheckCircle2,
                        title: '3. Verified Receipt',
                        desc: 'UTR & screenshot audited and applied to your balance.',
                        accent: palette.accentHex,
                      },
                    ].map((step) => {
                      const StepIcon = step.icon;
                      return (
                        <div
                          key={step.title}
                          className={`${radiusInner} border p-4 ${
                            isMidnightDark
                              ? 'border-white/15 bg-white/[0.04]'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <StepIcon className="h-4 w-4" style={{ color: step.accent }} />
                          <div
                            className="mt-2 text-sm font-semibold"
                            style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                          >
                            {step.title}
                          </div>
                          <p
                            className={`mt-1 text-xs ${
                              isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {step.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2">
                    {embeddedPreview ? (
                      <span className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#5F259F] px-6 text-sm font-semibold text-white whitespace-nowrap shrink-0">
                        <CreditCard className="h-4 w-4" />
                        Pay Rent via PhonePe Portal
                      </span>
                    ) : (
                      <Button
                        asChild
                        size="lg"
                        className="bg-[#5F259F] text-white hover:bg-[#4B1D7E] whitespace-nowrap shrink-0"
                      >
                        <Link to="/login?portal=resident">
                          <CreditCard className="h-4 w-4" />
                          Pay Rent via PhonePe Portal
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Crisp PhonePe Gateway Preview Card */}
                <div className="lg:col-span-5">
                  <div
                    className={`overflow-hidden ${radiusCard} border border-slate-200 bg-white text-slate-900`}
                  >
                    <div className="flex items-center justify-between bg-[#5F259F] px-5 py-4 text-white">
                      <div>
                        <div className="text-xs text-purple-100">PhonePe Payment Gateway</div>
                        <div className="text-base font-bold">{hostelName}</div>
                      </div>
                      <ShieldCheck className="h-5 w-5 text-emerald-300" />
                    </div>
                    <div className="space-y-4 p-5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <span className="text-xs text-slate-500">Sample Monthly Rent Bill</span>
                        <span
                          className="text-xl font-bold tabular-nums"
                          style={{ color: palette.primaryHex }}
                        >
                          {formatINR(data?.rentPlans?.[1]?.monthlyRent ?? 7500)}
                        </span>
                      </div>
                      <div className="space-y-2 text-xs text-slate-700">
                        <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                          <span className="font-medium" style={{ color: palette.primaryHex }}>
                            PhonePe / UPI QR Scan
                          </span>
                          <span className="font-semibold" style={{ color: palette.accentHex }}>
                            Instant
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                          <span className="font-medium" style={{ color: palette.primaryHex }}>
                            UPI ID (@ybl / @ibl / @axl)
                          </span>
                          <span className="text-slate-500">Zero Fee</span>
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                          <span className="font-medium" style={{ color: palette.primaryHex }}>
                            Cards &amp; NetBanking
                          </span>
                          <span className="text-slate-500">Supported</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Sign in to your Resident account to generate a personalized live UPI QR and track invoice settlement.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 04. Published Rules & Location Contact */}
        {cfg.sections.showPolicies && (
          <section
            id="policies"
            className={`border-t py-16 ${
              isMidnightDark ? 'border-white/10 text-white' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <h2
                    className="text-2xl font-bold tracking-tight"
                    style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                  >
                    {cfg.rulesSectionTitle}
                  </h2>
                  <div
                    className={`divide-y border-y ${
                      isMidnightDark
                        ? 'divide-white/10 border-white/10'
                        : 'divide-slate-200 border-slate-200'
                    }`}
                  >
                    {(data?.policies || []).slice(0, 4).map((pol, idx) => (
                      <div key={`${pol.title}-${idx}`} className="py-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3
                            className="text-sm font-semibold"
                            style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                          >
                            {pol.title}
                          </h3>
                          <span
                            className={`text-xs ${
                              isMidnightDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {pol.category.replaceAll('_', ' ')}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            isMidnightDark ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {pol.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div
                    className={`${radiusInner} border p-6 space-y-4 ${
                      isMidnightDark
                        ? 'border-white/15 bg-white/[0.05] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div
                      className="flex items-center gap-2"
                      style={{ color: isMidnightDark ? '#FFFFFF' : palette.primaryHex }}
                    >
                      <Building2 className="h-4 w-4" style={{ color: palette.accentHex }} />
                      <h3 className="text-base font-semibold">{cfg.contactCardTitle}</h3>
                    </div>
                    <div
                      className={`space-y-3 text-xs ${
                        isMidnightDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <MapPin
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{ color: isMidnightDark ? '#38BDF8' : palette.primaryHex }}
                        />
                        <span>{fullAddress}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Phone
                          className="h-4 w-4 shrink-0"
                          style={{ color: isMidnightDark ? '#38BDF8' : palette.primaryHex }}
                        />
                        <span className="tabular-nums">{contactNumber}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Clock
                          className="h-4 w-4 shrink-0"
                          style={{ color: isMidnightDark ? '#38BDF8' : palette.primaryHex }}
                        />
                        <span>Visitors: {visitorTimings}</span>
                      </div>
                    </div>

                    {!embeddedPreview && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <Button
                          asChild
                          variant="default"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          style={{ backgroundColor: palette.accentHex }}
                        >
                          <Link to="/login">Staff &amp; Admin Login</Link>
                        </Button>
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                        >
                          <Link to="/login?portal=resident">Resident Login</Link>
                        </Button>
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                        >
                          <Link to="/signup">Resident Sign Up</Link>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer
        className={`border-t py-6 ${
          isMidnightDark
            ? 'border-white/10 text-slate-400'
            : 'border-slate-200 bg-white text-slate-500'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span>
              &copy; {new Date().getFullYear()} {hostelName} · {areaCity}
            </span>
            {cfg.footerTagline && (
              <span className="hidden sm:inline"> · {cfg.footerTagline}</span>
            )}
          </div>
          {!embeddedPreview && (
            <div className="flex items-center gap-6">
              <Link
                to="/login?portal=resident"
                className={isMidnightDark ? 'hover:text-white' : 'hover:text-slate-900'}
              >
                Resident Login
              </Link>
              <Link
                to="/signup"
                className={isMidnightDark ? 'hover:text-white' : 'hover:text-slate-900'}
              >
                Resident Sign Up
              </Link>
              <Link
                to="/login"
                className={isMidnightDark ? 'hover:text-white' : 'hover:text-slate-900'}
              >
                Staff Portal
              </Link>
              <Link
                to="/forgot-password"
                className={isMidnightDark ? 'hover:text-white' : 'hover:text-slate-900'}
              >
                Reset Password
              </Link>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
