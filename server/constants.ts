import type { ChannelId, User } from './types.ts';

export interface ChannelSpec {
  id: ChannelId;
  label: string;
  shortLabel: string;
  isPaid: boolean;
  defaultCpr: number;
  /** Baseline registrations when budget is $0 on non-paid channels. */
  baselineRegistrations: number;
  defaultBudgetShare: number;
  limits: {
    headline: number;
    body: number;
    cta: number;
  };
  bodyLabel: string;
  headlineLabel: string;
  urlPrefix: string;
}

export const INSTITUTION = {
  name: 'Connected University',
  domain: 'connected.example.edu',
  admissionsEmail: 'admissions@connected.example.edu',
  marketingEmail: 'marketing@connected.example.edu',
} as const;

export const SEEDED_USERS: User[] = [
  {
    id: 'user_maya',
    name: 'Maya Chen',
    email: 'maya.chen@connected.example.edu',
    title: 'Growth Marketing Manager',
    department: 'Enrollment Marketing',
    role: 'marketing',
    avatarInitials: 'MC',
  },
  {
    id: 'user_elena',
    name: 'Elena Ross',
    email: 'elena.ross@connected.example.edu',
    title: 'Director of Enrollment Marketing',
    department: 'Enrollment Marketing',
    role: 'marketing',
    avatarInitials: 'ER',
  },
  {
    id: 'user_david',
    name: 'David Park',
    email: 'david.park@connected.example.edu',
    title: 'Senior Admissions Advisor',
    department: 'Graduate Admissions',
    role: 'admissions_advisor',
    avatarInitials: 'DP',
  },
];

export const CHANNEL_SPECS: Record<ChannelId, ChannelSpec> = {
  google_search: {
    id: 'google_search',
    label: 'Google Search',
    shortLabel: 'Search',
    isPaid: true,
    defaultCpr: 38,
    baselineRegistrations: 0,
    defaultBudgetShare: 0.34,
    limits: {
      headline: 30,
      body: 90,
      cta: 25,
    },
    headlineLabel: 'Headline',
    bodyLabel: 'Description',
    urlPrefix: 'https://connected.example.edu/events/',
  },
  meta: {
    id: 'meta',
    label: 'Meta Ads (Instagram & Facebook)',
    shortLabel: 'Meta',
    isPaid: true,
    defaultCpr: 44,
    baselineRegistrations: 0,
    defaultBudgetShare: 0.28,
    limits: {
      headline: 40,
      body: 125,
      cta: 24,
    },
    headlineLabel: 'Headline',
    bodyLabel: 'Primary Text',
    urlPrefix: 'https://connected.example.edu/events/',
  },
  linkedin: {
    id: 'linkedin',
    label: 'LinkedIn Sponsored Content',
    shortLabel: 'LinkedIn',
    isPaid: true,
    defaultCpr: 64,
    baselineRegistrations: 0,
    defaultBudgetShare: 0.24,
    limits: {
      headline: 70,
      body: 150,
      cta: 24,
    },
    headlineLabel: 'Headline',
    bodyLabel: 'Introductory Text',
    urlPrefix: 'https://connected.example.edu/events/',
  },
  retargeting: {
    id: 'retargeting',
    label: 'Display Retargeting',
    shortLabel: 'Retargeting',
    isPaid: true,
    defaultCpr: 24,
    baselineRegistrations: 0,
    defaultBudgetShare: 0.14,
    limits: {
      headline: 35,
      body: 90,
      cta: 22,
    },
    headlineLabel: 'Headline',
    bodyLabel: 'Body Copy',
    urlPrefix: 'https://connected.example.edu/events/',
  },
  organic: {
    id: 'organic',
    label: 'Organic Social',
    shortLabel: 'Organic',
    isPaid: false,
    defaultCpr: 15,
    baselineRegistrations: 16,
    defaultBudgetShare: 0,
    limits: {
      headline: 80,
      body: 220,
      cta: 28,
    },
    headlineLabel: 'Post Title',
    bodyLabel: 'Caption',
    urlPrefix: 'https://connected.example.edu/events/',
  },
  email: {
    id: 'email',
    label: 'Email Nurture',
    shortLabel: 'Email',
    isPaid: false,
    defaultCpr: 10,
    baselineRegistrations: 28,
    defaultBudgetShare: 0,
    limits: {
      headline: 60,
      body: 400,
      cta: 28,
    },
    headlineLabel: 'Subject Line',
    bodyLabel: 'Email Body',
    urlPrefix: 'https://connected.example.edu/events/',
  },
};

export const CHANNEL_ORDER: ChannelId[] = [
  'google_search',
  'meta',
  'linkedin',
  'retargeting',
  'organic',
  'email',
];

export const EVENT_TYPES = [
  'Webinar',
  'Virtual Info Session',
  'Application Workshop',
  'Faculty Roundtable',
  'Campus Open House',
];

export const PROGRAMS = [
  'Online MBA',
  'M.S. in Data Science',
  'M.S. in Cybersecurity',
  'M.Ed. in Educational Leadership',
  'RN to BSN Online',
  'B.S. in Cloud Computing',
];

export function calculateEstimatedRegistrations(
  channel: ChannelId,
  budget: number,
  cpr: number,
  baselineRegistrations?: number
): number {
  const spec = CHANNEL_SPECS[channel];
  const safeBudget = Number.isFinite(budget) && budget > 0 ? budget : 0;
  const safeCpr = Number.isFinite(cpr) && cpr > 0 ? cpr : spec.defaultCpr;
  const baseline =
    typeof baselineRegistrations === 'number'
      ? baselineRegistrations
      : spec.baselineRegistrations;
  if (spec.isPaid) {
    return Math.floor(safeBudget / safeCpr);
  }
  return baseline + Math.floor(safeBudget / safeCpr);
}
