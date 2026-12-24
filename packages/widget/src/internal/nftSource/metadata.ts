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

const readMetadata = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  client: Awakened.ViemClient,
  nft: OwnedNft.OwnedNft,
  contract: Effect.Success<ReturnType<typeof readCollection>>
) {
  const { address, collection, image, tokenId } = nft
  const standard = nft.standard ?? (contract.isErc721 ? "erc721" : contract.isErc1155 ? "erc1155" : null)
  const template = yield* readOr(() =>
    readContract(client, {
      address,
      abi: nftAbi,
      functionName: standard === "erc1155" ? "uri" : "tokenURI",
      args: [tokenId]
    })
  )
  // ERC-1155 gives one link for all tokens, with a place for the ID.
  const tokenUri = template?.replaceAll("{id}", tokenId.toString(16).padStart(64, "0")) ?? null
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

/**
 * Reads the names and pictures of the NFTs a source knows only the ID of. One whose metadata cannot be read stays as it is.
 *
 * @internal
 */
export const complete = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  chainId: number,
  nfts: ReadonlyArray<OwnedNft.OwnedNft>
): Effect.fn.Return<ReadonlyArray<OwnedNft.OwnedNft>> {
  const bare = Arr.filter(nfts, isBare)
  const client = clientOf(awakened, chainId)
  if (bare.length === 0 || client === undefined) return nfts

  const addresses = Arr.dedupe(Arr.map(bare, ({ address }) => address))
  const contracts = new Map(
    yield* Effect.forEach(
      addresses,
      (address) => Effect.map(readCollection(client, address), (contract) => [address, contract] as const),
      { concurrency: "unbounded" }
    )
  )

  return yield* Effect.forEach(nfts, (nft) => {
    const contract = contracts.get(nft.address)

    return contract === undefined || !isBare(nft)
      ? Effect.succeed(nft)
      : readMetadata(awakened, client, nft, contract)
  }, { concurrency: 20 })
})
