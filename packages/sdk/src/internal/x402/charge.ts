import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { bytesToHex, isAddressEqual } from "viem"

import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as InputError from "../../InputError.ts"
import * as PaymentError from "../../PaymentError.ts"
import type * as X402 from "../../X402.ts"
import { agentRegistryOf } from "../agentFile/agentFile.ts"
import { isEndpointUrl } from "../endpoints/endpoints.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { requireAgent } from "../identity/find.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { walletAddress } from "../nftWallet/address.ts"
import { readPaymentAddress } from "../payments/get.ts"
import { currentBlock, firstBlock } from "../rpc/block.ts"
import { readerOn } from "../rpc/reader.ts"
import { hasContractCode, maxWindow, readWalletEvent, typedDataOf } from "./delegation.ts"
import { toHeader } from "./message.ts"
import { requireAmount } from "./pay.ts"
import { accountPayer, nftWalletPayer } from "./payer.ts"
import { readDomain } from "./token.ts"

const defaultTimeout = 60

const requirePaymentAddress = Effect.fnUntraced(function*(context: NftContext, given: bigint | undefined) {
  const { agentId } = yield* requireAgent(context, given)
  const address = yield* readPaymentAddress(context, agentId)
  if (address !== null) return { agentId, address }

  return yield* new PaymentError.PaymentError({
    reason: new PaymentError.NoPaymentAddress({}),
    ...context.reader.context
  })
})

/** @internal */
export const requirePayment = Effect.fn("X402.requirePayment")(function*(
  awakened: Awakened.Awakened,
  options: X402.requirePayment.Parameters
): Effect.fn.Return<X402.Charge, X402.requirePayment.ErrorType> {
  const operation = "X402.requirePayment"
  const { delegation = null, description, maxTimeoutSeconds = defaultTimeout, mimeType, nft, price, url } = options
  const { amount, chainId = awakened.chain.id, token } = price
  const reader = yield* readerOn(awakened, chainId, { operation })
  const { context } = reader
  yield* requireAmount("price", price, context)
  yield* requireAddress("payTo", options.payTo, context)
  if (!isEndpointUrl(url, true)) return yield* invalidArgument("url", url, "it is no https: URL", context)
  if (!(Number.isSafeInteger(maxTimeoutSeconds) && maxTimeoutSeconds > 0)) {
    return yield* invalidArgument("maxTimeoutSeconds", maxTimeoutSeconds, "it is a whole number of seconds", context)
  }

  const agent = nft === undefined ? undefined : yield* Effect.gen(function*() {
    const nftReads = yield* nftContext(awakened, nft, { operation })
    const { chainId: nftChainId } = nftReads.nft
    const { address, agentId } = yield* requirePaymentAddress(nftReads, options.agentId)
    // A key has the same address on every chain. At a contract's address, another chain has nothing or somebody else.
    const isElsewhere = options.payTo === undefined && chainId !== nftChainId
    if (isElsewhere && (yield* hasContractCode(nftReads.reader, address))) {
      return yield* invalidArgument(
        "payTo",
        undefined,
        `the agent is paid at ${address}, a contract on chain ${nftChainId}: give an address you control on ${chainId}`,
        context
      )
    }

    return {
      address,
      named: {
        registry: agentRegistryOf(nftChainId, nftReads.contracts.identityRegistry),
        agentId: `${agentId}`,
        delegation
      }
    }
  })
  const payTo = options.payTo ?? agent?.address
  if (payTo === undefined) {
    return yield* invalidArgument("payTo", payTo, "give it, or an `nft` whose agent sells", context)
  }
  const { name, version } = yield* readDomain(reader, token)

  const required: X402.PaymentRequired = {
    x402Version: 2,
    resource: {
      url,
      ...(description === undefined ? {} : { description }),
      ...(mimeType === undefined ? {} : { mimeType })
    },
    accepts: [{
      scheme: "exact",
      network: `eip155:${chainId}`,
      amount: `${amount}`,
      asset: token,
      payTo,
      maxTimeoutSeconds,
      extra: { name, version, ...(agent === undefined ? {} : { erc8004: agent.named }) }
    }]
  }

  return { header: toHeader(required), required }
})

/** @internal */
export const delegatePayee = Effect.fn("X402.delegatePayee")(function*(
  awakened: Awakened.Awakened,
  options: X402.delegatePayee.Parameters
): Effect.fn.Return<X402.Delegation, X402.delegatePayee.ErrorType> {
  const { account, expires, payTo, token, url } = options
  const context = yield* nftContext(awakened, options.nft, { operation: "X402.delegatePayee" })
  const { contracts, nft, reader } = context
  const invalid = (argument: string, input: unknown, detail: string) =>
    Effect.fail(invalidArgument(argument, input, detail, reader.context))
  yield* requireAddress("payTo", payTo, reader.context)
  yield* requireAddress("token", token, reader.context)
  if (!isEndpointUrl(url)) return yield* invalid("url", url, "it is no https: URL")
  const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
  const validUntil = Math.floor(expires.getTime() / 1000)
  if (!(validUntil > now && validUntil <= now + maxWindow)) {
    return yield* invalid("expires", expires, "it is in the future, and at most 90 days away")
  }

  const { address: agentWallet, agentId } = yield* requirePaymentAddress(context, options.agentId)
  const { standard } = yield* readToken(context)
  const isNftWallet = standard === "erc721"
    && isAddressEqual(agentWallet, walletAddress(context, { nft }))
  const payer = isNftWallet
    ? yield* nftWalletPayer(awakened, context, account)
    : yield* accountPayer(reader, account)
  if (!isAddressEqual(payer.address, agentWallet)) {
    return yield* invalid("account", payer.address, `the agent's payment address signs this: ${agentWallet}`)
  }

  const toBlock = yield* currentBlock(reader)
  const event = yield* readWalletEvent(reader, contracts.identityRegistry, agentId, {
    fromBlock: firstBlock(reader, toBlock),
    toBlock
  })
  if (event?.wallet === undefined || !isAddressEqual(event.wallet, agentWallet)) {
    return yield* new PaymentError.PaymentError({
      reason: new PaymentError.NoPaymentAddress({ detail: "the registry does not say when it was set" }),
      ...reader.context
    })
  }

  const message: X402.Delegation["message"] = {
    chainId: `${nft.chainId}`,
    registry: contracts.identityRegistry,
    agentId: `${agentId}`,
    agentWallet,
    walletSetAt: `${event.block}`,
    network: `eip155:${options.chainId ?? nft.chainId}`,
    payTo,
    asset: token,
    origin: new URL(url).origin,
    // A payer's clock can be behind.
    validAfter: `${Math.max(now - 60, validUntil - maxWindow)}`,
    validUntil: `${validUntil}`,
    nonce: bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  }

  return { message, signature: yield* payer.sign(typedDataOf(message)) }
})

/** @internal */
export const toService = (
  { payees = [], url }: X402.toService.Options
): Result.Result<AgentFile.Service, InputError.InputError> => {
  if (!isEndpointUrl(url)) {
    return Result.fail(invalidArgument("url", url, "it is no https: URL", { operation: "X402.toService" }))
  }

  return Result.succeed({
    name: "x402",
    endpoint: url,
    // An empty list would say that nobody may be paid.
    ...(payees.length === 0 ? {} : {
      payees: payees.map(({ chainId, delegation, payTo }) => ({
        network: `eip155:${chainId}`,
        payTo,
        ...(delegation === undefined ? {} : { delegation })
      }))
    })
  })
}
