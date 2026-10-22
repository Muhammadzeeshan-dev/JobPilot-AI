/**
 * JobPilot AI — Single Shared Skill Vocabulary
 * 
 * Source of truth for:
 * 1. Job Fit Evaluation (matching engine)
 * 2. Resume Alignment / Tailoring (tailoring engine)
 * 3. Candidate Profile Skill Normalization
 * 4. Future Interview Preparation and Funnel Analytics
 */

export interface SkillDefinition {
  /** Canonical display name of the skill */
  canonical: string;
  /** Recognized aliases and alternative namings */
  aliases: string[];
  /** Custom bounded regex pattern for text scanning (if different from standard word boundary) */
  pattern?: RegExp;
  /** Primary semantic cluster(s) for partial matching */
  clusters: string[];
}

/**
 * Escapes regex special characters in keyword strings.
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Master catalog of canonical technical skills, safe aliases, and custom matching patterns.
 */
export const SKILL_DEFINITIONS: SkillDefinition[] = [
  // --- Core Web & Frontend ---
  {
    canonical: 'React',
    aliases: ['React.js', 'ReactJS', 'Reactjs'],
    pattern: /\breact(?:\.js|js)?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'Next.js',
    aliases: ['Next', 'NextJS', 'Nextjs', 'Next.js'],
    // In raw text, demand next.js, nextjs, or next/react to avoid English false positives like "next week"
    pattern: /\bnext(?:\.js|js|\s*\/\s*react)\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'TypeScript',
    aliases: ['TS', 'Typescript'],
    pattern: /\btypescript\b/i,
    clusters: ['frontend', 'node'],
  },
  {
    canonical: 'JavaScript',
    aliases: ['JS', 'Javascript', 'ES6', 'ECMAScript'],
    pattern: /\bjavascript\b/i,
    clusters: ['frontend', 'node'],
  },
  {
    canonical: 'Vue',
    aliases: ['Vue.js', 'VueJS', 'Vuejs', 'Vue 3', 'Vue2', 'Vue3'],
    pattern: /\bvue(?:\.js|js)?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'Angular',
    aliases: ['AngularJS', 'Angular.js', 'Angular 2+'],
    pattern: /\bangular(?:\.js|js)?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'HTML',
    aliases: ['HTML5', 'HTML 5'],
    pattern: /\bhtml5?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'CSS',
    aliases: ['CSS3', 'CSS 3'],
    pattern: /\bcss3?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'Tailwind',
    aliases: ['Tailwind CSS', 'TailwindCSS', 'Tailwindcss', 'Tailwind-CSS'],
    pattern: /\btailwind(?:\s*css)?\b/i,
    clusters: ['frontend'],
  },
  {
    canonical: 'Redux',
    aliases: ['Redux Toolkit', 'RTK'],
    pattern: /\bredux(?:\s+toolkit)?\b/i,
    clusters: ['frontend'],
  },

  // --- Backend Runtimes & Frameworks ---
  {
    canonical: 'Node.js',
    aliases: ['Node', 'NodeJS', 'Nodejs', 'Node.js'],
    pattern: /\bnode(?:\.js|js)\b/i,
    clusters: ['node', 'backend'],
  },
  {
    canonical: 'Express',
    aliases: ['Express.js', 'ExpressJS', 'Expressjs'],
    pattern: /\bexpress(?:\.js|js)?\b/i,
    clusters: ['node', 'backend'],
  },
  {
    canonical: 'Nest.js',
    aliases: ['Nest', 'NestJS', 'Nestjs', 'Nest.js'],
    pattern: /\bnest(?:\.js|js)\b/i,
    clusters: ['node', 'backend'],
  },
  {
    canonical: 'Python',
    aliases: ['Python 3', 'Python3'],
    pattern: /\bpython(?:3)?\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Django',
    aliases: ['Django REST Framework', 'DRF'],
    pattern: /\bdjango\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'FastAPI',
    aliases: ['Fast API', 'Fastapi'],
    pattern: /\bfastapi\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Java',
    aliases: ['Core Java', 'Java 17', 'Java 21'],
    pattern: /\bjava\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Spring Boot',
    aliases: ['SpringBoot', 'Spring-Boot', 'Spring Framework', 'Spring'],
    pattern: /\bspring(?:\s*boot|\s+framework)?\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'C#',
    aliases: ['CSharp', 'C-Sharp', 'csharp'],
    pattern: /(?:^|[^\w#])c#(?:[^\w#]|$)/i,
    clusters: ['backend'],
  },
  {
    canonical: '.NET',
    aliases: ['Dotnet', 'dotNet', '.NET Core', 'ASP.NET', 'dotnet core'],
    pattern: /(?:^|[^\w.])\.net(?:\s*core)?(?:[^\w.]|$)/i,
    clusters: ['backend'],
  },
  {
    canonical: 'C++',
    aliases: ['CPP', 'Cpp', 'C Plus Plus'],
    pattern: /(?:^|[^\w+])c\+\+(?:[^\w+]|$)/i,
    clusters: ['backend'],
  },
  {
    canonical: 'C',
    aliases: ['C Language', 'C Programming'],
    // Protect against matching standalone 'c' in text: demand explicit programming context or C/C++ pairing
    pattern: /(?:^|[\s,;/])(?:c\s+programming|c\s+language|\bc\s*\/\s*c\+\+|\bc\+\+\s*\/\s*c\b)(?:[\s,;/]|$)/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Go',
    aliases: ['Golang', 'Go language', 'Go Language'],
    // Golang is unambiguous; require Golang, "Go language", or capitalized "Go" bounded by separators to prevent "go to"
    pattern: /(?:\bgolang\b|\bgo\s+language\b|\bgo\s+(?:developer|engineer|backend)\b|(?:^|[\s,;/])Go(?:[\s,;/]|$))/,
    clusters: ['backend'],
  },
  {
    canonical: 'Rust',
    aliases: ['Rustlang'],
    pattern: /\brust\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'PHP',
    aliases: ['PHP 8'],
    pattern: /\bphp\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Laravel',
    aliases: [],
    pattern: /\blaravel\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Ruby',
    aliases: [],
    pattern: /\bruby\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'Rails',
    aliases: ['Ruby on Rails', 'RoR'],
    pattern: /\b(?:ruby\s+on\s+)?rails\b/i,
    clusters: ['backend'],
  },

  // --- Databases & Data Stores ---
  {
    canonical: 'PostgreSQL',
    aliases: ['Postgres', 'Postgresql', 'psql'],
    pattern: /\bpostgres(?:ql)?\b/i,
    clusters: ['sql'],
  },
  {
    canonical: 'MySQL',
    aliases: [],
    pattern: /\bmysql\b/i,
    clusters: ['sql'],
  },
  {
    canonical: 'SQLite',
    aliases: ['SQLite3'],
    pattern: /\bsqlite(?:3)?\b/i,
    clusters: ['sql'],
  },
  {
    canonical: 'SQL',
    aliases: ['RDBMS', 'Relational Database'],
    pattern: /\bsql\b/i,
    clusters: ['sql'],
  },
  {
    canonical: 'MongoDB',
    aliases: ['Mongo'],
    pattern: /\bmongo(?:db)?\b/i,
    clusters: ['database'],
  },
  {
    canonical: 'Redis',
    aliases: [],
    pattern: /\bredis\b/i,
    clusters: ['database'],
  },
  {
    canonical: 'Prisma',
    aliases: ['Prisma ORM'],
    pattern: /\bprisma(?:\s*orm)?\b/i,
    clusters: ['sql'],
  },
  {
    canonical: 'Drizzle',
    aliases: ['Drizzle ORM'],
    pattern: /\bdrizzle(?:\s*orm)?\b/i,
    clusters: ['sql'],
  },

  // --- Cloud & DevOps & Platforms ---
  {
    canonical: 'AWS',
    aliases: ['Amazon Web Services'],
    pattern: /\b(?:aws|amazon\s+web\s+services)\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'GCP',
    aliases: ['Google Cloud', 'Google Cloud Platform'],
    pattern: /\b(?:gcp|google\s+cloud(?:\s+platform)?)\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'Azure',
    aliases: ['Microsoft Azure', 'MS Azure'],
    pattern: /\b(?:azure|microsoft\s+azure)\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'Docker',
    aliases: [],
    pattern: /\bdocker\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'Kubernetes',
    aliases: ['K8s', 'k8s'],
    pattern: /\b(?:kubernetes|k8s)\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'CI/CD',
    aliases: ['CICD', 'CI / CD', 'Continuous Integration'],
    pattern: /\b(?:ci\s*\/\s*cd|cicd)\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'Linux',
    aliases: [],
    pattern: /\blinux\b/i,
    clusters: ['cloud'],
  },
  {
    canonical: 'Git',
    aliases: ['GitHub', 'GitLab'],
    pattern: /\b(?:git|github|gitlab)\b/i,
    clusters: ['tools'],
  },

  // --- Architecture, APIs & Testing ---
  {
    canonical: 'REST',
    aliases: ['RESTful', 'REST API', 'REST APIs', 'RESTful API', 'RESTful APIs'],
    pattern: /\brest(?:ful)?(?:\s+api(?:s)?)?\b/i,
    clusters: ['backend'],
  },
  {
    canonical: 'GraphQL',
    aliases: [],
    pattern: /\bgraphql\b/i,
    clusters: ['frontend', 'backend'],
  },
  {
    canonical: 'Jest',
    aliases: [],
    pattern: /\bjest\b/i,
    clusters: ['testing'],
  },
  {
    canonical: 'Playwright',
    aliases: [],
    pattern: /\bplaywright\b/i,
    clusters: ['testing'],
  },
];

/**
 * Read-only array of canonical skill names (48 items).
 */
export const CANONICAL_SKILLS: readonly string[] = SKILL_DEFINITIONS.map(
  (s) => s.canonical
);

/**
 * Lookup map from lowercase alias or lowercase canonical name to canonical display name.
 */
const ALIAS_LOOKUP_MAP = new Map<string, string>();

for (const def of SKILL_DEFINITIONS) {
  ALIAS_LOOKUP_MAP.set(def.canonical.toLowerCase(), def.canonical);
  for (const alias of def.aliases) {
    ALIAS_LOOKUP_MAP.set(alias.toLowerCase(), def.canonical);
  }
}

/**
 * Related skill clusters for partial / transferable skill matching.
 */
export const SKILL_CLUSTERS: Record<string, string[]> = {
  sql: ['postgresql', 'mysql', 'sqlite', 'sql', 'prisma', 'drizzle'],
  node: ['node.js', 'express', 'nest.js', 'javascript', 'typescript'],
  frontend: [
    'react',
    'next.js',
    'vue',
    'angular',
    'javascript',
    'typescript',
    'html',
    'css',
    'tailwind',
    'redux',
  ],
  backend: [
    'node.js',
    'express',
    'nest.js',
    'python',
    'django',
    'fastapi',
    'go',
    'rust',
    'java',
    'spring boot',
    'c#',
    '.net',
    'c++',
    'c',
    'php',
    'laravel',
    'ruby',
    'rails',
  ],
  cloud: ['aws', 'gcp', 'azure', 'docker', 'kubernetes', 'ci/cd', 'linux'],
  testing: ['jest', 'playwright'],
};

/**
 * Normalizes a single raw skill name or candidate input to its canonical form if recognized.
 * If unrecognized, returns the trimmed original string.
 *
 * Examples:
 * - "Node" -> "Node.js"
 * - "Next" -> "Next.js"
 * - "Postgres" -> "PostgreSQL"
 * - "Golang" -> "Go"
 * - "c#" -> "C#"
 * - "Tailwind CSS" -> "Tailwind"
 */
export function normalizeToCanonicalSkill(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  return ALIAS_LOOKUP_MAP.get(lower) ?? trimmed;
}

/**
 * Normalizes an array of skills, expanding composite entries like "HTML/CSS"
 * and mapping known aliases to canonical skills while deduplicating.
 */
export function normalizeCandidateSkills(skills: string[]): string[] {
  if (!Array.isArray(skills)) return [];
  const result: string[] = [];
  const seenLower = new Set<string>();

  for (const s of skills) {
    if (!s || typeof s !== 'string') continue;
    const trimmed = s.trim();
    if (!trimmed) continue;

    // Handle slash-separated combined skills like HTML/CSS
    if (trimmed.toLowerCase() === 'html/css') {
      for (const part of ['HTML', 'CSS']) {
        const canonical = normalizeToCanonicalSkill(part);
        const low = canonical.toLowerCase();
        if (!seenLower.has(low)) {
          seenLower.add(low);
          result.push(canonical);
        }
      }
      continue;
    }

    const canonical = normalizeToCanonicalSkill(trimmed);
    const low = canonical.toLowerCase();
    if (!seenLower.has(low)) {
      seenLower.add(low);
      result.push(canonical);
    }
  }

  return result;
}

/**
 * Scans text for presence of technical skills using bounded regex patterns.
 * Returns an array of matched unique canonical skill names.
 */
export function extractSkillsFromText(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const mentioned: string[] = [];
  const seen = new Set<string>();

  for (const def of SKILL_DEFINITIONS) {
    const pattern = def.pattern ?? new RegExp(`\\b${escapeRegex(def.canonical)}\\b`, 'i');
    if (pattern.test(text)) {
      if (!seen.has(def.canonical)) {
        seen.add(def.canonical);
        mentioned.push(def.canonical);
      }
    }
  }

  return mentioned;
}

/**
 * Alias for extractSkillsFromText for backward compatibility.
 */
export const extractMentionedSkills = extractSkillsFromText;
export const extractJobSkills = extractSkillsFromText;
