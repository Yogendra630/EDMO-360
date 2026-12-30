import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateAssetCompliance } from './compliance.ts';
import {
  CHANNEL_SPECS,
  INSTITUTION,
  SEEDED_USERS,
  calculateEstimatedRegistrations,
} from './constants.ts';
import { formatEventDate } from './generators/templateGenerator.ts';
import type {
  AuditEntry,
  Campaign,
  CampaignAsset,
  SessionRecord,
  StoreSchema,
  User,
} from './types.ts';

function buildSeededStore(): StoreSchema {
  const now = new Date('2026-12-29T16:15:00.000Z');
  const mbaDate = '2027-01-14T18:00';
  const dsDate = '2026-12-10T17:30';

  const mbaCampaignId = 'cmp_online_mba_jan14';
  const dsCampaignId = 'cmp_ms_ds_dec10';

  const mbaAssets: CampaignAsset[] = [
    {
      id: 'ast_mba_google',
      campaignId: mbaCampaignId,
      type: 'ad',
      channel: 'google_search',
      name: 'Google Search Ad',
      status: 'draft',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-29T15:20:00.000Z',
      content: {
        kind: 'ad',
        channel: 'google_search',
        // Deliberately 36 chars so reviewers immediately experience Step 4 blocking on first click.
        headline: 'Connected U Online MBA Live Webinar!',
        body: 'Join Connected University on Jan 14. Meet Online MBA faculty and ask admissions questions.',
        cta: 'Reserve Your Seat',
        displayUrl: 'https://connected.example.edu/events/online-mba-webinar',
      },
      violations: [],
    },
    {
      id: 'ast_mba_meta',
      campaignId: mbaCampaignId,
      type: 'ad',
      channel: 'meta',
      name: 'Meta Ads Copy',
      status: 'approved',
      generatedBy: 'template',
      revision: 2,
      updatedAt: '2026-12-29T15:40:00.000Z',
      approvedAt: '2026-12-29T15:42:00.000Z',
      approvedBy: 'Maya Chen',
      content: {
        kind: 'ad',
        channel: 'meta',
        headline: 'Join Our Online MBA Webinar',
        body: 'Explore the Online MBA at Connected University on Jan 14. Meet faculty and review flexible course schedules live.',
        cta: 'Register Now',
        displayUrl: 'https://connected.example.edu/events/online-mba-webinar',
      },
      violations: [],
    },
    {
      id: 'ast_mba_linkedin',
      campaignId: mbaCampaignId,
      type: 'ad',
      channel: 'linkedin',
      name: 'LinkedIn Sponsored Copy',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-29T15:25:00.000Z',
      approvedAt: '2026-12-29T15:44:00.000Z',
      approvedBy: 'Elena Ross',
      content: {
        kind: 'ad',
        channel: 'linkedin',
        headline: 'Connected University Online MBA Webinar — Jan 14',
        body: 'Built for working professionals. Join faculty and advisors on Jan 14 to explore curriculum, pacing, and upcoming deadlines.',
        cta: 'Save My Spot',
        displayUrl: 'https://connected.example.edu/events/online-mba-webinar',
      },
      violations: [],
    },
    {
      id: 'ast_mba_email',
      campaignId: mbaCampaignId,
      type: 'ad',
      channel: 'email',
      name: 'Email Nurture Sequence',
      status: 'draft',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-29T15:28:00.000Z',
      content: {
        kind: 'ad',
        channel: 'email',
        headline: "You're invited: Online MBA Webinar (Jan 14)",
        body: `Hello,\n\nWe're hosting our Online MBA Winter Preview Webinar on ${formatEventDate(mbaDate)}. Join Connected University faculty and admissions advisors to review core courses, flexible pacing, and application timelines.\n\nQuestions ahead of the session? Write to ${INSTITUTION.admissionsEmail}.`,
        cta: 'Reserve Your Seat',
        displayUrl: 'https://connected.example.edu/events/online-mba-webinar',
      },
      violations: [],
    },
    {
      id: 'ast_mba_landing',
      campaignId: mbaCampaignId,
      type: 'landing_page',
      name: 'Event Landing Page',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-29T15:30:00.000Z',
      approvedAt: '2026-12-29T15:46:00.000Z',
      approvedBy: 'Maya Chen',
      content: {
        kind: 'landing_page',
        headline: 'Online MBA Winter Preview Webinar',
        subheadline: `Join our live 45-minute webinar on ${formatEventDate(mbaDate)} for mid-career professionals.`,
        summary:
          'Walk through the Online MBA curriculum, weekly workload, tuition breakdown, and application milestones with Connected University faculty and advisors. Bring your questions for open live Q&A.',
        highlights: [
          'Core leadership & analytics curriculum overview with program faculty',
          'Weekly time commitment and asynchronous scheduling details',
          'Application checklist, deadlines, and tuition payment options',
          'Live Q&A with Connected University admissions advisors',
        ],
        ctaLabel: 'Register for This Session',
        contactEmail: INSTITUTION.admissionsEmail,
        eventDateLabel: formatEventDate(mbaDate),
        slug: 'online-mba-webinar-jan-14',
      },
      violations: [],
    },
    {
      id: 'ast_mba_form',
      campaignId: mbaCampaignId,
      type: 'registration_form',
      name: 'Registration Form',
      status: 'draft',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-29T15:32:00.000Z',
      content: {
        kind: 'registration_form',
        title: 'Register: Online MBA Winter Preview Webinar',
        intro: 'Submit your details to receive the Zoom link and calendar invite.',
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
            options: ['Spring 2027', 'Summer 2027', 'Fall 2027'],
          },
          {
            id: 'email_consent',
            label: 'Email Communications Consent',
            type: 'email_consent',
            required: true,
            enabled: true,
            consentText:
              'I agree to receive event reminders and Online MBA admissions updates by email from Connected University. I can unsubscribe at any time.',
          },
        ],
        confirmationMessage: `You're registered! Check your inbox for an invite from ${INSTITUTION.admissionsEmail}.`,
      },
      violations: [],
    },
  ];

  for (const asset of mbaAssets) {
    asset.violations = evaluateAssetCompliance(asset.content);
  }

  const mbaCampaign: Campaign = {
    id: mbaCampaignId,
    brief: {
      eventType: 'Webinar',
      program: 'Online MBA',
      title: 'Online MBA Winter Preview Webinar',
      dateTime: mbaDate,
      audience: 'Working professionals with 3–10 years experience',
      registrationGoal: 120,
      paidBudget: 4000,
    },
    status: 'in_review',
    recommendations: [
      {
        id: 'rec_mba_google',
        channel: 'google_search',
        channelLabel: CHANNEL_SPECS.google_search.label,
        isPaid: true,
        audience: 'High-intent searchers: "Online MBA", flexible MBA programs',
        reason: 'Captures active prospective students comparing online MBA info sessions before the January deadline.',
        cpr: 38,
        baselineRegistrations: 0,
        budget: 1400,
        estimatedRegistrations: calculateEstimatedRegistrations('google_search', 1400, 38),
        selected: true,
      },
      {
        id: 'rec_mba_meta',
        channel: 'meta',
        channelLabel: CHANNEL_SPECS.meta.label,
        isPaid: true,
        audience: 'Working professionals (ages 26–45, US metros)',
        reason: 'Strong mid-funnel discovery and RSVP reminders across Instagram and Facebook feeds.',
        cpr: 44,
        baselineRegistrations: 0,
        budget: 1200,
        estimatedRegistrations: calculateEstimatedRegistrations('meta', 1200, 44),
        selected: true,
      },
      {
        id: 'rec_mba_linkedin',
        channel: 'linkedin',
        channelLabel: CHANNEL_SPECS.linkedin.label,
        isPaid: true,
        audience: 'Managers, analysts, and project leads with bachelor’s degrees',
        reason: 'Highest degree-intent lead quality among working professionals targeting leadership advancement.',
        cpr: 64,
        baselineRegistrations: 0,
        budget: 1400,
        estimatedRegistrations: calculateEstimatedRegistrations('linkedin', 1400, 64),
        selected: true,
      },
      {
        id: 'rec_mba_retargeting',
        channel: 'retargeting',
        channelLabel: CHANNEL_SPECS.retargeting.label,
        isPaid: true,
        audience: 'Visitors to Online MBA pages (last 60 days)',
        reason: 'Low cost per registration option to recapture warm visitors who did not finish inquiring.',
        cpr: 24,
        baselineRegistrations: 0,
        budget: 0,
        estimatedRegistrations: 0,
        selected: false,
      },
      {
        id: 'rec_mba_organic',
        channel: 'organic',
        channelLabel: CHANNEL_SPECS.organic.label,
        isPaid: false,
        audience: 'Connected University alumni and faculty channels',
        reason: 'Zero-cost amplification through trusted faculty and alumni posts.',
        cpr: 15,
        baselineRegistrations: 16,
        budget: 0,
        estimatedRegistrations: 16,
        selected: false,
      },
      {
        id: 'rec_mba_email',
        channel: 'email',
        channelLabel: CHANNEL_SPECS.email.label,
        isPaid: false,
        audience: 'Opted-in CRM inquiry list for business programs',
        reason: 'Highest conversion rate to live attendance from existing opted-in prospects.',
        cpr: 10,
        baselineRegistrations: 28,
        budget: 0,
        estimatedRegistrations: 28,
        selected: true,
      },
    ],
    planApprovedAt: '2026-12-29T15:18:00.000Z',
    planApprovedBy: 'Maya Chen',
    assets: mbaAssets,
    generatorUsed: 'template',
    createdAt: '2026-12-29T15:05:00.000Z',
    updatedAt: now.toISOString(),
    createdBy: 'Maya Chen',
  };

  const dsAssets: CampaignAsset[] = [
    {
      id: 'ast_ds_google',
      campaignId: dsCampaignId,
      type: 'ad',
      channel: 'google_search',
      name: 'Google Search Ad',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-01T14:20:00.000Z',
      approvedAt: '2026-12-01T16:00:00.000Z',
      approvedBy: 'Elena Ross',
      content: {
        kind: 'ad',
        channel: 'google_search',
        headline: 'M.S. Data Science Info Session',
        body: 'Join Connected University on Dec 10. Meet faculty and explore applied analytics courses.',
        cta: 'Reserve Your Seat',
        displayUrl: 'https://connected.example.edu/events/ms-data-science-session',
      },
      violations: [],
    },
    {
      id: 'ast_ds_retargeting',
      campaignId: dsCampaignId,
      type: 'ad',
      channel: 'retargeting',
      name: 'Display Retargeting Copy',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-01T14:25:00.000Z',
      approvedAt: '2026-12-01T16:04:00.000Z',
      approvedBy: 'Elena Ross',
      content: {
        kind: 'ad',
        channel: 'retargeting',
        headline: 'M.S. Data Science Live Q&A',
        body: 'Questions on prerequisites or capstone projects? Join our faculty session on Dec 10.',
        cta: 'Complete RSVP',
        displayUrl: 'https://connected.example.edu/events/ms-data-science-session',
      },
      violations: [],
    },
    {
      id: 'ast_ds_landing',
      campaignId: dsCampaignId,
      type: 'landing_page',
      name: 'Event Landing Page',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-01T14:30:00.000Z',
      approvedAt: '2026-12-01T16:10:00.000Z',
      approvedBy: 'Maya Chen',
      content: {
        kind: 'landing_page',
        headline: 'M.S. in Data Science Faculty Info Session',
        subheadline: `Live walkthrough of coursework and prerequisite pathways on ${formatEventDate(dsDate)}.`,
        summary:
          'Meet the Data Science graduate faculty, review Python and statistics readiness options, and discuss spring cohort scheduling with admissions advisors.',
        highlights: [
          'Applied machine learning and capstone project overview',
          'Bridge options for non-CS STEM applicants',
          'Spring 2027 deadline checklist and tuition summary',
          'Live Q&A with faculty and advisors',
        ],
        ctaLabel: 'Save My Seat',
        contactEmail: INSTITUTION.admissionsEmail,
        eventDateLabel: formatEventDate(dsDate),
        slug: 'ms-data-science-info-session',
      },
      violations: [],
    },
    {
      id: 'ast_ds_form',
      campaignId: dsCampaignId,
      type: 'registration_form',
      name: 'Registration Form',
      status: 'approved',
      generatedBy: 'template',
      revision: 1,
      updatedAt: '2026-12-01T14:32:00.000Z',
      approvedAt: '2026-12-01T16:12:00.000Z',
      approvedBy: 'Maya Chen',
      content: {
        kind: 'registration_form',
        title: 'Register: M.S. in Data Science Info Session',
        intro: 'Receive the session link and slide deck summary after the event.',
        submitLabel: 'Complete Registration',
        fields: [
          { id: 'first_name', label: 'First Name', type: 'text', required: true, enabled: true },
          { id: 'last_name', label: 'Last Name', type: 'text', required: true, enabled: true },
          { id: 'email', label: 'Email Address', type: 'email', required: true, enabled: true },
          {
            id: 'email_consent',
            label: 'Email Communications Consent',
            type: 'email_consent',
            required: true,
            enabled: true,
            consentText:
              'I agree to receive event reminders and M.S. in Data Science updates from Connected University.',
          },
        ],
        confirmationMessage: `Thanks for registering! Check ${INSTITUTION.admissionsEmail} for updates.`,
      },
      violations: [],
    },
  ];

  const dsCampaign: Campaign = {
    id: dsCampaignId,
    brief: {
      eventType: 'Virtual Info Session',
      program: 'M.S. in Data Science',
      title: 'M.S. in Data Science Faculty Info Session',
      dateTime: dsDate,
      audience: 'Analysts, engineers, and STEM graduates',
      registrationGoal: 85,
      paidBudget: 2500,
    },
    status: 'launched',
    recommendations: [
      {
        id: 'rec_ds_google',
        channel: 'google_search',
        channelLabel: CHANNEL_SPECS.google_search.label,
        isPaid: true,
        audience: 'High-intent searchers: online M.S. Data Science',
        reason: 'Strong search demand ahead of spring cohort deadline.',
        cpr: 38,
        baselineRegistrations: 0,
        budget: 1700,
        estimatedRegistrations: calculateEstimatedRegistrations('google_search', 1700, 38),
        selected: true,
      },
      {
        id: 'rec_ds_retargeting',
        channel: 'retargeting',
        channelLabel: CHANNEL_SPECS.retargeting.label,
        isPaid: true,
        audience: 'Recent Data Science program page visitors',
        reason: 'Converts high-intent return visitors at the lowest paid CPR.',
        cpr: 24,
        baselineRegistrations: 0,
        budget: 800,
        estimatedRegistrations: calculateEstimatedRegistrations('retargeting', 800, 24),
        selected: true,
      },
    ],
    planApprovedAt: '2026-12-01T13:50:00.000Z',
    planApprovedBy: 'Elena Ross',
    assets: dsAssets,
    launch: {
      launchedAt: '2026-12-02T10:15:00.000Z',
      launchedBy: 'Elena Ross',
      launchedByEmail: 'elena.ross@connected.example.edu',
      totalBudget: 2500,
      totalEstimatedRegistrations: 77,
      items: [
        {
          assetId: 'ast_ds_google',
          name: 'Google Search Ad',
          type: 'ad',
          channel: 'google_search',
          channelLabel: 'Google Search',
          externalId: 'GADS-2026-8812',
          liveUrl: 'https://connected.example.edu/events/ms-data-science-info-session?utm_source=google_search',
          budget: 1700,
          estimatedRegistrations: 44,
          launchedAt: '2026-12-02T10:15:00.000Z',
        },
        {
          assetId: 'ast_ds_retargeting',
          name: 'Display Retargeting Copy',
          type: 'ad',
          channel: 'retargeting',
          channelLabel: 'Display Retargeting',
          externalId: 'RTG-2026-4409',
          liveUrl: 'https://connected.example.edu/events/ms-data-science-info-session?utm_source=retargeting',
          budget: 800,
          estimatedRegistrations: 33,
          launchedAt: '2026-12-02T10:15:00.000Z',
        },
        {
          assetId: 'ast_ds_landing',
          name: 'Event Landing Page',
          type: 'landing_page',
          channelLabel: 'Web Landing Page',
          externalId: 'LP-2026-1092',
          liveUrl: 'https://connected.example.edu/events/ms-data-science-info-session',
          budget: 0,
          estimatedRegistrations: 0,
          launchedAt: '2026-12-02T10:15:00.000Z',
        },
        {
          assetId: 'ast_ds_form',
          name: 'Registration Form',
          type: 'registration_form',
          channelLabel: 'Admissions CRM Form',
          externalId: 'FRM-2026-3041',
          liveUrl: 'https://connected.example.edu/events/ms-data-science-info-session#register',
          budget: 0,
          estimatedRegistrations: 0,
          launchedAt: '2026-12-02T10:15:00.000Z',
        },
      ],
    },
    generatorUsed: 'template',
    createdAt: '2026-12-01T13:15:00.000Z',
    updatedAt: '2026-12-02T10:15:00.000Z',
    createdBy: 'Elena Ross',
  };

  const auditLogs: AuditEntry[] = [
    {
      id: 'aud_seed_1',
      timestamp: '2026-12-29T15:46:00.000Z',
      campaignId: mbaCampaignId,
      campaignTitle: mbaCampaign.brief.title,
      userId: 'user_maya',
      userName: 'Maya Chen',
      userEmail: 'maya.chen@connected.example.edu',
      userRole: 'marketing',
      action: 'asset.approved',
      summary: 'Approved Event Landing Page after compliance review.',
    },
    {
      id: 'aud_seed_2',
      timestamp: '2026-12-29T15:44:00.000Z',
      campaignId: mbaCampaignId,
      campaignTitle: mbaCampaign.brief.title,
      userId: 'user_elena',
      userName: 'Elena Ross',
      userEmail: 'elena.ross@connected.example.edu',
      userRole: 'marketing',
      action: 'asset.approved',
      summary: 'Approved LinkedIn Sponsored Copy.',
    },
    {
      id: 'aud_seed_3',
      timestamp: '2026-12-29T15:42:00.000Z',
      campaignId: mbaCampaignId,
      campaignTitle: mbaCampaign.brief.title,
      userId: 'user_maya',
      userName: 'Maya Chen',
      userEmail: 'maya.chen@connected.example.edu',
      userRole: 'marketing',
      action: 'asset.approved',
      summary: 'Approved Meta Ads Copy (revision 2).',
    },
    {
      id: 'aud_seed_4',
      timestamp: '2026-12-29T15:18:00.000Z',
      campaignId: mbaCampaignId,
      campaignTitle: mbaCampaign.brief.title,
      userId: 'user_maya',
      userName: 'Maya Chen',
      userEmail: 'maya.chen@connected.example.edu',
      userRole: 'marketing',
      action: 'plan.approved',
      summary: 'Approved campaign plan with 4 selected channels ($4,000 paid budget).',
    },
    {
      id: 'aud_seed_5',
      timestamp: '2026-12-29T15:05:00.000Z',
      campaignId: mbaCampaignId,
      campaignTitle: mbaCampaign.brief.title,
      userId: 'user_maya',
      userName: 'Maya Chen',
      userEmail: 'maya.chen@connected.example.edu',
      userRole: 'marketing',
      action: 'campaign.created',
      summary: 'Created brief for Online MBA Winter Preview Webinar ($4,000 budget, goal 120 registrations).',
    },
    {
      id: 'aud_seed_6',
      timestamp: '2026-12-02T10:15:00.000Z',
      campaignId: dsCampaignId,
      campaignTitle: dsCampaign.brief.title,
      userId: 'user_elena',
      userName: 'Elena Ross',
      userEmail: 'elena.ross@connected.example.edu',
      userRole: 'marketing',
      action: 'campaign.launched',
      summary: 'Launched 4 approved assets across Google Search, Display Retargeting, Landing Page, and Registration Form.',
    },
  ];

  return {
    version: 1,
    users: SEEDED_USERS,
    campaigns: [mbaCampaign, dsCampaign],
    auditLogs,
    sessions: [],
  };
}

export class JsonFileStore {
  readonly filePath: string;
  private state: StoreSchema;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): StoreSchema {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });

    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as StoreSchema;
      if (parsed && Array.isArray(parsed.campaigns) && Array.isArray(parsed.auditLogs)) {
        // Ensure seeded demo users stay present.
        if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
          parsed.users = SEEDED_USERS;
        }
        if (!Array.isArray(parsed.sessions)) {
          parsed.sessions = [];
        }
        return parsed;
      }
    }

    const seeded = buildSeededStore();
    this.persistState(seeded);
    return seeded;
  }

  private persistState(data: StoreSchema): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.${randomUUID().slice(0, 8)}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, this.filePath);
  }

  private save(): void {
    this.persistState(this.state);
  }

  getUsers(): User[] {
    return this.state.users;
  }

  getUserById(userId: string): User | undefined {
    return this.state.users.find((u) => u.id === userId);
  }

  createSession(userId: string): SessionRecord {
    const record: SessionRecord = {
      token: randomBytes(24).toString('hex'),
      userId,
      createdAt: new Date().toISOString(),
    };
    this.state.sessions.push(record);
    // Keep session history bounded cleanly.
    if (this.state.sessions.length > 200) {
      this.state.sessions = this.state.sessions.slice(-200);
    }
    this.save();
    return record;
  }

  getUserByToken(token: string): User | undefined {
    const session = this.state.sessions.find((s) => s.token === token);
    if (!session) return undefined;
    return this.getUserById(session.userId);
  }

  deleteSession(token: string): void {
    this.state.sessions = this.state.sessions.filter((s) => s.token !== token);
    this.save();
  }

  listCampaigns(): Campaign[] {
    return [...this.state.campaigns].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  getCampaignById(id: string): Campaign | undefined {
    return this.state.campaigns.find((c) => c.id === id);
  }

  addCampaign(campaign: Campaign): Campaign {
    this.state.campaigns.unshift(campaign);
    this.save();
    return campaign;
  }

  updateCampaign(campaign: Campaign): Campaign {
    const index = this.state.campaigns.findIndex((c) => c.id === campaign.id);
    if (index === -1) {
      throw new Error(`Campaign not found: ${campaign.id}`);
    }
    campaign.updatedAt = new Date().toISOString();
    this.state.campaigns[index] = campaign;
    this.save();
    return campaign;
  }

  deleteCampaign(id: string): boolean {
    const prev = this.state.campaigns.length;
    this.state.campaigns = this.state.campaigns.filter((c) => c.id !== id);
    if (this.state.campaigns.length !== prev) {
      this.save();
      return true;
    }
    return false;
  }

  logAudit(entry: Omit<AuditEntry, 'id' | 'timestamp'>): AuditEntry {
    const record: AuditEntry = {
      ...entry,
      id: `aud_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(record);
    this.save();
    return record;
  }

  listAuditLogs(filters?: { campaignId?: string; action?: string; q?: string }): AuditEntry[] {
    let entries = [...this.state.auditLogs];
    if (filters?.campaignId) {
      entries = entries.filter((e) => e.campaignId === filters.campaignId);
    }
    if (filters?.action && filters.action !== 'all') {
      entries = entries.filter((e) => e.action.startsWith(filters.action!) || e.action === filters.action);
    }
    if (filters?.q) {
      const needle = filters.q.toLowerCase();
      entries = entries.filter(
        (e) =>
          e.summary.toLowerCase().includes(needle) ||
          e.userName.toLowerCase().includes(needle) ||
          e.userEmail.toLowerCase().includes(needle) ||
          e.action.toLowerCase().includes(needle) ||
          (e.campaignTitle?.toLowerCase().includes(needle) ?? false)
      );
    }
    return entries;
  }
}
