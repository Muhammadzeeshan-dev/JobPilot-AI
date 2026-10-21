# JobPilot AI — Phase 2A: Safe Data Foundation

JobPilot AI is an intelligent job discovery cockpit, explainable skill matcher, and review-first application command center. It is specifically designed to identify remote opportunities and global roles open to applicants worldwide, including applicants in Pakistan.

---

## Architectural Principles

1. **Review-First Submissions (Human-in-the-Loop):**
   - Autonomous application submissions are prohibited. Every prospective submission must be explicitly reviewed and approved by the user before any state transition or submission occurs.
2. **Conservative Eligibility Classification:**
   - A generic "remote" label alone never confirms Pakistan eligibility (`unknown` by default).
   - Strict 4-state taxonomy: `confirmed`, `likely`, `unknown`, `not_eligible`.
   - Contradictory restrictions (e.g. "Worldwide Remote" in location but "US Citizens only" in description) immediately trigger hard exclusion vetoes with explainable reasons.
3. **Deterministic Deduplication & Identity:**
   - Source-specific identity is strictly enforced via non-null `(source_id, source_job_id)` with a deterministic canonical URL hash fallback.
   - `content_hash` serves as a similarity clustering index across sources without artificially collapsing distinct vacancies at the same employer.
4. **Lean & Storage-Efficient Footprint:**
   - Unified full-stack TypeScript (Next.js App Router + Drizzle ORM) consuming minimal local disk space.
   - Built-in zero-dependency testing using Node.js native test runner (`node --test`).

---

## Tech Stack

- **Framework:** Next.js (App Router) + React 19 + TypeScript
- **Styling:** Vanilla CSS with custom design tokens, dark glassmorphic interface, and responsive grid
- **Database & ORM:** PostgreSQL on [Neon Serverless](https://neon.tech) + [Drizzle ORM](https://orm.drizzle.team)
- **Testing:** Node.js native test runner (`node --test`) with native type stripping
- **Icons:** Lucide React

---

## Schema Overview

The database schema (`src/lib/db/schema.ts`) specifies three core tables:

1. **`job_sources`**: External feeds and job board registry with polling health telemetry (`poll_interval_minutes`, `last_polled_at`, `last_success_at`, `error_count`, `last_error_message`).
2. **`jobs`**: Normalized job postings with:
   - Non-null `source_job_id` (compound unique constraint with `source_id`).
   - Cross-source similarity index on `content_hash`.
   - Nullable `published_at` (never synthesized).
   - Lifecycle timestamps: `discovered_at`, `last_seen_at`, `is_active`, optional `closed_at`.
   - 4-state Pakistan eligibility model (`eligibility_status`, `eligibility_confidence`, `eligibility_reasons`, `eligibility_evidence`).
3. **`applications`**: Application tracking pipeline enforcing `requires_human_review` before status progression (`saved`, `review_pending`, `applied`, `interviewing`, `offered`, `rejected`).

---

## Pure Normalization Utilities

Located in `src/lib/normalization/`:

- **`normalizeJobUrl(url)`**: Strips marketing and analytics parameters (`utm_*`, `fbclid`, `ref`, etc.) while strictly preserving meaningful ATS job requisition parameters (`gh_jid`, `jobId`, `reqId`, `board`). Validates safe protocols (`http:`, `https:`).
- **`normalizeCompanyName(company)`**: Lowercases, collapses whitespace, and strips trailing corporate suffixes (`Inc`, `LLC`, `Ltd`, etc.).
- **`normalizeJobTitle(title)`**: Strips injected remote/location bracket noise (`[Remote]`, `[100% Remote]`, `[Req-123]`) while preserving seniority and specialization.
- **`generateJobFingerprint(inputs)`**: Computes deterministic non-null `sourceJobId` and cross-source `contentHash`.
- **`evaluatePakistanEligibility(inputs)`**: Classifies listings into `confirmed`, `likely`, `unknown`, or `not_eligible` with explainable confidence and evidence.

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

### 3. Running Automated Tests
All tests run with local fixtures and zero external network/database dependencies:
```bash
npm test
```

### 4. Verification Commands
```bash
# Type checking
npx tsc --noEmit

# Linting
npm run lint

# Production build
npm run build
```

### 5. Running Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## External Feed Adapters (Phase 2B)

Located in `src/lib/ingestion/`:

- **Safe HTTP Client (`safeFetchJson`)**: Bounded retries (exponential backoff), request timeouts (`AbortSignal.timeout`), and identifying User-Agent (`JobPilotAI/1.0 (+https://github.com/Muhammadzeeshan-dev/JobPilot-AI)`).
- **RemoteOK Adapter (`RemoteOkAdapter`)**: Ingests from `https://remoteok.com/api`, skips initial legal metadata, parses tags/salaries, and preserves attribution.
- **Arbeitnow Adapter (`ArbeitnowAdapter`)**: Ingests from `https://www.arbeitnow.com/api/job-board-api`, respects `remote: boolean` flag, and normalizes epoch timestamps.
- **Jobicy Adapter (`JobicyAdapter`)**: Ingests from `https://jobicy.com/api/v2/remote-jobs`, extracts geographic zones, formats salary ranges, and provides fallback ID hashing.
- **Ingestion Runner (`runIngestionBatch`)**: Coordinates multi-provider ingestion, prevents concurrent overlapping runs with an in-process lock, and detects cross-source similarity clusters without writing to a live database.

---

## Feed Synchronization Pipeline (Phase 2C)

Located in `src/lib/sync/`:

- **Source Seeding (`APPROVED_SOURCE_SEEDS`)**: Pre-configured registry entries for RemoteOK, Arbeitnow, and Jobicy with respectful polling intervals.
- **Idempotent Upsert Engine (`upsertJob`)**: Keys strictly on `(source_id, source_job_id)`. Employs PostgreSQL `COALESCE` protection to refresh `last_seen_at` without overwriting existing non-null fields (`salary_snippet`, `published_at`, `description`) with nulls.
- **Grace Period Lifecycle Manager (`evaluateMissingJobLifecycle`)**: Prevents premature job closure upon single-feed absence (requires both configurable days elapsed, e.g. 14 days, and missed poll counts). Never closes jobs on feed or network failure.
- **Dry-Run Mode (`synchronizeFeeds({ dryRun: true })`)**: Calculates planned inserts, updates, closures, and in-grace retentions without mutating repository or database state.
- **Repository Abstraction (`SyncRepository`)**: Enables comprehensive local testing with `MockSyncRepository` while providing production-ready `DrizzleSyncRepository` for live Neon deployments.

---

## Roadmap

- **Phase 0:** Environment & Repository Audit (Complete)
- **Phase 1:** Minimal, Verified Foundation (Complete)
- **Phase 2A:** Safe Data Foundation & Conservative Eligibility Engine (Complete)
- **Phase 2B:** External Feed Adapters (RemoteOK, Arbeitnow, Jobicy) (Complete)
- **Phase 2C:** Database Persistence & Feed Synchronization Pipeline (Complete)
- **Phase 2D:** Live Database Activation & Initial Feed Ingestion (Next)
- **Phase 3:** Resume Parsing & Explainable Skill Matching
- **Phase 4:** Tailored Cover Letters & Human-in-the-Loop Review Staging
- **Phase 5:** Notifications, Application Deadlines & Analytics
