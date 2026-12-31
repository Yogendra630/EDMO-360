# EDMO 360 Campaign Planner — Connected University

A full-stack campaign planning workspace where Connected University enrollment marketers turn an event brief into compliance-checked, approved, ready-to-launch multi-channel admissions campaigns — with human-in-the-loop approval gates, server-enforced role access, and full audit logging.

---

## Setup (5 commands or fewer)

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`.

Optional LLM support: set `GEMINI_API_KEY` in your server environment (see `.env.example`) to enable the **Gemini LLM** provider in the dropdown. When unset, EDMO 360 runs 100% offline using the deterministic **Offline Template** generator.

For a production build:

```bash
npm run build
NODE_ENV=production npm start
```

### Deploy to Vercel

This project includes `vercel.json`, `api/index.ts` (Express mounted as a Vercel Serverless Function), and `@vercel/node` so it deploys directly with zero extra setup:

1. Push the repository to GitHub and import it in [Vercel](https://vercel.com/new) (or run `npx vercel --prod`).
2. Leave Framework Preset as **Vite** (configured automatically by `vercel.json`).
3. Optional: add `GEMINI_API_KEY` under **Project Settings → Environment Variables** to enable the Gemini LLM provider; otherwise the app runs cleanly on the offline template generator.

> **Serverless persistence note:** When `VERCEL` is detected and `EDMO_STORE_PATH` is unset, `JsonFileStore` automatically writes to `/tmp/edmo360-store.json` because Vercel's deployment directory is read-only. `/tmp` persists across warm requests in a single instance but resets on cold starts — swap in a hosted database (e.g., Postgres/Redis) for durable multi-instance production data.

---

## Architecture Sketch

```text
+-------------------------------------------------------------------+
|  Browser (React 19 + Vite + Tailwind v4)                          |
|  - Brief / Recommendations / Drafts & Previews / Launch / Audit   |
|  - Planner Chat drawer (explicit Confirm before every action)     |
|  - In-memory Bearer session token (switch Marketing / Advisor)    |
+-----------------------------+-------------------------------------+
                              | HTTP JSON (/api/*)
                              v
+-------------------------------------------------------------------+
|  Express API Server (server.ts + server/app.ts)                   |
|                                                                   |
|  [Auth & RBAC Middleware]  server/middleware/auth.ts              |
|    - Verifies Bearer token (401)                                  |
|    - Enforces role === 'marketing' (403 + audit entry)            |
|                                                                   |
|  [Compliance Engine]       server/compliance.ts                   |
|    - Channel char limits (Google Search 30/90, Meta, LI, etc.)    |
|    - Prohibited admission / job / salary outcome phrases          |
|    - Registration form enabled email-consent field check          |
|                                                                   |
|  [TextGenerator Interface] server/generators/                     |
|    - TemplateTextGenerator (offline, deterministic, default)      |
|    - GeminiTextGenerator   (optional, @google/genai server-side)  |
|                                                                   |
|  [Planner Chat Assistant]  server/chat/plannerAssistant.ts        |
|    - Parses plain-language briefs & proposes confirmed actions    |
|                                                                   |
|  [JsonFileStore]           server/store.ts                        |
|    - Atomic temp-write + rename to data/store.json                |
+-------------------------------------------------------------------+
```

---

## Data Model

All state persists atomically in `data/store.json` (overridable via `EDMO_STORE_PATH`):

- **`User`**: `{ id, name, email, title, department, role: 'marketing' | 'admissions_advisor', avatarInitials }`
- **`SessionRecord`**: `{ token, userId, createdAt }` (opaque Bearer token minted via `POST /api/auth/session`)
- **`EventBrief`**: `{ eventType, program, title, dateTime, audience, registrationGoal, paidBudget }`
- **`CampaignRecommendation`**: `{ id, channel, isPaid, audience, reason, cpr, baselineRegistrations, budget, estimatedRegistrations, selected }`
- **`CampaignAsset`**: `{ id, campaignId, type: 'ad' | 'landing_page' | 'registration_form', channel?, name, status: 'draft' | 'approved', content, generatedBy, revision, updatedAt, approvedAt?, approvedBy?, violations[] }`
- **`CampaignLaunchRecord`**: `{ launchedAt, launchedBy, launchedByEmail, totalBudget, totalEstimatedRegistrations, items[] }`
- **`Campaign`**: `{ id, brief, status, recommendations[], planApprovedAt?, planApprovedBy?, assets[], launch?, generatorUsed, createdAt, updatedAt, createdBy }`
- **`AuditEntry`**: `{ id, timestamp, campaignId, campaignTitle?, userId, userName, userEmail, userRole, action, summary }`

Seeded fictional accounts (`@connected.example.edu`):
- `maya.chen@connected.example.edu` — Growth Marketing Manager (`marketing`)
- `elena.ross@connected.example.edu` — Director of Enrollment Marketing (`marketing`)
- `david.park@connected.example.edu` — Senior Admissions Advisor (`admissions_advisor`, blocked from UI and API with HTTP `403`)

---

## Key Decisions

1. **Server-enforced gates over UI-only checks**: Role checks (`401`/`403`), Step 4 compliance rules (`422` with structured `violations[]`), plan-before-drafts gating (`409`), and all-assets-approved-plus-confirmed launch gating (`422`/`400`) all execute on the Express server.
2. **Atomic file-backed store**: `JsonFileStore` writes to a temporary sibling file and renames atomically to avoid corrupting JSON on interruption, while `EDMO_STORE_PATH` lets tests run completely isolated.
3. **One `TextGenerator` interface, two implementations**: `TemplateTextGenerator` works deterministically offline for demos, grading, and CI; `GeminiTextGenerator` plugs in behind the exact same interface using server-side `GEMINI_API_KEY` via the `@google/genai` Interactions API.
4. **Edit resets approval**: Saving edits or regenerating an already-approved asset resets its status back to `draft` and re-runs compliance checks so unreviewed edits cannot slip into launch.
5. **Pre-seeded sample with an active compliance issue**: The seeded *Online MBA Winter Preview Webinar* starts with a 36-character Google Search headline so reviewers immediately see Step 4 blocking on first click, then can shorten, save, approve, and launch end to end.
6. **Zero external auth/DB friction**: Built-in server-side Bearer sessions (`Authorization: Bearer <token>`, stored only in React memory) allow instant role switching and automated API tests without external credential setup.

---

## Automated Tests

Run with `npm test` (uses Node's built-in `node:test` runner via `tsx`):

- **Compliance unit tests** (`tests/compliance.test.ts`): 7 tests covering Google Search 30/90 character limits, admission promises, job/salary outcome promises, and email-consent field presence/enabled state.
- **API integration tests** (`tests/api.test.ts`): 7 tests covering `401` unauthenticated rejection, `403` Admissions Advisor blocking + audit logging, `409` draft generation gate, `422` compliance blocking on ads and registration forms, `422`/`400` launch gates & full launch flow, restart persistence via a fresh server instance, and chat assistant confirmation gates.

---

## Use of AI Coding Tools

AI coding tools were used to scaffold the initial TypeScript types, Express route handlers, React workspace components, and test suite, as well as to refine copy rules and visual styling. All architecture boundaries (server-side compliance engine, `TextGenerator` interface split, RBAC middleware, atomic file persistence, and test assertions) were designed, verified, and executed directly against the assignment requirements in this repository.

---

## What I Would Build Next

1. Replace the file-backed JSON store with PostgreSQL (plus migrations and optimistic locking) for concurrent multi-user teams.
2. Connect real SSO (OIDC/SAML) and map institutional roles from the university's identity provider instead of demo accounts.
3. Add live UTM tracking, simulated registration webhook ingestion, and actual vs. estimated CPR dashboards post-launch.
4. Expand the compliance engine with configurable institution-specific policy rules (e.g., scholarship disclaimer wording, ADA alt-text checks) and side-by-side revision diffs in the audit log.
5. Add Playwright end-to-end tests covering the full browser flow including role switching and chat confirmation dialogs.
