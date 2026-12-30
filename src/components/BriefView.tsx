import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  AppConfig,
  Campaign,
  EventBrief,
  GeneratorProvider,
} from '../types';

interface BriefViewProps {
  config: AppConfig;
  campaign: Campaign | null;
  isCreatingNew: boolean;
  provider: GeneratorProvider;
  onChangeProvider: (provider: GeneratorProvider) => void;
  saving: boolean;
  onSubmitNew: (brief: EventBrief) => Promise<void>;
  onSaveBrief: (campaignId: string, brief: EventBrief) => Promise<void>;
  onProceedToRecommendations: () => void;
}

const DEFAULT_BRIEF: EventBrief = {
  eventType: 'Webinar',
  program: 'Online MBA',
  title: 'Online MBA Spring Preview Webinar',
  dateTime: '2027-02-11T18:00',
  audience: 'Working professionals with 3–10 years experience',
  registrationGoal: 120,
  paidBudget: 4000,
};

export function BriefView({
  config,
  campaign,
  isCreatingNew,
  provider,
  onChangeProvider,
  saving,
  onSubmitNew,
  onSaveBrief,
  onProceedToRecommendations,
}: BriefViewProps) {
  const [form, setForm] = useState<EventBrief>(
    isCreatingNew || !campaign ? DEFAULT_BRIEF : campaign.brief
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(isCreatingNew || !campaign ? DEFAULT_BRIEF : campaign.brief);
    setError(null);
  }, [campaign?.id, isCreatingNew]);

  const isLaunched = !isCreatingNew && campaign?.status === 'launched';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.title.trim() || !form.audience.trim() || !form.dateTime.trim()) {
      setError('Complete title, date/time, and audience before continuing.');
      return;
    }
    if (form.registrationGoal < 1) {
      setError('Registration goal must be at least 1.');
      return;
    }
    if (form.paidBudget < 0) {
      setError('Paid budget cannot be negative.');
      return;
    }

    try {
      if (isCreatingNew || !campaign) {
        await onSubmitNew({
          ...form,
          title: form.title.trim(),
          audience: form.audience.trim(),
        });
      } else {
        await onSaveBrief(campaign.id, {
          ...form,
          title: form.title.trim(),
          audience: form.audience.trim(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save brief.');
    }
  }

  const channelList = Object.values(config.channels);

  return (
    <div className="mx-auto max-w-6xl space-y-8 animate-fade-in">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A]">
            {isCreatingNew ? 'Create Event Brief' : 'Event Brief'}
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Capture event details, target audience, registration goal, and paid media budget for Connected University.
          </p>
        </div>
        {!isCreatingNew && campaign && (
          <div className="text-[12px] text-[#64748B] tabular-nums whitespace-nowrap">
            Created by {campaign.createdBy} · {campaign.brief.program}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-lg border border-[#E2E8F0] bg-white p-6 lg:col-span-7"
        >
          {error && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#B91C1C]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="brief-event-type"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Event Type
              </label>
              <select
                id="brief-event-type"
                disabled={isLaunched}
                value={form.eventType}
                onChange={(e) => setForm({ ...form, eventType: e.target.value })}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              >
                {config.eventTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="brief-program"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Program
              </label>
              <select
                id="brief-program"
                disabled={isLaunched}
                value={form.program}
                onChange={(e) => setForm({ ...form, program: e.target.value })}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              >
                {config.programs.map((prog) => (
                  <option key={prog} value={prog}>
                    {prog}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="brief-title"
              className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
            >
              Event Title
            </label>
            <input
              id="brief-title"
              type="text"
              required
              disabled={isLaunched}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Online MBA Spring Preview Webinar"
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="brief-datetime"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Date &amp; Time
              </label>
              <input
                id="brief-datetime"
                type="datetime-local"
                required
                disabled={isLaunched}
                value={form.dateTime}
                onChange={(e) => setForm({ ...form, dateTime: e.target.value })}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] font-mono tabular-nums text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              />
            </div>

            <div>
              <label
                htmlFor="brief-generator"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Text Generator
              </label>
              <select
                id="brief-generator"
                disabled={isLaunched}
                value={provider}
                onChange={(e) =>
                  onChangeProvider(e.target.value as GeneratorProvider)
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              >
                {config.providers.providers.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.available}>
                    {p.label}
                    {!p.available ? ' (GEMINI_API_KEY unset)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="brief-audience"
              className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
            >
              Target Audience
            </label>
            <textarea
              id="brief-audience"
              rows={2}
              required
              disabled={isLaunched}
              value={form.audience}
              onChange={(e) => setForm({ ...form, audience: e.target.value })}
              placeholder="Describe the prospective students you want to reach..."
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="brief-goal"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Registration Goal
              </label>
              <input
                id="brief-goal"
                type="number"
                min={1}
                step={1}
                required
                disabled={isLaunched}
                value={form.registrationGoal}
                onChange={(e) =>
                  setForm({
                    ...form,
                    registrationGoal: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] font-mono tabular-nums text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              />
            </div>

            <div>
              <label
                htmlFor="brief-budget"
                className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
              >
                Paid Budget (USD)
              </label>
              <input
                id="brief-budget"
                type="number"
                min={0}
                step={50}
                required
                disabled={isLaunched}
                value={form.paidBudget}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paidBudget: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-[14px] font-mono tabular-nums text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E8F0] pt-5">
            {!isCreatingNew && campaign && (
              <button
                type="button"
                onClick={onProceedToRecommendations}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
              >
                View Recommendations
              </button>
            )}
            {!isLaunched && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-[#1E3A5F] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#162B47] disabled:opacity-50 whitespace-nowrap"
              >
                {saving
                  ? 'Saving…'
                  : isCreatingNew
                    ? 'Generate 6 Campaign Options'
                    : 'Save Brief Changes'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        {/* Reference panel: Connected University channel assumptions */}
        <aside className="rounded-lg border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
          <h2 className="text-[15px] font-semibold text-[#0F172A]">
            Channel CPR Benchmarks
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#475569]">
            Estimated registrations are calculated per channel as{' '}
            <span className="font-mono text-[12px] text-[#0F172A]">
              floor(budget ÷ CPR)
            </span>
            . Non-paid channels include a baseline organic/CRM estimate.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
                  <th className="pb-2.5 font-medium">Channel</th>
                  <th className="pb-2.5 font-medium text-right">CPR</th>
                  <th className="pb-2.5 font-medium text-right">Copy limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {channelList.map((ch) => (
                  <tr key={ch.id} className="text-[#334155]">
                    <td className="py-2.5">
                      <div className="font-medium text-[#0F172A]">
                        {ch.shortLabel}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {ch.isPaid
                          ? 'Paid media'
                          : `Baseline +${ch.baselineRegistrations} regs`}
                      </div>
                    </td>
                    <td className="py-2.5 text-right font-mono text-[12px] tabular-nums">
                      ${ch.defaultCpr}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[12px] tabular-nums text-[#64748B]">
                      {ch.limits.headline}/{ch.limits.body}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 border-t border-[#E2E8F0] pt-4 text-[12px] leading-relaxed text-[#64748B]">
            Every draft asset is automatically verified for channel character limits, prohibited admission or career outcome promises, and registration email consent before approval.
          </div>
        </aside>
      </div>
    </div>
  );
}
