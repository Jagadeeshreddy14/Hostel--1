import React, { useMemo } from 'react';
import { SCHEMA_DOMAINS } from '../data/phase1Architecture';

interface DatabaseSyncSectionProps {
  searchQuery: string;
}

export const DatabaseSyncSection: React.FC<DatabaseSyncSectionProps> = ({ searchQuery }) => {
  const filteredDomains = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SCHEMA_DOMAINS;
    return SCHEMA_DOMAINS.filter(
      (d) =>
        d.domain.toLowerCase().includes(q) ||
        d.tables.some((t) => t.toLowerCase().includes(q)) ||
        d.offlineBehavior.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#0B1F3A]">
          Multi-Tier Database & Offline Synchronization Plan
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Central PostgreSQL acts as the authoritative source of truth while Desktop SQLite and Mobile IndexedDB execute offline transactions via a durable outbox.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="text-xs font-medium text-[#059669]">Tier 1 · Cloud Authority</div>
          <h3 className="mt-1 text-base font-semibold text-[#0B1F3A]">PostgreSQL + Prisma ORM</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Enforces multi-hostel <span className="font-mono">hostel_id</span> isolation, row locks for bed allocation, and manual admin approval for uploaded payment screenshots.
          </p>
        </div>

        <div className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="text-xs font-medium text-[#059669]">Tier 2 · Windows Desktop</div>
          <h3 className="mt-1 text-base font-semibold text-[#0B1F3A]">SQLite 3 (WAL Mode)</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Embedded via <span className="font-mono">better-sqlite3</span> inside Electron main process. Supports full offline operations, local outbox queuing, and encrypted hot backups.
          </p>
        </div>

        <div className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="text-xs font-medium text-[#059669]">Tier 3 · Android Mobile PWA</div>
          <h3 className="mt-1 text-base font-semibold text-[#0B1F3A]">IndexedDB (<span className="font-mono">idb</span>)</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Stores offline room availability, resident directories, and mobile action outbox entries with automatic background retry when network connectivity returns.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-semibold text-[#0B1F3A]">Tenant-Scoped Schema Domains</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Domain</th>
                <th className="px-4 py-3">Core Tables</th>
                <th className="px-4 py-3">Isolation Key</th>
                <th className="px-4 py-3">Authoritative Store</th>
                <th className="px-4 py-3">Offline & Integrity Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredDomains.map((item) => (
                <tr key={item.domain} className="hover:bg-slate-50/80 transition-colors align-top">
                  <td className="px-4 py-3.5 text-xs font-semibold text-[#0B1F3A] whitespace-nowrap">
                    {item.domain}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700 min-w-[220px]">
                    {item.tables.join(', ')}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-[#059669] whitespace-nowrap">
                    {item.isolationKey}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                    {item.authoritativeStore}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-slate-600 min-w-[260px]">
                    {item.offlineBehavior}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
