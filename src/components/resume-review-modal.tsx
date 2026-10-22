'use client';

import React, { useState } from 'react';
import {
  X,
  Check,
  AlertTriangle,
  FileText,
  User,
  Mail,
  GraduationCap,
  Briefcase,
  Sparkles,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import type { ExtractedCandidateProfile, ExtractionConfidence } from '@/lib/resume/types';
import type { CandidateProfileData } from '@/lib/profile/types';
import { approveAndApplyResumeAction } from '@/app/actions/resume';

interface ResumeReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  extracted: ExtractedCandidateProfile;
  onApproved: (updatedProfile: CandidateProfileData) => void;
}

export function ResumeReviewModal({
  isOpen,
  onClose,
  extracted,
  onApproved,
}: ResumeReviewModalProps) {
  const [fullName, setFullName] = useState(extracted.fullName ?? '');
  const [email, setEmail] = useState(extracted.email ?? '');
  const [headline, setHeadline] = useState(extracted.headline ?? '');
  const [skills, setSkills] = useState<string[]>(extracted.skills ?? []);
  const [education, setEducation] = useState(extracted.education ?? '');
  const [experienceYears, setExperienceYears] = useState(extracted.experienceYears ?? 1);
  const [experienceSummary, setExperienceSummary] = useState(extracted.experienceSummary ?? '');
  const [preferredRoles, setPreferredRoles] = useState<string[]>(extracted.preferredRoles ?? []);
  const [workAuthorization, setWorkAuthorization] = useState(extracted.workAuthorization ?? '');
  const [skillInput, setSkillInput] = useState('');
  const [isApproving, setIsApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const renderConfidenceBadge = (conf: ExtractionConfidence) => {
    switch (conf) {
      case 'confirmed':
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#34d399',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}
          >
            <Check size={11} />
            <span>Confirmed</span>
          </span>
        );
      case 'needs_review':
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(245, 158, 11, 0.15)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#fbbf24',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}
          >
            <AlertTriangle size={11} />
            <span>Needs Review</span>
          </span>
        );
      case 'low':
      default:
        return (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(244, 63, 94, 0.15)',
              border: '1px solid rgba(244, 63, 94, 0.35)',
              color: '#fda4af',
              fontSize: '0.72rem',
              fontWeight: 600,
            }}
          >
            <span>Not Detected</span>
          </span>
        );
    }
  };

  const handleAddSkill = (s: string) => {
    const trimmed = s.trim();
    if (trimmed && !skills.some((sk) => sk.toLowerCase() === trimmed.toLowerCase())) {
      setSkills([...skills, trimmed]);
      setSkillInput('');
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills(skills.filter((s) => s !== skillToRemove));
  };

  const handleApprove = async () => {
    setIsApproving(true);
    setErrorMsg(null);
    try {
      const res = await approveAndApplyResumeAction({
        fullName: fullName.trim() || undefined,
        email: email.trim() || undefined,
        headline: headline.trim() || undefined,
        skills,
        education: education.trim() || undefined,
        experienceYears: Number(experienceYears) || 0,
        experienceSummary: experienceSummary.trim() || undefined,
        preferredRoles,
        workAuthorization: workAuthorization.trim() || undefined,
        resumeText: extracted.rawTextExcerpt,
        resumeFileName: extracted.fileName,
      });

      if (res.success && res.data) {
        onApproved(res.data);
        onClose();
      } else {
        setErrorMsg(res.error || 'Failed to approve profile.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error saving approved profile');
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-review-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-title-group" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="logo-icon" style={{ width: 34, height: 34, fontSize: '1rem' }}>
              <FileText size={18} />
            </div>
            <div>
              <h3 id="resume-review-title">Review Extracted Resume Data</h3>
              <p>
                Parsed from <strong>{extracted.fileName}</strong> ({(extracted.fileSizeBytes / 1024).toFixed(1)} KB)
              </p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        {/* Notice Banner */}
        <div style={{ padding: '12px 24px', background: 'rgba(56, 189, 248, 0.08)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color="var(--accent-cyan)" />
          <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <strong>Human Approval Required:</strong> JobPilot AI never silently overwrites your profile. Inspect and refine any extracted attributes before applying changes.
          </span>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ maxHeight: '68vh', overflowY: 'auto' }}>
          {errorMsg && (
            <div className="warning-callout">
              <AlertTriangle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Identity Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label className="form-label" htmlFor="revName">Full Name</label>
                {renderConfidenceBadge(extracted.confidence.name)}
              </div>
              <input
                id="revName"
                type="text"
                className="form-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label className="form-label" htmlFor="revEmail">Email Address</label>
                {renderConfidenceBadge(extracted.confidence.email)}
              </div>
              <input
                id="revEmail"
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label className="form-label" htmlFor="revExp">Experience (Years)</label>
                {renderConfidenceBadge(extracted.confidence.experience)}
              </div>
              <input
                id="revExp"
                type="number"
                min="0"
                max="50"
                className="form-input"
                value={experienceYears}
                onChange={(e) => setExperienceYears(parseInt(e.target.value, 10) || 0)}
              />
            </div>
          </div>

          {/* Headline */}
          <div className="form-group">
            <label className="form-label" htmlFor="revHeadline">Headline</label>
            <input
              id="revHeadline"
              type="text"
              className="form-input"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </div>

          {/* Skills */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="form-label">
                Detected Technical Skills ({skills.length} skills)
              </label>
              {renderConfidenceBadge(extracted.confidence.skills)}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {skills.map((skill) => (
                <span
                  key={skill}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-full)',
                    background: 'rgba(56, 189, 248, 0.12)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    color: 'var(--accent-cyan)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                  }}
                >
                  {skill}
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill)}
                    style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: 1 }}
                placeholder="Add missing skill..."
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill(skillInput);
                  }
                }}
              />
              <button
                type="button"
                className="btn-secondary btn-action-sm"
                onClick={() => handleAddSkill(skillInput)}
              >
                Add
              </button>
            </div>
          </div>

          {/* Education & Work Auth */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label className="form-label" htmlFor="revEdu">Education</label>
                {renderConfidenceBadge(extracted.confidence.education)}
              </div>
              <input
                id="revEdu"
                type="text"
                className="form-input"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="revAuth">Work Authorization</label>
              <input
                id="revAuth"
                type="text"
                className="form-input"
                value={workAuthorization}
                onChange={(e) => setWorkAuthorization(e.target.value)}
              />
            </div>
          </div>

          {/* Target Roles */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label className="form-label" htmlFor="revRoles">Target Roles</label>
              {renderConfidenceBadge(extracted.confidence.roles)}
            </div>
            <input
              id="revRoles"
              type="text"
              className="form-input"
              value={preferredRoles.join(', ')}
              onChange={(e) =>
                setPreferredRoles(
                  e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                )
              }
            />
          </div>

          {/* Raw Text Excerpt Preview */}
          <div className="form-group">
            <label className="form-label">Raw Text Extracted Preview (First 800 characters)</label>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(0, 0, 0, 0.3)',
                fontSize: '0.78rem',
                fontFamily: 'monospace',
                color: 'var(--text-muted)',
                maxHeight: '120px',
                overflowY: 'auto',
                whiteSpace: 'pre-line',
              }}
            >
              {extracted.rawTextExcerpt}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isApproving}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={handleApprove} disabled={isApproving}>
            {isApproving ? (
              <span>Saving...</span>
            ) : (
              <>
                <Check size={15} />
                <span>Approve & Update Profile</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
