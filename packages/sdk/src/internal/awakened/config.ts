import type * as Awakened from "../../Awakened.ts"
import { memoryStorage } from "../plan/storage.ts"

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
    indexer: options.indexer
  })
}
