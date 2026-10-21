# JobPilot AI — Phase 1: Minimal Verified Foundation

JobPilot AI is an intelligent job discovery cockpit, explainable skill matcher, and review-first application command center. It is specifically designed to identify remote opportunities and global roles open to applicants worldwide, including applicants in Pakistan.

---

## Architectural Principles

1. **Review-First Submissions (Human-in-the-Loop):**
   - Autonomous application submissions are prohibited. Every prospective submission must be explicitly reviewed and approved by the user before any state transition or submission occurs.
2. **Lean & Storage-Efficient Footprint:**
   - Single full-stack TypeScript repository utilizing Next.js App Router and Drizzle ORM.
   - Minimal dependency overhead designed to operate comfortably under constrained disk space (< 20 GB).
   - Cloud free-tier AI APIs (e.g. Gemini Flash / Groq) instead of heavyweight local LLMs.
3. **Transparent & Grounded:**
   - No synthetic or invented publication dates (`published_at` is nullable in schema).
   - Deduplication via cryptographic content hashing (`content_hash`).

---

## Tech Stack

- **Framework:** Next.js (App Router) + React 19 + TypeScript
- **Styling:** Vanilla CSS with custom design tokens, dark glassmorphic interface, and responsive grid
- **Database & ORM:** PostgreSQL on [Neon Serverless](https://neon.tech) + [Drizzle ORM](https://orm.drizzle.team)
- **Icons:** Lucide React

---

## Schema Overview

The database schema (`src/lib/db/schema.ts`) specifies three core tables:

1. **`job_sources`**: Registry of remote job boards, APIs, and RSS feeds with active status flags and unique slugs.
2. **`jobs`**: Normalized job postings with nullable `published_at`, `open_to_pakistan` boolean flags, remote indicators, source-specific unique IDs, and deduplication hashes.
3. **`applications`**: Application tracking pipeline enforcing `requires_human_review` before status progression (`saved`, `review_pending`, `applied`, `interviewing`, `offered`, `rejected`).

---

## Local Development & Setup

### 1. Prerequisites
- Node.js `v20.9.0` or higher (verified on `v24.21.0`)
- npm `v10` or higher (verified on `v11.19.0`)
- Git

### 2. Installation
```bash
npm install
```

### 3. Environment Configuration
Copy the example environment configuration to a local-only file:
```bash
cp .env.example .env.local
```
Edit `.env.local` to provide your Neon PostgreSQL database URL:
```env
DATABASE_URL=postgresql://[user]:[password]@[endpoint].neon.tech/[dbname]?sslmode=require
```
> Note: The application builds and runs in demonstration mode without live database credentials.

### 4. Running Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Neon Database Setup Instructions

1. Log in to [Neon Console](https://console.neon.tech).
2. Create a new project (e.g. `jobpilot-ai`) on the free tier.
3. Copy the pooled connection string from the dashboard.
4. Save the connection string to `.env.local` as `DATABASE_URL`.
5. Push the schema to your Neon database using Drizzle Kit:
   ```bash
   npm run db:push
   ```

---

## Verification Commands

Run these checks to verify code health:
```bash
# Type checking
npx tsc --noEmit

# Linting
npm run lint

# Production build
npm run build
```

---

## Roadmap

- **Phase 0:** Environment & Repository Audit (Complete)
- **Phase 1:** Minimal, Verified Foundation (Complete)
- **Phase 2:** Job Discovery, Ingestion Adapters & Pakistan Remote Filter (Next)
- **Phase 3:** Resume Parsing & Explainable Skill Matching
- **Phase 4:** Tailored Cover Letters & Human-in-the-Loop Review Staging
- **Phase 5:** Notifications, Application Deadlines & Analytics
