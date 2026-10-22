import React from 'react';
import { getDashboardStats, getDashboardJobs } from '@/lib/db/jobs-query';
import { getCandidateProfile } from '@/lib/profile/service';
import { getApplications } from '@/lib/applications/service';
import { DashboardView } from '@/components/dashboard-view';

interface PageProps {
  searchParams: Promise<{
    q?: string;
    source?: string;
    remote?: string;
    eligibility?: string;
    sort?: string;
    minFit?: string;
    page?: string;
  }>;
}

export const dynamic = 'force-dynamic';

export default async function HomePage({ searchParams }: PageProps) {
  const params = await searchParams;

  const profile = await getCandidateProfile();

  // Query database concurrently on the server
  const [stats, jobsResult, applications] = await Promise.all([
    getDashboardStats(),
    getDashboardJobs(
      {
        q: params.q,
        source: params.source,
        remote: params.remote,
        eligibility: params.eligibility,
        sort: params.sort,
        minFit: params.minFit,
        page: params.page ? parseInt(params.page, 10) : 1,
        pageSize: 20,
      },
      profile
    ),
    getApplications(),
  ]);

  return (
    <DashboardView
      stats={stats}
      jobsResult={jobsResult}
      initialProfile={profile}
      initialApplications={applications}
    />
  );
}
