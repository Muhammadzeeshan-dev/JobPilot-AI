export interface CronAuthResult {
  authorized: boolean;
  statusCode?: number;
  error?: string;
}

export interface CronAuthHeaders {
  authorization?: string | null;
  'x-cron-secret'?: string | null;
}

export interface CronAuthEnv {
  CRON_SECRET?: string;
  NODE_ENV?: string;
}

/**
 * Validates incoming cron requests with strict fail-closed semantics in production.
 *
 * Rules:
 * 1. In production, if CRON_SECRET is missing or empty, execution fails closed with HTTP 500.
 * 2. If CRON_SECRET is configured, caller must supply matching token via:
 *    - 'Authorization: Bearer <token>' OR
 *    - 'x-cron-secret: <token>'
 * 3. In non-production without CRON_SECRET, requests are permitted for local development convenience.
 */
export function verifyCronAuthorization(
  headers: CronAuthHeaders,
  env: CronAuthEnv = process.env
): CronAuthResult {
  const cronSecret = env.CRON_SECRET?.trim();
  const isProduction = env.NODE_ENV === 'production';

  if (!cronSecret) {
    if (isProduction) {
      return {
        authorized: false,
        statusCode: 500,
        error: 'Server configuration error: CRON_SECRET is required in production',
      };
    }
    // Allow unauthenticated local development execution only when CRON_SECRET is not configured
    return { authorized: true };
  }

  const authHeader = headers.authorization;
  const customHeader = headers['x-cron-secret'];
  const provided = authHeader?.replace(/^Bearer\s+/i, '').trim() || customHeader?.trim();

  if (!provided || provided !== cronSecret) {
    return {
      authorized: false,
      statusCode: 401,
      error: 'Unauthorized: Invalid or missing cron secret',
    };
  }

  return { authorized: true };
}
