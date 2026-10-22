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
} from 'lucide-react';
import type { DashboardJobItem } from '@/lib/db/jobs-query';

interface JobCardProps {
  job: DashboardJobItem;
}

export function JobCard({ job }: JobCardProps) {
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
    switch (job.eligibilityStatus) {
      case 'confirmed':
        return (
          <span className="badge-eligibility confirmed" title="Explicitly open to Pakistan / Worldwide candidates">
            <CheckCircle size={12} />
            <span>Confirmed Open ({job.eligibilityConfidence}%)</span>
          </span>
        );
      case 'likely':
        return (
          <span className="badge-eligibility likely" title="Global/worldwide remote with high hiring likelihood">
            <Sparkles size={12} />
            <span>Likely Remote ({job.eligibilityConfidence}%)</span>
          </span>
        );
      case 'not_eligible':
        return (
          <span className="badge-eligibility not_eligible" title="Geographic, US-only, or citizenship restrictions apply">
            <XCircle size={12} />
            <span>Not Eligible</span>
          </span>
        );
      case 'unknown':
      default:
        return (
          <span className="badge-eligibility unknown" title="Generic remote label without explicit geographic clarity">
            <HelpCircle size={12} />
            <span>Unknown Policy</span>
          </span>
        );
    }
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

        {job.url && /^https?:\/\//i.test(job.url) ? (
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className="apply-button"
            aria-label={`Apply for ${job.title} at ${job.company} on ${job.sourceName}`}
          >
            <span>Apply on {job.sourceName}</span>
            <ExternalLink size={13} />
          </a>
        ) : (
          <span className="apply-button disabled" aria-disabled="true">
            <span>Link Unavailable</span>
          </span>
        )}
      </div>
    </article>
  );
}
