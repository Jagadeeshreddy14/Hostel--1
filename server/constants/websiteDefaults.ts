import { z } from 'zod';

export const WEBSITE_LAYOUT_TEMPLATES = [
  'SPLIT_EXECUTIVE',
  'CENTERED_SHOWCASE',
  'DARK_HERO_MODERN',
  'MIDNIGHT_CORPORATE',
  'SPLIT_HYBRID_NAVY',
  'FULL_BANNER_OVERLAY',
  'CLEAN_WHITE_BENTO',
] as const;

export const WEBSITE_COLOR_THEMES = [
  'NAVY_EMERALD',
  'COBALT_SKY',
  'SLATE_BLUE',
  'CHARCOAL_AMBER',
  'FOREST_TEAL',
] as const;

export const WEBSITE_CARD_STYLES = ['ROUNDED', 'SHARP'] as const;

export type WebsiteLayoutTemplate = (typeof WEBSITE_LAYOUT_TEMPLATES)[number];
export type WebsiteColorTheme = (typeof WEBSITE_COLOR_THEMES)[number];
export type WebsiteCardStyle = (typeof WEBSITE_CARD_STYLES)[number];

export interface WebsiteHighlightItem {
  title: string;
  description: string;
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
  sections: {
    showAnnouncement: boolean;
    showMetricsBar: boolean;
    showAboutAndHours: boolean;
    showHighlights: boolean;
    showRooms: boolean;
    showFacilities: boolean;
    showPhonePe: boolean;
    showPolicies: boolean;
  };
  highlights: WebsiteHighlightItem[];
  updatedAt?: string | null;
}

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
  heroImage: '/src/assets/images/hostel_banner_hero.jpg',
  aboutImage: '/src/assets/images/hostel_dining_study_1797325661757.jpg',
  mobileAppLabel: 'Download Mobile App',
  mobileAppUrl: 'https://median.co/share/xlmwajp#apk',
  highlightsEyebrow: 'Why Choose Us',
  roomsEyebrow: 'Accommodation',
  facilitiesEyebrow: 'Amenities',
  aboutEyebrow: 'About Our Hostel',
  galleryEyebrow: 'Gallery',
  gallerySectionTitle: 'Inside Our Campus',
  locationEyebrow: 'Location & Contact',
  googleMapsUrl: 'https://maps.app.goo.gl/WfsFbQGYbVLVRD6d7',
  enquiryFormTitle: 'Send an Enquiry',
  enquiryFormSubtitle: 'We will respond with bed availability and visit timings.',
  facilityCards: [
    { label: 'Hygienic Dining Hall' },
    { label: 'Fiber Wi-Fi' },
    { label: 'Attached / Clean Washrooms' },
    { label: 'CCTV & Biometric' },
    { label: 'RO Drinking Water' },
    { label: '24/7 Power Backup' },
    { label: 'Washing Machine' },
    { label: 'Reception & Warden Support' },
  ],
  galleryImages: [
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
  ],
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

export const UpdateWebsiteConfigSchema = z.object({
  resetToDefault: z.boolean().optional(),
  layoutTemplate: z.enum(WEBSITE_LAYOUT_TEMPLATES).optional(),
  colorTheme: z.enum(WEBSITE_COLOR_THEMES).optional(),
  cardStyle: z.enum(WEBSITE_CARD_STYLES).optional(),
  brandShortName: z.string().trim().min(2).max(60).optional(),
  announcementText: z.string().trim().max(180).optional(),
  heroTitle: z.string().trim().min(5).max(160).optional(),
  heroHighlightAccent: z.string().trim().max(80).optional(),
  heroSubtitle: z.string().trim().min(10).max(500).optional(),
  heroPhotoCaption: z.string().trim().max(100).optional(),
  primaryCtaLabel: z.string().trim().min(2).max(50).optional(),
  secondaryCtaLabel: z.string().trim().min(2).max(50).optional(),
  aboutTitle: z.string().trim().min(2).max(120).optional(),
  aboutSubtitle: z.string().trim().max(400).optional(),
  missionTitle: z.string().trim().max(60).optional(),
  missionText: z.string().trim().max(200).optional(),
  visionTitle: z.string().trim().max(60).optional(),
  visionText: z.string().trim().max(200).optional(),
  yearsBadgeNumber: z.string().trim().max(12).optional(),
  yearsBadgeLabel: z.string().trim().max(60).optional(),
  bentoSectionTitle: z.string().trim().max(120).optional(),
  roomsSectionTitle: z.string().trim().min(2).max(120).optional(),
  roomsSectionSubtitle: z.string().trim().max(300).optional(),
  facilitiesSectionTitle: z.string().trim().min(2).max(120).optional(),
  facilitiesSectionSubtitle: z.string().trim().max(300).optional(),
  phonePeSectionTitle: z.string().trim().min(2).max(140).optional(),
  phonePeSectionSubtitle: z.string().trim().max(400).optional(),
  rulesSectionTitle: z.string().trim().min(2).max(120).optional(),
  contactCardTitle: z.string().trim().min(2).max(80).optional(),
  footerTagline: z.string().trim().max(160).optional(),
  sections: z
    .object({
      showAnnouncement: z.boolean().optional(),
      showMetricsBar: z.boolean().optional(),
      showAboutAndHours: z.boolean().optional(),
      showHighlights: z.boolean().optional(),
      showRooms: z.boolean().optional(),
      showFacilities: z.boolean().optional(),
      showPhonePe: z.boolean().optional(),
      showPolicies: z.boolean().optional(),
    })
    .optional(),
  highlights: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(60),
        description: z.string().trim().min(4).max(160),
      })
    )
    .max(12)
    .optional(),
  heroImage: z.string().max(2000000).optional(),
  aboutImage: z.string().max(2000000).optional(),
  mobileAppLabel: z.string().trim().max(80).optional(),
  mobileAppUrl: z.string().trim().max(300).optional(),
  highlightsEyebrow: z.string().trim().max(60).optional(),
  roomsEyebrow: z.string().trim().max(60).optional(),
  facilitiesEyebrow: z.string().trim().max(60).optional(),
  aboutEyebrow: z.string().trim().max(60).optional(),
  galleryEyebrow: z.string().trim().max(60).optional(),
  gallerySectionTitle: z.string().trim().max(100).optional(),
  locationEyebrow: z.string().trim().max(60).optional(),
  googleMapsUrl: z.string().trim().max(500).optional(),
  enquiryFormTitle: z.string().trim().max(80).optional(),
  enquiryFormSubtitle: z.string().trim().max(200).optional(),
  facilityCards: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
      })
    )
    .max(20)
    .optional(),
  galleryImages: z
    .array(
      z.object({
        src: z.string().max(2000000),
        title: z.string().trim().max(100),
        category: z.string().trim().max(60),
      })
    )
    .max(20)
    .optional(),
  roomImages: z.record(z.string(), z.string().max(2000000)).optional(),
});

export function mergeWebsiteConfig(raw?: Partial<WebsiteConfig> | null): WebsiteConfig {
  const src = raw ?? {};
  return {
    layoutTemplate:
      src.layoutTemplate && WEBSITE_LAYOUT_TEMPLATES.includes(src.layoutTemplate)
        ? src.layoutTemplate
        : DEFAULT_WEBSITE_CONFIG.layoutTemplate,
    colorTheme:
      src.colorTheme && WEBSITE_COLOR_THEMES.includes(src.colorTheme)
        ? src.colorTheme
        : DEFAULT_WEBSITE_CONFIG.colorTheme,
    cardStyle:
      src.cardStyle && WEBSITE_CARD_STYLES.includes(src.cardStyle)
        ? src.cardStyle
        : DEFAULT_WEBSITE_CONFIG.cardStyle,
    brandShortName: src.brandShortName || DEFAULT_WEBSITE_CONFIG.brandShortName,
    announcementText:
      src.announcementText !== undefined
        ? src.announcementText
        : DEFAULT_WEBSITE_CONFIG.announcementText,
    heroTitle: src.heroTitle || DEFAULT_WEBSITE_CONFIG.heroTitle,
    heroHighlightAccent:
      src.heroHighlightAccent !== undefined
        ? src.heroHighlightAccent
        : DEFAULT_WEBSITE_CONFIG.heroHighlightAccent,
    heroSubtitle: src.heroSubtitle || DEFAULT_WEBSITE_CONFIG.heroSubtitle,
    heroPhotoCaption:
      src.heroPhotoCaption !== undefined
        ? src.heroPhotoCaption
        : DEFAULT_WEBSITE_CONFIG.heroPhotoCaption,
    primaryCtaLabel: src.primaryCtaLabel || DEFAULT_WEBSITE_CONFIG.primaryCtaLabel,
    secondaryCtaLabel: src.secondaryCtaLabel || DEFAULT_WEBSITE_CONFIG.secondaryCtaLabel,
    aboutTitle: src.aboutTitle || DEFAULT_WEBSITE_CONFIG.aboutTitle,
    aboutSubtitle:
      src.aboutSubtitle !== undefined ? src.aboutSubtitle : DEFAULT_WEBSITE_CONFIG.aboutSubtitle,
    missionTitle:
      src.missionTitle !== undefined ? src.missionTitle : DEFAULT_WEBSITE_CONFIG.missionTitle,
    missionText:
      src.missionText !== undefined ? src.missionText : DEFAULT_WEBSITE_CONFIG.missionText,
    visionTitle:
      src.visionTitle !== undefined ? src.visionTitle : DEFAULT_WEBSITE_CONFIG.visionTitle,
    visionText:
      src.visionText !== undefined ? src.visionText : DEFAULT_WEBSITE_CONFIG.visionText,
    yearsBadgeNumber:
      src.yearsBadgeNumber !== undefined
        ? src.yearsBadgeNumber
        : DEFAULT_WEBSITE_CONFIG.yearsBadgeNumber,
    yearsBadgeLabel:
      src.yearsBadgeLabel !== undefined
        ? src.yearsBadgeLabel
        : DEFAULT_WEBSITE_CONFIG.yearsBadgeLabel,
    bentoSectionTitle:
      src.bentoSectionTitle || DEFAULT_WEBSITE_CONFIG.bentoSectionTitle,
    roomsSectionTitle: src.roomsSectionTitle || DEFAULT_WEBSITE_CONFIG.roomsSectionTitle,
    roomsSectionSubtitle:
      src.roomsSectionSubtitle !== undefined
        ? src.roomsSectionSubtitle
        : DEFAULT_WEBSITE_CONFIG.roomsSectionSubtitle,
    facilitiesSectionTitle:
      src.facilitiesSectionTitle || DEFAULT_WEBSITE_CONFIG.facilitiesSectionTitle,
    facilitiesSectionSubtitle:
      src.facilitiesSectionSubtitle !== undefined
        ? src.facilitiesSectionSubtitle
        : DEFAULT_WEBSITE_CONFIG.facilitiesSectionSubtitle,
    phonePeSectionTitle:
      src.phonePeSectionTitle || DEFAULT_WEBSITE_CONFIG.phonePeSectionTitle,
    phonePeSectionSubtitle:
      src.phonePeSectionSubtitle !== undefined
        ? src.phonePeSectionSubtitle
        : DEFAULT_WEBSITE_CONFIG.phonePeSectionSubtitle,
    rulesSectionTitle: src.rulesSectionTitle || DEFAULT_WEBSITE_CONFIG.rulesSectionTitle,
    contactCardTitle: src.contactCardTitle || DEFAULT_WEBSITE_CONFIG.contactCardTitle,
    footerTagline:
      src.footerTagline !== undefined
        ? src.footerTagline
        : DEFAULT_WEBSITE_CONFIG.footerTagline,
    heroImage: src.heroImage || DEFAULT_WEBSITE_CONFIG.heroImage,
    aboutImage: src.aboutImage || DEFAULT_WEBSITE_CONFIG.aboutImage,
    mobileAppLabel:
      src.mobileAppLabel !== undefined ? src.mobileAppLabel : DEFAULT_WEBSITE_CONFIG.mobileAppLabel,
    mobileAppUrl:
      src.mobileAppUrl !== undefined ? src.mobileAppUrl : DEFAULT_WEBSITE_CONFIG.mobileAppUrl,
    highlightsEyebrow:
      src.highlightsEyebrow !== undefined
        ? src.highlightsEyebrow
        : DEFAULT_WEBSITE_CONFIG.highlightsEyebrow,
    roomsEyebrow:
      src.roomsEyebrow !== undefined ? src.roomsEyebrow : DEFAULT_WEBSITE_CONFIG.roomsEyebrow,
    facilitiesEyebrow:
      src.facilitiesEyebrow !== undefined
        ? src.facilitiesEyebrow
        : DEFAULT_WEBSITE_CONFIG.facilitiesEyebrow,
    aboutEyebrow:
      src.aboutEyebrow !== undefined ? src.aboutEyebrow : DEFAULT_WEBSITE_CONFIG.aboutEyebrow,
    galleryEyebrow:
      src.galleryEyebrow !== undefined ? src.galleryEyebrow : DEFAULT_WEBSITE_CONFIG.galleryEyebrow,
    gallerySectionTitle:
      src.gallerySectionTitle || DEFAULT_WEBSITE_CONFIG.gallerySectionTitle,
    locationEyebrow:
      src.locationEyebrow !== undefined
        ? src.locationEyebrow
        : DEFAULT_WEBSITE_CONFIG.locationEyebrow,
    googleMapsUrl:
      src.googleMapsUrl !== undefined ? src.googleMapsUrl : DEFAULT_WEBSITE_CONFIG.googleMapsUrl,
    enquiryFormTitle:
      src.enquiryFormTitle || DEFAULT_WEBSITE_CONFIG.enquiryFormTitle,
    enquiryFormSubtitle:
      src.enquiryFormSubtitle !== undefined
        ? src.enquiryFormSubtitle
        : DEFAULT_WEBSITE_CONFIG.enquiryFormSubtitle,
    facilityCards:
      Array.isArray(src.facilityCards) && src.facilityCards.length > 0
        ? src.facilityCards
        : DEFAULT_WEBSITE_CONFIG.facilityCards,
    galleryImages:
      Array.isArray(src.galleryImages) && src.galleryImages.length > 0
        ? src.galleryImages
        : DEFAULT_WEBSITE_CONFIG.galleryImages,
    roomImages: src.roomImages ?? {},
    sections: {
      showAnnouncement:
        src.sections?.showAnnouncement ?? DEFAULT_WEBSITE_CONFIG.sections.showAnnouncement,
      showMetricsBar:
        src.sections?.showMetricsBar ?? DEFAULT_WEBSITE_CONFIG.sections.showMetricsBar,
      showAboutAndHours:
        src.sections?.showAboutAndHours ?? DEFAULT_WEBSITE_CONFIG.sections.showAboutAndHours,
      showHighlights:
        src.sections?.showHighlights ?? DEFAULT_WEBSITE_CONFIG.sections.showHighlights,
      showRooms: src.sections?.showRooms ?? DEFAULT_WEBSITE_CONFIG.sections.showRooms,
      showFacilities:
        src.sections?.showFacilities ?? DEFAULT_WEBSITE_CONFIG.sections.showFacilities,
      showPhonePe: src.sections?.showPhonePe ?? DEFAULT_WEBSITE_CONFIG.sections.showPhonePe,
      showPolicies: src.sections?.showPolicies ?? DEFAULT_WEBSITE_CONFIG.sections.showPolicies,
    },
    highlights:
      Array.isArray(src.highlights) && src.highlights.length > 0
        ? src.highlights.slice(0, 4)
        : DEFAULT_WEBSITE_CONFIG.highlights,
    updatedAt: src.updatedAt ?? null,
  };
}
