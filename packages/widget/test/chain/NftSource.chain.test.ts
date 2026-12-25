import { Awakened } from "@awakened-fun/sdk"
import { NftSource, type NftSourceError, OwnedNft } from "@awakened-fun/widget"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse } from "msw"

import { holdNft, local } from "../../../sdk/test/chain/clients.test-utils.ts"
import { server, useServer } from "../../../sdk/test/chain/x402.test-utils.ts"
import { kitty, moreTokenIds, nft as ape, wrappedName } from "../../../sdk/test/devnet/agentContracts.ts"
import { Local } from "../../../sdk/test/devnet/index.ts"

const apes = { chainId: 1, address: ape.address } as const
const metadata = "https://ipfs.example.com/ipfs/QmeSjSinHpPnmXmspMjwiXyN6zS4E9zccariGR3jxcaWtq"

DevnetTest.layer(Local, { isolate: true })("NftSource on a chain", (it) => {
  useServer()

  it.effect("lists the Bored Apes an account holds, with the pictures from the client's IPFS gateway", () =>
    Effect.gen(function*() {
      const { account, options } = yield* local
      const awakened = Awakened.make({ ...options, gateways: { ipfs: "https://ipfs.example.com" } })
      const [lost] = moreTokenIds
      yield* holdNft(account.address)
      yield* holdNft(account.address, { address: ape.address, tokenId: lost })
      server.use(
        http.get(
          `${metadata}/2222`,
          () => HttpResponse.json({ image: "ipfs://QmApe2222", attributes: [{ trait_type: "Fur", value: "Brown" }] })
        ),
        http.get(`${metadata}/${lost}`, () => new HttpResponse("gone", { status: 404 }))
      )

      const { cursor, items } = yield* Effect.promise(() =>
        NftSource.list(awakened, { owner: account.address, collections: [apes] })
      )

      assert.deepStrictEqual(
        items.map(({ collection, image, standard, tokenId, traits }) => ({
          tokenId,
          standard,
          collection: collection.name,
          url: image.url,
          originalUrl: image.originalUrl,
          traits
        })),
        [
          {
            tokenId: 2222n,
            standard: "erc721",
            collection: "BoredApeYachtClub",
            url: "https://ipfs.example.com/ipfs/QmApe2222",
            originalUrl: "ipfs://QmApe2222",
            traits: [{ name: "Fur", value: "Brown" }]
          },
          // An NFT whose metadata is gone can still be awakened.
          {
            tokenId: lost,
            standard: "erc721",
            collection: "BoredApeYachtClub",
            url: null,
            originalUrl: null,
            traits: []
          }
        ]
      )
      assert.isNull(cursor)
    }))

  it.effect("says which collection cannot list, also to an account that holds none of it", () =>
    Effect.gen(function*() {
      const { account, options } = yield* local
      const collections = [apes, { chainId: 1, address: kitty.address }]

      const error = yield* Effect.flip(Effect.tryPromise({
        try: () => NftSource.list(Awakened.make(options), { owner: account.address, collections }),
        catch: (error) => error as NftSourceError.NftSourceError
      }))

      assert.deepStrictEqual([error.code, error.detail], ["COLLECTION_NOT_LISTABLE", kitty.address])
    }))

  it.effect("reads the metadata of an ERC-1155 token that a source knows only the ID of", () =>
    Effect.gen(function*() {
      const { account, options } = yield* local
      const urls: Array<string> = []
      server.use(
        http.get("https://metadata.ens.domains/*", ({ request }) => {
          urls.push(request.url)

          return HttpResponse.json({ name: "a wrapped name", image: "https://example.com/name.svg" })
        })
      )
      const source = NftSource.fromPromise({
        id: "test",
        list: ({ chainId }) => Promise.resolve({ items: [{ chainId, ...wrappedName }] })
      })

      const { items } = yield* Effect.promise(() =>
        NftSource.list(Awakened.make(options), { owner: account.address, source, chains: [1] })
      )

      assert.deepStrictEqual(
        items.map(({ image, name, standard }) => [name, standard, image.url]),
        [["a wrapped name", "erc1155", "https://example.com/name.svg"]]
      )
      assert.deepStrictEqual(urls, [
        "https://metadata.ens.domains/mainnet/0xD4416b13d2b3a9aBae7AcD5D6C2BbDBE25686401/0xa085219726523586d551ab09875b9784b47a72934245eba84f71d962b0c8d7f6"
      ])
    }))

  it.effect("shows an NFT as it is after the reveal, when the source is behind", () =>
    Effect.gen(function*() {
      const { account, options } = yield* local
      const awakened = Awakened.make({ ...options, gateways: { ipfs: "https://ipfs.example.com" } })
      const [other] = moreTokenIds
      server.use(
        http.get(`${metadata}/2222`, () => HttpResponse.json({ name: "Momo", image: "ipfs://QmApe2222" })),
        http.get(`${metadata}/${other}`, () => new HttpResponse("gone", { status: 404 }))
      )
      const placeholder = {
        ...apes,
        name: "Unrevealed Ape",
        image: { url: "https://example.com/egg.png" },
        tokenUri: "https://gateway.example.com/ipfs/QmOld/hidden.json"
      }
      const source = NftSource.fromPromise({
        id: "test",
        list: () => Promise.resolve({ items: [ape.tokenId, other].map((tokenId) => ({ ...placeholder, tokenId })) })
      })

      const { items } = yield* Effect.promise(() =>
        NftSource.list(awakened, { owner: account.address, source, chains: [1] })
      )

      assert.deepStrictEqual(
        items.map((nft) => [nft.name, nft.image.url, OwnedNft.isUnrevealed(nft)]),
        [
          ["Momo", "https://ipfs.example.com/ipfs/QmApe2222", false],
          // Its new file cannot be loaded, so what the source knew stays.
          ["Unrevealed Ape", "https://example.com/egg.png", true]
        ]
      )
    }))
})
