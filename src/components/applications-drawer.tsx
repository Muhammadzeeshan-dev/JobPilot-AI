'use client';

import React, { useState } from 'react';
import {
  X,
  Briefcase,
  ExternalLink,
  Calendar,
  CheckCircle2,
  Trash2,
  Clock,
  Bookmark,
  Send,
  FileCheck,
  UserCheck,
  Award,
} from 'lucide-react';
import type { ApplicationStatus, ApplicationWithJob } from '@/lib/applications/types';
import { updateApplicationAction, deleteApplicationAction } from '@/app/actions/applications';

interface ApplicationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  applications: ApplicationWithJob[];
  onApplicationUpdated?: (updated: ApplicationWithJob) => void;
  onApplicationDeleted?: (id: number) => void;
  onSelectJobForDetail?: (jobId: number) => void;
}

const STAGES: { key: ApplicationStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All Tracked' },
  { key: 'saved', label: 'Saved' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'materials_ready', label: 'Materials Ready' },
  { key: 'applied', label: 'Applied' },
  { key: 'interviewing', label: 'Interviewing' },
  { key: 'offered', label: 'Offered' },
  { key: 'rejected', label: 'Rejected' },
];

export function ApplicationsDrawer({
  isOpen,
  onClose,
  applications,
  onApplicationUpdated,
  onApplicationDeleted,
  onSelectJobForDetail,
}: ApplicationsDrawerProps) {
  const [activeTab, setActiveTab] = useState<ApplicationStatus | 'all'>('all');
  const [isMutating, setIsMutating] = useState<number | null>(null);

  if (!isOpen) return null;

  const filteredApps = applications.filter((app) =>
    activeTab === 'all' ? true : app.status === activeTab
  );

  const handleStatusChange = async (appId: number, newStatus: ApplicationStatus) => {
    setIsMutating(appId);
    try {
      const res = await updateApplicationAction({ id: appId, status: newStatus });
      if (res.success && res.data && onApplicationUpdated) {
        onApplicationUpdated(res.data);
      }
    } finally {
      setIsMutating(null);
    }
  };

  const handleDelete = async (appId: number) => {
    if (!window.confirm('Are you sure you want to remove this application from tracking?')) {
      return;
    }
    setIsMutating(appId);
    try {
      const res = await deleteApplicationAction(appId);
      if (res.success && onApplicationDeleted) {
        onApplicationDeleted(appId);
      }
    } finally {
      setIsMutating(null);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apps-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-title-group" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="logo-icon" style={{ width: 34, height: 34, fontSize: '1rem' }}>
              <Briefcase size={18} />
            </div>
            <div>
              <h3 id="apps-drawer-title">
                Human-in-the-Loop Application Cockpit ({applications.length})
              </h3>
              <p>Track, tailor, and progress your job applications through each lifecycle stage.</p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close applications cockpit"
          >
            <X size={16} />
          </button>
        </div>

        {/* Stage Filter Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '12px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            overflowX: 'auto',
            background: 'rgba(255, 255, 255, 0.01)',
          }}
        >
          {STAGES.map((s) => {
            const count =
              s.key === 'all'
                ? applications.length
                : applications.filter((a) => a.status === s.key).length;
            const isActive = activeTab === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setActiveTab(s.key)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid',
                  borderColor: isActive ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                  background: isActive ? 'rgba(56, 189, 248, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                  color: isActive ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{s.label}</span>
                <span
                  style={{
                    background: isActive ? 'var(--accent-cyan)' : 'rgba(255, 255, 255, 0.1)',
                    color: isActive ? '#090d16' : 'var(--text-muted)',
                    borderRadius: 'var(--radius-full)',
                    padding: '1px 6px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="modal-body" style={{ minHeight: '320px' }}>
          {filteredApps.length === 0 ? (
            <div className="empty-state" style={{ border: 'none', background: 'transparent' }}>
              <Briefcase className="empty-state-icon" />
              <h3>No applications in {activeTab === 'all' ? 'your tracker' : `"${activeTab}" stage`}</h3>
              <p>
                {applications.length === 0
                  ? "You haven't tracked any vacancies yet. Click 'Save' or 'Inspect' on any job card in the feed to initiate review."
                  : 'No jobs are currently marked with this status. Move jobs through your pipeline as you submit applications.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredApps.map((app) => (
                <div
                  key={app.id}
                  style={{
                    padding: '16px 20px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div>
                      <h4
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          marginBottom: 4,
                        }}
                      >
                        {app.role}
                      </h4>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          fontSize: '0.82rem',
                          color: 'var(--text-secondary)',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>
                          Company: <strong>{app.company}</strong>
                        </span>
                        {app.appliedAt && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Calendar size={13} />
                            Applied: {new Date(app.appliedAt).toLocaleDateString()}
                          </span>
                        )}
                        {app.reviewedAt && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CheckCircle2 size={13} />
                            Reviewed: {new Date(app.reviewedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`badge-status ${app.status}`}>{app.status}</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(app.id)}
                        disabled={isMutating === app.id}
                        title="Delete application"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: 4,
                        }}
                        aria-label="Delete application"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Notes & References if present */}
                  {(app.notes || app.resumeRef || app.coverLetterRef) && (
                    <div
                      style={{
                        background: 'rgba(0, 0, 0, 0.25)',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.82rem',
                        lineHeight: 1.5,
                      }}
                    >
                      {app.notes && (
                        <div>
                          <strong>Notes:</strong> {app.notes}
                        </div>
                      )}
                      {app.resumeRef && (
                        <div style={{ color: 'var(--accent-cyan)' }}>
                          <strong>Resume:</strong> {app.resumeRef}
                        </div>
                      )}
                      {app.coverLetterRef && (
                        <div style={{ color: 'var(--accent-violet)' }}>
                          <strong>Cover Letter:</strong> {app.coverLetterRef}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Pipeline Status Transition Row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Transition stage:
                      </span>
                      {(['saved', 'reviewed', 'materials_ready', 'applied', 'interviewing', 'offered', 'rejected'] as ApplicationStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleStatusChange(app.id, st)}
                            disabled={isMutating === app.id || app.status === st}
                            style={{
                              background:
                                app.status === st ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                              border: '1px solid',
                              borderColor:
                                app.status === st ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                              color: app.status === st ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                              padding: '3px 8px',
                              borderRadius: 'var(--radius-sm)',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: app.status === st ? 'default' : 'pointer',
                              textTransform: 'capitalize',
                            }}
                          >
                            {st === 'materials_ready' ? 'Materials Ready' : st}
                          </button>
                        )
                      )}
                    </div>

                    {app.portalUrl && /^https?:\/\//i.test(app.portalUrl) && (
                      <a
                        href={app.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary btn-action-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <span>Portal</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
