import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  ENV_TEMPLATES,
  PHASE_ROADMAP,
  SETUP_COMMANDS,
  type EnvTemplate,
} from '../data/phase1Architecture';

export const SetupRoadmapSection: React.FC = () => {
  const [selectedEnv, setSelectedEnv] = useState<EnvTemplate['id']>('root');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeTemplate = ENV_TEMPLATES.find((t) => t.id === selectedEnv) ?? ENV_TEMPLATES[0];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="space-y-8">
      <section className="border border-slate-200 rounded-lg bg-white p-6">
        <h2 className="text-lg font-semibold text-[#0B1F3A]">Phase 1 Terminal Setup Commands</h2>
        <p className="mt-1 text-sm text-slate-600">
          Run these commands sequentially from the monorepo root to initialize packages, environment templates, and TypeScript checks.
        </p>

        <div className="mt-5 space-y-3">
          {SETUP_COMMANDS.map((item) => {
            const isCopied = copiedId === `cmd-${item.step}`;
            return (
              <div
                key={item.step}
                className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-600">
                    <span className="font-mono tabular-nums text-[#059669] mr-2">{item.step}.</span>
                    {item.title}
                  </div>
                  <pre className="mt-1.5 overflow-x-auto font-mono text-xs text-[#0B1F3A]">
                    {item.command}
                  </pre>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(`cmd-${item.step}`, item.command)}
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#059669]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border border-slate-200 rounded-lg bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0B1F3A]">Environment Configuration Templates</h3>
            <p className="mt-1 text-xs text-slate-600">
              Placeholder secrets only. Populate real values locally in ignored <span className="font-mono">.env</span> files.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1">
            {ENV_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedEnv(tpl.id)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedEnv === tpl.id
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tpl.id.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-md border border-slate-200">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <span className="font-mono font-medium text-[#0B1F3A]">{activeTemplate.filePath}</span>
            <button
              type="button"
              onClick={() => handleCopy(`env-${activeTemplate.id}`, activeTemplate.content)}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#0B1F3A] font-medium"
            >
              {copiedId === `env-${activeTemplate.id}` ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Template
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto bg-[#0B1F3A] p-4 font-mono text-xs leading-relaxed text-slate-100">
            {activeTemplate.content}
          </pre>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <h3 className="text-base font-semibold text-[#0B1F3A]">14-Phase Implementation Roadmap</h3>
          <p className="mt-1 text-xs text-slate-600">
            Execution proceeds sequentially upon user approval after each phase verification.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-5 py-3">Phase</th>
                <th className="px-5 py-3">Milestone</th>
                <th className="px-5 py-3">Planned Engineering Scope</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {PHASE_ROADMAP.map((item) => (
                <tr key={item.phase} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-5 py-3 font-mono font-semibold tabular-nums text-[#0B1F3A] whitespace-nowrap">
                    Phase {String(item.phase).padStart(2, '0')}
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                    {item.title}
                  </td>
                  <td className="px-5 py-3 text-slate-600 min-w-[280px]">{item.deliverables}</td>
                  <td
                    className={`px-5 py-3 font-medium whitespace-nowrap ${
                      item.state === 'Completed (Phase 1)'
                        ? 'text-[#059669]'
                        : item.state === 'Awaiting Approval'
                        ? 'text-[#0B1F3A]'
                        : 'text-slate-500'
                    }`}
                  >
                    {item.state}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
