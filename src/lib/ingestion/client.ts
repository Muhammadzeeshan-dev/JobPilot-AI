export const DEFAULT_USER_AGENT =
  'JobPilotAI/1.0 (+https://github.com/Muhammadzeeshan-dev/JobPilot-AI)';

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  customFetch?: typeof fetch;
  headers?: Record<string, string>;
}

export interface SafeFetchResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  durationMs: number;
}

/**
 * Safe HTTP client with timeout controls, bounded retries with exponential backoff,
 * and identifying User-Agent headers.
 */
export async function safeFetchJson<T = unknown>(
  url: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const maxRetries = options.maxRetries ?? 2;
  const fetchFn = options.customFetch ?? globalThis.fetch;

  const headers = {
    'User-Agent': DEFAULT_USER_AGENT,
    Accept: 'application/json',
    ...(options.headers ?? {}),
  };

  const startTime = Date.now();
  let lastError: string | undefined;
  let lastStatus = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetchFn(url, {
        headers,
        signal: controller.signal,
      });

      clearTimeout(timer);
      lastStatus = response.status;

      if (!response.ok) {
        lastError = `HTTP ${response.status} ${response.statusText}`;
        // Only retry on 5xx server errors or 429 rate limit (do not retry on 4xx client errors)
        if (response.status >= 500 || response.status === 429) {
          if (attempt < maxRetries) {
            const backoffMs = Math.pow(2, attempt) * 150;
            await new Promise((r) => setTimeout(r, backoffMs));
            continue;
          }
        }
        return {
          ok: false,
          status: lastStatus,
          data: null,
          error: lastError,
          durationMs: Date.now() - startTime,
        };
      }

      const text = await response.text();
      let parsed: T;
      try {
        parsed = JSON.parse(text) as T;
      } catch (jsonErr) {
        return {
          ok: false,
          status: lastStatus,
          data: null,
          error: `Malformed JSON response: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
          durationMs: Date.now() - startTime,
        };
      }

      return {
        ok: true,
        status: lastStatus,
        data: parsed,
        durationMs: Date.now() - startTime,
      };
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = `Request timed out after ${timeoutMs}ms`;
      } else {
        lastError = err instanceof Error ? err.message : String(err);
      }

      if (attempt < maxRetries) {
        const backoffMs = Math.pow(2, attempt) * 150;
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }
    }
  }

  return {
    ok: false,
    status: lastStatus,
    data: null,
    error: lastError ?? 'Unknown fetch error after retries',
    durationMs: Date.now() - startTime,
  };
}
