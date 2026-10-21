import { synchronizeFeeds } from '../src/lib/sync/pipeline.ts';
import { DrizzleSyncRepository } from '../src/lib/db/repository.ts';

async function main() {
  const isDryRun = process.argv.includes('--dry-run');

  console.log('====================================================');
  console.log(`JobPilot AI — Feed Synchronization [Mode: ${isDryRun ? 'DRY RUN' : 'LIVE SYNC'}]`);
  console.log('====================================================');

  const repo = new DrizzleSyncRepository();
  const startTime = Date.now();

  try {
    const stats = await synchronizeFeeds({
      repository: repo,
      dryRun: isDryRun,
    });

    console.log('\n--- Synchronization Summary ---');
    console.log(`Dry Run:              ${stats.dryRun}`);
    console.log(`Total Jobs Ingested:  ${stats.totalFetched}`);
    console.log(`Planned Inserts:      ${stats.insertedCount}`);
    console.log(`Planned Updates:      ${stats.updatedCount}`);
    console.log(`Unchanged:            ${stats.unchangedCount}`);
    console.log(`Closed (Expired):     ${stats.closedCount}`);
    console.log(`Retained In Grace:    ${stats.inGraceCount}`);
    console.log(`Intra-source Drops:   ${stats.duplicateDroppedCount}`);
    console.log(`Cross-source Clust:   ${Object.keys(stats.crossSourceClusters).length}`);
    console.log(`Total Duration:       ${stats.durationMs}ms`);

    console.log('\n--- Provider Health Telemetry ---');
    for (const h of stats.sourceHealth) {
      console.log(`Source [${h.sourceSlug}]:`);
      console.log(`  - Success:         ${h.isSuccess}`);
      console.log(`  - Total Fetched:   ${h.totalFetched}`);
      console.log(`  - Valid Parsed:    ${h.validParsed}`);
      console.log(`  - Error Count:     ${h.errorCount}`);
      if (h.errorMessage) {
        console.log(`  - Error Message:   ${h.errorMessage}`);
      }
      console.log(`  - Response Time:   ${h.durationMs}ms`);
    }

    if (stats.diagnostics.length > 0) {
      console.log('\n--- Diagnostics Log ---');
      for (const diag of stats.diagnostics) {
        console.log(`  [DIAG] ${diag}`);
      }
    }

    if (isDryRun && stats.actionPlan.length > 0) {
      console.log('\n--- Action Plan Sample (First 5 of ' + stats.actionPlan.length + ') ---');
      for (const plan of stats.actionPlan.slice(0, 5)) {
        console.log(`  [${plan.action.toUpperCase()}] ${plan.sourceSlug} | ${plan.sourceJobId} | ${plan.company} - "${plan.title}" (${plan.reason})`);
      }
    }

    console.log('\n====================================================');
    console.log(`Feed Synchronization Finished in ${Date.now() - startTime}ms`);
    console.log('====================================================');

    // If any provider experienced errors, we exit with 0 if it was handled, or log warning
    const anyFailures = stats.sourceHealth.some((h) => !h.isSuccess);
    if (anyFailures) {
      console.warn('\nWarning: One or more providers reported failures during sync.');
    }
  } catch (error) {
    console.error('\nFatal Synchronization Failure:');
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
