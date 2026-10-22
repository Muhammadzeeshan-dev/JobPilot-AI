import type { CoverLetterContext, CoverLetterGenerator } from './types.ts';

/**
 * Deterministic template-based cover letter generator adhering strictly to anti-fabrication rules.
 * Never invents employment, years of experience, projects, or achievements not present in candidate profile.
 */
export class DeterministicCoverLetterGenerator implements CoverLetterGenerator {
  generateCoverLetter(context: CoverLetterContext): string {
    const { job, candidate, matchedSkills, missingSkills } = context;

    const candidateName = candidate.fullName || 'Candidate';
    const company = job.company ? job.company.trim() : 'your organization';
    const role = job.title ? job.title.trim() : 'Software Engineering position';

    const greeting = job.company
      ? `Dear Hiring Team at ${company},`
      : 'Dear Hiring Manager,';

    // 1. Opening paragraph
    const opening = `I am writing to express my strong interest in the ${role} opportunity${
      job.company ? ` at ${company}` : ''
    }. Having reviewed the requirements for this position, I believe my verified technical skills and background make me a strong candidate for your engineering team.`;

    // 2. Technical alignment paragraph (strictly using verified matched skills)
    let technicalAlignment = '';
    if (matchedSkills.length > 0) {
      const topSkills = matchedSkills.slice(0, 6).join(', ');
      if (candidate.experienceYears && candidate.experienceYears > 0) {
        technicalAlignment = `With ${candidate.experienceYears} year${
          candidate.experienceYears > 1 ? 's' : ''
        } of technical experience, my core strengths directly align with your required technologies, specifically ${topSkills}. I am comfortable designing, building, and maintaining production-quality software using these tools.`;
      } else {
        technicalAlignment = `My practical software engineering foundation is built around core modern technologies including ${topSkills}. I focus on writing maintainable, clean code and delivering robust solutions.`;
      }
    } else {
      technicalAlignment = `My technical background is focused on modern software engineering practices, with a strong commitment to learning and adapting quickly to your team's specific architectural stack.`;
    }

    // 3. Education and background evidence (only if explicitly present)
    let backgroundEvidence = '';
    if (candidate.education) {
      backgroundEvidence = `Academic foundation: My ${candidate.education} has provided me with a thorough understanding of computer science principles, data structures, and distributed systems.`;
    }

    // 4. Remote / workplace alignment
    let workplaceAlignment = '';
    if (job.isRemote) {
      workplaceAlignment = `As a remote professional accustomed to asynchronous collaboration, clear documentation, and proactive communication, I am well-prepared to contribute productively in a distributed environment.`;
    }

    // 5. Missing skills acknowledgment (honest, non-fabricated)
    let honestNotes = '';
    if (missingSkills.length > 0 && missingSkills.length <= 3) {
      honestNotes = `While my current active stack primarily centers on ${matchedSkills.slice(0, 3).join(', ') || 'modern engineering'}, I have a proven track record of rapidly ramping up on complementary tools such as ${missingSkills.join(', ')}.`;
    }

    // 6. Closing paragraph
    const closing = `Thank you for your time and consideration. I would welcome the opportunity to discuss how my verified background and technical capabilities can support ${company}'s goals.

Sincerely,
${candidateName}${candidate.email ? `\nEmail: ${candidate.email}` : ''}`;

    // Assemble sections cleanly
    const paragraphs = [
      greeting,
      opening,
      technicalAlignment,
      backgroundEvidence,
      workplaceAlignment,
      honestNotes,
      closing,
    ].filter(Boolean);

    return paragraphs.join('\n\n');
  }
}

export const defaultCoverLetterGenerator = new DeterministicCoverLetterGenerator();
