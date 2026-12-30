import { Menu, MessageSquare } from 'lucide-react';
import type { Campaign, WorkspaceSection } from '../types';

interface HeaderProps {
  campaign: Campaign | null;
  activeSection: WorkspaceSection;
  isCreatingNew: boolean;
  chatOpen: boolean;
  isAdvisor: boolean;
  onOpenMobileMenu: () => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onToggleChat: () => void;
}

const STEPS: Array<{ id: WorkspaceSection; label: string }> = [
  { id: 'brief', label: '1. Brief' },
  { id: 'recommendations', label: '2. Plan' },
  { id: 'drafts', label: '3. Drafts' },
  { id: 'launch', label: '4. Launch' },
];

export function Header({
  campaign,
  activeSection,
  isCreatingNew,
  chatOpen,
  isAdvisor,
  onOpenMobileMenu,
  onSelectSection,
  onToggleChat,
}: HeaderProps) {
  const title = isAdvisor
    ? 'Access Restricted'
    : activeSection === 'audit'
      ? 'Audit Log'
      : isCreatingNew
        ? 'New Event Brief'
        : campaign?.brief.title ?? 'Campaign Planner';

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-[#FFFFFF] px-4 sm:px-6 lg:px-8">
      {/* Zone 1: Menu + Context title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-md p-2 text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <div className="truncate font-display text-[15px] font-semibold text-[#0F172A]">
            {title}
          </div>
        </div>
      </div>

      {/* Zone 2: Workflow steps */}
      {!isAdvisor && activeSection !== 'audit' && !isCreatingNew && campaign && (
        <nav
          aria-label="Campaign workflow steps"
          className="hidden md:flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1"
        >
          {STEPS.map((step) => {
            const active = activeSection === step.id;
            const disabled =
              (step.id === 'drafts' && campaign.assets.length === 0 && !campaign.planApprovedAt) ||
              (step.id === 'launch' && campaign.assets.length === 0 && campaign.status !== 'launched');
            return (
              <button
                key={step.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSection(step.id)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-45 ${
                  active
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </nav>
      )}

      {/* Zone 3: Single primary action */}
      <div className="flex shrink-0 items-center gap-2">
        {!isAdvisor && (
          <button
            type="button"
            onClick={onToggleChat}
            className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              chatOpen
                ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F7F8FA]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Planner Chat
          </button>
        )}
      </div>
    </header>
  );
}
