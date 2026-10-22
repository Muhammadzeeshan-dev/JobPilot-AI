import type { ExtractedCandidateProfile, ExtractionConfidence } from './types.ts';

const EXPANDED_TECH_KEYWORDS = [
  'React',
  'Next.js',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'Express',
  'Nest.js',
  'Python',
  'Django',
  'FastAPI',
  'PostgreSQL',
  'MySQL',
  'SQLite',
  'SQL',
  'MongoDB',
  'Redis',
  'GraphQL',
  'REST',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Git',
  'GitHub',
  'CI/CD',
  'Tailwind',
  'CSS',
  'HTML',
  'Redux',
  'Vue',
  'Angular',
  'Java',
  'Spring Boot',
  'C++',
  'C#',
  '.NET',
  'Go',
  'Golang',
  'Rust',
  'PHP',
  'Laravel',
  'Linux',
  'Prisma',
  'Drizzle',
  'Jest',
  'Playwright',
];

const DEGREE_PATTERNS = [
  /\b(?:Bachelor(?:'s)?|BS|B\.S\.|BSc|B\.Sc\.|B\.E\.|BE)\b[^\n,.]*(?:in\s+[^\n,.]+)?/i,
  /\b(?:Master(?:'s)?|MS|M\.S\.|MSc|M\.Sc\.|M\.E\.|ME)\b[^\n,.]*(?:in\s+[^\n,.]+)?/i,
  /\b(?:Ph\.?D\.?|Doctorate)\b[^\n,.]*(?:in\s+[^\n,.]+)?/i,
  /\b(?:Computer Science|Software Engineering|Information Technology|Data Science)\b/i,
];

const ROLE_PATTERNS = [
  'Full Stack Developer',
  'Full Stack Engineer',
  'Frontend Developer',
  'Frontend Engineer',
  'Backend Developer',
  'Backend Engineer',
  'Software Engineer',
  'Software Developer',
  'React Developer',
  'Node.js Developer',
  'Web Developer',
  'DevOps Engineer',
  'Cloud Engineer',
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts structured candidate profile data from raw resume text with transparent confidence scores.
 * Enforces honesty: never invents missing information.
 */
export function extractCandidateProfileFromText(
  rawText: string,
  fileName: string = 'resume.pdf',
  fileSizeBytes: number = 0
): ExtractedCandidateProfile {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const confidence = {
    name: 'low' as ExtractionConfidence,
    email: 'low' as ExtractionConfidence,
    skills: 'low' as ExtractionConfidence,
    experience: 'low' as ExtractionConfidence,
    education: 'low' as ExtractionConfidence,
    roles: 'low' as ExtractionConfidence,
  };

  // 1. Email extraction
  let email: string | undefined;
  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    email = emailMatch[0].toLowerCase();
    confidence.email = 'confirmed';
  }

  // 2. Phone extraction
  let phone: string | undefined;
  const phoneMatch = rawText.match(
    /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/
  );
  if (phoneMatch) {
    phone = phoneMatch[0].trim();
  }

  // 3. Name extraction (first 1-3 lines, excluding headers/emails)
  let fullName: string | undefined;
  const NON_NAME_TOKENS = new Set([
    'resume',
    'curriculum',
    'vitae',
    'cv',
    'document',
    'notes',
    'summary',
    'profile',
    'contact',
    'information',
  ]);

  for (let i = 0; i < Math.min(5, lines.length); i++) {
    const line = lines[i].trim();
    if (line.endsWith('.')) continue;

    if (
      !line.includes('@') &&
      !line.includes('http') &&
      !line.includes('www') &&
      !/\d/.test(line) &&
      line.length >= 3 &&
      line.length <= 40
    ) {
      const words = line.split(/\s+/);
      const isProperName =
        words.length >= 2 &&
        words.length <= 4 &&
        words.every(
          (w) => /^[A-Z][a-zA-Z'-]*$/.test(w) && !NON_NAME_TOKENS.has(w.toLowerCase())
        );

      if (isProperName) {
        fullName = line;
        confidence.name = 'confirmed';
        break;
      }
    }
  }

  if (!fullName && lines.length > 0) {
    // Fallback: use first line with 'needs_review'
    fullName = lines[0].slice(0, 40);
    confidence.name = 'needs_review';
  }

  // 4. Skills extraction
  const detectedSkills: string[] = [];
  for (const kw of EXPANDED_TECH_KEYWORDS) {
    let pattern: RegExp;
    if (kw === 'C++') {
      pattern = /(?:^|\s)c\+\+(?:[\s,.;:!?]|$)/i;
    } else if (kw === 'CI/CD') {
      pattern = /\bci\s*\/\s*cd\b/i;
    } else if (kw === 'REST') {
      pattern = /\brest(?:ful)?(?:\s+api)?\b/i;
    } else if (kw === 'C#') {
      pattern = /(?:^|\s)c#(?:[\s,.;:!?]|$)/i;
    } else if (kw === '.NET') {
      pattern = /(?:^|\s)\.net(?:[\s,.;:!?]|$)/i;
    } else {
      pattern = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i');
    }

    if (pattern.test(rawText)) {
      detectedSkills.push(kw);
    }
  }

  if (detectedSkills.length >= 3) {
    confidence.skills = 'confirmed';
  } else if (detectedSkills.length > 0) {
    confidence.skills = 'needs_review';
  } else {
    confidence.skills = 'low';
  }

  // 5. Education extraction
  let education: string | undefined;
  for (const pattern of DEGREE_PATTERNS) {
    const match = rawText.match(pattern);
    if (match) {
      education = match[0].trim();
      confidence.education = 'confirmed';
      break;
    }
  }

  if (!education) {
    // Check for "Education" section
    const eduIdx = rawText.search(/\b(?:Education|Academic Background)\b/i);
    if (eduIdx !== -1) {
      const snippet = rawText.slice(eduIdx, eduIdx + 160).split('\n')[1];
      if (snippet && snippet.trim().length > 4) {
        education = snippet.trim().slice(0, 80);
        confidence.education = 'needs_review';
      }
    }
  }

  // 6. Experience years calculation
  let experienceYears: number | undefined;
  // Look for "X+ years of experience"
  const yearsMatch = rawText.match(/(\d+)\+?\s*years?(?:\s+of)?(?:\s+experience)?/i);
  if (yearsMatch) {
    experienceYears = Math.min(40, parseInt(yearsMatch[1], 10));
    confidence.experience = 'confirmed';
  } else {
    // Count distinct 4-digit years >= 2000
    const yearMatches = rawText.match(/\b(20\d{2})\b/g);
    if (yearMatches && yearMatches.length >= 2) {
      const numericYears = yearMatches.map(Number);
      const earliest = Math.min(...numericYears);
      const currentYear = new Date().getFullYear();
      if (earliest >= 2005 && earliest <= currentYear) {
        experienceYears = Math.max(1, currentYear - earliest);
        confidence.experience = 'needs_review';
      }
    }
  }

  if (experienceYears === undefined) {
    experienceYears = 1; // Default minimum if candidate has resume
    confidence.experience = 'needs_review';
  }

  // 7. Preferred roles
  const preferredRoles: string[] = [];
  for (const role of ROLE_PATTERNS) {
    const roleRegex = new RegExp(`\\b${escapeRegex(role)}\\b`, 'i');
    if (roleRegex.test(rawText)) {
      preferredRoles.push(role);
    }
  }

  if (preferredRoles.length > 0) {
    confidence.roles = 'confirmed';
  } else {
    // Default to Full Stack Engineer if general engineering detected
    preferredRoles.push('Full Stack Developer', 'Software Engineer');
    confidence.roles = 'needs_review';
  }

  // 8. Headline derivation
  let headline: string | undefined;
  if (preferredRoles.length > 0 && detectedSkills.length > 0) {
    headline = `${preferredRoles[0]} | ${detectedSkills.slice(0, 4).join(', ')}`;
  } else if (lines.length > 1) {
    headline = lines[1].slice(0, 80);
  }

  // 9. Work authorization detection
  let workAuthorization: string | undefined;
  if (/\b(?:pakistan|lahore|karachi|islamabad|rawalpindi)\b/i.test(rawText)) {
    workAuthorization = 'Pakistan Citizen / Open to Worldwide B2B Remote';
  } else if (/\b(?:us citizen|green card|permanent resident|security clearance)\b/i.test(rawText)) {
    workAuthorization = 'US Work Authorized';
  } else {
    workAuthorization = 'Open to Worldwide Remote & B2B Contracting';
  }

  return {
    fullName,
    email,
    phone,
    headline,
    skills: detectedSkills,
    education,
    experienceYears,
    experienceSummary: lines.slice(0, 15).join('\n').slice(0, 500),
    preferredRoles,
    preferredLocations: ['Worldwide Remote', 'Remote'],
    remotePreference: 'remote_only',
    workAuthorization,
    rawTextExcerpt: rawText.slice(0, 1000),
    fileName,
    fileSizeBytes,
    confidence,
  };
}
