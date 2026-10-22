'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Briefcase,
  ExternalLink,
  Calendar,
  User,
  Mail,
  DollarSign,
  FileText,
  CheckCircle2,
  History,
  Download,
  Save,
  Sparkles,
} from 'lucide-react';
import type { ApplicationStatus, ApplicationWithJob, ApplicationEventRecord } from '@/lib/applications/types';
import { updateApplicationAction, getApplicationEventsAction } from '@/app/actions/applications';
import { recordMaterialsExportAction } from '@/app/actions/tailoring';
import { formatTailoredMaterialsMarkdown, formatTailoredMaterialsPlainText } from '@/lib/tailoring/export';
import type { SkillAlignmentItem } from '@/lib/tailoring/types';
import { DEFAULT_CANDIDATE_PROFILE, type CandidateProfileData } from '@/lib/profile/types';

interface ApplicationWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: ApplicationWithJob | null;
  onApplicationUpdated: (updated: ApplicationWithJob) => void;
  onOpenTailoring?: (jobId: number) => void;
}

type WorkspaceTab = 'details' | 'materials' | 'history';

const VALID_STATUS_SEQUENCE: { status: ApplicationStatus; label: string; description: string }[] = [
  { status: 'saved', label: 'Saved', description: 'Bookmarked for evaluation' },
  { status: 'reviewed', label: 'Reviewed', description: 'Requirements verified' },
  { status: 'materials_ready', label: 'Materials Ready', description: 'Cover letter & alignment approved' },
  { status: 'applied', label: 'Applied', description: 'Applied manually on portal' },
  { status: 'interviewing', label: 'Interviewing', description: 'Active interview pipeline' },
  { status: 'offered', label: 'Offered', description: 'Job offer received' },
  { status: 'rejected', label: 'Rejected', description: 'Application closed or rejected' },
];

export function ApplicationWorkspaceModal({
  isOpen,
  onClose,
  application,
  onApplicationUpdated,
  onOpenTailoring,
}: ApplicationWorkspaceModalProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('details');
  const [notes, setNotes] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [salaryOffered, setSalaryOffered] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [coverLetterText, setCoverLetterText] = useState('');
  const [events, setEvents] = useState<ApplicationEventRecord[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Sync state when application changes
  useEffect(() => {
    if (application) {
      setNotes(application.notes ?? '');
      setContactName(application.contactName ?? '');
      setContactEmail(application.contactEmail ?? '');
      setSalaryOffered(application.salaryOffered ?? '');
      setFollowUpDate(
        application.followUpDate
          ? new Date(application.followUpDate).toISOString().split('T')[0]
          : ''
      );
      setCoverLetterText(
        application.userEditedCoverLetter ?? application.generatedCoverLetter ?? ''
      );
      setSaveSuccessMsg(null);

      // Fetch event timeline
      setIsLoadingEvents(true);
      getApplicationEventsAction(application.id)
        .then((res) => {
          if (res.success && res.data) {
            setEvents(res.data);
          }
        })
        .finally(() => setIsLoadingEvents(false));
    }
  }, [application]);

  if (!isOpen || !application) return null;

  // Safe portal URL verification
  const isSafeUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  // Parse skill alignments if available
  let alignments: SkillAlignmentItem[] = [];
  try {
    if (application.generatedResumeAlignment) {
      alignments = JSON.parse(application.generatedResumeAlignment);
    }
  } catch {
    alignments = [];
  }

  // Parse missing skills
  let missingSkillsList: string[] = [];
  try {
    if (application.missingSkills) {
      missingSkillsList = JSON.parse(application.missingSkills);
    }
  } catch {
    missingSkillsList = [];
  }

  // Handle stage transition
  const handleTransitionStatus = async (newStatus: ApplicationStatus) => {
    if (newStatus === application.status) return;

    setIsSaving(true);
    try {
      const res = await updateApplicationAction({
        id: application.id,
        status: newStatus,
        notes: notes.trim() || undefined,
      });

      if (res.success && res.data) {
        onApplicationUpdated(res.data);
        setSaveSuccessMsg(`Moved to ${newStatus.replace('_', ' ').toUpperCase()}`);
        // Refresh event history
        const updatedEvents = await getApplicationEventsAction(application.id);
        if (updatedEvents.success && updatedEvents.data) {
          setEvents(updatedEvents.data);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Save details & notes
  const handleSaveDetails = async () => {
    setIsSaving(true);
    try {
      const res = await updateApplicationAction({
        id: application.id,
        notes: notes.trim() || undefined,
        contactName: contactName.trim() || null,
        contactEmail: contactEmail.trim() || null,
        salaryOffered: salaryOffered.trim() || null,
        followUpDate: followUpDate ? new Date(followUpDate) : null,
        userEditedCoverLetter: coverLetterText.trim() || undefined,
      });

      if (res.success && res.data) {
        onApplicationUpdated(res.data);
        setSaveSuccessMsg('Application workspace saved successfully');
        const updatedEvents = await getApplicationEventsAction(application.id);
        if (updatedEvents.success && updatedEvents.data) {
          setEvents(updatedEvents.data);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Clear follow-up date
  const handleClearFollowUp = () => {
    setFollowUpDate('');
  };

  // Export handlers
  const handleDownload = async (format: 'markdown' | 'text') => {
    const jobData = {
      title: application.role,
      company: application.company,
      description: application.job?.location ?? null,
      isRemote: application.job?.isRemote ?? true,
      url: application.portalUrl ?? undefined,
    };

    const candidateData: CandidateProfileData = {
      ...DEFAULT_CANDIDATE_PROFILE,
      id: application.candidateProfileId ?? undefined,
      fullName: 'Candidate',
    };

    const materialsData = {
      alignmentScore: 75,
      matchedSkills: [],
      partialSkills: [],
      missingSkills: missingSkillsList,
      skillAlignments: alignments,
      detectedJobKeywords: [],
      candidateEvidence: [],
      warnings: [],
      coverLetter: coverLetterText || application.generatedCoverLetter || '',
    };

    const content =
      format === 'markdown'
        ? formatTailoredMaterialsMarkdown(materialsData, jobData, candidateData)
        : formatTailoredMaterialsPlainText(materialsData, jobData, candidateData);

    const blob = new Blob([content], { type: format === 'markdown' ? 'text/markdown' : 'text/plain' });
    const url = URL.createObjectURL(blob);
    const safeCompany = application.company.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeRole = application.role.replace(/[^a-zA-Z0-9_-]/g, '_');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeCompany}_${safeRole}_Application_Materials.${format === 'markdown' ? 'md' : 'txt'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Audit export timestamp
    await recordMaterialsExportAction(application.id);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-workspace-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="modal-title-group" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="logo-icon" style={{ width: 34, height: 34 }}>
              <Briefcase size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 id="app-workspace-title" style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
                  {application.role}
                </h3>
                <span className={`badge-status ${application.status}`}>
                  {application.status.replace('_', ' ')}
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                Employer: <strong>{application.company}</strong>
                {application.job?.location ? ` • ${application.job.location}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isSafeUrl(application.portalUrl) && (
              <a
                href={application.portalUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary btn-action-sm"
                style={{ textDecoration: 'none' }}
                title="Open employer job portal directly"
              >
                <span>Job Posting</span>
                <ExternalLink size={13} />
              </a>
            )}
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close application workspace"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(0, 0, 0, 0.2)',
            padding: '0 20px',
            gap: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'details' ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'details' ? '2px solid var(--accent-cyan)' : '2px solid transparent',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Briefcase size={14} />
            <span>Overview & Contacts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'materials' ? 'var(--accent-violet)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'materials' ? '2px solid var(--accent-violet)' : '2px solid transparent',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <FileText size={14} />
            <span>Tailored Materials</span>
            {application.materialsApprovedAt && (
              <CheckCircle2 size={12} style={{ color: 'var(--accent-emerald)' }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            style={{
              padding: '12px 6px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'history' ? 'var(--accent-amber)' : 'var(--text-secondary)',
              borderBottom: activeTab === 'history' ? '2px solid var(--accent-amber)' : '2px solid transparent',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <History size={14} />
            <span>Timeline History ({events.length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ minHeight: '380px' }}>
          {saveSuccessMsg && (
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                color: '#6ee7b7',
                padding: '8px 14px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 14,
              }}
            >
              <CheckCircle2 size={14} />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {/* TAB 1: DETAILS & CONTACTS */}
          {activeTab === 'details' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Quick Pipeline Transition Bar */}
              <div>
                <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Pipeline Stage Progression:
                </label>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    marginTop: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  {VALID_STATUS_SEQUENCE.map((s) => {
                    const isCurrent = application.status === s.status;
                    return (
                      <button
                        key={s.status}
                        type="button"
                        onClick={() => handleTransitionStatus(s.status)}
                        disabled={isSaving || isCurrent}
                        title={s.description}
                        style={{
                          background: isCurrent ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.04)',
                          borderColor: isCurrent ? 'var(--accent-cyan)' : 'var(--border-subtle)',
                          borderWidth: 1,
                          borderStyle: 'solid',
                          color: isCurrent ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                          padding: '5px 10px',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: isCurrent ? 'default' : 'pointer',
                        }}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Key Dates Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 12,
                  background: 'rgba(255, 255, 255, 0.02)',
                  padding: 14,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Created / Saved</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 2 }}>
                    {new Date(application.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Materials Approved</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 2 }}>
                    {application.materialsApprovedAt
                      ? new Date(application.materialsApprovedAt).toLocaleDateString()
                      : 'Pending Approval'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Applied Date</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 2 }}>
                    {application.appliedAt
                      ? new Date(application.appliedAt).toLocaleDateString()
                      : 'Not Applied Yet'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Last Exported</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 2 }}>
                    {application.exportedAt
                      ? new Date(application.exportedAt).toLocaleDateString()
                      : 'Never Exported'}
                  </div>
                </div>
              </div>

              {/* Follow-up & Contact Fields */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                {/* Follow-up Date Field */}
                <div>
                  <label
                    htmlFor="follow-up-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      marginBottom: 6,
                    }}
                  >
                    <Calendar size={13} style={{ color: 'var(--accent-amber)' }} />
                    <span>Follow-Up Due Date:</span>
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id="follow-up-input"
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="filter-input"
                      style={{ flex: 1, padding: '7px 10px', fontSize: '0.82rem' }}
                    />
                    {followUpDate && (
                      <button
                        type="button"
                        onClick={handleClearFollowUp}
                        className="btn-secondary btn-action-sm"
                        title="Clear follow-up date"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Salary Offered Field */}
                <div>
                  <label
                    htmlFor="salary-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      marginBottom: 6,
                    }}
                  >
                    <DollarSign size={13} style={{ color: 'var(--accent-emerald)' }} />
                    <span>Compensation / Offer Range:</span>
                  </label>
                  <input
                    id="salary-input"
                    type="text"
                    value={salaryOffered}
                    onChange={(e) => setSalaryOffered(e.target.value)}
                    placeholder="e.g. $140,000 / year + equity"
                    className="filter-input"
                    style={{ width: '100%', padding: '7px 10px', fontSize: '0.82rem' }}
                  />
                </div>
              </div>

              {/* Recruiter / Contact Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label
                    htmlFor="contact-name-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      marginBottom: 6,
                    }}
                  >
                    <User size={13} />
                    <span>Recruiter / Contact Name:</span>
                  </label>
                  <input
                    id="contact-name-input"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Jane Doe (Tech Recruiter)"
                    className="filter-input"
                    style={{ width: '100%', padding: '7px 10px', fontSize: '0.82rem' }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email-input"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                      marginBottom: 6,
                    }}
                  >
                    <Mail size={13} />
                    <span>Contact Email / Link:</span>
                  </label>
                  <input
                    id="contact-email-input"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="e.g. recruiter@company.com"
                    className="filter-input"
                    style={{ width: '100%', padding: '7px 10px', fontSize: '0.82rem' }}
                  />
                </div>
              </div>

              {/* Application Notes */}
              <div>
                <label
                  htmlFor="notes-textarea"
                  style={{
                    display: 'block',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    marginBottom: 6,
                  }}
                >
                  Application Notes & Interview Prep:
                </label>
                <textarea
                  id="notes-textarea"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record interview notes, compensation details, referral names, or prep questions..."
                  className="filter-input"
                  style={{
                    width: '100%',
                    padding: '10px',
                    fontSize: '0.82rem',
                    lineHeight: 1.5,
                    resize: 'vertical',
                  }}
                />
              </div>
            </div>
          )}

          {/* TAB 2: TAILORED MATERIALS */}
          {activeTab === 'materials' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Material Status Banner */}
              <div
                style={{
                  background: 'rgba(129, 140, 248, 0.08)',
                  border: '1px solid rgba(129, 140, 248, 0.25)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={16} style={{ color: 'var(--accent-violet)' }} />
                    <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                      Tailored Application Materials
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                    {application.materialsApprovedAt
                      ? `Approved by candidate on ${new Date(application.materialsApprovedAt).toLocaleDateString()}`
                      : 'Draft materials generated — Candidate review required before applying'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {application.jobId && onOpenTailoring && (
                    <button
                      type="button"
                      className="btn-secondary btn-action-sm"
                      onClick={() => onOpenTailoring(application.jobId!)}
                      style={{ color: 'var(--accent-violet)', borderColor: 'rgba(129, 140, 248, 0.4)' }}
                    >
                      <Sparkles size={12} />
                      <span>Regenerate Materials</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary btn-action-sm"
                    onClick={() => handleDownload('markdown')}
                  >
                    <Download size={12} />
                    <span>Export .md</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-action-sm"
                    onClick={() => handleDownload('text')}
                  >
                    <Download size={12} />
                    <span>Export .txt</span>
                  </button>
                </div>
              </div>

              {/* Cover Letter Editor */}
              <div>
                <label
                  htmlFor="workspace-cover-letter"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    marginBottom: 6,
                  }}
                >
                  <span>Tailored Cover Letter:</span>
                  <span>{coverLetterText.length} characters</span>
                </label>
                <textarea
                  id="workspace-cover-letter"
                  rows={8}
                  value={coverLetterText}
                  onChange={(e) => setCoverLetterText(e.target.value)}
                  className="filter-input"
                  style={{
                    width: '100%',
                    padding: '12px',
                    fontSize: '0.84rem',
                    fontFamily: 'monospace',
                    lineHeight: 1.6,
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Resume Alignment Preview */}
              {alignments.length > 0 && (
                <div>
                  <h4 style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: 8 }}>
                    Job Requirements vs. Approved Profile Alignment
                  </h4>
                  <div
                    style={{
                      maxHeight: '200px',
                      overflowY: 'auto',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ background: 'rgba(0,0,0,0.3)', borderBottom: '1px solid var(--border-subtle)' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Requirement</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Status</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Candidate Evidence</th>
                        </tr>
                      </thead>
                      <tbody>
                        {alignments.map((a, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                            <td style={{ padding: '8px 12px', fontWeight: 600 }}>{a.skill}</td>
                            <td style={{ padding: '8px 12px' }}>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  background:
                                    a.status === 'match'
                                      ? 'rgba(16, 185, 129, 0.2)'
                                      : a.status === 'partial'
                                        ? 'rgba(245, 158, 11, 0.2)'
                                        : 'rgba(244, 63, 94, 0.2)',
                                  color:
                                    a.status === 'match'
                                      ? '#34d399'
                                      : a.status === 'partial'
                                        ? '#fbbf24'
                                        : '#fda4af',
                                }}
                              >
                                {a.status}
                              </span>
                            </td>
                            <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>
                              {a.evidence ?? 'None documented'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TIMELINE & AUDIT HISTORY */}
          {activeTab === 'history' && (
            <div>
              {isLoadingEvents ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                  Loading timeline history...
                </div>
              ) : events.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                  No historical events logged yet. Status transitions and notes will be recorded here.
                </div>
              ) : (
                <div className="timeline-list">
                  {events.map((ev) => (
                    <div key={ev.id} className="timeline-item">
                      <div className="timeline-dot" />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {ev.eventType.replace('_', ' ').toUpperCase()}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {ev.notes && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {ev.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            JobPilot AI never submits applications automatically. Human review is strictly mandatory.
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleSaveDetails}
              disabled={isSaving}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Save size={14} />
              <span>{isSaving ? 'Saving...' : 'Save Workspace'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
