import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  Utensils,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { formatINR } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  DEFAULT_WEBSITE_CONFIG,
  type PublicOverviewResponse,
  type WebsiteConfig,
} from '../types/website';

const SHARING_LABELS: Record<number, string> = {
  1: 'Single Sharing',
  2: 'Two Sharing',
  3: 'Three Sharing',
  4: 'Four Sharing',
};

const GALLERY_IMAGES = [
  {
    src: '/src/assets/images/hostel_banner_hero.jpg',
    title: 'Building Exterior & Entrance',
    category: 'Campus',
  },
  {
    src: '/src/assets/images/hostel_room_interior_1797325656389.jpg',
    title: 'Furnished Resident Room',
    category: 'Rooms',
  },
  {
    src: '/src/assets/images/hostel_dining_study_1797325661757.jpg',
    title: 'Dining & Study Lounge',
    category: 'Common Area',
  },
];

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryPhone, setEnquiryPhone] = useState('');
  const [enquiryEmail, setEnquiryEmail] = useState('');
  const [enquirySharing, setEnquirySharing] = useState('Two Sharing');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquirySubmitting, setEnquirySubmitting] = useState(false);
  const [enquirySuccess, setEnquirySuccess] = useState<string | null>(null);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
  const whatsappDigits = contactNumber.replace(/\D/g, '');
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

  const roomCategories = [
        {
          sharingCapacity: 1,
          label: 'Single Sharing',
          monthlyRent: startingRent + 3200,
          availableBeds: Math.max(1, Math.floor(availableBeds * 0.15)),
          totalBeds: Math.max(4, Math.floor(totalBeds * 0.15)),
        },
        {
          sharingCapacity: 2,
          label: 'Two Sharing',
          monthlyRent: startingRent + 1400,
          availableBeds: Math.max(2, Math.floor(availableBeds * 0.35)),
          totalBeds: Math.max(10, Math.floor(totalBeds * 0.35)),
        },
        {
          sharingCapacity: 3,
          label: 'Three Sharing',
          monthlyRent: startingRent,
          availableBeds: Math.max(3, Math.floor(availableBeds * 0.5)),
          totalBeds: Math.max(16, Math.floor(totalBeds * 0.5)),
        },
      ];

  const isResidentUser = (user?.roleName || user?.role) === 'RESIDENT';
  const dashboardRoute = isResidentUser ? '/resident/dashboard' : '/admin/dashboard';

  const navItems = [
    { href: '#home', label: 'Home' },
    { href: '#about', label: 'About' },
    { href: '#rooms', label: 'Rooms' },
    { href: '#facilities', label: 'Facilities' },
    { href: '#gallery', label: 'Gallery' },
    { href: '#location', label: 'Location' },
    { href: '#contact', label: 'Contact' },
  ];

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (embeddedPreview) return;
    setEnquiryError(null);
    setEnquirySuccess(null);
    setEnquirySubmitting(true);
    try {
      const res = await fetch('/api/public/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: enquiryName.trim(),
          phone: enquiryPhone.trim(),
          email: enquiryEmail.trim(),
          sharing: enquirySharing,
          message: enquiryMessage.trim(),
        }),
      });
      const resData = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) throw new Error(resData.error || 'Failed to submit enquiry.');
      setEnquirySuccess(resData.message || 'Thank you! Our team will contact you shortly.');
      setEnquiryName('');
      setEnquiryPhone('');
      setEnquiryEmail('');
      setEnquiryMessage('');
    } catch (err: unknown) {
      setEnquiryError(err instanceof Error ? err.message : 'Failed to submit enquiry.');
    } finally {
      setEnquirySubmitting(false);
    }
  };

  const selectRoomForEnquiry = (roomLabel: string) => {
    setEnquirySharing(roomLabel);
    if (!embeddedPreview) {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div
      className="min-h-screen scroll-smooth bg-[#F8F9F7] text-[#202B33] antialiased"
      style={{ fontFamily: "'Inter', 'Manrope', system-ui, sans-serif" }}
    >
      {/* A. Navigation Bar */}
      <header
        className={`${
          embeddedPreview ? '' : 'sticky top-0 z-40'
        } border-b border-[#E9ECE8] transition-all duration-200 ${
          scrolled ? 'bg-white/95 shadow-sm backdrop-blur-md' : 'bg-white'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to={embeddedPreview ? '#' : '/home'}
            onClick={(e) => embeddedPreview && e.preventDefault()}
            className="inline-flex items-center gap-2.5 shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#172B3A] text-[#C7A77B]">
              <Building2 className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold tracking-tight text-[#172B3A] sm:text-lg">
              {cfg.brandShortName}
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#202B33]/80">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={embeddedPreview ? undefined : item.href}
                onClick={(e) => embeddedPreview && e.preventDefault()}
                className="transition-colors hover:text-[#172B3A]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {!embeddedPreview && <PWAInstallButton variant="outline" />}
            {!embeddedPreview &&
              (user ? (
                <Button asChild size="sm" variant="outline" className="border-[#E9ECE8] text-[#172B3A]">
                  <Link to={dashboardRoute}>
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    Dashboard
                  </Link>
                </Button>
              ) : (
                <Button asChild size="sm" variant="outline" className="border-[#E9ECE8] text-[#172B3A]">
                  <Link to="/login">Login</Link>
                </Button>
              ))}
            <a
              href={embeddedPreview ? undefined : '#contact'}
              onClick={(e) => embeddedPreview && e.preventDefault()}
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-md bg-[#172B3A] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1f3a4e]"
            >
              Enquire Now
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E9ECE8] text-[#172B3A] lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E9ECE8] bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col space-y-3 text-sm font-medium text-[#202B33]">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1 hover:text-[#172B3A]"
                >
                  {item.label}
                </a>
              ))}
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-10 items-center justify-center rounded-md bg-[#172B3A] text-sm font-semibold text-white"
              >
                Enquire Now
              </a>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* B. Hero Section */}
        <section id="home" className="border-b border-[#E9ECE8] bg-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="space-y-6 lg:col-span-6">
                <div className="inline-flex items-center gap-2 border border-[#E9ECE8] bg-[#F8F9F7] px-3 py-1.5 text-xs font-medium text-[#172B3A]">
                  <MapPin className="h-3.5 w-3.5 text-[#C7A77B]" />
                  <span>{areaCity}</span>
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-[#172B3A] sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                  {cfg.heroTitle}
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-[#202B33]/75 sm:text-lg">
                  {cfg.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <a
                    href="#rooms"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#172B3A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1f3a4e]"
                  >
                    Explore Rooms
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <a
                    href="#contact"
                    className="inline-flex h-11 items-center justify-center rounded-md border border-[#E9ECE8] bg-[#F8F9F7] px-6 text-sm font-semibold text-[#172B3A] transition-colors hover:bg-[#E9ECE8]"
                  >
                    Contact Us
                  </a>
                  <a
                    href="https://median.co/share/xlmwajp#apk"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-[#C7A77B] bg-white px-5 text-sm font-semibold text-[#172B3A] transition-colors hover:bg-[#F8F9F7]"
                  >
                    Download Mobile App
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-4 border-t border-[#E9ECE8] pt-6">
                  <div>
                    <div className="text-xs font-medium text-[#202B33]/60">Available Beds</div>
                    <div className="mt-1 text-xl font-bold text-[#172B3A] tabular-nums">
                      {availableBeds} Beds
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[#202B33]/60">Starting Tariff</div>
                    <div className="mt-1 text-xl font-bold text-[#172B3A] tabular-nums">
                      {formatINR(startingRent)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[#202B33]/60">Total Capacity</div>
                    <div className="mt-1 text-xl font-bold text-[#172B3A] tabular-nums">
                      {totalBeds} Residents
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative overflow-hidden rounded-lg border border-[#E9ECE8] bg-[#F8F9F7]">
                  <img
                    src="/src/assets/images/hostel_banner_hero.jpg"
                    alt={`${hostelName} exterior`}
                    className="h-auto w-full object-contain"
                  />
                  <div className="border-t border-[#E9ECE8] bg-white px-5 py-3.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#172B3A]">{fullAddress}</span>
                    <span className="font-semibold text-[#C7A77B]">{totalRooms} Furnished Rooms</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* C. PG Highlights */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
              Why Choose Us
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
              Thoughtful Living Standards
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: BedDouble,
                title: 'Comfortable Rooms',
                desc: 'Well-ventilated single, two, and three-sharing rooms with individual wardrobes and study desks.',
              },
              {
                icon: ShieldCheck,
                title: '24/7 Security',
                desc: 'CCTV surveillance across common areas, biometric entry, and round-the-clock warden support.',
              },
              {
                icon: Wifi,
                title: 'High-Speed Wi-Fi',
                desc: 'Reliable fiber internet on every floor for uninterrupted classes, coding, and remote work.',
              },
              {
                icon: Sparkles,
                title: 'Daily Cleanliness',
                desc: 'Dedicated housekeeping for rooms, corridors, and washrooms every single day.',
              },
              {
                icon: Droplets,
                title: 'RO & Hot Water',
                desc: 'Purified RO drinking water on every floor and 24-hour solar/geyser hot water supply.',
              },
              {
                icon: Zap,
                title: 'Power Backup',
                desc: 'Uninterrupted power backup for lighting, fans, Wi-Fi routers, and study sockets.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-[#E9ECE8] bg-white p-6 transition-all duration-200 hover:border-[#C7A77B]/60 hover:shadow-sm"
              >
                <item.icon className="h-5 w-5 text-[#C7A77B]" />
                <h3 className="mt-4 text-base font-semibold text-[#172B3A]">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#202B33]/75">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* D. Room Categories */}
        <section id="rooms" className="border-y border-[#E9ECE8] bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
                  Accommodation
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
                  {cfg.roomsSectionTitle || 'Room Categories & Monthly Tariff'}
                </h2>
              </div>
              <p className="text-sm text-[#202B33]/70">
                {cfg.roomsSectionSubtitle || 'Live availability & transparent monthly pricing.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {roomCategories.map((room) => {
                const label =
                  room.label || SHARING_LABELS[room.sharingCapacity] || `${room.sharingCapacity} Sharing`;
                return (
                  <div
                    key={room.sharingCapacity}
                    className="flex flex-col overflow-hidden rounded-lg border border-[#E9ECE8] bg-[#F8F9F7] transition-all duration-200 hover:shadow-md"
                  >
                    <img
                      src={
                        cfg.roomImages?.[String(room.sharingCapacity)] ||
                        '/src/assets/images/hostel_room_interior_1797325656389.jpg'
                      }
                      alt={label}
                      className="h-48 w-full object-cover"
                    />
                    <div className="flex flex-1 flex-col justify-between p-6 bg-white">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-lg font-semibold text-[#172B3A]">{label}</h3>
                          <span className="rounded bg-[#E9ECE8] px-2.5 py-0.5 text-xs font-medium text-[#172B3A]">
                            {room.availableBeds} / {room.totalBeds} Beds Free
                          </span>
                        </div>
                        <div className="mt-3 text-2xl font-bold text-[#172B3A] tabular-nums">
                          {formatINR(room.monthlyRent)}
                          <span className="text-xs font-normal text-[#202B33]/60"> / month</span>
                        </div>
                        <ul className="mt-4 space-y-2 text-xs text-[#202B33]/80">
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#C7A77B]" />
                            Cot, mattress, pillow &amp; personal locker
                          </li>
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#C7A77B]" />
                            High-speed Wi-Fi &amp; daily housekeeping
                          </li>
                          <li className="flex items-center gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#C7A77B]" />
                            3-time hygienic home-style meals included
                          </li>
                        </ul>
                      </div>

                      <div className="mt-6 flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => selectRoomForEnquiry(label)}
                          className="inline-flex h-9 flex-1 items-center justify-center rounded-md bg-[#172B3A] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1f3a4e]"
                        >
                          Enquire Now
                        </button>
                        <a
                          href={embeddedPreview ? undefined : '#contact'}
                          onClick={(e) => embeddedPreview && e.preventDefault()}
                          className="inline-flex h-9 items-center justify-center rounded-md border border-[#E9ECE8] px-3 text-xs font-semibold text-[#172B3A] hover:bg-[#F8F9F7]"
                        >
                          Contact Us
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* E. Facilities */}
        <section id="facilities" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
              Amenities
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
              Everyday Facilities Included
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {[
              { icon: Utensils, label: 'Hygienic Dining Hall' },
              { icon: Wifi, label: 'Fiber Wi-Fi' },
              { icon: Bath, label: 'Attached / Clean Washrooms' },
              { icon: ShieldCheck, label: 'CCTV & Biometric' },
              { icon: Droplets, label: 'RO Drinking Water' },
              { icon: Zap, label: '24/7 Power Backup' },
              { icon: Sparkles, label: 'Washing Machine' },
              { icon: Clock, label: `Reception: ${receptionHours}` },
            ].map((fac) => (
              <div
                key={fac.label}
                className="flex items-center gap-3 rounded-lg border border-[#E9ECE8] bg-white p-4"
              >
                <fac.icon className="h-4 w-4 shrink-0 text-[#C7A77B]" />
                <span className="text-sm font-medium text-[#172B3A]">{fac.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* F. About Our PG */}
        <section id="about" className="border-y border-[#E9ECE8] bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <img
                  src="/src/assets/images/hostel_dining_study_1797325661757.jpg"
                  alt="Hostel dining and study area"
                  className="h-[300px] w-full rounded-lg border border-[#E9ECE8] object-cover sm:h-[360px]"
                />
              </div>
              <div className="space-y-4 lg:col-span-6">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
                  About {hostelName}
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
                  Designed for Focused Study &amp; Comfortable Living
                </h2>
                <p className="text-sm leading-relaxed text-[#202B33]/80 sm:text-base">
                  Located in {areaCity}, {hostelName} provides a disciplined, safe, and welcoming
                  environment for students and working professionals. With transparent monthly
                  tariffs, digital rent receipts, and attentive on-site management, residents can
                  focus on their goals without daily hassles.
                </p>
                <p className="text-sm leading-relaxed text-[#202B33]/80">
                  Visitor Timings: <strong>{visitorTimings}</strong> · Reception Hours:{' '}
                  <strong>{receptionHours}</strong>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* G. Photo Gallery */}
        <section id="gallery" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
              Gallery
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
              Inside Our Campus
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {GALLERY_IMAGES.map((img) => (
              <button
                key={img.src}
                type="button"
                onClick={() => setLightboxImage({ src: img.src, title: img.title })}
                className="group overflow-hidden rounded-lg border border-[#E9ECE8] bg-white text-left"
              >
                <div className="overflow-hidden">
                  <img
                    src={img.src}
                    alt={img.title}
                    className="h-56 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm font-medium text-[#172B3A]">{img.title}</span>
                  <span className="text-xs text-[#C7A77B]">{img.category}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* H. Location & I. Contact Section */}
        <section id="location" className="border-t border-[#E9ECE8] bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              {/* Location */}
              <div className="space-y-5 lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#C7A77B]">
                  Location &amp; Contact
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-[#172B3A] sm:text-3xl">
                  Visit {hostelName}
                </h2>
                <p className="text-sm leading-relaxed text-[#202B33]/80">{fullAddress}</p>

                <div className="space-y-2.5 text-sm text-[#202B33]">
                  <div className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 text-[#C7A77B]" />
                    <a href={`tel:${contactNumber}`} className="font-medium hover:underline">
                      {contactNumber}
                    </a>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 text-[#C7A77B]" />
                    <span>Visitor Timings: {visitorTimings}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href="https://maps.app.goo.gl/WfsFbQGYbVLVRD6d7"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-md border border-[#E9ECE8] bg-[#F8F9F7] px-4 text-xs font-semibold text-[#172B3A] hover:bg-[#E9ECE8]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Get Directions
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-[#172B3A] px-4 text-xs font-semibold text-white hover:bg-[#1f3a4e]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Us
                  </a>
                </div>
              </div>

              {/* Enquiry Form */}
              <div
                id="contact"
                className="rounded-xl border border-[#E9ECE8] bg-white p-6 shadow-sm sm:p-8 lg:col-span-7"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold text-[#172B3A]">Send an Enquiry</h3>
                    <p className="mt-1 text-xs text-[#202B33]/70">
                      We will respond with bed availability and visit timings.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F8F9F7] px-3 py-1 text-[11px] font-medium text-[#172B3A] border border-[#E9ECE8]">
                    Instant Email Alert
                  </span>
                </div>

                <form onSubmit={handleEnquirySubmit} className="mt-6 space-y-4">
                  {enquiryError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                      {enquiryError}
                    </div>
                  )}
                  {enquirySuccess && (
                    <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{enquirySuccess}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#172B3A]">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={enquiryName}
                        onChange={(e) => setEnquiryName(e.target.value)}
                        placeholder="e.g. Karthik Reddy"
                        className="h-10 w-full rounded-md border border-[#E9ECE8] bg-white px-3 text-sm text-[#202B33] outline-none focus:border-[#172B3A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#172B3A]">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={enquiryPhone}
                        onChange={(e) => setEnquiryPhone(e.target.value)}
                        placeholder="10-digit mobile number"
                        className="h-10 w-full rounded-md border border-[#E9ECE8] bg-white px-3 text-sm text-[#202B33] outline-none focus:border-[#172B3A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#172B3A]">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={enquiryEmail}
                        onChange={(e) => setEnquiryEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-10 w-full rounded-md border border-[#E9ECE8] bg-white px-3 text-sm text-[#202B33] outline-none focus:border-[#172B3A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#172B3A]">
                        Preferred Sharing
                      </label>
                      <select
                        value={enquirySharing}
                        onChange={(e) => setEnquirySharing(e.target.value)}
                        className="h-10 w-full rounded-md border border-[#E9ECE8] bg-white px-3 text-sm text-[#202B33] outline-none focus:border-[#172B3A]"
                      >
                        <option value="Single Sharing">Single Sharing</option>
                        <option value="Two Sharing">Two Sharing</option>
                        <option value="Three Sharing">Three Sharing</option>
                        <option value="Four Sharing">Four Sharing</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#172B3A]">
                      Message / Move-in Date
                    </label>
                    <textarea
                      rows={3}
                      value={enquiryMessage}
                      onChange={(e) => setEnquiryMessage(e.target.value)}
                      placeholder="Preferred move-in date or questions..."
                      className="w-full rounded-md border border-[#E9ECE8] bg-white p-3 text-sm text-[#202B33] outline-none focus:border-[#172B3A]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={enquirySubmitting}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#172B3A] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1f3a4e] disabled:opacity-60"
                  >
                    {enquirySubmitting ? 'Submitting...' : 'Submit Enquiry'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* J. Footer */}
      <footer className="bg-[#172B3A] text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-[#C7A77B]">
                  <Building2 className="h-4 w-4" />
                </span>
                <span className="text-base font-semibold">{hostelName}</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/70">
                Modern, safe, and well-maintained boys PG accommodation in {areaCity}.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C7A77B]">
                Quick Links
              </h4>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/80">
                {navItems.map((item) => (
                  <a key={item.href} href={item.href} className="hover:text-white">
                    {item.label}
                  </a>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#C7A77B]">
                Contact
              </h4>
              <p className="mt-3 text-xs leading-relaxed text-white/80">{fullAddress}</p>
              <p className="mt-1.5 text-xs text-white/80">{contactNumber}</p>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-white/60 sm:flex-row">
            <span>© {new Date().getFullYear()} {hostelName}. All rights reserved.</span>
            <div className="flex gap-4">
              <a href="#location" className="hover:text-white">
                Privacy Policy
              </a>
              <a href="#location" className="hover:text-white">
                Terms &amp; Rules
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Gallery Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-3xl overflow-hidden rounded-lg bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="max-h-[80vh] w-full object-contain bg-black"
            />
            <div className="px-4 py-3 text-sm font-medium text-[#172B3A]">
              {lightboxImage.title}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
