import { Awakened, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, encodeFunctionData, parseAbi, zeroAddress } from "viem"

import { moreTokenIds, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, other, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const [second, third, fourth, fifth] = moreTokenIds
const abi = parseAbi([
  "function approve(address to, uint256 value)",
  "function setApprovalForAll(address operator, bool approved)"
])
const approve = (to: Address, by: Address, value: bigint) => ({
  to,
  data: encodeFunctionData({ abi, functionName: "approve", args: [by, value] })
})
const operator = (address: Address, approved: boolean) => ({
  to: ape.address,
  data: encodeFunctionData({ abi, functionName: "setApprovalForAll", args: [address, approved] })
})

const withNft = Effect.gen(function*() {
  const setup = yield* withWallet({ atomic: true })
  yield* holdNft(setup.account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(setup.layer))
  const allow = (...calls: ReadonlyArray<ReturnType<typeof approve>>) =>
    Write.send(NftWallet.send({ nft, calls })).pipe(Effect.provide(setup.layer))

  return { ...setup, address, allow }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.getExposure", (it) => {
  it.effect("lists what others may still take, once each, and not what was taken back or used", () =>
    Effect.gen(function*() {
      const { address, allow, layer, token } = yield* withNft
      const exposure = NftWallet.getExposure({ nft }).pipe(Effect.provide(layer))
      const before = yield* exposure
      yield* holdNft(address, { ...ape, tokenId: second })
      yield* holdNft(address, { ...ape, tokenId: third })
      yield* holdNft(address, { ...ape, tokenId: fourth })
      yield* holdNft(address, { ...ape, tokenId: fifth })

      yield* allow(
        approve(token, spender, 1n),
        approve(token, spender, 5n),
        approve(token, other.address, 7n),
        approve(ape.address, spender, second),
        approve(ape.address, spender, third),
        approve(ape.address, spender, fourth),
        approve(ape.address, spender, fifth),
        operator(spender, true),
        operator(other.address, true)
      )
      yield* allow(
        approve(token, other.address, 0n),
        approve(ape.address, zeroAddress, fifth),
        operator(other.address, false)
      )
      // One ape is approved for somebody else now, and another one leaves the wallet.
      yield* allow(approve(ape.address, other.address, third))
      yield* holdNft(spender, { ...ape, tokenId: fourth })

      assert.deepStrictEqual(before, { allowances: [], nfts: [], operators: [], isComplete: true })
      assert.deepStrictEqual(yield* exposure, {
        allowances: [{ token, spender, amount: 5n }],
        nfts: [
          { address: ape.address, tokenId: second, spender },
          { address: ape.address, tokenId: third, spender: other.address }
        ],
        operators: [{ collection: ape.address, operator: spender }],
        isComplete: true
      })
    }))

  it.effect("reads a history the RPC serves in parts, and says when it does not serve all of it", () =>
    Effect.gen(function*() {
      const { allow, ethereum, options, token } = yield* withNft
      yield* allow(approve(token, spender, 1n))
      const oldest = yield* ethereum.use((client) => client.getBlockNumber())
      yield* allow(approve(token, other.address, 2n))
      const refusing = (refuses: (range: { readonly from: number; readonly to: number }) => boolean) =>
        Awakened.layer({
          ...options,
          transports: nodeBehind(ethereum, ({ method, params }) => {
            const [query] = params ?? []
            if (method === "eth_getLogs" && refuses({ from: Number(query.fromBlock), to: Number(query.toBlock) })) {
              throw Object.assign(new Error("block range is not allowed"), { code: -32600 })
            }
          })
        })

      const amounts = Effect.map(
        NftWallet.getExposure({ nft }),
        ({ allowances, isComplete }) => ({ amounts: allowances.map(({ amount }) => amount), isComplete })
      )
      const inParts = yield* amounts.pipe(Effect.provide(refusing(({ from, to }) => to > from)))
      const pruned = yield* amounts.pipe(Effect.provide(refusing(({ from }) => from <= Number(oldest))))

      const sinceCreated = yield* amounts.pipe(Effect.provide(refusing(({ from }) => from < Number(oldest) - 1)))

      const nothing = yield* Effect.flip(amounts).pipe(Effect.provide(refusing(() => true)))
      const unused = yield* NftWallet.getExposure({ nft: { ...nft, tokenId: third } }).pipe(
        Effect.provide(refusing(() => true))
      )

      assert.deepStrictEqual(inParts, { amounts: [1n, 2n], isComplete: true })
      assert.deepStrictEqual(pruned, { amounts: [2n], isComplete: false })
      // The wallet was created in the block before its first approval, and has no history before that.
      assert.deepStrictEqual(sinceCreated, { amounts: [1n, 2n], isComplete: true })
      assert.strictEqual(nothing.code, "LOG_RANGE_TOO_LARGE")
      // Nobody created that wallet, so there is no history to read.
      assert.isTrue(unused.isComplete)
    }))
})
