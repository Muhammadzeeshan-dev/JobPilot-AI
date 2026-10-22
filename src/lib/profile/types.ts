export interface CandidateProfileData {
  id?: number;
  fullName: string;
  email: string | null;
  headline: string | null;
  skills: string[];
  education: string | null;
  experienceYears: number;
  experienceSummary: string | null;
  preferredRoles: string[];
  preferredLocations: string[];
  remotePreference: 'remote_only' | 'hybrid' | 'any';
  workAuthorization: string | null;
  resumeText: string | null;
  resumeFileName: string | null;
  updatedAt?: Date;
}

export const DEFAULT_CANDIDATE_PROFILE: CandidateProfileData = {
  fullName: 'Muhammad Zeeshan',
  email: 'zeeshan@example.com',
  headline: 'Software Engineer | Full-Stack (React, TypeScript, Node.js, PostgreSQL)',
  skills: [
    'React',
    'TypeScript',
    'JavaScript',
    'Node.js',
    'Next.js',
    'Python',
    'PostgreSQL',
    'REST APIs',
    'Git',
    'HTML/CSS',
    'SQL',
    'Tailwind CSS',
  ],
  education: 'BS Computer Science',
  experienceYears: 1,
  experienceSummary:
    'Full-stack software engineering with React, Next.js, Node.js, and PostgreSQL. Experienced in API integrations, data modeling, automated testing, and responsive UI architecture.',
  preferredRoles: [
    'Frontend Engineer',
    'Full Stack Developer',
    'Software Engineer',
    'React Developer',
    'Web Developer',
    'Junior Software Engineer',
    'Software Engineering Intern',
  ],
  preferredLocations: ['Worldwide', 'Remote', 'Pakistan', 'EMEA'],
  remotePreference: 'remote_only',
  workAuthorization: 'Pakistan Citizen / Global Remote Contractor (B2B / EOR / Deel)',
  resumeText:
    'Software Engineer with experience in React, TypeScript, Next.js, Node.js, and SQL. Skilled in building performant web applications, automated ingestion pipelines, and clean user interfaces.',
  resumeFileName: 'Muhammad_Zeeshan_CV.pdf',
};
