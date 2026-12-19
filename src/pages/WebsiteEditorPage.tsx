import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Check,
  ExternalLink,
  Eye,
  LayoutGrid,
  LayoutTemplate,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiGet, apiSend } from '../lib/apiClient';
import { HomePage } from './HomePage';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import {
  DEFAULT_WEBSITE_CONFIG,
  WEBSITE_LAYOUT_OPTIONS,
  WEBSITE_MODEL_PRESETS,
  WEBSITE_THEME_PALETTES,
  type WebsiteColorTheme,
  type WebsiteConfig,
  type WebsiteLayoutTemplate,
  type WebsiteModelPreset,
} from '../types/website';

interface WebsiteSettingsResponse {
  hostelId: string;
  hostelName: string;
  websiteConfig: WebsiteConfig;
}

type EditorTab = 'DESIGN' | 'MODELS' | 'HERO' | 'SECTIONS' | 'HIGHLIGHTS' | 'IMAGES';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const WebsiteEditorPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<EditorTab>('DESIGN');
  const [viewportMode, setViewportMode] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [showModelsModal, setShowModelsModal] = useState(false);
  const [draft, setDraft] = useState<WebsiteConfig>(DEFAULT_WEBSITE_CONFIG);
  const [isDirty, setIsDirty] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['website-settings'],
    queryFn: () => apiGet<WebsiteSettingsResponse>('/api/website-settings'),
  });

  useEffect(() => {
    if (settingsQuery.data?.websiteConfig && !isDirty) {
      setDraft(settingsQuery.data.websiteConfig);
    }
  }, [settingsQuery.data, isDirty]);

  const updateDraft = (updater: (prev: WebsiteConfig) => WebsiteConfig) => {
    setDraft((prev) => updater(prev));
    setIsDirty(true);
  };

  const applyModelPreset = (preset: WebsiteModelPreset) => {
    setDraft((prev) => ({
      ...prev,
      ...preset.config,
      sections: {
        ...prev.sections,
        ...(preset.config.sections ?? {}),
      },
      highlights: preset.config.highlights ?? prev.highlights,
    }));
    setIsDirty(true);
    setShowModelsModal(false);
    toast.success(`Loaded "${preset.name}" into preview. Click Save & Publish to make it live.`);
  };

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<WebsiteConfig> & { resetToDefault?: boolean }) =>
      apiSend<WebsiteSettingsResponse>('/api/website-settings', 'PUT', payload),
    onSuccess: (res, vars) => {
      setDraft(res.websiteConfig);
      setIsDirty(false);
      void queryClient.invalidateQueries({ queryKey: ['website-settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public-hostel-overview'] });
      toast.success(
        vars.resetToDefault
          ? 'Customer website reset to default design and published.'
          : 'Customer website layout & changes published live.'
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to publish website settings.');
    },
  });

  const handlePublish = () => {
    saveMutation.mutate({
      layoutTemplate: draft.layoutTemplate,
      colorTheme: draft.colorTheme,
      cardStyle: draft.cardStyle,
      brandShortName: draft.brandShortName,
      announcementText: draft.announcementText,
      heroTitle: draft.heroTitle,
      heroHighlightAccent: draft.heroHighlightAccent,
      heroSubtitle: draft.heroSubtitle,
      heroPhotoCaption: draft.heroPhotoCaption,
      primaryCtaLabel: draft.primaryCtaLabel,
      secondaryCtaLabel: draft.secondaryCtaLabel,
      aboutTitle: draft.aboutTitle,
      aboutSubtitle: draft.aboutSubtitle,
      missionTitle: draft.missionTitle,
      missionText: draft.missionText,
      visionTitle: draft.visionTitle,
      visionText: draft.visionText,
      yearsBadgeNumber: draft.yearsBadgeNumber,
      yearsBadgeLabel: draft.yearsBadgeLabel,
      bentoSectionTitle: draft.bentoSectionTitle,
      roomsSectionTitle: draft.roomsSectionTitle,
      roomsSectionSubtitle: draft.roomsSectionSubtitle,
      roomImages: draft.roomImages,
      facilitiesSectionTitle: draft.facilitiesSectionTitle,
      facilitiesSectionSubtitle: draft.facilitiesSectionSubtitle,
      phonePeSectionTitle: draft.phonePeSectionTitle,
      phonePeSectionSubtitle: draft.phonePeSectionSubtitle,
      rulesSectionTitle: draft.rulesSectionTitle,
      contactCardTitle: draft.contactCardTitle,
      footerTagline: draft.footerTagline,
      sections: draft.sections,
      highlights: draft.highlights,
    });
  };

  const handleReset = () => {
    saveMutation.mutate({ resetToDefault: true });
  };

  const renderLayoutSchematic = (id: WebsiteLayoutTemplate, active: boolean) => {
    const accent = active ? '#0284C7' : '#94A3B8';
    const navy = active ? '#071B36' : '#334155';
    if (id === 'MIDNIGHT_CORPORATE') {
      return (
        <div
          className="flex h-16 flex-col justify-between rounded border border-slate-700 p-2"
          style={{ backgroundColor: '#06152B' }}
        >
          <div className="grid grid-cols-12 gap-1.5">
            <div className="col-span-6 space-y-1">
              <div className="h-1.5 w-4/5 rounded-sm bg-white/90" />
              <div className="h-1.5 w-3/5 rounded-sm" style={{ backgroundColor: '#38BDF8' }} />
              <div className="h-1.5 w-2/5 rounded-sm bg-sky-500" />
            </div>
            <div className="col-span-6 h-8 rounded-sm bg-slate-700/70" />
          </div>
          <div className="grid grid-cols-4 gap-1">
            <div className="h-2 rounded-sm bg-white/15" />
            <div className="h-2 rounded-sm bg-white/15" />
            <div className="h-2 rounded-sm bg-white/15" />
            <div className="h-2 rounded-sm bg-white/15" />
          </div>
        </div>
      );
    }
    if (id === 'SPLIT_HYBRID_NAVY') {
      return (
        <div className="flex h-16 flex-col justify-between rounded border border-slate-200 bg-white p-1.5">
          <div className="grid grid-cols-12 gap-1.5">
            <div
              className="col-span-6 h-8 rounded-sm p-1 space-y-1"
              style={{ backgroundColor: navy }}
            >
              <div className="h-1.5 w-4/5 rounded-sm bg-white" />
              <div className="h-1.5 w-2/5 rounded-sm bg-sky-400" />
            </div>
            <div className="col-span-6 h-8 rounded-sm bg-slate-200" />
          </div>
          <div className="grid grid-cols-12 gap-1">
            <div className="col-span-5 h-3 rounded-sm bg-slate-100" />
            <div className="col-span-7 h-3 rounded-sm" style={{ backgroundColor: navy }} />
          </div>
        </div>
      );
    }
    if (id === 'FULL_BANNER_OVERLAY') {
      return (
        <div className="flex h-16 flex-col justify-between rounded border border-slate-200 bg-white overflow-hidden">
          <div
            className="flex h-9 flex-col items-center justify-center gap-1 px-2"
            style={{ backgroundColor: '#1E293B' }}
          >
            <div className="h-1.5 w-3/5 rounded-sm bg-white" />
            <div className="h-1.5 w-1/3 rounded-sm" style={{ backgroundColor: accent }} />
          </div>
          <div className="grid grid-cols-4 gap-1 px-1.5 pb-1.5">
            <div className="h-3 rounded-sm bg-slate-200" />
            <div className="h-3 rounded-sm bg-slate-200" />
            <div className="h-3 rounded-sm bg-slate-200" />
            <div className="h-3 rounded-sm bg-slate-200" />
          </div>
        </div>
      );
    }
    if (id === 'CLEAN_WHITE_BENTO') {
      return (
        <div className="flex h-16 flex-col justify-between rounded border border-slate-200 bg-white p-2">
          <div className="grid grid-cols-12 gap-1.5">
            <div className="col-span-6 space-y-1">
              <div className="h-1.5 w-4/5 rounded-sm bg-slate-800" />
              <div className="h-1.5 w-2/5 rounded-sm" style={{ backgroundColor: accent }} />
            </div>
            <div className="col-span-6 h-6 rounded-sm bg-slate-200" />
          </div>
          <div className="grid grid-cols-4 gap-1">
            <div className="h-3 rounded-sm bg-slate-100 border border-slate-200" />
            <div className="h-3 rounded-sm bg-slate-100 border border-slate-200" />
            <div className="h-3 rounded-sm bg-slate-100 border border-slate-200" />
            <div className="h-3 rounded-sm bg-slate-100 border border-slate-200" />
          </div>
        </div>
      );
    }
    if (id === 'SPLIT_EXECUTIVE') {
      return (
        <div className="grid h-16 grid-cols-12 gap-1.5 rounded border border-slate-200 bg-white p-2">
          <div className="col-span-6 flex flex-col justify-center gap-1">
            <div className="h-2 w-4/5 rounded-sm bg-slate-800" />
            <div className="h-1.5 w-3/5 rounded-sm bg-slate-200" />
            <div className="mt-1 h-2 w-1/2 rounded-sm bg-emerald-600" />
          </div>
          <div className="col-span-6 rounded-sm bg-slate-200" />
        </div>
      );
    }
    if (id === 'CENTERED_SHOWCASE') {
      return (
        <div className="flex h-16 flex-col items-center justify-between rounded border border-slate-200 bg-white p-2">
          <div className="h-2 w-3/5 rounded-sm bg-slate-800" />
          <div className="h-1.5 w-2/5 rounded-sm bg-emerald-600" />
          <div className="h-6 w-full rounded-sm bg-slate-200" />
        </div>
      );
    }
    return (
      <div className="flex h-16 flex-col justify-between rounded border border-slate-200 bg-white overflow-hidden">
        <div className="flex h-9 items-center justify-between px-2" style={{ backgroundColor: navy }}>
          <div className="space-y-1 w-3/5">
            <div className="h-1.5 w-full rounded-sm bg-white/90" />
            <div className="h-1.5 w-2/5 rounded-sm bg-emerald-500" />
          </div>
          <div className="h-5 w-1/3 rounded-sm bg-white/20" />
        </div>
        <div className="grid grid-cols-3 gap-1 px-2 pb-1.5">
          <div className="h-3 rounded-sm bg-slate-200" />
          <div className="h-3 rounded-sm bg-slate-200" />
          <div className="h-3 rounded-sm bg-slate-200" />
        </div>
      </div>
    );
  };

  const sectionToggleList: Array<{
    key: keyof WebsiteConfig['sections'];
    label: string;
    description: string;
  }> = [
    {
      key: 'showAnnouncement',
      label: 'Top Announcement Banner',
      description: 'Admissions / walk-in notice above navigation bar',
    },
    {
      key: 'showAboutAndHours',
      label: 'About, Mission & Office Hours Block',
      description: 'Editorial mission split + Reception & Visiting Hours card',
    },
    {
      key: 'showMetricsBar',
      label: 'Live Availability & Tariff Strip',
      description: 'Available beds, starting monthly rent, capacity & hours',
    },
    {
      key: 'showHighlights',
      label: 'Highlights / Bento Feature Grid',
      description: 'Up to 4 value-proposition tiles alongside hostel dining photo',
    },
    {
      key: 'showRooms',
      label: 'Sharing Rooms & Monthly Tariff',
      description: 'Live active Rent Plans with sharing capacity & deposits',
    },
    {
      key: 'showFacilities',
      label: 'Facilities & Daily Dining Section',
      description: 'Dining photo and active amenities from Facilities settings',
    },
    {
      key: 'showPhonePe',
      label: 'PhonePe Payment Gateway Showcase',
      description: 'Online UPI QR / NetBanking rent portal for residents',
    },
    {
      key: 'showPolicies',
      label: 'Hostel Rules & Reception Card',
      description: 'Published hostel policies, address, and contact timings',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <Card className="border-[#E5EAF2] bg-white">
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs text-slate-500">
                {settingsQuery.data?.hostelName || 'Active Hostel'}
                <span aria-hidden="true"> · </span>
                Public Customer Website
                {isDirty && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-semibold text-amber-700">Unpublished draft edits</span>
                  </>
                )}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[#082B59]">
                Customer Website Design &amp; UI Models
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowModelsModal(true)}
                className="whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Browse UI Models
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/home">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Customer Site
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReset}
                disabled={saveMutation.isPending}
                className="whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </Button>
              <Button
                type="button"
                variant="emerald"
                size="sm"
                onClick={handlePublish}
                disabled={saveMutation.isPending}
                className="whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                {saveMutation.isPending ? 'Publishing...' : 'Save & Publish'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Split Editor + Live Interactive Preview */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Left: Controls Panel */}
        <Card className="xl:col-span-5 border-[#E5EAF2] bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'DESIGN', label: 'Layouts', icon: LayoutTemplate },
                  { id: 'MODELS', label: 'UI Models', icon: Sparkles },
                  { id: 'HERO', label: 'Hero', icon: Palette },
                  { id: 'SECTIONS', label: 'Sections', icon: Eye },
                  { id: 'HIGHLIGHTS', label: 'Cards', icon: Plus },
                  { id: 'IMAGES', label: 'Images & Gallery', icon: LayoutGrid },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#082B59] shadow-sm'
                        : 'text-slate-600 hover:text-[#082B59]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent className="p-5 space-y-6">
            {activeTab === 'MODELS' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#082B59]">
                    Ready-Made Website UI Models
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any complete website model to load its layout, color theme, and copy into live preview.
                  </p>
                </div>

                <div className="space-y-3">
                  {WEBSITE_MODEL_PRESETS.map((preset) => {
                    const isSelected =
                      draft.layoutTemplate === preset.config.layoutTemplate &&
                      draft.colorTheme === preset.config.colorTheme;
                    return (
                      <div
                        key={preset.id}
                        className={`rounded-lg border p-3.5 transition-colors ${
                          isSelected
                            ? 'border-[#16A36A] bg-emerald-50/40'
                            : 'border-[#E5EAF2] bg-white'
                        }`}
                      >
                        {preset.config.layoutTemplate &&
                          renderLayoutSchematic(preset.config.layoutTemplate, isSelected)}
                        <div className="mt-3 flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-slate-500">{preset.badge}</div>
                            <div className="text-sm font-semibold text-[#082B59]">
                              {preset.name}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600">{preset.tagline}</p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={isSelected ? 'emerald' : 'outline'}
                            onClick={() => applyModelPreset(preset)}
                            className="whitespace-nowrap shrink-0"
                          >
                            {isSelected ? 'Active' : 'Use Model'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Facility Cards */}
                <div className="mt-6 border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Facility Cards ({(draft.facilityCards ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Edit everyday amenity cards shown in the Facilities section.
                      </p>
                    </div>
                    {(draft.facilityCards ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            facilityCards: [
                              ...(prev.facilityCards ?? []),
                              { label: 'New Facility' },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(draft.facilityCards ?? []).map((fac, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          maxLength={80}
                          value={fac.label}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              facilityCards: (prev.facilityCards ?? []).map((item, i) =>
                                i === idx ? { label: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        {(draft.facilityCards ?? []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                facilityCards: (prev.facilityCards ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-2 text-red-600 hover:text-red-700"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'IMAGES' && (
              <div className="space-y-5">
                {/* Hero & About Images */}
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Hero &amp; About Images
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Hero Banner Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.heroImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, heroImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, heroImage: dataUrl }));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-medium text-slate-700">About Section Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.aboutImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, aboutImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, aboutImage: dataUrl }));
                      }}
                    />
                  </div>
                </div>

                {/* Gallery Images */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Gallery Cards ({(draft.galleryImages ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add, edit, or upload photos for the Campus Gallery.
                      </p>
                    </div>
                    {(draft.galleryImages ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            galleryImages: [
                              ...(prev.galleryImages ?? []),
                              {
                                src: '/src/assets/images/hostel_room_interior_1797325656389.jpg',
                                title: 'New Photo',
                                category: 'Campus',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {(draft.galleryImages ?? []).map((img, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Gallery Card #{idx + 1}
                          </span>
                          {(draft.galleryImages ?? []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  galleryImages: (prev.galleryImages ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                        <Input
                          placeholder="Photo Title"
                          value={img.title}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Category (e.g. Campus, Rooms)"
                          value={img.category}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, category: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Image URL"
                          value={img.src}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <input
                          type="file"
                          accept="image/*"
                          className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const dataUrl = await readFileAsDataUrl(file);
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: dataUrl } : item
                              ),
                            }));
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'DESIGN' && (
              <>
                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#082B59]">
                      Page Layout Templates (7 Styles)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Pick a dark architectural canvas, dual-tone hybrid, panoramic banner, or crisp white studio.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    {WEBSITE_LAYOUT_OPTIONS.map((opt) => {
                      const active = draft.layoutTemplate === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({ ...prev, layoutTemplate: opt.id }))
                          }
                          className={`rounded-lg border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#16A36A] bg-emerald-50/40'
                              : 'border-[#E5EAF2] bg-white hover:border-slate-300'
                          }`}
                        >
                          {renderLayoutSchematic(opt.id, active)}
                          <div className="mt-2.5 flex items-center justify-between">
                            <div>
                              <span className="text-sm font-semibold text-[#082B59]">
                                {opt.label}
                              </span>
                              <span className="ml-2 text-[11px] text-slate-500">
                                · {opt.category}
                              </span>
                            </div>
                            {active && <Check className="h-4 w-4 text-[#16A36A]" />}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{opt.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#082B59]">Brand Color Palette</h3>
                    <p className="text-xs text-slate-500">
                      Controls primary structural tones and conversion buttons across the public site.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(Object.keys(WEBSITE_THEME_PALETTES) as WebsiteColorTheme[]).map((key) => {
                      const theme = WEBSITE_THEME_PALETTES[key];
                      const active = draft.colorTheme === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({ ...prev, colorTheme: key }))
                          }
                          className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#16A36A] bg-emerald-50/40'
                              : 'border-[#E5EAF2] bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex shrink-0 overflow-hidden rounded border border-[#E5EAF2]">
                            <span
                              className="h-7 w-4"
                              style={{ backgroundColor: theme.primaryHex }}
                            />
                            <span
                              className="h-7 w-4"
                              style={{ backgroundColor: theme.accentHex }}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-semibold text-[#082B59]">
                                {theme.label}
                              </span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#16A36A]" />}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                              {theme.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-semibold text-[#082B59]">Card Corner Style</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ROUNDED', 'SHARP'] as const).map((style) => {
                      const active = draft.cardStyle === style;
                      return (
                        <button
                          key={style}
                          type="button"
                          onClick={() => updateDraft((prev) => ({ ...prev, cardStyle: style }))}
                          className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#16A36A] bg-emerald-50/40 text-[#082B59]'
                              : 'border-[#E5EAF2] text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {style === 'ROUNDED' ? 'Soft Rounded Corners' : 'Crisp Architectural Edges'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#082B59]">Section Visibility</h3>
                    <p className="text-xs text-slate-500">
                      Show or hide sections on your public hostel website.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100 rounded-lg border border-[#E5EAF2]">
                    {sectionToggleList.map((item) => {
                      const checked = draft.sections[item.key];
                      return (
                        <label
                          key={item.key}
                          className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50"
                        >
                          <div>
                            <div className="text-xs font-medium text-[#082B59]">{item.label}</div>
                            <div className="text-[11px] text-slate-500">{item.description}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                sections: {
                                  ...prev.sections,
                                  [item.key]: e.target.checked,
                                },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-[#16A36A] focus:ring-[#16A36A]"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'HERO' && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-[#082B59]">
                    Top Bar Brand Name
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={60}
                    value={draft.brandShortName}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, brandShortName: e.target.value }))
                    }
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">
                    Announcement Banner Text
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={180}
                    value={draft.announcementText}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, announcementText: e.target.value }))
                    }
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">Hero Headline</label>
                  <textarea
                    rows={2}
                    maxLength={160}
                    value={draft.heroTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#082B59] focus:border-[#082B59] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">
                    Hero Highlight Phrase (Accent Color)
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={80}
                    value={draft.heroHighlightAccent}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, heroHighlightAccent: e.target.value }))
                    }
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">Hero Description</label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={draft.heroSubtitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#082B59] focus:border-[#082B59] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">
                    Exterior Photo Caption
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={100}
                    value={draft.heroPhotoCaption}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, heroPhotoCaption: e.target.value }))
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">
                      Primary Action Button
                    </label>
                    <Input
                      className="mt-1"
                      maxLength={50}
                      value={draft.primaryCtaLabel}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, primaryCtaLabel: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">
                      Secondary Action Button
                    </label>
                    <Input
                      className="mt-1"
                      maxLength={50}
                      value={draft.secondaryCtaLabel}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, secondaryCtaLabel: e.target.value }))
                      }
                    />
                  </div>
                </div>

                {/* Facility Cards */}
                <div className="mt-6 border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Facility Cards ({(draft.facilityCards ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Edit everyday amenity cards shown in the Facilities section.
                      </p>
                    </div>
                    {(draft.facilityCards ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            facilityCards: [
                              ...(prev.facilityCards ?? []),
                              { label: 'New Facility' },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(draft.facilityCards ?? []).map((fac, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          maxLength={80}
                          value={fac.label}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              facilityCards: (prev.facilityCards ?? []).map((item, i) =>
                                i === idx ? { label: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        {(draft.facilityCards ?? []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                facilityCards: (prev.facilityCards ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-2 text-red-600 hover:text-red-700"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'IMAGES' && (
              <div className="space-y-5">
                {/* Hero & About Images */}
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Hero &amp; About Images
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Hero Banner Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.heroImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, heroImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, heroImage: dataUrl }));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-medium text-slate-700">About Section Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.aboutImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, aboutImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, aboutImage: dataUrl }));
                      }}
                    />
                  </div>
                </div>

                {/* Gallery Images */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Gallery Cards ({(draft.galleryImages ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add, edit, or upload photos for the Campus Gallery.
                      </p>
                    </div>
                    {(draft.galleryImages ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            galleryImages: [
                              ...(prev.galleryImages ?? []),
                              {
                                src: '/src/assets/images/hostel_room_interior_1797325656389.jpg',
                                title: 'New Photo',
                                category: 'Campus',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {(draft.galleryImages ?? []).map((img, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Gallery Card #{idx + 1}
                          </span>
                          {(draft.galleryImages ?? []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  galleryImages: (prev.galleryImages ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                        <Input
                          placeholder="Photo Title"
                          value={img.title}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Category (e.g. Campus, Rooms)"
                          value={img.category}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, category: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Image URL"
                          value={img.src}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <input
                          type="file"
                          accept="image/*"
                          className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const dataUrl = await readFileAsDataUrl(file);
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: dataUrl } : item
                              ),
                            }));
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'SECTIONS' && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-[#082B59]">About Block Title</label>
                  <Input
                    className="mt-1"
                    maxLength={120}
                    value={draft.aboutTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, aboutTitle: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#082B59]">About Description</label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draft.aboutSubtitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, aboutSubtitle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#082B59] focus:border-[#082B59] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">Trust Pillar 1</label>
                    <Input
                      className="mt-1"
                      maxLength={60}
                      value={draft.missionTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, missionTitle: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">Trust Pillar 2</label>
                    <Input
                      className="mt-1"
                      maxLength={60}
                      value={draft.visionTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, visionTitle: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">Experience Number</label>
                    <Input
                      className="mt-1"
                      maxLength={12}
                      value={draft.yearsBadgeNumber}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, yearsBadgeNumber: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">Experience Label</label>
                    <Input
                      className="mt-1"
                      maxLength={60}
                      value={draft.yearsBadgeLabel}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, yearsBadgeLabel: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">Bento Section Title</label>
                  <Input
                    className="mt-1"
                    maxLength={120}
                    value={draft.bentoSectionTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, bentoSectionTitle: e.target.value }))
                    }
                  />
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <label className="text-xs font-medium text-[#082B59]">Rooms Section Title</label>
                  <Input
                    className="mt-1"
                    maxLength={120}
                    value={draft.roomsSectionTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, roomsSectionTitle: e.target.value }))
                    }
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100">
                  {[
                    { key: '1', label: 'Single Sharing Image' },
                    { key: '2', label: 'Two Sharing Image' },
                    { key: '3', label: 'Three Sharing Image' },
                    { key: '4', label: 'Four Sharing Image' },
                  ].map((item) => (
                    <div key={item.key} className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-600">
                        {item.label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={draft.roomImages?.[item.key] || ''}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              roomImages: { ...(prev.roomImages || {}), [item.key]: e.target.value },
                            }))
                          }
                          placeholder="/src/assets/images/hostel_room_interior_1797325656389.jpg"
                          className="h-9 flex-1 rounded-md border border-slate-200 px-3 text-xs"
                        />
                        <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  updateDraft((prev) => ({
                                    ...prev,
                                    roomImages: {
                                      ...(prev.roomImages || {}),
                                      [item.key]: reader.result as string,
                                    },
                                  }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-xs font-medium text-[#082B59]">
                    Rooms Section Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={draft.roomsSectionSubtitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, roomsSectionSubtitle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#082B59] focus:border-[#082B59] focus:outline-none"
                  />
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <label className="text-xs font-medium text-[#082B59]">
                    Facilities Section Title
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={120}
                    value={draft.facilitiesSectionTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, facilitiesSectionTitle: e.target.value }))
                    }
                  />
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <label className="text-xs font-medium text-[#082B59]">
                    PhonePe Gateway Heading
                  </label>
                  <Input
                    className="mt-1"
                    maxLength={140}
                    value={draft.phonePeSectionTitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, phonePeSectionTitle: e.target.value }))
                    }
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">
                      Rules Section Title
                    </label>
                    <Input
                      className="mt-1"
                      maxLength={120}
                      value={draft.rulesSectionTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, rulesSectionTitle: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#082B59]">
                      Contact Card Heading
                    </label>
                    <Input
                      className="mt-1"
                      maxLength={80}
                      value={draft.contactCardTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, contactCardTitle: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#082B59]">Footer Tagline</label>
                  <Input
                    className="mt-1"
                    maxLength={160}
                    value={draft.footerTagline}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, footerTagline: e.target.value }))
                    }
                  />
                </div>

                {/* Facility Cards */}
                <div className="mt-6 border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Facility Cards ({(draft.facilityCards ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Edit everyday amenity cards shown in the Facilities section.
                      </p>
                    </div>
                    {(draft.facilityCards ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            facilityCards: [
                              ...(prev.facilityCards ?? []),
                              { label: 'New Facility' },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(draft.facilityCards ?? []).map((fac, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          maxLength={80}
                          value={fac.label}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              facilityCards: (prev.facilityCards ?? []).map((item, i) =>
                                i === idx ? { label: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        {(draft.facilityCards ?? []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                facilityCards: (prev.facilityCards ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-2 text-red-600 hover:text-red-700"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'IMAGES' && (
              <div className="space-y-5">
                {/* Hero & About Images */}
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Hero &amp; About Images
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Hero Banner Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.heroImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, heroImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, heroImage: dataUrl }));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-medium text-slate-700">About Section Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.aboutImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, aboutImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, aboutImage: dataUrl }));
                      }}
                    />
                  </div>
                </div>

                {/* Gallery Images */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Gallery Cards ({(draft.galleryImages ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add, edit, or upload photos for the Campus Gallery.
                      </p>
                    </div>
                    {(draft.galleryImages ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            galleryImages: [
                              ...(prev.galleryImages ?? []),
                              {
                                src: '/src/assets/images/hostel_room_interior_1797325656389.jpg',
                                title: 'New Photo',
                                category: 'Campus',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {(draft.galleryImages ?? []).map((img, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Gallery Card #{idx + 1}
                          </span>
                          {(draft.galleryImages ?? []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  galleryImages: (prev.galleryImages ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                        <Input
                          placeholder="Photo Title"
                          value={img.title}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Category (e.g. Campus, Rooms)"
                          value={img.category}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, category: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Image URL"
                          value={img.src}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <input
                          type="file"
                          accept="image/*"
                          className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const dataUrl = await readFileAsDataUrl(file);
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: dataUrl } : item
                              ),
                            }));
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'HIGHLIGHTS' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#082B59]">
                      Feature Bento Cards (Max 4)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Shown inside the highlights row or bento feature grid.
                    </p>
                  </div>
                  {draft.highlights.length < 4 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          highlights: [
                            ...prev.highlights,
                            {
                              title: 'New Hostel Highlight',
                              description: 'Describe a key facility or location advantage.',
                            },
                          ],
                        }))
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Card
                    </Button>
                  )}
                </div>

                <div className="space-y-3">
                  {draft.highlights.map((hl, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#E5EAF2] bg-slate-50/50 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500 tabular-nums">
                          Highlight #{idx + 1}
                        </span>
                        {draft.highlights.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                highlights: prev.highlights.filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                      <Input
                        maxLength={60}
                        placeholder="Highlight title"
                        value={hl.title}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            highlights: prev.highlights.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            ),
                          }))
                        }
                      />
                      <Input
                        maxLength={160}
                        placeholder="Short description"
                        value={hl.description}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            highlights: prev.highlights.map((item, i) =>
                              i === idx ? { ...item, description: e.target.value } : item
                            ),
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                {/* Facility Cards */}
                <div className="mt-6 border-t border-slate-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Facility Cards ({(draft.facilityCards ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Edit everyday amenity cards shown in the Facilities section.
                      </p>
                    </div>
                    {(draft.facilityCards ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            facilityCards: [
                              ...(prev.facilityCards ?? []),
                              { label: 'New Facility' },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {(draft.facilityCards ?? []).map((fac, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          maxLength={80}
                          value={fac.label}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              facilityCards: (prev.facilityCards ?? []).map((item, i) =>
                                i === idx ? { label: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        {(draft.facilityCards ?? []).length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                facilityCards: (prev.facilityCards ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="p-2 text-red-600 hover:text-red-700"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'IMAGES' && (
              <div className="space-y-5">
                {/* Hero & About Images */}
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Hero &amp; About Images
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Hero Banner Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.heroImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, heroImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, heroImage: dataUrl }));
                      }}
                    />
                  </div>
                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-medium text-slate-700">About Section Image</label>
                    <Input
                      placeholder="Image URL or upload below"
                      value={draft.aboutImage ?? ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, aboutImage: e.target.value }))
                      }
                    />
                    <input
                      type="file"
                      accept="image/*"
                      className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await readFileAsDataUrl(file);
                        updateDraft((prev) => ({ ...prev, aboutImage: dataUrl }));
                      }}
                    />
                  </div>
                </div>

                {/* Gallery Images */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Gallery Cards ({(draft.galleryImages ?? []).length}/20)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Add, edit, or upload photos for the Campus Gallery.
                      </p>
                    </div>
                    {(draft.galleryImages ?? []).length < 20 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            galleryImages: [
                              ...(prev.galleryImages ?? []),
                              {
                                src: '/src/assets/images/hostel_room_interior_1797325656389.jpg',
                                title: 'New Photo',
                                category: 'Campus',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                  <div className="space-y-3">
                    {(draft.galleryImages ?? []).map((img, idx) => (
                      <div
                        key={idx}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Gallery Card #{idx + 1}
                          </span>
                          {(draft.galleryImages ?? []).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  galleryImages: (prev.galleryImages ?? []).filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </button>
                          )}
                        </div>
                        <Input
                          placeholder="Photo Title"
                          value={img.title}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Category (e.g. Campus, Rooms)"
                          value={img.category}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, category: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <Input
                          placeholder="Image URL"
                          value={img.src}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <input
                          type="file"
                          accept="image/*"
                          className="block w-full text-xs text-slate-500 file:mr-2 file:rounded file:border-0 file:bg-[#082B59] file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const dataUrl = await readFileAsDataUrl(file);
                            updateDraft((prev) => ({
                              ...prev,
                              galleryImages: (prev.galleryImages ?? []).map((item, i) =>
                                i === idx ? { ...item, src: dataUrl } : item
                              ),
                            }));
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Live Embedded Customer Site Preview */}
        <Card className="xl:col-span-7 border-[#E5EAF2] bg-white overflow-hidden">
          <CardHeader className="border-b border-[#E5EAF2] bg-slate-50/70 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-semibold text-[#082B59]">
                  Live Customer Website Preview
                </CardTitle>
                <CardDescription className="text-xs">
                  Preview updates instantly as you switch UI models, palettes, and headlines
                </CardDescription>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#E5EAF2] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewportMode('DESKTOP')}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium ${
                    viewportMode === 'DESKTOP'
                      ? 'bg-[#082B59] text-white'
                      : 'text-slate-600 hover:text-[#082B59]'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setViewportMode('MOBILE')}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium ${
                    viewportMode === 'MOBILE'
                      ? 'bg-[#082B59] text-white'
                      : 'text-slate-600 hover:text-[#082B59]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Mobile
                </button>
              </div>
            </div>
          </CardHeader>

          <div className="bg-slate-100 p-3 sm:p-4">
            <div
              className={`mx-auto max-h-[780px] overflow-y-auto rounded-lg border border-slate-300 bg-white shadow-sm transition-all ${
                viewportMode === 'MOBILE' ? 'max-w-[390px]' : 'w-full'
              }`}
            >
              <HomePage previewConfig={draft} embeddedPreview />
            </div>
          </div>
        </Card>
      </div>

      {/* Browse Ready-Made UI Templates & Models Modal */}
      {showModelsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose Customer Website UI Model"
        >
          <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-xl border border-[#E5EAF2] bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E5EAF2] px-6 py-4">
              <div>
                <h3 className="text-lg font-semibold text-[#082B59]">
                  Choose a Customer Website UI Model
                </h3>
                <p className="text-xs text-slate-500">
                  Apply a complete ready-made layout &amp; palette preset, then customize any text or toggle before publishing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModelsModal(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Close UI models gallery"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {WEBSITE_MODEL_PRESETS.map((preset) => {
                  const isCurrent =
                    draft.layoutTemplate === preset.config.layoutTemplate &&
                    draft.colorTheme === preset.config.colorTheme;
                  const pal =
                    WEBSITE_THEME_PALETTES[
                      preset.config.colorTheme ?? 'NAVY_EMERALD'
                    ];
                  return (
                    <div
                      key={preset.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                        isCurrent
                          ? 'border-[#16A36A] bg-emerald-50/30'
                          : 'border-[#E5EAF2] bg-white hover:border-slate-300'
                      }`}
                    >
                      <div>
                        {preset.config.layoutTemplate &&
                          renderLayoutSchematic(preset.config.layoutTemplate, isCurrent)}
                        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span>{preset.badge}</span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-sm"
                              style={{ backgroundColor: pal.primaryHex }}
                            />
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-sm"
                              style={{ backgroundColor: pal.accentHex }}
                            />
                          </span>
                        </div>
                        <h4 className="mt-1 text-base font-semibold text-[#082B59]">
                          {preset.name}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {preset.tagline}
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant={isCurrent ? 'emerald' : 'default'}
                        size="sm"
                        className="mt-4 w-full whitespace-nowrap"
                        onClick={() => applyModelPreset(preset)}
                      >
                        {isCurrent ? 'Selected in Editor' : 'Apply This UI Model'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
