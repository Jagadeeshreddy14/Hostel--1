import React from 'react';
import { Monitor, Server, Smartphone, ArrowRightLeft } from 'lucide-react';
import { HOSTEL_BLUEPRINT, WORKSPACE_NODES } from '../data/phase1Architecture';

export const OverviewSection: React.FC = () => {
  const appsCount = WORKSPACE_NODES.filter((n) => n.category === 'Application').length;
  const packagesCount = WORKSPACE_NODES.filter((n) => n.category === 'Shared Package').length;
  const docsCount = WORKSPACE_NODES.filter((n) => n.category === 'Documentation').length;

  return (
    <div className="space-y-8">
      <section className="border border-slate-200 rounded-lg bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#059669]">
              Phase 1 Deliverable · Project Architecture & Monorepo Setup
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0B1F3A] text-balance">
              Commercial Hostel Management Architecture for {HOSTEL_BLUEPRINT.businessName}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Multi-platform monorepo structured for Windows Desktop (.exe), installable Android Mobile PWA, and Central SaaS Cloud REST API with strict hostel-level tenant isolation and transactional offline synchronization.
            </p>
          </div>
          <div className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <div className="font-semibold text-[#0B1F3A]">Tenant Baseline</div>
            <div className="mt-1 font-mono tabular-nums text-slate-600">
              Code: {HOSTEL_BLUEPRINT.tenantCode}
            </div>
            <div className="mt-0.5 tabular-nums text-slate-600">
              Location: {HOSTEL_BLUEPRINT.location}
            </div>
            <div className="mt-0.5 tabular-nums text-slate-600">
              Initial Capacity: {HOSTEL_BLUEPRINT.initialCapacity} Beds
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-slate-200 rounded-md p-4 bg-white">
            <div className="text-xs text-slate-500">Target Applications</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#0B1F3A]">{appsCount}</div>
            <div className="mt-1 text-xs text-slate-600">Desktop · Mobile PWA · Cloud API</div>
          </div>
          <div className="border border-slate-200 rounded-md p-4 bg-white">
            <div className="text-xs text-slate-500">Shared Monorepo Packages</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#0B1F3A]">{packagesCount}</div>
            <div className="mt-1 text-xs text-slate-600">Shared · DB · Validation · Sync · UI</div>
          </div>
          <div className="border border-slate-200 rounded-md p-4 bg-white">
            <div className="text-xs text-slate-500">Technical Blueprints</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#0B1F3A]">{docsCount}</div>
            <div className="mt-1 text-xs text-slate-600">Architecture · DB · API · Testing</div>
          </div>
          <div className="border border-slate-200 rounded-md p-4 bg-white">
            <div className="text-xs text-slate-500">Authorized User Roles</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#059669]">7</div>
            <div className="mt-1 text-xs text-slate-600">Hostel-isolated RBAC hierarchy</div>
          </div>
        </div>
      </section>

      <section className="border border-slate-200 rounded-lg bg-white p-6">
        <div className="mb-5">
          <h3 className="text-base font-semibold text-[#0B1F3A]">
            Hybrid Offline-First & Multi-Device Topology
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Multiple Windows laptops and Android phones queue mutations locally with idempotency keys and reconcile against the central PostgreSQL authority.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="border border-slate-200 rounded-md p-5 bg-white">
            <div className="flex items-center gap-2.5 text-[#0B1F3A]">
              <Monitor className="h-5 w-5 text-[#059669]" />
              <span className="font-semibold text-sm">Windows Desktop (.exe)</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Electron main process isolates SQLite (WAL mode) and AES-256-GCM local backups. Renderer runs React + TypeScript over a strict context-isolated IPC bridge.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono text-slate-700">
              apps/desktop · better-sqlite3
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-5 bg-[#0B1F3A] text-white">
            <div className="flex items-center gap-2.5">
              <Server className="h-5 w-5 text-emerald-400" />
              <span className="font-semibold text-sm">Central SaaS Cloud Server</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Node.js + Express + Prisma + PostgreSQL enforces row locks on bed allocation, verifies payment screenshots manually, and prevents duplicate sync commits.
            </p>
            <div className="mt-4 pt-3 border-t border-white/10 text-xs font-mono text-emerald-300">
              apps/api · PostgreSQL Authority
            </div>
          </div>

          <div className="border border-slate-200 rounded-md p-5 bg-white">
            <div className="flex items-center gap-2.5 text-[#0B1F3A]">
              <Smartphone className="h-5 w-5 text-[#059669]" />
              <span className="font-semibold text-sm">Android Mobile PWA</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Installable standalone web app backed by Workbox service worker caching and IndexedDB outbox storage for wardens, managers, and residents.
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono text-slate-700">
              apps/mobile · IndexedDB (idb)
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-medium text-[#0B1F3A]">
            <ArrowRightLeft className="h-4 w-4 text-[#059669] shrink-0" />
            <span>Sync Guarantee</span>
          </div>
          <span className="text-slate-600">
            Transactional Outbox + Idempotency-Key + Version Check — conflicting edits enter review, never silent overwrite.
          </span>
        </div>
      </section>
    </div>
  );
};
