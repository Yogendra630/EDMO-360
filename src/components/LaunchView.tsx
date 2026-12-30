import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Rocket,
  X,
} from 'lucide-react';
import type { Campaign, LaunchReadiness } from '../types';

interface LaunchViewProps {
  campaign: Campaign;
  readiness: LaunchReadiness;
  saving: boolean;
  onConfirmLaunch: () => Promise<void>;
  onOpenDrafts: () => void;
}

export function LaunchView({
  campaign,
  readiness,
  saving,
  onConfirmLaunch,
  onOpenDrafts,
}: LaunchViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const selectedChannels = campaign.recommendations.filter((r) => r.selected);
  const totalBudget = selectedChannels.reduce((sum, r) => sum + r.budget, 0);
  const totalEstRegs = selectedChannels.reduce(
    (sum, r) => sum + r.estimatedRegistrations,
    0
  );

  async function handleLaunchConfirmed() {
    await onConfirmLaunch();
    setConfirmOpen(false);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-in">
      <div className="border-b border-[#E2E8F0] pb-5">
        <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A]">
          {campaign.status === 'launched'
            ? 'Campaign Launched (Simulated)'
            : 'Pre-Launch Gate & Confirmation'}
        </h1>
        <p className="mt-1 text-[14px] text-[#475569]">
          {campaign.status === 'launched'
            ? `Live since ${new Date(campaign.launch?.launchedAt ?? '').toLocaleString()} · Approved and launched by ${campaign.launch?.launchedBy}.`
            : 'Campaigns can only launch once every selected ad, the landing page, and the registration form are approved and pass compliance checks.'}
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#E2E8F0] bg-white p-5 sm:grid-cols-3">
        <div>
          <div className="text-[12px] text-[#64748B]">Asset Approvals</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#0F172A] tabular-nums">
            {campaign.assets.filter((a) => a.status === 'approved').length} /{' '}
            {campaign.assets.length}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B]">
            {readiness.blockedAssets === 0
              ? 'All checks passing'
              : `${readiness.blockedAssets} asset(s) blocked`}
          </div>
        </div>

        <div>
          <div className="text-[12px] text-[#64748B]">Committed Budget</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#0F172A] tabular-nums">
            ${(campaign.launch?.totalBudget ?? totalBudget).toLocaleString()}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B]">
            {selectedChannels.length} selected channel(s)
          </div>
        </div>

        <div>
          <div className="text-[12px] text-[#64748B]">Est. Registrations</div>
          <div className="mt-1 font-mono text-[22px] font-semibold text-[#0F172A] tabular-nums">
            {campaign.launch?.totalEstimatedRegistrations ?? totalEstRegs}
          </div>
          <div className="mt-0.5 text-[12px] text-[#64748B]">
            Goal: {campaign.brief.registrationGoal}
          </div>
        </div>
      </div>

      {/* Post-launch manifest */}
      {campaign.status === 'launched' && campaign.launch ? (
        <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] bg-[#F0FDF4] px-5 py-3.5 flex items-center gap-2 text-[13px] font-medium text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            All {campaign.launch.items.length} campaign assets are live in simulated production.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F7F8FA] text-[12px] text-[#64748B]">
                  <th className="px-4 py-3 font-medium">Asset</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Campaign ID</th>
                  <th className="px-4 py-3 font-medium text-right">Budget</th>
                  <th className="px-4 py-3 font-medium">Simulated Live URL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {campaign.launch.items.map((item) => (
                  <tr key={item.assetId} className="text-[#334155]">
                    <td className="px-4 py-3 font-medium text-[#0F172A]">
                      {item.name}
                    </td>
                    <td className="px-4 py-3">{item.channelLabel}</td>
                    <td className="px-4 py-3 font-mono text-[12px] tabular-nums">
                      {item.externalId}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[12px] tabular-nums">
                      {item.budget > 0 ? `$${item.budget.toLocaleString()}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#1E3A5F]">
                      <span className="inline-flex items-center gap-1 break-all">
                        {item.liveUrl}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Pre-launch blockers */}
          {!readiness.ready && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#B91C1C]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Launch is currently blocked
              </div>
              <ul className="list-disc space-y-1 pl-6 text-[13px] text-[#991B1B]">
                {readiness.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenDrafts}
                  className="rounded-md border border-[#DC2626] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                >
                  Return to Drafts Review
                </button>
              </div>
            </div>
          )}

          {/* Asset readiness checklist table */}
          <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7F8FA] text-[12px] text-[#64748B]">
                    <th className="px-4 py-3 font-medium">Asset</th>
                    <th className="px-4 py-3 font-medium">Approval Status</th>
                    <th className="px-4 py-3 font-medium">Compliance Checks</th>
                    <th className="px-4 py-3 font-medium">Approved By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {campaign.assets.map((asset) => (
                    <tr key={asset.id}>
                      <td className="px-4 py-3 font-medium text-[#0F172A]">
                        {asset.name}
                      </td>
                      <td className="px-4 py-3">
                        {asset.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approved
                          </span>
                        ) : (
                          <span className="font-medium text-[#B45309]">
                            Pending approval
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {asset.violations.length === 0 ? (
                          <span className="text-[#15803D]">Passed</span>
                        ) : (
                          <span className="font-medium text-[#B91C1C]">
                            {asset.violations.length} issue(s)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#64748B]">
                        {asset.approvedBy ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!readiness.ready || saving}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#162B47] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Rocket className="h-4 w-4" />
              Launch Campaigns
            </button>
          </div>
        </>
      )}

      {/* Explicit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl animate-fade-in">
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-[18px] font-semibold text-[#0F172A]">
                Confirm Simulated Launch
              </h2>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
              You are about to launch{' '}
              <span className="font-semibold text-[#0F172A]">
                {campaign.brief.title}
              </span>{' '}
              across {campaign.assets.length} approved assets with a committed budget of{' '}
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                ${totalBudget.toLocaleString()}
              </span>
              . This action is logged to the audit trail and marks every asset as live.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleLaunchConfirmed}
                className="rounded-md bg-[#1E3A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50"
              >
                {saving ? 'Launching…' : 'Confirm & Launch'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
