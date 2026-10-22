import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeJobUrl, isSafeHttpUrl } from '../src/lib/normalization/url.ts';

test('URL Normalization: Strips marketing and analytics tracking parameters', () => {
  const dirtyUrl =
    'https://careers.example.com/jobs/4521?utm_source=remoteok&utm_medium=feed&utm_campaign=october&ref=jobboard&fbclid=IwAR123';
  const result = normalizeJobUrl(dirtyUrl);

  assert.equal(result.isValid, true);
  assert.equal(result.canonicalUrl, 'https://careers.example.com/jobs/4521');
  assert.equal(result.hostname, 'careers.example.com');
  assert.ok(result.urlHash.length === 64);
});

test('URL Normalization: Preserves meaningful job routing and requisition parameters', () => {
  const atsUrl =
    'https://boards.greenhouse.io/gitlab/jobs/559281?gh_jid=559281&utm_source=aggregator&board=engineering';
  const result = normalizeJobUrl(atsUrl);

  assert.equal(result.isValid, true);
  // Preserves board and gh_jid, strips utm_source, sorts keys deterministically
  assert.equal(
    result.canonicalUrl,
    'https://boards.greenhouse.io/gitlab/jobs/559281?board=engineering&gh_jid=559281'
  );
});

test('URL Normalization: Sorts query parameters deterministically regardless of input order', () => {
  const url1 = 'https://jobs.lever.co/company/abc?reqId=100&dept=eng';
  const url2 = 'https://jobs.lever.co/company/abc?dept=eng&reqId=100';

  const res1 = normalizeJobUrl(url1);
  const res2 = normalizeJobUrl(url2);

  assert.equal(res1.canonicalUrl, res2.canonicalUrl);
  assert.equal(res1.urlHash, res2.urlHash);
});

test('URL Normalization: Rejects unsafe protocols (javascript, data, file)', () => {
  const jsUrl = 'javascript:alert(document.cookie)';
  const dataUrl = 'data:text/html,<script>alert(1)</script>';
  const fileUrl = 'file:///etc/passwd';

  const resJs = normalizeJobUrl(jsUrl);
  const resData = normalizeJobUrl(dataUrl);
  const resFile = normalizeJobUrl(fileUrl);

  assert.equal(resJs.isValid, false);
  assert.ok(resJs.error?.includes('Unsafe or unsupported protocol'));

  assert.equal(resData.isValid, false);
  assert.ok(resData.error?.includes('Unsafe or unsupported protocol'));

  assert.equal(resFile.isValid, false);
  assert.ok(resFile.error?.includes('Unsafe or unsupported protocol'));
});

test('URL Normalization: Safely handles malformed URLs and empty inputs', () => {
  const malformed = 'http://not a valid url!@#$';
  const empty = '';

  const resMalformed = normalizeJobUrl(malformed);
  const resEmpty = normalizeJobUrl(empty);

  assert.equal(resMalformed.isValid, false);
  assert.equal(resEmpty.isValid, false);
});

test('URL Normalization: isSafeHttpUrl strictly verifies safe web protocols', () => {
  assert.equal(isSafeHttpUrl('https://example.com/job/123'), true);
  assert.equal(isSafeHttpUrl('http://jobs.example.org'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,test'), false);
  assert.equal(isSafeHttpUrl('file:///c:/path'), false);
  assert.equal(isSafeHttpUrl(''), false);
  assert.equal(isSafeHttpUrl(null), false);
  assert.equal(isSafeHttpUrl(undefined), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
});
