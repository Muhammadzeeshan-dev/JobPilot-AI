'use client';

import React, { useState, useRef } from 'react';
import {
  User,
  X,
  Check,
  Save,
  AlertCircle,
  Briefcase,
  GraduationCap,
  Sparkles,
  MapPin,
  FileText,
  UploadCloud,
  FileCheck,
} from 'lucide-react';
import type { CandidateProfileData } from '@/lib/profile/types';
import type { ExtractedCandidateProfile } from '@/lib/resume/types';
import { updateCandidateProfileAction } from '@/app/actions/profile';
import { parseResumeAction } from '@/app/actions/resume';
import { ResumeReviewModal } from './resume-review-modal';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProfile: CandidateProfileData;
  onProfileUpdated?: (updated: CandidateProfileData) => void;
}

const COMMON_SKILLS = [
  'React',
  'Next.js',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'PostgreSQL',
  'Tailwind',
  'MongoDB',
  'Docker',
  'Python',
  'REST',
  'Git',
];

export function ProfileModal({
  isOpen,
  onClose,
  initialProfile,
  onProfileUpdated,
}: ProfileModalProps) {
  const [profile, setProfile] = useState<CandidateProfileData>(initialProfile);
  const [skillInput, setSkillInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [extractedResume, setExtractedResume] = useState<ExtractedCandidateProfile | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleAddSkill = (skillToAdd: string) => {
    const trimmed = skillToAdd.trim();
    if (!trimmed) return;
    if (!profile.skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setProfile((prev) => ({
        ...prev,
        skills: [...prev.skills, trimmed],
      }));
    }
    setSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skillToRemove),
    }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Resume exceeds 5MB maximum file size limit.');
      return;
    }

    setIsUploading(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append('resume', file);

      const res = await parseResumeAction(formData);

      if (!res.success || !res.data) {
        setErrorMessage(res.error || 'Failed to extract text from document.');
      } else {
        setExtractedResume(res.data);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error uploading file.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleResumeApproved = (updatedProfile: CandidateProfileData) => {
    setProfile(updatedProfile);
    setSaveSuccess(true);
    if (onProfileUpdated) onProfileUpdated(updatedProfile);
    setTimeout(() => setSaveSuccess(false), 4000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    setSaveSuccess(false);

    try {
      const res = await updateCandidateProfileAction({
        fullName: profile.fullName,
        email: profile.email,
        headline: profile.headline,
        skills: profile.skills,
        education: profile.education,
        experienceYears: Number(profile.experienceYears) || 0,
        experienceSummary: profile.experienceSummary,
        preferredRoles: profile.preferredRoles,
        preferredLocations: profile.preferredLocations,
        remotePreference: profile.remotePreference,
        workAuthorization: profile.workAuthorization,
        resumeText: profile.resumeText,
      });

      if (!res.success || !res.data) {
        setErrorMessage(res.error || 'Failed to update profile');
      } else {
        setProfile(res.data);
        setSaveSuccess(true);
        if (onProfileUpdated) onProfileUpdated(res.data);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error saving profile');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="modal-dialog large" onClick={(e) => e.stopPropagation()}>
          {/* Header */}
          <div className="modal-header">
            <div className="modal-title-group" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="logo-icon" style={{ width: 34, height: 34, fontSize: '1rem' }} aria-hidden="true">
                <User size={18} />
              </div>
              <div>
                <h3 id="profile-modal-title">Candidate Profile & Fit Persona</h3>
                <p>Configure your skills and preferences to calculate transparent match scores.</p>
              </div>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close profile modal"
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSave} className="modal-body">
            {errorMessage && (
              <div className="warning-callout" role="alert">
                <AlertCircle size={16} />
                <span>{errorMessage}</span>
              </div>
            )}

            {saveSuccess && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#34d399',
                  fontSize: '0.86rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Check size={16} />
                <span>Profile updated successfully! Fit scores will now recalibrate against these attributes.</span>
              </div>
            )}

            {/* Resume Parser Card */}
            <div
              style={{
                padding: '14px 18px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.08), rgba(99, 102, 241, 0.06))',
                border: '1px solid var(--border-highlight)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(56, 189, 248, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  <UploadCloud size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Auto-Populate from Resume (PDF, DOCX, TXT)
                  </h4>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Upload your resume to extract skills, education, and roles. Staged for your review before saving.
                  </p>
                </div>
              </div>

              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".pdf,.docx,.txt,.md"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                  disabled={isUploading}
                />
                <button
                  type="button"
                  className="btn-secondary btn-action-sm"
                  style={{ borderColor: 'var(--accent-cyan)', color: 'var(--accent-cyan)' }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  {isUploading ? (
                    <span>Parsing Document...</span>
                  ) : (
                    <>
                      <FileCheck size={14} />
                      <span>Upload Resume</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Row 1: Identity */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="fullName">Full Name</label>
                <input
                  id="fullName"
                  type="text"
                  className="form-input"
                  value={profile.fullName}
                  onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="email">Email Address</label>
                <input
                  id="email"
                  type="email"
                  className="form-input"
                  value={profile.email ?? ''}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="experienceYears">Years of Experience</label>
                <input
                  id="experienceYears"
                  type="number"
                  min="0"
                  max="50"
                  className="form-input"
                  value={profile.experienceYears}
                  onChange={(e) => setProfile({ ...profile, experienceYears: parseInt(e.target.value, 10) || 0 })}
                />
              </div>
            </div>

            {/* Row 2: Headline */}
            <div className="form-group">
              <label className="form-label" htmlFor="headline">Professional Headline</label>
              <input
                id="headline"
                type="text"
                className="form-input"
                value={profile.headline ?? ''}
                placeholder="e.g. Full Stack Developer | React, TypeScript, Next.js, Node.js"
                onChange={(e) => setProfile({ ...profile, headline: e.target.value })}
              />
            </div>

            {/* Row 3: Skills with Interactive Badges */}
            <div className="form-group">
              <label className="form-label">
                Technical Skills & Tech Stack ({profile.skills.length} skills defined)
              </label>

              {/* Current Skills Chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {profile.skills.map((skill) => (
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
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                      aria-label={`Remove ${skill}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>

              {/* Input to add skill */}
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ flex: 1 }}
                  placeholder="Type a skill (e.g. GraphQL, Tailwind, PostgreSQL) and press Add"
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
                  Add Skill
                </button>
              </div>

              {/* Quick-add chips */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Quick add:</span>
                {COMMON_SKILLS.filter(
                  (cs) => !profile.skills.some((s) => s.toLowerCase() === cs.toLowerCase())
                ).map((cs) => (
                  <button
                    key={cs}
                    type="button"
                    onClick={() => handleAddSkill(cs)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      borderRadius: 'var(--radius-full)',
                      padding: '2px 8px',
                      fontSize: '0.72rem',
                      cursor: 'pointer',
                    }}
                  >
                    + {cs}
                  </button>
                ))}
              </div>
            </div>

            {/* Row 4: Preferences */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="remotePreference">Workplace Preference</label>
                <select
                  id="remotePreference"
                  className="form-select"
                  value={profile.remotePreference}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      remotePreference: e.target.value as CandidateProfileData['remotePreference'],
                    })
                  }
                >
                  <option value="remote_only">100% Remote Only</option>
                  <option value="hybrid">Hybrid Allowed</option>
                  <option value="any">Any (Onsite / Remote / Hybrid)</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="education">Education</label>
                <input
                  id="education"
                  type="text"
                  className="form-input"
                  value={profile.education ?? ''}
                  placeholder="e.g. BS Computer Science"
                  onChange={(e) => setProfile({ ...profile, education: e.target.value })}
                />
              </div>
            </div>

            {/* Row 5: Work Authorization & Targets */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="workAuth">Work Authorization & Citizenship</label>
                <input
                  id="workAuth"
                  type="text"
                  className="form-input"
                  value={profile.workAuthorization ?? ''}
                  placeholder="e.g. Pakistan Citizen / Worldwide B2B Contractor"
                  onChange={(e) => setProfile({ ...profile, workAuthorization: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="roles">Target Roles (comma-separated)</label>
                <input
                  id="roles"
                  type="text"
                  className="form-input"
                  value={profile.preferredRoles.join(', ')}
                  placeholder="e.g. React Developer, Full Stack Developer, Software Engineer Intern"
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      preferredRoles: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </div>
            </div>

            {/* Row 6: Resume Snippet / Bio */}
            <div className="form-group">
              <label className="form-label" htmlFor="resumeText">Resume Summary / Profile Bio</label>
              <textarea
                id="resumeText"
                className="form-textarea"
                rows={3}
                value={profile.resumeText ?? ''}
                placeholder="Candidate background, key accomplishments, project highlights..."
                onChange={(e) => setProfile({ ...profile, resumeText: e.target.value })}
              />
            </div>

            {/* Footer inside form */}
            <div className="modal-footer" style={{ padding: '12px 0 0 0' }}>
              <button type="button" className="btn-secondary" onClick={onClose} disabled={isSaving}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={isSaving}>
                {isSaving ? (
                  <>Saving...</>
                ) : (
                  <>
                    <Save size={15} />
                    <span>Save Candidate Profile</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Human Review Modal triggered when a resume is uploaded and parsed */}
      {extractedResume && (
        <ResumeReviewModal
          isOpen={Boolean(extractedResume)}
          onClose={() => setExtractedResume(null)}
          extracted={extractedResume}
          onApproved={handleResumeApproved}
        />
      )}
    </>
  );
}
