'use server';

import { revalidatePath } from 'next/cache';
import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { jobSources } from '@/lib/db/schema';
import { DrizzleSyncRepository } from '@/lib/db/repository';
import { synchronizeFeeds } from '@/lib/sync/pipeline';
import { withDistributedSyncLock } from '@/lib/sync/lock';
import { APPROVED_SOURCE_SEEDS } from '@/lib/sync/seeds';

import { evaluateRefreshCooldown, MANUAL_REFRESH_COOLDOWN_MS } from '@/lib/sync/rate-limit';

export interface ManualSyncSourceResult {
  sourceSlug: string;
  name: string;
  isSuccess: boolean;
  totalFetched: number;
  validParsed: number;
  errorCount: number;
  errorMessage?: string | null;
  durationMs: number;
}

export interface ManualSyncResponse {
  success: boolean;
  error?: string;
  rateLimited?: boolean;
  cooldownRemainingSeconds?: number;
  stats?: {
    totalFetched: number;
    insertedCount: number;
    updatedCount: number;
    unchangedCount: number;
    closedCount: number;
    inGraceCount: number;
    duplicateDroppedCount: number;
    durationMs: number;
    sourceHealth: ManualSyncSourceResult[];
  };
  completedAt?: string;
}

/**
 * Server-side rate limit check.
 * Inspects the most recent poll across all registered job sources in PostgreSQL.
 */
async function checkRateLimit(): Promise<{ allowed: boolean; remainingSeconds: number; lastPolledAt: Date | null }> {
  try {
    const db = getDb();
    const rows = await db
      .select({
        maxPolled: sql<Date | null>`max(${jobSources.lastPolledAt})`,
      })
      .from(jobSources);

    const maxPolled = rows[0]?.maxPolled ? new Date(rows[0].maxPolled) : null;
    return evaluateRefreshCooldown(maxPolled);
  } catch (err) {
    console.warn('[MANUAL_SYNC] Rate limit check DB fallback:', err instanceof Error ? err.message : String(err));
    return { allowed: true, remainingSeconds: 0, lastPolledAt: null };
  }
}

/**
 * Protected server action to manually trigger feed synchronization.
 * Enforces rate limiting, distributed locking, and source-level health telemetry.
 */
export async function triggerManualSyncAction(): Promise<ManualSyncResponse> {
  // 1. Server-side Rate Limiting / Abuse Protection
  const rateLimit = await checkRateLimit();
  if (!rateLimit.allowed) {
    const minutes = Math.floor(rateLimit.remainingSeconds / 60);
    const seconds = rateLimit.remainingSeconds % 60;
    const timeStr = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
    return {
      success: false,
      rateLimited: true,
      cooldownRemainingSeconds: rateLimit.remainingSeconds,
      error: `Refresh cooldown active: Feeds were updated recently. Please wait ${timeStr} before refreshing again.`,
    };
  }

  // 2. Distributed Advisory Lock to prevent concurrent executions
  const lockResult = await withDistributedSyncLock(async () => {
    const repository = new DrizzleSyncRepository();
    const syncStats = await synchronizeFeeds({
      repository,
      dryRun: false,
    });
    return syncStats;
  });

  if (!lockResult.executed) {
    return {
      success: false,
      error: lockResult.error ?? 'Another synchronization process is currently active. Please try again shortly.',
    };
  }

  if (lockResult.error) {
    return {
      success: false,
      error: `Synchronization failed: ${lockResult.error}`,
    };
  }

  const stats = lockResult.result!;

  // Map source health with human-friendly seed names
  const seedNameMap = new Map<string, string>();
  for (const seed of APPROVED_SOURCE_SEEDS) {
    seedNameMap.set(seed.slug, seed.name);
  }

  const enrichedSourceHealth: ManualSyncSourceResult[] = stats.sourceHealth.map((h) => ({
    sourceSlug: h.sourceSlug,
    name: seedNameMap.get(h.sourceSlug) ?? h.sourceSlug,
    isSuccess: h.isSuccess,
    totalFetched: h.totalFetched,
    validParsed: h.validParsed,
    errorCount: h.errorCount,
    errorMessage: h.errorMessage ?? null,
    durationMs: h.durationMs,
  }));

  // Revalidate cache to immediately show new and updated listings on the dashboard
  try {
    revalidatePath('/');
  } catch (revalidateErr) {
    console.warn('[MANUAL_SYNC] revalidatePath error:', revalidateErr);
  }

  return {
    success: true,
    stats: {
      totalFetched: stats.totalFetched,
      insertedCount: stats.insertedCount,
      updatedCount: stats.updatedCount,
      unchangedCount: stats.unchangedCount,
      closedCount: stats.closedCount,
      inGraceCount: stats.inGraceCount,
      duplicateDroppedCount: stats.duplicateDroppedCount,
      durationMs: stats.durationMs,
      sourceHealth: enrichedSourceHealth,
    },
    completedAt: new Date().toISOString(),
  };
}
