'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Search,
  Database,
  Briefcase,
  AlertTriangle,
} from 'lucide-react';
import type { DashboardJobItem, DashboardStatsResult, DashboardJobsResult } from '@/lib/db/jobs-query';
import type { CandidateProfileData } from '@/lib/profile/types';
import type { ApplicationWithJob } from '@/lib/applications/types';
import { calculateJobFitScore } from '@/lib/matching/engine';
import { saveJobAction } from '@/app/actions/applications';
import { DashboardHeader } from './dashboard-header';
import { DashboardStats } from './dashboard-stats';
import { DashboardFilters } from './dashboard-filters';
import { JobCard } from './job-card';
import { Pagination } from './pagination';
import { JobDetailModal } from './job-detail-modal';
import { ProfileModal } from './profile-modal';
import { ApplicationsDrawer } from './applications-drawer';
import { TailoredMaterialsModal } from './tailored-materials-modal';
import { ApplicationCockpit } from './application-cockpit';
import { ApplicationWorkspaceModal } from './application-workspace-modal';
import { generateTailoredMaterialsAction, type GenerateMaterialsResponse } from '@/app/actions/tailoring';
import { updateApplicationAction } from '@/app/actions/applications';

interface DashboardViewProps {
  stats: DashboardStatsResult;
  jobsResult: DashboardJobsResult;
  initialProfile: CandidateProfileData;
  initialApplications: ApplicationWithJob[];
}

export function DashboardView({
  stats,
  jobsResult,
  initialProfile,
  initialApplications,
}: DashboardViewProps) {
  const [activeTab, setActiveTab] = useState<'discovery' | 'cockpit'>('discovery');
  const [profile, setProfile] = useState<CandidateProfileData>(initialProfile);
  const [applications, setApplications] = useState<ApplicationWithJob[]>(initialApplications);
  const [selectedJob, setSelectedJob] = useState<DashboardJobItem | null>(null);
  const [selectedWorkspaceApp, setSelectedWorkspaceApp] = useState<ApplicationWithJob | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isApplicationsOpen, setIsApplicationsOpen] = useState(false);
  const [tailoringData, setTailoringData] = useState<GenerateMaterialsResponse | null>(null);
  const [isTailoringLoading, setIsTailoringLoading] = useState(false);

  const handlePrepareApplication = async (job: DashboardJobItem) => {
    setIsTailoringLoading(true);
    try {
      const res = await generateTailoredMaterialsAction(job.id);
      if (res.success && res.data) {
        setTailoringData(res.data);
      } else {
        alert(res.error || 'Failed to prepare tailored materials.');
      }
    } catch {
      alert('Network error preparing tailored materials.');
    } finally {
      setIsTailoringLoading(false);
    }
  };

  // Map of jobId -> Application for O(1) card lookups
  const applicationsMap = useMemo(() => {
    const map = new Map<number, ApplicationWithJob>();
    for (const app of applications) {
      if (app.jobId) {
        map.set(app.jobId, app);
      }
    }
    return map;
  }, [applications]);

  // Consume server-calculated fit evaluation directly, or re-evaluate live if profile was edited in modal
  const fitEvaluations = useMemo(() => {
    const map = new Map<number, ReturnType<typeof calculateJobFitScore>>();
    for (const job of jobsResult.jobs) {
      if (job.fitEvaluation && profile === initialProfile) {
        map.set(job.id, job.fitEvaluation);
      } else {
        map.set(
          job.id,
          calculateJobFitScore(
            {
              id: job.id,
              title: job.title,
              company: job.company,
              location: job.location,
              isRemote: job.isRemote,
              jobType: job.jobType,
              description: job.description || job.descriptionExcerpt,
              eligibilityStatus: job.eligibilityStatus as any,
            },
            profile
          )
        );
      }
    }
    return map;
  }, [jobsResult.jobs, profile, initialProfile]);

  const handleQuickSave = async (jobId: number) => {
    try {
      const res = await saveJobAction(jobId);
      if (res.success && res.data) {
        setApplications((prev) => {
          const filtered = prev.filter((a) => a.id !== res.data!.id);
          return [res.data!, ...filtered];
        });
        if (res.alreadyExists) {
          setSelectedWorkspaceApp(res.data);
        }
      }
    } catch (err) {
      console.error('Quick save error:', err);
    }
  };

  const handleApplicationUpdated = (updated: ApplicationWithJob) => {
    setApplications((prev) => {
      const filtered = prev.filter((a) => a.id !== updated.id);
      return [updated, ...filtered];
    });
  };

  const handleApplicationDeleted = (deletedId: number) => {
    setApplications((prev) => prev.filter((a) => a.id !== deletedId));
  };

  return (
    <main className="layout-wrapper">
      {/* 1. Header with Neon DB status, Source Telemetry, and Discovery / Cockpit Navigation */}
      <DashboardHeader
        sourcesHealth={stats.sourcesHealth}
        totalActiveJobs={stats.totalActiveJobs}
        trackedApplicationsCount={applications.length}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenApplications={() => setActiveTab('cockpit')}
      />

      {activeTab === 'cockpit' ? (
        /* APPLICATION COCKPIT (Phase 6) */
        <ApplicationCockpit
          applications={applications}
          candidateProfile={profile}
          onOpenWorkspace={(app) => setSelectedWorkspaceApp(app)}
          onOpenTailoring={(jobId) => {
            const match = jobsResult.jobs.find((j) => j.id === jobId);
            if (match) {
              handlePrepareApplication(match);
            }
          }}
          onAdvanceStage={async (appId, nextStatus) => {
            const res = await updateApplicationAction({ id: appId, status: nextStatus });
            if (res.success && res.data) {
              handleApplicationUpdated(res.data);
            }
          }}
          onSwitchToDiscovery={() => setActiveTab('discovery')}
        />
      ) : (
        /* JOB DISCOVERY FEED (Phases 1-5) */
        <>
          {/* 2. Phase 2D Live Database Notice Banner */}
          <section className="notice-banner" role="status" aria-label="Live Synchronization Banner">
            <div className="notice-banner-icon" aria-hidden="true">
              <ShieldCheck size={22} />
            </div>
            <div className="notice-banner-text">
              <h4>Review-First Live Application Cockpit Active</h4>
              <p>
                You are browsing <strong>{stats.totalActiveJobs.toLocaleString()} real active vacancies</strong>{' '}
                persisted into Neon PostgreSQL. JobPilot AI strictly enforces human-in-the-loop review before
                any application is submitted. Fit scores are transparently calculated against your candidate profile.
              </p>
            </div>
          </section>

          {/* 3. Aggregate Metric Cards */}
          <DashboardStats stats={stats} />

          {/* 4. Live Discovery Controls & Job Listings */}
          <section className="card-section" aria-label="Job Discovery Cockpit">
        <div className="section-header">
          <div className="section-title-group">
            <h2>Live Vacancy Feed</h2>
            <p>
              Search, filter, and discover verified remote opportunities directly from the live repository.
            </p>
          </div>

          <div className="pill-badge neutral">
            <span>
              Showing {jobsResult.jobs.length} of {jobsResult.totalCount.toLocaleString()} matches
            </span>
          </div>
        </div>

        {/* Discovery Filters Bar */}
        <DashboardFilters
          sources={stats.bySource.map((s) => ({ name: s.name, slug: s.slug }))}
        />

        {/* Database Query Error Warning if applicable */}
        {jobsResult.error && (
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(244, 63, 94, 0.1)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fda4af',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <AlertTriangle size={18} />
            <span>{jobsResult.error}</span>
          </div>
        )}

        {/* Job Listings or Empty State */}
        {jobsResult.jobs.length === 0 ? (
          <div className="empty-state">
            <Search className="empty-state-icon" />
            {jobsResult.totalCount > 0 ? (
              <>
                <h3>Page {jobsResult.page} is out of range</h3>
                <p>
                  There are <strong>{jobsResult.totalCount.toLocaleString()}</strong> matching vacancies across{' '}
                  <strong>{jobsResult.totalPages}</strong> pages.
                </p>
                <Link href="/" className="clear-filters-btn">
                  Back to Page 1
                </Link>
              </>
            ) : (
              <>
                <h3>No matching vacancies found</h3>
                <p>
                  We couldn&apos;t find any active jobs matching your search and filter criteria. Try adjusting your
                  keywords or resetting your filters.
                </p>
                <Link href="/" className="clear-filters-btn">
                  Reset All Filters
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="jobs-list">
              {jobsResult.jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  fitEvaluation={fitEvaluations.get(job.id)}
                  application={applicationsMap.get(job.id) || null}
                  onInspect={(j) => setSelectedJob(j)}
                  onQuickSave={handleQuickSave}
                  onPrepareApplication={handlePrepareApplication}
                />
              ))}
            </div>

            {/* Pagination Controls */}
            <Pagination
              page={jobsResult.page}
              totalPages={jobsResult.totalPages}
              totalCount={jobsResult.totalCount}
              pageSize={jobsResult.pageSize}
            />
          </>
        )}
      </section>

      {/* 5. Architectural & Persistence Safeguards Overview */}
      <section className="card-section" aria-label="System Guarantees">
        <div className="section-header">
          <div className="section-title-group">
            <h2>Human-in-the-Loop Architecture & Safeguards</h2>
            <p>Production rules governing JobPilot AI application tracking and candidate matching.</p>
          </div>
        </div>

        <div className="architecture-grid">
          <div className="architecture-card">
            <h3>
              <Database size={16} /> PostgreSQL Persistence
            </h3>
            <ul className="schema-table-list">
              <li className="schema-table-item">
                <div className="schema-table-name">Candidate Profile & Applications</div>
                <div className="schema-table-desc">
                  Stored in dedicated relational tables with foreign keys and unique constraints.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">Conservative Eligibility Model</div>
                <div className="schema-table-desc">
                  4-state taxonomy (confirmed, likely, unknown, not_eligible) prevents applying to US-only or geogated roles.
                </div>
              </li>
              <li className="schema-table-item">
                <div className="schema-table-name">Review-First Gate</div>
                <div className="schema-table-desc">
                  JobPilot AI strictly prohibits automated applications; user approval is required.
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>
        </>
      )}

      {/* 6. Footer */}
      <footer className="footer">
        <div>JobPilot AI — Phase 6 Application Cockpit & Tailoring Engine</div>
        <div>Connected: Neon Serverless PostgreSQL (Ohio us-east-2)</div>
      </footer>

      {/* Application Workspace Modal (Phase 6) */}
      {selectedWorkspaceApp && (
        <ApplicationWorkspaceModal
          isOpen={Boolean(selectedWorkspaceApp)}
          onClose={() => setSelectedWorkspaceApp(null)}
          application={selectedWorkspaceApp}
          onApplicationUpdated={(updated) => {
            handleApplicationUpdated(updated);
            setSelectedWorkspaceApp(updated);
          }}
          onOpenTailoring={(jobId) => {
            const match = jobsResult.jobs.find((j) => j.id === jobId);
            if (match) {
              handlePrepareApplication(match);
            }
          }}
        />
      )}

      {/* Job Inspection & Breakdown Modal */}
      {selectedJob && (
        <JobDetailModal
          isOpen={Boolean(selectedJob)}
          onClose={() => setSelectedJob(null)}
          job={selectedJob}
          fitEvaluation={
            fitEvaluations.get(selectedJob.id) ||
            calculateJobFitScore(
              {
                id: selectedJob.id,
                title: selectedJob.title,
                company: selectedJob.company,
                location: selectedJob.location,
                isRemote: selectedJob.isRemote,
                jobType: selectedJob.jobType,
                description: selectedJob.description || selectedJob.descriptionExcerpt,
                eligibilityStatus: selectedJob.eligibilityStatus as any,
              },
              profile
            )
          }
          currentApplication={applicationsMap.get(selectedJob.id) || null}
          onApplicationUpdated={handleApplicationUpdated}
          onPrepareApplication={handlePrepareApplication}
        />
      )}

      {/* Tailored Application Materials Workspace (Phase 5) */}
      {tailoringData && (
        <TailoredMaterialsModal
          isOpen={Boolean(tailoringData)}
          onClose={() => setTailoringData(null)}
          job={tailoringData.job}
          candidate={tailoringData.candidate}
          initialMaterials={tailoringData.materials}
          initialApplication={tailoringData.application}
          onApplicationUpdated={handleApplicationUpdated}
        />
      )}

      {/* Candidate Profile Editor Modal */}
      {isProfileOpen && (
        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          initialProfile={profile}
          onProfileUpdated={(updated) => setProfile(updated)}
        />
      )}

      {/* Applications Cockpit Drawer */}
      {isApplicationsOpen && (
        <ApplicationsDrawer
          isOpen={isApplicationsOpen}
          onClose={() => setIsApplicationsOpen(false)}
          applications={applications}
          onApplicationUpdated={handleApplicationUpdated}
          onApplicationDeleted={handleApplicationDeleted}
          onSelectJobForDetail={(jobId) => {
            const match = jobsResult.jobs.find((j) => j.id === jobId);
            if (match) {
              setIsApplicationsOpen(false);
              setSelectedJob(match);
            }
          }}
        />
      )}
    </main>
  );
}
