import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createApp } from '../server/app.ts';

interface TestServer {
  baseUrl: string;
  storePath: string;
  close: () => Promise<void>;
}

async function startTestServer(storePath: string): Promise<TestServer> {
  const { app } = createApp({ storePath });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    storePath,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

async function login(baseUrl: string, userId: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  assert.equal(res.status, 201);
  const data = (await res.json()) as { token: string };
  return data.token;
}

describe('API Role Access, Approval Gates, Persistence & Audit Log', () => {
  let tmpDir: string;
  let storePath: string;
  let srv: TestServer;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edmo360-test-'));
    storePath = path.join(tmpDir, 'store.json');
    srv = await startTestServer(storePath);
  });

  afterEach(async () => {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated requests to planner API with 401', async () => {
    const res = await fetch(`${srv.baseUrl}/api/campaigns`);
    assert.equal(res.status, 401);
  });

  it('blocks Admissions advisor from planner API with 403 and records audit log', async () => {
    const advisorToken = await login(srv.baseUrl, 'user_david');
    const getRes = await fetch(`${srv.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${advisorToken}` },
    });
    assert.equal(getRes.status, 403);

    const postRes = await fetch(`${srv.baseUrl}/api/campaigns`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${advisorToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(postRes.status, 403);

    const marketingToken = await login(srv.baseUrl, 'user_maya');
    const auditRes = await fetch(`${srv.baseUrl}/api/audit?action=access.denied`, {
      headers: { Authorization: `Bearer ${marketingToken}` },
    });
    assert.equal(auditRes.status, 200);
    const { auditLogs } = (await auditRes.json()) as { auditLogs: Array<{ userId: string }> };
    assert.ok(auditLogs.length >= 2);
    assert.equal(auditLogs[0].userId, 'user_david');
  });

  it('blocks draft generation before plan approval (409)', async () => {
    const token = await login(srv.baseUrl, 'user_maya');
    const createRes = await fetch(`${srv.baseUrl}/api/campaigns`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        autoRecommend: true,
        brief: {
          eventType: 'Webinar',
          program: 'Online MBA',
          title: 'Gate Test Webinar',
          dateTime: '2027-02-10T18:00',
          audience: 'Working professionals',
          registrationGoal: 80,
          paidBudget: 3000,
        },
      }),
    });
    assert.equal(createRes.status, 201);
    const { campaign } = (await createRes.json()) as { campaign: { id: string; recommendations: unknown[] } };
    assert.equal(campaign.recommendations.length, 6);

    const draftRes = await fetch(`${srv.baseUrl}/api/campaigns/${campaign.id}/drafts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(draftRes.status, 409);
  });

  it('blocks approving non-compliant Google ad & form on the server (422)', async () => {
    const token = await login(srv.baseUrl, 'user_maya');
    const listRes = await fetch(`${srv.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { campaigns } = (await listRes.json()) as {
      campaigns: Array<{ id: string; assets: Array<{ id: string; type: string; channel?: string; content: Record<string, unknown> }> }>;
    };
    const mba = campaigns.find((c) => c.id === 'cmp_online_mba_jan14')!;
    const googleAd = mba.assets.find((a) => a.channel === 'google_search')!;

    // Seeded Google ad headline is 36 chars -> blocked with 422
    const approveRes = await fetch(
      `${srv.baseUrl}/api/campaigns/${mba.id}/assets/${googleAd.id}/approve`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(approveRes.status, 422);

    // Disable email_consent on form -> blocked with 422
    const form = mba.assets.find((a) => a.type === 'registration_form')!;
    const fields = (form.content.fields as Array<{ id: string; enabled: boolean }>).map((f) =>
      f.id === 'email_consent' ? { ...f, enabled: false } : f
    );
    await fetch(`${srv.baseUrl}/api/campaigns/${mba.id}/assets/${form.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content: { ...form.content, fields } }),
    });

    const formApproveRes = await fetch(
      `${srv.baseUrl}/api/campaigns/${mba.id}/assets/${form.id}/approve`,
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
    );
    assert.equal(formApproveRes.status, 422);
    const body = (await formApproveRes.json()) as { violations: Array<{ rule: string }> };
    assert.ok(body.violations.some((v) => v.rule === 'missing_email_consent'));
  });

  it('blocks launch until every asset is approved, then launches and logs audit trail', async () => {
    const token = await login(srv.baseUrl, 'user_maya');
    const campaignId = 'cmp_online_mba_jan14';

    // Premature launch must be rejected with 422
    const earlyLaunch = await fetch(`${srv.baseUrl}/api/campaigns/${campaignId}/launch`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmed: true }),
    });
    assert.equal(earlyLaunch.status, 422);

    // Fix the Google ad headline & approve remaining drafts
    const getRes = await fetch(`${srv.baseUrl}/api/campaigns/${campaignId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { campaign } = (await getRes.json()) as {
      campaign: { assets: Array<{ id: string; channel?: string; status: string; content: Record<string, unknown> }> };
    };

    const googleAd = campaign.assets.find((a) => a.channel === 'google_search')!;
    const editRes = await fetch(`${srv.baseUrl}/api/campaigns/${campaignId}/assets/${googleAd.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content: {
          ...googleAd.content,
          headline: 'Online MBA Webinar Jan 14', // 25 chars
        },
      }),
    });
    assert.equal(editRes.status, 200);

    for (const asset of campaign.assets) {
      if (asset.status !== 'approved') {
        const res = await fetch(
          `${srv.baseUrl}/api/campaigns/${campaignId}/assets/${asset.id}/approve`,
          { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
        );
        assert.equal(res.status, 200);
      }
    }

    // Launch without confirmed: true must fail with 400
    const unconfirmedLaunch = await fetch(`${srv.baseUrl}/api/campaigns/${campaignId}/launch`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmed: false }),
    });
    assert.equal(unconfirmedLaunch.status, 400);

    // Confirmed launch succeeds
    const launchRes = await fetch(`${srv.baseUrl}/api/campaigns/${campaignId}/launch`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmed: true }),
    });
    assert.equal(launchRes.status, 200);
    const launched = (await launchRes.json()) as { campaign: { status: string; launch: { items: unknown[] } } };
    assert.equal(launched.campaign.status, 'launched');
    assert.equal(launched.campaign.launch.items.length, campaign.assets.length);
  });

  it('persists campaign state across server restarts', async () => {
    const token = await login(srv.baseUrl, 'user_maya');
    const createRes = await fetch(`${srv.baseUrl}/api/campaigns`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        autoRecommend: true,
        brief: {
          eventType: 'Application Workshop',
          program: 'M.S. in Cybersecurity',
          title: 'Cybersecurity App Workshop',
          dateTime: '2027-03-04T19:00',
          audience: 'Security analysts and IT engineers',
          registrationGoal: 60,
          paidBudget: 2000,
        },
      }),
    });
    assert.equal(createRes.status, 201);
    const { campaign } = (await createRes.json()) as { campaign: { id: string } };

    // Close and spin up a fresh server against the exact same JSON store file
    await srv.close();
    srv = await startTestServer(storePath);

    const newToken = await login(srv.baseUrl, 'user_elena');
    const fetchRes = await fetch(`${srv.baseUrl}/api/campaigns/${campaign.id}`, {
      headers: { Authorization: `Bearer ${newToken}` },
    });
    assert.equal(fetchRes.status, 200);
    const loaded = (await fetchRes.json()) as { campaign: { brief: { title: string } } };
    assert.equal(loaded.campaign.brief.title, 'Cybersecurity App Workshop');
  });

  it('chat assistant proposes actions requiring confirmation before creating or launching', async () => {
    const token = await login(srv.baseUrl, 'user_maya');
    const chatRes = await fetch(`${srv.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: 'Plan a webinar for the Online MBA on Jan 14 with $4,000',
      }),
    });
    assert.equal(chatRes.status, 200);
    const proposal = (await chatRes.json()) as {
      proposedAction: { kind: string; requiresConfirmation: boolean };
    };
    assert.equal(proposal.proposedAction.kind, 'create_and_recommend');
    assert.equal(proposal.proposedAction.requiresConfirmation, true);

    // Ensure no campaign was silently created prior to confirmation
    const listBefore = await fetch(`${srv.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const beforeData = (await listBefore.json()) as { campaigns: unknown[] };
    assert.equal(beforeData.campaigns.length, 2);

    // Now explicitly confirm the proposed action
    const confirmRes = await fetch(`${srv.baseUrl}/api/chat/confirm`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: proposal.proposedAction }),
    });
    assert.equal(confirmRes.status, 200);
    const listAfter = await fetch(`${srv.baseUrl}/api/campaigns`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const afterData = (await listAfter.json()) as { campaigns: unknown[] };
    assert.equal(afterData.campaigns.length, 3);
  });
});
