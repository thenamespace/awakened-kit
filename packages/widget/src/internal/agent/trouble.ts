import * as AwakenedError from "@awakened-fun/sdk/AwakenedError"

import type { Words } from "../../Words.ts"

const known: Readonly<Record<string, keyof Words>> = {
  NotHolder: "notHolder",
  InsufficientEth: "noFunds",
  ReceiptTimeout: "slow"
}

/** The words for what somebody can do something about, and `failed` for everything else. @internal */
export const wordOf = (error: unknown): keyof Words =>
  AwakenedError.isAwakenedError(error) ? known[error.reason._tag] ?? "failed" : "failed"
