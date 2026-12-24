/**
 * OpenSea (`opensea.io`) as the market of `Sale`, on Ethereum, Base and Robinhood Chain. Kept out of the barrel, because few apps
 * trade: import `@awakened-fun/sdk/OpenSea`.
 *
 * **Details**
 *
 * OpenSea asks for an API key, and has terms for using it: your app needs a key of its own.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as internal from "./internal/sale/openSea.ts"
import type * as Sale from "./Sale.ts"

/**
 * Options for `OpenSea.make`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Options {
  /**
   * Your app's key. Keep it on a server: whoever opens a web page can read what is in it.
   *
   * @default none, for a proxy that adds it
   */
  readonly apiKey?: string | undefined
  /**
   * Whether a listing also pays the collection's creators when OpenSea does not require it.
   *
   * @default false
   */
  readonly creatorFees?: boolean | undefined
  /**
   * The base URL of a proxy with the same API.
   *
   * @default "https://api.opensea.io"
   */
  readonly url?: string | undefined
  /** Headers sent with every request, such as a proxy's key. */
  readonly headers?: Readonly<Record<string, string>> | undefined
  /**
   * The `fetch` requests are sent with.
   *
   * @default globalThis.fetch
   */
  readonly fetch?: typeof globalThis.fetch | undefined
  /**
   * Milliseconds per request before it is retried or fails.
   *
   * @default 15_000
   */
  readonly timeout?: number | undefined
  /**
   * Retries of requests that time out, fail on the network, are rate limited (`429`), or answer `408`, `502`, `503`
   * or `504`. `Retry-After` is honoured. A listing is never published twice.
   *
   * @default 2
   */
  readonly retryCount?: number | undefined
}

/**
 * Makes a market that lists and finds NFTs on OpenSea.
 *
 * **Details**
 *
 * - `Sale.getListing` gives the cheapest listing OpenSea has for the NFT.
 * - `Sale.list` pays the fees OpenSea requires for the collection. `creatorFees` adds the ones it does not require.
 * - Some collections need a contract of OpenSea's to agree to each purchase. OpenSea signs that for one buyer and a short time, so
 *   send a purchase soon after it was planned.
 * - A refusal is `SaleError` (`MarketFailed`), with OpenSea's status and its words in `detail`.
 *
 * **Gotchas**
 *
 * - It has no testnets. A listing there is a real one.
 * - OpenSea takes listings of 10 minutes to about 180 days.
 *
 * **Example** (Reading the price on a server)
 *
 * ```ts
 * import * as OpenSea from "@awakened-fun/sdk/OpenSea"
 * import * as Sale from "@awakened-fun/sdk/Sale"
 *
 * const orders = OpenSea.make({ apiKey })
 *
 * const listing = await Sale.getListing(awakened, { nft, orders })
 * ```
 *
 * **Example** (Using a proxy that adds the key)
 *
 * ```ts
 * import * as OpenSea from "@awakened-fun/sdk/OpenSea"
 *
 * const orders = OpenSea.make({ url: "https://example.com/opensea" })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make: (options: Options) => Sale.Orders = internal.makePromise
