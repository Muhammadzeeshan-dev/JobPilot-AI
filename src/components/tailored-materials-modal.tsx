'use client';

import React, { useState } from 'react';
import {
  X,
  Check,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  FileText,
  Layers,
  Edit3,
  Bookmark,
  CheckCircle2,
} from 'lucide-react';
import type { JobForTailoring, TailoredMaterialsResult } from '@/lib/tailoring/types';
import type { CandidateProfileData } from '@/lib/profile/types';
import type { ApplicationWithJob } from '@/lib/applications/types';
import {
  approveTailoredMaterialsAction,
  recordMaterialsExportAction,
} from '@/app/actions/tailoring';
import {
  formatTailoredMaterialsMarkdown,
  formatTailoredMaterialsPlainText,
} from '@/lib/tailoring/export';

interface TailoredMaterialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: JobForTailoring;
  candidate: CandidateProfileData;
  initialMaterials: TailoredMaterialsResult;
  initialApplication: ApplicationWithJob;
  onApplicationUpdated?: (updated: ApplicationWithJob) => void;
}

export function TailoredMaterialsModal({
  isOpen,
  onClose,
  job,
  candidate,
  initialMaterials,
  initialApplication,
  onApplicationUpdated,
}: TailoredMaterialsModalProps) {
  const [activeTab, setActiveTab] = useState<'cover_letter' | 'alignment'>('cover_letter');
  const [coverLetter, setCoverLetter] = useState(
    initialApplication.userEditedCoverLetter || initialMaterials.coverLetter
  );
  const [application, setApplication] = useState<ApplicationWithJob>(initialApplication);
  const [isApproving, setIsApproving] = useState(false);
  const [isApproved, setIsApproved] = useState(
    initialApplication.status === 'materials_ready' || Boolean(initialApplication.materialsApprovedAt)
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleApprove = async () => {
    setIsApproving(true);
    setStatusMessage(null);
    try {
      const res = await approveTailoredMaterialsAction({
        applicationId: application.id,
        userEditedCoverLetter: coverLetter,
      });

      if (res.success && res.data) {
        setApplication(res.data);
        setIsApproved(true);
        setStatusMessage('Application materials approved and saved as MATERIALS_READY!');
        if (onApplicationUpdated) onApplicationUpdated(res.data);
      } else {
        setStatusMessage(res.error || 'Failed to approve materials');
      }
    } catch {
      setStatusMessage('Network error approving materials');
    } finally {
      setIsApproving(false);
    }
  };

  const handleExport = async (format: 'markdown' | 'text') => {
    try {
      const currentMaterials: TailoredMaterialsResult = {
        ...initialMaterials,
        coverLetter,
      };

      let content: string;
      let filename: string;
      let mime: string;

      const safeCompany = job.company.replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeTitle = job.title.replace(/[^a-zA-Z0-9_-]/g, '_');

      if (format === 'markdown') {
        content = formatTailoredMaterialsMarkdown(currentMaterials, job, candidate);
        filename = `Application_${safeCompany}_${safeTitle}.md`;
        mime = 'text/markdown;charset=utf-8;';
      } else {
        content = formatTailoredMaterialsPlainText(currentMaterials, job, candidate);
        filename = `Application_${safeCompany}_${safeTitle}.txt`;
        mime = 'text/plain;charset=utf-8;';
      }

      // Trigger browser download
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Record export timestamp in database
      await recordMaterialsExportAction(application.id);
      setStatusMessage(`Exported ${format.toUpperCase()} successfully!`);
    } catch (err) {
      console.error('Export error:', err);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tailor-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-title-group" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="logo-icon" style={{ width: 34, height: 34, fontSize: '1rem' }}>
              <Sparkles size={18} />
            </div>
            <div>
              <h3 id="tailor-modal-title">
                Tailored Application Workspace — {job.title}
              </h3>
              <p>
                Targeting <strong>{job.company}</strong> | Verified Candidate: <strong>{candidate.fullName}</strong>
              </p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close workspace">
            <X size={16} />
          </button>
        </div>

        {/* Human-in-the-Loop Review Banner */}
        <div
          style={{
            padding: '12px 24px',
            background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.12), rgba(129, 140, 248, 0.08))',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color="var(--accent-cyan)" />
            <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
              <strong>Generated — Review Required:</strong> JobPilot AI will not automatically submit this application.
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: initialMaterials.alignmentScore >= 75 ? '#34d399' : '#fbbf24',
                padding: '3px 8px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {initialMaterials.alignmentScore}% Skill Alignment
            </span>

            <span className={`badge-status ${application.status}`}>
              {application.status}
            </span>
          </div>
        </div>

        {/* Tab Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(255, 255, 255, 0.01)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('cover_letter')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid',
              borderColor: activeTab === 'cover_letter' ? 'var(--accent-cyan)' : 'transparent',
              background: activeTab === 'cover_letter' ? 'rgba(56, 189, 248, 0.12)' : 'transparent',
              color: activeTab === 'cover_letter' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Edit3 size={14} />
            <span>Tailored Cover Letter</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alignment')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid',
              borderColor: activeTab === 'alignment' ? 'var(--accent-cyan)' : 'transparent',
              background: activeTab === 'alignment' ? 'rgba(56, 189, 248, 0.12)' : 'transparent',
              color: activeTab === 'alignment' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Layers size={14} />
            <span>Resume Alignment Preview</span>
          </button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {statusMessage && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                color: 'var(--accent-cyan)',
                fontSize: '0.84rem',
              }}
            >
              {statusMessage}
            </div>
          )}

          {activeTab === 'cover_letter' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label" htmlFor="coverLetterEditor">
                  Editable Cover Letter Draft (Review, adjust, or personalize):
                </label>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {coverLetter.length} characters | {coverLetter.split(/\s+/).filter(Boolean).length} words
                </span>
              </div>

              <textarea
                id="coverLetterEditor"
                className="form-textarea"
                style={{
                  minHeight: '280px',
                  lineHeight: '1.6',
                  fontFamily: 'inherit',
                  fontSize: '0.88rem',
                }}
                value={coverLetter}
                onChange={(e) => {
                  setCoverLetter(e.target.value);
                  setIsApproved(false);
                }}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Alignment Table */}
              <div>
                <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Job Requirements vs. Approved Candidate Profile
                </h4>
                <div
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    overflow: 'hidden',
                  }}
                >
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ background: 'rgba(255, 255, 255, 0.04)', textAlign: 'left' }}>
                        <th style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                          Required Skill
                        </th>
                        <th style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                          Status
                        </th>
                        <th style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                          Verified Evidence
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {initialMaterials.skillAlignments.map((item, idx) => (
                        <tr
                          key={idx}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)',
                          }}
                        >
                          <td style={{ padding: '8px 14px', fontWeight: 600 }}>{item.skill}</td>
                          <td style={{ padding: '8px 14px' }}>
                            {item.status === 'match' && (
                              <span style={{ color: '#34d399', fontWeight: 700 }}>MATCH</span>
                            )}
                            {item.status === 'partial' && (
                              <span style={{ color: '#38bdf8', fontWeight: 700 }}>PARTIAL</span>
                            )}
                            {item.status === 'missing' && (
                              <span style={{ color: '#fda4af', fontWeight: 700 }}>NOT FOUND</span>
                            )}
                          </td>
                          <td style={{ padding: '8px 14px', color: 'var(--text-muted)' }}>
                            {item.evidence || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Verified Evidence Box */}
              <div>
                <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Verified Candidate Credentials Applied:
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {initialMaterials.candidateEvidence.map((ev, i) => (
                    <div
                      key={i}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(255, 255, 255, 0.02)',
                        borderLeft: '3px solid #10b981',
                        fontSize: '0.8rem',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {ev}
                    </div>
                  ))}
                </div>
              </div>

              {/* Warnings Box */}
              {initialMaterials.warnings.length > 0 && (
                <div className="warning-callout">
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Candidate Advisories:</strong>
                    <ul style={{ paddingLeft: 18, marginTop: 4 }}>
                      {initialMaterials.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          {/* Export Options */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Export:</span>
            <button
              type="button"
              className="btn-secondary btn-action-sm"
              onClick={() => handleExport('markdown')}
              title="Download tailored package as Markdown (.md)"
            >
              <Download size={13} />
              <span>Markdown</span>
            </button>
            <button
              type="button"
              className="btn-secondary btn-action-sm"
              onClick={() => handleExport('text')}
              title="Download tailored package as Plain Text (.txt)"
            >
              <Download size={13} />
              <span>Text</span>
            </button>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>

            {/* Approval button */}
            <button
              type="button"
              className="btn-primary"
              onClick={handleApprove}
              disabled={isApproving}
            >
              {isApproving ? (
                <span>Saving Approval...</span>
              ) : isApproved ? (
                <>
                  <CheckCircle2 size={15} />
                  <span>Approved (MATERIALS_READY)</span>
                </>
              ) : (
                <>
                  <Check size={15} />
                  <span>Approve Final Materials</span>
                </>
              )}
            </button>

            {/* Official Portal Apply Button */}
            {job.url && /^https?:\/\//i.test(job.url) && (
              <a
                href={job.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
                style={{ background: 'linear-gradient(135deg, #10b981, #059669)', textDecoration: 'none' }}
              >
                <span>Apply on Portal</span>
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
