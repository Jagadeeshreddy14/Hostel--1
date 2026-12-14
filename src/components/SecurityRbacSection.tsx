import React, { useMemo, useState } from 'react';
import { ROLE_PERMISSION_MATRIX } from '../data/phase1Architecture';

interface SecurityRbacSectionProps {
  searchQuery: string;
}

const SECURITY_CONTROLS = [
  {
    title: 'Authentication & Refresh Token Rotation',
    detail: 'Short-lived 15m JWT access tokens in memory paired with 7-day rotated refresh tokens bound to registered device IDs and password hashes using bcrypt.',
  },
  {
    title: 'Encrypted Aadhaar & Document Storage',
    detail: 'Profile photos, Aadhaar front/back scans, and payment screenshots are encrypted at rest with AES-256-GCM and streamed only via role-checked API routes.',
  },
  {
    title: 'Electron IPC Boundary Hardening',
    detail: 'Desktop renderer runs with nodeIntegration disabled and contextIsolation enabled; SQLite and local backup paths reside strictly in the main process.',
  },
  {
    title: 'Non-Destructive Resident Archival & Audit Logs',
    detail: 'Vacated residents retain complete financial and bed history via status flags; sensitive edits write immutable audit log records per hostel tenant.',
  },
];

export const SecurityRbacSection: React.FC<SecurityRbacSectionProps> = ({ searchQuery }) => {
  const [highlightRole, setHighlightRole] = useState<string>('all');

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ROLE_PERMISSION_MATRIX;
    return ROLE_PERMISSION_MATRIX.filter((r) => r.module.toLowerCase().includes(q));
  }, [searchQuery]);

  const roleColumns = [
    { key: 'superAdmin', label: 'Super Admin' },
    { key: 'hostelAdmin', label: 'Hostel Admin' },
    { key: 'manager', label: 'Manager' },
    { key: 'accountant', label: 'Accountant' },
    { key: 'receptionist', label: 'Receptionist' },
    { key: 'warden', label: 'Warden' },
    { key: 'resident', label: 'Resident' },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#0B1F3A]">
            7-Role Access Matrix & Security Architecture
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Hostel-isolated RBAC permissions enforced server-side on every endpoint and cached safely for offline workflows.
          </p>
        </div>

        <select
          aria-label="Highlight user role column"
          value={highlightRole}
          onChange={(e) => setHighlightRole(e.target.value)}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#059669] focus:outline-none"
        >
          <option value="all">Show All Roles</option>
          {roleColumns.map((col) => (
            <option key={col.key} value={col.key}>
              Focus: {col.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <th className="px-4 py-3">Module / Capability</th>
                {roleColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3 py-3 whitespace-nowrap ${
                      highlightRole === col.key ? 'bg-[#0B1F3A] text-white' : ''
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.map((row) => (
                <tr key={row.module} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-medium text-[#0B1F3A] whitespace-nowrap">
                    {row.module}
                  </td>
                  {roleColumns.map((col) => {
                    const value = row[col.key];
                    const isFocused = highlightRole === col.key;
                    const textStyle =
                      value === 'None'
                        ? 'text-slate-400'
                        : value === 'Full'
                        ? 'font-semibold text-[#059669]'
                        : 'text-slate-700';

                    return (
                      <td
                        key={col.key}
                        className={`px-3 py-3 whitespace-nowrap ${textStyle} ${
                          isFocused ? 'bg-emerald-50/50' : ''
                        }`}
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SECURITY_CONTROLS.map((ctrl) => (
          <div key={ctrl.title} className="border border-slate-200 rounded-lg bg-white p-5">
            <h3 className="text-sm font-semibold text-[#0B1F3A]">{ctrl.title}</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">{ctrl.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
