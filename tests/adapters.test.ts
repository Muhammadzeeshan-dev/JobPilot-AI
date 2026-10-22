import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteOkAdapter } from '../src/lib/ingestion/adapters/remoteok.ts';
import { ArbeitnowAdapter } from '../src/lib/ingestion/adapters/arbeitnow.ts';
import { JobicyAdapter } from '../src/lib/ingestion/adapters/jobicy.ts';

// Mock responses based on verified real-world payload structures
const MOCK_REMOTEOK_RESPONSE = [
  { legal: 'Terms of service and legal notice at index 0' },
  {
    id: 'rok-101',
    epoch: 1729497600,
    date: '2026-10-21T08:00:00Z',
    company: 'GitLab',
    position: 'Senior Full-Stack Engineer',
    tags: ['react', 'go', 'full-time'],
    description: 'Work from anywhere in the world. We hire via Deel globally.',
    location: 'Worldwide Remote',
    url: 'https://remoteok.com/remote-jobs/rok-101-senior-fullstack',
    salary_min: 120000,
    salary_max: 160000,
  },
  {
    id: 'rok-102',
    epoch: 1729497600,
    date: '2026-10-21T08:00:00Z',
    company: 'US Defense Tech',
    position: 'Cloud Architect',
    tags: ['aws', 'security'],
    description: 'Must be a US citizen and hold active security clearance.',
    location: 'Remote - US Only',
    url: 'https://remoteok.com/remote-jobs/rok-102-cloud-architect',
  },
  {
    // Malformed record missing required fields (no company or position)
    id: 'rok-bad-1',
    url: 'https://remoteok.com/remote-jobs/rok-bad',
  },
];

const MOCK_ARBEITNOW_RESPONSE = {
  data: [
    {
      slug: 'canonical-systems-engineer-551',
      company_name: 'Canonical Ltd.',
      title: 'Systems Engineer (Cloud & Linux)',
      description: 'Open to applicants residing in Pakistan and South Asia region.',
      remote: true,
      url: 'https://www.arbeitnow.com/jobs/canonical-systems-engineer-551',
      tags: ['Linux', 'Python'],
      job_types: ['Full-time'],
      location: 'Remote (Pakistan / EMEA)',
      created_at: 1729497600,
    },
    {
      // Missing title
      slug: 'bad-job',
      company_name: 'Unknown Co',
      url: 'https://www.arbeitnow.com/jobs/bad',
    },
  ],
};

const MOCK_JOBICY_RESPONSE = {
  apiVersion: '2.0',
  jobCount: 2,
  jobs: [
    {
      id: 99120,
      url: 'https://jobicy.com/jobs/99120-frontend-lead',
      jobSlug: '99120-frontend-lead',
      jobTitle: 'Frontend Lead',
      companyName: 'Automattic',
      jobGeo: 'Worldwide',
      jobIndustry: ['Engineering'],
      jobType: ['Full-time'],
      pubDate: '2026-10-21T06:00:00Z',
      annualSalaryMin: '130000',
      annualSalaryMax: '150000',
      salaryCurrency: 'USD',
      jobDescription: 'Generic remote position with distributed team.',
    },
    {
      // Missing ID -> must test fallback ID generation
      url: 'https://jobicy.com/jobs/no-id-backend-engineer',
      jobTitle: 'Backend Engineer',
      companyName: 'Shopify',
      jobGeo: 'Remote',
      pubDate: 'invalid-date-format', // Tests non-fatal date parsing
    },
  ],
};

test('RemoteOK Adapter: Successfully parses valid items, skips legal notice, and validates records', async () => {
  const adapter = new RemoteOkAdapter();

  const customFetch = async () =>
    new Response(JSON.stringify(MOCK_REMOTEOK_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await adapter.fetchJobs({ customFetch });

  assert.equal(result.health.isSuccess, true);
  assert.equal(result.jobs.length, 2); // 1 legal skipped, 2 valid parsed, 1 malformed skipped
  assert.equal(result.health.skippedMalformed, 1);

  const gitlabJob = result.jobs.find((j) => j.company === 'GitLab');
  assert.ok(gitlabJob);
  assert.equal(gitlabJob.sourceJobId, 'rok-101');
  assert.equal(gitlabJob.sourceSlug, 'remoteok');
  assert.equal(gitlabJob.attribution.sourceName, 'RemoteOK');
  assert.equal(gitlabJob.attribution.attributionText, 'Discovered via RemoteOK (remoteok.com)');
  assert.equal(gitlabJob.salarySnippet, '$120,000 - $160,000 USD/yr');
  assert.equal(gitlabJob.eligibilityStatus, 'likely'); // Worldwide + Deel

  const usOnlyJob = result.jobs.find((j) => j.company === 'US Defense Tech');
  assert.ok(usOnlyJob);
  assert.equal(usOnlyJob.eligibilityStatus, 'not_eligible'); // US Citizen + Security clearance
});

test('Arbeitnow Adapter: Successfully parses envelope, respects remote flag, and extracts dates', async () => {
  const adapter = new ArbeitnowAdapter();

  const customFetch = async () =>
    new Response(JSON.stringify(MOCK_ARBEITNOW_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await adapter.fetchJobs({ customFetch });

  assert.equal(result.health.isSuccess, true);
  assert.equal(result.jobs.length, 1);
  assert.equal(result.health.skippedMalformed, 1);

  const job = result.jobs[0];
  assert.equal(job.sourceJobId, 'canonical-systems-engineer-551');
  assert.equal(job.isRemote, true);
  assert.equal(job.eligibilityStatus, 'confirmed'); // Explicit Pakistan mention
  assert.ok(job.publishedAt instanceof Date);
  assert.equal(job.attribution.sourceName, 'Arbeitnow');
});

test('Jobicy Adapter: Handles fallback IDs when ID is missing and preserves attribution', async () => {
  const adapter = new JobicyAdapter();

  const customFetch = async () =>
    new Response(JSON.stringify(MOCK_JOBICY_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await adapter.fetchJobs({ customFetch });

  assert.equal(result.health.isSuccess, true);
  assert.equal(result.jobs.length, 2);

  // Item with ID
  const job1 = result.jobs[0];
  assert.equal(job1.sourceJobId, '99120');
  assert.equal(job1.attribution.sourceName, 'Jobicy');

  // Item with missing ID -> fallback to urlsha256:...
  const job2 = result.jobs[1];
  assert.ok(job2.sourceJobId.startsWith('urlsha256:'));
  assert.equal(job2.publishedAt, null); // Graceful fallback on invalid date string
});

test('Adapters: Gracefully handle empty feeds without errors', async () => {
  const rok = new RemoteOkAdapter();
  const arbeit = new ArbeitnowAdapter();
  const jobicy = new JobicyAdapter();

  const resRok = await rok.fetchJobs({
    customFetch: async () => new Response(JSON.stringify([]), { status: 200 }),
  });
  assert.equal(resRok.health.isSuccess, true);
  assert.equal(resRok.jobs.length, 0);

  const resArbeit = await arbeit.fetchJobs({
    customFetch: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
  });
  assert.equal(resArbeit.health.isSuccess, true);
  assert.equal(resArbeit.jobs.length, 0);

  const resJobicy = await jobicy.fetchJobs({
    customFetch: async () => new Response(JSON.stringify({ jobs: [] }), { status: 200 }),
  });
  assert.equal(resJobicy.health.isSuccess, true);
  assert.equal(resJobicy.jobs.length, 0);
});

test('Adapters: Handle HTTP errors (404, 500, 429) cleanly without throwing unhandled exceptions', async () => {
  const adapter = new RemoteOkAdapter();

  const fetch404 = async () => new Response('Not Found', { status: 404, statusText: 'Not Found' });
  const result404 = await adapter.fetchJobs({ customFetch: fetch404 });
  assert.equal(result404.health.isSuccess, false);
  assert.equal(result404.health.httpStatus, 404);
  assert.equal(result404.jobs.length, 0);

  const fetch500 = async () =>
    new Response('Internal Server Error', { status: 500, statusText: 'Internal Error' });
  const result500 = await adapter.fetchJobs({ customFetch: fetch500, maxRetries: 0 });
  assert.equal(result500.health.isSuccess, false);
  assert.equal(result500.health.httpStatus, 500);

  const fetch429 = async () =>
    new Response('Too Many Requests', { status: 429, statusText: 'Too Many Requests' });
  const result429 = await adapter.fetchJobs({ customFetch: fetch429, maxRetries: 0 });
  assert.equal(result429.health.isSuccess, false);
  assert.equal(result429.health.httpStatus, 429);
});

test('Adapters: Handle malformed JSON safely', async () => {
  const adapter = new ArbeitnowAdapter();
  const badJsonFetch = async () => new Response('{ "data": [ invalid json ... }', { status: 200 });

  const result = await adapter.fetchJobs({ customFetch: badJsonFetch });
  assert.equal(result.health.isSuccess, false);
  assert.ok(result.health.errorMessage?.includes('Malformed JSON'));
  assert.equal(result.jobs.length, 0);
});

test('Adapters: Safely drop items with unsafe URL protocols (javascript, data, file)', async () => {
  const adapter = new RemoteOkAdapter();
  const unsafePayload = [
    { legal: 'notice' },
    {
      id: 'rok-xss-1',
      company: 'Evil Corp',
      position: 'Hacker',
      url: 'javascript:alert(document.cookie)',
    },
    {
      id: 'rok-safe-1',
      company: 'Safe Corp',
      position: 'Engineer',
      url: 'https://remoteok.com/jobs/12345',
    },
  ];

  const result = await adapter.fetchJobs({
    customFetch: async () => new Response(JSON.stringify(unsafePayload), { status: 200 }),
  });

  assert.equal(result.jobs.length, 1);
  assert.equal(result.jobs[0].sourceJobId, 'rok-safe-1');
  assert.equal(result.jobs[0].url, 'https://remoteok.com/jobs/12345');
  assert.equal(result.health.skippedMalformed, 1);
});
