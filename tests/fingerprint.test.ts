import test from 'node:test';
import assert from 'node:assert/strict';
import { generateJobFingerprint } from '../src/lib/normalization/fingerprint.ts';
import { normalizeCompanyName, normalizeJobTitle } from '../src/lib/normalization/text.ts';

test('Fingerprint: Deterministic source job ID and content hash for repeated ingestion', () => {
  const input = {
    company: 'GitLab, Inc.',
    title: '[Remote] Senior Frontend Engineer (React/TypeScript)',
    url: 'https://careers.gitlab.com/jobs/9921?utm_source=feed',
    externalJobId: 'gl-9921',
    location: 'Worldwide Remote',
  };

  const run1 = generateJobFingerprint(input);
  const run2 = generateJobFingerprint(input);

  assert.equal(run1.sourceJobId, 'gl-9921');
  assert.equal(run1.sourceJobId, run2.sourceJobId);
  assert.equal(run1.contentHash, run2.contentHash);
  assert.equal(run1.normalizedCompany, 'gitlab');
  assert.equal(run1.normalizedTitle, 'senior frontend engineer (react/typescript)');
});

test('Fingerprint: Deterministic fallback sourceJobId when external ID is missing or null', () => {
  const inputWithoutId = {
    company: 'Automattic LLC',
    title: 'Code Wrangler',
    url: 'https://automattic.com/work-with-us/code-wrangler/?ref=jobboard',
    externalJobId: null, // missing external ID
  };

  const result = generateJobFingerprint(inputWithoutId);

  // Must be strictly non-null and prefixed with urlsha256:
  assert.ok(result.sourceJobId.startsWith('urlsha256:'));
  assert.equal(result.sourceJobId.length, 10 + 64); // 'urlsha256:' + 64 hex chars

  // Re-running with same URL produces identical fallback ID
  const resultRepeat = generateJobFingerprint(inputWithoutId);
  assert.equal(result.sourceJobId, resultRepeat.sourceJobId);
});

test('Fingerprint: Distinct vacancies at same employer produce distinct content hashes', () => {
  // Case A: Similar titles representing distinct vacancies
  const vacancyA = generateJobFingerprint({
    company: 'Stripe',
    title: 'Backend Systems Engineer - Payments',
    url: 'https://stripe.com/jobs/101?reqId=101',
    externalJobId: 'stripe-101',
  });

  const vacancyB = generateJobFingerprint({
    company: 'Stripe',
    title: 'Backend Systems Engineer - Billing',
    url: 'https://stripe.com/jobs/102?reqId=102',
    externalJobId: 'stripe-102',
  });

  // Case B: Identical title with different requisition URLs/IDs
  const vacancyC1 = generateJobFingerprint({
    company: 'Stripe',
    title: 'Software Engineer',
    url: 'https://stripe.com/jobs/req-alpha?jobId=alpha',
    externalJobId: 'stripe-alpha',
  });

  const vacancyC2 = generateJobFingerprint({
    company: 'Stripe',
    title: 'Software Engineer',
    url: 'https://stripe.com/jobs/req-beta?jobId=beta',
    externalJobId: 'stripe-beta',
  });

  assert.notEqual(vacancyA.contentHash, vacancyB.contentHash);
  assert.notEqual(vacancyC1.contentHash, vacancyC2.contentHash);
  assert.notEqual(vacancyA.sourceJobId, vacancyB.sourceJobId);
});

test('Text Normalization: Strips legal suffixes and title clutter cleanly', () => {
  assert.equal(normalizeCompanyName('GitLab, Inc.'), 'gitlab');
  assert.equal(normalizeCompanyName('Canonical Group Ltd.'), 'canonical group');
  assert.equal(normalizeCompanyName('Automattic LLC'), 'automattic');
  assert.equal(normalizeCompanyName('Shopify Corp.'), 'shopify');

  assert.equal(
    normalizeJobTitle('[100% Remote] Senior Software Engineer (Go/Kubernetes) [Req-552]'),
    'senior software engineer (go/kubernetes)'
  );
  assert.equal(
    normalizeJobTitle('Product Designer (Worldwide Remote) - EMEA'),
    'product designer - emea'
  );
});
