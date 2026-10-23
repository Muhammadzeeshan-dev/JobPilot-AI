import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PakistanTechAtsAdapter,
  DEFAULT_ATS_TARGETS,
  type AtsBoardTarget,
} from '../src/lib/ingestion/adapters/pakistan-tech-ats.ts';
import { getDefaultAdapters } from '../src/lib/ingestion/runner.ts';
import { isPakistanLocation } from '../src/lib/matching/pakistan.ts';

const MOCK_GREENHOUSE_JOBLOGIC_RESPONSE = {
  jobs: [
    {
      id: 4906839101,
      title: 'Automation Engineer',
      absolute_url: 'https://joblogic.com/careers/automation-engineer?gh_jid=4906839101',
      updated_at: '2026-10-21T07:12:49-04:00',
      first_published: '2026-10-21T07:12:49-04:00',
      company_name: 'Joblogic',
      location: {
        name: 'Lahore, Punjab, Pakistan',
      },
      content: '<p>Looking for an Automation Engineer with Python and Azure in Lahore.</p>',
    },
    {
      id: 4982739101,
      title: 'Flutter Developer',
      absolute_url: 'https://joblogic.com/careers/flutter-dev?gh_jid=4982739101',
      updated_at: '2026-10-22T08:00:00-04:00',
      first_published: '2026-10-22T08:00:00-04:00',
      company_name: 'Joblogic',
      location: {
        name: 'Lahore, Punjab, Pakistan',
      },
      content: '<p>Mobile developer role for cross-platform app development.</p>',
    },
    {
      // Foreign vacancy - should be cleanly filtered out
      id: 4999999001,
      title: 'UK Field Sales Executive',
      absolute_url: 'https://joblogic.com/careers/uk-sales?gh_jid=4999999001',
      updated_at: '2026-10-20T10:00:00-04:00',
      company_name: 'Joblogic',
      location: {
        name: 'Birmingham, United Kingdom',
      },
      content: '<p>On-site sales representative in the UK.</p>',
    },
    {
      // Malformed record missing required title and absolute_url
      id: 4999999999,
      company_name: 'Joblogic',
      location: {
        name: 'Lahore, Pakistan',
      },
    },
  ],
};

const MOCK_GREENHOUSE_CAREEM_RESPONSE = {
  jobs: [
    {
      id: 7107610002,
      title: 'Software Engineer I - Backend | NextGen Engineering',
      absolute_url: 'https://boards.greenhouse.io/careem/jobs/7107610002?gh_jid=7107610002',
      updated_at: '2026-10-22T02:55:51-04:00',
      first_published: '2026-10-22T02:55:51-04:00',
      company_name: 'Careem',
      location: {
        name: 'Karachi, Pakistan; Lahore, Pakistan',
      },
      content: '<p>Backend engineering role open in Karachi and Lahore tech hubs.</p>',
    },
    {
      // Dubai on-site role - should be filtered out
      id: 8873949002,
      title: 'Account Manager I',
      absolute_url: 'https://boards.greenhouse.io/careem/jobs/8873949002?gh_jid=8873949002',
      updated_at: '2026-10-09T07:09:25-04:00',
      company_name: 'Careem',
      location: {
        name: 'Dubai, United Arab Emirates',
      },
      content: '<p>On-site account manager in Dubai office.</p>',
    },
  ],
};

const MOCK_LEVER_PACKAGEX_RESPONSE = [
  {
    id: '5c31c87d-ac3a-4538-9e53-ffe1ad8c440b',
    text: 'Forward Deployed Engineer - Mobile',
    hostedUrl: 'https://jobs.lever.co/packagex/5c31c87d-ac3a-4538-9e53-ffe1ad8c440b',
    applyUrl: 'https://jobs.lever.co/packagex/5c31c87d-ac3a-4538-9e53-ffe1ad8c440b/apply',
    createdAt: 1729500000000,
    country: 'PK',
    workplaceType: 'onsite',
    categories: {
      commitment: 'Full Time',
      department: 'Product Engineering',
      location: 'Islamabad,PK',
      team: 'Customer Products',
    },
    descriptionPlain: 'Forward deployed mobile engineer using React Native in Islamabad.',
    description: '<div><p>Forward deployed mobile engineer using React Native in Islamabad.</p></div>',
  },
  {
    id: 'lever-us-1',
    text: 'US Enterprise Account Executive',
    hostedUrl: 'https://jobs.lever.co/packagex/lever-us-1',
    createdAt: 1729500000000,
    country: 'US',
    workplaceType: 'onsite',
    categories: {
      commitment: 'Full Time',
      department: 'Sales',
      location: 'New York, NY',
    },
    descriptionPlain: 'Must reside in New York, US.',
  },
  {
    // Unsafe protocol URL
    id: 'bad-lever-xss',
    text: 'Security Auditor',
    hostedUrl: 'javascript:alert(document.cookie)',
    country: 'PK',
    categories: {
      location: 'Karachi, Pakistan',
    },
  },
];

test('PakistanTechAtsAdapter: Correctly parses Greenhouse jobs and filters for Pakistan locations', async () => {
  const adapter = new PakistanTechAtsAdapter();

  const customTargets: AtsBoardTarget[] = [
    {
      provider: 'greenhouse',
      token: 'joblogic',
      companyName: 'Joblogic',
      baseUrl: 'https://joblogic.com',
      endpoint: 'https://boards-api.greenhouse.io/v1/boards/joblogic/jobs?content=true',
    },
  ];

  const customFetch = async () =>
    new Response(JSON.stringify(MOCK_GREENHOUSE_JOBLOGIC_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await adapter.fetchJobs({
    targets: customTargets,
    customFetch,
  });

  assert.equal(result.health.isSuccess, true);
  assert.equal(result.health.errorCount, 0);
  assert.equal(result.health.totalFetched, 4);
  // 2 valid Pakistan jobs (Automation Engineer, Flutter Developer)
  // UK Field Sales is filtered out; 1 malformed is skipped
  assert.equal(result.jobs.length, 2);
  assert.equal(result.health.skippedMalformed, 1);

  const [job1, job2] = result.jobs;
  assert.equal(job1.title, 'Automation Engineer');
  assert.equal(job1.company, 'Joblogic');
  assert.equal(job1.location, 'Lahore, Punjab, Pakistan');
  assert.equal(job1.sourceJobId, 'gh-joblogic-4906839101');
  assert.equal(isPakistanLocation(job1.location), true);
  assert.equal(job1.eligibilityStatus, 'confirmed');
  assert.ok(job1.contentHash);
  assert.ok(job1.publishedAt instanceof Date);
  assert.equal(job1.attribution.sourceSlug, 'pakistan-tech-ats');
  assert.equal(job1.attribution.sourceName, 'Pakistan Tech ATS');
  assert.equal(job1.attribution.sourceUrl, 'https://joblogic.com');

  assert.equal(job2.title, 'Flutter Developer');
  assert.equal(job2.sourceJobId, 'gh-joblogic-4982739101');
});

test('PakistanTechAtsAdapter: Correctly parses Lever jobs and filters for Pakistan locations', async () => {
  const adapter = new PakistanTechAtsAdapter();

  const customTargets: AtsBoardTarget[] = [
    {
      provider: 'lever',
      token: 'packagex',
      companyName: 'PackageX',
      baseUrl: 'https://packagex.com',
      endpoint: 'https://api.lever.co/v0/postings/packagex?mode=json',
    },
  ];

  const customFetch = async () =>
    new Response(JSON.stringify(MOCK_LEVER_PACKAGEX_RESPONSE), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  const result = await adapter.fetchJobs({
    targets: customTargets,
    customFetch,
  });

  assert.equal(result.health.isSuccess, true);
  assert.equal(result.health.errorCount, 0);
  assert.equal(result.health.totalFetched, 3);
  // 1 valid Pakistan job (Forward Deployed Engineer - Mobile)
  // 1 US job filtered out
  // 1 XSS bad URL skipped as malformed
  assert.equal(result.jobs.length, 1);
  assert.equal(result.health.skippedMalformed, 1);

  const job = result.jobs[0];
  assert.equal(job.title, 'Forward Deployed Engineer - Mobile');
  assert.equal(job.company, 'PackageX');
  assert.equal(job.location, 'Islamabad,PK');
  assert.equal(job.sourceJobId, 'lever-packagex-5c31c87d-ac3a-4538-9e53-ffe1ad8c440b');
  assert.equal(isPakistanLocation(job.location), true);
  assert.equal(job.jobType, 'Full Time');
  assert.ok(job.publishedAt instanceof Date);
});

test('PakistanTechAtsAdapter: Multi-target error isolation preserves successful targets when one fails', async () => {
  const adapter = new PakistanTechAtsAdapter();

  const customTargets: AtsBoardTarget[] = [
    {
      provider: 'greenhouse',
      token: 'careem',
      companyName: 'Careem',
      baseUrl: 'https://careem.com',
      endpoint: 'https://boards-api.greenhouse.io/v1/boards/careem/jobs?content=true',
    },
    {
      provider: 'lever',
      token: 'failing-company',
      companyName: 'Failing Co',
      baseUrl: 'https://failing.com',
      endpoint: 'https://api.lever.co/v0/postings/failing?mode=json',
    },
  ];

  const customFetch = async (url: RequestInfo | URL) => {
    const urlStr = String(url);
    if (urlStr.includes('careem')) {
      return new Response(JSON.stringify(MOCK_GREENHOUSE_CAREEM_RESPONSE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    // Failing company returns 500
    return new Response('Internal Server Error', {
      status: 500,
      statusText: 'Internal Error',
    });
  };

  const result = await adapter.fetchJobs({
    targets: customTargets,
    customFetch,
    maxRetries: 0,
  });

  // Health should be successful because Careem succeeded
  assert.equal(result.health.isSuccess, true);
  assert.equal(result.health.errorCount, 1);
  assert.ok(result.jobs.length > 0);
  assert.equal(result.jobs[0].company, 'Careem');
  assert.equal(result.jobs[0].title, 'Software Engineer I - Backend | NextGen Engineering');
  assert.ok(result.diagnostics.some((d) => d.includes('Failing Co')));
});

test('PakistanTechAtsAdapter: Fails gracefully when all targets fail', async () => {
  const adapter = new PakistanTechAtsAdapter();

  const customTargets: AtsBoardTarget[] = [
    {
      provider: 'greenhouse',
      token: 'down-target',
      companyName: 'Down Target',
      baseUrl: 'https://downtarget.com',
      endpoint: 'https://boards-api.greenhouse.io/v1/boards/down-target/jobs?content=true',
    },
  ];

  const customFetch = async () =>
    new Response('Service Unavailable', {
      status: 503,
      statusText: 'Service Unavailable',
    });

  const result = await adapter.fetchJobs({
    targets: customTargets,
    customFetch,
    maxRetries: 0,
  });

  assert.equal(result.health.isSuccess, false);
  assert.equal(result.health.errorCount, 1);
  assert.equal(result.jobs.length, 0);
  assert.ok(result.health.errorMessage?.includes('failed to respond') || result.health.errorMessage?.includes('Down Target'));
});

test('PakistanTechAtsAdapter: Registered properly in getDefaultAdapters()', () => {
  const adapters = getDefaultAdapters();
  const atsAdapter = adapters.find((a) => a.slug === 'pakistan-tech-ats');

  assert.ok(atsAdapter, 'PakistanTechAtsAdapter must be registered in getDefaultAdapters()');
  assert.equal(atsAdapter.name, 'Pakistan Tech ATS');
  assert.equal(atsAdapter.slug, 'pakistan-tech-ats');
  assert.ok(atsAdapter.baseUrl.startsWith('https://'));
  assert.ok(atsAdapter.endpoint.startsWith('https://'));
  assert.ok(DEFAULT_ATS_TARGETS.length >= 3);
});
