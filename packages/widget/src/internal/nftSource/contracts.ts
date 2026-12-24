import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import type { Address } from "viem"
import { readContract } from "viem/actions"

import type * as NftSource from "../../NftSource.ts"
import * as NftSourceError from "../../NftSourceError.ts"
import { clientOf, nftAbi, read, type ReadFailure, supports } from "./reader.ts"
import { make } from "./source.ts"

const id = "contracts"

// The widget reads the metadata of each NFT on the page, from a server of its collection.
const pageSize = 20

// ERC-721's enumerable extension.
const enumerable = "0x780e9d63"

/** @internal */
export const contracts = (): NftSource.NftSource =>
  make({
    id,
    list: Effect.fnUntraced(function*({ chainId, collections, cursor, owner }, { awakened }) {
      const failed = (code: NftSourceError.Code, detail?: string) =>
        new NftSourceError.NftSourceError({ code, source: id, chainId, detail })
      const unavailable = ({ detail }: ReadFailure) => failed("SOURCE_UNAVAILABLE", detail)
      if (collections === undefined) return yield* failed("COLLECTIONS_REQUIRED")

      const client = clientOf(awakened, chainId)
      if (client === undefined) return yield* failed("CHAIN_NOT_SUPPORTED", "the client has no RPC for it")

      const balances = yield* Effect.forEach(
        collections,
        Effect.fnUntraced(function*(address: Address) {
          const [isListable, balance] = yield* Effect.all([
            supports(client, address, enumerable),
            read(() => readContract(client, { address, abi: nftAbi, functionName: "balanceOf", args: [owner] })).pipe(
              Effect.catchIf(({ isAnswer }) => isAnswer, () => Effect.succeed(undefined))
            )
          ], { concurrency: "unbounded" }).pipe(Effect.mapError(unavailable))
          if (!isListable || balance === undefined) return yield* failed("COLLECTION_NOT_LISTABLE", address)

          return Number(balance)
        }),
        { concurrency: "unbounded" }
      )

      // The cursor counts through the collections as if they were one list.
      const start = Number(cursor ?? 0)
      const total = Arr.reduce(balances, 0, (sum, balance) => sum + balance)
      const wanted: Array<{ readonly address: Address; readonly index: number }> = []
      let before = 0
      for (const [i, address] of collections.entries()) {
        const balance = balances[i] ?? 0
        for (let index = Math.max(0, start - before); index < balance && wanted.length < pageSize; index++) {
          wanted.push({ address, index })
        }
        before += balance
      }

      const items = yield* Effect.forEach(wanted, ({ address, index }) =>
        read(() =>
          readContract(client, {
            address,
            abi: nftAbi,
            functionName: "tokenOfOwnerByIndex",
            args: [owner, BigInt(index)]
          })
        ).pipe(
          Effect.map((tokenId) => [{ chainId, address, tokenId, standard: "erc721" as const }]),
          // The NFT left the account after its balance was read.
          Effect.catchIf(({ isAnswer }) => isAnswer, () => Effect.succeed([])),
          Effect.mapError(unavailable)
        ), { concurrency: "unbounded" })

      return { items: Arr.flatten(items), cursor: start + pageSize < total ? `${start + pageSize}` : null }
    })
  })
