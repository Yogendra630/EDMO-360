import { randomUUID } from 'node:crypto';
import { EVENT_TYPES, PROGRAMS } from '../constants.ts';
import type { Campaign, ChatResponse, EventBrief, GeneratorProvider } from '../types.ts';

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function parseBriefFromMessage(message: string): Partial<EventBrief> | null {
  const lower = message.toLowerCase();
  const hasPlanIntent =
    /\b(plan|create|build|start|schedule|new|run)\b/i.test(message) &&
    /\b(webinar|session|workshop|roundtable|open house|event|campaign)\b/i.test(message);

  if (!hasPlanIntent) return null;

  let eventType = 'Webinar';
  for (const type of EVENT_TYPES) {
    if (lower.includes(type.toLowerCase())) {
      eventType = type;
      break;
    }
  }
  if (lower.includes('info session')) eventType = 'Virtual Info Session';
  if (lower.includes('workshop')) eventType = 'Application Workshop';
  if (lower.includes('roundtable')) eventType = 'Faculty Roundtable';
  if (lower.includes('open house')) eventType = 'Campus Open House';

  let program = 'Online MBA';
  for (const p of PROGRAMS) {
    const clean = p.toLowerCase().replace(/^m\.s\.\s+in\s+/, '').replace(/^m\.ed\.\s+in\s+/, '').replace(/^b\.s\.\s+in\s+/, '');
    if (lower.includes(p.toLowerCase()) || lower.includes(clean)) {
      program = p;
      break;
    }
  }
  if (lower.includes('mba')) program = 'Online MBA';
  if (lower.includes('data science')) program = 'M.S. in Data Science';
  if (lower.includes('cyber')) program = 'M.S. in Cybersecurity';
  if (lower.includes('nursing') || lower.includes('rn to bsn')) program = 'RN to BSN Online';
  if (lower.includes('education') || lower.includes('m.ed')) program = 'M.Ed. in Educational Leadership';
  if (lower.includes('cloud')) program = 'B.S. in Cloud Computing';

  let paidBudget = 3500;
  const budgetMatch = message.match(/\$\s*([\d,]+(?:\.\d+)?)/);
  if (budgetMatch) {
    paidBudget = Math.max(250, Math.round(Number(budgetMatch[1].replace(/,/g, ''))));
  } else {
    const kMatch = message.match(/(\d+(?:\.\d+)?)\s*k\b/i);
    if (kMatch) {
      paidBudget = Math.max(250, Math.round(Number(kMatch[1]) * 1000));
    }
  }

  let registrationGoal = Math.max(40, Math.round(paidBudget / 35));
  const goalMatch = message.match(/(\d+)\s+(registrations?|attendees?|rsvps?|sign-?ups?|leads?)/i);
  if (goalMatch) {
    registrationGoal = Math.max(10, Number(goalMatch[1]));
  }

  let dateTime = '2027-01-14T18:00';
  const dateMatch = message.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i
  );
  if (dateMatch) {
    const month = MONTH_MAP[dateMatch[1].toLowerCase()] ?? '01';
    const day = String(dateMatch[2]).padStart(2, '0');
    const year = dateMatch[3] ? Number(dateMatch[3]) : Number(month) >= 11 ? 2026 : 2027;
    dateTime = `${year}-${month}-${day}T18:00`;
  }

  const title = `${program} ${eventType}`;
  const audience =
    program === 'Online MBA'
      ? 'Working professionals with 3–10 years experience'
      : program.includes('RN')
        ? 'Licensed registered nurses seeking career advancement'
        : program.includes('Education')
          ? 'K–12 educators and aspiring school leaders'
          : 'Working technical professionals and career changers';

  return {
    eventType,
    program,
    title,
    dateTime,
    audience,
    registrationGoal,
    paidBudget,
  };
}

export function interpretPlannerMessage(
  message: string,
  activeCampaign: Campaign | undefined,
  provider: GeneratorProvider
): ChatResponse {
  const lower = message.toLowerCase();

  // 1. Plain-language new campaign creation + recommendation
  const parsedBrief = parseBriefFromMessage(message);
  if (parsedBrief) {
    return {
      reply: `I parsed a brief for **${parsedBrief.title}** with a **$${parsedBrief.paidBudget?.toLocaleString()}** paid budget and an estimated goal of **${parsedBrief.registrationGoal}** registrations. Confirm below to create the campaign and generate 6 channel recommendations.`,
      provider,
      proposedAction: {
        id: `act_${randomUUID().slice(0, 8)}`,
        kind: 'create_and_recommend',
        label: 'Create Brief & Generate Plan',
        description: `Create "${parsedBrief.title}" (${(parsedBrief.dateTime ?? '').slice(0, 10)}, $${parsedBrief.paidBudget?.toLocaleString()} paid budget) and generate 6 channel recommendations.`,
        requiresConfirmation: true,
        payload: { brief: parsedBrief },
      },
    };
  }

  if (!activeCampaign) {
    return {
      reply:
        'Select a campaign or describe a new one — for example: "Plan a webinar for the Online MBA on Jan 14 with $4,000".',
      provider,
    };
  }

  // 2. Approve plan
  if (/\bapprove\b.*\bplan\b/i.test(lower) || /\block\b.*\bplan\b/i.test(lower)) {
    const selected = activeCampaign.recommendations.filter((r) => r.selected);
    const totalPaid = selected
      .filter((r) => r.isPaid)
      .reduce((sum, r) => sum + r.budget, 0);
    return {
      reply: `Ready to approve the plan for **${activeCampaign.brief.title}** (${selected.length} selected channels, $${totalPaid.toLocaleString()} paid spend). Please confirm before I record your approval.`,
      provider,
      proposedAction: {
        id: `act_${randomUUID().slice(0, 8)}`,
        kind: 'approve_plan',
        label: 'Confirm Plan Approval',
        description: `Approve ${selected.length} selected channels for "${activeCampaign.brief.title}" ($${totalPaid.toLocaleString()} paid spend).`,
        requiresConfirmation: true,
        campaignId: activeCampaign.id,
      },
    };
  }

  // 3. Generate drafts
  if (/\b(generate|create|write|draft)\b.*\b(drafts?|assets?|copy|ads?|landing|form)\b/i.test(lower)) {
    if (!activeCampaign.planApprovedAt) {
      return {
        reply: `The plan for **${activeCampaign.brief.title}** must be approved before generating drafts. Confirm below to approve the plan first.`,
        provider,
        proposedAction: {
          id: `act_${randomUUID().slice(0, 8)}`,
          kind: 'approve_plan',
          label: 'Confirm Plan Approval',
          description: `Approve the current recommendations for "${activeCampaign.brief.title}" before generating drafts.`,
          requiresConfirmation: true,
          campaignId: activeCampaign.id,
        },
      };
    }

    return {
      reply: `I can generate fresh ad copy for every approved channel, plus the landing page and registration form using the **${provider === 'gemini' ? 'Gemini LLM' : 'Offline Template'}** generator.`,
      provider,
      proposedAction: {
        id: `act_${randomUUID().slice(0, 8)}`,
        kind: 'generate_drafts',
        label: 'Generate Campaign Drafts',
        description: `Create channel ad drafts, landing page, and registration form for "${activeCampaign.brief.title}".`,
        requiresConfirmation: true,
        campaignId: activeCampaign.id,
      },
    };
  }

  // 4. Approve all eligible assets
  if (/\bapprove\b.*\b(all|assets?|drafts?|everything|copy)\b/i.test(lower)) {
    const draftAssets = activeCampaign.assets.filter((a) => a.status !== 'approved');
    const compliantCount = draftAssets.filter((a) => a.violations.length === 0).length;
    const blockedCount = draftAssets.filter((a) => a.violations.length > 0).length;

    if (draftAssets.length === 0) {
      return {
        reply: `Every asset in **${activeCampaign.brief.title}** is already approved. You can ask to launch when you're ready.`,
        provider,
      };
    }

    return {
      reply:
        blockedCount > 0
          ? `Of ${draftAssets.length} pending assets, **${compliantCount}** pass compliance checks and **${blockedCount}** are blocked. Confirm below to approve only the compliant assets (blocked assets must be fixed first).`
          : `All **${compliantCount}** pending assets pass compliance checks. Confirm below to approve them.`,
      provider,
      proposedAction: {
        id: `act_${randomUUID().slice(0, 8)}`,
        kind: 'approve_all_eligible',
        label: `Approve ${compliantCount} Compliant Asset${compliantCount === 1 ? '' : 's'}`,
        description:
          blockedCount > 0
            ? `Approve ${compliantCount} compliant draft(s); leave ${blockedCount} non-compliant draft(s) blocked for review.`
            : `Approve all ${compliantCount} draft assets for "${activeCampaign.brief.title}".`,
        requiresConfirmation: true,
        campaignId: activeCampaign.id,
      },
    };
  }

  // 5. Launch campaign
  if (/\b(launch|publish|go live|ship)\b/i.test(lower)) {
    const total = activeCampaign.assets.length;
    const approved = activeCampaign.assets.filter((a) => a.status === 'approved').length;
    const blocked = activeCampaign.assets.filter((a) => a.violations.length > 0).length;

    if (activeCampaign.status === 'launched') {
      return {
        reply: `**${activeCampaign.brief.title}** is already live (launched ${new Date(activeCampaign.launch?.launchedAt ?? '').toLocaleDateString()}).`,
        provider,
      };
    }

    if (total === 0 || approved < total || blocked > 0) {
      return {
        reply: `I cannot launch **${activeCampaign.brief.title}** yet: ${approved}/${total} assets are approved and ${blocked} have compliance violations. Fix blocked drafts and approve every asset first.`,
        provider,
      };
    }

    return {
      reply: `All **${total} assets** are approved and pass compliance checks. Confirm below to launch **${activeCampaign.brief.title}** (simulated).`,
      provider,
      proposedAction: {
        id: `act_${randomUUID().slice(0, 8)}`,
        kind: 'launch_campaign',
        label: 'Confirm Campaign Launch',
        description: `Launch all ${total} approved assets for "${activeCampaign.brief.title}" to simulated channels.`,
        requiresConfirmation: true,
        campaignId: activeCampaign.id,
      },
    };
  }

  // 6. Status summary fallback
  const selected = activeCampaign.recommendations.filter((r) => r.selected);
  const approvedAssets = activeCampaign.assets.filter((a) => a.status === 'approved').length;
  const blockedAssets = activeCampaign.assets.filter((a) => a.violations.length > 0).length;

  return {
    reply: `**${activeCampaign.brief.title}** is currently in **${activeCampaign.status.replace('_', ' ')}**: ${selected.length} channels selected, ${approvedAssets}/${activeCampaign.assets.length} assets approved${blockedAssets > 0 ? `, ${blockedAssets} blocked by compliance checks` : ''}.\n\nTry saying:\n- "Plan a webinar for the Online MBA on Jan 14 with $4,000"\n- "Approve the plan"\n- "Generate drafts"\n- "Approve all compliant assets"\n- "Launch the campaign"`,
    provider,
  };
}
