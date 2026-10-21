'use client';

import React, { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Database,
  Globe,
  Layers,
  FileCode2,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import type { EligibilityStatus } from '@/lib/normalization/eligibility';

interface MockApplication {
  id: number;
  company: string;
  role: string;
  source: string;
  location: string;
  eligibilityStatus: EligibilityStatus;
  eligibilityConfidence: number;
  eligibilityReasons: string[];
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
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: [
      'Advertised as global/worldwide remote without geographic gating.',
      'Mentions international B2B contractor and Deel/Oyster infrastructure.',
      'Timezone flexible / async-first team.',
    ],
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
    location: 'Remote (Pakistan / South Asia)',
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 90,
    eligibilityReasons: [
      'Explicitly specifies Pakistan as an eligible hiring location.',
      'Universal global hiring supported.',
    ],
    isRemote: true,
    status: 'review_pending',
    requiresHumanReview: true,
    deadline: 'Nov 08, 2026',
    publishedAt: 'Oct 20, 2026',
    notes: 'Explicitly verified open to Pakistan. Pending candidate review of custom answers.',
  },
  {
    id: 103,
    company: 'Generic Corp',
    role: 'Software Engineer - Cloud Systems',
    source: 'Arbeitnow',
    location: 'Remote',
    eligibilityStatus: 'unknown',
    eligibilityConfidence: 25,
    eligibilityReasons: [
      'Posting uses a generic "remote" label without specifying geographic boundaries, eligible countries, or tax restrictions.',
    ],
    isRemote: true,
    status: 'applied',
    requiresHumanReview: false,
    deadline: 'Nov 30, 2026',
    publishedAt: null, // Nullable published date demonstration
    notes: 'Submitted via official careers portal.',
  },
  {
    id: 104,
    company: 'Stripe',
    role: 'Backend Systems Engineer',
    source: 'Adzuna API',
    location: 'Remote - US Only',
    eligibilityStatus: 'not_eligible',
    eligibilityConfidence: 95,
    eligibilityReasons: [
      'Restricted exclusively to US citizens, residents, or US-based personnel.',
      'Requires pre-existing US work authorization without employer sponsorship.',
    ],
    isRemote: true,
    status: 'saved',
    requiresHumanReview: true,
    deadline: 'Dec 01, 2026',
    publishedAt: 'Oct 18, 2026',
    notes: 'Ineligible: Disqualified due to US-only citizenship/work authorization restriction.',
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
    if (filter === 'confirmed') return app.eligibilityStatus === 'confirmed';
    if (filter === 'likely') return app.eligibilityStatus === 'likely';
    if (filter === 'unknown') return app.eligibilityStatus === 'unknown';
    if (filter === 'not_eligible') return app.eligibilityStatus === 'not_eligible';
    return true;
  });

  const handleApprove = (id: number) => {
    if (!approvedIds.includes(id)) {
      setApprovedIds([...approvedIds, id]);
    }
  };

  const renderEligibilityBadge = (status: EligibilityStatus, confidence: number) => {
    switch (status) {
      case 'confirmed':
        return (
          <span className="tag-badge pakistan-verified" title={`Confidence: ${confidence}%`}>
            <CheckCircle2 size={12} aria-hidden="true" /> Confirmed (PK) {confidence}%
          </span>
        );
      case 'likely':
        return (
          <span className="tag-badge remote-global" title={`Confidence: ${confidence}%`}>
            <Globe size={12} aria-hidden="true" /> Likely Global {confidence}%
          </span>
        );
      case 'unknown':
        return (
          <span
            className="tag-badge"
            style={{
              background: 'rgba(245, 158, 11, 0.15)',
              color: '#fbbf24',
              border: '1px solid rgba(245, 158, 11, 0.3)',
            }}
            title={`Confidence: ${confidence}%`}
          >
            <HelpCircle size={12} aria-hidden="true" /> Unknown {confidence}%
          </span>
        );
      case 'not_eligible':
        return (
          <span
            className="tag-badge"
            style={{
              background: 'rgba(244, 63, 94, 0.15)',
              color: '#fda4af',
              border: '1px solid rgba(244, 63, 94, 0.3)',
            }}
            title={`Confidence: ${confidence}%`}
          >
            <XCircle size={12} aria-hidden="true" /> Ineligible
          </span>
        );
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
              Phase 2A Data Foundation • Conservative Eligibility & Deduplication
            </p>
          </div>
        </div>

        <div className="status-badge-group">
          <div className="pill-badge neutral">
            <span className="pulsing-dot" aria-hidden="true" />
            <span>Node v24 • Phase 2A Safe Baseline</span>
          </div>
          <div className="pill-badge warning-indicator">
            <Database size={13} aria-hidden="true" />
            <span>PostgreSQL: Schema Updated (Awaiting Neon Connection)</span>
          </div>
        </div>
      </header>

      {/* Prominent Demo Notice */}
      <section className="notice-banner" aria-label="Phase 2A Notice">
        <AlertTriangle className="notice-banner-icon" size={22} aria-hidden="true" />
        <div className="notice-banner-text">
          <h4>Phase 2A Data Foundation Ready</h4>
          <p>
            You are viewing the Phase 2A verified data model and conservative Pakistan eligibility
            framework. Postings below showcase the 4-state eligibility taxonomy (
            <strong>Confirmed</strong>, <strong>Likely</strong>, <strong>Unknown</strong>,{' '}
            <strong>Ineligible</strong>). A generic &quot;remote&quot; label returns unknown; explicit proof is
            required for confirmation.
          </p>
        </div>
      </section>

      {/* Metric Cards */}
      <section className="stat-grid" aria-label="Key Metrics">
        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Confirmed Pakistan</span>
            <CheckCircle2 size={18} color="var(--accent-emerald)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.eligibilityStatus === 'confirmed').length}
          </div>
          <div className="stat-subtext">Explicit Pakistan mention / verified EOR</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Likely Global Remote</span>
            <Globe size={18} color="var(--accent-cyan)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.eligibilityStatus === 'likely').length}
          </div>
          <div className="stat-subtext">Worldwide / async / contractor signals</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Eligibility Unknown</span>
            <HelpCircle size={18} color="var(--accent-amber)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.eligibilityStatus === 'unknown').length}
          </div>
          <div className="stat-subtext">Generic remote label without geo boundaries</div>
        </div>

        <div className="stat-card">
          <div className="stat-header">
            <span className="stat-label">Review-First Queue</span>
            <ShieldCheck size={18} color="var(--accent-violet)" aria-hidden="true" />
          </div>
          <div className="stat-value">
            {PLACEHOLDER_APPLICATIONS.filter((a) => a.status === 'review_pending').length}
          </div>
          <div className="stat-subtext">Awaiting human sign-off before submission</div>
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
              className={`tab-btn ${filter === 'confirmed' ? 'active' : ''}`}
              onClick={() => setFilter('confirmed')}
            >
              Confirmed PK (1)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'likely' ? 'active' : ''}`}
              onClick={() => setFilter('likely')}
            >
              Likely Global (1)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'unknown' ? 'active' : ''}`}
              onClick={() => setFilter('unknown')}
            >
              Unknown (1)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'not_eligible' ? 'active' : ''}`}
              onClick={() => setFilter('not_eligible')}
            >
              Ineligible (1)
            </button>
            <button
              type="button"
              className={`tab-btn ${filter === 'review_pending' ? 'active' : ''}`}
              onClick={() => setFilter('review_pending')}
            >
              Review Pending (2)
            </button>
          </nav>
        </div>

        <div className="table-responsive">
          <table className="custom-table" aria-label="Applications list">
            <thead>
              <tr>
                <th scope="col">Role & Company</th>
                <th scope="col">Source Feed</th>
                <th scope="col">Pakistan Eligibility</th>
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
                    <td>{renderEligibilityBadge(app.eligibilityStatus, app.eligibilityConfidence)}</td>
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
              <h4 style={{ fontSize: '0.86rem', color: 'var(--accent-cyan)', marginBottom: 8 }}>
                Eligibility Analysis & Evidence (Confidence: {selectedApp.eligibilityConfidence}%)
              </h4>
              <ul style={{ paddingLeft: 18, fontSize: '0.82rem', color: '#e2e8f0', lineHeight: 1.6 }}>
                {selectedApp.eligibilityReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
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
              {selectedApp.eligibilityStatus !== 'not_eligible' && (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* Database Schema & Architecture Information */}
      <section className="architecture-grid" aria-label="System Architecture & Schema">
        <div className="architecture-card">
          <h3>
            <Database size={18} aria-hidden="true" />
            Phase 2A Data Foundation
          </h3>
          <ul className="schema-table-list">
            <li className="schema-table-item">
              <div className="schema-table-name">jobs (Updated)</div>
              <div className="schema-table-desc">
                Source identity via non-null source_job_id, non-unique content_hash for similarity,
                4-state eligibility taxonomy, and lifecycle timestamps.
              </div>
            </li>
            <li className="schema-table-item">
              <div className="schema-table-name">job_sources (Updated)</div>
              <div className="schema-table-desc">
                Integrated health telemetry: poll_interval_minutes, last_polled_at, last_success_at,
                and error_count tracking.
              </div>
            </li>
            <li className="schema-table-item">
              <div className="schema-table-name">applications</div>
              <div className="schema-table-desc">
                Pipeline enforcing requires_human_review on every tracked prospective application.
              </div>
            </li>
          </ul>
        </div>

        <div className="architecture-card">
          <h3>
            <FileCode2 size={18} aria-hidden="true" />
            Deterministic Utilities
          </h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Pure TypeScript utilities in <code>src/lib/normalization/</code>:
          </p>
          <ul style={{ paddingLeft: 18, fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.6 }}>
            <li><code>normalizeJobUrl</code>: Preserves requisition IDs while stripping tracking tokens.</li>
            <li><code>evaluatePakistanEligibility</code>: Conservative 4-state engine with contradiction checks.</li>
            <li><code>generateJobFingerprint</code>: Fallback source IDs & non-colliding vacancy hashes.</li>
          </ul>
        </div>
      </section>

      {/* Footer */}
      <footer className="footer" role="contentinfo">
        <div>JobPilot AI — Phase 2A: Safe Data Foundation</div>
        <div>TypeScript • Next.js App Router • Neon PostgreSQL • Drizzle ORM</div>
      </footer>
    </div>
  );
}
