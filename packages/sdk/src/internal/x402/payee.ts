import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { type Address, isAddressEqual, maxUint256, zeroAddress } from "viem"

import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as X402 from "../../X402.ts"
import { identityRegistryAbi } from "../abis.ts"
import { readBinding } from "../agent/confirm.ts"
import { loadFile } from "../agentFile/load.ts"
import { isEndpointUrl } from "../endpoints/endpoints.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"
import { type ChainContext, chainContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { currentBlock } from "../rpc/block.ts"
import { readContract, readContractOrUndefined } from "../rpc/readContract.ts"
import { brokenRule, hasContractCode, isDeclared, isSamePayee, originOf, orNotRead } from "./delegation.ts"

const decodeIdentity = Schema.decodeUnknownOption(Schema.Struct({
  registry: Schema.String,
  agentId: Schema.String.pipe(
    Schema.refine((text): text is string => /^\d{1,78}$/u.test(text) && BigInt(text) <= maxUint256)
  ),
  delegation: Schema.optional(Schema.Unknown)
}))

interface Named {
  readonly agent: X402.Agent
  readonly delegation: unknown
}

// The agent a server names, if it is in a registry the SDK knows. A registry of the server's own could say anything.
const namedAgent = (
  { deployments }: Awakened.Awakened,
  { extra }: X402.Requirements,
  expected: X402.Agent | undefined
): Named | undefined => {
  const named = Option.getOrUndefined(decodeIdentity(extra?.["erc8004"]))
  const chainId = Number(named?.registry.split(":")[1])
  const registry = deployments[chainId]?.contracts.identityRegistry
  const agent = named !== undefined && registry !== undefined
      && isSamePayee(named.registry.replace(/^eip155:\d+:/u, ""), registry)
      && named.registry.startsWith("eip155:")
    ? { chainId, agentId: BigInt(named.agentId) }
    : undefined
  if (expected === undefined) return agent && { agent, delegation: named?.delegation ?? null }

  const isExpected = agent?.chainId === expected.chainId && agent.agentId === expected.agentId

  return { agent: expected, delegation: isExpected ? named?.delegation ?? null : null }
}

// Whether the payment address belongs to who has the NFT now, or `null` when the agent has no single NFT holder.
const readIsHolder = Effect.fnUntraced(function*(context: ChainContext, agentId: bigint, agentWallet: Address) {
  const binding = yield* readBinding(context, agentId)
  if (binding === undefined) return null

  const nftContext = { ...context, nft: binding.nft }
  const { holder } = yield* readToken(nftContext, binding.standard)
  if (holder === null) return null

  return isAddressEqual(agentWallet, holder)
    || isAddressEqual(agentWallet, walletAddress(nftContext, { nft: binding.nft }))
})

const evm = /^eip155:\d+$/u

/** @internal */
export const isVerified = ({ outcome }: X402.PayeeCheck): boolean =>
  outcome === "verified-wallet" || outcome === "verified-delegation"

/**
 * `X402.verifyPayee` for a checked URL. It never fails: a failed read is the outcome `not-read`.
 *
 * @internal
 */
export const checkPayee = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  { agent: expected, requirements, url }: X402.verifyPayee.Parameters
): Effect.fn.Return<X402.PayeeCheck> {
  const named = namedAgent(awakened, requirements, expected)
  const seen: {
    blockNumber: bigint | null
    agentWallet: Address | null
    notes: ReadonlyArray<"payee-not-declared">
  } = { blockNumber: null, agentWallet: null, notes: [] }
  const answer = (outcome: X402.PayeeOutcome, more?: Partial<X402.PayeeCheck>): X402.PayeeCheck => ({
    outcome,
    agent: named?.agent ?? null,
    network: requirements.network,
    payTo: requirements.payTo,
    ...seen,
    delegationRule: null,
    notRead: null,
    isHolder: null,
    ...more
  })
  if (named === undefined) return answer("no-identity")

  const { agent: { agentId, chainId }, delegation } = named
  const { network, payTo } = requirements

  return yield* Effect.gen(function*() {
    const { contracts, reader: latest } = yield* Effect.fromResult(chainContext(awakened, chainId, {})).pipe(
      orNotRead("registry")
    )
    const blockNumber = yield* currentBlock(latest).pipe(orNotRead("registry"))
    const reader = { ...latest, blockNumber }
    const context = { contracts, reader }
    seen.blockNumber = blockNumber
    const address = contracts.identityRegistry
    const ask = { address, abi: identityRegistryAbi, args: [agentId] } as const
    // A contract that is not there answers nothing, which says nothing about the agent.
    const owner = yield* readContractOrUndefined(reader, { ...ask, functionName: "ownerOf" }).pipe(
      orNotRead("registry")
    )
    if (owner === undefined) return answer("no-identity")

    const [wallet, fileUrl] = yield* Effect.all([
      readContract(reader, { ...ask, functionName: "getAgentWallet" }),
      readContract(reader, { ...ask, functionName: "tokenURI" })
    ], { concurrency: "unbounded" }).pipe(orNotRead("registry"))
    const agentWallet = wallet === zeroAddress ? null : wallet
    seen.agentWallet = agentWallet
    const file: AgentFile.AgentFile = fileUrl.trim() === ""
      ? {}
      : yield* loadFile(awakened, fileUrl, {}).pipe(orNotRead("registration-file"))
    const declared = isDeclared(file, requirements)
    if (declared === false) seen.notes = ["payee-not-declared"]

    const origin = originOf(url)
    if (origin === undefined || !(file.services ?? []).some(({ endpoint }) => originOf(endpoint) === origin)) {
      return answer("endpoint-unlisted")
    }
    const isRegistryChain = network === `eip155:${chainId}`
    if (agentWallet === null) {
      return answer(isRegistryChain && isSamePayee(payTo, owner) ? "owner-only" : "no-agent-wallet")
    }

    const isHolder = readIsHolder(context, agentId, agentWallet).pipe(orNotRead("registry"))
    // A key has the same address on every EVM chain. A contract does not have to.
    if (
      isSamePayee(payTo, agentWallet)
      && (isRegistryChain ||
        (evm.test(network) && !(yield* hasContractCode(reader, agentWallet).pipe(orNotRead("code")))))
    ) {
      return answer("verified-wallet", { isHolder: yield* isHolder })
    }
    if (delegation === null) return answer("mismatch")

    const delegationRule = yield* brokenRule(delegation, {
      reader,
      registry: address,
      agentId,
      agentWallet,
      requirements,
      origin,
      isDeclared: declared
    })

    return delegationRule === null
      ? answer("verified-delegation", { isHolder: yield* isHolder })
      : answer("invalid-delegation", { delegationRule })
  }).pipe(
    Effect.catchTag("NotRead", ({ read }) => Effect.succeed(answer("not-read", { notRead: read })))
  )
})

/** @internal */
export const verifyPayee = Effect.fn("X402.verifyPayee")(function*(
  awakened: Awakened.Awakened,
  options: X402.verifyPayee.Parameters
): Effect.fn.Return<X402.PayeeCheck, X402.verifyPayee.ErrorType> {
  const { url } = options
  if (isEndpointUrl(url, true)) return yield* checkPayee(awakened, options)

  return yield* invalidArgument("url", url, "it is no https: URL", { operation: "X402.verifyPayee" })
})
