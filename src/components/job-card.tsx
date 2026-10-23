'use client';

import React from 'react';
import {
  ExternalLink,
  MapPin,
  Building,
  Calendar,
  Clock,
  CheckCircle,
  HelpCircle,
  XCircle,
  Sparkles,
  Bookmark,
  ChevronRight,
} from 'lucide-react';
import type { DashboardJobItem } from '@/lib/db/jobs-query';
import type { FitEvaluationResult } from '@/lib/matching/types';
import type { ApplicationWithJob } from '@/lib/applications/types';
import { isPakistanLocation } from '@/lib/matching/pakistan';

interface JobCardProps {
  job: DashboardJobItem;
  fitEvaluation?: FitEvaluationResult;
  application?: ApplicationWithJob | null;
  onInspect?: (job: DashboardJobItem) => void;
  onQuickSave?: (jobId: number) => void;
  onPrepareApplication?: (job: DashboardJobItem) => void;
}

export function JobCard({
  job,
  fitEvaluation,
  application,
  onInspect,
  onQuickSave,
  onPrepareApplication,
}: JobCardProps) {
  // Format published date honestly
  const formatPublishedDate = (date: Date | null) => {
    if (!date) return 'Publication time unavailable';
    return `Published: ${date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })}`;
  };

  const formatDiscoveredDate = (date: Date) => {
    return `Discovered: ${date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })}`;
  };

  const getEligibilityBadge = () => {
    // Top Priority Tier 1: Physically located in Pakistan (domestic vacancy)
    if (isPakistanLocation(job.location) && job.eligibilityStatus !== 'not_eligible') {
      return (
        <span
          className="badge-eligibility confirmed"
          style={{ background: 'rgba(16, 185, 129, 0.18)', border: '1px solid rgba(16, 185, 129, 0.45)', color: '#34d399' }}
          title={`Top Priority (Tier 1): Domestic vacancy physically located in Pakistan (${job.location ?? 'Pakistan'})`}
        >
          <MapPin size={12} />
          <span>Pakistan (Domestic)</span>
        </span>
      );
    }

    // Hard Veto (Tier 5): Explicitly disqualified / geogated (US-only, security clearance, etc.)
    if (job.eligibilityStatus === 'not_eligible') {
      return (
        <span className="badge-eligibility not_eligible" title="Disqualified (Tier 5): Geographic, US-only, or citizenship restrictions apply">
          <XCircle size={12} />
          <span>Not Eligible</span>
        </span>
      );
    }

    // Priority Tier 2: Remote vacancy explicitly verified open to applicants in Pakistan
    if (job.isRemote && job.eligibilityStatus === 'confirmed') {
      return (
        <span className="badge-eligibility confirmed" title="Priority (Tier 2): Remote vacancy explicitly verified open to applicants in Pakistan">
          <CheckCircle size={12} />
          <span>Open to Pakistan</span>
        </span>
      );
    }

    // Priority Tier 3: Remote vacancy with global contractor or EOR likelihood
    if (job.isRemote && job.eligibilityStatus === 'likely') {
      return (
        <span className="badge-eligibility likely" title="Priority (Tier 3): Global remote vacancy with international contractor or EOR indicators">
          <Sparkles size={12} />
          <span>Likely Global Remote</span>
        </span>
      );
    }

    // Priority Tier 4: Unknown policy or unverified on-site/hybrid boundaries
    return (
      <span className="badge-eligibility unknown" title="Priority (Tier 4): Generic remote/unverified: employer tax and work authorization boundaries not specified">
        <HelpCircle size={12} />
        <span>Unknown Policy</span>
      </span>
    );
  };

  const getFitBadge = () => {
    if (!fitEvaluation) return null;
    let badgeClass = 'low';
    if (fitEvaluation.grade === 'strong_match') badgeClass = 'strong';
    else if (fitEvaluation.grade === 'good_match') badgeClass = 'good';
    else if (fitEvaluation.grade === 'moderate_match') badgeClass = 'moderate';

    return (
      <span
        className={`badge-fit-card ${badgeClass}`}
        title={`Candidate Fit: ${fitEvaluation.overallScore}% (${fitEvaluation.grade.replace('_', ' ')})`}
      >
        <Sparkles size={11} />
        <span>{fitEvaluation.overallScore}% Fit</span>
      </span>
    );
  };

  return (
    <article className="job-card" id={`job-${job.id}`}>
      {/* Header: Title, Company, Location, and Core Badges */}
      <div className="job-card-header">
        <div className="job-main-info">
          <h3 className="job-title">{job.title}</h3>

          <div className="job-company-row">
            <span className="job-company-name">
              <Building size={14} style={{ display: 'inline', marginRight: 4, verticalAlign: '-2px' }} />
              {job.company}
            </span>

            {job.location && (
              <span className="job-location-item">
                <MapPin size={13} />
                <span>{job.location}</span>
              </span>
            )}
          </div>
        </div>

        {/* Badges Column */}
        <div className="job-badges-row">
          {/* Fit Score Badge */}
          {getFitBadge()}

          {/* Application Pipeline Status Badge if tracked */}
          {application && (
            <span className={`badge-status ${application.status}`}>
              {application.status}
            </span>
          )}

          <span className="badge-source">{job.sourceName}</span>

          {job.isRemote && <span className="badge-remote">Remote</span>}

          {job.jobType && <span className="pill-badge neutral">{job.jobType}</span>}

          {job.salarySnippet && <span className="badge-salary">{job.salarySnippet}</span>}

          {getEligibilityBadge()}
        </div>
      </div>

      {/* Description Excerpt */}
      {job.descriptionExcerpt && (
        <p className="job-description-excerpt">{job.descriptionExcerpt}</p>
      )}

      {/* Fit Explanation Highlights */}
      {fitEvaluation && (fitEvaluation.matchedSkills.length > 0 || fitEvaluation.partialSkills.length > 0 || fitEvaluation.missingSkills.length > 0) && (
        <div className="job-fit-summary-row" aria-label="Why this job matches me">
          <span className="fit-summary-label">Match Highlights:</span>
          {fitEvaluation.matchedSkills.slice(0, 3).map((skill) => (
            <span key={skill} className="fit-pill matched" title="Direct match from your profile">
              ✓ {skill}
            </span>
          ))}
          {fitEvaluation.partialSkills.slice(0, 2).map((skill) => (
            <span key={skill} className="fit-pill partial" title="Related cluster experience in profile">
              ~ {skill}
            </span>
          ))}
          {fitEvaluation.missingSkills.slice(0, 2).map((skill) => (
            <span key={skill} className="fit-pill missing" title="Mentioned in listing, missing in profile">
              ⚠ {skill}
            </span>
          ))}
        </div>
      )}

      {/* Eligibility Explanation Notes if present */}
      {job.eligibilityReasons.length > 0 && (
        <div
          style={{
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            background: 'rgba(255, 255, 255, 0.02)',
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            borderLeft: '2px solid rgba(56, 189, 248, 0.3)',
          }}
        >
          <strong>Eligibility Assessment:</strong> {job.eligibilityReasons.join(' ')}
        </div>
      )}

      {/* Freshness & Action Footer */}
      <div className="job-freshness-row">
        <div className="freshness-timestamps">
          <span className={`freshness-item ${job.publishedAt ? 'highlight-date' : 'unavailable'}`}>
            <Calendar size={13} />
            <span>{formatPublishedDate(job.publishedAt)}</span>
          </span>

          <span className="freshness-item" title="First ingested by JobPilot AI">
            <Clock size={13} />
            <span>{formatDiscoveredDate(job.discoveredAt)}</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Save / Status Button */}
          {!application ? (
            <button
              type="button"
              className="btn-secondary btn-action-sm"
              onClick={() => onQuickSave?.(job.id)}
              title="Save to review pipeline"
            >
              <Bookmark size={13} />
              <span>Save</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary btn-action-sm"
              onClick={() => onInspect?.(job)}
              title="View tracked application"
            >
              <span>Tracked ({application.status})</span>
            </button>
          )}

          {/* Inspect & Breakdown Button */}
          <button
            type="button"
            className="btn-secondary btn-action-sm"
            style={{ color: 'var(--accent-cyan)', borderColor: 'rgba(56, 189, 248, 0.3)' }}
            onClick={() => onInspect?.(job)}
          >
            <span>Inspect & Fit</span>
            <ChevronRight size={13} />
          </button>

          {/* Prepare Application Button (Phase 5) */}
          <button
            type="button"
            className="btn-secondary btn-action-sm"
            style={{ color: 'var(--accent-violet)', borderColor: 'rgba(129, 140, 248, 0.35)' }}
            onClick={() => onPrepareApplication?.(job)}
            title="Prepare tailored cover letter and resume alignment"
          >
            <Sparkles size={13} />
            <span>Prepare Application</span>
          </button>

          {/* Direct External Link */}
          {job.url && /^https?:\/\//i.test(job.url) ? (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="apply-button"
              aria-label={`Apply for ${job.title} at ${job.company} on ${job.sourceName}`}
            >
              <span>Apply</span>
              <ExternalLink size={13} />
            </a>
          ) : (
            <span className="apply-button disabled" aria-disabled="true">
              <span>Link Unavailable</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
