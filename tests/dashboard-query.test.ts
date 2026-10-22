import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanDescriptionExcerpt, getDashboardJobs } from '../src/lib/db/jobs-query.ts';

test('Dashboard Query: cleanDescriptionExcerpt strips HTML tags, decodes entities, and truncates cleanly', () => {
  // 1. Basic HTML stripping
  const htmlInput = '<p>We are seeking a <strong>Senior Engineer</strong> with expertise in TypeScript &amp; Go.</p>';
  const stripped = cleanDescriptionExcerpt(htmlInput);
  assert.equal(stripped, 'We are seeking a Senior Engineer with expertise in TypeScript & Go.');

  // 2. HTML entities decoding
  const entitiesInput = 'Pay: $120k &quot;remote&quot; &amp; full-time &lt;benefits&gt; &#39;US &amp; Global&#39;';
  const decoded = cleanDescriptionExcerpt(entitiesInput);
  assert.equal(decoded, "Pay: $120k \"remote\" & full-time <benefits> 'US & Global'");

  // 3. Truncation with ellipsis
  const longInput = 'A'.repeat(300);
  const truncated = cleanDescriptionExcerpt(longInput, 100);
  assert.equal(truncated?.length, 103); // 100 + '...'
  assert.ok(truncated?.endsWith('...'));

  // 4. Safe handling of null, undefined, and empty inputs
  assert.equal(cleanDescriptionExcerpt(null), null);
  assert.equal(cleanDescriptionExcerpt(undefined), null);
  assert.equal(cleanDescriptionExcerpt('   '), null);
  assert.equal(cleanDescriptionExcerpt('<p></p>'), null);
});

test('Dashboard Query: getDashboardJobs safely handles missing or unconfigured database without crashing', async () => {
  // Temporarily unset DATABASE_URL to simulate connection failure
  const originalUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;

    const result = await getDashboardJobs({ page: 1, pageSize: 20 });
    assert.equal(result.jobs.length, 0);
    assert.equal(result.totalCount, 0);
    assert.ok(result.error, 'Should return error message gracefully');
    assert.equal(result.page, 1);
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }
});

test('Dashboard Query: Page number and pageSize are safely bounded', async () => {
  // Verifies bounds: page < 1 clamps to 1, pageSize clamps between 5 and 50
  const originalUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;

    const resultNegative = await getDashboardJobs({ page: -5, pageSize: 1000 });
    assert.equal(resultNegative.page, 1);
    assert.equal(resultNegative.pageSize, 50);

    const resultZero = await getDashboardJobs({ page: 0, pageSize: 2 });
    assert.equal(resultZero.page, 1);
    assert.equal(resultZero.pageSize, 5);
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }
});

test('Dashboard Query: getDashboardJobs safely handles best_match sort when database is unconfigured', async () => {
  const originalUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;

    const result = await getDashboardJobs({ sort: 'best_match', page: 1, pageSize: 20 });
    assert.equal(result.jobs.length, 0);
    assert.equal(result.totalCount, 0);
    assert.ok(result.error);
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }
});

test('Dashboard Query: getDashboardJobs safely handles minFit filter when database is unconfigured', async () => {
  const originalUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;

    const result = await getDashboardJobs({ minFit: 80, page: 1, pageSize: 20 });
    assert.equal(result.jobs.length, 0);
    assert.equal(result.totalCount, 0);
    assert.ok(result.error);
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }
});
