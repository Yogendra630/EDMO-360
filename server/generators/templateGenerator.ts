import { randomUUID } from 'node:crypto';
import {
  CHANNEL_ORDER,
  CHANNEL_SPECS,
  INSTITUTION,
  calculateEstimatedRegistrations,
} from '../constants.ts';
import type {
  AdAssetContent,
  CampaignRecommendation,
  ChannelId,
  EventBrief,
  LandingPageContent,
  RegistrationFormContent,
} from '../types.ts';
import type { TextGenerator } from './types.ts';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function truncateSafe(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const trimmed = text.slice(0, maxLen).replace(/\s+\S*$/, '');
  return (trimmed.length >= Math.floor(maxLen * 0.6) ? trimmed : text.slice(0, maxLen)).trim();
}

export function formatEventDate(dateTime: string): string {
  const parsed = new Date(dateTime);
  if (Number.isNaN(parsed.getTime())) {
    return dateTime || 'Upcoming Date';
  }
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function shortDate(dateTime: string): string {
  const parsed = new Date(dateTime);
  if (Number.isNaN(parsed.getTime())) return 'Soon';
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function programShort(program: string): string {
  return program
    .replace(/^Master of Science in\s+/i, 'M.S. ')
    .replace(/^M\.S\.\s+in\s+/i, 'M.S. ')
    .replace(/^M\.Ed\.\s+in\s+/i, 'M.Ed. ')
    .replace(/^B\.S\.\s+in\s+/i, 'B.S. ')
    .trim();
}

export class TemplateTextGenerator implements TextGenerator {
  readonly provider = 'template' as const;

  isAvailable(): boolean {
    return true;
  }

  async generateRecommendations(brief: EventBrief): Promise<CampaignRecommendation[]> {
    const budget = Math.max(0, Math.round(brief.paidBudget));
    const dateLabel = shortDate(brief.dateTime);

    const reasons: Record<ChannelId, string> = {
      google_search: `Captures high-intent prospective students actively searching for ${brief.program} programs and upcoming ${brief.eventType.toLowerCase()} dates (${dateLabel}).`,
      meta: `Builds discovery and event reminders among ${brief.audience} with visual countdown creative across Instagram and Facebook feeds.`,
      linkedin: `Reaches working professionals matching "${brief.audience}" by job function, seniority, and degree interest for strong graduate inquiry quality.`,
      retargeting: `Re-engages recent Connected University program page visitors who have not yet completed registration — lowest paid cost per registration.`,
      organic: `Amplifies reach across Connected University alumni, faculty, and department channels with zero media spend.`,
      email: `Activates opted-in prospective inquiries already in the CRM who requested information about ${brief.program}.`,
    };

    const audiences: Record<ChannelId, string> = {
      google_search: `High-intent searchers: "${brief.program}", online graduate degrees`,
      meta: `${brief.audience} (ages 24–48, US metros)`,
      linkedin: `${brief.audience} with 3+ years experience & bachelor's degree`,
      retargeting: `Site visitors to Connected University ${brief.program} pages (last 60 days)`,
      organic: `University followers, alumni chapters, and faculty networks`,
      email: `Opted-in inquiry list interested in ${brief.program} events`,
    };

    let allocated = 0;
    const paidChannels = CHANNEL_ORDER.filter((c) => CHANNEL_SPECS[c].isPaid);

    return CHANNEL_ORDER.map((channel) => {
      const spec = CHANNEL_SPECS[channel];
      let channelBudget = 0;
      if (spec.isPaid) {
        const isLastPaid = channel === paidChannels[paidChannels.length - 1];
        if (isLastPaid) {
          channelBudget = Math.max(0, budget - allocated);
        } else {
          channelBudget = Math.round((budget * spec.defaultBudgetShare) / 50) * 50;
          if (allocated + channelBudget > budget) {
            channelBudget = Math.max(0, budget - allocated);
          }
          allocated += channelBudget;
        }
      }

      const estimatedRegistrations = calculateEstimatedRegistrations(
        channel,
        channelBudget,
        spec.defaultCpr,
        spec.baselineRegistrations
      );

      return {
        id: `rec_${randomUUID().slice(0, 8)}`,
        channel,
        channelLabel: spec.label,
        isPaid: spec.isPaid,
        audience: audiences[channel],
        reason: reasons[channel],
        cpr: spec.defaultCpr,
        baselineRegistrations: spec.baselineRegistrations,
        budget: channelBudget,
        estimatedRegistrations,
        selected: true,
      };
    });
  }

  async generateAdCopy(
    brief: EventBrief,
    channel: ChannelId,
    options?: { variation?: number }
  ): Promise<AdAssetContent> {
    const variation = (options?.variation ?? 0) % 3;
    const spec = CHANNEL_SPECS[channel];
    const prog = programShort(brief.program);
    const dShort = shortDate(brief.dateTime);
    const fullDate = formatEventDate(brief.dateTime);
    const eventSlug = slugify(`${brief.program}-${brief.eventType}`);
    const displayUrl = `${spec.urlPrefix}${eventSlug}`;

    if (channel === 'google_search') {
      const headlines = [
        `${prog} ${brief.eventType} ${dShort}`,
        `Explore Our ${prog} Live`,
        `Connected U ${prog} Event`,
      ];
      const bodies = [
        `Join Connected University on ${dShort}. Meet ${prog} faculty and ask admissions questions.`,
        `Learn curriculum, pacing, and tuition options at our ${prog} ${brief.eventType.toLowerCase()}. RSVP free.`,
        `Hear from faculty and advisors about the ${prog}. Live Q&A on ${dShort}. Save your seat.`,
      ];
      return {
        kind: 'ad',
        channel,
        headline: truncateSafe(headlines[variation], spec.limits.headline),
        body: truncateSafe(bodies[variation], spec.limits.body),
        cta: 'Reserve Your Seat',
        displayUrl,
      };
    }

    if (channel === 'meta') {
      const headlines = [
        `Join Our ${prog} ${brief.eventType}`,
        `${prog}: Live Q&A on ${dShort}`,
        `Inside Connected U's ${prog}`,
      ];
      const bodies = [
        `Explore the ${brief.program} at Connected University on ${fullDate}. Meet faculty and review application steps live.`,
        `Considering your next degree? Join ${brief.audience.toLowerCase()} for a live look at coursework and flexible schedules on ${dShort}.`,
        `Bring your questions to our ${brief.eventType.toLowerCase()} on ${dShort}. Get honest answers from advisors and program faculty.`,
      ];
      return {
        kind: 'ad',
        channel,
        headline: truncateSafe(headlines[variation], spec.limits.headline),
        body: truncateSafe(bodies[variation], spec.limits.body),
        cta: 'Register Now',
        displayUrl,
      };
    }

    if (channel === 'linkedin') {
      const headlines = [
        `Connected University ${prog} ${brief.eventType} — ${dShort}`,
        `Meet Faculty: ${brief.program} ${brief.eventType}`,
        `Plan Your Graduate Study: ${prog} Live Session`,
      ];
      const bodies = [
        `Designed for ${brief.audience}. Join our live ${brief.eventType.toLowerCase()} on ${fullDate} to explore curriculum structure, faculty mentorship, and deadlines.`,
        `Evaluating graduate programs? Hear directly from Connected University faculty and admissions advisors about our ${brief.program} format and tuition resources.`,
        `Spend 45 minutes with our ${prog} program team on ${dShort}. Walk through coursework, cohort flexibility, and application requirements.`,
      ];
      return {
        kind: 'ad',
        channel,
        headline: truncateSafe(headlines[variation], spec.limits.headline),
        body: truncateSafe(bodies[variation], spec.limits.body),
        cta: 'Save My Spot',
        displayUrl,
      };
    }

    if (channel === 'retargeting') {
      const headlines = [
        `Still Exploring ${prog}?`,
        `${prog} Event: ${dShort}`,
        `RSVP for ${prog} Live Q&A`,
      ];
      const bodies = [
        `You checked out our ${prog}. Join the ${dShort} session for live faculty and advisor Q&A.`,
        `Seats are open for Connected University's ${brief.eventType.toLowerCase()} on ${dShort}. Register today.`,
        `Have questions about admissions or pacing? Get answers live at our ${prog} event.`,
      ];
      return {
        kind: 'ad',
        channel,
        headline: truncateSafe(headlines[variation], spec.limits.headline),
        body: truncateSafe(bodies[variation], spec.limits.body),
        cta: 'Complete RSVP',
        displayUrl,
      };
    }

    if (channel === 'organic') {
      const headlines = [
        `Upcoming: ${brief.title}`,
        `Join Us Live: ${brief.program} ${brief.eventType}`,
        `Faculty & Advisor Q&A for ${prog}`,
      ];
      const bodies = [
        `Mark your calendar for ${fullDate}. Connected University is hosting "${brief.title}" for ${brief.audience}. Meet program faculty, review the curriculum, and ask your admissions questions in real time.`,
        `Thinking about the ${brief.program}? Tune in on ${dShort} to hear from faculty, preview courses, and get practical guidance on preparing a strong application. Registration is free and open now.`,
        `We're hosting a live ${brief.eventType.toLowerCase()} on ${fullDate}. Connect with our academic team to learn how flexible coursework fits into a busy schedule.`,
      ];
      return {
        kind: 'ad',
        channel,
        headline: truncateSafe(headlines[variation], spec.limits.headline),
        body: truncateSafe(bodies[variation], spec.limits.body),
        cta: 'Register for Free',
        displayUrl,
      };
    }

    // Email nurture
    const headlines = [
      `You're invited: ${prog} ${brief.eventType} (${dShort})`,
      `Join faculty live for ${brief.program} on ${dShort}`,
      `Save your seat: ${brief.title}`,
    ];
    const bodies = [
      `Hello,\n\nWe're hosting "${brief.title}" on ${fullDate} and would love for you to join us. This session is tailored for ${brief.audience} exploring the ${brief.program} at Connected University.\n\nWe'll cover the curriculum, flexible pacing, upcoming deadlines, and financial aid options — followed by live Q&A.\n\nQuestions ahead of time? Reply or write to ${INSTITUTION.admissionsEmail}.`,
      `Hello,\n\nIf you're comparing options for the ${brief.program}, our upcoming ${brief.eventType.toLowerCase()} on ${fullDate} is a practical next step.\n\nYou'll hear directly from faculty about real coursework, talk through transfer credits and timelines, and see how to prepare your application.\n\nReach us anytime at ${INSTITUTION.admissionsEmail}.`,
      `Hello,\n\nRegistration is open for Connected University's ${brief.eventType.toLowerCase()} on ${fullDate}.\n\nJoin our academic and advising team to walk through the ${brief.program} structure, cohort calendar, and tuition resources. There is no fee to attend and a recording will be shared with registrants.`,
    ];
    return {
      kind: 'ad',
      channel,
      headline: truncateSafe(headlines[variation], spec.limits.headline),
      body: truncateSafe(bodies[variation], spec.limits.body),
      cta: 'Reserve Your Seat',
      displayUrl,
    };
  }

  async generateLandingPage(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<LandingPageContent> {
    const variation = (options?.variation ?? 0) % 2;
    const fullDate = formatEventDate(brief.dateTime);
    const slug = slugify(`${brief.program}-${brief.eventType}-${shortDate(brief.dateTime)}`);

    const headlines = [
      brief.title,
      `Explore the ${brief.program} at Connected University`,
    ];
    const subheadlines = [
      `Join our live ${brief.eventType.toLowerCase()} on ${fullDate} designed for ${brief.audience}.`,
      `A practical 45-minute ${brief.eventType.toLowerCase()} with faculty and enrollment advisors.`,
    ];

    return {
      kind: 'landing_page',
      headline: headlines[variation],
      subheadline: subheadlines[variation],
      summary: `Get a clear overview of the ${brief.program} curriculum, course schedule, tuition transparency, and upcoming application deadlines. Ask faculty and admissions advisors your questions live — no commitment required.`,
      highlights: [
        `Curriculum overview led by ${brief.program} faculty`,
        `Realistic weekly workload and flexible scheduling breakdown`,
        `Application checklist, deadlines, and tuition resources`,
        `Open live Q&A with Connected University admissions advisors`,
      ],
      ctaLabel: 'Register for This Session',
      contactEmail: INSTITUTION.admissionsEmail,
      eventDateLabel: fullDate,
      slug,
    };
  }

  async generateRegistrationForm(
    brief: EventBrief,
    options?: { variation?: number }
  ): Promise<RegistrationFormContent> {
    const variation = (options?.variation ?? 0) % 2;
    const fullDate = formatEventDate(brief.dateTime);

    return {
      kind: 'registration_form',
      title: variation === 0 ? `Register: ${brief.title}` : `Save Your Spot — ${brief.program}`,
      intro: `Complete this quick form to receive the join link and calendar invite for ${fullDate}.`,
      submitLabel: 'Complete Registration',
      fields: [
        {
          id: 'first_name',
          label: 'First Name',
          type: 'text',
          required: true,
          enabled: true,
          placeholder: 'Jordan',
        },
        {
          id: 'last_name',
          label: 'Last Name',
          type: 'text',
          required: true,
          enabled: true,
          placeholder: 'Rivera',
        },
        {
          id: 'email',
          label: 'Email Address',
          type: 'email',
          required: true,
          enabled: true,
          placeholder: 'jordan.rivera@example.edu',
        },
        {
          id: 'start_term',
          label: 'Target Start Term',
          type: 'select',
          required: false,
          enabled: true,
          options: ['Spring 2027', 'Summer 2027', 'Fall 2027', 'Exploring Options'],
        },
        {
          id: 'email_consent',
          label: 'Email Communications Consent',
          type: 'email_consent',
          required: true,
          enabled: true,
          consentText: `I agree to receive event reminders and ${brief.program} admissions updates by email from Connected University. I can unsubscribe at any time.`,
        },
      ],
      confirmationMessage: `Thanks for registering for ${brief.title}. We sent your calendar invite from ${INSTITUTION.admissionsEmail}.`,
    };
  }
}
