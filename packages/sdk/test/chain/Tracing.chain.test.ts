import { Identity, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Option, Tracer } from "effect"

import { nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape }

DevnetTest.layer(Local, { isolate: true })("tracing", (it) => {
  it.effect("names each call, the lookups in it and the writes of a send, with the NFT they are about", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)
      const spans: Array<Tracer.NativeSpan> = []
      const tracer = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          spans.push(span)

          return span
        }
      })

      yield* Effect.gen(function*() {
        yield* Identity.get({ nft })
        yield* Write.send([Identity.register({ nft, fileUrl: "" }), NftWallet.create({ nft })])
      }).pipe(Effect.provide(layer), Effect.provideService(Tracer.Tracer, tracer), Effect.withTracerEnabled(true))

      const about = `eip155:1:${nft.address}/${nft.tokenId}`
      const seen = spans.map((span) => ({
        name: span.name,
        within: Option.getOrNull(
          Option.map(span.parent, (parent) => parent._tag === "Span" ? parent.name : parent.spanId)
        ),
        nft: span.attributes.get("awakened.nft")
      }))
      assert.deepStrictEqual(seen, [
        { name: "Identity.get", within: null, nft: about },
        { name: "Indexer.getAgents", within: "Identity.get", nft: undefined },
        { name: "Write.send", within: null, nft: undefined },
        { name: "Identity.register", within: "Write.send", nft: about },
        { name: "Indexer.getAgents", within: "Identity.register", nft: undefined },
        { name: "NftWallet.create", within: "Write.send", nft: about },
        { name: "Identity.register.confirmed", within: "Write.send", nft: about }
      ])
    }))
})
