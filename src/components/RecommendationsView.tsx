import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import type {
  AppConfig,
  Campaign,
  CampaignRecommendation,
  GeneratorProvider,
} from '../types';

interface RecommendationsViewProps {
  campaign: Campaign;
  config: AppConfig;
  provider: GeneratorProvider;
  onChangeProvider: (p: GeneratorProvider) => void;
  saving: boolean;
  onRegeneratePlan: () => Promise<void>;
  onSaveRecommendations: (
    recs: Array<Pick<CampaignRecommendation, 'id' | 'selected' | 'budget' | 'cpr'>>
  ) => Promise<void>;
  onApprovePlan: () => Promise<void>;
  onGenerateDrafts: () => Promise<void>;
  onOpenDrafts: () => void;
}

function calcEst(rec: CampaignRecommendation): number {
  const safeBudget = Number.isFinite(rec.budget) && rec.budget > 0 ? rec.budget : 0;
  const safeCpr = rec.cpr > 0 ? rec.cpr : 1;
  if (rec.isPaid) {
    return Math.floor(safeBudget / safeCpr);
  }
  return rec.baselineRegistrations + Math.floor(safeBudget / safeCpr);
}

export function RecommendationsView({
  campaign,
  config,
  provider,
  onChangeProvider,
  saving,
  onRegeneratePlan,
  onSaveRecommendations,
  onApprovePlan,
  onGenerateDrafts,
  onOpenDrafts,
}: RecommendationsViewProps) {
  const [rows, setRows] = useState<CampaignRecommendation[]>(
    campaign.recommendations
  );
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setRows(campaign.recommendations);
    setDirty(false);
  }, [campaign.id, campaign.updatedAt]);

  const isLaunched = campaign.status === 'launched';
  const selectedRows = rows.filter((r) => r.selected);
  const selectedPaidBudget = selectedRows
    .filter((r) => r.isPaid)
    .reduce((sum, r) => sum + r.budget, 0);
  const selectedTotalBudget = selectedRows.reduce((sum, r) => sum + r.budget, 0);
  const selectedEstimatedRegs = selectedRows.reduce(
    (sum, r) => sum + calcEst(r),
    0
  );
  const goalPct =
    campaign.brief.registrationGoal > 0
      ? Math.min(
          100,
          Math.round((selectedEstimatedRegs / campaign.brief.registrationGoal) * 100)
        )
      : 0;
  const overBudget = selectedPaidBudget > campaign.brief.paidBudget;
  const meetsGoal = selectedEstimatedRegs >= campaign.brief.registrationGoal;

  function toggleRow(id: string) {
    if (isLaunched) return;
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r))
    );
    setDirty(true);
  }

  function updateBudget(id: string, value: number) {
    if (isLaunched) return;
    const clean = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
    setRows((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              budget: clean,
              estimatedRegistrations: calcEst({ ...r, budget: clean }),
            }
          : r
      )
    );
    setDirty(true);
  }

  async function handleSave() {
    await onSaveRecommendations(
      rows.map((r) => ({
        id: r.id,
        selected: r.selected,
        budget: r.budget,
        cpr: r.cpr,
      }))
    );
    setDirty(false);
  }

  async function handleApproveClick() {
    if (dirty) {
      await handleSave();
    }
    await onApprovePlan();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Campaign Recommendations
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Select channels, adjust budgets, and approve the media plan for{' '}
            <span className="font-medium text-[#0F172A]">{campaign.brief.title}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="plan-provider" className="sr-only">
            Generator provider
          </label>
          <select
            id="plan-provider"
            disabled={isLaunched}
            value={provider}
            onChange={(e) => onChangeProvider(e.target.value as GeneratorProvider)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-[12px] font-medium text-[#0F172A] disabled:bg-[#F1F5F9]"
          >
            {config.providers.providers.map((p) => (
              <option key={p.id} value={p.id} disabled={!p.available}>
                {p.label}
              </option>
            ))}
          </select>

          {!isLaunched && (
            <button
              type="button"
              disabled={saving}
              onClick={onRegeneratePlan}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-[12px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate Options
            </button>
          )}
        </div>
      </div>

      {/* Selected total vs. goal & budget summary strip */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#E2E8F0] bg-white p-5 sm:grid-cols-4">
        <div>
          <div className="text-[12px] text-[#64748B]">Selected Channels</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#0F172A] tabular-nums">
            {selectedRows.length} / {rows.length}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B]">
            {campaign.planApprovedAt
              ? `Approved by ${campaign.planApprovedBy}`
              : 'Pending plan approval'}
          </div>
        </div>

        <div>
          <div className="text-[12px] text-[#64748B]">Selected Paid Spend</div>
          <div
            className={`mt-1 font-mono text-[22px] font-semibold tabular-nums ${
              overBudget ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            ${selectedPaidBudget.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
            of ${campaign.brief.paidBudget.toLocaleString()} paid cap
            {overBudget ? ' · over cap' : ''}
          </div>
        </div>

        <div>
          <div className="text-[12px] text-[#64748B]">Est. Registrations</div>
          <div
            className={`mt-1 font-mono text-[22px] font-semibold tabular-nums ${
              meetsGoal ? 'text-[#15803D]' : 'text-[#0F172A]'
            }`}
          >
            {selectedEstimatedRegs}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
            Goal: {campaign.brief.registrationGoal} ({goalPct}%)
          </div>
        </div>

        <div className="flex flex-col justify-center">
          <div className="flex items-center justify-between text-[12px] text-[#475569] tabular-nums">
            <span>Progress to goal</span>
            <span className="font-mono font-medium">
              {selectedEstimatedRegs} / {campaign.brief.registrationGoal}
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-transform ${
                meetsGoal ? 'bg-[#15803D]' : 'bg-[#1E3A5F]'
              }`}
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-[#64748B] tabular-nums">
            Total allocated (incl. non-paid): ${selectedTotalBudget.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Recommendations table */}
      <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        {rows.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-[14px] text-[#475569]">
              No recommendations generated yet for this brief.
            </p>
            <button
              type="button"
              onClick={onRegeneratePlan}
              disabled={saving}
              className="mt-4 rounded-md bg-[#1E3A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#162B47]"
            >
              Generate 6 Options
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F7F8FA] text-[12px] text-[#64748B]">
                  <th className="w-12 px-4 py-3 font-medium">Pick</th>
                  <th className="px-4 py-3 font-medium">Channel &amp; Audience</th>
                  <th className="px-4 py-3 font-medium">Why This Channel</th>
                  <th className="w-32 px-4 py-3 text-right font-medium">CPR</th>
                  <th className="w-36 px-4 py-3 text-right font-medium">Budget ($)</th>
                  <th className="w-28 px-4 py-3 text-right font-medium">Est. Regs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rows.map((rec) => {
                  const est = calcEst(rec);
                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        rec.selected ? 'bg-white' : 'bg-[#F7F8FA]/70 opacity-75'
                      }`}
                    >
                      <td className="px-4 py-4 align-top">
                        <input
                          type="checkbox"
                          checked={rec.selected}
                          disabled={isLaunched}
                          onChange={() => toggleRow(rec.id)}
                          aria-label={`Select ${rec.channelLabel}`}
                          className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E3A5F] focus:ring-[#1E3A5F]"
                        />
                      </td>
                      <td className="px-4 py-4 align-top">
                        <div className="font-medium text-[#0F172A]">
                          {rec.channelLabel}
                        </div>
                        <div className="mt-1 text-[12px] text-[#64748B]">
                          {rec.isPaid ? 'Paid channel' : `Organic/CRM · +${rec.baselineRegistrations} base`}
                        </div>
                        <div className="mt-1.5 text-[12px] leading-snug text-[#475569]">
                          {rec.audience}
                        </div>
                      </td>
                      <td className="max-w-sm px-4 py-4 align-top text-[13px] leading-relaxed text-[#475569]">
                        {rec.reason}
                      </td>
                      <td className="px-4 py-4 align-top text-right font-mono text-[13px] text-[#334155] tabular-nums">
                        ${rec.cpr}
                      </td>
                      <td className="px-4 py-4 align-top text-right">
                        <label htmlFor={`budget-${rec.id}`} className="sr-only">
                          Budget for {rec.channelLabel}
                        </label>
                        <input
                          id={`budget-${rec.id}`}
                          type="number"
                          min={0}
                          step={50}
                          disabled={isLaunched}
                          value={rec.budget}
                          onChange={(e) =>
                            updateBudget(rec.id, Number(e.target.value))
                          }
                          className="w-28 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-right font-mono text-[13px] tabular-nums text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
                        />
                      </td>
                      <td className="px-4 py-4 align-top text-right font-mono text-[14px] font-semibold text-[#0F172A] tabular-nums">
                        {est}
                        <div className="font-sans text-[11px] font-normal text-[#64748B]">
                          {rec.isPaid
                            ? `${rec.budget} ÷ ${rec.cpr}`
                            : `${rec.baselineRegistrations} + ${Math.floor(rec.budget / rec.cpr)}`}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
        <div className="text-[13px] text-[#475569]">
          {dirty ? (
            <span className="font-medium text-[#B45309]">
              Unsaved edits — save or approve to lock your updated channel selections.
            </span>
          ) : campaign.planApprovedAt ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
              <CheckCircle2 className="h-4 w-4" />
              Plan approved by {campaign.planApprovedBy}
            </span>
          ) : (
            <span>Select your channel mix and approve the plan to generate drafts.</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {dirty && !isLaunched && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 whitespace-nowrap"
            >
              Save Adjustments
            </button>
          )}

          {!isLaunched && (!campaign.planApprovedAt || dirty) && (
            <button
              type="button"
              onClick={handleApproveClick}
              disabled={saving || selectedRows.length === 0}
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50 whitespace-nowrap"
            >
              Approve Plan
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {campaign.planApprovedAt && !dirty && campaign.assets.length === 0 && !isLaunched && (
            <button
              type="button"
              onClick={onGenerateDrafts}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Generating Drafts…' : 'Generate Draft Assets'}
              <ArrowRight className="h-4 w-4" />
            </button>
          )}

          {campaign.assets.length > 0 && (
            <button
              type="button"
              onClick={onOpenDrafts}
              className="inline-flex items-center gap-2 rounded-md border border-[#1E3A5F] bg-white px-4 py-2 text-[13px] font-medium text-[#1E3A5F] hover:bg-[#EEF3F8] whitespace-nowrap"
            >
              Open Drafts ({campaign.assets.length})
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
