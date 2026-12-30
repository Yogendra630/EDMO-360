import type { AssetContent } from '../types';

interface AssetPreviewProps {
  content: AssetContent;
}

export function AssetPreview({ content }: AssetPreviewProps) {
  if (content.kind === 'ad') {
    if (content.channel === 'google_search') {
      return (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3 text-[11px] font-medium text-[#64748B]">
            Google Search Preview
          </div>
          <div className="text-[12px] text-[#475569]">
            <span className="font-semibold text-[#0F172A]">Sponsored</span> ·{' '}
            <span>{content.displayUrl || 'https://connected.example.edu/events'}</span>
          </div>
          <div className="mt-1 text-[18px] font-medium leading-snug text-[#1D4ED8]">
            {content.headline || 'Headline preview'}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-[#334155]">
            {content.body || 'Description copy preview.'}
          </p>
          <div className="mt-2 text-[12px] font-medium text-[#1E3A5F]">
            {content.cta} →
          </div>
        </div>
      );
    }

    if (content.channel === 'email') {
      return (
        <div className="rounded-lg border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] bg-[#F7F8FA] px-5 py-3 text-[12px] text-[#475569]">
            <div>
              <span className="font-medium text-[#0F172A]">From:</span> Connected University Admissions &lt;admissions@connected.example.edu&gt;
            </div>
            <div className="mt-1">
              <span className="font-medium text-[#0F172A]">Subject:</span>{' '}
              {content.headline}
            </div>
          </div>
          <div className="p-5">
            <p className="whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
              {content.body}
            </p>
            <div className="mt-4">
              <span className="inline-block rounded-md bg-[#1E3A5F] px-4 py-2 text-[12px] font-medium text-white">
                {content.cta}
              </span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="mb-3 flex items-center justify-between text-[12px] text-[#64748B]">
          <span className="font-medium text-[#0F172A]">
            Connected University
          </span>
          <span>Sponsored · {content.channel.replace('_', ' ')}</span>
        </div>
        <p className="text-[13px] leading-relaxed text-[#334155]">
          {content.body}
        </p>
        <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F7F8FA] p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="truncate text-[11px] text-[#64748B]">
              connected.example.edu
            </div>
            <div className="mt-0.5 text-[14px] font-semibold text-[#0F172A]">
              {content.headline}
            </div>
          </div>
          <span className="shrink-0 rounded-md bg-[#1E3A5F] px-3 py-1.5 text-[12px] font-medium text-white whitespace-nowrap">
            {content.cta}
          </span>
        </div>
      </div>
    );
  }

  if (content.kind === 'landing_page') {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="bg-[#1E3A5F] px-6 py-7 text-white">
          <div className="text-[12px] text-white/75">
            Connected University · {content.eventDateLabel}
          </div>
          <h3 className="mt-2 font-display text-[20px] font-semibold leading-snug">
            {content.headline}
          </h3>
          <p className="mt-2 text-[13px] leading-relaxed text-white/85">
            {content.subheadline}
          </p>
          <span className="mt-4 inline-block rounded-md bg-white px-4 py-2 text-[12px] font-semibold text-[#1E3A5F]">
            {content.ctaLabel}
          </span>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-[13px] leading-relaxed text-[#334155]">
            {content.summary}
          </p>
          <ul className="space-y-2 text-[13px] text-[#0F172A]">
            {content.highlights.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E3A5F]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-[#E2E8F0] pt-3 text-[12px] text-[#64748B]">
            Questions? {content.contactEmail} · connected.example.edu/events/{content.slug}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
      <h3 className="font-display text-[17px] font-semibold text-[#0F172A]">
        {content.title}
      </h3>
      <p className="mt-1 text-[13px] text-[#475569]">{content.intro}</p>
      <div className="mt-5 space-y-3.5">
        {content.fields
          .filter((f) => f.enabled)
          .map((field) => (
            <div key={field.id}>
              {field.type === 'email_consent' || field.type === 'checkbox' ? (
                <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-[#334155]">
                  <input
                    type="checkbox"
                    disabled
                    className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1]"
                  />
                  <span>
                    {field.consentText || field.label}
                    {field.required && <span className="text-[#B91C1C]"> *</span>}
                  </span>
                </label>
              ) : (
                <>
                  <label className="mb-1 block text-[12px] font-medium text-[#334155]">
                    {field.label}
                    {field.required && <span className="text-[#B91C1C]"> *</span>}
                  </label>
                  <div className="h-9 w-full rounded-md border border-[#CBD5E1] bg-[#F7F8FA] px-3 flex items-center text-[12px] text-[#94A3B8]">
                    {field.type === 'select'
                      ? field.options?.join(' / ') || 'Select option'
                      : field.placeholder || ''}
                  </div>
                </>
              )}
            </div>
          ))}
      </div>
      <div className="mt-5">
        <span className="inline-block w-full rounded-md bg-[#1E3A5F] px-4 py-2 text-center text-[13px] font-medium text-white">
          {content.submitLabel}
        </span>
      </div>
    </div>
  );
}
