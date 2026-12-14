import React from 'react';
import { Menu, Search } from 'lucide-react';
import type { SectionId } from '../data/phase1Architecture';

interface TopBarProps {
  activeSection: SectionId;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenMobileMenu: () => void;
  onJumpToSetup: () => void;
}

const SECTION_LABELS: Record<SectionId, string> = {
  overview: 'Architecture Overview',
  packages: 'Monorepo Packages',
  'database-sync': 'Database & Sync Engine',
  'security-rbac': 'Security & RBAC Matrix',
  'setup-roadmap': 'Setup & 14-Phase Plan',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  onJumpToSetup,
}) => {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline font-medium text-slate-500 whitespace-nowrap">
            Sri Srinivasa Boys Hostel
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="truncate font-semibold text-[#0B1F3A]">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="relative hidden md:block w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter packages, tables, roles..."
            aria-label="Filter Phase 1 architecture items"
            className="h-10 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#059669] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={onJumpToSetup}
          className="inline-flex h-10 items-center rounded-md bg-[#059669] px-4 text-sm font-medium text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
        >
          Setup Commands
        </button>
      </div>
    </header>
  );
};
