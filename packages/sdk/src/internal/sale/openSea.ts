import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as Str from "effect/String"
import { type Address, getAddress, type Hex, isAddress, isAddressEqual, isHex } from "viem"

import * as Deployments from "../../Deployments.ts"
import type * as EffectSale from "../../effect/Sale.ts"
import type * as Nft from "../../Nft.ts"
import type * as OpenSea from "../../OpenSea.ts"
import type * as Sale from "../../Sale.ts"
import type * as SaleError from "../../SaleError.ts"
import { run } from "../run.ts"
import { openSeaConduits } from "./conduit.ts"
import { marketFailed } from "./market.ts"
import { type HttpConfig, RequestFailure, send } from "./openSeaHttp.ts"

const publicUrl = "https://api.opensea.io"

// The same contract on every chain.
const { seaport } = Deployments.ethereum.contracts

// OpenSea names chains instead of numbering them.
const chainNames: Readonly<Record<number, string>> = { 1: "ethereum", 8453: "base", 4663: "robinhood" }

interface Chain {
  readonly name: string
  readonly conduitKey: Hex
}

const chainOf = (chainId: number): Chain | undefined => {
  const [name, conduitKey] = [chainNames[chainId], openSeaConduits[chainId]]

  return name === undefined || conduitKey === undefined ? undefined : { name, conduitKey }
}

const Party = Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text, { strict: false })))
const Bytes = Schema.String.pipe(Schema.refine((text): text is Hex => isHex(text)))
// Most are decimal. The salt is hexadecimal in some answers.
const Uint = Schema.String.check(Schema.isPattern(/^(\d{1,78}|0x[\da-f]{1,64})$/iu))
const item = {
  itemType: Schema.Number,
  token: Party,
  identifierOrCriteria: Uint,
  startAmount: Uint,
  endAmount: Uint
}
const Parameters = Schema.Struct({
  offerer: Party,
  zone: Party,
  offer: Schema.Array(Schema.Struct(item)),
  consideration: Schema.Array(Schema.Struct({ ...item, recipient: Party })),
  orderType: Schema.Number,
  startTime: Uint,
  endTime: Uint,
  zoneHash: Bytes,
  salt: Uint,
  conduitKey: Bytes,
  counter: Uint
})

const decodeCollection = Schema.decodeUnknownResult(
  Schema.Struct({
    collection: Schema.String,
    fees: Schema.Array(Schema.Struct({ fee: Schema.Number, recipient: Party, required: Schema.Boolean })),
    required_zone: Schema.optional(Schema.NullOr(Party))
  })
)
const decodeListing = Schema.decodeUnknownResult(
  Schema.Struct({ protocol_address: Party, protocol_data: Schema.Struct({ parameters: Parameters }) })
)
const decodeFulfilment = Schema.decodeUnknownResult(
  Schema.Struct({
    fulfillment_data: Schema.Struct({
      orders: Schema.NonEmptyArray(Schema.Struct({ signature: Bytes })),
      transaction: Schema.Struct({
        input_data: Schema.Struct({ advancedOrder: Schema.optional(Schema.Struct({ extraData: Bytes })) })
      })
    })
  })
)

const itemOf = (
  { endAmount, identifierOrCriteria, itemType, startAmount, token }: typeof Parameters.Type["offer"][0]
) => ({
  itemType,
  token: getAddress(token),
  identifierOrCriteria: BigInt(identifierOrCriteria),
  startAmount: BigInt(startAmount),
  endAmount: BigInt(endAmount)
})

const orderOf = (parameters: typeof Parameters.Type): Sale.Order => ({
  offerer: getAddress(parameters.offerer),
  zone: getAddress(parameters.zone),
  offer: Arr.map(parameters.offer, itemOf),
  consideration: Arr.map(
    parameters.consideration,
    (part) => ({ ...itemOf(part), recipient: getAddress(part.recipient) })
  ),
  orderType: parameters.orderType,
  startTime: BigInt(parameters.startTime),
  endTime: BigInt(parameters.endTime),
  zoneHash: parameters.zoneHash,
  salt: BigInt(parameters.salt),
  conduitKey: parameters.conduitKey,
  counter: BigInt(parameters.counter)
})

/** @internal */
export const make = (options: OpenSea.Options): EffectSale.Orders<SaleError.SaleError> => {
  const { apiKey, creatorFees = false, headers, retryCount = 2, timeout = 15_000 } = options
  const config: HttpConfig = {
    apiKey,
    baseUrl: Str.replace(/\/+$/u, "")(options.url ?? publicUrl),
    headers,
    // Called late, so a `fetch` patched after this still counts.
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    timeout,
    retryCount
  }

  const onChain = <A>(
    method: keyof Sale.Orders,
    chainId: number,
    use: (chain: Chain) => Effect.Effect<A, RequestFailure>
  ): Effect.Effect<A, SaleError.SaleError> => {
    const chain = chainOf(chainId)

    return Effect.mapError(
      chain === undefined ? new RequestFailure({ detail: `it does not serve chain ${chainId}` }) : use(chain),
      ({ cause, detail, status }) =>
        marketFailed(method, { cause, detail, status }, { operation: `OpenSea.${method}`, chainId })
    )
  }

  const collectionOf = (chain: Chain, { address, tokenId }: Nft.Nft) =>
    send(
      config,
      { path: `/api/v2/chain/${chain.name}/contract/${address}/nfts/${tokenId}/collection` },
      decodeCollection
    )

  return {
    getTerms: ({ nft }) =>
      onChain("getTerms", nft.chainId, (chain) =>
        Effect.map(collectionOf(chain, nft), ({ fees, required_zone }) => ({
          // A fee is a percentage there.
          fees: Arr.map(
            Arr.filter(fees, ({ required }) => required || creatorFees),
            ({ fee, recipient }) => ({ recipient: getAddress(recipient), basisPoints: Math.round(fee * 100) })
          ),
          conduitKey: chain.conduitKey,
          zone: required_zone ?? undefined
        }))),
    find: (nft) =>
      onChain("find", nft.chainId, (chain) =>
        collectionOf(chain, nft).pipe(
          Effect.flatMap(({ collection }) =>
            send(config, {
              path: `/api/v2/listings/collection/${
                encodeURIComponent(collection)
              }/nfts/${nft.tokenId}/best?contract_address=${nft.address}`
            }, decodeListing)
          ),
          // An order for another Seaport is worth nothing on this one.
          Effect.map(({ protocol_address, protocol_data: { parameters } }) =>
            isAddressEqual(protocol_address, seaport) ? orderOf(parameters) : null
          ),
          Effect.catchIf(({ isNotFound }) => isNotFound === true, () => Effect.succeed(null))
        )),
    publish: ({ listing: { nft: { chainId }, order }, signature }) =>
      onChain("publish", chainId, ({ name }) =>
        send(config, {
          path: `/api/v2/orders/${name}/seaport/listings`,
          body: {
            parameters: { ...order, totalOriginalConsiderationItems: order.consideration.length },
            protocol_address: seaport,
            signature
          },
          isOnce: true
        }, () => Result.void)),
    getSignature: ({ buyer, listing: { hash, nft: { chainId } } }) =>
      onChain("getSignature", chainId, ({ name }) =>
        Effect.map(
          send(config, {
            path: "/api/v2/listings/fulfillment_data",
            body: { listing: { hash, chain: name, protocol_address: seaport }, fulfiller: { address: buyer } }
          }, decodeFulfilment),
          ({ fulfillment_data: { orders: [order], transaction } }) => ({
            signature: order.signature,
            extraData: transaction.input_data.advancedOrder?.extraData
          })
        ))
  }
}

/**
 * The market for the Promise API.
 *
 * @internal
 */
export const makePromise = (options: OpenSea.Options): Sale.Orders => {
  const orders = make(options)

  return {
    getTerms: (request, { signal }) => run(orders.getTerms(request), { signal }),
    find: (nft, { signal }) => run(orders.find(nft), { signal }),
    publish: (listing, { signal }) => run(orders.publish(listing), { signal }),
    getSignature: (request, { signal }) => run(orders.getSignature(request), { signal })
  }
}
