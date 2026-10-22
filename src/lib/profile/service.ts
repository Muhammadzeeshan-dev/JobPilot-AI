import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { candidateProfiles } from '../db/schema.ts';
import {
  type CandidateProfileData,
  DEFAULT_CANDIDATE_PROFILE,
} from './types.ts';

function safeParseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // fallback if comma-delimited
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

/**
 * Retrieves the candidate profile from Neon PostgreSQL.
 * If no profile is found, seeds the initial default profile into the database and returns it.
 * If database is not configured, returns the default candidate profile.
 */
export async function getCandidateProfile(): Promise<CandidateProfileData> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(candidateProfiles)
      .limit(1);

    if (rows.length > 0) {
      const p = rows[0];
      return {
        id: p.id,
        fullName: p.fullName,
        email: p.email,
        headline: p.headline,
        skills: safeParseJsonArray(p.skills),
        education: p.education,
        experienceYears: p.experienceYears,
        experienceSummary: p.experienceSummary,
        preferredRoles: safeParseJsonArray(p.preferredRoles),
        preferredLocations: safeParseJsonArray(p.preferredLocations),
        remotePreference: (['remote_only', 'hybrid', 'any'].includes(p.remotePreference)
          ? p.remotePreference
          : 'remote_only') as CandidateProfileData['remotePreference'],
        workAuthorization: p.workAuthorization,
        resumeText: p.resumeText,
        resumeFileName: p.resumeFileName,
        updatedAt: p.updatedAt,
      };
    }

    // Seed default profile
    const inserted = await db
      .insert(candidateProfiles)
      .values({
        fullName: DEFAULT_CANDIDATE_PROFILE.fullName,
        email: DEFAULT_CANDIDATE_PROFILE.email,
        headline: DEFAULT_CANDIDATE_PROFILE.headline,
        skills: JSON.stringify(DEFAULT_CANDIDATE_PROFILE.skills),
        education: DEFAULT_CANDIDATE_PROFILE.education,
        experienceYears: DEFAULT_CANDIDATE_PROFILE.experienceYears,
        experienceSummary: DEFAULT_CANDIDATE_PROFILE.experienceSummary,
        preferredRoles: JSON.stringify(DEFAULT_CANDIDATE_PROFILE.preferredRoles),
        preferredLocations: JSON.stringify(DEFAULT_CANDIDATE_PROFILE.preferredLocations),
        remotePreference: DEFAULT_CANDIDATE_PROFILE.remotePreference,
        workAuthorization: DEFAULT_CANDIDATE_PROFILE.workAuthorization,
        resumeText: DEFAULT_CANDIDATE_PROFILE.resumeText,
        resumeFileName: DEFAULT_CANDIDATE_PROFILE.resumeFileName,
      })
      .returning();

    const seeded = inserted[0];
    return {
      id: seeded.id,
      fullName: seeded.fullName,
      email: seeded.email,
      headline: seeded.headline,
      skills: safeParseJsonArray(seeded.skills),
      education: seeded.education,
      experienceYears: seeded.experienceYears,
      experienceSummary: seeded.experienceSummary,
      preferredRoles: safeParseJsonArray(seeded.preferredRoles),
      preferredLocations: safeParseJsonArray(seeded.preferredLocations),
      remotePreference: seeded.remotePreference as CandidateProfileData['remotePreference'],
      workAuthorization: seeded.workAuthorization,
      resumeText: seeded.resumeText,
      resumeFileName: seeded.resumeFileName,
      updatedAt: seeded.updatedAt,
    };
  } catch (err) {
    console.warn(
      'Candidate profile database query skipped / falling back to defaults:',
      err instanceof Error ? err.message : String(err)
    );
    return { ...DEFAULT_CANDIDATE_PROFILE };
  }
}

/**
 * Updates candidate profile in Neon PostgreSQL.
 */
export async function updateCandidateProfile(
  updates: Partial<CandidateProfileData>
): Promise<CandidateProfileData> {
  const db = getDb();
  const existing = await getCandidateProfile();

  const skillsJson = updates.skills ? JSON.stringify(updates.skills) : undefined;
  const preferredRolesJson = updates.preferredRoles
    ? JSON.stringify(updates.preferredRoles)
    : undefined;
  const preferredLocationsJson = updates.preferredLocations
    ? JSON.stringify(updates.preferredLocations)
    : undefined;

  if (existing.id) {
    const updatedRows = await db
      .update(candidateProfiles)
      .set({
        fullName: updates.fullName ?? existing.fullName,
        email: updates.email !== undefined ? updates.email : existing.email,
        headline: updates.headline !== undefined ? updates.headline : existing.headline,
        skills: skillsJson !== undefined ? skillsJson : JSON.stringify(existing.skills),
        education: updates.education !== undefined ? updates.education : existing.education,
        experienceYears:
          updates.experienceYears !== undefined
            ? Math.max(0, updates.experienceYears)
            : existing.experienceYears,
        experienceSummary:
          updates.experienceSummary !== undefined
            ? updates.experienceSummary
            : existing.experienceSummary,
        preferredRoles:
          preferredRolesJson !== undefined
            ? preferredRolesJson
            : JSON.stringify(existing.preferredRoles),
        preferredLocations:
          preferredLocationsJson !== undefined
            ? preferredLocationsJson
            : JSON.stringify(existing.preferredLocations),
        remotePreference: updates.remotePreference ?? existing.remotePreference,
        workAuthorization:
          updates.workAuthorization !== undefined
            ? updates.workAuthorization
            : existing.workAuthorization,
        resumeText: updates.resumeText !== undefined ? updates.resumeText : existing.resumeText,
        resumeFileName:
          updates.resumeFileName !== undefined
            ? updates.resumeFileName
            : existing.resumeFileName,
        updatedAt: sql`now()`,
      })
      .where(eq(candidateProfiles.id, existing.id))
      .returning();

    const row = updatedRows[0];
    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      headline: row.headline,
      skills: safeParseJsonArray(row.skills),
      education: row.education,
      experienceYears: row.experienceYears,
      experienceSummary: row.experienceSummary,
      preferredRoles: safeParseJsonArray(row.preferredRoles),
      preferredLocations: safeParseJsonArray(row.preferredLocations),
      remotePreference: row.remotePreference as CandidateProfileData['remotePreference'],
      workAuthorization: row.workAuthorization,
      resumeText: row.resumeText,
      resumeFileName: row.resumeFileName,
      updatedAt: row.updatedAt,
    };
  }

  // If no ID existed, insert new
  const inserted = await db
    .insert(candidateProfiles)
    .values({
      fullName: updates.fullName || DEFAULT_CANDIDATE_PROFILE.fullName,
      email: updates.email || DEFAULT_CANDIDATE_PROFILE.email,
      headline: updates.headline || DEFAULT_CANDIDATE_PROFILE.headline,
      skills: skillsJson || JSON.stringify(DEFAULT_CANDIDATE_PROFILE.skills),
      education: updates.education || DEFAULT_CANDIDATE_PROFILE.education,
      experienceYears: updates.experienceYears ?? DEFAULT_CANDIDATE_PROFILE.experienceYears,
      experienceSummary:
        updates.experienceSummary || DEFAULT_CANDIDATE_PROFILE.experienceSummary,
      preferredRoles:
        preferredRolesJson || JSON.stringify(DEFAULT_CANDIDATE_PROFILE.preferredRoles),
      preferredLocations:
        preferredLocationsJson || JSON.stringify(DEFAULT_CANDIDATE_PROFILE.preferredLocations),
      remotePreference:
        updates.remotePreference || DEFAULT_CANDIDATE_PROFILE.remotePreference,
      workAuthorization:
        updates.workAuthorization || DEFAULT_CANDIDATE_PROFILE.workAuthorization,
      resumeText: updates.resumeText || DEFAULT_CANDIDATE_PROFILE.resumeText,
      resumeFileName:
        updates.resumeFileName || DEFAULT_CANDIDATE_PROFILE.resumeFileName,
    })
    .returning();

  const row = inserted[0];
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    headline: row.headline,
    skills: safeParseJsonArray(row.skills),
    education: row.education,
    experienceYears: row.experienceYears,
    experienceSummary: row.experienceSummary,
    preferredRoles: safeParseJsonArray(row.preferredRoles),
    preferredLocations: safeParseJsonArray(row.preferredLocations),
    remotePreference: row.remotePreference as CandidateProfileData['remotePreference'],
    workAuthorization: row.workAuthorization,
    resumeText: row.resumeText,
    resumeFileName: row.resumeFileName,
    updatedAt: row.updatedAt,
  };
}
