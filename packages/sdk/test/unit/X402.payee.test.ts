import { AgentFile, type X402 as PromiseX402 } from "@awakened-fun/sdk"
import { Awakened, X402 } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import {
  type Address,
  custom,
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  encodeFunctionResult,
  type Hex,
  numberToHex,
  parseAbi
} from "viem"
import { robinhood } from "viem/chains"

// ERC-8478's own test vectors, unchanged (`assets/erc-8478/vectors.json`, CC0).
import standard from "./vectors/erc-8478.json" with { type: "json" }

const registryAbi = parseAbi([
  "function ownerOf(uint256 agentId) view returns (address)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function getAgentWallet(uint256 agentId) view returns (address)",
  "function bindingOf(uint256 agentId) view returns ((uint8 standard, address boundAddress, uint256 tokenId))",
  "event MetadataSet(uint256 indexed agentId, string indexed indexedMetadataKey, string metadataKey, bytes metadataValue)"
])
const { identity } = standard
const seller = "https://seller.example/api/paid"
const registry = `eip155:4663:${identity.registry}`

interface World {
  readonly t: number
  readonly requirement: { readonly network: string; readonly payTo: string; readonly asset: string }
  readonly delegation?: unknown
  readonly registration: unknown
  readonly agentWallet?: string | undefined
  readonly agentWalletCode: string
  readonly walletEvent?: { readonly block: number; readonly value: string } | undefined
  /** A request this node does not answer. */
  readonly broken?: string | undefined
}

const reverted = Object.assign(new Error("execution reverted"), { code: 3, data: "0x" })

// Robinhood Chain as a vector describes it: one agent in the registry, and nothing else.
const nodeOf = (world: World) => {
  const agentWallet = (world.agentWallet ?? standard.agentWallet) as Address
  const event = world.walletEvent ?? { block: standard.walletSetAt, value: agentWallet }
  const answers: Readonly<Record<string, string>> = {
    ownerOf: standard.owner,
    getAgentWallet: agentWallet,
    tokenURI: AgentFile.toDataUrl(world.registration as AgentFile.AgentFile)
  }

  return custom({
    request: async ({ method, params }: { readonly method: string; readonly params?: any }) => {
      if (method === world.broken) throw new Error("the node is down")
      if (method === "eth_getBlockByNumber") {
        return { number: numberToHex(BigInt(standard.block)), timestamp: "0x1", transactions: [] }
      }
      if (method === "eth_getCode") return world.agentWalletCode
      if (method === "eth_getLogs") {
        const [{ fromBlock, toBlock }] = params

        return event.block < Number(fromBlock) || event.block > Number(toBlock) ? [] : [{
          address: identity.registry,
          blockNumber: numberToHex(event.block),
          logIndex: "0x0",
          transactionIndex: "0x0",
          blockHash: `0x${"11".repeat(32)}`,
          transactionHash: `0x${"22".repeat(32)}`,
          removed: false,
          topics: encodeEventTopics({
            abi: registryAbi,
            eventName: "MetadataSet",
            args: { agentId: BigInt(identity.agentId), indexedMetadataKey: "agentWallet" }
          }),
          data: encodeAbiParameters([{ type: "string" }, { type: "bytes" }], ["agentWallet", event.value as Hex])
        }]
      }
      const { args: [agentId], functionName } = decodeFunctionData({ abi: registryAbi, data: params[0].data })
      const answer = answers[functionName]
      if (answer === undefined || agentId !== BigInt(identity.agentId)) throw reverted

      return encodeFunctionResult({ abi: registryAbi, functionName, result: answer } as never)
    }
  }, { retryCount: 0 })
}

const requirementsOf = (
  { delegation = null, requirement: { asset, network, payTo } }: World,
  named: object = {}
): PromiseX402.Requirements => ({
  scheme: "exact",
  network,
  payTo,
  asset,
  amount: "50000",
  maxTimeoutSeconds: 60,
  extra: { erc8004: { registry, agentId: identity.agentId, delegation, ...named } }
})

const checkIn = (world: World, options?: Partial<PromiseX402.verifyPayee.Parameters>) =>
  Effect.gen(function*() {
    yield* TestClock.setTime(world.t * 1000)

    return yield* X402.verifyPayee({ requirements: requirementsOf(world), url: seller, ...options })
  }).pipe(Effect.provide(
    Awakened.layer({
      chain: robinhood,
      transports: { [robinhood.id]: nodeOf(world) },
      batch: { multicall: false }
    })
  ))

describe("X402.verifyPayee", () => {
  it.effect.each(standard.vectors)("follows ERC-8478: $name", (vector) =>
    Effect.gen(function*() {
      const { expect, requirement } = vector

      const { blockNumber, delegationRule, notRead, notes, outcome } = yield* checkIn(vector, {
        url: requirement.resource
      })

      assert.deepStrictEqual<unknown>(
        { outcome, delegationRule, notes, notRead, blockNumber },
        { notRead: null, ...expect, blockNumber: 1_000_000n }
      )
    }))

  // The first vector's delegation is valid, so each change breaks one rule.
  const [valid] = standard.vectors
  const { delegation } = valid!
  const { message, signature } = delegation!

  it.effect.each([
    { rule: "identity", change: { agentId: "1" } },
    { rule: "identity", change: { chainId: "8453" } },
    { rule: "identity", change: { nonce: "0x12" } },
    { rule: "agent-wallet", change: { agentWallet: standard.owner } },
    { rule: "wallet-set-at", change: { walletSetAt: "1000001" } },
    { rule: "wallet-set-at", change: { walletSetAt: "999501" } },
    { rule: "window", change: { validAfter: "1794960061" } },
    { rule: "window", change: { validUntil: "1794960060" } },
    { rule: "network", change: { network: "eip155:1" } },
    { rule: "asset", change: { asset: standard.owner } },
    { rule: "origin", change: { origin: "https://evil.example" } },
    { rule: "signature", change: { nonce: `0x${"22".repeat(32)}` } }
  ])("refuses a delegation with a wrong $rule", ({ change, rule }) =>
    Effect.gen(function*() {
      const world = { ...valid!, delegation: { message: { ...message, ...change }, signature } }

      const { delegationRule, outcome } = yield* checkIn(world)

      assert.deepStrictEqual([outcome, delegationRule], ["invalid-delegation", rule])
    }))

  it.effect.each([
    { broken: "eth_getBlockByNumber", part: "registry" },
    { broken: "eth_call", part: "registry" },
    { broken: "eth_getLogs", part: "wallet-event" },
    { broken: "eth_getCode", part: "code" }
  ])("says that it does not know when $broken fails", ({ broken, part }) =>
    Effect.gen(function*() {
      const { notRead, outcome } = yield* checkIn({ ...valid!, broken })

      assert.deepStrictEqual([outcome, notRead], ["not-read", part])
    }))

  it.effect("knows no agent when the server names none, one that does not exist, or a registry of its own", () =>
    Effect.gen(function*() {
      const world = valid!
      const outcomes = yield* Effect.forEach(
        [
          requirementsOf(world, { registry: undefined }),
          requirementsOf(world, { agentId: "1" }),
          requirementsOf(world, { agentId: "9".repeat(78) }),
          requirementsOf(world, { registry: `eip155:4663:${standard.owner}` })
        ],
        (requirements) => Effect.map(checkIn(world, { requirements }), ({ outcome }) => outcome)
      )

      assert.deepStrictEqual(outcomes, ["no-identity", "no-identity", "no-identity", "no-identity"])
    }))

  // An owner's address can be somebody else's on another chain.
  it.effect("names the owner only on the registry's own chain", () =>
    Effect.gen(function*() {
      const { requirement } = valid!
      const world = {
        ...valid!,
        agentWallet: "0x0000000000000000000000000000000000000000",
        requirement: { ...requirement, payTo: standard.owner, network: "eip155:8453" }
      }

      const { outcome } = yield* checkIn(world)

      assert.strictEqual(outcome, "no-agent-wallet")
    }))

  it.effect("checks the agent the app means to pay, whatever the server names", () =>
    Effect.gen(function*() {
      const world = valid!
      const agent = { chainId: 4663, agentId: BigInt(identity.agentId) }

      const same = yield* checkIn(world, { agent })
      const other = yield* checkIn(world, { agent, requirements: requirementsOf(world, { agentId: "1" }) })

      assert.deepStrictEqual([same.outcome, same.agent], ["verified-delegation", agent])
      // The delegation came with another agent's name.
      assert.deepStrictEqual([other.outcome, other.agent], ["mismatch", agent])
    }))
})
