import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatJobDescription,
  cleanDescriptionExcerpt,
  decodeHtmlEntities,
  normalizeJobTitle,
  normalizeCompanyName,
} from '../src/lib/normalization/text.ts';
import { generateJobFingerprint } from '../src/lib/normalization/fingerprint.ts';
import { calculateJobFitScore } from '../src/lib/matching/engine.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';

test('Description Formatting: 1. The OLIVER/Arbeitnow HTML example converts to clean readable text', () => {
  // Raw HTML variant
  const rawHtml =
    '<div class="content-intro"><p><span data-contrast="auto">Established in 2004, </span><strong><span data-contrast="none">OLIVER</span></strong><span data-contrast="auto"> is the world’s first and only specialist in designing, building, and running bespoke in-house agencies and marketing ecosystems for brands.</span></p></div>';
  const formattedHtml = formatJobDescription(rawHtml);
  assert.equal(
    formattedHtml,
    'Established in 2004, OLIVER is the world’s first and only specialist in designing, building, and running bespoke in-house agencies and marketing ecosystems for brands.'
  );
  assert.ok(!formattedHtml.includes('<'), 'Should not contain raw HTML opening tags');
  assert.ok(!formattedHtml.includes('>'), 'Should not contain raw HTML closing tags');

  // Entity-encoded HTML variant (as stored in database by Arbeitnow)
  const entityEncoded =
    '&lt;div class=&quot;content-intro&quot;&gt;&lt;p&gt;&lt;span data-contrast=&quot;auto&quot;&gt;Established in 2004, &lt;/span&gt;&lt;strong&gt;&lt;span data-contrast=&quot;none&quot;&gt;OLIVER&lt;/span&gt;&lt;/strong&gt;&lt;span data-contrast=&quot;auto&quot;&gt; is the world’s first and only specialist in designing, building, and running bespoke in-house agencies.&lt;/span&gt;&lt;/p&gt;&lt;/div&gt;';
  const formattedEncoded = formatJobDescription(entityEncoded);
  assert.equal(
    formattedEncoded,
    'Established in 2004, OLIVER is the world’s first and only specialist in designing, building, and running bespoke in-house agencies.'
  );
  assert.ok(!formattedEncoded.includes('&lt;'), 'Should decode entity-encoded tags');
  assert.ok(!formattedEncoded.includes('&gt;'), 'Should decode entity-encoded tags');
  assert.ok(!formattedEncoded.includes('<div'), 'Should strip decoded HTML tags');
});

test('Description Formatting: 2. Deeply nested HTML tags are stripped cleanly', () => {
  const nested =
    '<div class="wrapper"><section><article><p><span><strong><em>Nested Specialization</em></strong> in <mark>Distributed Systems</mark></span></p></article></section></div>';
  const formatted = formatJobDescription(nested);
  assert.equal(formatted, 'Nested Specialization in Distributed Systems');
});

test('Description Formatting: 3. Paragraphs, headings, and lists preserve structural spacing', () => {
  const structured =
    '<h1>Engineering Director</h1><h2>Role Overview</h2><p>Lead our core platform engineering teams across EMEA.</p><h3>Key Responsibilities:</h3><ul><li>Architect high-throughput event pipelines.</li><li>Mentor senior staff engineers.</li><li>Maintain 99.99% system availability.</li></ul><p>Competitive equity package included.</p>';
  const formatted = formatJobDescription(structured);

  assert.ok(formatted.includes('Engineering Director\n\nRole Overview'));
  assert.ok(formatted.includes('Lead our core platform engineering teams across EMEA.'));
  assert.ok(formatted.includes('• Architect high-throughput event pipelines.'));
  assert.ok(formatted.includes('• Mentor senior staff engineers.'));
  assert.ok(formatted.includes('• Maintain 99.99% system availability.'));
  assert.ok(formatted.includes('Competitive equity package included.'));
  assert.ok(!formatted.includes('<h1>') && !formatted.includes('<ul>') && !formatted.includes('<li>'));
});

test('Description Formatting: 4. HTML entities are accurately decoded (named, numeric, double-encoded)', () => {
  const entities =
    'Compensation: &euro;95,000 &plusmn; 10% &amp; &pound;80k OTE &mdash; &quot;High Impact&quot; &#39;Remote&#39; &copy; 2026 &trade;&nbsp;All rights reserved.';
  const formatted = formatJobDescription(entities);
  assert.equal(
    formatted,
    'Compensation: €95,000 ± 10% & £80k OTE — "High Impact" \'Remote\' © 2026 ™ All rights reserved.'
  );

  // Decimal and hex entities
  const numeric = 'Bullets &#8226; and dashes &#x2014; and quotes &#x201C;smart&#x201D;';
  const decodedNumeric = decodeHtmlEntities(numeric);
  assert.equal(decodedNumeric, 'Bullets • and dashes — and quotes “smart”');

  // Double-encoded entity (e.g. &amp;nbsp; -> ' ')
  const doubleEncoded = 'Paragraph 1.&amp;nbsp;Paragraph 2.';
  assert.equal(formatJobDescription(doubleEncoded), 'Paragraph 1. Paragraph 2.');
});

test('Description Formatting: 5. Scripts, styles, noscript, and SVG blocks are removed with content', () => {
  const dangerous =
    '<script type="text/javascript">window.location="http://evil.com";</script>' +
    '<style>body { display: none !important; }</style>' +
    '<noscript><p>Please enable javascript</p></noscript>' +
    '<svg height="100" width="100"><circle cx="50" cy="50" r="40" /></svg>' +
    '<!-- Sensitive internal comment -->' +
    '<p>Valid job vacancy details for candidate review.</p>';
  const formatted = formatJobDescription(dangerous);
  assert.equal(formatted, 'Valid job vacancy details for candidate review.');
  assert.ok(!formatted.includes('evil.com'));
  assert.ok(!formatted.includes('display: none'));
  assert.ok(!formatted.includes('enable javascript'));
  assert.ok(!formatted.includes('Sensitive internal'));
});

test('Description Formatting: 6. Plain-text descriptions are preserved intact without degradation', () => {
  const plainText =
    'Allego is a rapidly growing SaaS technology company in the Boston area.\n\nKey Responsibilities:\n• Lead strategic customer engagements\n• Coordinate with product engineering teams\n\nRequirements:\n• 5+ years enterprise SaaS experience\n• Experience with SQL & REST APIs';
  const formatted = formatJobDescription(plainText);
  assert.equal(formatted, plainText);

  // Plain-text math and comparison operators preserved
  const comparisons = 'Candidates with experience < 3 years or salary > $150k need not apply.';
  assert.equal(formatJobDescription(comparisons), comparisons);
});

test('Description Formatting: 7. Empty, null, undefined, and whitespace-only descriptions handle safely', () => {
  assert.equal(formatJobDescription(null), '');
  assert.equal(formatJobDescription(undefined), '');
  assert.equal(formatJobDescription(''), '');
  assert.equal(formatJobDescription('     '), '');
  assert.equal(formatJobDescription('\n\n\t  \r\n'), '');
  assert.equal(formatJobDescription('<p></p>'), '');
  assert.equal(formatJobDescription('<div>   <span></span></div>'), '');

  assert.equal(cleanDescriptionExcerpt(null), null);
  assert.equal(cleanDescriptionExcerpt(undefined), null);
  assert.equal(cleanDescriptionExcerpt('   '), null);
  assert.equal(cleanDescriptionExcerpt('<p></p>'), null);
});

test('Description Formatting: 8. Malformed HTML handles gracefully without crashing', () => {
  const malformed =
    '<p>Unclosed paragraph <strong>bold without closure <div>nested unclosed <a href="https://example.com">Broken link';
  const formatted = formatJobDescription(malformed);
  assert.ok(formatted.includes('Unclosed paragraph bold without closure'));
  assert.ok(formatted.includes('Broken link'));
  assert.ok(!formatted.includes('<p>'));
  assert.ok(!formatted.includes('<strong>'));
});

test('Description Formatting: 9. Descriptions from RemoteOK and Jobicy remain clean and readable', () => {
  // RemoteOK sample with <br/> tags and inline apply link
  const remoteOkSample =
    'Apryse - Commercial Account Manager, LATAM (English/Spanish). Location: Remote.<br/><br/>Apply: https://jobs.lever.co/apryse/apply<br/><br/>Please review qualifications.';
  const formattedRemoteOk = formatJobDescription(remoteOkSample);
  assert.ok(formattedRemoteOk.includes('Apryse - Commercial Account Manager'));
  assert.ok(formattedRemoteOk.includes('Apply: https://jobs.lever.co/apryse/apply'));
  assert.ok(formattedRemoteOk.includes('Please review qualifications.'));
  assert.ok(!formattedRemoteOk.includes('<br'));

  // Jobicy sample with clean plain-text requirements and bullets
  const jobicySample =
    'We are looking for a Senior React Engineer to join our growing product team.\n\nSkills:\n• React & Next.js\n• TypeScript\n• Tailwind CSS';
  const formattedJobicy = formatJobDescription(jobicySample);
  assert.equal(formattedJobicy, jobicySample);
});

test('Description Formatting: Regression guard: Fit scoring, deduplication, and fingerprinting invariant', () => {
  // 1. Deduplication fingerprinting does not use raw description and remains identical
  const fp = generateJobFingerprint({
    company: 'OLIVER',
    title: 'Senior Social Designer - 12 month FTC',
    url: 'https://www.arbeitnow.com/view/senior-social-designer-12-month-ftc-london-392019',
    location: 'London',
  });
  assert.equal(fp.normalizedCompany, 'oliver');
  assert.equal(fp.normalizedTitle, 'senior social designer - 12 month ftc');
  assert.ok(fp.contentHash.length === 64, 'SHA-256 contentHash generated properly');

  // 2. Fit scoring works with formatted readable text
  const cleanDesc = formatJobDescription(
    '<p>Seeking a <strong>Full Stack Developer</strong> with <strong>TypeScript</strong>, <strong>React</strong>, and <strong>Node.js</strong> experience.</p>'
  );
  const fit = calculateJobFitScore(
    {
      id: 999,
      title: 'Full Stack Developer',
      company: 'Tech Corp',
      location: 'Remote',
      isRemote: true,
      description: cleanDesc,
      eligibilityStatus: 'confirmed',
    },
    DEFAULT_CANDIDATE_PROFILE
  );
  assert.ok(fit.overallScore > 50, 'Candidate should receive positive score for matching stack');
  assert.ok(fit.matchedSkills.includes('TypeScript'));
});
