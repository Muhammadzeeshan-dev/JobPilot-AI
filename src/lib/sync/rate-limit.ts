/**
 * Cooldown interval (in milliseconds) between manual job refresh requests.
 * 3 minutes prevents abuse, rate-limits against upstream job APIs, and protects database resources.
 */
export const MANUAL_REFRESH_COOLDOWN_MS = 3 * 60 * 1000;

export interface RefreshCooldownEvaluation {
  allowed: boolean;
  remainingSeconds: number;
  lastPolledAt: Date | null;
}

/**
 * Pure evaluation function for manual refresh rate limiting.
 * Compares the most recent poll timestamp against cooldown period.
 */
export function evaluateRefreshCooldown(
  lastPolledAt: Date | null,
  nowMs: number = Date.now()
): RefreshCooldownEvaluation {
  if (!lastPolledAt) {
    return { allowed: true, remainingSeconds: 0, lastPolledAt: null };
  }

  const elapsedMs = nowMs - lastPolledAt.getTime();
  if (elapsedMs < MANUAL_REFRESH_COOLDOWN_MS) {
    const remainingSeconds = Math.max(1, Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsedMs) / 1000));
    return { allowed: false, remainingSeconds, lastPolledAt };
  }

  return { allowed: true, remainingSeconds: 0, lastPolledAt };
}
