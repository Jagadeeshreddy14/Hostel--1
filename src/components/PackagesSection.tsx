import React, { useMemo, useState } from 'react';
import { WORKSPACE_NODES, type WorkspaceNode } from '../data/phase1Architecture';

interface PackagesSectionProps {
  searchQuery: string;
}

type FilterCategory = 'ALL' | WorkspaceNode['category'];

export const PackagesSection: React.FC<PackagesSectionProps> = ({ searchQuery }) => {
  const [category, setCategory] = useState<FilterCategory>('ALL');

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORKSPACE_NODES.filter((node) => {
      const matchesCategory = category === 'ALL' || node.category === category;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        node.path.toLowerCase().includes(q) ||
        node.packageName.toLowerCase().includes(q) ||
        node.purpose.toLowerCase().includes(q) ||
        node.runtime.toLowerCase().includes(q)
      );
    });
  }, [category, searchQuery]);

  const tabs: Array<{ id: FilterCategory; label: string }> = [
    { id: 'ALL', label: 'All Workspaces' },
    { id: 'Application', label: 'Applications' },
    { id: 'Shared Package', label: 'Shared Packages' },
    { id: 'Documentation', label: 'Documentation' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0B1F3A]">Monorepo Directory & Package Manifests</h2>
          <p className="mt-1 text-sm text-slate-600">
            Modular npm/bun workspace architecture separating desktop, mobile PWA, cloud API, and shared TypeScript packages.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === tab.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Workspace Path</th>
                <th className="px-4 py-3">Package / Artifact</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Runtime Stack</th>
                <th className="px-4 py-3">Primary Responsibility</th>
                <th className="px-4 py-3">Build Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredNodes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No monorepo workspaces match your current filter.
                  </td>
                </tr>
              ) : (
                filteredNodes.map((node) => (
                  <tr key={node.path} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#0B1F3A] whitespace-nowrap">
                      /{node.path}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#059669] whitespace-nowrap">
                      {node.packageName}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {node.category}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {node.runtime}
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-slate-600 min-w-[260px]">
                      <div>{node.purpose}</div>
                      {node.keyDependencies.length > 0 && (
                        <div className="mt-1 font-mono text-[11px] text-slate-500">
                          Deps: {node.keyDependencies.join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {node.buildTarget}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
