export type WebsiteLayoutTemplate =
  | 'SPLIT_EXECUTIVE'
  | 'CENTERED_SHOWCASE'
  | 'DARK_HERO_MODERN'
  | 'MIDNIGHT_CORPORATE'
  | 'SPLIT_HYBRID_NAVY'
  | 'FULL_BANNER_OVERLAY'
  | 'CLEAN_WHITE_BENTO';

export type WebsiteColorTheme =
  | 'NAVY_EMERALD'
  | 'COBALT_SKY'
  | 'SLATE_BLUE'
  | 'CHARCOAL_AMBER'
  | 'FOREST_TEAL';

export type WebsiteCardStyle = 'ROUNDED' | 'SHARP';

export interface WebsiteHighlightItem {
  title: string;
  description: string;
}

export interface WebsiteSectionsVisibility {
  showAnnouncement: boolean;
  showMetricsBar: boolean;
  showAboutAndHours: boolean;
  showHighlights: boolean;
  showRooms: boolean;
  showFacilities: boolean;
  showPhonePe: boolean;
  showPolicies: boolean;
}

export interface WebsiteConfig {
  layoutTemplate: WebsiteLayoutTemplate;
  colorTheme: WebsiteColorTheme;
  cardStyle: WebsiteCardStyle;
  brandShortName: string;
  announcementText: string;
  heroTitle: string;
  heroHighlightAccent: string;
  heroSubtitle: string;
  heroPhotoCaption: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  aboutTitle: string;
  aboutSubtitle: string;
  missionTitle: string;
  missionText: string;
  visionTitle: string;
  visionText: string;
  yearsBadgeNumber: string;
  yearsBadgeLabel: string;
  bentoSectionTitle: string;
  roomsSectionTitle: string;
  roomsSectionSubtitle: string;
  facilitiesSectionTitle: string;
  facilitiesSectionSubtitle: string;
  phonePeSectionTitle: string;
  phonePeSectionSubtitle: string;
  rulesSectionTitle: string;
  contactCardTitle: string;
  footerTagline: string;
  heroImage?: string;
  aboutImage?: string;
  mobileAppLabel?: string;
  mobileAppUrl?: string;
  highlightsEyebrow?: string;
  roomsEyebrow?: string;
  facilitiesEyebrow?: string;
  aboutEyebrow?: string;
  galleryEyebrow?: string;
  gallerySectionTitle?: string;
  locationEyebrow?: string;
  googleMapsUrl?: string;
  enquiryFormTitle?: string;
  enquiryFormSubtitle?: string;
  facilityCards?: Array<{ label: string }>;
  galleryImages?: Array<{ src: string; title: string; category: string }>;
  roomImages?: Record<string, string>;
  sections: WebsiteSectionsVisibility;
  highlights: WebsiteHighlightItem[];
  updatedAt?: string | null;
}

export interface PublicOverviewResponse {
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
  rooms?: Array<{
    _id: string;
    roomNumber: string;
    roomName?: string;
    roomType: string;
    sharingCapacity: number;
    monthlyRent: number;
    totalBeds: number;
    availableBeds: number;
    photographs: string[];
    attachedBathroom?: boolean;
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
  websiteConfig?: WebsiteConfig;
}

export interface ThemePaletteSpec {
  id: WebsiteColorTheme;
  label: string;
  description: string;
  primaryHex: string;
  primaryDarkHex: string;
  accentHex: string;
  accentLightHex: string;
}

export const WEBSITE_THEME_PALETTES: Record<WebsiteColorTheme, ThemePaletteSpec> = {
  NAVY_EMERALD: {
    id: 'NAVY_EMERALD',
    label: 'Navy & Emerald',
    description: 'Deep navy structure with crisp emerald conversion CTAs',
    primaryHex: '#0B1F3A',
    primaryDarkHex: '#061428',
    accentHex: '#059669',
    accentLightHex: '#ECFDF5',
  },
  COBALT_SKY: {
    id: 'COBALT_SKY',
    label: 'Midnight & Sky Blue',
    description: 'Corporate deep navy canvas paired with clean azure blue CTAs',
    primaryHex: '#071B36',
    primaryDarkHex: '#041022',
    accentHex: '#0284C7',
    accentLightHex: '#F0F9FF',
  },
  SLATE_BLUE: {
    id: 'SLATE_BLUE',
    label: 'Slate & Cobalt',
    description: 'Clean executive slate paired with bright cobalt highlights',
    primaryHex: '#0F172A',
    primaryDarkHex: '#020617',
    accentHex: '#2563EB',
    accentLightHex: '#EFF6FF',
  },
  CHARCOAL_AMBER: {
    id: 'CHARCOAL_AMBER',
    label: 'Charcoal & Amber',
    description: 'Architectural dark charcoal with warm amber hospitality accents',
    primaryHex: '#1E293B',
    primaryDarkHex: '#0F172A',
    accentHex: '#D97706',
    accentLightHex: '#FFFBEB',
  },
  FOREST_TEAL: {
    id: 'FOREST_TEAL',
    label: 'Forest & Teal',
    description: 'Deep forest green frame with modern teal interactive actions',
    primaryHex: '#064E3B',
    primaryDarkHex: '#022C22',
    accentHex: '#0D9488',
    accentLightHex: '#F0FDFA',
  },
};

export const WEBSITE_LAYOUT_OPTIONS: Array<{
  id: WebsiteLayoutTemplate;
  label: string;
  category: string;
  summary: string;
}> = [
  {
    id: 'MIDNIGHT_CORPORATE',
    label: 'Midnight Navy Studio',
    category: 'Dark Architectural',
    summary: 'Full dark navy canvas with two-tone hero, reception hours card, and dark bento grids.',
  },
  {
    id: 'SPLIT_HYBRID_NAVY',
    label: 'Dual-Tone Hybrid',
    category: 'High-Contrast Split',
    summary: 'Navy hero panel paired with crisp white metrics, reception hours box, and dark bento block.',
  },
  {
    id: 'FULL_BANNER_OVERLAY',
    label: 'Panoramic Banner',
    category: 'Full-Bleed Visual',
    summary: 'Full-width hero photo banner with overlay text, mission split, and 4-column numbered tariff.',
  },
  {
    id: 'CLEAN_WHITE_BENTO',
    label: 'Crisp Light Studio',
    category: 'Light Editorial',
    summary: 'Clean white studio layout with reception hours card, bento showcase, and numbered grids.',
  },
  {
    id: 'SPLIT_EXECUTIVE',
    label: 'Split Executive',
    category: 'Classic Standard',
    summary: 'Asymmetric 2-column hero with exterior photo beside key value pitch and metrics.',
  },
  {
    id: 'CENTERED_SHOWCASE',
    label: 'Centered Showcase',
    category: 'Editorial Centered',
    summary: 'Centered flagship headline over a wide campus photo and balanced tariff cards.',
  },
  {
    id: 'DARK_HERO_MODERN',
    label: 'Dark Hero Modern',
    category: 'Modern Top-Dark',
    summary: 'Full-width high-contrast theme hero banner followed by crisp light section grids.',
  },
];

export const DEFAULT_WEBSITE_CONFIG: WebsiteConfig = {
  layoutTemplate: 'SPLIT_EXECUTIVE',
  colorTheme: 'NAVY_EMERALD',
  cardStyle: 'ROUNDED',
  brandShortName: 'Sri Srinivasa',
  announcementText: 'Admissions Open 2026-27 · Walk-in hostel visits daily 9:00 AM – 8:00 PM',
  heroTitle: 'Structured hostel living with instant PhonePe rent payments.',
  heroHighlightAccent: 'Built for Residents & Families.',
  heroSubtitle:
    'Comfortable 1 to 4 sharing rooms near Dilsukhnagar Metro Station with daily South and North Indian mess dining, biometric security, and online UPI rent billing for residents and families.',
  heroPhotoCaption: 'Student & Working Professionals Residence',
  primaryCtaLabel: 'Resident Portal & Pay Rent',
  secondaryCtaLabel: 'Explore Rooms & Tariff',
  aboutTitle: 'Where Daily Discipline Meets Homely Comfort',
  aboutSubtitle:
    'Managed directly by full-time wardens with transparent billing, clean corridors, three fresh meals daily, and instant PhonePe rent receipts.',
  missionTitle: 'Managed Living',
  missionText: 'Daily room housekeeping, biometric entrance monitoring, and 24/7 warden availability.',
  visionTitle: 'Zero-Confusion Rent',
  visionText: 'Clear monthly rent invoices, automated balances, and instant UPI confirmation receipts.',
  yearsBadgeNumber: '12+',
  yearsBadgeLabel: 'Years Hosting Students',
  bentoSectionTitle: 'Built for Better Hostel Living',
  roomsSectionTitle: '01. Sharing Rooms & Monthly Tariff',
  roomsSectionSubtitle:
    'Transparent monthly plans inclusive of three daily meals, high-speed fiber Wi-Fi, drinking water, and daily housekeeping.',
  facilitiesSectionTitle: '02. Everyday Hostel Amenities',
  facilitiesSectionSubtitle:
    'Designed for engineering students, competitive exam aspirants, and working professionals in Hyderabad.',
  phonePeSectionTitle: '03. Pay Monthly Hostel Rent via PhonePe in Seconds',
  phonePeSectionSubtitle:
    'Residents and parents can view monthly rent invoices, pay full or partial balances through the integrated PhonePe Payment Gateway using UPI QR, UPI ID, Card, or NetBanking, and upload payment proof for office verification.',
  rulesSectionTitle: '04. Hostel Guidelines & Office Timings',
  contactCardTitle: 'Visit or Contact Reception',
  footerTagline: 'Verified hostel accommodation with instant digital rent receipts.',
  sections: {
    showAnnouncement: true,
    showMetricsBar: true,
    showAboutAndHours: true,
    showHighlights: true,
    showRooms: true,
    showFacilities: true,
    showPhonePe: true,
    showPolicies: true,
  },
  highlights: [
    {
      title: '300m from Metro Station',
      description: 'Walkable access to Dilsukhnagar Metro, coaching hubs, and city transit.',
    },
    {
      title: 'Three Homely Meals Daily',
      description: 'Hygienic South & North Indian breakfast, lunch, and dinner menu.',
    },
    {
      title: 'Instant PhonePe Receipts',
      description: 'Online UPI rent settlement with automated balance & receipt history.',
    },
    {
      title: '24/7 Security & Backup',
      description: 'CCTV corridors, RO drinking water, fiber Wi-Fi, and DG power backup.',
    },
  ],
};

export interface WebsiteModelPreset {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  config: Partial<WebsiteConfig>;
}

export const WEBSITE_MODEL_PRESETS: WebsiteModelPreset[] = [
  {
    id: 'model-midnight-corporate',
    name: 'Midnight Navy Executive',
    tagline: 'Full dark luxury look with sky-blue highlights & reception timetable',
    badge: 'Dark UI Model',
    config: {
      layoutTemplate: 'MIDNIGHT_CORPORATE',
      colorTheme: 'COBALT_SKY',
      cardStyle: 'ROUNDED',
      heroTitle: 'Your Comfort.',
      heroHighlightAccent: 'Our Structured Care.',
      heroSubtitle:
        'Secure 1 to 4 sharing student and executive rooms in Dilsukhnagar with fresh dining, fiber internet, and instant PhonePe rent checkout.',
      aboutTitle: 'Where Living Becomes Seamless',
      bentoSectionTitle: 'Built for Focused Study & Comfort',
      roomsSectionTitle: 'What We Offer — Rooms & Tariff',
      sections: {
        showAnnouncement: false,
        showMetricsBar: true,
        showAboutAndHours: true,
        showHighlights: true,
        showRooms: true,
        showFacilities: true,
        showPhonePe: true,
        showPolicies: true,
      },
    },
  },
  {
    id: 'model-hybrid-navy',
    name: 'Dual-Tone Contrast Model',
    tagline: 'Navy split hero box, clean white stats bar, and dark feature bento',
    badge: 'Hybrid Navy / Light',
    config: {
      layoutTemplate: 'SPLIT_HYBRID_NAVY',
      colorTheme: 'COBALT_SKY',
      cardStyle: 'ROUNDED',
      heroTitle: 'Modern Hostel Living.',
      heroHighlightAccent: 'Digital Rent & Dining.',
      heroSubtitle:
        'A calm, well-managed residence walking distance from coaching institutes and metro rail with online UPI billing.',
      aboutTitle: 'Where Students Feel at Home',
      bentoSectionTitle: 'Built for Peaceful Routine',
      roomsSectionTitle: 'Sharing Plans & Amenities',
      sections: {
        showAnnouncement: true,
        showMetricsBar: true,
        showAboutAndHours: true,
        showHighlights: true,
        showRooms: true,
        showFacilities: true,
        showPhonePe: true,
        showPolicies: true,
      },
    },
  },
  {
    id: 'model-panoramic-overlay',
    name: 'Panoramic Campus Showcase',
    tagline: 'Full-width hero photo banner, experience card, and 4-column tariff grid',
    badge: 'Banner UI Model',
    config: {
      layoutTemplate: 'FULL_BANNER_OVERLAY',
      colorTheme: 'SLATE_BLUE',
      cardStyle: 'ROUNDED',
      heroTitle: 'A Safer, Smarter Home',
      heroHighlightAccent: 'In the Heart of Hyderabad.',
      heroSubtitle:
        'Spacious ventilated rooms, hygienic dining hall, dedicated study seating, and parent-friendly PhonePe monthly billing.',
      aboutTitle: 'Structured Care With Proven Trust',
      yearsBadgeNumber: '12+',
      yearsBadgeLabel: 'Years Hosting Students',
      bentoSectionTitle: 'Every Essential Under One Roof',
      roomsSectionTitle: '01. Rooms, Mess & Facilities',
      sections: {
        showAnnouncement: false,
        showMetricsBar: true,
        showAboutAndHours: true,
        showHighlights: true,
        showRooms: true,
        showFacilities: true,
        showPhonePe: true,
        showPolicies: true,
      },
    },
  },
  {
    id: 'model-crisp-white',
    name: 'Crisp Light Studio Model',
    tagline: 'Airy clean white layout with reception timetable card & 4-column bento',
    badge: 'Clean White UI',
    config: {
      layoutTemplate: 'CLEAN_WHITE_BENTO',
      colorTheme: 'COBALT_SKY',
      cardStyle: 'SHARP',
      heroTitle: 'Bright, Hygienic Stay.',
      heroHighlightAccent: 'Transparent Monthly Tariff.',
      heroSubtitle:
        'Ideal for university students and IT professionals seeking reliable meals, quiet study space, and digital rent receipts.',
      aboutTitle: 'Clean Spaces Built for Everyday Success',
      bentoSectionTitle: 'Designed Around Resident Wellbeing',
      roomsSectionTitle: 'Room Options & Facilities',
      sections: {
        showAnnouncement: true,
        showMetricsBar: true,
        showAboutAndHours: true,
        showHighlights: true,
        showRooms: true,
        showFacilities: true,
        showPhonePe: true,
        showPolicies: true,
      },
    },
  },
  {
    id: 'model-emerald-executive',
    name: 'Classic Emerald Standard',
    tagline: 'Balanced white editorial split hero paired with emerald PhonePe CTAs',
    badge: 'Default Classic',
    config: {
      ...DEFAULT_WEBSITE_CONFIG,
    },
  },
  {
    id: 'model-charcoal-amber',
    name: 'Executive Co-Living Dark',
    tagline: 'Modern dark hero banner with warm amber highlights for working pros',
    badge: 'Co-Living Model',
    config: {
      layoutTemplate: 'DARK_HERO_MODERN',
      colorTheme: 'CHARCOAL_AMBER',
      cardStyle: 'ROUNDED',
      heroTitle: 'Executive Co-Living.',
      heroHighlightAccent: 'Zero Brokerage & Hassle.',
      heroSubtitle:
        'Single and two-sharing furnished rooms with housekeeping, fiber broadband, and instant UPI rent payments.',
      bentoSectionTitle: 'Everything Ready from Day One',
      sections: {
        showAnnouncement: true,
        showMetricsBar: true,
        showAboutAndHours: false,
        showHighlights: true,
        showRooms: true,
        showFacilities: true,
        showPhonePe: true,
        showPolicies: true,
      },
    },
  },
];
