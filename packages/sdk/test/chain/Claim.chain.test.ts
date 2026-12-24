import { type AwakenedError, Deployments } from "@awakened-fun/sdk"
import { Identity, Write } from "@awakened-fun/sdk/effect"
import * as Claim from "@awakened-fun/sdk/effect/Claim"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { decodeEventLog, parseAbi } from "viem"

import { nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, sent, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const fileUrl = "https://example.com/momo.json"

const claimedEvent = parseAbi([
  "struct MetadataEntry { string metadataKey; bytes metadataValue; }",
  "event CounterfactualAgentRegistered(bytes32 indexed ubid, address indexed boundAddress, uint256 indexed tokenId, uint8 standard, string agentURI, MetadataEntry[] metadata, address registeredBy)"
])

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Claim.create", (it) => {
  it.effect("claims the identity a later registration gets, and registers nothing", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)

      const { claim, identity, registered } = yield* Effect.gen(function*() {
        const claim = yield* Write.send(Claim.create({ nft, fileUrl }))
        const identity = yield* Identity.get({ nft })
        const registered = yield* Write.send(Identity.register({ nft, fileUrl }))

        return { claim, identity, registered }
      }).pipe(Effect.provide(layer))

      const [log] = claim.receipts.flatMap((receipt) => receipt.logs)
      const { args } = decodeEventLog({ abi: claimedEvent, topics: log?.topics ?? [], data: log?.data })
      assert.strictEqual(log?.address, Deployments.ethereum.contracts.adapter.toLowerCase())
      assert.deepInclude(args, { ubid: claim.value.ubid, tokenId: nft.tokenId, standard: 0, agentURI: fileUrl })
      assert.isNull(identity)
      assert.strictEqual(registered.value.ubid, claim.value.ubid)
    }))

  it.effect("refuses somebody who does not hold the NFT, before the wallet sends", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet()

      assert.strictEqual(
        yield* code(Write.send(Claim.create({ nft, fileUrl }))).pipe(Effect.provide(layer)),
        "NOT_HOLDER"
      )
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))
})
