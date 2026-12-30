import { useEffect, useMemo, useState } from 'react';
import { ApiError, api, setAuthToken } from './api';
import { AccessRestrictedView } from './components/AccessRestrictedView';
import { AuditLogView } from './components/AuditLogView';
import { BriefView } from './components/BriefView';
import { ChatPanel } from './components/ChatPanel';
import { DraftsView } from './components/DraftsView';
import { Header } from './components/Header';
import { LaunchView } from './components/LaunchView';
import { RecommendationsView } from './components/RecommendationsView';
import { Sidebar } from './components/Sidebar';
import type {
  AppConfig,
  AssetContent,
  Campaign,
  CampaignRecommendation,
  EventBrief,
  GeneratorProvider,
  LaunchReadiness,
  User,
  WorkspaceSection,
} from './types';

function computeClientReadiness(campaign: Campaign | null): LaunchReadiness {
  if (!campaign) {
    return {
      ready: false,
      reasons: ['No campaign selected.'],
      totalAssets: 0,
      approvedAssets: 0,
      blockedAssets: 0,
    };
  }
  const reasons: string[] = [];
  if (!campaign.planApprovedAt) reasons.push('Campaign plan has not been approved yet.');
  const selected = campaign.recommendations.filter((r) => r.selected);
  if (selected.length === 0) reasons.push('No channels selected.');
  if (!campaign.assets.some((a) => a.type === 'landing_page'))
    reasons.push('Landing page asset is missing.');
  if (!campaign.assets.some((a) => a.type === 'registration_form'))
    reasons.push('Registration form asset is missing.');
  for (const rec of selected) {
    if (!campaign.assets.some((a) => a.type === 'ad' && a.channel === rec.channel)) {
      reasons.push(`Ad copy draft is missing for ${rec.channelLabel}.`);
    }
  }
  const unapproved = campaign.assets.filter((a) => a.status !== 'approved');
  if (unapproved.length > 0) {
    reasons.push(
      `${unapproved.length} asset${unapproved.length === 1 ? ' is' : 's are'} not yet approved.`
    );
  }
  const blocked = campaign.assets.filter((a) => a.violations.length > 0);
  if (blocked.length > 0) {
    reasons.push(
      `${blocked.length} asset${blocked.length === 1 ? ' has' : 's have'} compliance violations.`
    );
  }
  return {
    ready: reasons.length === 0 && campaign.assets.length > 0,
    reasons,
    totalAssets: campaign.assets.length,
    approvedAssets: campaign.assets.filter((a) => a.status === 'approved').length,
    blockedAssets: blocked.length,
  };
}

export default function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('drafts');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [provider, setProvider] = useState<GeneratorProvider>('template');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [accessError, setAccessError] = useState<string | null>(null);

  function showToast(kind: 'ok' | 'error', text: string) {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }

  async function loadWorkspaceForUser(userId: string) {
    setLoading(true);
    setAccessError(null);
    try {
      const session = await api.createSession(userId);
      setAuthToken(session.token);
      setCurrentUser(session.user);

      try {
        const res = await api.listCampaigns();
        setCampaigns(res.campaigns);
        if (res.campaigns.length > 0) {
          const first = res.campaigns[0];
          setActiveCampaignId((prev) =>
            prev && res.campaigns.some((c) => c.id === prev) ? prev : first.id
          );
          if (first.status === 'launched') setActiveSection('launch');
          else if (first.assets.length > 0) setActiveSection('drafts');
          else if (first.recommendations.length > 0) setActiveSection('recommendations');
          else setActiveSection('brief');
        } else {
          setIsCreatingNew(true);
          setActiveSection('brief');
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          setCampaigns([]);
          setAccessError(err.message);
          setChatOpen(false);
        } else {
          throw err;
        }
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to initialize workspace.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function boot() {
      try {
        const cfg = await api.getConfig();
        setConfig(cfg);
        setProvider(cfg.providers.defaultProvider);
        const defaultUser =
          cfg.demoUsers.find((u) => u.role === 'marketing') ?? cfg.demoUsers[0];
        if (defaultUser) {
          await loadWorkspaceForUser(defaultUser.id);
        }
      } catch (err) {
        showToast(
          'error',
          err instanceof Error ? err.message : 'Failed to connect to server.'
        );
        setLoading(false);
      }
    }
    void boot();
  }, []);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeCampaignId) ?? null,
    [campaigns, activeCampaignId]
  );

  const readiness = useMemo(
    () => computeClientReadiness(activeCampaign),
    [activeCampaign]
  );

  function upsertCampaign(updated: Campaign, selectIt = false) {
    setCampaigns((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      if (exists) return prev.map((c) => (c.id === updated.id ? updated : c));
      return [updated, ...prev];
    });
    if (selectIt) {
      setActiveCampaignId(updated.id);
      setIsCreatingNew(false);
      if (updated.status === 'launched') setActiveSection('launch');
      else if (updated.assets.length > 0) setActiveSection('drafts');
      else if (updated.recommendations.length > 0) setActiveSection('recommendations');
      else setActiveSection('brief');
    }
  }

  async function handleCreateCampaign(brief: EventBrief) {
    setSaving(true);
    try {
      const res = await api.createCampaign(brief, provider, true);
      upsertCampaign(res.campaign, true);
      setActiveSection('recommendations');
      showToast('ok', `Created brief and generated ${res.campaign.recommendations.length} options.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBrief(campaignId: string, brief: EventBrief) {
    setSaving(true);
    try {
      const res = await api.updateBrief(campaignId, brief);
      upsertCampaign(res.campaign);
      showToast('ok', 'Event brief updated.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRegeneratePlan() {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.generateRecommendations(activeCampaign.id, provider);
      upsertCampaign(res.campaign);
      showToast('ok', 'Regenerated campaign channel recommendations.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to regenerate plan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRecommendations(
    recs: Array<Pick<CampaignRecommendation, 'id' | 'selected' | 'budget' | 'cpr'>>
  ) {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.updateRecommendations(activeCampaign.id, recs);
      upsertCampaign(res.campaign);
      showToast('ok', 'Saved channel selection and budgets.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to save plan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleApprovePlan() {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.approvePlan(activeCampaign.id);
      upsertCampaign(res.campaign);
      showToast('ok', 'Campaign plan approved.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to approve plan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateDrafts() {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.generateDrafts(activeCampaign.id, provider);
      upsertCampaign(res.campaign);
      setActiveSection('drafts');
      showToast('ok', `Generated ${res.campaign.assets.length} draft assets.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to generate drafts.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAsset(assetId: string, content: AssetContent) {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.updateAsset(activeCampaign.id, assetId, content);
      upsertCampaign(res.campaign);
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateAsset(assetId: string) {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.regenerateAsset(activeCampaign.id, assetId, provider);
      upsertCampaign(res.campaign);
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveAsset(assetId: string) {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.approveAsset(activeCampaign.id, assetId);
      upsertCampaign(res.campaign);
      showToast('ok', `Approved ${res.asset.name}.`);
    } catch (err) {
      if (err instanceof ApiError && err.data?.campaign) {
        upsertCampaign(err.data.campaign as Campaign);
      }
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmLaunch() {
    if (!activeCampaign) return;
    setSaving(true);
    try {
      const res = await api.launchCampaign(activeCampaign.id);
      upsertCampaign(res.campaign);
      showToast('ok', 'Campaign launched (simulated).');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Launch blocked.');
    } finally {
      setSaving(false);
    }
  }

  const isAdvisor = currentUser?.role === 'admissions_advisor' || Boolean(accessError);

  return (
    <div className="flex h-screen overflow-hidden bg-[#F7F8FA] text-[#0F172A]">
      <Sidebar
        campaigns={campaigns}
        activeCampaignId={activeCampaignId}
        activeSection={activeSection}
        currentUser={currentUser}
        demoUsers={config?.demoUsers ?? []}
        isOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectCampaign={(id) => {
          const found = campaigns.find((c) => c.id === id);
          setActiveCampaignId(id);
          setIsCreatingNew(false);
          if (found?.status === 'launched') setActiveSection('launch');
          else if (found && found.assets.length > 0) setActiveSection('drafts');
          else if (found && found.recommendations.length > 0)
            setActiveSection('recommendations');
          else setActiveSection('brief');
        }}
        onNewCampaign={() => {
          setIsCreatingNew(true);
          setActiveSection('brief');
        }}
        onOpenAudit={() => {
          setIsCreatingNew(false);
          setActiveSection('audit');
        }}
        onSwitchUser={(userId) => void loadWorkspaceForUser(userId)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          campaign={activeCampaign}
          activeSection={activeSection}
          isCreatingNew={isCreatingNew}
          chatOpen={chatOpen}
          isAdvisor={isAdvisor}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectSection={setActiveSection}
          onToggleChat={() => setChatOpen((prev) => !prev)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {loading || !config ? (
            <div className="mx-auto max-w-4xl py-16 text-center text-[14px] text-[#64748B]">
              Loading EDMO 360 workspace…
            </div>
          ) : isAdvisor && currentUser ? (
            <AccessRestrictedView
              user={currentUser}
              initialServerError={
                accessError ?? 'Admissions advisors cannot access the Campaign Planner.'
              }
              onSwitchToMarketing={() => {
                const marketing = config.demoUsers.find((u) => u.role === 'marketing');
                if (marketing) void loadWorkspaceForUser(marketing.id);
              }}
            />
          ) : activeSection === 'audit' ? (
            <AuditLogView />
          ) : isCreatingNew || !activeCampaign || activeSection === 'brief' ? (
            <BriefView
              config={config}
              campaign={activeCampaign}
              isCreatingNew={isCreatingNew || !activeCampaign}
              provider={provider}
              onChangeProvider={setProvider}
              saving={saving}
              onSubmitNew={handleCreateCampaign}
              onSaveBrief={handleSaveBrief}
              onProceedToRecommendations={() => setActiveSection('recommendations')}
            />
          ) : activeSection === 'recommendations' ? (
            <RecommendationsView
              campaign={activeCampaign}
              config={config}
              provider={provider}
              onChangeProvider={setProvider}
              saving={saving}
              onRegeneratePlan={handleRegeneratePlan}
              onSaveRecommendations={handleSaveRecommendations}
              onApprovePlan={handleApprovePlan}
              onGenerateDrafts={handleGenerateDrafts}
              onOpenDrafts={() => setActiveSection('drafts')}
            />
          ) : activeSection === 'drafts' ? (
            <DraftsView
              campaign={activeCampaign}
              config={config}
              provider={provider}
              onChangeProvider={setProvider}
              saving={saving}
              onGenerateAllDrafts={handleGenerateDrafts}
              onSaveAsset={handleSaveAsset}
              onRegenerateAsset={handleRegenerateAsset}
              onApproveAsset={handleApproveAsset}
              onGoToLaunch={() => setActiveSection('launch')}
            />
          ) : (
            <LaunchView
              campaign={activeCampaign}
              readiness={readiness}
              saving={saving}
              onConfirmLaunch={handleConfirmLaunch}
              onOpenDrafts={() => setActiveSection('drafts')}
            />
          )}
        </main>
      </div>

      {!isAdvisor && (
        <ChatPanel
          open={chatOpen}
          activeCampaign={activeCampaign}
          provider={provider}
          onClose={() => setChatOpen(false)}
          onCampaignMutated={(updated, selectIt) => upsertCampaign(updated, selectIt)}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 rounded-md border px-4 py-2.5 text-[13px] font-medium shadow-md animate-fade-in ${
            toast.kind === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
