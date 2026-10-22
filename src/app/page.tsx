import React from 'react';
import Link from 'next/link';
import {
  Briefcase,
  Layers,
  Database,
  FileCode2,
  ShieldCheck,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { getDashboardStats, getDashboardJobs } from '@/lib/db/jobs-query';
import { DashboardHeader } from '@/components/dashboard-header';
import { DashboardStats } from '@/components/dashboard-stats';
import { DashboardFilters } from '@/components/dashboard-filters';
import { JobCard } from '@/components/job-card';
import { Pagination } from '@/components/pagination';

interface PageProps {
  searchParams: Promise<{
    q?: string;
    source?: string;
    remote?: string;
    eligibility?: string;
    sort?: string;
    page?: string;
  }>;
}

export const dynamic = 'force-dynamic';

export default async function HomePage({ searchParams }: PageProps) {
  const params = await searchParams;

  // Query database concurrently on the server
  const [stats, jobsResult] = await Promise.all([
    getDashboardStats(),
    getDashboardJobs({
      q: params.q,
      source: params.source,
      remote: params.remote,
      eligibility: params.eligibility,
      sort: params.sort,
      page: params.page ? parseInt(params.page, 10) : 1,
      pageSize: 20,
    }),
  ]);

  return (
    <main className="layout-wrapper">
      {/* 1. Header with Neon DB status and Source Telemetry */}
      <DashboardHeader
        sourcesHealth={stats.sourcesHealth}
        totalActiveJobs={stats.totalActiveJobs}
      />

      {/* 2. Phase 2D Live Database Notice Banner */}
      <section className="notice-banner" role="status" aria-label="Live Synchronization Banner">
        <div className="notice-banner-icon" aria-hidden="true">
          <ShieldCheck size={22} />
        </div>
        <div className="notice-banner-text">
          <h4>Live Neon PostgreSQL Ingestion Active</h4>
          <p>
            You are browsing <strong>{stats.totalActiveJobs.toLocaleString()} real active vacancies</strong>{' '}
            persisted into Neon PostgreSQL across RemoteOK, Arbeitnow, and Jobicy. All records are
            strictly read-only and deduplicated via source-level unique constraints. Publication times are
            honestly reported without fabrication.
          </p>
        </div>
      </section>

      {/* 3. Aggregate Metric Cards */}
      <DashboardStats stats={stats} />

      {/* 4. Live Discovery Controls & Job Listings */}
      <section className="card-section" aria-label="Job Discovery Cockpit">
        <div className="section-header">
          <div className="section-title-group">
            <h2>Live Vacancy Feed</h2>
            <p>
              Search, filter, and discover verified remote opportunities directly from the live repository.
            </p>
          </div>

          <div className="pill-badge neutral">
            <span>
              Showing {jobsResult.jobs.length} of {jobsResult.totalCount.toLocaleString()} matches
            </span>
          </div>
        </div>

        {/* Discovery Filters Bar */}
        <DashboardFilters
          sources={stats.bySource.map((s) => ({ name: s.name, slug: s.slug }))}
        />

        {/* Database Query Error Warning if applicable */}
        {jobsResult.error && (
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(244, 63, 94, 0.1)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fda4af',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <AlertTriangle size={18} />
            <span>{jobsResult.error}</span>
          </div>
        )}

        {/* Job Listings or Empty State */}
        {jobsResult.jobs.length === 0 ? (
          <div className="empty-state">
            <Search className="empty-state-icon" />
            {jobsResult.totalCount > 0 ? (
              <>
                <h3>Page {jobsResult.page} is out of range</h3>
                <p>
                  There are <strong>{jobsResult.totalCount.toLocaleString()}</strong> matching vacancies across{' '}
                  <strong>{jobsResult.totalPages}</strong> pages.
                </p>
                <Link href="/" className="clear-filters-btn">
                  Back to Page 1
                </Link>
              </>
            ) : (
              <>
                <h3>No matching vacancies found</h3>
                <p>
                  We couldn&apos;t find any active jobs matching your search and filter criteria. Try adjusting your
                  keywords or resetting your filters.
                </p>
                <Link href="/" className="clear-filters-btn">
                  Reset All Filters
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="jobs-list">
              {jobsResult.jobs.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>

            {/* Pagination Controls */}
            <Pagination
              page={jobsResult.page}
              totalPages={jobsResult.totalPages}
              totalCount={jobsResult.totalCount}
              pageSize={jobsResult.pageSize}
            />
          </>
        )}
      </section>

      {/* 5. Architectural & Persistence Safeguards Overview */}
      <section className="card-section" aria-label="System Guarantees">
        <div className="section-header">
          <div className="section-title-group">
            <h2>Engine Architecture & Data Guarantees</h2>
            <p>Production safeguards governing the JobPilot AI ingestion and persistence layer.</p>
          </div>
        </div>

        <div className="architecture-grid">
          <div className="architecture-card">
            <h3>
              <Database size={16} /> PostgreSQL Persistence
            </h3>
            <ul className="schema-table-list">
              <li className="schema-table-item">
                <div className="schema-table-name">job_sources</div>
                <div className="schema-table-desc">
                  Registry of approved feeds with polling telemetry, health tracking, and error logs.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">jobs</div>
                <div className="schema-table-desc">
                  Normalized vacancies with deterministic (sourceId, sourceJobId) index, COALESCE protection, and 14-day grace lifecycle.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">applications</div>
                <div className="schema-table-desc">
                  Candidate application pipeline enforcing human review before any dispatch.
                </div>
              </li>
            </ul>
          </div>

          <div className="architecture-card">
            <h3>
              <ShieldCheck size={16} /> Eligibility & Freshness Integrity
            </h3>
            <ul className="schema-table-list">
              <li className="schema-table-item">
                <div className="schema-table-name">Zero Date Fabrication</div>
                <div className="schema-table-desc">
                  Published dates are strictly preserved from provider feeds. If absent, &quot;Publication time unavailable&quot; is transparently displayed.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">Conservative Eligibility Model</div>
                <div className="schema-table-desc">
                  4-state taxonomy (confirmed, likely, unknown, not_eligible) prevents applying to US-only or geogated roles.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">Read-Only Safety</div>
                <div className="schema-table-desc">
                  Dashboard operations execute strictly parameterized SELECT queries with zero mutations.
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 6. Footer */}
      <footer className="footer">
        <div>JobPilot AI — Phase 2D Live Database Cockpit</div>
        <div>Connected: Neon Serverless PostgreSQL (Ohio us-east-2)</div>
      </footer>
    </main>
  );
}
