import { History, Plus, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { Campaign, User, WorkspaceSection } from '../types';

interface SidebarProps {
  campaigns: Campaign[];
  activeCampaignId: string | null;
  activeSection: WorkspaceSection;
  currentUser: User | null;
  demoUsers: User[];
  isOpen: boolean;
  onCloseMobile: () => void;
  onSelectCampaign: (id: string) => void;
  onNewCampaign: () => void;
  onOpenAudit: () => void;
  onSwitchUser: (userId: string) => void;
}

function statusLabel(campaign: Campaign): string {
  if (campaign.status === 'launched') return 'Launched';
  if (campaign.status === 'in_review') {
    const approved = campaign.assets.filter((a) => a.status === 'approved').length;
    return `Review ${approved}/${campaign.assets.length}`;
  }
  if (campaign.status === 'plan_approved') return 'Plan approved';
  if (campaign.status === 'recommendations') return 'Draft plan';
  return 'Brief';
}

export function Sidebar({
  campaigns,
  activeCampaignId,
  activeSection,
  currentUser,
  demoUsers,
  isOpen,
  onCloseMobile,
  onSelectCampaign,
  onNewCampaign,
  onOpenAudit,
  onSwitchUser,
}: SidebarProps) {
  const isAdvisor = currentUser?.role === 'admissions_advisor';

  const content = (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-[#E2E8F0] bg-[#FFFFFF]">
      <div className="flex items-center justify-between px-5 py-5 border-b border-[#E2E8F0]">
        <div>
          <div className="font-display text-[17px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
            EDMO 360
          </div>
          <div className="text-[12px] text-[#64748B] whitespace-nowrap">
            Connected University
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => {
            onNewCampaign();
            onCloseMobile();
          }}
          disabled={isAdvisor}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1E3A5F] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#162B47] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          New Event Brief
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2">
        <div className="px-2 pb-2 text-[12px] font-medium text-[#64748B]">
          Campaigns
        </div>

        {isAdvisor ? (
          <div className="rounded-md border border-[#E2E8F0] bg-[#F7F8FA] px-3 py-3 text-[12px] leading-relaxed text-[#475569]">
            Campaign records are restricted for Admissions Advisors.
          </div>
        ) : campaigns.length === 0 ? (
          <div className="px-2 py-3 text-[13px] text-[#64748B]">
            No campaigns yet.
          </div>
        ) : (
          <ul className="space-y-1">
            {campaigns.map((cmp) => {
              const selected =
                activeCampaignId === cmp.id && activeSection !== 'audit';
              const blockedCount = cmp.assets.filter(
                (a) => a.violations.length > 0
              ).length;
              return (
                <li key={cmp.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCampaign(cmp.id);
                      onCloseMobile();
                    }}
                    className={`w-full rounded-md px-2.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'bg-[#EEF3F8] text-[#0F172A]'
                        : 'text-[#334155] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <div className="truncate text-[13px] font-medium leading-snug">
                      {cmp.brief.title}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#64748B] tabular-nums">
                      <span className="truncate">{cmp.brief.program}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          cmp.status === 'launched'
                            ? 'font-medium text-[#15803D]'
                            : blockedCount > 0
                              ? 'font-medium text-[#B91C1C]'
                              : ''
                        }
                      >
                        {blockedCount > 0
                          ? `${blockedCount} blocked`
                          : statusLabel(cmp)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-6 border-t border-[#E2E8F0] pt-3">
          <button
            type="button"
            onClick={() => {
              onOpenAudit();
              onCloseMobile();
            }}
            disabled={isAdvisor}
            className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 ${
              activeSection === 'audit'
                ? 'bg-[#EEF3F8] text-[#1E3A5F]'
                : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <History className="h-4 w-4 shrink-0" />
            Audit Log
          </button>
        </div>
      </div>

      {/* Role & account switcher for verifying RBAC and audit trail actors */}
      <div className="border-t border-[#E2E8F0] bg-[#F7F8FA] p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
          {isAdvisor ? (
            <ShieldCheck className="h-3.5 w-3.5 text-[#B45309]" />
          ) : (
            <UserCheck className="h-3.5 w-3.5 text-[#1E3A5F]" />
          )}
          Active Account
        </div>

        <label htmlFor="account-switcher" className="sr-only">
          Switch active demo account
        </label>
        <select
          id="account-switcher"
          value={currentUser?.id ?? ''}
          onChange={(e) => onSwitchUser(e.target.value)}
          className="w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-2 text-[12px] font-medium text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15"
        >
          {demoUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} — {u.role === 'marketing' ? 'Marketing' : 'Admissions Advisor'}
            </option>
          ))}
        </select>

        {currentUser && (
          <div className="mt-2 space-y-0.5 text-[11px] text-[#64748B]">
            <div className="truncate font-medium text-[#334155]">
              {currentUser.title}
            </div>
            <div className="truncate font-mono">{currentUser.email}</div>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex lg:h-full">{content}</div>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
