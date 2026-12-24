/**
 * Adapterscan (`adapterscan.com`), the public indexer of the ERC-8217 adapter on Ethereum, Base, Robinhood Chain
 * and Sepolia.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Indexer from "./Indexer.ts"
import * as internal from "./internal/indexer/adapterScan.ts"

/**
 * Options for `AdapterScan.make`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Options {
  /**
   * The base URL of a server with the same API: self-hosted, or a proxy.
   *
   * @default "https://adapterscan.com/api", and "https://testnet.adapterscan.com/api" for Sepolia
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
   * or `504`. `Retry-After` is honoured.
   *
   * @default 2
   */
  readonly retryCount?: number | undefined
}

/**
 * Makes an indexer that asks Adapterscan. Every client has one already: make your own to change its options.
 *
 * **Details**
 *
 * - A lookup takes two requests. The public server allows 300 requests per minute and address, in bursts of 60.
 * - It runs a few minutes behind the chain. The SDK reads the agents registered since then itself.
 * - Sepolia has a server of its own. One search asks one server, so a search of Sepolia and another chain fails with
 *   `IndexerError` (`IndexerUnsupported`).
 * - An NFT on a chain it does not index, or a client whose `deployments` name another adapter, fails with
 *   `IndexerError` (`IndexerUnsupported`), or reads the chain where that has the answer. Pass `url` for a server that
 *   indexes your adapter.
 *
 * **Example** (Asking your own copy of Adapterscan)
 *
 * ```ts import.meta.vitest
 * import { AdapterScan, Awakened } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, indexer: AdapterScan.make({ url: "https://scan.example.com/api" }) })
 *
 * awakened.config.indexer?.id // => "adapterscan"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make = (options: Options = {}): Indexer.Indexer => internal.make(options)
