import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "../../AwakenedError.ts"
import { version as packageVersion } from "../version.ts"
import { redactUrls } from "./redact.ts"

// What every error family shares, kept apart from `AwakenedError.ts`: that module's union names every family, so
// the families can't import it at runtime.

/**
 * The marker every error family carries. Not internal: each family's declaration uses it as a property key.
 */
export const TypeId = "~@awakened-fun/sdk/AwakenedError" as const

/** @internal */
export const isAwakenedError = (u: unknown): u is AwakenedError.AwakenedError => Predicate.hasProperty(u, TypeId)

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
