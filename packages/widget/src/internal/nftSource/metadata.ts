import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Base64 from "effect/encoding/Base64"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import type { Address } from "viem"
import { readContract } from "viem/actions"

import * as OwnedNft from "../../OwnedNft.ts"
import { clientOf, nftAbi, read, supports } from "./reader.ts"
import { Text, traitsOf } from "./strangers.ts"

// The whole list waits for the slowest server, so this covers the retries too.
const timeout = 4000

// A public IPFS gateway takes some 45 files at once and then about one a second.
const tooManyRequests = 429
const busySchedule = Schedule.exponential("1 second").pipe(Schedule.jittered)

// `image_url` is what some collections write instead of `image`.
const Metadata = Schema.fromJsonString(
  Schema.Struct({
    name: Text,
    description: Text,
    image: Text,
    image_url: Text,
    attributes: Schema.optional(Schema.Unknown)
  })
)
const decode = Schema.decodeUnknownOption(Metadata)
const decodeNft = Schema.decodeUnknownOption(OwnedNft.OwnedNft)

/**
 * The link a page can load: `ipfs://` and `ar://` go through the client's gateways.
 *
 * @internal
 */
export const toLoadable = (url: string, gateways: Awakened.Awakened.Config["gateways"]): string =>
  url.replace(/^ipfs:\/\/(?:ipfs\/)?/iu, `${gateways.ipfs}/ipfs/`).replace(/^ar:\/\//iu, `${gateways.arweave}/`)

// `fetch` would end a plain data URL at a `#`, as in the colours of an SVG.
const inlineText = (url: string): Option.Option<string> => {
  const match = /^data:([^,]*),(.*)$/isu.exec(url)
  if (match === null) return Option.none()

  const [, parameters = "", body = ""] = match
  if (/;base64$/iu.test(parameters)) return Result.getSuccess(Base64.decodeString(body))

  return Option.some(Result.getOrElse(Result.try(() => decodeURIComponent(body)), () => body))
}

const load = ({ config }: Awakened.Awakened, tokenUri: string): Effect.Effect<Option.Option<string>> => {
  if (/^data:/iu.test(tokenUri)) return Effect.succeed(inlineText(tokenUri))
  const url = toLoadable(tokenUri, config.gateways)
  if (!/^https:/iu.test(url)) return Effect.succeed(Option.none())

  return Effect.tryPromise((signal) =>
    config.fetch(url, { headers: { accept: "application/json" }, signal })
      .then(async (response) => ({ ok: response.ok, status: response.status, text: await response.text() }))
  ).pipe(
    Effect.flatMap(({ ok, status, text }) => ok ? Effect.succeed(text) : Effect.fail(status)),
    Effect.retry({ schedule: busySchedule, while: (error) => error === tooManyRequests }),
    Effect.timeout(timeout),
    Effect.option
  )
}

const erc721 = "0x80ac58cd"
const erc1155 = "0xd9b67a26"

const readOr = <A>(call: () => Promise<A>): Effect.Effect<A | null> => Effect.orElseSucceed(read(call), () => null)

const readCollection = (client: Awakened.ViemClient, address: Address) =>
  Effect.all({
    name: readOr(() => readContract(client, { address, abi: nftAbi, functionName: "name" })),
    symbol: readOr(() => readContract(client, { address, abi: nftAbi, functionName: "symbol" })),
    isErc721: Effect.orElseSucceed(supports(client, address, erc721), () => false),
    isErc1155: Effect.orElseSucceed(supports(client, address, erc1155), () => false)
  }, { concurrency: "unbounded" })

type Collection = Effect.Success<ReturnType<typeof readCollection>>

const standardOf = ({ standard }: OwnedNft.OwnedNft, { isErc1155, isErc721 }: Collection) =>
  standard ?? (isErc721 ? "erc721" : isErc1155 ? "erc1155" : null)

const readTokenUri = Effect.fnUntraced(function*(
  client: Awakened.ViemClient,
  { address, tokenId }: OwnedNft.OwnedNft,
  standard: OwnedNft.OwnedNft["standard"]
) {
  const template = yield* readOr(() =>
    readContract(client, {
      address,
      abi: nftAbi,
      functionName: standard === "erc1155" ? "uri" : "tokenURI",
      args: [tokenId]
    })
  )

  // ERC-1155 gives one link for all tokens, with a place for the ID.
  return template?.replaceAll("{id}", tokenId.toString(16).padStart(64, "0")) ?? null
})

const readMetadata = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  client: Awakened.ViemClient,
  nft: OwnedNft.OwnedNft,
  contract: Collection
) {
  const { collection, image } = nft
  const standard = standardOf(nft, contract)
  const tokenUri = yield* readTokenUri(client, nft, standard)
  const metadata = Option.getOrUndefined(
    Option.flatMap(tokenUri === null ? Option.none() : yield* load(awakened, tokenUri), (text) => decode(text))
  )
  const picture = metadata?.image ?? metadata?.image_url ?? null
  const traits = traitsOf(metadata?.attributes)

  return Option.getOrElse(
    decodeNft({
      ...nft,
      standard,
      tokenUri,
      name: nft.name ?? metadata?.name,
      description: nft.description ?? metadata?.description,
      image: { ...image, url: picture, originalUrl: image.originalUrl ?? picture },
      traits: nft.traits.length > 0 ? nft.traits : traits,
      collection: {
        ...collection,
        name: collection.name ?? contract.name,
        symbol: collection.symbol ?? contract.symbol
      }
    }),
    () => nft
  )
})

// A source that gave a token URI has read what is behind it, so reading it again would only be slower.
const isBare = ({ image, tokenUri }: OwnedNft.OwnedNft) =>
  tokenUri === null && image.url === null && image.originalUrl === null

const ipfsPathOf = (link: string): string | undefined =>
  /^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)(.+)$/iu.exec(link)?.[1]

// What is on IPFS never changes. Any other link can lead to something new.
const isUnchanged = (before: string | null, now: string | null) =>
  now === null || (before !== null && ipfsPathOf(now) !== undefined && ipfsPathOf(before) === ipfsPathOf(now))

/** Reads an NFT again that a source shows as not revealed. Sources can be days behind, and the agent's file would keep the old picture. */
const readAgain = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  client: Awakened.ViemClient,
  nft: OwnedNft.OwnedNft,
  contract: Collection
) {
  if (isUnchanged(nft.tokenUri, yield* readTokenUri(client, nft, standardOf(nft, contract)))) return nft
  const image = { url: null, thumbnailUrl: null, originalUrl: null, contentType: null }
  const now = yield* readMetadata(
    awakened,
    client,
    { ...nft, name: null, description: null, image, traits: [] },
    contract
  )

  return now.name === null && now.image.url === null ? nft : now
})

/**
 * Reads the names and pictures of the NFTs a source knows only the ID of, and of those that may have been revealed since it looked. One
 * whose metadata cannot be read stays as it is.
 *
 * @internal
 */
export const complete = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  chainId: number,
  nfts: ReadonlyArray<OwnedNft.OwnedNft>
): Effect.fn.Return<ReadonlyArray<OwnedNft.OwnedNft>> {
  const unsure = Arr.filter(nfts, (nft) => isBare(nft) || OwnedNft.isUnrevealed(nft))
  const client = clientOf(awakened, chainId)
  if (unsure.length === 0 || client === undefined) return nfts

  const addresses = Arr.dedupe(Arr.map(unsure, ({ address }) => address))
  const contracts = new Map(
    yield* Effect.forEach(
      addresses,
      (address) => Effect.map(readCollection(client, address), (contract) => [address, contract] as const),
      { concurrency: "unbounded" }
    )
  )

  return yield* Effect.forEach(nfts, (nft) => {
    const contract = contracts.get(nft.address)

    if (contract === undefined) return Effect.succeed(nft)
    if (isBare(nft)) return readMetadata(awakened, client, nft, contract)

    return OwnedNft.isUnrevealed(nft) ? readAgain(awakened, client, nft, contract) : Effect.succeed(nft)
  }, { concurrency: 20 })
})
