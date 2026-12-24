import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"

// RPC URLs often carry an API key in the path (`/v2/<key>`) or the query (`?apikey=`), and
// errors are logged and sent to error trackers. Errors show URLs only through these functions.

// A path segment this long made of URL-safe characters is treated as a credential.
const credentialSegment = /^[\w-]{16,}$/u

/**
 * Returns the URL without its user info, query, fragment or credential-like path segments.
 *
 * @internal
 */
export const redactUrl = (url: string): string => {
  const result = Result.try(() => new URL(url))
  if (Result.isFailure(result)) return "<invalid URL>"

  const parsed = result.success
  const path = parsed.pathname
    .split("/")
    .map((segment) => (credentialSegment.test(segment) ? "***" : segment))
    .join("/")

  return `${parsed.protocol}//${parsed.host}${path === "/" ? "" : path}`
}

/**
 * Redacts every URL in a text, such as a viem error message that includes the request URL.
 *
 * @internal
 */
export const redactUrls = (text: string): string =>
  text.replace(/\b(?:https?|wss?):\/\/[^\s"'<>)]+/gu, (url) => redactUrl(url))

const redactField = (value: unknown, depth: number): unknown => {
  if (Predicate.isString(value)) return redactUrls(value)
  if (!Arr.isArray(value)) return redactCause(value, depth + 1)
  const redacted = Arr.map(value, (item) => Predicate.isString(item) ? redactUrls(item) : item)

  return Arr.some(redacted, (item, index) => item !== value[index]) ? redacted : value
}

/**
 * An error and the errors behind it, their URLs redacted. One that has no URL with a secret stays the same object.
 * Another is a copy with the same class and fields.
 *
 * @internal
 */
export const redactCause = (error: unknown, depth = 0): unknown => {
  if (!Predicate.isError(error) || depth > 16) return error

  // V8 has the stack behind a getter that only answers for the error it belongs to.
  const fields: Record<string, PropertyDescriptor> = {
    ...Object.getOwnPropertyDescriptors(error),
    stack: { value: error.stack, writable: true, configurable: true }
  }
  let isSecret = false
  for (const field of Object.values(fields)) {
    if (!("value" in field)) continue
    const redacted = redactField(field.value, depth)
    if (redacted === field.value) continue
    field.value = redacted
    isSecret = true
  }

  return isSecret ? Object.create(Object.getPrototypeOf(error), fields) : error
}
