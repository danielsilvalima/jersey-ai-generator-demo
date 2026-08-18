const RETRYABLE_PATTERN =
  /ECONNRESET|ECONNABORTED|ETIMEDOUT|socket hang up|EPIPE|network error/i

export function isRetryableNetworkError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return RETRYABLE_PATTERN.test(message)
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

export async function withNetworkRetry<T>(
  operation: () => Promise<T>,
  options: { attempts?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const attempts = options.attempts ?? 3
  const baseDelayMs = options.baseDelayMs ?? 2_000
  let lastError: unknown

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await operation()
    } catch (err) {
      lastError = err
      const retryable = isRetryableNetworkError(err)
      if (!retryable || attempt >= attempts) {
        throw err
      }
      await sleep(baseDelayMs * attempt)
    }
  }

  throw lastError
}
