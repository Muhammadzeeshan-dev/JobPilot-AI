'use client';

import React, { useState, useMemo } from 'react';
import {
  Briefcase,
  Search,
  Calendar,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  TrendingUp,
  Award,
  Filter,
  Layers,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import type { ApplicationStatus, ApplicationWithJob } from '@/lib/applications/types';
import type { CandidateProfileData } from '@/lib/profile/types';

interface ApplicationCockpitProps {
  applications: ApplicationWithJob[];
  candidateProfile: CandidateProfileData;
  onOpenWorkspace: (app: ApplicationWithJob) => void;
  onOpenTailoring: (jobId: number) => void;
  onAdvanceStage: (appId: number, nextStatus: ApplicationStatus) => void;
  onSwitchToDiscovery: () => void;
}

interface StageDefinition {
  key: ApplicationStatus;
  label: string;
  colorVar: string;
  description: string;
}

const PRIMARY_STAGES: StageDefinition[] = [
  { key: 'saved', label: 'Saved', colorVar: '#fbbf24', description: 'Bookmarked for evaluation' },
  { key: 'reviewed', label: 'Reviewed', colorVar: '#38bdf8', description: 'Job requirements verified' },
  { key: 'materials_ready', label: 'Materials Ready', colorVar: '#a5b4fc', description: 'Cover letter & alignment approved' },
  { key: 'applied', label: 'Applied', colorVar: '#818cf8', description: 'Submitted manually to employer' },
  { key: 'interviewing', label: 'Interviewing', colorVar: '#34d399', description: 'Active interview loops' },
  { key: 'offered', label: 'Offers', colorVar: '#4ade80', description: 'Offer received' },
];

export function ApplicationCockpit({
  applications,
  candidateProfile,
  onOpenWorkspace,
  onOpenTailoring,
  onAdvanceStage,
  onSwitchToDiscovery,
}: ApplicationCockpitProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showRejected, setShowRejected] = useState(false);
  const [selectedMobileStage, setSelectedMobileStage] = useState<ApplicationStatus | 'all'>('all');

  // Filter applications by search query
  const filteredApplications = useMemo(() => {
    return applications.filter((app) => {
      if (!showRejected && app.status === 'rejected') return false;
      if (showRejected && app.status !== 'rejected') return false;

      if (!searchQuery.trim()) return true;
      const term = searchQuery.toLowerCase();
      return (
        app.company.toLowerCase().includes(term) ||
        app.role.toLowerCase().includes(term) ||
        (app.notes && app.notes.toLowerCase().includes(term))
      );
    });
  }, [applications, searchQuery, showRejected]);

  // Group by stage
  const appsByStage = useMemo(() => {
    const map: Record<ApplicationStatus, ApplicationWithJob[]> = {
      saved: [],
      reviewed: [],
      materials_ready: [],
      applied: [],
      interviewing: [],
      offered: [],
      rejected: [],
    };
    for (const app of applications) {
      if (map[app.status]) {
        map[app.status].push(app);
      }
    }
    return map;
  }, [applications]);

  // Calculate upcoming / overdue follow-ups
  const followUpItems = useMemo(() => {
    const now = new Date();
    return applications
      .filter((app) => app.followUpDate && app.status !== 'rejected' && app.status !== 'offered')
      .map((app) => {
        const d = new Date(app.followUpDate!);
        const isOverdue = d < now;
        return { app, date: d, isOverdue };
      })
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [applications]);

  // Metrics summary
  const totalTracked = applications.length;
  const materialsReadyCount = appsByStage.materials_ready.length;
  const appliedCount = appsByStage.applied.length;
  const interviewingCount = appsByStage.interviewing.length;
  const offersCount = appsByStage.offered.length;
  const rejectedCount = appsByStage.rejected.length;

  // Determine next relevant action for an application
  const getNextAction = (app: ApplicationWithJob) => {
    switch (app.status) {
      case 'saved':
        return { label: 'Mark Reviewed', nextStatus: 'reviewed' as ApplicationStatus };
      case 'reviewed':
        return { label: 'Prepare Materials', isTailor: true };
      case 'materials_ready':
        return { label: 'Mark Applied', nextStatus: 'applied' as ApplicationStatus };
      case 'applied':
        return { label: 'Start Interview', nextStatus: 'interviewing' as ApplicationStatus };
      case 'interviewing':
        return { label: 'Mark Offered', nextStatus: 'offered' as ApplicationStatus };
      default:
        return null;
    }
  };

  return (
    <div className="cockpit-container">
      {/* Cockpit Top Bar / Metrics Summary */}
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.45)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
              <Layers size={20} style={{ color: 'var(--accent-cyan)' }} />
              <span>Application Pipeline & Cockpit</span>
            </h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Track applications, review materials, manage follow-ups, and record interview stages.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowRejected(!showRejected)}
              className="btn-secondary btn-action-sm"
              style={{
                borderColor: showRejected ? 'rgba(244, 63, 94, 0.4)' : undefined,
                color: showRejected ? '#fda4af' : undefined,
              }}
            >
              <span>{showRejected ? 'View Active Pipeline' : `Archived / Rejected (${rejectedCount})`}</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToDiscovery}
              className="btn-primary btn-action-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <span>+ Find More Vacancies</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {/* Metric Badges Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: 10,
          }}
        >
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Tracked</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>{totalTracked}</div>
          </div>

          <div style={{ background: 'rgba(129, 140, 248, 0.08)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(129, 140, 248, 0.25)' }}>
            <div style={{ fontSize: '0.72rem', color: '#a5b4fc', textTransform: 'uppercase' }}>Materials Ready</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#c7d2fe', marginTop: 2 }}>{materialsReadyCount}</div>
          </div>

          <div style={{ background: 'rgba(99, 102, 241, 0.08)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
            <div style={{ fontSize: '0.72rem', color: '#818cf8', textTransform: 'uppercase' }}>Applied</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#a5b4fc', marginTop: 2 }}>{appliedCount}</div>
          </div>

          <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
            <div style={{ fontSize: '0.72rem', color: '#34d399', textTransform: 'uppercase' }}>Interviewing</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#6ee7b7', marginTop: 2 }}>{interviewingCount}</div>
          </div>

          <div style={{ background: 'rgba(34, 197, 94, 0.1)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(34, 197, 94, 0.3)' }}>
            <div style={{ fontSize: '0.72rem', color: '#4ade80', textTransform: 'uppercase' }}>Offers Received</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#86efac', marginTop: 2 }}>{offersCount}</div>
          </div>

          <div style={{ background: 'rgba(245, 158, 11, 0.08)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ fontSize: '0.72rem', color: '#fbbf24', textTransform: 'uppercase' }}>Follow-ups Scheduled</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fde68a', marginTop: 2 }}>{followUpItems.length}</div>
          </div>
        </div>

        {/* Follow-up Alerts Widget (if any) */}
        {followUpItems.length > 0 && (
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.07)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: 'var(--radius-sm)',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fbbf24', fontWeight: 700, fontSize: '0.8rem' }}>
              <Calendar size={14} />
              <span>Upcoming Follow-Ups:</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {followUpItems.slice(0, 3).map(({ app, date, isOverdue }) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onOpenWorkspace(app)}
                  className={`cockpit-follow-up-chip ${isOverdue ? 'overdue' : 'due'}`}
                  style={{ cursor: 'pointer', border: 'none' }}
                >
                  <Clock size={11} />
                  <span>
                    {app.company}: {date.toLocaleDateString()} {isOverdue ? '(Overdue)' : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Cockpit Search & Filter Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tracked applications by role, company, or notes..."
              className="filter-input"
              style={{ width: '100%', paddingLeft: 34, fontSize: '0.82rem' }}
            />
          </div>
        </div>
      </div>

      {/* Main Kanban Pipeline Board */}
      {showRejected ? (
        /* REJECTED / ARCHIVED VIEW */
        <div style={{ background: 'rgba(15, 23, 42, 0.45)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: 18 }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fda4af', marginBottom: 12 }}>
            Archived / Rejected Applications ({appsByStage.rejected.length})
          </h3>
          {appsByStage.rejected.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              No applications are currently marked as rejected.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
              {appsByStage.rejected.map((app) => (
                <div
                  key={app.id}
                  onClick={() => onOpenWorkspace(app)}
                  className="cockpit-app-card"
                  style={{ opacity: 0.8 }}
                >
                  <div className="cockpit-card-role">{app.role}</div>
                  <div className="cockpit-card-company">{app.company}</div>
                  <div className="cockpit-card-meta">
                    <span className="badge-status rejected">Rejected</span>
                    {app.appliedAt && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Applied: {new Date(app.appliedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* 6 STAGES COLUMNAR PIPELINE */
        <div className="cockpit-pipeline">
          {PRIMARY_STAGES.map((col) => {
            const stageApps = appsByStage[col.key].filter((app) => {
              if (!searchQuery.trim()) return true;
              const term = searchQuery.toLowerCase();
              return (
                app.company.toLowerCase().includes(term) ||
                app.role.toLowerCase().includes(term) ||
                (app.notes && app.notes.toLowerCase().includes(term))
              );
            });

            return (
              <div key={col.key} className="cockpit-column">
                <div className="cockpit-column-header">
                  <div className="cockpit-column-title" style={{ color: col.colorVar }}>
                    <span>{col.label}</span>
                  </div>
                  <span className="cockpit-count-pill">{stageApps.length}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                  {stageApps.length === 0 ? (
                    <div
                      style={{
                        padding: '30px 10px',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '0.76rem',
                        fontStyle: 'italic',
                      }}
                    >
                      No jobs in {col.label}
                    </div>
                  ) : (
                    stageApps.map((app) => {
                      const nextAct = getNextAction(app);
                      return (
                        <div
                          key={app.id}
                          onClick={() => onOpenWorkspace(app)}
                          className="cockpit-app-card"
                        >
                          <div className="cockpit-card-role">{app.role}</div>
                          <div className="cockpit-card-company">{app.company}</div>

                          <div className="cockpit-card-meta">
                            {/* Materials Badge */}
                            {app.materialsApprovedAt ? (
                              <span
                                style={{
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#34d399',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <CheckCircle2 size={10} />
                                <span>Materials Ready</span>
                              </span>
                            ) : app.generatedCoverLetter ? (
                              <span
                                style={{
                                  background: 'rgba(129, 140, 248, 0.15)',
                                  color: '#a5b4fc',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                }}
                              >
                                Draft Prepared
                              </span>
                            ) : null}

                            {/* Exported Badge */}
                            {app.exportedAt && (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                Exported
                              </span>
                            )}
                          </div>

                          {/* Follow-up Chip if set */}
                          {app.followUpDate && (
                            <div style={{ marginTop: 2 }}>
                              <span
                                className={`cockpit-follow-up-chip ${
                                  new Date(app.followUpDate) < new Date() ? 'overdue' : 'scheduled'
                                }`}
                              >
                                <Clock size={10} />
                                <span>Follow-up: {new Date(app.followUpDate).toLocaleDateString()}</span>
                              </span>
                            </div>
                          )}

                          {/* Quick Action Button */}
                          {nextAct && (
                            <div
                              style={{
                                marginTop: 6,
                                paddingTop: 8,
                                borderTop: '1px solid rgba(255, 255, 255, 0.05)',
                                display: 'flex',
                                justifyContent: 'flex-end',
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {nextAct.isTailor ? (
                                <button
                                  type="button"
                                  onClick={() => app.jobId && onOpenTailoring(app.jobId)}
                                  className="btn-secondary btn-action-sm"
                                  style={{
                                    fontSize: '0.72rem',
                                    color: 'var(--accent-violet)',
                                    borderColor: 'rgba(129, 140, 248, 0.3)',
                                  }}
                                >
                                  <Sparkles size={11} />
                                  <span>Prepare Materials</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onAdvanceStage(app.id, nextAct.nextStatus!)}
                                  className="btn-secondary btn-action-sm"
                                  style={{ fontSize: '0.72rem' }}
                                >
                                  <span>{nextAct.label}</span>
                                  <ArrowRight size={11} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
