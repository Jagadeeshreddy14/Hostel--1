import React from 'react';
import {
  Building2,
  Database,
  FolderTree,
  Layers,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { HOSTEL_BLUEPRINT, type SectionId } from '../data/phase1Architecture';

interface SidebarProps {
  activeSection: SectionId;
  onSelectSection: (section: SectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Architecture Overview', icon: Layers },
  { id: 'packages', label: 'Monorepo Packages', icon: FolderTree },
  { id: 'database-sync', label: 'Database & Sync Engine', icon: Database },
  { id: 'security-rbac', label: 'Security & RBAC Matrix', icon: ShieldCheck },
  { id: 'setup-roadmap', label: 'Setup & 14-Phase Plan', icon: Terminal },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (id: SectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] shrink-0 flex-col border-r border-slate-200 bg-white text-slate-700 transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#059669] text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight text-white">
              Sri Srinivasa HMS
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-4">
          <p className="text-xs font-medium text-emerald-400">Phase 1 · Architecture & Setup</p>
          <p className="mt-1 text-sm font-semibold text-white">{HOSTEL_BLUEPRINT.businessName}</p>
          <p className="mt-0.5 text-xs text-slate-300">
            {HOSTEL_BLUEPRINT.location} · {HOSTEL_BLUEPRINT.initialCapacity} Beds
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Phase 1 Architecture Sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-5 py-4 text-xs text-slate-300">
          <p className="font-medium text-white">Approval Gate Active</p>
          <p className="mt-1 leading-relaxed text-slate-400">
            Review Phase 1 architecture, packages, and setup steps before proceeding to Phase 2.
          </p>
        </div>
            <div className="mt-auto p-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <div className="text-xs font-semibold text-slate-800">Need Help?</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Contact support for any assistance.
                </p>
                <a
                  href="/home#contact"
                  className="mt-2.5 inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Contact Support
                </a>
              </div>
            </div>
      </aside>
    </>
  );
};
