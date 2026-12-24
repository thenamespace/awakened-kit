/**
 * Selling an agent with its NFT, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reporting from "../internal/sale/report.ts"
import type * as Root from "../Sale.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What is in the NFT's wallet; see `Sale.Contents` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Contents = Root.Contents

/**
 * What a `Warning` is about; see `Sale.WarningCode` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type WarningCode = Root.WarningCode

/**
 * Something a buyer should know before they pay; see `Sale.Warning` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Warning = Root.Warning

/**
 * What comes with an NFT and what does not, at one block; see `Sale.Report` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Report = Root.Report

/**
 * Types of `Sale.getReport`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getReport {
  /**
   * What `Sale.getReport` fails with; see `Sale.getReport.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getReport.ErrorType
}

/**
 * Reads what a buyer of the NFT gets and what stays with the seller, with a warning for each risk; see `Sale.getReport` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getReport = (
  options: Root.getReport.Parameters
): Effect.Effect<Report, getReport.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reporting.getReport(awakened, options))
