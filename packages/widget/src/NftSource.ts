/**
 * Where the widget gets the NFTs a visitor can choose from.
 *
 * **When to use**
 *
 * - `contracts` for chosen collections whose contract can list what an account holds. It needs no key.
 * - `alchemy` or `openSea` for any NFT, and for collections that cannot list themselves. Each needs an API key.
 * - `awakened` for any NFT without a key on your side, and with pictures the pack can always be drawn from. It needs a server that runs
 *   the kit's Worker.
 * - `fromPromise` for an API of your own.
 *
 * **Gotchas**
 *
 * A source and its filters decide what the widget shows. They protect nothing: a holder can awaken any NFT somewhere else.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Awakened from "@awakened-fun/sdk/Awakened"
import type * as Effect from "effect/Effect"
import type * as Inspectable from "effect/Inspectable"
import type * as Pipeable from "effect/Pipeable"
import type { Address } from "viem"

import { alchemy as makeAlchemy } from "./internal/nftSource/alchemy.ts"
import { awakened as makeAwakened } from "./internal/nftSource/awakened.ts"
import { contracts as makeContracts } from "./internal/nftSource/contracts.ts"
import { list as listFrom, read as readFrom } from "./internal/nftSource/list.ts"
import { openSea as makeOpenSea } from "./internal/nftSource/openSea.ts"
import * as internal from "./internal/nftSource/source.ts"
import { run } from "./internal/run.ts"
import type * as NftSourceError from "./NftSourceError.ts"
import type * as OwnedNft from "./OwnedNft.ts"

const TypeId = "~@awakened-fun/widget/NftSource" as const

/**
 * A source of NFTs. Make one with `contracts`, `alchemy`, `openSea`, `awakened`, `fromPromise` or `make`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface NftSource extends Pipeable.Pipeable, Inspectable.Inspectable {
  readonly [TypeId]: typeof TypeId
  /** Names the source in its errors. */
  readonly id: string
  /** The chains it can list, or `undefined` for any. */
  readonly chains: ReadonlyArray<number> | undefined
}

/**
 * Types of a source.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace NftSource {
  /**
   * What a source is asked: one page of the NFTs an account holds on one chain.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Query {
    readonly owner: Address
    readonly chainId: number
    /** The only contracts to look in, or `undefined` for all. */
    readonly collections: ReadonlyArray<Address> | undefined
    /** The `cursor` of the page before, or `undefined` for the first one. */
    readonly cursor: string | undefined
  }

  /**
   * What a source gets besides its query.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Context {
    /** The SDK's client, for a source that reads the chain. */
    readonly awakened: Awakened.Awakened
  }

  /**
   * One page, as a source answers it.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Page {
    readonly items: ReadonlyArray<OwnedNft.Encoded>
    /** Comes back as the next query's `cursor`. Leave it out on the last page. */
    readonly cursor?: string | null | undefined
  }

  /**
   * A source whose `list` returns an Effect, for `make`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Adapter {
    readonly id: string
    /**
     * The chains it can list.
     *
     * @default any
     */
    readonly chains?: ReadonlyArray<number> | undefined
    readonly list: (query: Query, context: Context) => Effect.Effect<Page, NftSourceError.NftSourceError>
  }

  /**
   * A source whose `list` returns a promise, for `fromPromise`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface PromiseAdapter {
    readonly id: string
    /**
     * The chains it can list.
     *
     * @default any
     */
    readonly chains?: ReadonlyArray<number> | undefined
    /** `signal` aborts when nobody waits for the answer any more. */
    readonly list: (query: Query, context: Context & { readonly signal: AbortSignal }) => Promise<Page>
  }

  /**
   * How a provider is reached: with your key, or through a proxy of yours that adds it.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Provider =
    | {
      /** Whoever opens the page can read it. Limit it to your website in the provider's settings. */
      readonly apiKey: string
      readonly url?: undefined
    }
    | {
      /** Your proxy, such as `/api/nfts`. */
      readonly url: string
      readonly apiKey?: undefined
    }
}

/**
 * Checks whether a value is a source of NFTs.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isNftSource: (u: unknown) => u is NftSource = internal.isNftSource

/**
 * Makes a source from a function that returns an Effect.
 *
 * **Example** (A source with a fixed list)
 *
 * ```ts import.meta.vitest
 * import { NftSource } from "@awakened-fun/widget"
 * import { Effect } from "effect"
 *
 * const source = NftSource.make({
 *   id: "fixed",
 *   list: ({ chainId }) =>
 *     Effect.succeed({ items: [{ chainId, address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d", tokenId: "2222" }] })
 * })
 *
 * source.id // => "fixed"
 * ```
 *
 * @see fromPromise
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make: (adapter: NftSource.Adapter) => NftSource = internal.make

/**
 * Makes a source from an async function, such as one that asks your own API.
 *
 * **Details**
 *
 * - It is asked for one chain at a time. The widget applies the site's filters to the answer again, so a source may ignore them.
 * - Only `chainId`, `address` and `tokenId` are required. For an NFT without a picture and without a `tokenUri`, the widget reads
 *   the NFT's own metadata.
 * - An answer of another shape fails with `RESPONSE_INVALID`, which names the field.
 * - A rejection with an `NftSourceError` keeps it. Any other one becomes `SOURCE_UNAVAILABLE`.
 *
 * **Example** (An API of your own)
 *
 * ```ts
 * import { NftSource } from "@awakened-fun/widget"
 *
 * const source = NftSource.fromPromise({
 *   id: "my-api",
 *   chains: [1, 8453],
 *   list: async ({ chainId, cursor = "", owner }, { signal }) => {
 *     const query = new URLSearchParams({ chainId: `${chainId}`, cursor, owner })
 *     const response = await fetch(`https://example.com/nfts?${query}`, { signal })
 *
 *     return await response.json()
 *   }
 * })
 * ```
 *
 * @see make
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const fromPromise: (adapter: NftSource.PromiseAdapter) => NftSource = internal.fromPromise

/**
 * Asks each collection's contract what the account holds. It needs no key, and no server but the client's RPC.
 *
 * **Details**
 *
 * - It calls `tokenOfOwnerByIndex` of ERC-721's enumerable extension. Bored Apes, Pudgy Penguins, Azuki and Doodles have it.
 * - Many newer collections do not, such as Moonbirds and Lil Pudgys. They fail with `COLLECTION_NOT_LISTABLE`, also for an account
 *   that holds none, so you see it before your visitors do.
 * - Without `collections` it fails with `COLLECTIONS_REQUIRED`.
 * - Names and pictures come from the NFT's own metadata, and stay `null` when its server does not let other websites read them.
 *
 * **Gotchas**
 *
 * - Set a gateway of your own with `gateways.ipfs` of `Awakened.make`. The default one is free and shared: it takes about 45 files at
 *   once, then about one a second. A name or picture that does not arrive in 4 seconds stays `null`.
 * - It makes about two RPC requests per NFT. viem's `http(url, { batch: true })` sends them together.
 *
 * **Example** (With your own RPC and IPFS gateway)
 *
 * ```ts
 * import { Awakened } from "@awakened-fun/sdk"
 * import { http } from "viem"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({
 *   chain: mainnet,
 *   transports: { [mainnet.id]: http("https://rpc.example.com", { batch: true }) },
 *   gateways: { ipfs: "https://ipfs.example.com" }
 * })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const contracts: () => NftSource = makeContracts

/**
 * Lists any NFT with Alchemy's NFT API, on Ethereum, Base, Robinhood Chain and Sepolia.
 *
 * **Details**
 *
 * With `url`, it asks `<url>/<network>/getNFTsForOwner?…`, where the network is `eth-mainnet`, `base-mainnet`,
 * `robinhood-mainnet` or `eth-sepolia`. Your proxy sends that on to
 * `https://<network>.g.alchemy.com/nft/v3/<key>/getNFTsForOwner?…`.
 *
 * **Example** (With a key, and with a proxy)
 *
 * ```ts import.meta.vitest
 * import { NftSource } from "@awakened-fun/widget"
 *
 * NftSource.alchemy({ apiKey: "your-key" }).chains // => [1, 8453, 4663, 11155111]
 * NftSource.alchemy({ url: "/api/nfts" }).id // => "alchemy"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const alchemy: (options: NftSource.Provider) => NftSource = makeAlchemy

/**
 * Lists any NFT with OpenSea's API, on Ethereum, Base and Robinhood Chain.
 *
 * **Details**
 *
 * - With `url`, it asks `<url>/api/v2/chain/…`. Your proxy sends that on to `https://api.opensea.io/api/v2/chain/…` with the key
 *   in the `x-api-key` header.
 * - OpenSea filters by one collection per request, so many `collections` take many requests. Alchemy takes 45 at once.
 * - NFTs that OpenSea hides from a profile are left out.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const openSea: (options: NftSource.Provider) => NftSource = makeOpenSea

/**
 * Lists any NFT with the kit's own Worker (`apps/worker`), on Ethereum, Base and Robinhood Chain.
 *
 * **Details**
 *
 * - It asks Alchemy and OpenSea with the keys on that server, so the page has none.
 * - A picture whose server lets no other website read it comes through the Worker, so the pack is drawn from it all the same.
 * - An NFT that was just revealed shows its new picture before Alchemy and OpenSea do.
 *
 * **Gotchas**
 *
 * - The widget works without it. Nothing asks this server unless you choose this source.
 * - What Alchemy takes for spam never arrives, so `includeSpam` cannot bring it back.
 *
 * **Example** (Your Worker)
 *
 * ```ts import.meta.vitest
 * import { NftSource } from "@awakened-fun/widget"
 *
 * NftSource.awakened({ url: "https://nfts.example.com" }).chains // => [1, 8453, 4663]
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const awakened: (options: {
  /** Where the Worker is, such as `https://nfts.example.com`. */
  readonly url: string
}) => NftSource = makeAwakened

/**
 * Types of `NftSource.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `NftSource.list` looks for.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The account that holds the NFTs. */
    readonly owner: Address
    /**
     * Where to look.
     *
     * @default contracts()
     */
    readonly source?: NftSource | undefined
    /**
     * The only collections to show.
     *
     * @default any
     */
    readonly collections?: ReadonlyArray<{ readonly chainId: number; readonly address: Address }> | undefined
    /**
     * The chains to look on.
     *
     * @default the chains of `collections`, or every chain that the client and the source both have. Testnets only when the client's
     * own chain is one
     */
    readonly chains?: ReadonlyArray<number> | undefined
    /**
     * Keeps an NFT when it returns `true`. It runs after everything else, so it can read the name and the traits.
     *
     * @default every NFT
     */
    readonly filter?: ((nft: OwnedNft.OwnedNft) => boolean) | undefined
    /**
     * Shows what the source takes for spam too.
     *
     * @default false
     */
    readonly includeSpam?: boolean | undefined
    /** The `cursor` of the page before, or of a failure, to go on from there. */
    readonly cursor?: string | undefined
  }

  /**
   * Options for `NftSource.list`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the search: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * A chain that could not be read, while others could.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Failure {
    readonly chainId: number
    readonly error: NftSourceError.NftSourceError
    /** Pass it as `cursor` to try only this chain again, from where it stopped. */
    readonly cursor: string
  }

  /**
   * One page of an account's NFTs.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Page {
    readonly items: ReadonlyArray<OwnedNft.OwnedNft>
    /** Pass it as `cursor` for the next page. `null` on the last page. */
    readonly cursor: string | null
    /** The chains that could not be read. Empty when all could. */
    readonly failures: ReadonlyArray<Failure>
  }

  /**
   * What `NftSource.list` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = NftSourceError.NftSourceError
}

/**
 * Lists the NFTs an account holds and a site allows, for a picker.
 *
 * **Details**
 *
 * - It reads every chain at the same time. One that fails is in `failures`, and the others still show. It rejects only when all fail.
 * - It leaves out what `collections`, `chains` and `filter` do not allow, spam and doubles.
 * - The links in `image` load as they are: an `ipfs://` one goes through the client's gateway. `originalUrl` keeps the NFT's own.
 *
 * **Gotchas**
 *
 * - A page can be empty while `cursor` is not `null`, when a strict filter drops many NFTs in a row. Ask for the next page then.
 * - An NFT whose metadata could not be read has no name and no traits. A `filter` that needs them drops it.
 *
 * **Example** (The Bored Apes of a visitor)
 *
 * ```ts
 * import { NftSource } from "@awakened-fun/widget"
 *
 * const { items } = await NftSource.list(awakened, {
 *   owner,
 *   collections: [{ chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D" }]
 * })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const list = (awakened: Awakened.Awakened, options: list.Options): Promise<list.Page> =>
  run(listFrom(awakened, options), options)

/**
 * Types of `NftSource.read`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace read {
  /**
   * What `NftSource.read` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nfts: ReadonlyArray<
      Pick<OwnedNft.OwnedNft, "address" | "chainId" | "tokenId"> & {
        /**
         * The token standard.
         *
         * @default what the contract says it is (ERC-165)
         */
        readonly standard?: OwnedNft.OwnedNft["standard"] | undefined
      }
    >
  }

  /**
   * Options for `NftSource.read`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }
}

/**
 * Reads what NFTs say of themselves now: the name, the picture and the traits behind the link their contract gives.
 *
 * **When to use**
 *
 * Use when the page knows only the ID of an NFT, and right after a reveal, while Alchemy and OpenSea still show the placeholder.
 *
 * **Details**
 *
 * - It needs no key. Each NFT takes a few reads of the chain and one file, over the client's gateways when it is on IPFS or Arweave.
 * - The answers are in the order of `nfts`. One that could not be read has no name and no picture.
 *
 * **Gotchas**
 *
 * It does not look at who holds them: `amount` is always 1.
 *
 * **Example** (The NFT of a page)
 *
 * ```ts
 * import { NftSource } from "@awakened-fun/widget"
 *
 * const [nft] = await NftSource.read(awakened, {
 *   nfts: [{ chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n }]
 * })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const read = (awakened: Awakened.Awakened, options: read.Options): Promise<ReadonlyArray<OwnedNft.OwnedNft>> =>
  run(readFrom(awakened, options), options)
