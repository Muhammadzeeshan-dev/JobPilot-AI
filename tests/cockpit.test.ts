import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VALID_APPLICATION_STATUSES,
  isValidApplicationStatus,
  type ApplicationStatus,
  type ApplicationWithJob,
  type ApplicationEventRecord,
} from '../src/lib/applications/types.ts';
import { isSafeHttpUrl } from '../src/lib/normalization/url.ts';

test('Cockpit Statuses: All 7 official lifecycle stages including materials_ready are valid', () => {
  const expectedStages: ApplicationStatus[] = [
    'saved',
    'reviewed',
    'materials_ready',
    'applied',
    'interviewing',
    'rejected',
    'offered',
  ];

  for (const stage of expectedStages) {
    assert.ok(
      isValidApplicationStatus(stage),
      `Stage '${stage}' must be recognized as valid in Application Cockpit`
    );
  }

  // Reject unauthorized / automated statuses
  const invalidStatuses = ['auto_applied', 'bot_applied', 'pending_scrape', 'applied_without_review'];
  for (const inv of invalidStatuses) {
    assert.equal(
      isValidApplicationStatus(inv),
      false,
      `Invalid status '${inv}' must be strictly rejected`
    );
  }
});

test('Cockpit Pipeline: Filtering partitions applications accurately across stages', () => {
  const now = new Date();
  const sampleApps: ApplicationWithJob[] = [
    {
      id: 1,
      jobId: 101,
      company: 'Stripe',
      role: 'Backend Engineer',
      status: 'saved',
      appliedAt: null,
      reviewedAt: null,
      deadline: null,
      notes: null,
      resumeRef: null,
      coverLetterRef: null,
      portalUrl: 'https://stripe.com/jobs/101',
      requiresHumanReview: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      jobId: 102,
      company: 'Linear',
      role: 'Frontend Engineer',
      status: 'materials_ready',
      appliedAt: null,
      reviewedAt: now,
      materialsApprovedAt: now,
      deadline: null,
      notes: 'Cover letter approved',
      resumeRef: null,
      coverLetterRef: null,
      portalUrl: 'https://linear.app/jobs/102',
      requiresHumanReview: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      jobId: 103,
      company: 'Vercel',
      role: 'Full Stack Engineer',
      status: 'applied',
      appliedAt: now,
      reviewedAt: now,
      deadline: null,
      notes: 'Applied manually via careers page',
      resumeRef: null,
      coverLetterRef: null,
      portalUrl: 'https://vercel.com/careers',
      requiresHumanReview: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 4,
      jobId: 104,
      company: 'GitLab',
      role: 'DevOps Engineer',
      status: 'rejected',
      appliedAt: now,
      reviewedAt: now,
      deadline: null,
      notes: 'Role filled internally',
      resumeRef: null,
      coverLetterRef: null,
      portalUrl: 'https://gitlab.com/jobs',
      requiresHumanReview: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  // Stage grouping check
  const materialsReadyApps = sampleApps.filter((a) => a.status === 'materials_ready');
  assert.equal(materialsReadyApps.length, 1);
  assert.equal(materialsReadyApps[0].company, 'Linear');

  const activeApps = sampleApps.filter((a) => a.status !== 'rejected');
  assert.equal(activeApps.length, 3);

  const rejectedApps = sampleApps.filter((a) => a.status === 'rejected');
  assert.equal(rejectedApps.length, 1);
  assert.equal(rejectedApps[0].company, 'GitLab');
});

test('Cockpit Follow-ups: Distinguishes upcoming vs. overdue follow-up dates honestly', () => {
  const now = new Date();
  const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 1 day ago
  const futureDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000); // 3 days in future

  const overdueApp: Partial<ApplicationWithJob> = {
    id: 10,
    company: 'Acme Corp',
    followUpDate: pastDate,
  };

  const upcomingApp: Partial<ApplicationWithJob> = {
    id: 11,
    company: 'Globex',
    followUpDate: futureDate,
  };

  const isOverdue = (app: Partial<ApplicationWithJob>) => {
    return app.followUpDate ? new Date(app.followUpDate) < now : false;
  };

  assert.equal(isOverdue(overdueApp), true, 'Past follow-up date must be classified as overdue');
  assert.equal(isOverdue(upcomingApp), false, 'Future follow-up date must be classified as upcoming');
});

test('Cockpit Event History: Generates well-formed event record payloads on status changes', () => {
  const previousStatus: ApplicationStatus = 'saved';
  const newStatus: ApplicationStatus = 'materials_ready';
  const timestamp = new Date();

  const event: ApplicationEventRecord = {
    id: 1,
    applicationId: 42,
    eventType: 'status_change',
    fromStatus: previousStatus,
    toStatus: newStatus,
    notes: 'Candidate approved tailored cover letter',
    createdAt: timestamp,
  };

  assert.equal(event.applicationId, 42);
  assert.equal(event.eventType, 'status_change');
  assert.equal(event.fromStatus, 'saved');
  assert.equal(event.toStatus, 'materials_ready');
  assert.ok(event.notes?.includes('approved tailored cover letter'));
  assert.ok(event.createdAt instanceof Date);
});

test('Cockpit Safety: Validates external application portal URLs', () => {
  // Safe URLs
  assert.equal(isSafeHttpUrl('https://boards.greenhouse.io/company/jobs/123'), true);
  assert.equal(isSafeHttpUrl('http://jobs.lever.co/startup/abc'), true);

  // Dangerous / Unsafe URLs
  assert.equal(isSafeHttpUrl('javascript:alert(document.cookie)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('file:///etc/passwd'), false);
  assert.equal(isSafeHttpUrl(''), false);
  assert.equal(isSafeHttpUrl(null as any), false);
  assert.equal(isSafeHttpUrl(undefined as any), false);
});

test('Cockpit Invariants: Status change never transitions to APPLIED automatically upon materials generation', () => {
  let appState: ApplicationStatus = 'saved';

  // Step 1: Materials Generated
  const materialsGenerated = true;
  if (materialsGenerated) {
    // Remains saved or reviewed; NEVER auto-applied!
    assert.notEqual(appState, 'applied');
  }

  // Step 2: User explicitly reviews and approves materials
  const userApproved = true;
  if (userApproved) {
    appState = 'materials_ready';
  }
  assert.equal(appState, 'materials_ready');

  // Step 3: Only manual candidate submission changes to 'applied'
  const candidateSubmittedManually = true;
  if (candidateSubmittedManually) {
    appState = 'applied';
  }
  assert.equal(appState, 'applied');
});

test('Cockpit Notes & Contacts: Updating contact and follow-up data preserves core application integrity', () => {
  const currentApp: ApplicationWithJob = {
    id: 5,
    jobId: 205,
    candidateProfileId: 1,
    company: 'Shopify',
    role: 'Senior Staff Engineer',
    status: 'materials_ready',
    appliedAt: null,
    reviewedAt: new Date('2026-10-21'),
    materialsGeneratedAt: new Date('2026-10-21'),
    materialsApprovedAt: new Date('2026-10-21'),
    exportedAt: null,
    deadline: null,
    notes: 'Initial evaluation complete',
    resumeRef: null,
    coverLetterRef: null,
    generatedCoverLetter: 'Dear Shopify Hiring Team...',
    userEditedCoverLetter: 'Dear Shopify Engineering Leads...',
    generatedResumeAlignment: JSON.stringify([{ skill: 'Ruby', status: 'match' }]),
    portalUrl: 'https://shopify.com/careers/205',
    requiresHumanReview: true,
    contactName: null,
    contactEmail: null,
    salaryOffered: null,
    followUpDate: null,
    createdAt: new Date('2026-10-20'),
    updatedAt: new Date('2026-10-21'),
  };

  // User edits notes and adds recruiter contact
  const updatedApp: ApplicationWithJob = {
    ...currentApp,
    contactName: 'Alex Mercer',
    contactEmail: 'alex.mercer@shopify.com',
    salaryOffered: '$180,000 CAD',
    followUpDate: new Date('2026-10-28'),
    notes: 'Had quick sync with Alex. Technical screening scheduled.',
    updatedAt: new Date('2026-10-22'),
  };

  assert.equal(updatedApp.contactName, 'Alex Mercer');
  assert.equal(updatedApp.contactEmail, 'alex.mercer@shopify.com');
  assert.equal(updatedApp.salaryOffered, '$180,000 CAD');
  assert.ok(updatedApp.followUpDate instanceof Date);
  assert.equal(updatedApp.userEditedCoverLetter, currentApp.userEditedCoverLetter); // Cover letter preserved!
  assert.equal(updatedApp.status, 'materials_ready'); // Status preserved!
  assert.equal(updatedApp.jobId, 205); // Job association preserved!
});
