import type {
  AppConfig,
  AssetContent,
  AuditEntry,
  Campaign,
  CampaignAsset,
  CampaignRecommendation,
  ChatResponse,
  ComplianceViolation,
  EventBrief,
  GeneratorProvider,
  LaunchReadiness,
  PendingChatAction,
  User,
} from './types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  violations?: ComplianceViolation[];
  readiness?: LaunchReadiness;
  data?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    payload?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.violations = payload?.violations as ComplianceViolation[] | undefined;
    this.readiness = payload?.readiness as LaunchReadiness | undefined;
    this.data = payload;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };

  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { error: text };
    }
  }

  if (!res.ok) {
    const msg =
      typeof json.error === 'string'
        ? json.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(msg, res.status, json);
  }

  return json as T;
}

export const api = {
  getConfig(): Promise<AppConfig> {
    return request<AppConfig>('/api/config');
  },

  createSession(userId: string): Promise<{ token: string; user: User }> {
    return request<{ token: string; user: User }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },

  listCampaigns(): Promise<{ campaigns: Campaign[] }> {
    return request<{ campaigns: Campaign[] }>('/api/campaigns');
  },

  getCampaign(
    id: string
  ): Promise<{ campaign: Campaign; readiness: LaunchReadiness }> {
    return request<{ campaign: Campaign; readiness: LaunchReadiness }>(
      `/api/campaigns/${id}`
    );
  },

  createCampaign(
    brief: EventBrief,
    provider: GeneratorProvider,
    autoRecommend = true
  ): Promise<{ campaign: Campaign }> {
    return request<{ campaign: Campaign }>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify({ brief, provider, autoRecommend }),
    });
  },

  updateBrief(id: string, brief: EventBrief): Promise<{ campaign: Campaign }> {
    return request<{ campaign: Campaign }>(`/api/campaigns/${id}/brief`, {
      method: 'PUT',
      body: JSON.stringify({ brief }),
    });
  },

  generateRecommendations(
    id: string,
    provider: GeneratorProvider
  ): Promise<{ campaign: Campaign }> {
    return request<{ campaign: Campaign }>(
      `/api/campaigns/${id}/recommendations`,
      {
        method: 'POST',
        body: JSON.stringify({ provider }),
      }
    );
  },

  updateRecommendations(
    id: string,
    recommendations: Array<
      Pick<CampaignRecommendation, 'id' | 'selected' | 'budget' | 'cpr'>
    >
  ): Promise<{ campaign: Campaign }> {
    return request<{ campaign: Campaign }>(
      `/api/campaigns/${id}/recommendations`,
      {
        method: 'PATCH',
        body: JSON.stringify({ recommendations }),
      }
    );
  },

  approvePlan(id: string): Promise<{ campaign: Campaign }> {
    return request<{ campaign: Campaign }>(`/api/campaigns/${id}/plan/approve`, {
      method: 'POST',
    });
  },

  generateDrafts(
    id: string,
    provider: GeneratorProvider
  ): Promise<{ campaign: Campaign; readiness: LaunchReadiness }> {
    return request<{ campaign: Campaign; readiness: LaunchReadiness }>(
      `/api/campaigns/${id}/drafts`,
      {
        method: 'POST',
        body: JSON.stringify({ provider }),
      }
    );
  },

  updateAsset(
    campaignId: string,
    assetId: string,
    content: AssetContent
  ): Promise<{
    asset: CampaignAsset;
    campaign: Campaign;
    readiness: LaunchReadiness;
  }> {
    return request(`/api/campaigns/${campaignId}/assets/${assetId}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
  },

  regenerateAsset(
    campaignId: string,
    assetId: string,
    provider: GeneratorProvider
  ): Promise<{
    asset: CampaignAsset;
    campaign: Campaign;
    readiness: LaunchReadiness;
  }> {
    return request(
      `/api/campaigns/${campaignId}/assets/${assetId}/regenerate`,
      {
        method: 'POST',
        body: JSON.stringify({ provider }),
      }
    );
  },

  approveAsset(
    campaignId: string,
    assetId: string
  ): Promise<{
    asset: CampaignAsset;
    campaign: Campaign;
    readiness: LaunchReadiness;
  }> {
    return request(`/api/campaigns/${campaignId}/assets/${assetId}/approve`, {
      method: 'POST',
    });
  },

  launchCampaign(
    campaignId: string
  ): Promise<{ campaign: Campaign; readiness: LaunchReadiness }> {
    return request(`/api/campaigns/${campaignId}/launch`, {
      method: 'POST',
      body: JSON.stringify({ confirmed: true }),
    });
  },

  listAuditLogs(params?: {
    campaignId?: string;
    action?: string;
    q?: string;
  }): Promise<{ auditLogs: AuditEntry[] }> {
    const query = new URLSearchParams();
    if (params?.campaignId) query.set('campaignId', params.campaignId);
    if (params?.action) query.set('action', params.action);
    if (params?.q) query.set('q', params.q);
    const qs = query.toString();
    return request<{ auditLogs: AuditEntry[] }>(
      `/api/audit${qs ? `?${qs}` : ''}`
    );
  },

  sendChatMessage(
    message: string,
    campaignId: string | undefined,
    provider: GeneratorProvider
  ): Promise<ChatResponse> {
    return request<ChatResponse>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ message, campaignId, provider }),
    });
  },

  confirmChatAction(
    action: PendingChatAction,
    provider: GeneratorProvider
  ): Promise<{ reply: string; campaign?: Campaign }> {
    return request('/api/chat/confirm', {
      method: 'POST',
      body: JSON.stringify({ action, provider }),
    });
  },
};
