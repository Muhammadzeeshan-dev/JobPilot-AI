import { NextResponse } from 'next/server';
import { synchronizeFeeds } from '@/lib/sync/pipeline';
import { DrizzleSyncRepository } from '@/lib/db/repository';
import { withDistributedSyncLock } from '@/lib/sync/lock';
import { verifyCronAuthorization } from '@/lib/sync/auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow sufficient time for all 3 feeds

/**
 * Scheduled synchronization endpoint.
 * Protected by bearer authorization header when CRON_SECRET is configured.
 * Concurrency protected by distributed PostgreSQL advisory locks.
 */
export async function GET(request: Request) {
  return handleSync(request);
}

export async function POST(request: Request) {
  return handleSync(request);
}

async function handleSync(request: Request) {
  // 1. Authorization check — strictly fail closed in production
  const auth = verifyCronAuthorization(
    {
      authorization: request.headers.get('authorization'),
      'x-cron-secret': request.headers.get('x-cron-secret'),
    },
    {
      CRON_SECRET: process.env.CRON_SECRET,
      NODE_ENV: process.env.NODE_ENV,
    }
  );

  if (!auth.authorized) {
    if (auth.statusCode === 500) {
      console.error('[CRON_SYNC] CRON_SECRET is not configured in production environment. Failing closed.');
    }
    return NextResponse.json(
      { error: auth.error },
      { status: auth.statusCode ?? 401 }
    );
  }

  // 2. Execute with distributed advisory lock
  const lockResult = await withDistributedSyncLock(async () => {
    const repository = new DrizzleSyncRepository();
    const stats = await synchronizeFeeds({
      repository,
      dryRun: false,
    });
    return stats;
  });

  if (!lockResult.executed) {
    return NextResponse.json(
      {
        success: false,
        status: 'skipped',
        message: lockResult.error ?? 'Another synchronization process is currently active',
      },
      { status: 409 }
    );
  }

  if (lockResult.error) {
    console.error('Scheduled sync execution error:', lockResult.error);
    return NextResponse.json(
      {
        success: false,
        error: 'Synchronization encountered an error during execution',
        details: lockResult.error,
      },
      { status: 500 }
    );
  }

  const stats = lockResult.result!;
  return NextResponse.json({
    success: true,
    status: 'completed',
    dryRun: stats.dryRun,
    totalFetched: stats.totalFetched,
    insertedCount: stats.insertedCount,
    updatedCount: stats.updatedCount,
    unchangedCount: stats.unchangedCount,
    closedCount: stats.closedCount,
    inGraceCount: stats.inGraceCount,
    duplicateDroppedCount: stats.duplicateDroppedCount,
    sourceHealth: stats.sourceHealth.map((h) => ({
      sourceSlug: h.sourceSlug,
      isSuccess: h.isSuccess,
      totalFetched: h.totalFetched,
      validParsed: h.validParsed,
      skippedMalformed: h.skippedMalformed,
      errorCount: h.errorCount,
      errorMessage: h.errorMessage ?? null,
      durationMs: h.durationMs,
    })),
    durationMs: stats.durationMs,
  });
}
