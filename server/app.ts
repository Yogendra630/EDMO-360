import { randomUUID } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import { interpretPlannerMessage } from './chat/plannerAssistant.ts';
import { evaluateAssetCompliance } from './compliance.ts';
import {
  CHANNEL_SPECS,
  EVENT_TYPES,
  INSTITUTION,
  PROGRAMS,
  calculateEstimatedRegistrations,
} from './constants.ts';
import { getProviderStatus, getTextGenerator } from './generators/index.ts';
import { createAuthMiddleware } from './middleware/auth.ts';
import { JsonFileStore } from './store.ts';
import type {
  AssetContent,
  Campaign,
  CampaignAsset,
  CampaignRecommendation,
  EventBrief,
  GeneratorProvider,
  LaunchManifestItem,
  User,
} from './types.ts';

export interface CreateAppOptions {
  storePath?: string;
}

function validateBriefInput(raw: Record<string, unknown>): {
  brief?: EventBrief;
  error?: string;
} {
  const eventType = String(raw.eventType ?? '').trim();
  const program = String(raw.program ?? '').trim();
  const title = String(raw.title ?? '').trim();
  const dateTime = String(raw.dateTime ?? '').trim();
  const audience = String(raw.audience ?? '').trim();
  const registrationGoal = Number(raw.registrationGoal);
  const paidBudget = Number(raw.paidBudget);

  if (!eventType || !program || !title || !dateTime || !audience) {
    return {
      error: 'All brief fields (event type, program, title, date/time, and audience) are required.',
    };
  }
  if (!Number.isFinite(registrationGoal) || registrationGoal < 1) {
    return { error: 'Registration goal must be a positive number.' };
  }
  if (!Number.isFinite(paidBudget) || paidBudget < 0) {
    return { error: 'Paid budget must be zero or a positive amount.' };
  }

  return {
    brief: {
      eventType,
      program,
      title,
      dateTime,
      audience,
      registrationGoal: Math.round(registrationGoal),
      paidBudget: Math.round(paidBudget),
    },
  };
}

function requestedProvider(raw: unknown): GeneratorProvider {
  return raw === 'gemini' ? 'gemini' : 'template';
}

function refreshCampaignCompliance(campaign: Campaign): void {
  for (const asset of campaign.assets) {
    asset.violations = evaluateAssetCompliance(asset.content);
  }
}

function computeLaunchReadiness(campaign: Campaign): {
  ready: boolean;
  reasons: string[];
  totalAssets: number;
  approvedAssets: number;
  blockedAssets: number;
} {
  refreshCampaignCompliance(campaign);
  const reasons: string[] = [];

  if (!campaign.planApprovedAt) {
    reasons.push('Campaign plan has not been approved yet.');
  }

  const selectedChannels = campaign.recommendations.filter((r) => r.selected);
  if (selectedChannels.length === 0) {
    reasons.push('No campaign channels are selected.');
  }

  const hasLanding = campaign.assets.some((a) => a.type === 'landing_page');
  const hasForm = campaign.assets.some((a) => a.type === 'registration_form');
  if (!hasLanding) reasons.push('Landing page asset is missing.');
  if (!hasForm) reasons.push('Registration form asset is missing.');

  for (const rec of selectedChannels) {
    const adExists = campaign.assets.some(
      (a) => a.type === 'ad' && a.channel === rec.channel
    );
    if (!adExists) {
      reasons.push(`Ad copy draft is missing for ${rec.channelLabel}.`);
    }
  }

  const unapproved = campaign.assets.filter((a) => a.status !== 'approved');
  if (unapproved.length > 0) {
    reasons.push(
      `${unapproved.length} asset${unapproved.length === 1 ? ' is' : 's are'} not yet approved (${unapproved.map((a) => a.name).join(', ')}).`
    );
  }

  const violated = campaign.assets.filter((a) => a.violations.length > 0);
  if (violated.length > 0) {
    reasons.push(
      `${violated.length} asset${violated.length === 1 ? ' has' : 's have'} compliance violations (${violated.map((a) => a.name).join(', ')}).`
    );
  }

  return {
    ready: reasons.length === 0 && campaign.assets.length > 0,
    reasons,
    totalAssets: campaign.assets.length,
    approvedAssets: campaign.assets.filter((a) => a.status === 'approved').length,
    blockedAssets: violated.length,
  };
}

function buildDraftAssetsForCampaign(
  campaign: Campaign,
  generatorProvider: GeneratorProvider
): Promise<CampaignAsset[]> {
  const generator = getTextGenerator(generatorProvider);
  const selected = campaign.recommendations.filter((r) => r.selected);
  const now = new Date().toISOString();

  const tasks: Promise<CampaignAsset>[] = selected.map(async (rec) => {
    const content = await generator.generateAdCopy(campaign.brief, rec.channel);
    const asset: CampaignAsset = {
      id: `ast_${randomUUID().slice(0, 8)}`,
      campaignId: campaign.id,
      type: 'ad',
      channel: rec.channel,
      name: `${CHANNEL_SPECS[rec.channel].shortLabel} Ad Copy`,
      status: 'draft',
      content,
      generatedBy: generator.provider,
      revision: 1,
      updatedAt: now,
      violations: [],
    };
    asset.violations = evaluateAssetCompliance(content);
    return asset;
  });

  tasks.push(
    generator.generateLandingPage(campaign.brief).then((content) => {
      const asset: CampaignAsset = {
        id: `ast_${randomUUID().slice(0, 8)}`,
        campaignId: campaign.id,
        type: 'landing_page',
        name: 'Event Landing Page',
        status: 'draft',
        content,
        generatedBy: generator.provider,
        revision: 1,
        updatedAt: now,
        violations: [],
      };
      asset.violations = evaluateAssetCompliance(content);
      return asset;
    })
  );

  tasks.push(
    generator.generateRegistrationForm(campaign.brief).then((content) => {
      const asset: CampaignAsset = {
        id: `ast_${randomUUID().slice(0, 8)}`,
        campaignId: campaign.id,
        type: 'registration_form',
        name: 'Registration Form',
        status: 'draft',
        content,
        generatedBy: generator.provider,
        revision: 1,
        updatedAt: now,
        violations: [],
      };
      asset.violations = evaluateAssetCompliance(content);
      return asset;
    })
  );

  return Promise.all(tasks);
}

function safeUser(user: User): User {
  return { ...user };
}

export function createApp(options: CreateAppOptions = {}): {
  app: Express;
  store: JsonFileStore;
} {
  const isVercel = Boolean(process.env.VERCEL);
  const storePath =
    options.storePath ||
    process.env.EDMO_STORE_PATH ||
    (isVercel ? '/tmp/edmo360-store.json' : './data/store.json');
  const store = new JsonFileStore(storePath);
  const { requireAuth, requireMarketingRole } = createAuthMiddleware(store);

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public metadata for login switcher and reference dropdowns.
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      institution: INSTITUTION.name,
      storageMode: isVercel && !process.env.EDMO_STORE_PATH && !options.storePath ? 'tmp' : 'file',
    });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json({
      institution: INSTITUTION,
      eventTypes: EVENT_TYPES,
      programs: PROGRAMS,
      channels: CHANNEL_SPECS,
      providers: getProviderStatus(),
      demoUsers: store.getUsers().map(safeUser),
    });
  });

  // Session auth endpoints
  app.post('/api/auth/session', (req: Request, res: Response) => {
    const userId = String(req.body?.userId ?? '').trim();
    const user = store.getUserById(userId);
    if (!user) {
      res.status(400).json({ error: 'Unknown user account.' });
      return;
    }
    const session = store.createSession(user.id);
    res.status(201).json({
      token: session.token,
      user: safeUser(user),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: Request, res: Response) => {
    res.json({ user: safeUser(req.user!) });
  });

  app.post('/api/auth/logout', requireAuth, (req: Request, res: Response) => {
    if (req.sessionToken) {
      store.deleteSession(req.sessionToken);
    }
    res.json({ ok: true });
  });

  // All planner endpoints enforce authentication AND marketing role on the server.
  app.get(
    '/api/campaigns',
    requireAuth,
    requireMarketingRole,
    (_req: Request, res: Response) => {
      const campaigns = store.listCampaigns();
      campaigns.forEach(refreshCampaignCompliance);
      res.json({ campaigns });
    }
  );

  app.get(
    '/api/campaigns/:id',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      refreshCampaignCompliance(campaign);
      res.json({
        campaign,
        readiness: computeLaunchReadiness(campaign),
      });
    }
  );

  app.post(
    '/api/campaigns',
    requireAuth,
    requireMarketingRole,
    async (req: Request, res: Response) => {
      const validation = validateBriefInput(req.body?.brief ?? req.body ?? {});
      if (!validation.brief) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const provider = requestedProvider(req.body?.provider);
      let recommendations: CampaignRecommendation[] = [];
      let generatorUsed: GeneratorProvider = 'template';
      if (req.body?.autoRecommend === true) {
        try {
          const generator = getTextGenerator(provider);
          recommendations = await generator.generateRecommendations(validation.brief);
          generatorUsed = generator.provider;
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Failed to generate recommendations.',
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const user = req.user!;
      const campaign: Campaign = {
        id: `cmp_${randomUUID().slice(0, 8)}`,
        brief: validation.brief,
        status: recommendations.length > 0 ? 'recommendations' : 'brief',
        recommendations,
        assets: [],
        generatorUsed,
        createdAt: now,
        updatedAt: now,
        createdBy: user.name,
      };

      store.addCampaign(campaign);
      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'campaign.created',
        summary: `Created brief "${campaign.brief.title}" (${campaign.brief.program}, $${campaign.brief.paidBudget.toLocaleString()} budget, goal ${campaign.brief.registrationGoal}).`,
      });

      if (recommendations.length > 0) {
        store.logAudit({
          campaignId: campaign.id,
          campaignTitle: campaign.brief.title,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userRole: user.role,
          action: 'recommendations.generated',
          summary: `Generated ${recommendations.length} channel recommendations using ${generatorUsed} generator.`,
        });
      }

      res.status(201).json({ campaign });
    }
  );

  app.put(
    '/api/campaigns/:id/brief',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Launched campaigns cannot be edited.' });
        return;
      }

      const validation = validateBriefInput(req.body?.brief ?? req.body ?? {});
      if (!validation.brief) {
        res.status(400).json({ error: validation.error });
        return;
      }

      campaign.brief = validation.brief;
      store.updateCampaign(campaign);
      const user = req.user!;
      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'brief.updated',
        summary: `Updated event brief for "${campaign.brief.title}" ($${campaign.brief.paidBudget.toLocaleString()} budget, goal ${campaign.brief.registrationGoal}).`,
      });

      res.json({ campaign });
    }
  );

  app.post(
    '/api/campaigns/:id/recommendations',
    requireAuth,
    requireMarketingRole,
    async (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Cannot regenerate plan for a launched campaign.' });
        return;
      }

      const provider = requestedProvider(req.body?.provider);
      try {
        const generator = getTextGenerator(provider);
        const recommendations = await generator.generateRecommendations(campaign.brief);
        campaign.recommendations = recommendations;
        campaign.generatorUsed = generator.provider;
        campaign.planApprovedAt = undefined;
        campaign.planApprovedBy = undefined;
        campaign.status = 'recommendations';
        store.updateCampaign(campaign);

        const user = req.user!;
        store.logAudit({
          campaignId: campaign.id,
          campaignTitle: campaign.brief.title,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userRole: user.role,
          action: 'recommendations.generated',
          summary: `Generated ${recommendations.length} channel options via ${generator.provider} provider.`,
        });

        res.json({ campaign });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to generate recommendations.',
        });
      }
    }
  );

  app.patch(
    '/api/campaigns/:id/recommendations',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Launched campaigns cannot be edited.' });
        return;
      }

      const updates = Array.isArray(req.body?.recommendations)
        ? req.body.recommendations
        : [];
      if (updates.length === 0) {
        res.status(400).json({ error: 'Provide recommendations array to update.' });
        return;
      }

      for (const incoming of updates) {
        const target = campaign.recommendations.find((r) => r.id === incoming.id);
        if (!target) continue;
        if (typeof incoming.selected === 'boolean') {
          target.selected = incoming.selected;
        }
        if (typeof incoming.budget === 'number' && Number.isFinite(incoming.budget)) {
          target.budget = Math.max(0, Math.round(incoming.budget));
        }
        if (typeof incoming.cpr === 'number' && Number.isFinite(incoming.cpr) && incoming.cpr > 0) {
          target.cpr = Math.round(incoming.cpr);
        }
        target.estimatedRegistrations = calculateEstimatedRegistrations(
          target.channel,
          target.budget,
          target.cpr,
          target.baselineRegistrations
        );
      }

      // Editing selections/budgets invalidates prior plan approval.
      if (campaign.planApprovedAt) {
        campaign.planApprovedAt = undefined;
        campaign.planApprovedBy = undefined;
        if (campaign.assets.length === 0) {
          campaign.status = 'recommendations';
        }
      }

      store.updateCampaign(campaign);
      const user = req.user!;
      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'recommendation.updated',
        summary: `Updated channel selection or budgets (${campaign.recommendations.filter((r) => r.selected).length} selected).`,
      });

      res.json({ campaign });
    }
  );

  app.post(
    '/api/campaigns/:id/plan/approve',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Campaign is already launched.' });
        return;
      }

      const selected = campaign.recommendations.filter((r) => r.selected);
      if (selected.length === 0) {
        res.status(422).json({
          error: 'Select at least one campaign recommendation before approving the plan.',
        });
        return;
      }

      const user = req.user!;
      campaign.planApprovedAt = new Date().toISOString();
      campaign.planApprovedBy = user.name;
      if (campaign.assets.length === 0) {
        campaign.status = 'plan_approved';
      }
      store.updateCampaign(campaign);

      const paidTotal = selected
        .filter((r) => r.isPaid)
        .reduce((sum, r) => sum + r.budget, 0);
      const estRegs = selected.reduce((sum, r) => sum + r.estimatedRegistrations, 0);

      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'plan.approved',
        summary: `Approved plan: ${selected.length} channels, $${paidTotal.toLocaleString()} paid spend, ~${estRegs} est. registrations.`,
      });

      res.json({ campaign });
    }
  );

  app.post(
    '/api/campaigns/:id/drafts',
    requireAuth,
    requireMarketingRole,
    async (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Cannot regenerate drafts after launch.' });
        return;
      }
      if (!campaign.planApprovedAt) {
        res.status(409).json({
          error: 'Approve the campaign plan before generating asset drafts.',
        });
        return;
      }

      const provider = requestedProvider(req.body?.provider);
      try {
        const assets = await buildDraftAssetsForCampaign(campaign, provider);
        campaign.assets = assets;
        campaign.generatorUsed = provider;
        campaign.status = 'in_review';
        store.updateCampaign(campaign);

        const user = req.user!;
        store.logAudit({
          campaignId: campaign.id,
          campaignTitle: campaign.brief.title,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userRole: user.role,
          action: 'drafts.generated',
          summary: `Generated ${assets.length} draft assets using ${provider} generator.`,
        });

        res.json({ campaign, readiness: computeLaunchReadiness(campaign) });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to generate drafts.',
        });
      }
    }
  );

  app.put(
    '/api/campaigns/:id/assets/:assetId',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Assets cannot be edited after launch.' });
        return;
      }

      const asset = campaign.assets.find((a) => a.id === req.params.assetId);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }

      const nextContent = req.body?.content as AssetContent | undefined;
      if (!nextContent || nextContent.kind !== asset.content.kind) {
        res.status(400).json({ error: 'Invalid asset content payload.' });
        return;
      }

      if (nextContent.kind === 'ad' && asset.content.kind === 'ad') {
        nextContent.channel = asset.content.channel;
      }

      const wasApproved = asset.status === 'approved';
      asset.content = nextContent;
      asset.status = 'draft';
      asset.approvedAt = undefined;
      asset.approvedBy = undefined;
      asset.revision += 1;
      asset.updatedAt = new Date().toISOString();
      asset.violations = evaluateAssetCompliance(asset.content);

      campaign.status = 'in_review';
      store.updateCampaign(campaign);

      const user = req.user!;
      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'asset.edited',
        summary: `Edited ${asset.name} (rev ${asset.revision})${wasApproved ? ' — approval reset to draft' : ''}.${asset.violations.length > 0 ? ` ${asset.violations.length} check violation(s).` : ''}`,
      });

      res.json({
        asset,
        campaign,
        readiness: computeLaunchReadiness(campaign),
      });
    }
  );

  app.post(
    '/api/campaigns/:id/assets/:assetId/regenerate',
    requireAuth,
    requireMarketingRole,
    async (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Assets cannot be regenerated after launch.' });
        return;
      }

      const asset = campaign.assets.find((a) => a.id === req.params.assetId);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }

      const provider = requestedProvider(req.body?.provider);
      try {
        const generator = getTextGenerator(provider);
        const variation = asset.revision;
        let nextContent: AssetContent;
        if (asset.type === 'ad' && asset.channel) {
          nextContent = await generator.generateAdCopy(campaign.brief, asset.channel, {
            variation,
          });
        } else if (asset.type === 'landing_page') {
          nextContent = await generator.generateLandingPage(campaign.brief, {
            variation,
          });
        } else {
          nextContent = await generator.generateRegistrationForm(campaign.brief, {
            variation,
          });
        }

        asset.content = nextContent;
        asset.generatedBy = generator.provider;
        asset.status = 'draft';
        asset.approvedAt = undefined;
        asset.approvedBy = undefined;
        asset.revision += 1;
        asset.updatedAt = new Date().toISOString();
        asset.violations = evaluateAssetCompliance(asset.content);
        campaign.status = 'in_review';
        store.updateCampaign(campaign);

        const user = req.user!;
        store.logAudit({
          campaignId: campaign.id,
          campaignTitle: campaign.brief.title,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userRole: user.role,
          action: 'asset.regenerated',
          summary: `Regenerated ${asset.name} (rev ${asset.revision}) via ${generator.provider} provider.`,
        });

        res.json({
          asset,
          campaign,
          readiness: computeLaunchReadiness(campaign),
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to regenerate asset.',
        });
      }
    }
  );

  app.post(
    '/api/campaigns/:id/assets/:assetId/approve',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Campaign is already launched.' });
        return;
      }

      const asset = campaign.assets.find((a) => a.id === req.params.assetId);
      if (!asset) {
        res.status(404).json({ error: 'Asset not found.' });
        return;
      }

      // Always re-evaluate compliance on the server at approval time.
      const violations = evaluateAssetCompliance(asset.content);
      asset.violations = violations;

      if (violations.length > 0) {
        store.updateCampaign(campaign);
        res.status(422).json({
          error: `Approval blocked: ${asset.name} failed ${violations.length} compliance check${violations.length === 1 ? '' : 's'}.`,
          violations,
          asset,
          campaign,
        });
        return;
      }

      const user = req.user!;
      asset.status = 'approved';
      asset.approvedAt = new Date().toISOString();
      asset.approvedBy = user.name;
      store.updateCampaign(campaign);

      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'asset.approved',
        summary: `Approved ${asset.name} (rev ${asset.revision}).`,
      });

      res.json({
        asset,
        campaign,
        readiness: computeLaunchReadiness(campaign),
      });
    }
  );

  app.post(
    '/api/campaigns/:id/launch',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const campaign = store.getCampaignById(req.params.id);
      if (!campaign) {
        res.status(404).json({ error: 'Campaign not found.' });
        return;
      }
      if (campaign.status === 'launched') {
        res.status(409).json({ error: 'Campaign has already been launched.' });
        return;
      }
      if (req.body?.confirmed !== true) {
        res.status(400).json({
          error: 'Explicit launch confirmation is required.',
        });
        return;
      }

      const readiness = computeLaunchReadiness(campaign);
      if (!readiness.ready) {
        res.status(422).json({
          error: 'Launch blocked until every asset is approved and passes all compliance checks.',
          readiness,
          campaign,
        });
        return;
      }

      const user = req.user!;
      const launchedAt = new Date().toISOString();
      const landingAsset = campaign.assets.find((a) => a.type === 'landing_page');
      const slug =
        landingAsset && landingAsset.content.kind === 'landing_page'
          ? landingAsset.content.slug
          : campaign.id;

      const items: LaunchManifestItem[] = campaign.assets.map((asset) => {
        const rec = asset.channel
          ? campaign.recommendations.find((r) => r.channel === asset.channel)
          : undefined;
        const prefix =
          asset.channel === 'google_search'
            ? 'GADS'
            : asset.channel === 'meta'
              ? 'META'
              : asset.channel === 'linkedin'
                ? 'LIAD'
                : asset.channel === 'retargeting'
                  ? 'RTG'
                  : asset.channel === 'organic'
                    ? 'ORG'
                    : asset.channel === 'email'
                      ? 'EML'
                      : asset.type === 'landing_page'
                        ? 'LP'
                        : 'FRM';

        const suffix = randomUUID().slice(0, 4).toUpperCase();
        const liveUrl = asset.channel
          ? `https://${INSTITUTION.domain}/events/${slug}?utm_source=${asset.channel}`
          : asset.type === 'registration_form'
            ? `https://${INSTITUTION.domain}/events/${slug}#register`
            : `https://${INSTITUTION.domain}/events/${slug}`;

        return {
          assetId: asset.id,
          name: asset.name,
          type: asset.type,
          channel: asset.channel,
          channelLabel: asset.channel
            ? CHANNEL_SPECS[asset.channel].label
            : asset.type === 'landing_page'
              ? 'Web Landing Page'
              : 'Admissions CRM Form',
          externalId: `${prefix}-${new Date().getFullYear()}-${suffix}`,
          liveUrl,
          budget: rec?.budget ?? 0,
          estimatedRegistrations: rec?.estimatedRegistrations ?? 0,
          launchedAt,
        };
      });

      const totalBudget = items.reduce((sum, i) => sum + i.budget, 0);
      const totalEstimatedRegistrations = items.reduce(
        (sum, i) => sum + i.estimatedRegistrations,
        0
      );

      campaign.status = 'launched';
      campaign.launch = {
        launchedAt,
        launchedBy: user.name,
        launchedByEmail: user.email,
        totalBudget,
        totalEstimatedRegistrations,
        items,
      };
      store.updateCampaign(campaign);

      store.logAudit({
        campaignId: campaign.id,
        campaignTitle: campaign.brief.title,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        action: 'campaign.launched',
        summary: `Launched "${campaign.brief.title}" with ${items.length} assets ($${totalBudget.toLocaleString()} spend, ~${totalEstimatedRegistrations} est. registrations).`,
      });

      res.json({ campaign, readiness: computeLaunchReadiness(campaign) });
    }
  );

  app.get(
    '/api/audit',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const entries = store.listAuditLogs({
        campaignId:
          typeof req.query.campaignId === 'string' && req.query.campaignId
            ? req.query.campaignId
            : undefined,
        action:
          typeof req.query.action === 'string' && req.query.action
            ? req.query.action
            : undefined,
        q:
          typeof req.query.q === 'string' && req.query.q
            ? req.query.q
            : undefined,
      });
      res.json({ auditLogs: entries });
    }
  );

  // Stretch: Plain-language chat assistant with explicit confirmation gates.
  app.post(
    '/api/chat',
    requireAuth,
    requireMarketingRole,
    (req: Request, res: Response) => {
      const message = String(req.body?.message ?? '').trim();
      if (!message) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const activeCampaignId =
        typeof req.body?.campaignId === 'string' ? req.body.campaignId : undefined;
      const activeCampaign = activeCampaignId
        ? store.getCampaignById(activeCampaignId)
        : undefined;
      if (activeCampaign) refreshCampaignCompliance(activeCampaign);

      const provider = requestedProvider(req.body?.provider);
      const response = interpretPlannerMessage(message, activeCampaign, provider);
      res.json(response);
    }
  );

  app.post(
    '/api/chat/confirm',
    requireAuth,
    requireMarketingRole,
    async (req: Request, res: Response) => {
      const action = req.body?.action as {
        kind?: string;
        campaignId?: string;
        payload?: Record<string, unknown>;
      };
      const provider = requestedProvider(req.body?.provider);
      const user = req.user!;

      if (!action?.kind) {
        res.status(400).json({ error: 'Action payload is required.' });
        return;
      }

      try {
        if (action.kind === 'create_and_recommend') {
          const validation = validateBriefInput(
            (action.payload?.brief as Record<string, unknown>) ?? {}
          );
          if (!validation.brief) {
            res.status(400).json({ error: validation.error });
            return;
          }
          const generator = getTextGenerator(provider);
          const recommendations = await generator.generateRecommendations(
            validation.brief
          );
          const now = new Date().toISOString();
          const campaign: Campaign = {
            id: `cmp_${randomUUID().slice(0, 8)}`,
            brief: validation.brief,
            status: 'recommendations',
            recommendations,
            assets: [],
            generatorUsed: generator.provider,
            createdAt: now,
            updatedAt: now,
            createdBy: user.name,
          };
          store.addCampaign(campaign);
          store.logAudit({
            campaignId: campaign.id,
            campaignTitle: campaign.brief.title,
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            userRole: user.role,
            action: 'campaign.created',
            summary: `Created brief "${campaign.brief.title}" via assistant chat confirmation.`,
          });
          res.json({
            reply: `Created **${campaign.brief.title}** and generated ${recommendations.length} channel recommendations. Review budgets and approve the plan when ready.`,
            campaign,
          });
          return;
        }

        const campaign = action.campaignId
          ? store.getCampaignById(action.campaignId)
          : undefined;
        if (!campaign) {
          res.status(404).json({ error: 'Target campaign not found.' });
          return;
        }

        if (action.kind === 'approve_plan') {
          const selected = campaign.recommendations.filter((r) => r.selected);
          if (selected.length === 0) {
            res.status(422).json({ error: 'Select at least one channel first.' });
            return;
          }
          campaign.planApprovedAt = new Date().toISOString();
          campaign.planApprovedBy = user.name;
          if (campaign.assets.length === 0) campaign.status = 'plan_approved';
          store.updateCampaign(campaign);
          store.logAudit({
            campaignId: campaign.id,
            campaignTitle: campaign.brief.title,
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            userRole: user.role,
            action: 'plan.approved',
            summary: `Approved plan for "${campaign.brief.title}" via assistant chat confirmation.`,
          });
          res.json({
            reply: `Plan approved for **${campaign.brief.title}**. Ready to generate drafts whenever you ask.`,
            campaign,
          });
          return;
        }

        if (action.kind === 'generate_drafts') {
          if (!campaign.planApprovedAt) {
            res.status(409).json({ error: 'Approve the plan before generating drafts.' });
            return;
          }
          const assets = await buildDraftAssetsForCampaign(campaign, provider);
          campaign.assets = assets;
          campaign.generatorUsed = provider;
          campaign.status = 'in_review';
          store.updateCampaign(campaign);
          store.logAudit({
            campaignId: campaign.id,
            campaignTitle: campaign.brief.title,
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            userRole: user.role,
            action: 'drafts.generated',
            summary: `Generated ${assets.length} drafts via assistant chat confirmation.`,
          });
          res.json({
            reply: `Generated **${assets.length} assets** for **${campaign.brief.title}**. Open Drafts to review, edit, and approve each item.`,
            campaign,
          });
          return;
        }

        if (action.kind === 'approve_all_eligible') {
          let approvedCount = 0;
          let blockedCount = 0;
          for (const asset of campaign.assets) {
            asset.violations = evaluateAssetCompliance(asset.content);
            if (asset.status === 'approved') continue;
            if (asset.violations.length > 0) {
              blockedCount += 1;
              continue;
            }
            asset.status = 'approved';
            asset.approvedAt = new Date().toISOString();
            asset.approvedBy = user.name;
            approvedCount += 1;
            store.logAudit({
              campaignId: campaign.id,
              campaignTitle: campaign.brief.title,
              userId: user.id,
              userName: user.name,
              userEmail: user.email,
              userRole: user.role,
              action: 'asset.approved',
              summary: `Approved ${asset.name} via assistant batch confirmation.`,
            });
          }
          store.updateCampaign(campaign);
          res.json({
            reply:
              blockedCount > 0
                ? `Approved **${approvedCount}** compliant asset(s). **${blockedCount}** asset(s) remain blocked by compliance checks and need edits before approval.`
                : `Approved all **${approvedCount}** compliant asset(s). You can now launch **${campaign.brief.title}**!`,
            campaign,
          });
          return;
        }

        if (action.kind === 'launch_campaign') {
          const readiness = computeLaunchReadiness(campaign);
          if (!readiness.ready) {
            res.status(422).json({
              error: 'Launch blocked until every asset is approved and compliant.',
              readiness,
            });
            return;
          }
          const launchedAt = new Date().toISOString();
          const landingAsset = campaign.assets.find((a) => a.type === 'landing_page');
          const slug =
            landingAsset && landingAsset.content.kind === 'landing_page'
              ? landingAsset.content.slug
              : campaign.id;
          const items: LaunchManifestItem[] = campaign.assets.map((asset) => {
            const rec = asset.channel
              ? campaign.recommendations.find((r) => r.channel === asset.channel)
              : undefined;
            return {
              assetId: asset.id,
              name: asset.name,
              type: asset.type,
              channel: asset.channel,
              channelLabel: asset.channel
                ? CHANNEL_SPECS[asset.channel].label
                : asset.type === 'landing_page'
                  ? 'Web Landing Page'
                  : 'Admissions CRM Form',
              externalId: `${(asset.channel ?? asset.type).slice(0, 3).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`,
              liveUrl: `https://${INSTITUTION.domain}/events/${slug}${asset.channel ? `?utm_source=${asset.channel}` : ''}`,
              budget: rec?.budget ?? 0,
              estimatedRegistrations: rec?.estimatedRegistrations ?? 0,
              launchedAt,
            };
          });
          const totalBudget = items.reduce((sum, i) => sum + i.budget, 0);
          const totalEstimatedRegistrations = items.reduce(
            (sum, i) => sum + i.estimatedRegistrations,
            0
          );
          campaign.status = 'launched';
          campaign.launch = {
            launchedAt,
            launchedBy: user.name,
            launchedByEmail: user.email,
            totalBudget,
            totalEstimatedRegistrations,
            items,
          };
          store.updateCampaign(campaign);
          store.logAudit({
            campaignId: campaign.id,
            campaignTitle: campaign.brief.title,
            userId: user.id,
            userName: user.name,
            userEmail: user.email,
            userRole: user.role,
            action: 'campaign.launched',
            summary: `Launched "${campaign.brief.title}" via assistant confirmation (${items.length} assets).`,
          });
          res.json({
            reply: `Launched **${campaign.brief.title}**! All **${items.length} assets** are now listed as live.`,
            campaign,
          });
          return;
        }

        res.status(400).json({ error: `Unsupported action kind: ${action.kind}` });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to execute confirmed action.',
        });
      }
    }
  );

  // Unknown API route fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return { app, store };
}
