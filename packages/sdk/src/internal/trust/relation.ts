import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { type Address, isAddressEqual } from "viem"

import type * as Reviews from "../../Reviews.ts"
import { nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { BoundAgent } from "../identity/find.ts"
import type { NftContext } from "../nft/reader.ts"
import type { Token } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { readPaymentAddress } from "../payments/get.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * Something an account said about an agent.
 *
 * @internal
 */
export interface Statement {
  readonly author: Address
}

/**
 * How the authors of statements relate to the agent. `isComplete` is `false` when it is not known of each whether they
 * held the NFT at the time.
 *
 * @internal
 */
export interface Relations<S> {
  readonly statements: ReadonlyArray<S & { readonly relation: Reviews.Relation | null }>
  readonly isComplete: boolean
}

// Each block is a request of its own, and no agent has this many reviews that matter.
const maxBlocks = 200
const concurrency = 10

// Whether an account holds the NFT, at the reader's block. A token that did not exist yet had no holder.
const holds = (reader: Reader, { nft }: NftContext, { holder }: Token, account: Address) => {
  const { address, tokenId } = nft

  return holder === null
    ? Effect.map(
      probeContract(reader, { address, abi: nftAbi, functionName: "balanceOf", args: [account, tokenId] }),
      (balance) => balance !== undefined && balance > BigInt(0)
    )
    : Effect.map(
      probeContract(reader, { address, abi: nftAbi, functionName: "ownerOf", args: [tokenId] }),
      (owner) => owner !== undefined && isAddressEqual(owner, account)
    )
}

/**
 * The accounts that are the agent now. A token many can hold has no wallet and names no holder.
 *
 * @internal
 */
export const relationNow = Effect.fnUntraced(function*(
  context: NftContext,
  token: Token,
  payments: Address | null
): Effect.fn.Return<(author: Address) => Effect.Effect<Reviews.Relation | null, ReadError>, ReadError> {
  const wallet = token.holder === null ? null : walletAddress(context, { nft: context.nft })

  return Effect.fnUntraced(function*(author) {
    if (yield* holdsNow(context, token, author)) return "holder"
    if (wallet !== null && isAddressEqual(author, wallet)) return "wallet"

    return payments !== null && isAddressEqual(author, payments) ? "payment-address" : null
  })
})

const holdsNow = (context: NftContext, token: Token, author: Address): Effect.Effect<boolean, ReadError> =>
  token.holder === null
    ? holds(context.reader, context, token, author)
    : Effect.succeed(isAddressEqual(token.holder, author))

/**
 * Finds how the author of each statement relates to the agent.
 *
 * **Details**
 *
 * Who held the NFT before is asked at the block of the statement. It takes no events, so it works on an RPC that limits
 * logs, and it needs one that keeps the state of old blocks. A block it does not keep says nothing about the author.
 *
 * @internal
 */
export const relate = Effect.fnUntraced(function*<S extends Statement>(
  context: NftContext,
  { agent, blocksOf, statements, token }: {
    readonly token: Token
    readonly agent: BoundAgent | undefined
    readonly statements: ReadonlyArray<S>
    /** The block each of these was said in, or `undefined` when it is not known. It gets those of nobody known yet. */
    readonly blocksOf: (statements: ReadonlyArray<S>) => Effect.Effect<ReadonlyArray<bigint | undefined>, ReadError>
  }
): Effect.fn.Return<Relations<S>, ReadError> {
  if (statements.length === 0) return { statements: [], isComplete: true }

  const payments = agent === undefined ? null : yield* readPaymentAddress(context, agent.agentId)
  const relationOf = yield* relationNow(context, token, payments)
  const now = yield* Effect.forEach(statements, ({ author }) => relationOf(author), { concurrency: "unbounded" })

  // Anybody can give a critic one of a token many can hold, and make a holder of them. So these count only when they held
  // it as they said it.
  const isUnsure = (relation: Reviews.Relation | null | undefined) =>
    relation === null || (token.holder === null && relation === "holder")
  const others = Arr.filter(statements, (_, index) => isUnsure(now[index]))
  const said = Arr.zip(others, yield* blocksOf(others))
  const blocks = Arr.take(
    Arr.dedupe(Arr.filter(Arr.map(said, ([, blockNumber]) => blockNumber), Predicate.isNotUndefined)),
    maxBlocks
  )
  const before = new Map(
    yield* Effect.forEach(blocks, (blockNumber) => {
      const authors = Arr.flatMap(said, ([{ author }, block]) => block === blockNumber ? [author] : [])

      return Effect.map(
        Effect.forEach(
          Arr.dedupe(authors),
          (author) =>
            Effect.map(
              holds({ ...context.reader, blockNumber }, context, token, author),
              (isHolder): readonly [Address, boolean] => [author, isHolder]
            ),
          { concurrency: "unbounded" }
        ).pipe(Effect.orElseSucceed(() => [])),
        (answers) => [blockNumber, new Map(answers)] as const
      )
    }, { concurrency })
  )
  const held = new Map(
    Arr.map(
      said,
      ([statement, block]) =>
        [statement, block === undefined ? undefined : before.get(block)?.get(statement.author)] as const
    )
  )

  return {
    statements: Arr.map(statements, (statement, index) => ({
      ...statement,
      relation: !isUnsure(now[index])
        ? now[index] ?? null
        : held.get(statement) !== true
        ? null
        : now[index] ?? "past-holder"
    })),
    isComplete: Arr.every(others, (statement) => held.get(statement) !== undefined)
  }
})

/**
 * How many statements each relation left out.
 *
 * @internal
 */
export const countLeftOut = (
  statements: ReadonlyArray<{ readonly relation: Reviews.Relation | null }>
): Reviews.LeftOut => {
  const count = (relation: Reviews.Relation) => Arr.filter(statements, (each) => each.relation === relation).length

  return {
    holder: count("holder"),
    pastHolder: count("past-holder"),
    wallet: count("wallet"),
    paymentAddress: count("payment-address")
  }
}
