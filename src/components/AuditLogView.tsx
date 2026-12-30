import { useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { api } from '../api';
import type { AuditEntry } from '../types';

const ACTION_FILTERS = [
  { id: 'all', label: 'All Actions' },
  { id: 'asset.approved', label: 'Approvals' },
  { id: 'asset.edited', label: 'Edits' },
  { id: 'campaign.launched', label: 'Launches' },
  { id: 'access.denied', label: 'Access Denied' },
];

export function AuditLogView() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAuditLogs({
        action: filter === 'all' ? undefined : filter,
        q: search.trim() || undefined,
      });
      setEntries(res.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [filter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Audit Log
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Immutable record of every approval, edit, regeneration, launch, and denied access attempt.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[12px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#E2E8F0]/60 p-1">
          {ACTION_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                filter === item.id
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="relative w-full sm:w-64"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by user or summary…"
            className="w-full rounded-md border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-[13px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
        </form>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        {loading ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">
            Loading audit entries…
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">
            No matching audit entries found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F7F8FA] text-[12px] text-[#64748B]">
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {entries.map((entry) => (
                  <tr key={entry.id} className="align-top hover:bg-[#F7F8FA]/60">
                    <td className="px-4 py-3 font-mono text-[12px] text-[#475569] tabular-nums whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#0F172A]">
                        {entry.userName}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {entry.userEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] whitespace-nowrap">
                      <span
                        className={
                          entry.action === 'access.denied'
                            ? 'font-semibold text-[#B91C1C]'
                            : entry.action === 'campaign.launched' ||
                                entry.action === 'asset.approved' ||
                                entry.action === 'plan.approved'
                              ? 'font-medium text-[#15803D]'
                              : 'text-[#334155]'
                        }
                      >
                        {entry.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#334155]">
                      <div>{entry.summary}</div>
                      {entry.campaignTitle && (
                        <div className="mt-0.5 text-[11px] text-[#64748B]">
                          Campaign: {entry.campaignTitle}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
