# RUDRA SocialFlow AI — Social Media Content & Publishing Automation Platform

A full-stack AI-powered social media content generation, claim validation, approval workflow, and background publishing automation platform built with **Next.js (App Router, TypeScript)**, **Google Gemini API (`@google/genai`)**, **PostgreSQL + Prisma**, and **Redis + BullMQ**.

---

## Key Features

1. **AI Content Generation Studio (`Gemini`)**
   - Enter business name, verified business details, content topic, target audience, preferred tone, and target platforms (`Facebook`, `Instagram`).
   - Generates structured **captions**, **hashtags**, and **CTAs** using Gemini.
   - Supports direct inline editing and **AI Regeneration** with custom revision instructions.
   - **Unsupported Claim Validator:** Runs a two-layer verification (deterministic rule-based check + Gemini fact-check pass) against the provided `businessDetails` to flag unsupported guarantees, rankings (`#1`), certifications (`FDA approved`), or unverified discount percentages.

2. **Explicit Approval Workflow & Audit Trail**
   - Supports **Approve**, **Reject** (with required reason), and **Edit** actions.
   - **Strict Approval Gate:** Both the API and BullMQ worker enforce that only explicitly approved posts can be queued or published. Editing an approved post automatically resets its status to `PENDING_APPROVAL` for re-approval.
   - Full `ApprovalLog` history persisted in PostgreSQL.

3. **Background Publishing & Automation (`BullMQ + Redis`)**
   - Supports **Facebook** and **Instagram** via a clearly labelled **Mock Publishing Provider (`MockMetaGraphAPI`)**.
   - Supports **Immediate** and **Scheduled** (`delay`) publishing.
   - **Automatic Retries:** Configured with 3 attempts and exponential backoff (`3s`, `6s`, `12s`). Includes a *"Simulate transient 503 error"* toggle in the UI to demonstrate automatic retries live.
   - **Idempotency:** Enforced via deterministic BullMQ `jobId` + PostgreSQL unique `PublishJob.idempotencyKey` + pre-publish status check so duplicate enqueues or retries never double-publish.

4. **Dashboard & Observability**
   - Real-time KPI cards: **Total Posts**, **Scheduled Posts**, **Published Posts**, and **Failed Jobs**.
   - Status tracking across `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `QUEUED`, `SCHEDULED`, `PROCESSING`, `PUBLISHED`, and `FAILED`.
   - Per-post **Jobs & History** inspector showing BullMQ job attempts, idempotency keys, error logs, and mock platform receipts.

---

## Architecture

```text
Next.js Frontend (App Router + Tailwind CSS)
        │
        ▼
Next.js API Routes (/api/ai/generate, /api/posts, /api/posts/[id]/approve|reject|publish)
        │
        ├──► Google Gemini API (@google/genai) — Content Generation + Claim Validation
        ├──► PostgreSQL (Prisma ORM) — Users, Posts, ApprovalLogs, PublishJobs
        └──► Redis + BullMQ Queue ──► Background Worker (src/worker/index.ts)
                                            └──► MockMetaGraphAPI (Facebook & Instagram)
```

---

## Demo Credentials

- **Email:** `demo@rudraomniverse.com`
- **Password:** `RudraDemo@2026`
- *(The login screen also includes a one-click **One-Click Demo Sign In** button.)*

---

## Local Setup

### Option 1: Docker Compose (Recommended)

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL, Redis, Next.js web server, and the BullMQ worker:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:3000`.

### Option 2: Local Node.js + Managed Postgres/Redis

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` with `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`, and `AUTH_SECRET`.
3. Push schema & seed demo data:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
4. Run the web app and worker in two terminals:
   ```bash
   npm run dev
   npm run worker:dev
   ```

---

## Automated Tests

Run the unit & validation test suite with Vitest:

```bash
npm test
```

Tests cover:
- Unsupported claim detection & grounded business-detail verification
- Strict approval gate enforcement (blocking unapproved/rejected posts)
- Deterministic idempotency key generation & mock transient retry behavior
- Zod API schema validation & HMAC session token signing/verification
