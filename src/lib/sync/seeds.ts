import type { SeedSource } from './types.ts';

/**
 * Approved, verified source registries for initial database seeding.
 * Configured with respectful polling intervals adhering to providers' terms of service.
 */
export const APPROVED_SOURCE_SEEDS: SeedSource[] = [
  {
    name: 'RemoteOK',
    slug: 'remoteok',
    baseUrl: 'https://remoteok.com',
    feedUrl: 'https://remoteok.com/api',
    pollIntervalMinutes: 240, // 4 hours
  },
  {
    name: 'Arbeitnow',
    slug: 'arbeitnow',
    baseUrl: 'https://www.arbeitnow.com',
    feedUrl: 'https://www.arbeitnow.com/api/job-board-api',
    pollIntervalMinutes: 360, // 6 hours
  },
  {
    name: 'Jobicy',
    slug: 'jobicy',
    baseUrl: 'https://jobicy.com',
    feedUrl: 'https://jobicy.com/api/v2/remote-jobs?count=50',
    pollIntervalMinutes: 360, // 6 hours
  },
  {
    name: 'Pakistan Tech ATS',
    slug: 'pakistan-tech-ats',
    baseUrl: 'https://boards-api.greenhouse.io',
    feedUrl: 'https://boards-api.greenhouse.io/v1/boards/joblogic/jobs?content=true',
    pollIntervalMinutes: 360, // 6 hours
  },
];
