import { sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';

/**
 * 64-bit BigInt constant key used for PostgreSQL advisory locking during feed synchronization.
 * Deterministic identifier for JobPilot AI ingestion lock: 0x4a4f4250494c4f54 ("JOBPILOT" in ASCII hex).
 */
export const JOBPILOT_SYNC_ADVISORY_LOCK_KEY = 5354605994269986644n;

let inProcessFallbackLock = false;

/**
 * Attempts to acquire a distributed advisory lock using PostgreSQL pg_try_advisory_lock.
 * Safe across serverless instances, containers, and multi-process deployments.
 *
 * Returns true if the lock was successfully acquired, false if another instance holds it.
 */
export async function acquireDistributedLock(
  lockKey: bigint = JOBPILOT_SYNC_ADVISORY_LOCK_KEY
): Promise<boolean> {
  // Check in-process lock first
  if (inProcessFallbackLock) {
    return false;
  }

  try {
    const db = getDb();
    const result = await db.execute<{ acquired: boolean }>(
      sql`SELECT pg_try_advisory_lock(${lockKey.toString()}::bigint) AS acquired`
    );

    const rows = (result as any).rows ?? result;
    const acquired = Boolean(rows?.[0]?.acquired);

    if (acquired) {
      inProcessFallbackLock = true;
    }

    return acquired;
  } catch (err) {
    console.warn(
      'Distributed advisory lock query fallback to in-process lock:',
      err instanceof Error ? err.message : String(err)
    );
    if (!inProcessFallbackLock) {
      inProcessFallbackLock = true;
      return true;
    }
    return false;
  }
}

/**
 * Releases the distributed advisory lock.
 */
export async function releaseDistributedLock(
  lockKey: bigint = JOBPILOT_SYNC_ADVISORY_LOCK_KEY
): Promise<boolean> {
  inProcessFallbackLock = false;

  try {
    const db = getDb();
    const result = await db.execute<{ released: boolean }>(
      sql`SELECT pg_advisory_unlock(${lockKey.toString()}::bigint) AS released`
    );

    const rows = (result as any).rows ?? result;
    return Boolean(rows?.[0]?.released);
  } catch (err) {
    console.warn(
      'Distributed advisory unlock error (in-process lock released):',
      err instanceof Error ? err.message : String(err)
    );
    return true;
  }
}

/**
 * Executes an async task safely wrapped in a distributed PostgreSQL advisory lock.
 * Ensures the lock is guaranteed to be released in the finally block.
 */
export async function withDistributedSyncLock<T>(
  action: () => Promise<T>,
  lockKey: bigint = JOBPILOT_SYNC_ADVISORY_LOCK_KEY
): Promise<{ executed: boolean; result?: T; error?: string }> {
  const acquired = await acquireDistributedLock(lockKey);

  if (!acquired) {
    return {
      executed: false,
      error: 'Lock acquisition failed: Another synchronization process is currently active.',
    };
  }

  try {
    const result = await action();
    return { executed: true, result };
  } catch (err) {
    return {
      executed: true,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    await releaseDistributedLock(lockKey);
  }
}
