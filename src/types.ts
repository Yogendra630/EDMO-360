export type UserRole = 'marketing' | 'admissions_advisor';

export interface User {
  id: string;
  name: string;
  email: string;
  title: string;
  department: string;
  role: UserRole;
  avatarInitials: string;
}

export type ChannelId =
  | 'google_search'
  | 'meta'
  | 'linkedin'
  | 'retargeting'
  | 'organic'
  | 'email';

export type GeneratorProvider = 'template' | 'gemini';

export type CampaignStatus =
  | 'brief'
  | 'recommendations'
  | 'plan_approved'
  | 'in_review'
  | 'launched';

export type AssetType = 'ad' | 'landing_page' | 'registration_form';
export type AssetStatus = 'draft' | 'approved';

export interface ChannelSpec {
  id: ChannelId;
  label: string;
  shortLabel: string;
  isPaid: boolean;
  defaultCpr: number;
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

export interface EventBrief {
  eventType: string;
  program: string;
  title: string;
  dateTime: string;
  audience: string;
  registrationGoal: number;
  paidBudget: number;
}

export interface CampaignRecommendation {
  id: string;
  channel: ChannelId;
  channelLabel: string;
  isPaid: boolean;
  audience: string;
  reason: string;
  cpr: number;
  baselineRegistrations: number;
  budget: number;
  estimatedRegistrations: number;
  selected: boolean;
}

export interface AdAssetContent {
  kind: 'ad';
  channel: ChannelId;
  headline: string;
  body: string;
  cta: string;
  displayUrl?: string;
}

export interface LandingPageContent {
  kind: 'landing_page';
  headline: string;
  subheadline: string;
  summary: string;
  highlights: string[];
  ctaLabel: string;
  contactEmail: string;
  eventDateLabel: string;
  slug: string;
}

export type FormFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'select'
  | 'checkbox'
  | 'email_consent';

export interface RegistrationFormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  enabled: boolean;
  placeholder?: string;
  consentText?: string;
  options?: string[];
}

export interface RegistrationFormContent {
  kind: 'registration_form';
  title: string;
  intro: string;
  submitLabel: string;
  fields: RegistrationFormField[];
  confirmationMessage: string;
}

export type AssetContent =
  | AdAssetContent
  | LandingPageContent
  | RegistrationFormContent;

export interface ComplianceViolation {
  rule: 'channel_limit' | 'prohibited_promise' | 'missing_email_consent';
  field: string;
  message: string;
  matched?: string;
  limit?: number;
  actual?: number;
}

export interface CampaignAsset {
  id: string;
  campaignId: string;
  type: AssetType;
  channel?: ChannelId;
  name: string;
  status: AssetStatus;
  content: AssetContent;
  generatedBy: GeneratorProvider;
  revision: number;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  violations: ComplianceViolation[];
}

export interface LaunchManifestItem {
  assetId: string;
  name: string;
  type: AssetType;
  channel?: ChannelId;
  channelLabel: string;
  externalId: string;
  liveUrl: string;
  budget: number;
  estimatedRegistrations: number;
  launchedAt: string;
}

export interface CampaignLaunchRecord {
  launchedAt: string;
  launchedBy: string;
  launchedByEmail: string;
  totalBudget: number;
  totalEstimatedRegistrations: number;
  items: LaunchManifestItem[];
}

export interface LaunchReadiness {
  ready: boolean;
  reasons: string[];
  totalAssets: number;
  approvedAssets: number;
  blockedAssets: number;
}

export interface Campaign {
  id: string;
  brief: EventBrief;
  status: CampaignStatus;
  recommendations: CampaignRecommendation[];
  planApprovedAt?: string;
  planApprovedBy?: string;
  assets: CampaignAsset[];
  launch?: CampaignLaunchRecord;
  generatorUsed: GeneratorProvider;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  campaignId: string | null;
  campaignTitle?: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  action: string;
  summary: string;
}

export interface ProviderInfo {
  id: GeneratorProvider;
  label: string;
  available: boolean;
  note: string;
}

export interface AppConfig {
  institution: {
    name: string;
    domain: string;
    admissionsEmail: string;
    marketingEmail: string;
  };
  eventTypes: string[];
  programs: string[];
  channels: Record<ChannelId, ChannelSpec>;
  providers: {
    defaultProvider: GeneratorProvider;
    providers: ProviderInfo[];
  };
  demoUsers: User[];
}

export interface PendingChatAction {
  id: string;
  kind:
    | 'create_and_recommend'
    | 'approve_plan'
    | 'generate_drafts'
    | 'approve_all_eligible'
    | 'launch_campaign';
  label: string;
  description: string;
  requiresConfirmation: boolean;
  campaignId?: string;
  payload?: Record<string, unknown>;
}

export interface ChatResponse {
  reply: string;
  provider: GeneratorProvider;
  proposedAction?: PendingChatAction;
}

export type WorkspaceSection =
  | 'brief'
  | 'recommendations'
  | 'drafts'
  | 'launch'
  | 'audit';
