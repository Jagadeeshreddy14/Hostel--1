import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Utensils,
} from 'lucide-react';
import { formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';

interface PublicOverviewResponse {
  dbConnected: boolean;
  hostel: {
    name: string;
    type: string;
    area: string;
    city: string;
    state: string;
    pinCode: string;
    fullAddress: string;
    contactNumber: string;
    email: string;
    receptionHours: string;
    visitorTimings: string;
    capacity: number;
  };
  stats: {
    totalRooms: number;
    totalBeds: number;
    availableBeds: number;
    startingRent: number;
  };
  rentPlans: Array<{
    roomTypeLabel: string;
    sharingType: number;
    monthlyRent: number;
    securityDeposit: number;
    rentDueDay?: number;
  }>;
  facilities: Array<{
    name: string;
    category: string;
    description: string;
  }>;
  policies: Array<{
    category: string;
    title: string;
    content: string;
    noticePeriodDays?: number;
  }>;
  paymentCapabilities: {
    phonePeUpiReady: boolean;
    acceptedMethods: string[];
  };
}

const SHARING_LABELS: Record<number, string> = {
  1: 'Single Sharing',
  2: 'Two Sharing',
  3: 'Three Sharing',
  4: 'Four Sharing',
};

export const HomePage: React.FC = () => {
  const overviewQuery = useQuery({
    queryKey: ['public-hostel-overview'],
    queryFn: async () => {
      const res = await fetch('/api/public/hostel-overview');
      if (!res.ok) throw new Error('Failed to load hostel overview');
      return res.json() as Promise<PublicOverviewResponse>;
    },
    staleTime: 60_000,
  });

  const data = overviewQuery.data;
  const hostelName = data?.hostel.name || 'Sri Srinivasa Boys Hostel';
  const areaCity = `${data?.hostel.area || 'Dilsukhnagar'}, ${data?.hostel.city || 'Hyderabad'}`;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            Sri Srinivasa
          </Link>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Primary Navigation"
          >
            <a
              href="#rooms"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Rooms
            </a>
            <a
              href="#facilities"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Facilities
            </a>
            <a
              href="#pay-rent"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              PhonePe Pay
            </a>
            <a
              href="#policies"
              className="hover:text-[#0B1F3A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Hostel Rules
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Button asChild variant="default" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/login">Sign In</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split + Below-Hero 4-Metric Strip */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between gap-6 lg:col-span-6">
              <div className="space-y-5">
                <p className="text-xs font-medium text-slate-500">
                  {hostelName}
                  <span aria-hidden="true"> · </span>
                  {areaCity}
                </p>
                <h1
                  className="font-bold tracking-tight text-[#0B1F3A] leading-[1.1]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  Structured hostel living with instant PhonePe rent payments.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-slate-600">
                  Comfortable 1 to 4 sharing rooms near Dilsukhnagar Metro Station with daily South and North Indian mess dining, biometric security, and online UPI rent billing for residents and families.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Button asChild variant="emerald" size="lg" className="whitespace-nowrap shrink-0">
                  <Link to="/login?portal=resident">
                    Resident Portal &amp; Pay Rent
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <a
                  href="#rooms"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#0B1F3A] hover:text-[#059669] transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Rooms &amp; Tariff
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[260px] overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hostel_exterior_hero_1797325657617.jpg"
                  alt="Sri Srinivasa Boys Hostel building exterior in Dilsukhnagar, Hyderabad"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover lg:h-full"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent p-5 text-white">
                  <p className="text-xs font-medium text-emerald-300">
                    {data?.hostel.fullAddress || 'Dilsukhnagar, Hyderabad, Telangana 500060'}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold">
                    Student &amp; Working Professionals Residence
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Summary Metric Bar */}
          <div className="mt-10 grid grid-cols-2 gap-4 border-y border-slate-200 py-6 lg:grid-cols-4">
            <div>
              <div className="text-xs font-medium text-slate-500">Available Beds Now</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-[#059669]">
                {data?.stats.availableBeds ?? 18} Beds
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Monthly Tariff Starts At</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                {formatINR(data?.stats.startingRent ?? 5800)}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Hostel Capacity</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                {data?.stats.totalBeds ?? 150} Residents
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Reception Hours</div>
              <div className="mt-1 text-lg font-semibold tabular-nums text-[#0B1F3A]">
                {data?.hostel.receptionHours || '07:00 AM - 10:00 PM'}
              </div>
            </div>
          </div>
        </section>

        {/* 01. Rooms & Rent Plans */}
        <section id="rooms" className="border-t border-slate-200 bg-slate-50/60 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A] sm:text-3xl">
                01. Sharing Rooms &amp; Monthly Tariff
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Transparent monthly plans inclusive of three daily meals, high-speed fiber Wi-Fi, drinking water, and daily housekeeping.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                {(data?.rentPlans || []).slice(0, 4).map((plan, idx) => (
                  <div
                    key={`${plan.sharingType}-${plan.roomTypeLabel}-${idx}`}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{SHARING_LABELS[plan.sharingType] || `${plan.sharingType} Sharing`}</span>
                        <span className="tabular-nums">Due by {plan.rentDueDay ?? 5}th</span>
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-[#0B1F3A]">
                        {plan.roomTypeLabel}
                      </h3>
                    </div>

                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-bold tabular-nums text-[#0B1F3A]">
                          {formatINR(plan.monthlyRent)}
                        </span>
                        <span className="text-xs text-slate-500">per month</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                        Refundable Security Deposit: {formatINR(plan.securityDeposit)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-5">
                <div className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="relative flex-1 min-h-[240px] bg-slate-100">
                    <img
                      src="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                      alt="Furnished two sharing hostel bedroom with study desks and wardrobes"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                  <div className="border-t border-slate-200 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                      <BedDouble className="h-4 w-4 text-[#059669]" />
                      <span>Furnished Cots, Lockers &amp; Study Desks</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      Every resident is allocated a dedicated numbered bed, personal wardrobe locker, individual charging socket, and study space with optional AC rooms.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 02. Facilities & Dining */}
        <section id="facilities" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <div className="relative flex-1 min-h-[240px] bg-slate-100">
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
                  <div className="border-t border-slate-200 p-5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F3A]">
                      <Utensils className="h-4 w-4 text-[#059669]" />
                      <span>Three Daily Meals &amp; Study Hall</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      Weekly rotating mess menu published directly inside the Resident Portal with clean dining seating and evening snacks.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-center lg:col-span-7">
                <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A] sm:text-3xl">
                  02. Everyday Hostel Amenities
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  Designed for engineering students, competitive exam aspirants, and working professionals in Hyderabad.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {(data?.facilities || []).slice(0, 6).map((fac, idx) => (
                    <div
                      key={`${fac.name}-${idx}`}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-4"
                    >
                      <div className="text-xs text-slate-500">{fac.category}</div>
                      <div className="mt-1 text-sm font-semibold text-[#0B1F3A]">{fac.name}</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {fac.description || 'Maintained daily by hostel housekeeping and operations staff.'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 03. PhonePe Payment Gateway Integration Showcase */}
        <section id="pay-rent" className="border-t border-slate-200 bg-slate-50/60 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <p className="text-xs font-semibold text-[#5F259F]">
                  PhonePe UPI &amp; Digital Rent Gateway
                </p>
                <h2
                  className="text-2xl font-bold tracking-tight text-[#0B1F3A] sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  03. Pay Monthly Hostel Rent via PhonePe in Seconds
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  Residents and parents can view monthly rent invoices, pay full or partial balances through the integrated PhonePe Payment Gateway using UPI QR, UPI ID, Card, or NetBanking, and upload payment proof for office verification.
                </p>

                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <Smartphone className="h-4 w-4 text-[#5F259F]" />
                    <div className="mt-2 text-sm font-semibold text-[#0B1F3A]">1. Sign In</div>
                    <p className="mt-1 text-xs text-slate-600">
                      Log in with your registered 10-digit mobile number.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <QrCode className="h-4 w-4 text-[#5F259F]" />
                    <div className="mt-2 text-sm font-semibold text-[#0B1F3A]">2. Scan PhonePe QR</div>
                    <p className="mt-1 text-xs text-slate-600">
                      Dynamic NPCI QR generated with exact invoice amount.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <CheckCircle2 className="h-4 w-4 text-[#059669]" />
                    <div className="mt-2 text-sm font-semibold text-[#0B1F3A]">3. Verified Receipt</div>
                    <p className="mt-1 text-xs text-slate-600">
                      UTR &amp; screenshot audited and applied to your balance.
                    </p>
                  </div>
                </div>

                <div className="pt-2">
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
                </div>
              </div>

              {/* Crisp PhonePe Gateway Preview Card */}
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                      <span className="text-xl font-bold tabular-nums text-[#0B1F3A]">
                        {formatINR(data?.rentPlans?.[1]?.monthlyRent ?? 7500)}
                      </span>
                    </div>
                    <div className="space-y-2 text-xs text-slate-700">
                      <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                        <span className="font-medium text-[#0B1F3A]">PhonePe / UPI QR Scan</span>
                        <span className="text-[#059669] font-semibold">Instant</span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                        <span className="font-medium text-[#0B1F3A]">UPI ID (@ybl / @ibl / @axl)</span>
                        <span className="text-slate-500">Zero Fee</span>
                      </div>
                      <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                        <span className="font-medium text-[#0B1F3A]">Cards &amp; NetBanking</span>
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

        {/* 04. Published Rules & Location Contact */}
        <section id="policies" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <h2 className="text-2xl font-bold tracking-tight text-[#0B1F3A]">
                  04. Hostel Guidelines &amp; Office Timings
                </h2>
                <div className="divide-y divide-slate-200 border-y border-slate-200">
                  {(data?.policies || []).slice(0, 4).map((pol, idx) => (
                    <div key={`${pol.title}-${idx}`} className="py-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#0B1F3A]">{pol.title}</h3>
                        <span className="text-xs text-slate-500">
                          {pol.category.replaceAll('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{pol.content}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 space-y-4">
                  <div className="flex items-center gap-2 text-[#0B1F3A]">
                    <Building2 className="h-4 w-4 text-[#059669]" />
                    <h3 className="text-base font-semibold">Visit or Contact Reception</h3>
                  </div>
                  <div className="space-y-3 text-xs text-slate-700">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
                      <span>
                        {data?.hostel.fullAddress || 'Dilsukhnagar, Hyderabad, Telangana 500060'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-[#0B1F3A]" />
                      <span className="tabular-nums">
                        {data?.hostel.contactNumber || '+91 98480 00000'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-[#0B1F3A]" />
                      <span>
                        Visitors: {data?.hostel.visitorTimings || '09:00 AM - 08:00 PM'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button asChild variant="default" size="sm" className="whitespace-nowrap shrink-0">
                      <Link to="/login">Staff &amp; Admin Login</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                      <Link to="/login?portal=resident">Resident Login</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            &copy; {new Date().getFullYear()} {hostelName} · {areaCity}
          </span>
          <div className="flex items-center gap-6">
            <Link to="/login?portal=resident" className="hover:text-[#0B1F3A]">
              Resident Login
            </Link>
            <Link to="/login" className="hover:text-[#0B1F3A]">
              Staff Portal
            </Link>
            <Link to="/forgot-password" className="hover:text-[#0B1F3A]">
              Reset Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
