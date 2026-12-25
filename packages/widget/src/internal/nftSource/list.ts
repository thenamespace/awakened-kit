import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { type Address, getAddress } from "viem"

import type * as NftSource from "../../NftSource.ts"
import * as NftSourceError from "../../NftSourceError.ts"
import * as OwnedNft from "../../OwnedNft.ts"
import { idOf } from "../look/look.ts"
import { contracts } from "./contracts.ts"
import { complete, toLoadable } from "./metadata.ts"
import { clientOf } from "./reader.ts"
import { ask } from "./source.ts"

// A strict filter can drop page after page. This many are read before the caller gets what there is.
const maxPages = 10

// Where each chain goes on: its ID and the source's cursor there.
const Cursor = Schema.fromJsonString(Schema.Array(Schema.Tuple([Schema.Int, Schema.NullOr(Schema.String)])))
const decodeNft = Schema.decodeUnknownSync(OwnedNft.OwnedNft)
const decodeCursor = Schema.decodeUnknownOption(Cursor)
type Position = readonly [chainId: number, cursor: string | null]

const cursorOf = (positions: ReadonlyArray<Position>): string => JSON.stringify(positions)

const defaultChains = (awakened: Awakened.Awakened, source: NftSource.NftSource): ReadonlyArray<number> => {
  const isTestnet = (chainId: number) => awakened.deployments[chainId]?.isTestnet === true
  const isClientTestnet = isTestnet(awakened.chain.id)

  return Arr.filter(
    Arr.map(Object.keys(awakened.deployments), Number),
    (chainId) =>
      isTestnet(chainId) === isClientTestnet && (source.chains?.includes(chainId) ?? true)
      && clientOf(awakened, chainId) !== undefined
  )
}

const withLoadableImage = (
  nft: OwnedNft.OwnedNft,
  gateways: Awakened.Awakened.Config["gateways"]
): OwnedNft.OwnedNft => {
  const { originalUrl, thumbnailUrl, url } = nft.image
  const loadable = (link: string | null) => link === null ? null : toLoadable(link, gateways)

  return { ...nft, image: { ...nft.image, url: loadable(url ?? originalUrl), thumbnailUrl: loadable(thumbnailUrl) } }
}

/** @internal */
export const read = Effect.fn("NftSource.read")(function*(
  awakened: Awakened.Awakened,
  { nfts }: NftSource.read.Parameters
): Effect.fn.Return<ReadonlyArray<OwnedNft.OwnedNft>> {
  const bare = Arr.map(
    nfts,
    ({ address, chainId, standard, tokenId }) => decodeNft({ chainId, address, tokenId, standard })
  )
  const answers = yield* Effect.forEach(
    Arr.dedupe(Arr.map(bare, ({ chainId }) => chainId)),
    (chainId) => complete(awakened, chainId, Arr.filter(bare, (nft) => nft.chainId === chainId)),
    { concurrency: "unbounded" }
  )
  const known = new Map(Arr.map(Arr.flatten(answers), (nft) => [idOf(nft), nft]))

  return Arr.map(bare, (nft) => withLoadableImage(known.get(idOf(nft)) ?? nft, awakened.config.gateways))
})

const isSame = (a: OwnedNft.OwnedNft, b: OwnedNft.OwnedNft): boolean =>
  a.address === b.address && a.tokenId === b.tokenId

/** @internal */
export const list = Effect.fn("NftSource.list")(function*(
  awakened: Awakened.Awakened,
  options: NftSource.list.Parameters
): Effect.fn.Return<NftSource.list.Page, NftSourceError.NftSourceError> {
  const { filter = () => true, includeSpam = false, owner, source = contracts() } = options
  const collections = options.collections?.map(({ address, chainId }) => ({ chainId, address: getAddress(address) }))
  const collectionsOn = (chainId: number): ReadonlyArray<Address> | undefined =>
    collections?.filter((collection) => collection.chainId === chainId).map(({ address }) => address)

  const readChain = Effect.fnUntraced(function*([chainId, start]: Position) {
    if (source.chains?.includes(chainId) === false) {
      return yield* new NftSourceError.NftSourceError({ code: "CHAIN_NOT_SUPPORTED", source: source.id, chainId })
    }
    const allowed = collectionsOn(chainId)
    let cursor = start
    let items: ReadonlyArray<OwnedNft.OwnedNft> = []
    for (let page = 0; page < maxPages; page++) {
      const answer = yield* ask(
        source,
        { owner, chainId, collections: allowed, cursor: cursor ?? undefined },
        { awakened }
      )
      const shown = Arr.filter(
        answer.items,
        (nft) =>
          nft.chainId === chainId && (allowed?.includes(nft.address) ?? true) && (includeSpam || nft.isSpam !== true)
      )
      const completed = yield* complete(awakened, chainId, Arr.dedupeWith(shown, isSame))
      items = Arr.filter(
        Arr.map(completed, (nft) => withLoadableImage(nft, awakened.config.gateways)),
        (nft) => filter(nft)
      )
      cursor = answer.cursor
      if (items.length > 0 || cursor === null) break
    }

    return { items, cursor }
  })

  const positions = options.cursor === undefined
    ? Arr.map(
      options.chains ?? (collections === undefined
        ? defaultChains(awakened, source)
        : Arr.dedupe(collections.map(({ chainId }) => chainId))),
      (chainId): Position => [chainId, null]
    ).filter(([chainId]) => collectionsOn(chainId)?.length !== 0)
    : Option.getOrUndefined(decodeCursor(options.cursor))
  if (positions === undefined) {
    return yield* new NftSourceError.NftSourceError({
      code: "REQUEST_REJECTED",
      source: source.id,
      detail: "`cursor` is not one that `NftSource.list` gave"
    })
  }

  if (positions.length === 0 && collections === undefined) {
    return yield* new NftSourceError.NftSourceError({
      code: "CHAIN_NOT_SUPPORTED",
      source: source.id,
      detail: "the client and the source have no chain in common"
    })
  }

  const answers = yield* Effect.forEach(
    positions,
    (position) => Effect.map(Effect.result(readChain(position)), (result) => ({ position, result })),
    { concurrency: "unbounded" }
  )
  const items: Array<OwnedNft.OwnedNft> = []
  const failures: Array<NftSource.list.Failure> = []
  const next: Array<Position> = []
  for (const { position, result } of answers) {
    const [chainId] = position
    if (Result.isFailure(result)) {
      failures.push({ chainId, error: result.failure, cursor: cursorOf([position]) })
      continue
    }
    items.push(...result.success.items)
    if (result.success.cursor !== null) next.push([chainId, result.success.cursor])
  }
  const [first] = failures
  if (first !== undefined && failures.length === answers.length) return yield* first.error

  return { items, cursor: next.length === 0 ? null : cursorOf(next), failures }
})
