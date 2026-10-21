'use client';

import React, { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Database,
  ExternalLink,
  Globe,
  SlidersHorizontal,
  ChevronRight,
  Layers,
  FileCode2,
} from 'lucide-react';

interface MockApplication {
  id: number;
  company: string;
  role: string;
  source: string;
  location: string;
  openToPakistan: boolean;
  isRemote: boolean;
  status: 'review_pending' | 'saved' | 'applied' | 'interviewing';
  requiresHumanReview: boolean;
  deadline: string;
  publishedAt: string | null;
  notes: string;
}

const PLACEHOLDER_APPLICATIONS: MockApplication[] = [
  {
    id: 101,
    company: 'GitLab',
    role: 'Senior Full-Stack Engineer (TypeScript/Go)',
    source: 'RemoteOK',
    location: 'Worldwide Remote',
    openToPakistan: true,
    isRemote: true,
    status: 'review_pending',
    requiresHumanReview: true,
    deadline: 'Nov 15, 2026',
    publishedAt: 'Oct 19, 2026',
    notes: 'Resume skill match score: 94%. Tailored cover letter draft ready for human approval.',
  },
  {
    id: 102,
    company: 'Automattic',
    role: 'Frontend Engineer (React & Next.js)',
    source: 'We Work Remotely',
    location: 'Worldwide Remote',
    openToPakistan: true,
    isRemote: true,
    status: 'review_pending',
    requiresHumanReview: true,
    deadline: 'Nov 08, 2026',
    publishedAt: 'Oct 20, 2026',
    notes: 'Explicitly open to applicants in Pakistan. Pending candidate review of custom answers.',
  },
  {
    id: 103,
    company: 'Canonical',
    role: 'Software Engineer - Cloud Systems',
    source: 'Arbeitnow',
    location: 'EMEA / APAC Remote',
    openToPakistan: true,
    isRemote: true,
    status: 'applied',
    requiresHumanReview: false,
    deadline: 'Nov 30, 2026',
    publishedAt: null, // Nullable published date demonstration
    notes: 'Approved and submitted via official careers portal.',
  },
  {
    id: 104,
    company: 'Stripe',
    role: 'Backend Systems Engineer',
    source: 'Adzuna API',
    location: 'Global Remote',
    openToPakistan: false,
    isRemote: true,
    status: 'saved',
    requiresHumanReview: true,
    deadline: 'Dec 01, 2026',
    publishedAt: 'Oct 18, 2026',
    notes: 'Requires country-specific eligibility verification before submitting.',
  },
];

export default function DashboardPage() {
  const [filter, setFilter] = useState<string>('all');
  const [selectedApp, setSelectedApp] = useState<MockApplication | null>(null);
  const [approvedIds, setApprovedIds] = useState<number[]>([]);

  const filteredApps = PLACEHOLDER_APPLICATIONS.filter((app) => {
    if (filter === 'all') return true;
    if (filter === 'review_pending') return app.status === 'review_pending';
    if (filter === 'saved') return app.status === 'saved';
    if (filter === 'applied') return app.status === 'applied';
    if (filter === 'pakistan') return app.openToPakistan;
    return true;
  });

  const handleApprove = (id: number) => {
    if (!approvedIds.includes(id)) {
      setApprovedIds([...approvedIds, id]);
    }
  };

  return (
    <div className="layout-wrapper">
      {/* Top Header */}
      <header className="header" role="banner">
        <div className="brand-section">
          <div className="logo-icon" aria-hidden="true">
            JP
          </div>
          <div>
            <h1 className="brand-title">JobPilot AI</h1>
            <p className="brand-tagline">
              Phase 1 Foundation • Review-First Application Command Center
            </p>
          </div>
        </div>

        <div className="status-badge-group">
          <div className="pill-badge neutral">
            <span className="pulsing-dot" aria-hidden="true" />
            <span>Node v24 • Next.js App Router</span>
          </div>
          <div className="pill-badge warning-indicator">
            <Database size={13} aria-hidden="true" />
            <span>PostgreSQL: Schema Defined (Awaiting Neon Connection)</span>
          </div>
        </div>
      </header>

      {/* Prominent Demo Notice */}
      <section className="notice-banner" aria-label="Phase 1 Notice">
        <AlertTriangle className="notice-banner-icon" size={22} aria-hidden="true" />
        <div className="notice-banner-text">
          <h4>Starter Demonstration Mode</h4>
          <p>
            You are viewing the Phase 1 verified architectural baseline. All jobs, statistics, and
            sources below are <strong>clearly labelled placeholder data</strong> to validate UI
            responsiveness, Drizzle schema types, and review-first state transitions. No live scraping or
            database mutations are active in this phase.
          </p>
        </div>
      </section>

      {/* Metric Cards */}
      <section className="stat-grid" aria-label="Key Metrics">
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Tracked Opportunities</span>
            <Briefcase size={18} color="var(--accent-cyan)" aria-hidden="true" />
          </div>
          <div className="stat-value">4</div>
          <div className="stat-subtext">Placeholder applications in pipeline</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Review-First Queue</span>
            <ShieldCheck size={18} color="var(--accent-amber)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.status === 'review_pending').length}
          </div>
          <div className="stat-subtext">Awaiting human sign-off before submission</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Open to Pakistan</span>
            <Globe size={18} color="var(--accent-emerald)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.openToPakistan).length}
          </div>
          <div className="stat-subtext">Verified remote eligibility filter</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Ingestion Schema Tables</span>
            <Layers size={18} color="var(--accent-violet)" aria-hidden="true" />
          </div>
          <div className="stat-value">3</div>
          <div className="stat-subtext">job_sources, jobs, applications</div>
        </div>
      </section>

      {/* Application Tracking Pipeline */}
      <main className="card-section" role="region" aria-label="Application Tracker">
        <div className="section-header">
          <div className="section-title-group">
            <h2>Review-First Application Pipeline</h2>
            <p>
              Autonomous submissions are prohibited. Every prospective submission requires explicit
              human review and approval.
            </p>
          </div>

          <nav className="filter-tabs" aria-label="Filter Applications">
            <button
              type="button"
              className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All (4)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'review_pending' ? 'active' : ''}`}
              onClick={() => setFilter('review_pending')}
            >
              Review Pending (2)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'pakistan' ? 'active' : ''}`}
              onClick={() => setFilter('pakistan')}
            >
              Pakistan Remote (3)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'applied' ? 'active' : ''}`}
              onClick={() => setFilter('applied')}
            >
              Applied (1)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'saved' ? 'active' : ''}`}
              onClick={() => setFilter('saved')}
            >
              Saved (1)
            </button>
          </nav>
        </div>

        <div className="table-responsive">
          <table className="custom-table" aria-label="Applications list">
            <thead>
              <tr>
                <th scope="col">Role & Company</th>
                <th scope="col">Source Feed</th>
                <th scope="col">Eligibility</th>
                <th scope="col">Published / Deadline</th>
                <th scope="col">Human Approval Gate</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredApps.map((app) => {
                const isApproved = approvedIds.includes(app.id);
                return (
                  <tr key={app.id}>
                    <td>
                      <span className="role-title">{app.role}</span>
                      <span className="company-name">{app.company}</span>
                    </td>
                    <td>
                      <span className="tag-badge remote-global">{app.source}</span>
                    </td>
                    <td>
                      {app.openToPakistan ? (
                        <span className="tag-badge pakistan-verified">
                          <CheckCircle2 size={12} aria-hidden="true" /> Open to Pakistan
                        </span>
                      ) : (
                        <span className="tag-badge remote-global">{app.location}</span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '0.82rem' }}>
                        <div>
                          <strong>Deadline:</strong> {app.deadline}
                        </div>
                        <div style={{ color: 'var(--text-muted)' }}>
                          <strong>Published:</strong> {app.publishedAt ?? 'Not specified (nullable)'}
                        </div>
                      </div>
                    </td>
                    <td>
                      {isApproved ? (
                        <span className="status-pill applied">
                          <CheckCircle2 size={12} style={{ marginRight: 4 }} aria-hidden="true" />
                          Human Approved
                        </span>
                      ) : app.status === 'review_pending' ? (
                        <span className="status-pill review-required">
                          <Clock size={12} style={{ marginRight: 4 }} aria-hidden="true" />
                          Awaiting Approval
                        </span>
                      ) : app.status === 'applied' ? (
                        <span className="status-pill applied">Submitted</span>
                      ) : (
                        <span className="status-pill saved">Saved Draft</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="action-btn"
                        onClick={() => setSelectedApp(app)}
                        aria-label={`Inspect ${app.role} at ${app.company}`}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      {/* Review Modal / Drawer for Review-First Approval */}
      {selectedApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(8px)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-highlight)',
              borderRadius: 'var(--radius-lg)',
              maxWidth: 600,
              width: '100%',
              padding: 28,
              boxShadow: 'var(--shadow-glow)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <div>
                <span className="tag-badge remote-global" style={{ marginBottom: 8 }}>
                  Review-First Staging Gate
                </span>
                <h3 id="modal-title" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                  {selectedApp.role}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  {selectedApp.company} • Discovered via {selectedApp.source}
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'rgba(0, 0, 0, 0.3)',
                padding: 16,
                borderRadius: 'var(--radius-sm)',
                marginBottom: 16,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <h4 style={{ fontSize: '0.86rem', color: 'var(--accent-cyan)', marginBottom: 6 }}>
                AI Tailoring & Match Notes (Placeholder)
              </h4>
              <p style={{ fontSize: '0.84rem', color: '#e2e8f0', lineHeight: 1.5 }}>
                {selectedApp.notes}
              </p>
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 24 }}>
              <strong>Verification Policy:</strong> In JobPilot AI, no application will ever be
              automatically transmitted without your explicit review and sign-off.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button
                type="button"
                className="action-btn"
                onClick={() => setSelectedApp(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="tab-btn active"
                onClick={() => {
                  handleApprove(selectedApp.id);
                  setSelectedApp(null);
                }}
              >
                Approve for Submission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Database Schema & Architecture Information */}
      <section className="architecture-grid" aria-label="System Architecture & Schema">
        <div className="architecture-card">
          <h3>
            <Database size={18} aria-hidden="true" />
            Configured Drizzle Schema
          </h3>
          <ul className="schema-table-list">
            <li className="schema-table-item">
              <div className="schema-table-name">job_sources</div>
              <div className="schema-table-desc">
                Source feeds, base URLs, active status, unique slugs, and freshness metadata.
              </div>
            </li>
            <li className="schema-table-item">
              <div className="schema-table-name">jobs</div>
              <div className="schema-table-desc">
                Normalized jobs with nullable published_at, open_to_pakistan flags, content hashes,
                and unique external source IDs.
              </div>
            </li>
            <li className="schema-table-item">
              <div className="schema-table-name">applications</div>
              <div className="schema-table-desc">
                Application tracker with human-in-the-loop review enforcement and stage history.
              </div>
            </li>
          </ul>
        </div>

        <div className="architecture-card">
          <h3>
            <FileCode2 size={18} aria-hidden="true" />
            Neon PostgreSQL Setup Instructions
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            To activate persistence after Phase 1, create a free database in your Neon console and
            add the connection string to a local environment file:
          </p>
          <pre className="code-snippet">
            {`# In .env.local (ignored by git):
DATABASE_URL=postgresql://[user]:[password]@[endpoint].neon.tech/[dbname]?sslmode=require

# To push schema to Neon:
npm run db:push`}
          </pre>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 8 }}>
            Builds and static generation succeed even without a configured database.
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="footer" role="contentinfo">
        <div>JobPilot AI — Phase 1: Minimal Verified Foundation</div>
        <div>TypeScript • Next.js App Router • Neon PostgreSQL • Drizzle ORM</div>
      </footer>
    </div>
  );
}
