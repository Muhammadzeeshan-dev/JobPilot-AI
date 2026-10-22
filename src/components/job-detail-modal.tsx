'use client';

import React, { useState } from 'react';
import {
  X,
  ExternalLink,
  Building,
  MapPin,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  XCircle,
  Sparkles,
  Bookmark,
  Send,
  FileCheck,
  UserCheck,
  Award,
  Layers,
} from 'lucide-react';
import type { DashboardJobItem } from '@/lib/db/jobs-query';
import type { FitEvaluationResult } from '@/lib/matching/types';
import type { ApplicationStatus, ApplicationWithJob } from '@/lib/applications/types';
import {
  saveJobAction,
  updateApplicationAction,
} from '@/app/actions/applications';

interface JobDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: DashboardJobItem;
  fitEvaluation: FitEvaluationResult;
  currentApplication?: ApplicationWithJob | null;
  onApplicationUpdated?: (application: ApplicationWithJob) => void;
  onPrepareApplication?: (job: DashboardJobItem) => void;
}

export function JobDetailModal({
  isOpen,
  onClose,
  job,
  fitEvaluation,
  currentApplication,
  onApplicationUpdated,
  onPrepareApplication,
}: JobDetailModalProps) {
  const [appState, setAppState] = useState<ApplicationWithJob | null>(
    currentApplication ?? null
  );
  const [status, setStatus] = useState<ApplicationStatus>(
    currentApplication?.status ?? 'saved'
  );
  const [notes, setNotes] = useState(currentApplication?.notes ?? '');
  const [resumeRef, setResumeRef] = useState(currentApplication?.resumeRef ?? '');
  const [coverLetterRef, setCoverLetterRef] = useState(
    currentApplication?.coverLetterRef ?? ''
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  // Format publication date honestly
  const formatPublishedDate = (date: Date | null) => {
    if (!date) return 'Publication time unavailable (source feed omitted published date)';
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatDiscoveredDate = (date: Date) => {
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getScoreCircleClass = (grade: string) => {
    switch (grade) {
      case 'strong_match':
        return 'strong';
      case 'good_match':
        return 'good';
      case 'moderate_match':
        return 'moderate';
      default:
        return 'low';
    }
  };

  const handleSaveToPipeline = async () => {
    setIsUpdating(true);
    setStatusMessage(null);
    try {
      const res = await saveJobAction(job.id, notes || undefined);
      if (res.success && res.data) {
        setAppState(res.data);
        setStatus(res.data.status);
        setStatusMessage('Job saved to your review pipeline!');
        if (onApplicationUpdated) onApplicationUpdated(res.data);
      } else {
        setStatusMessage(`Error: ${res.error || 'Failed to save job'}`);
      }
    } catch (err) {
      setStatusMessage('Network error saving job to pipeline.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleUpdateStatus = async (newStatus: ApplicationStatus) => {
    setIsUpdating(true);
    setStatusMessage(null);
    try {
      if (!appState) {
        // If not saved yet, save first then update
        const saveRes = await saveJobAction(job.id, notes || undefined);
        if (!saveRes.success || !saveRes.data) {
          setStatusMessage('Failed to initialize application tracking');
          setIsUpdating(false);
          return;
        }
        const updateRes = await updateApplicationAction({
          id: saveRes.data.id,
          status: newStatus,
          notes: notes || undefined,
          resumeRef: resumeRef || undefined,
          coverLetterRef: coverLetterRef || undefined,
        });
        if (updateRes.success && updateRes.data) {
          setAppState(updateRes.data);
          setStatus(updateRes.data.status);
          setStatusMessage(`Status updated to "${newStatus.toUpperCase()}"!`);
          if (onApplicationUpdated) onApplicationUpdated(updateRes.data);
        }
      } else {
        const updateRes = await updateApplicationAction({
          id: appState.id,
          status: newStatus,
          notes: notes || undefined,
          resumeRef: resumeRef || undefined,
          coverLetterRef: coverLetterRef || undefined,
        });
        if (updateRes.success && updateRes.data) {
          setAppState(updateRes.data);
          setStatus(updateRes.data.status);
          setStatusMessage(`Status updated to "${newStatus.toUpperCase()}"!`);
          if (onApplicationUpdated) onApplicationUpdated(updateRes.data);
        } else {
          setStatusMessage(`Error: ${updateRes.error || 'Failed to update'}`);
        }
      }
    } catch {
      setStatusMessage('Network error updating application status.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!appState) {
      await handleSaveToPipeline();
      return;
    }
    setIsUpdating(true);
    setStatusMessage(null);
    try {
      const res = await updateApplicationAction({
        id: appState.id,
        notes,
        resumeRef: resumeRef || undefined,
        coverLetterRef: coverLetterRef || undefined,
      });
      if (res.success && res.data) {
        setAppState(res.data);
        setStatusMessage('Application notes saved!');
        if (onApplicationUpdated) onApplicationUpdated(res.data);
      }
    } catch {
      setStatusMessage('Failed to save notes.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="modal-title-group">
            <h3 id="job-detail-title">{job.title}</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Building size={14} />
                <strong>{job.company}</strong>
              </span>

              {job.location && (
                <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={13} />
                  <span>{job.location}</span>
                </span>
              )}

              <span className="badge-source">{job.sourceName}</span>
              {job.isRemote && <span className="badge-remote">Remote</span>}
              {job.jobType && <span className="pill-badge neutral">{job.jobType}</span>}
              {job.salarySnippet && <span className="badge-salary">{job.salarySnippet}</span>}
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close job details dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body">
          {/* Phase 6: Explainable Fit Scoring Hero */}
          <div className="fit-score-hero">
            <div className={`fit-score-badge-circle ${getScoreCircleClass(fitEvaluation.grade)}`}>
              <span>{fitEvaluation.overallScore}%</span>
              <span style={{ fontSize: '0.62rem', fontWeight: 600, textTransform: 'uppercase' }}>
                Fit
              </span>
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Explainable Candidate Fit Assessment
                </h4>
                <span
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: fitEvaluation.overallScore >= 70 ? '#34d399' : '#fbbf24',
                  }}
                >
                  {fitEvaluation.grade.replace('_', ' ')}
                </span>
              </div>

              {/* Subscores Grid */}
              <div className="fit-subscores-grid">
                <div className="fit-subscore-card">
                  <div className="fit-subscore-label">Skills (40%)</div>
                  <div className="fit-subscore-value">{fitEvaluation.skillScore}%</div>
                </div>
                <div className="fit-subscore-card">
                  <div className="fit-subscore-label">Role Target (25%)</div>
                  <div className="fit-subscore-value">{fitEvaluation.roleScore}%</div>
                </div>
                <div className="fit-subscore-card">
                  <div className="fit-subscore-label">Workplace (15%)</div>
                  <div className="fit-subscore-value">{fitEvaluation.remoteScore}%</div>
                </div>
                <div className="fit-subscore-card">
                  <div className="fit-subscore-label">Jurisdiction (20%)</div>
                  <div className="fit-subscore-value">{fitEvaluation.eligibilityScore}%</div>
                </div>
              </div>
            </div>
          </div>

          {/* Technical Skill Alignment Chips */}
          {(fitEvaluation.matchedSkills.length > 0 || fitEvaluation.partialSkills.length > 0 || fitEvaluation.missingSkills.length > 0) && (
            <div style={{ marginBottom: 16 }}>
              <h5 style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Technical Skill Alignment:
              </h5>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {fitEvaluation.matchedSkills.map((s) => (
                  <span key={s} className="fit-pill matched" title="Exact Match in Profile">
                    ✓ {s} (Exact Match)
                  </span>
                ))}
                {fitEvaluation.partialSkills.map((s) => (
                  <span key={s} className="fit-pill partial" title="Transferable / Related Cluster Experience">
                    ~ {s} (Related Cluster)
                  </span>
                ))}
                {fitEvaluation.missingSkills.map((s) => (
                  <span key={s} className="fit-pill missing" title="Mentioned in Posting, Not in Profile">
                    ⚠ {s} (Missing)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Fit Reasons Breakdown */}
          {fitEvaluation.reasons.length > 0 && (
            <div>
              <h5 style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Transparent Match Reasons:
              </h5>
              <div className="fit-reasons-list">
                {fitEvaluation.reasons.map((r, i) => (
                  <div key={i} className={`fit-reason-row ${r.type}`}>
                    <span>
                      {r.type === 'match' && '+ '}
                      {r.type === 'partial' && '~ '}
                      {r.type === 'unknown' && '? '}
                      {r.type === 'mismatch' && '- '}
                      {r.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Warnings Banner */}
          {fitEvaluation.warnings.length > 0 && (
            <div className="warning-callout">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Candidate Attention Required:</strong>
                <ul style={{ paddingLeft: 18, marginTop: 4 }}>
                  {fitEvaluation.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Human-in-the-Loop Application Tracking Pipeline */}
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '16px 20px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div>
                <h4 style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Human-In-The-Loop Tracking Pipeline
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Review-first workflow. JobPilot AI never submits applications automatically.
                </p>
              </div>

              {appState && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`badge-status ${appState.status}`}>
                    {appState.status}
                  </span>
                </div>
              )}
            </div>

            {/* Status Pipeline Buttons */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {(['saved', 'reviewed', 'applied', 'interviewing', 'offered', 'rejected'] as ApplicationStatus[]).map(
                (step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => handleUpdateStatus(step)}
                    disabled={isUpdating}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      textTransform: 'capitalize',
                      border: '1px solid',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      background:
                        status === step
                          ? 'rgba(56, 189, 248, 0.2)'
                          : 'rgba(255, 255, 255, 0.03)',
                      borderColor:
                        status === step
                          ? 'var(--accent-cyan)'
                          : 'var(--border-subtle)',
                      color:
                        status === step ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                    }}
                  >
                    {step === 'saved' && <Bookmark size={12} style={{ display: 'inline', marginRight: 4 }} />}
                    {step === 'reviewed' && <FileCheck size={12} style={{ display: 'inline', marginRight: 4 }} />}
                    {step === 'applied' && <Send size={12} style={{ display: 'inline', marginRight: 4 }} />}
                    {step === 'interviewing' && <UserCheck size={12} style={{ display: 'inline', marginRight: 4 }} />}
                    {step === 'offered' && <Award size={12} style={{ display: 'inline', marginRight: 4 }} />}
                    {step}
                  </button>
                )
              )}
            </div>

            {/* Notes & Reference fields */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="appNotes">Application Notes</label>
                <textarea
                  id="appNotes"
                  className="form-textarea"
                  rows={2}
                  placeholder="Notes, hiring manager name, tailored points, interview date..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="resumeRef">Tailored Resume Version / Link</label>
                  <input
                    id="resumeRef"
                    type="text"
                    className="form-input"
                    placeholder="e.g. resume_fullstack_v3.pdf"
                    value={resumeRef}
                    onChange={(e) => setResumeRef(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="coverLetterRef">Cover Letter Note / Ref</label>
                  <input
                    id="coverLetterRef"
                    type="text"
                    className="form-input"
                    placeholder="e.g. customized cover letter emphasizing React/Node"
                    value={coverLetterRef}
                    onChange={(e) => setCoverLetterRef(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
              {statusMessage ? (
                <span style={{ fontSize: '0.82rem', color: '#38bdf8' }}>{statusMessage}</span>
              ) : (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {appState ? `Tracked since ${new Date(appState.createdAt).toLocaleDateString()}` : 'Unsaved job'}
                </span>
              )}

              <button
                type="button"
                className="btn-secondary btn-action-sm"
                onClick={handleSaveNotes}
                disabled={isUpdating}
              >
                Save Tracking Notes
              </button>
            </div>
          </div>

          {/* Full Job Description Section */}
          <div>
            <h4 style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
              Complete Vacancy Description
            </h4>
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '16px 20px',
                fontSize: '0.88rem',
                lineHeight: 1.65,
                color: 'var(--text-primary)',
                maxHeight: '340px',
                overflowY: 'auto',
                whiteSpace: 'pre-line',
              }}
            >
              {job.description || job.descriptionExcerpt
                ? (job.description || job.descriptionExcerpt)
                : 'No extended description text was provided in the source feed. Please review requirements on the source portal.'}
            </div>
          </div>

          {/* Publication and Ingestion Auditing Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              padding: '12px 16px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={14} />
              <span>{formatPublishedDate(job.publishedAt)}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} />
              <span>Discovered: {formatDiscoveredDate(job.discoveredAt)}</span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>

          {onPrepareApplication && (
            <button
              type="button"
              className="btn-secondary"
              style={{ color: 'var(--accent-violet)', borderColor: 'rgba(129, 140, 248, 0.35)' }}
              onClick={() => {
                onClose();
                onPrepareApplication(job);
              }}
            >
              <Sparkles size={14} />
              <span>Prepare Application Materials</span>
            </button>
          )}

          {job.url && /^https?:\/\//i.test(job.url) ? (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
              onClick={() => {
                // If user clicks apply link, offer to mark as applied or reviewed
                if (status === 'saved') {
                  handleUpdateStatus('reviewed');
                }
              }}
            >
              <span>Apply on {job.sourceName}</span>
              <ExternalLink size={14} />
            </a>
          ) : (
            <button type="button" className="btn-primary" disabled>
              Application Link Unavailable
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
