import * as Arr from "effect/Array"
import * as Data from "effect/Data"
import { NodeInspectSymbol } from "effect/Inspectable"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"

import type * as AwakenedError from "../../AwakenedError.ts"
import { version as packageVersion } from "../version.ts"
import { redactCause, redactUrls } from "./redact.ts"

// What every error family shares, kept apart from `AwakenedError.ts`: that module's union names every family, so
// the families can't import it at runtime.

/**
 * The marker every error family carries. Not internal: each family's declaration uses it as a property key.
 */
export const TypeId = "~@awakened-fun/sdk/AwakenedError" as const

/** @internal */
export const isAwakenedError = (u: unknown): u is AwakenedError.AwakenedError => Predicate.hasProperty(u, TypeId)

// JSON has no `bigint`, and a log that throws loses the error it was about.
const toJsonValue = (value: unknown): unknown => {
  if (Predicate.isBigInt(value)) return `${value}`
  if (Arr.isArray(value)) return Arr.map(value, toJsonValue)

  return Predicate.isObject(value) && Object.getPrototypeOf(value) === Object.prototype
    ? Rec.map(value as Record<string, unknown>, toJsonValue)
    : value
}

const jsonOf = (error: { readonly message: string }, message: string): Record<string, unknown> => {
  const json: Record<string, unknown> = { message }
  for (const [key, value] of Object.entries(error)) {
    if (key !== "cause" && !key.startsWith("~")) json[key] = toJsonValue(value)
  }

  return json
}

/**
 * `Data.TaggedError` for a reason.
 *
 * **Details**
 *
 * - viem's errors carry the RPC's URL, which often has a key in it, and error trackers follow `cause`. The cause keeps its
 *   class and its fields, without the key.
 * - Not internal: each reason's declaration extends it.
 */
export const reason: typeof Data.TaggedError = (tag) => {
  const Base = Data.TaggedError(tag) as unknown as new(fields?: object) => Error
  class Reason extends Base {
    constructor(fields?: { readonly cause?: unknown }) {
      super(fields?.cause === undefined ? fields : { ...fields, cause: redactCause(fields.cause) })
    }
    toJSON() {
      return jsonOf(this, this.message)
    }
  }

  return Reason as never
}

/**
 * `Data.TaggedError` for a family. Effect prints its errors as plain fields in Node.js, so a logged one would show neither
 * its message nor its stack.
 *
 * **Details**
 *
 * - The cause is not printed: viem's errors carry the RPC's URL, which often has a key in it.
 * - Not internal: each family's declaration extends it.
 */
export const family: typeof Data.TaggedError = (tag) => {
  const Family = Data.TaggedError(tag)
  Object.defineProperties(Family.prototype, {
    [NodeInspectSymbol]: {
      value(this: Error) {
        return this.stack ?? `${this.name}: ${this.message}`
      }
    },
    toJSON: {
      value(this: AwakenedError.AwakenedError) {
        return { ...jsonOf(this, this.shortMessage), code: this.code, hint: this.hint, isRetryable: this.isRetryable }
      }
    }
  })

  return Family
}

/**
 * Points the stack of an Awakened error at the code that called the SDK. The error is made while the effect runs, where
 * the stack no longer has it.
 *
 * @internal
 */
export const withCaller = (error: unknown, caller: Error): unknown => {
  if (Predicate.isError(error) && isAwakenedError(error)) {
    // V8 starts a stack with the error's name, and the others with the first frame.
    const frames = (caller.stack ?? "").replace(/^Error.*\n/u, "")
    error.stack = `${error.name}: ${error.message}\n${frames}`
  }

  return error
}

// There is no documentation site yet: each family's source documents its reasons.
const docsOrigin = "https://github.com/thenamespace/awakened-kit/blob/main"

/** @internal */
export const version = `@awakened-fun/sdk@${packageVersion}`

/**
 * A reason's message: its summary, then the detail when there is one.
 *
 * @internal
 */
export const withDetail = (summary: string, detail: string | undefined): string =>
  detail === undefined ? summary : `${summary}: ${detail}`

/**
 * How an invalid input reads in a message: strings quoted, everything else as text.
 *
 * @internal
 */
export const describeInput = (input: unknown): string =>
  Predicate.isString(input) ? JSON.stringify(input) : Predicate.isBigInt(input) ? `${input}n` : String(input)

/**
 * The file that documents a family's reasons.
 *
 * @internal
 */
export const docsPath = (family: string): string => `/packages/sdk/src/${family}.ts`

/** @internal */
export const docsUrl = (family: string): string => `${docsOrigin}${docsPath(family)}`

/**
 * The message of a reason's cause, URLs redacted: viem's `shortMessage`, else the first line of its message.
 *
 * @internal
 */
export const details = (reason: { readonly cause?: unknown }): string | undefined => {
  const { cause } = reason
  if (!Predicate.isError(cause)) return undefined

  const text = Predicate.hasProperty(cause, "shortMessage") && Predicate.isString(cause.shortMessage)
    ? cause.shortMessage
    : cause.message.split("\n")[0] ?? ""

  return text === "" ? undefined : redactUrls(text)
}

/** @internal */
export interface Described extends AwakenedError.Context {
  readonly docsUrl: string
  readonly reason: {
    readonly code: string
    readonly hint: string
    readonly message: string
    readonly cause?: unknown
  }
}

/**
 * The lines under a family's summary, as viem prints `metaMessages`: what to do, then where it happened.
 *
 * @internal
 */
export const metaMessages = (error: Described): ReadonlyArray<string> =>
  Arr.filter(
    [
      `Hint: ${error.reason.hint}`,
      `Code: ${error.reason.code}`,
      error.operation === undefined ? undefined : `Operation: ${error.operation}`,
      error.chainId === undefined ? undefined : `Chain: ${error.chainId}`,
      error.account === undefined ? undefined : `Account: ${error.account}`,
      error.contract === undefined ? undefined : `Contract: ${error.contract}`,
      error.functionName === undefined ? undefined : `Function: ${error.functionName}`,
      error.planId === undefined ? undefined : `Plan: ${error.planId}`,
      error.step === undefined ? undefined : `Step: ${error.step}`,
      `Docs: ${error.docsUrl}`,
      `Version: ${version}`
    ],
    Predicate.isNotUndefined
  )

/**
 * A family's full message: the summary, the cause's message, then the meta lines, in viem's layout.
 *
 * @internal
 */
export const render = (error: Described): string => {
  const cause = details(error.reason)

  return Arr.join(
    [error.reason.message, ...(cause === undefined ? [] : [`Details: ${cause}`]), "", ...metaMessages(error)],
    "\n"
  )
}
