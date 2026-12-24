import { AgentFile, type AwakenedError, Deployments } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import * as Sale from "@awakened-fun/sdk/effect/Sale"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse } from "msw"
import { type Address, custom, encodeFunctionData, erc20Abi, http as rpc } from "viem"
import { namehash } from "viem/ens"

import {
  agentAbi,
  ensAbi,
  ensName,
  moreTokenIds,
  newestAgentId,
  nft as ape,
  usdc,
  wrappedName
} from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { giveUsdc, holdNft, mistyped, nodeBehind, spender, withWallet } from "./clients.test-utils.ts"
import { server, useServer } from "./x402.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const inside = { address: ape.address, tokenId: moreTokenIds[0] } as const
const fileUrl = "https://seller.example/agent.json"
const mcp = "https://seller.example/mcp"
const ether = 10n ** 18n

const codesOf = ({ warnings }: Sale.Report) => warnings.map(({ code }) => code)
const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The SDK refuses a second agent. Another app may not.
const registerAgain = Write.fromCalls({
  calls: [{
    to: Deployments.ethereum.contracts.adapter,
    data: encodeFunctionData({
      abi: agentAbi,
      functionName: "register",
      args: [0, ape.address, ape.tokenId, fileUrl]
    })
  }]
})

const serveFile = (respond: () => HttpResponse<any>) => server.use(http.get(fileUrl, respond))

// The name's owner says that it belongs to the agent.
const confirmName = Effect.fnUntraced(function*(agentId: bigint) {
  const { ethereum } = yield* withWallet()
  const { name, owner, resolver } = ensName
  const key = `agent-registration[0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432][${agentId}]`
  yield* ethereum.setBalance({ address: owner, value: ether })
  yield* ethereum.use((client) => client.impersonateAccount({ address: owner }))
  yield* ethereum.send({
    account: owner,
    to: resolver,
    data: encodeFunctionData({ abi: ensAbi, functionName: "setText", args: [namehash(name), key, "1"] })
  })
})

const withApe = Effect.gen(function*() {
  const setup = yield* withWallet({ atomic: true })
  yield* holdNft(setup.account.address)
  const address: Address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(setup.layer))

  return { ...setup, address }
})

useServer()

DevnetTest.layer(Local, { isolate: true })("Sale.getReport", (it) => {
  it.effect("says what comes with the NFT, what stays with the seller, and warns about each risk", () =>
    Effect.gen(function*() {
      const { account, address, ethereum, layer } = yield* withApe
      const [older, newer] = [newestAgentId + 1n, newestAgentId + 2n]
      serveFile(() =>
        HttpResponse.json({
          ...AgentFile.make({ name: "Momo", description: "", image: "", ensName: ensName.name }),
          services: [{ name: "MCP", endpoint: mcp }, { name: "ENS", endpoint: ensName.name }]
        })
      )

      const { report, until } = yield* Effect.gen(function*() {
        yield* Write.send(Identity.register({ nft, fileUrl }))
        yield* Write.send(registerAgain)
        yield* Write.send(Payments.set({ nft, agentId: older, to: account.address }))
        yield* Write.send(NftWallet.send({
          nft,
          calls: [{
            to: usdc,
            data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, 7n] })
          }]
        }))
        yield* confirmName(newer)
        yield* ethereum.setBalance({ address, value: ether })
        yield* giveUsdc(address, 500_000_000n)
        yield* holdNft(address, inside)
        const { value: { until } } = yield* Write.send(NftWallet.lock({ nft, days: 7 }))
        const report = yield* Sale.getReport({
          nft,
          tokens: [usdc, ethereum.tokens.USDC.address],
          nfts: [inside, { ...inside, tokenId: moreTokenIds[1] }]
        })

        return { report, until }
      }).pipe(Effect.provide(layer))

      const { blockNumber, warnings: _, ...rest } = report
      assert.strictEqual(blockNumber, yield* ethereum.use((client) => client.getBlockNumber()))
      assert.deepStrictEqual(rest, {
        nft,
        holder: account.address,
        agentIds: [newer, older],
        comesWith: { native: ether, tokens: [{ token: usdc, amount: 500_000_000n }], nfts: [inside] },
        wallet: {
          address,
          lockedUntil: until,
          exposure: {
            allowances: [{ token: usdc, spender, amount: 7n }],
            nfts: [],
            operators: [],
            isComplete: true
          }
        },
        staysWithSeller: {
          paymentAddresses: [account.address],
          fileUrl,
          endpoints: { mcp },
          ensName: ensName.name
        }
      })
      assert.deepStrictEqual(codesOf(report), [
        "WALLET_NOT_FULLY_LOCKED",
        "ALLOWANCES_OPEN",
        "LOCKED_AFTER_SALE",
        "PAYMENT_ADDRESS_STAYS",
        "FILE_HOSTED_BY_SELLER",
        "NAME_BELONGS_TO_ISSUER",
        "SECOND_AGENT"
      ])
    }))

  it.effect("warns about nothing when nothing stays, and about a wallet the seller can still empty", () =>
    Effect.gen(function*() {
      const { address, layer } = yield* withApe

      yield* Effect.gen(function*() {
        const plain = yield* Sale.getReport({ nft })
        const file = AgentFile.toDataUrl(AgentFile.make({ name: "Momo", description: "", image: "" }))
        yield* Write.send([
          Identity.register({ nft, fileUrl: file }),
          NftWallet.create({ nft }),
          Payments.set({ nft })
        ])
        const clean = yield* Sale.getReport({ nft, tokens: [usdc] })
        yield* giveUsdc(address, 1n)
        const filled = yield* Sale.getReport({ nft, tokens: [usdc] })

        assert.deepStrictEqual([plain.agentIds, plain.warnings, clean.warnings], [[], [], []])
        assert.deepStrictEqual(clean.staysWithSeller, {
          paymentAddresses: [],
          fileUrl: null,
          endpoints: {},
          ensName: null
        })
        assert.deepStrictEqual(codesOf(filled), ["WALLET_NOT_LOCKED"])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("reads everything at one block, whatever the seller does meanwhile", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer, options } = yield* withApe
      yield* ethereum.setBalance({ address, value: ether })
      const empty = Write.send(NftWallet.send({ nft, to: spender, value: ether })).pipe(Effect.provide(layer))
      const node = rpc(ethereum.rpcUrl)({ chain: ethereum.chain })
      const run = Effect.runPromiseWith(yield* Effect.context())
      let isFirst = true
      const transport = custom({
        request: async (request) => {
          const answer = await node.request(request)
          if (isFirst && request.method === "eth_getBlockByNumber") {
            isFirst = false
            await run(empty)
          }

          return answer
        }
      })

      const report = Sale.getReport({ nft }).pipe(
        Effect.provide(Awakened.layer({ ...options, transports: { ...options.transports, 1: transport } }))
      )
      const [during, after] = [yield* report, yield* report]

      assert.deepStrictEqual([during.comesWith.native, after.comesWith.native], [ether, 0n])
    }))

  it.effect("keeps the rest when the seller's server is down or the RPC hides old events, and says so", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options } = yield* withApe
      serveFile(() => new HttpResponse(null, { status: 500 }))

      const { report, second } = yield* Effect.gen(function*() {
        yield* Write.send(Identity.register({ nft, fileUrl }))
        const report = yield* Sale.getReport({ nft })
        const second = { ...nft, tokenId: moreTokenIds[1] }
        yield* Write.send(NftWallet.create({ nft: second }))

        return { report, second }
      }).pipe(Effect.provide(layer))
      // The wallet is older than the only block this RPC has events of.
      yield* ethereum.use((client) => client.mine({ blocks: 1 }))
      const newest = yield* ethereum.use((client) => client.getBlockNumber())
      const pruned = yield* Sale.getReport({ nft: second }).pipe(
        Effect.provide(Awakened.layer({
          ...options,
          transports: nodeBehind(ethereum, ({ method, params }) => {
            if (method === "eth_getLogs" && BigInt(params[0].fromBlock) < newest) {
              throw Object.assign(new Error("block range is not allowed"), { code: -32600 })
            }
          })
        }))
      )

      assert.deepStrictEqual(codesOf(report), ["FILE_HOSTED_BY_SELLER", "NOT_COMPLETE"])
      assert.deepStrictEqual(codesOf(pruned), ["NOT_COMPLETE"])
      assert.deepStrictEqual([report.agentIds, report.staysWithSeller.fileUrl], [[newestAgentId + 1n], fileUrl])
    }))

  it.effect("refuses a token many people can hold, and addresses that are none", () =>
    Effect.gen(function*() {
      const { layer } = yield* withApe

      const codes = yield* Effect.all([
        code(Sale.getReport({ nft: { chainId: 1, ...wrappedName } })),
        code(Sale.getReport({ nft, tokens: [mistyped] })),
        code(Sale.getReport({ nft, nfts: [{ address: mistyped, tokenId: 1n }] })),
        code(Sale.getReport({ nft, fromBlock: -1n }))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["NO_SINGLE_OWNER", "INVALID_ARGUMENT", "INVALID_ARGUMENT", "INVALID_ARGUMENT"])
    }))
})
