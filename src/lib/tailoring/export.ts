import type { JobForTailoring, TailoredMaterialsResult } from './types.ts';
import type { CandidateProfileData } from '../profile/types.ts';

/**
 * Formats tailored application materials as a clean Markdown document.
 */
export function formatTailoredMaterialsMarkdown(
  materials: TailoredMaterialsResult,
  job: JobForTailoring,
  candidate: CandidateProfileData
): string {
  const lines: string[] = [];

  lines.push(`# Job Application Materials`);
  lines.push(`**Position:** ${job.title}`);
  lines.push(`**Company:** ${job.company}`);
  if (job.location) lines.push(`**Location:** ${job.location}`);
  lines.push(`**Candidate:** ${candidate.fullName}`);
  if (candidate.email) lines.push(`**Email:** ${candidate.email}`);
  lines.push(`**Alignment Score:** ${materials.alignmentScore}%`);
  lines.push(`**Export Date:** ${new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`);
  lines.push(``);
  lines.push(`---`);
  lines.push(``);
  lines.push(`## Tailored Cover Letter`);
  lines.push(``);
  lines.push(materials.coverLetter);
  lines.push(``);
  lines.push(`---`);
  lines.push(``);
  lines.push(`## Resume Alignment Summary`);
  lines.push(``);
  lines.push(`| Required Technology | Candidate Status | Alignment Notes |`);
  lines.push(`| :--- | :--- | :--- |`);

  for (const item of materials.skillAlignments) {
    const statusLabel =
      item.status === 'match'
        ? 'MATCH [Verified]'
        : item.status === 'partial'
        ? 'PARTIAL [Transferable]'
        : 'NOT FOUND [Gap]';
    lines.push(`| **${item.skill}** | ${statusLabel} | ${item.evidence || '-'} |`);
  }

  if (materials.warnings.length > 0) {
    lines.push(``);
    lines.push(`### Candidate Notes & Gap Advisories`);
    for (const w of materials.warnings) {
      lines.push(`- ${w}`);
    }
  }

  lines.push(``);
  lines.push(`---`);
  lines.push(`*Generated and verified via JobPilot AI review-first application cockpit.*`);

  return lines.join('\n');
}

/**
 * Formats tailored application materials as plain text.
 */
export function formatTailoredMaterialsPlainText(
  materials: TailoredMaterialsResult,
  job: JobForTailoring,
  candidate: CandidateProfileData
): string {
  const divider = '============================================================';
  const subDivider = '------------------------------------------------------------';

  return [
    divider,
    `JOB APPLICATION MATERIAL: ${job.title.toUpperCase()} AT ${job.company.toUpperCase()}`,
    `Candidate: ${candidate.fullName} | Email: ${candidate.email || 'N/A'}`,
    `Alignment Score: ${materials.alignmentScore}%`,
    divider,
    '',
    'COVER LETTER:',
    subDivider,
    materials.coverLetter,
    '',
    subDivider,
    'SKILL ALIGNMENT BREAKDOWN:',
    subDivider,
    ...materials.skillAlignments.map(
      (s) => `[${s.status.toUpperCase()}] ${s.skill}: ${s.evidence || 'N/A'}`
    ),
    '',
    materials.warnings.length > 0 ? 'ADVISORY WARNINGS:' : '',
    ...materials.warnings.map((w) => `* ${w}`),
    divider,
  ]
    .filter((l) => l !== '')
    .join('\n');
}
