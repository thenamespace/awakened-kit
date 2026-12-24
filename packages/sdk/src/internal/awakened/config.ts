import type * as Awakened from "../../Awakened.ts"
import { make as makeAdapterScan } from "../indexer/adapterScan.ts"
import { memoryStorage } from "../plan/storage.ts"

const origin = (url: string): string => url.replace(/\/+$/u, "")

/**
 * Every `Config` default filled in from the options.
 *
 * @internal
 */
export const resolve = (options: Awakened.Awakened.Options): Awakened.Awakened.Config => {
  const multicall = options.batch?.multicall ?? true
  const custom = typeof multicall === "object" ? multicall : {}

  return Object.freeze({
    batch: Object.freeze({
      multicall: multicall === false ? false : Object.freeze({
        // Calldata bytes per multicall chunk: large enough for typical pages, small enough for RPC limits.
        batchSize: custom.batchSize ?? 16_384,
        wait: custom.wait ?? 0
      })
    }),
    blockTag: options.blockTag ?? "latest",
    storage: options.storage ?? memoryStorage(),
    simulate: options.simulate ?? true,
    indexer: options.indexer === undefined ? makeAdapterScan({}) : options.indexer ?? undefined,
    gateways: Object.freeze({
      // Both are public and limited by policy: production apps set their own.
      ipfs: origin(options.gateways?.ipfs ?? "https://ipfs.filebase.io"),
      arweave: origin(options.gateways?.arweave ?? "https://arweave.net")
    }),
    // Looked up at each call, so a `fetch` the app installs later counts.
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  })
}
