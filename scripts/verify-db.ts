import { neon } from '@neondatabase/serverless';

async function verify() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }

  const sql = neon(connectionString);

  console.log('--- JobPilot AI Phase 2E: Neon Database Verification ---');

  // 1. Sources check
  const sources = await sql`
    SELECT id, name, slug, is_active, last_polled_at, last_success_at, error_count, last_error_message
    FROM job_sources 
    ORDER BY id ASC;
  `;
  console.log(`\n1. job_sources (${sources.length} sources):`);
  for (const s of sources) {
    console.log(`   - ID ${s.id}: ${s.name} (${s.slug}) | Active: ${s.is_active} | Last Polled: ${s.last_polled_at} | Last Success: ${s.last_success_at} | Errors: ${s.error_count}${s.last_error_message ? ` | ErrorMsg: "${s.last_error_message}"` : ''}`);
  }

  // 2. Jobs count & distribution
  const jobCounts = await sql`
    SELECT source_id, count(*)::int as total_count, count(CASE WHEN is_active = true THEN 1 END)::int as active_count
    FROM jobs 
    GROUP BY source_id 
    ORDER BY source_id ASC;
  `;
  const totalJobsRes = await sql`
    SELECT 
      count(*)::int as total_jobs,
      count(CASE WHEN is_active = true THEN 1 END)::int as active_jobs
    FROM jobs;
  `;
  const totalJobs = totalJobsRes[0]?.total_jobs ?? 0;
  const activeJobs = totalJobsRes[0]?.active_jobs ?? 0;
  console.log(`\n2. jobs count: ${totalJobs} total (${activeJobs} active)`);
  for (const c of jobCounts) {
    console.log(`   - Source ID ${c.source_id}: ${c.total_count} total, ${c.active_count} active`);
  }

  // 3. source_id foreign key integrity check
  const orphanedJobs = await sql`
    SELECT count(*)::int as count 
    FROM jobs j 
    LEFT JOIN job_sources s ON j.source_id = s.id 
    WHERE s.id IS NULL;
  `;
  const nullSourceId = await sql`
    SELECT count(*)::int as count FROM jobs WHERE source_id IS NULL;
  `;
  console.log(`\n3. Source ID integrity:`);
  console.log(`   - NULL source_id count: ${nullSourceId[0]?.count ?? 0}`);
  console.log(`   - Orphaned jobs (invalid source_id FK): ${orphanedJobs[0]?.count ?? 0}`);

  // 4. Missing source_job_id check
  const missingSourceJobId = await sql`
    SELECT count(*)::int as count 
    FROM jobs 
    WHERE source_job_id IS NULL OR TRIM(source_job_id) = '';
  `;
  console.log(`\n4. Missing source_job_id count: ${missingSourceJobId[0]?.count ?? 0}`);

  // 5. Duplicates check on (source_id, source_job_id)
  const duplicates = await sql`
    SELECT source_id, source_job_id, count(*)::int as count 
    FROM jobs 
    GROUP BY source_id, source_job_id 
    HAVING count(*) > 1;
  `;
  console.log(`\n5. Duplicate (source_id, source_job_id) groups: ${duplicates.length}`);

  // 6. Timestamps check on active jobs
  const timestampCheck = await sql`
    SELECT 
      count(*)::int as total_active,
      count(CASE WHEN last_seen_at IS NULL THEN 1 END)::int as null_last_seen,
      count(CASE WHEN created_at IS NULL THEN 1 END)::int as null_created_at,
      count(CASE WHEN updated_at IS NULL THEN 1 END)::int as null_updated_at,
      count(CASE WHEN published_at IS NOT NULL THEN 1 END)::int as with_published_at
    FROM jobs 
    WHERE is_active = true;
  `;
  console.log(`\n6. Active jobs timestamps check:`, timestampCheck[0]);

  // 7. Canonical URL check
  const invalidCanonicalUrls = await sql`
    SELECT count(*)::int as count 
    FROM jobs 
    WHERE canonical_url IS NULL OR TRIM(canonical_url) = '' OR NOT (canonical_url LIKE 'http://%' OR canonical_url LIKE 'https://%');
  `;
  console.log(`\n7. Invalid or NULL canonical URLs: ${invalidCanonicalUrls[0]?.count ?? 0}`);

  // 8. Eligibility status check
  const eligibilityBreakdown = await sql`
    SELECT eligibility_status, count(*)::int as count
    FROM jobs
    GROUP BY eligibility_status
    ORDER BY eligibility_status ASC;
  `;
  const invalidEligibility = await sql`
    SELECT count(*)::int as count 
    FROM jobs 
    WHERE eligibility_status NOT IN ('confirmed', 'likely', 'unknown', 'not_eligible');
  `;
  console.log(`\n8. Eligibility status breakdown:`);
  for (const e of eligibilityBreakdown) {
    console.log(`   - ${e.eligibility_status}: ${e.count}`);
  }
  console.log(`   - Invalid eligibility status count: ${invalidEligibility[0]?.count ?? 0}`);

  // 9. Check public tables in PostgreSQL
  const tables = await sql`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name;
  `;
  console.log(`\n9. Public Tables: ${tables.map((t) => t.table_name).join(', ')}`);

  // 10. Applications table count
  const appsCount = await sql`SELECT count(*)::int as count FROM applications;`;
  const profilesCount = await sql`SELECT count(*)::int as count FROM candidate_profiles;`;
  console.log(`\n10. Applications table count: ${appsCount[0]?.count ?? 0}`);
  console.log(`    Candidate profiles count: ${profilesCount[0]?.count ?? 0}`);

  // 11. Column length distribution
  const lengths = await sql`
    SELECT
      max(length(source_job_id)) as max_source_job_id,
      max(length(title)) as max_title,
      max(length(normalized_title)) as max_normalized_title,
      max(length(company)) as max_company,
      max(length(normalized_company)) as max_normalized_company,
      max(length(location)) as max_location,
      max(length(job_type)) as max_job_type,
      max(length(salary_snippet)) as max_salary_snippet
    FROM jobs;
  `;
  console.log(`\n11. Column max lengths in DB:`, lengths[0]);

  console.log('\n--- Verification Finished ---');
}

verify().catch((err) => {
  console.error('Verification failed:', err.message);
  process.exit(1);
});
