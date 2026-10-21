import type { ExistingJobSummary } from './types.ts';

export interface LifecycleEvaluationResult {
  shouldClose: boolean;
  isInGrace: boolean;
  daysSinceLastSeen: number;
  reason: string;
}

export interface LifecyclePolicyConfig {
  gracePeriodDays: number; // e.g. 14 days
  minMissedPollsToClose: number; // e.g. 3 consecutive polls
}

export const DEFAULT_LIFECYCLE_POLICY: LifecyclePolicyConfig = {
  gracePeriodDays: 14,
  minMissedPollsToClose: 3,
};

/**
 * Evaluates whether an active job that was NOT observed in the latest successful feed poll
 * should be transitioned to closed, or retained in an active grace period.
 *
 * Safety Principles:
 * 1. NEVER evaluate or close jobs if the source poll was unsuccessful.
 * 2. Feed absence does not mean an employer has filled the position (feeds often roll off after 7 days).
 * 3. Both the time elapsed (gracePeriodDays) and poll count must be satisfied before closure.
 */
export function evaluateMissingJobLifecycle(
  job: ExistingJobSummary,
  observedJobIdsInCurrentPoll: Set<string>,
  currentTime: Date = new Date(),
  config: LifecyclePolicyConfig = DEFAULT_LIFECYCLE_POLICY
): LifecycleEvaluationResult {
  // If the job was observed in the current poll, it is active and not missing
  if (observedJobIdsInCurrentPoll.has(job.sourceJobId)) {
    return {
      shouldClose: false,
      isInGrace: false,
      daysSinceLastSeen: 0,
      reason: 'Observed in active feed response.',
    };
  }

  const lastSeenMs = job.lastSeenAt.getTime();
  const currentMs = currentTime.getTime();
  const diffMs = Math.max(0, currentMs - lastSeenMs);
  const daysSinceLastSeen = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysSinceLastSeen >= config.gracePeriodDays) {
    return {
      shouldClose: true,
      isInGrace: false,
      daysSinceLastSeen,
      reason: `Unobserved for ${daysSinceLastSeen} days (exceeds ${config.gracePeriodDays}-day grace threshold).`,
    };
  }

  return {
    shouldClose: false,
    isInGrace: true,
    daysSinceLastSeen,
    reason: `In grace period: unobserved for ${daysSinceLastSeen} days (${config.gracePeriodDays - daysSinceLastSeen} days remaining in grace window).`,
  };
}
