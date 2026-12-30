import { GoogleGenAI } from '@google/genai';
import { CHANNEL_SPECS, INSTITUTION } from '../constants.ts';
import type {
  AdAssetContent,
  CampaignRecommendation,
  ChannelId,
  EventBrief,
  LandingPageContent,
  RegistrationFormContent,
} from '../types.ts';
import { TemplateTextGenerator, formatEventDate } from './templateGenerator.ts';
import type { TextGenerator } from './types.ts';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseJsonResponse<T>(raw: string | undefined): T {
  const text = raw?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  const cleaned = text.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Optional LLM-backed implementation of TextGenerator using the Gemini Interactions API.
 * Strictly reads GEMINI_API_KEY from server environment variables.
 */
export class GeminiTextGenerator implements TextGenerator {
  readonly provider = 'gemini' as const;
  private readonly fallback = new TemplateTextGenerator();

  isAvailable(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  async generateRecommendations(brief: EventBrief): Promise<CampaignRecommendation[]> {
    const ai = getClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const base = await this.fallback.generateRecommendations(brief);
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an enrollment marketing strategist for Connected University. Refine the audience and rationale for each admissions channel. Never promise admission, jobs, placement, or salary outcomes.',
      input: JSON.stringify({
        brief,
        channels: base.map((r) => ({ channel: r.channel, label: r.channelLabel, isPaid: r.isPaid })),
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  channel: { type: 'string' },
                  audience: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['channel', 'audience', 'reason'],
              },
            },
          },
          required: ['items'],
        },
      },
      store: false,
    });

    const parsed = parseJsonResponse<{
      items: Array<{ channel: string; audience: string; reason: string }>;
    }>(interaction.output_text);

    return base.map((rec) => {
      const override = parsed.items.find((i) => i.channel === rec.channel);
      if (!override) return rec;
      return {
        ...rec,
        audience: override.audience.trim() || rec.audience,
        reason: override.reason.trim() || rec.reason,
      };
    });
  }

  async generateAdCopy(
    brief: EventBrief,
    channel: ChannelId,
    options?: { variation?: number }
  ): Promise<AdAssetContent> {
    const ai = getClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const spec = CHANNEL_SPECS[channel];
    const templateBase = await this.fallback.generateAdCopy(brief, channel, options);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You write compliant higher-education admissions event ads for ${INSTITUTION.name}. Strictly respect character limits: headline <= ${spec.limits.headline} chars, body <= ${spec.limits.body} chars, cta <= ${spec.limits.cta} chars. NEVER promise admission, acceptance, jobs, placement, salary, or ROI outcomes. Variation index: ${options?.variation ?? 0}.`,
      input: `Write ${spec.label} ad copy for this event brief: ${JSON.stringify(brief)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            body: { type: 'string' },
            cta: { type: 'string' },
          },
          required: ['headline', 'body', 'cta'],
        },
      },
      store: false,
    });

    const parsed = parseJsonResponse<{ headline: string; body: string; cta: string }>(
      interaction.output_text
    );

    return {
      kind: 'ad',
      channel,
      headline: parsed.headline.trim(),
      body: parsed.body.trim(),
      cta: parsed.cta.trim(),
      displayUrl: templateBase.displayUrl,
    };
  }

  async generateLandingPage(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<LandingPageContent> {
    const ai = getClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const base = await this.fallback.generateLandingPage(brief, options);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You write event landing page copy for ${INSTITUTION.name}. Clear, factual, welcoming tone. NEVER promise admission, jobs, placement, salary, or ROI outcomes. Keep 4 concise bullet highlights.`,
      input: `Write landing page copy for: ${JSON.stringify({
        ...brief,
        formattedDate: formatEventDate(brief.dateTime),
        variation: options?.variation ?? 0,
      })}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            subheadline: { type: 'string' },
            summary: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            ctaLabel: { type: 'string' },
          },
          required: ['headline', 'subheadline', 'summary', 'highlights', 'ctaLabel'],
        },
      },
      store: false,
    });

    const parsed = parseJsonResponse<{
      headline: string;
      subheadline: string;
      summary: string;
      highlights: string[];
      ctaLabel: string;
    }>(interaction.output_text);

    return {
      ...base,
      headline: parsed.headline.trim() || base.headline,
      subheadline: parsed.subheadline.trim() || base.subheadline,
      summary: parsed.summary.trim() || base.summary,
      highlights:
        Array.isArray(parsed.highlights) && parsed.highlights.length > 0
          ? parsed.highlights.slice(0, 5).map((h) => h.trim())
          : base.highlights,
      ctaLabel: parsed.ctaLabel.trim() || base.ctaLabel,
    };
  }

  async generateRegistrationForm(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<RegistrationFormContent> {
    const ai = getClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const base = await this.fallback.generateRegistrationForm(brief, options);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You write admissions event registration form copy for ${INSTITUTION.name}. Keep phrasing concise and compliant (no outcome/admission guarantees). Always preserve an email consent checkbox statement.`,
      input: `Write title, intro, submitLabel, consentText, and confirmationMessage for: ${JSON.stringify(brief)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            intro: { type: 'string' },
            submitLabel: { type: 'string' },
            consentText: { type: 'string' },
            confirmationMessage: { type: 'string' },
          },
          required: ['title', 'intro', 'submitLabel', 'consentText', 'confirmationMessage'],
        },
      },
      store: false,
    });

    const parsed = parseJsonResponse<{
      title: string;
      intro: string;
      submitLabel: string;
      consentText: string;
      confirmationMessage: string;
    }>(interaction.output_text);

    return {
      ...base,
      title: parsed.title.trim() || base.title,
      intro: parsed.intro.trim() || base.intro,
      submitLabel: parsed.submitLabel.trim() || base.submitLabel,
      confirmationMessage: parsed.confirmationMessage.trim() || base.confirmationMessage,
      fields: base.fields.map((field) =>
        field.type === 'email_consent'
          ? { ...field, consentText: parsed.consentText.trim() || field.consentText }
          : field
      ),
    };
  }
}
