import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"

const retryableStatuses: ReadonlyArray<number> = [408, 429, 502, 503, 504]

// `Retry-After` as milliseconds: seconds or an HTTP date, capped at 30 seconds; `undefined` when absent or unusable.
const retryAfter = (header: string | null, now: number): number | undefined => {
  if (header === null) return undefined

  const seconds = Number(header)
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - now

  return Number.isFinite(delay) && delay >= 0 ? Math.min(delay, 30_000) : undefined
}

/**
 * Milliseconds to wait before a refused request is sent again: `-1` to back off, and `undefined` when it would be refused
 * again.
 *
 * @internal
 */
export const delayOf = ({ headers, status }: Response): Effect.Effect<number | undefined> =>
  Effect.map(
    Clock.currentTimeMillis,
    (now) => retryableStatuses.includes(status) ? retryAfter(headers.get("retry-after"), now) ?? -1 : undefined
  )

/**
 * Waits before the next attempt: as long as the server asked for, or from 250 ms, doubling.
 *
 * @internal
 */
export const backOff = (delay: number, retry: number): Effect.Effect<void> =>
  Effect.sleep(delay >= 0 ? delay : 250 * 2 ** retry)
