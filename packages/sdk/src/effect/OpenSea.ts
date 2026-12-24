/**
 * OpenSea as the market of `Sale`, made of effects.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as internal from "../internal/sale/openSea.ts"
import type * as Root from "../OpenSea.ts"
import type * as SaleError from "../SaleError.ts"
import type * as Sale from "./Sale.ts"

/**
 * Options for `OpenSea.make`; see `OpenSea.Options` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Options = Root.Options

/**
 * Makes a market that lists and finds NFTs on OpenSea; see `OpenSea.make` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make: (options: Options) => Sale.Orders<SaleError.SaleError> = internal.make
