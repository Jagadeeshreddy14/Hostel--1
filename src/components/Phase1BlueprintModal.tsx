import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { OverviewSection } from '../components/OverviewSection';
import { PackagesSection } from '../components/PackagesSection';
import { DatabaseSyncSection } from '../components/DatabaseSyncSection';
import { SecurityRbacSection } from '../components/SecurityRbacSection';
import { SetupRoadmapSection } from '../components/SetupRoadmapSection';
import type { SectionId } from '../data/phase1Architecture';
import { Button } from './ui/button';

export const Phase1BlueprintModal: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [tab, setTab] = useState<SectionId>('overview');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
          <span className="text-sm font-semibold text-[#0B1F3A]">
            Phase 1 Architecture &amp; Monorepo Blueprint
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
          {(
            [
              ['overview', 'Overview'],
              ['packages', 'Packages'],
              ['database-sync', 'DB & Sync'],
              ['security-rbac', 'Security & RBAC'],
              ['setup-roadmap', 'Setup & Plan'],
            ] as Array<[SectionId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded px-3 py-1 text-xs font-medium ${
                tab === id ? 'bg-[#0B1F3A] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        {tab === 'overview' && <OverviewSection />}
        {tab === 'packages' && <PackagesSection searchQuery="" />}
        {tab === 'database-sync' && <DatabaseSyncSection searchQuery="" />}
        {tab === 'security-rbac' && <SecurityRbacSection searchQuery="" />}
        {tab === 'setup-roadmap' && <SetupRoadmapSection />}
      </main>
    </div>
  );
};
