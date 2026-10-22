import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireDistributedLock,
  releaseDistributedLock,
  withDistributedSyncLock,
} from '../src/lib/sync/lock.ts';

test('Distributed Lock: Prevents overlapping sync acquisitions with the same key', async () => {
  const testLockKey = 999988887777n;

  // 1. First acquisition succeeds
  const lock1 = await acquireDistributedLock(testLockKey);
  assert.equal(lock1, true, 'First lock acquisition must succeed');

  // 2. Second concurrent acquisition must be rejected
  const lock2 = await acquireDistributedLock(testLockKey);
  assert.equal(lock2, false, 'Second concurrent lock acquisition must be rejected');

  // 3. Release lock
  const released = await releaseDistributedLock(testLockKey);
  assert.equal(released, true, 'Release must return true');

  // 4. Subsequent acquisition succeeds after release
  const lock3 = await acquireDistributedLock(testLockKey);
  assert.equal(lock3, true, 'Subsequent lock acquisition must succeed after release');

  await releaseDistributedLock(testLockKey);
});

test('Distributed Lock: withDistributedSyncLock executes task and guarantees release on success', async () => {
  const testLockKey = 999988887778n;
  let executedWork = false;

  const result = await withDistributedSyncLock(async () => {
    executedWork = true;
    return 'sync_finished_payload';
  }, testLockKey);

  assert.equal(result.executed, true);
  assert.equal(result.result, 'sync_finished_payload');
  assert.equal(executedWork, true);

  // Lock should be released and immediately available again
  const canAcquireAgain = await acquireDistributedLock(testLockKey);
  assert.equal(canAcquireAgain, true, 'Lock must be freed after withDistributedSyncLock finishes');
  await releaseDistributedLock(testLockKey);
});

test('Distributed Lock: withDistributedSyncLock releases lock even when task throws an exception', async () => {
  const testLockKey = 999988887779n;

  const result = await withDistributedSyncLock(async () => {
    throw new Error('Simulated network failure during sync');
  }, testLockKey);

  assert.equal(result.executed, true);
  assert.ok(result.error?.includes('Simulated network failure'));

  // Lock must NOT remain trapped after exception
  const canAcquire = await acquireDistributedLock(testLockKey);
  assert.equal(canAcquire, true, 'Lock must be freed even when wrapped task throws error');
  await releaseDistributedLock(testLockKey);
});

test('Distributed Lock: Rejects concurrent wrapper calls while task is in flight', async () => {
  const testLockKey = 999988887780n;

  let resolveWork: () => void;
  const workPromise = new Promise<void>((resolve) => {
    resolveWork = resolve;
  });

  // Start long task
  const run1Promise = withDistributedSyncLock(async () => {
    await workPromise;
    return 'first_done';
  }, testLockKey);

  // Immediately attempt concurrent run with same key
  const run2Result = await withDistributedSyncLock(async () => {
    return 'second_done';
  }, testLockKey);

  assert.equal(run2Result.executed, false, 'Concurrent run must be rejected while first is in flight');
  assert.ok(run2Result.error?.includes('Another synchronization process is currently active'));

  // Complete first work
  resolveWork!();
  const run1Result = await run1Promise;
  assert.equal(run1Result.executed, true);
  assert.equal(run1Result.result, 'first_done');
});
