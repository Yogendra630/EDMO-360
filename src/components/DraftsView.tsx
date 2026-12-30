import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { ApiError } from '../api';
import type {
  AppConfig,
  AssetContent,
  Campaign,
  CampaignAsset,
  ComplianceViolation,
  GeneratorProvider,
  RegistrationFormField,
} from '../types';
import { AssetPreview } from './AssetPreview';

interface DraftsViewProps {
  campaign: Campaign;
  config: AppConfig;
  provider: GeneratorProvider;
  onChangeProvider: (p: GeneratorProvider) => void;
  saving: boolean;
  onGenerateAllDrafts: () => Promise<void>;
  onSaveAsset: (assetId: string, content: AssetContent) => Promise<void>;
  onRegenerateAsset: (assetId: string) => Promise<void>;
  onApproveAsset: (assetId: string) => Promise<void>;
  onGoToLaunch: () => void;
}

export function DraftsView({
  campaign,
  config,
  provider,
  onChangeProvider,
  saving,
  onGenerateAllDrafts,
  onSaveAsset,
  onRegenerateAsset,
  onApproveAsset,
  onGoToLaunch,
}: DraftsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    campaign.assets[0]?.id ?? null
  );
  const [draftContent, setDraftContent] = useState<AssetContent | null>(
    campaign.assets[0]?.content ?? null
  );
  const [dirty, setDirty] = useState(false);
  const [approvalError, setApprovalError] = useState<{
    message: string;
    violations: ComplianceViolation[];
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const selectedAsset: CampaignAsset | undefined =
    campaign.assets.find((a) => a.id === selectedId) ?? campaign.assets[0];

  useEffect(() => {
    if (!selectedAsset && campaign.assets[0]) {
      setSelectedId(campaign.assets[0].id);
      setDraftContent(campaign.assets[0].content);
      setDirty(false);
      return;
    }
    if (selectedAsset) {
      setDraftContent(selectedAsset.content);
      setDirty(false);
    }
    setApprovalError(null);
    setStatusNotice(null);
  }, [campaign.id, selectedAsset?.id, selectedAsset?.revision]);

  const isLaunched = campaign.status === 'launched';
  const approvedCount = campaign.assets.filter(
    (a) => a.status === 'approved'
  ).length;
  const blockedCount = campaign.assets.filter(
    (a) => a.violations.length > 0
  ).length;

  function updateDraft(next: AssetContent) {
    setDraftContent(next);
    setDirty(true);
    setApprovalError(null);
    setStatusNotice(null);
  }

  async function handleSave() {
    if (!selectedAsset || !draftContent) return;
    setApprovalError(null);
    await onSaveAsset(selectedAsset.id, draftContent);
    setDirty(false);
    setStatusNotice('Saved changes and re-evaluated compliance checks.');
  }

  async function handleRegenerate() {
    if (!selectedAsset) return;
    setApprovalError(null);
    await onRegenerateAsset(selectedAsset.id);
    setDirty(false);
    setStatusNotice('Regenerated draft copy and reset status to draft.');
  }

  async function handleApprove() {
    if (!selectedAsset) return;
    setApprovalError(null);
    setStatusNotice(null);
    try {
      if (dirty && draftContent) {
        await onSaveAsset(selectedAsset.id, draftContent);
        setDirty(false);
      }
      await onApproveAsset(selectedAsset.id);
      setStatusNotice(`Approved ${selectedAsset.name}.`);
    } catch (err) {
      if (err instanceof ApiError && err.violations) {
        setApprovalError({
          message: err.message,
          violations: err.violations,
        });
      } else {
        setApprovalError({
          message:
            err instanceof Error ? err.message : 'Unable to approve asset.',
          violations: [],
        });
      }
    }
  }

  if (campaign.assets.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-lg border border-[#E2E8F0] bg-white p-10 text-center animate-fade-in">
        <h1 className="text-[20px] font-semibold text-[#0F172A]">
          No Draft Assets Yet
        </h1>
        <p className="mt-2 text-[14px] text-[#475569]">
          {campaign.planApprovedAt
            ? 'Your campaign plan is approved. Generate channel ad copy, a landing page, and a registration form to begin review.'
            : 'Approve the campaign plan in Step 2 before generating asset drafts.'}
        </p>
        {campaign.planApprovedAt && (
          <button
            type="button"
            disabled={saving}
            onClick={onGenerateAllDrafts}
            className="mt-5 rounded-md bg-[#1E3A5F] px-5 py-2.5 text-[13px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50"
          >
            {saving ? 'Generating…' : 'Generate Draft Assets'}
          </button>
        )}
      </div>
    );
  }

  const activeViolations =
    approvalError?.violations && approvalError.violations.length > 0
      ? approvalError.violations
      : selectedAsset?.violations ?? [];

  const adSpec =
    draftContent?.kind === 'ad' ? config.channels[draftContent.channel] : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Asset Review &amp; Compliance Checks
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#475569] tabular-nums">
            <span>
              {approvedCount} of {campaign.assets.length} approved
            </span>
            {blockedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#B91C1C]">
                  {blockedCount} blocked by checks
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Generator: {campaign.generatorUsed}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="draft-provider" className="sr-only">
            Generator provider
          </label>
          <select
            id="draft-provider"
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

          <button
            type="button"
            onClick={onGoToLaunch}
            className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[12px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
          >
            Check Launch Readiness
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Asset selector list */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] lg:col-span-4">
          {campaign.assets.map((asset) => {
            const isSelected = asset.id === selectedAsset?.id;
            const hasIssues = asset.violations.length > 0;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  setSelectedId(asset.id);
                  setDraftContent(asset.content);
                  setDirty(false);
                  setApprovalError(null);
                  setStatusNotice(null);
                }}
                className={`w-full px-4 py-3.5 text-left transition-colors ${
                  isSelected ? 'bg-[#EEF3F8]' : 'hover:bg-[#F7F8FA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#0F172A]">
                    {asset.name}
                  </span>
                  {asset.status === 'approved' ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#15803D] whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approved
                    </span>
                  ) : hasIssues ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#B91C1C] whitespace-nowrap">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Blocked ({asset.violations.length})
                    </span>
                  ) : (
                    <span className="shrink-0 text-[11px] font-medium text-[#B45309] whitespace-nowrap">
                      Needs review
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#64748B] tabular-nums">
                  <span>Rev {asset.revision}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {asset.generatedBy === 'gemini' ? 'Gemini LLM' : 'Template'}
                  </span>
                  {asset.approvedBy && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{asset.approvedBy}</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Active editor + compliance checks + preview */}
        {selectedAsset && draftContent && (
          <div className="space-y-6 lg:col-span-8">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div>
                  <h2 className="text-[17px] font-semibold text-[#0F172A]">
                    {selectedAsset.name}
                  </h2>
                  <div className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
                    Revision {selectedAsset.revision} ·{' '}
                    {selectedAsset.status === 'approved'
                      ? `Approved by ${selectedAsset.approvedBy}`
                      : 'Draft (editing resets approval)'}
                  </div>
                </div>

                {!isLaunched && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleRegenerate}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      disabled={saving || !dirty}
                      onClick={handleSave}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-45 whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleApprove}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#1E3A5F] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#162B47] disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {selectedAsset.status === 'approved' && !dirty
                        ? 'Re-verify Approval'
                        : 'Approve Asset'}
                    </button>
                  </div>
                )}
              </div>

              {/* Compliance feedback banner */}
              {(approvalError || activeViolations.length > 0) && (
                <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#B91C1C]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {approvalError?.message ||
                        `${activeViolations.length} compliance check${activeViolations.length === 1 ? '' : 's'} blocking approval`}
                    </span>
                  </div>
                  {activeViolations.length > 0 && (
                    <ul className="list-disc space-y-1 pl-6 text-[13px] text-[#991B1B]">
                      {activeViolations.map((v, i) => (
                        <li key={i}>{v.message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {statusNotice && !approvalError && (
                <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-[13px] text-[#15803D]">
                  {statusNotice}
                </div>
              )}

              {/* Ad copy editor */}
              {draftContent.kind === 'ad' && adSpec && (
                <div className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[13px]">
                      <label
                        htmlFor="ad-headline"
                        className="font-medium text-[#0F172A]"
                      >
                        {adSpec.headlineLabel}
                      </label>
                      <span
                        className={`font-mono text-[12px] tabular-nums ${
                          draftContent.headline.length > adSpec.limits.headline
                            ? 'font-semibold text-[#B91C1C]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {draftContent.headline.length} / {adSpec.limits.headline} chars
                      </span>
                    </div>
                    <input
                      id="ad-headline"
                      type="text"
                      disabled={isLaunched}
                      value={draftContent.headline}
                      onChange={(e) =>
                        updateDraft({ ...draftContent, headline: e.target.value })
                      }
                      className={`w-full rounded-md border px-3 py-2 text-[14px] focus:outline-none focus:ring-2 disabled:bg-[#F1F5F9] ${
                        draftContent.headline.length > adSpec.limits.headline
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15'
                      }`}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[13px]">
                      <label
                        htmlFor="ad-body"
                        className="font-medium text-[#0F172A]"
                      >
                        {adSpec.bodyLabel}
                      </label>
                      <span
                        className={`font-mono text-[12px] tabular-nums ${
                          draftContent.body.length > adSpec.limits.body
                            ? 'font-semibold text-[#B91C1C]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {draftContent.body.length} / {adSpec.limits.body} chars
                      </span>
                    </div>
                    <textarea
                      id="ad-body"
                      rows={draftContent.channel === 'email' ? 6 : 3}
                      disabled={isLaunched}
                      value={draftContent.body}
                      onChange={(e) =>
                        updateDraft({ ...draftContent, body: e.target.value })
                      }
                      className={`w-full rounded-md border px-3 py-2 text-[14px] focus:outline-none focus:ring-2 disabled:bg-[#F1F5F9] ${
                        draftContent.body.length > adSpec.limits.body
                          ? 'border-[#DC2626] focus:ring-[#DC2626]/20'
                          : 'border-[#CBD5E1] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15'
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[13px]">
                        <label
                          htmlFor="ad-cta"
                          className="font-medium text-[#0F172A]"
                        >
                          Call to Action
                        </label>
                        <span
                          className={`font-mono text-[12px] tabular-nums ${
                            draftContent.cta.length > adSpec.limits.cta
                              ? 'font-semibold text-[#B91C1C]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {draftContent.cta.length} / {adSpec.limits.cta} chars
                        </span>
                      </div>
                      <input
                        id="ad-cta"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.cta}
                        onChange={(e) =>
                          updateDraft({ ...draftContent, cta: e.target.value })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ad-url"
                        className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                      >
                        Destination URL
                      </label>
                      <input
                        id="ad-url"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.displayUrl ?? ''}
                        onChange={(e) =>
                          updateDraft({
                            ...draftContent,
                            displayUrl: e.target.value,
                          })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-[12px] text-[#334155] focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-[#F1F5F9]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Landing page editor */}
              {draftContent.kind === 'landing_page' && (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="lp-headline"
                      className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                    >
                      Headline
                    </label>
                    <input
                      id="lp-headline"
                      type="text"
                      disabled={isLaunched}
                      value={draftContent.headline}
                      onChange={(e) =>
                        updateDraft({ ...draftContent, headline: e.target.value })
                      }
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lp-subheadline"
                      className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                    >
                      Subheadline
                    </label>
                    <input
                      id="lp-subheadline"
                      type="text"
                      disabled={isLaunched}
                      value={draftContent.subheadline}
                      onChange={(e) =>
                        updateDraft({
                          ...draftContent,
                          subheadline: e.target.value,
                        })
                      }
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lp-summary"
                      className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                    >
                      Summary Copy
                    </label>
                    <textarea
                      id="lp-summary"
                      rows={3}
                      disabled={isLaunched}
                      value={draftContent.summary}
                      onChange={(e) =>
                        updateDraft({ ...draftContent, summary: e.target.value })
                      }
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[13px] font-medium text-[#0F172A]">
                        Event Highlights
                      </span>
                      {!isLaunched && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft({
                              ...draftContent,
                              highlights: [...draftContent.highlights, ''],
                            })
                          }
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1E3A5F] hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add bullet
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {draftContent.highlights.map((h, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <input
                            type="text"
                            disabled={isLaunched}
                            value={h}
                            onChange={(e) => {
                              const next = [...draftContent.highlights];
                              next[i] = e.target.value;
                              updateDraft({ ...draftContent, highlights: next });
                            }}
                            className="flex-1 rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px]"
                          />
                          {!isLaunched && draftContent.highlights.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove highlight"
                              onClick={() =>
                                updateDraft({
                                  ...draftContent,
                                  highlights: draftContent.highlights.filter(
                                    (_, idx) => idx !== i
                                  ),
                                })
                              }
                              className="rounded-md p-2 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="lp-cta"
                        className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                      >
                        CTA Button Label
                      </label>
                      <input
                        id="lp-cta"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.ctaLabel}
                        onChange={(e) =>
                          updateDraft({
                            ...draftContent,
                            ctaLabel: e.target.value,
                          })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lp-slug"
                        className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                      >
                        URL Slug
                      </label>
                      <input
                        id="lp-slug"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.slug}
                        onChange={(e) =>
                          updateDraft({ ...draftContent, slug: e.target.value })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 font-mono text-[12px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Registration form editor */}
              {draftContent.kind === 'registration_form' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="form-title"
                        className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                      >
                        Form Title
                      </label>
                      <input
                        id="form-title"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.title}
                        onChange={(e) =>
                          updateDraft({ ...draftContent, title: e.target.value })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="form-submit"
                        className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                      >
                        Submit Button Label
                      </label>
                      <input
                        id="form-submit"
                        type="text"
                        disabled={isLaunched}
                        value={draftContent.submitLabel}
                        onChange={(e) =>
                          updateDraft({
                            ...draftContent,
                            submitLabel: e.target.value,
                          })
                        }
                        className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="form-intro"
                      className="mb-1.5 block text-[13px] font-medium text-[#0F172A]"
                    >
                      Intro Copy
                    </label>
                    <input
                      id="form-intro"
                      type="text"
                      disabled={isLaunched}
                      value={draftContent.intro}
                      onChange={(e) =>
                        updateDraft({ ...draftContent, intro: e.target.value })
                      }
                      className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[14px]"
                    />
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[13px] font-medium text-[#0F172A]">
                        Form Fields (email-consent field required for approval)
                      </span>
                      {!isLaunched &&
                        !draftContent.fields.some(
                          (f) => f.type === 'email_consent' && f.enabled
                        ) && (
                          <button
                            type="button"
                            onClick={() => {
                              const exists = draftContent.fields.find(
                                (f) => f.type === 'email_consent'
                              );
                              const fields: RegistrationFormField[] = exists
                                ? draftContent.fields.map((f) =>
                                    f.type === 'email_consent'
                                      ? { ...f, enabled: true, required: true }
                                      : f
                                  )
                                : [
                                    ...draftContent.fields,
                                    {
                                      id: 'email_consent',
                                      label: 'Email Communications Consent',
                                      type: 'email_consent',
                                      required: true,
                                      enabled: true,
                                      consentText: `I agree to receive event reminders and ${campaign.brief.program} updates by email from Connected University.`,
                                    },
                                  ];
                              updateDraft({ ...draftContent, fields });
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#162B47]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Restore Email Consent
                          </button>
                        )}
                    </div>

                    <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0]">
                      {draftContent.fields.map((field) => (
                        <div
                          key={field.id}
                          className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={field.enabled}
                              disabled={isLaunched}
                              aria-label={`Toggle ${field.label}`}
                              onChange={() =>
                                updateDraft({
                                  ...draftContent,
                                  fields: draftContent.fields.map((f) =>
                                    f.id === field.id
                                      ? { ...f, enabled: !f.enabled }
                                      : f
                                  ),
                                })
                              }
                              className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#1E3A5F]"
                            />
                            <div>
                              <div className="text-[13px] font-medium text-[#0F172A]">
                                {field.label}{' '}
                                <span className="font-mono text-[11px] font-normal text-[#64748B]">
                                  ({field.type})
                                </span>
                              </div>
                              {field.consentText && (
                                <div className="mt-0.5 max-w-lg text-[12px] text-[#475569]">
                                  {field.consentText}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-[#64748B]">
                            {field.required ? 'Required' : 'Optional'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live rendered preview */}
            <div>
              <div className="mb-2 text-[12px] font-medium text-[#64748B]">
                Live Preview
              </div>
              <AssetPreview content={draftContent} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
