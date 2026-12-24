import * as Clock from "effect/Clock"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import {
  type Address,
  decodeEventLog,
  encodeEventTopics,
  erc1271Abi,
  hashTypedData,
  type Hex,
  isAddress,
  isHash,
  isHex,
  recoverAddress
} from "viem"
import { getCode } from "viem/actions"

import type * as AgentFile from "../../AgentFile.ts"
import type * as X402 from "../../X402.ts"
import { agentMetadataAbi } from "../abis.ts"
import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { makeScanner, scanLogs } from "../event/scan.ts"
import { probeContract } from "../rpc/readContract.ts"
import { blockOf, type Reader } from "../rpc/reader.ts"

// ERC-8478's limit: 90 days.
/** @internal */
export const maxWindow = 7_776_000

const maxLogRequests = 64
const erc1271Magic = "0x1626ba7e"

/**
 * A read the check needs failed. It is an outcome of its own, never one of the others.
 *
 * @internal
 */
export class NotRead extends Data.TaggedError("NotRead")<{ readonly read: X402.UnreadPart }> {}

/** @internal */
export const orNotRead = (read: X402.UnreadPart) => <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.mapError(effect, () => new NotRead({ read }))

const types = {
  PayeeDelegation: [
    { name: "chainId", type: "uint256" },
    { name: "registry", type: "address" },
    { name: "agentId", type: "uint256" },
    { name: "agentWallet", type: "address" },
    { name: "walletSetAt", type: "uint64" },
    { name: "network", type: "string" },
    { name: "payTo", type: "string" },
    { name: "asset", type: "string" },
    { name: "origin", type: "string" },
    { name: "validAfter", type: "uint64" },
    { name: "validUntil", type: "uint64" },
    { name: "nonce", type: "bytes32" }
  ]
} as const

/**
 * What the payment address signs, as EIP-712 data.
 *
 * @internal
 */
export const typedDataOf = (message: X402.Delegation["message"]) => {
  const { agentId, chainId, registry, validAfter, validUntil, walletSetAt } = message

  return {
    domain: { name: "x402 Payee Delegation", version: "2", chainId: Number(chainId), verifyingContract: registry },
    types,
    primaryType: "PayeeDelegation",
    message: {
      ...message,
      chainId: BigInt(chainId),
      agentId: BigInt(agentId),
      walletSetAt: BigInt(walletSetAt),
      validAfter: BigInt(validAfter),
      validUntil: BigInt(validUntil)
    }
  } as const
}

const Uint64 = Schema.String.pipe(
  Schema.refine((text): text is string => /^\d{1,20}$/u.test(text) && BigInt(text) < BigInt(2) ** BigInt(64))
)
const AddressText = Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text)))
const decode = Schema.decodeUnknownOption(Schema.Struct({
  message: Schema.Struct({
    chainId: Uint64,
    registry: AddressText,
    agentId: Schema.String.pipe(Schema.refine((text): text is string => /^\d{1,78}$/u.test(text))),
    agentWallet: AddressText,
    walletSetAt: Uint64,
    network: Schema.String,
    payTo: Schema.String,
    asset: Schema.String,
    origin: Schema.String,
    validAfter: Uint64,
    validUntil: Uint64,
    nonce: Schema.String.pipe(Schema.refine((text): text is Hex => isHash(text)))
  }),
  signature: Schema.String.pipe(Schema.refine((text): text is Hex => isHex(text)))
}))

/**
 * Whether two addresses are the same. An address of another kind of network counts letter for letter.
 *
 * @internal
 */
export const isSamePayee = (a: string, b: string): boolean =>
  a === b || (a.startsWith("0x") && a.toLowerCase() === b.toLowerCase())

/**
 * The origin of a URL, or `undefined` for text that is none.
 *
 * @internal
 */
export const originOf = (url: string): string | undefined => URL.canParse(url) ? new URL(url).origin : undefined

const isPayee = Schema.is(Schema.Struct({ network: Schema.String, payTo: Schema.String }))

/**
 * Whether the agent's file lists the payee: `undefined` when it lists none at all.
 *
 * @internal
 */
export const isDeclared = (
  { services = [] }: AgentFile.AgentFile,
  { network, payTo }: X402.Requirements
): boolean | undefined => {
  const lists = services.filter(({ name }) => name.toLowerCase() === "x402").map(({ payees }) => payees).filter(
    Array.isArray
  )

  return lists.length === 0 ? undefined : lists.flat().some(
    (payee: unknown) => isPayee(payee) && payee.network === network && isSamePayee(payee.payTo, payTo)
  )
}

/**
 * The newest event that set the agent's payment address since `fromBlock`, in the registry.
 *
 * @internal
 */
export const readWalletEvent = Effect.fnUntraced(function*(
  reader: Reader,
  registry: Address,
  agentId: bigint,
  range: { readonly fromBlock: bigint; readonly toBlock: bigint }
): Effect.fn.Return<{ readonly block: bigint; readonly wallet: Address | undefined } | undefined, ReadError> {
  const topics = encodeEventTopics({
    abi: agentMetadataAbi,
    eventName: "MetadataSet",
    args: { agentId, indexedMetadataKey: "agentWallet" }
  }) as ReadonlyArray<Hex>
  const logs = yield* scanLogs(makeScanner(reader, maxLogRequests), [{ address: [registry], topics }], range)
  const log = logs.at(-1)
  if (log === undefined) return undefined

  const { args: { metadataValue } } = decodeEventLog({ abi: agentMetadataAbi, data: log.data, topics: log.topics })
  // The address alone, or padded to 32 bytes.
  const address = metadataValue.length === 66 && metadataValue.startsWith(`0x${"0".repeat(24)}`)
    ? `0x${metadataValue.slice(26)}`
    : metadataValue

  return { block: log.blockNumber ?? BigInt(0), wallet: isAddress(address) ? address : undefined }
})

// An account that EIP-7702 points at a contract still belongs to its key.
const delegatedCode = /^0xef0100[0-9a-f]{40}$/iu

/**
 * Whether a contract is at the address, one that is not an account's own key.
 *
 * @internal
 */
export const hasContractCode = (reader: Reader, address: Address): Effect.Effect<boolean, ReadError> =>
  Effect.tryPromise({
    try: () => getCode(reader.client, { address, ...blockOf(reader) }),
    catch: (cause) => fromRead(cause, { ...reader.context, contract: address, functionName: "eth_getCode" })
  }).pipe(Effect.map((code = "0x") => code !== "0x" && !delegatedCode.test(code)))

const isSigned = Effect.fnUntraced(function*(reader: Reader, wallet: Address, delegation: X402.Delegation) {
  const { signature } = delegation
  const hash = hashTypedData(typedDataOf(delegation.message))
  if (yield* hasContractCode(reader, wallet).pipe(orNotRead("code"))) {
    const answer = yield* probeContract(reader, {
      address: wallet,
      abi: erc1271Abi,
      functionName: "isValidSignature",
      args: [hash, signature]
    }).pipe(orNotRead("signature"))

    return answer === erc1271Magic
  }

  return yield* Effect.tryPromise(() => recoverAddress({ hash, signature })).pipe(
    Effect.map((signer) => isSamePayee(signer, wallet)),
    Effect.orElseSucceed(() => false)
  )
})

/**
 * What a delegation is checked against.
 *
 * @internal
 */
export interface Subject {
  /** Reads at the block of the check. */
  readonly reader: Reader & { readonly blockNumber: bigint }
  readonly registry: Address
  readonly agentId: bigint
  /** The agent's payment address. */
  readonly agentWallet: Address
  readonly requirements: X402.Requirements
  readonly origin: string
  readonly isDeclared: boolean | undefined
}

/**
 * The first rule of ERC-8478 a delegation breaks, or `null` when it is valid. The order is the standard's.
 *
 * @internal
 */
export const brokenRule = Effect.fnUntraced(function*(
  input: unknown,
  subject: Subject
): Effect.fn.Return<X402.DelegationRule | null, NotRead> {
  const { agentId, agentWallet, origin, reader, registry, requirements } = subject
  // One that cannot be read names no agent.
  const delegation = Option.getOrUndefined(decode(input))
  if (delegation === undefined) return "identity"

  const { message } = delegation
  if (
    message.chainId !== `${reader.chainId}` || !isSamePayee(message.registry, registry)
    || BigInt(message.agentId) !== agentId
  ) {
    return "identity"
  }
  if (!isSamePayee(message.agentWallet, agentWallet)) return "agent-wallet"

  const walletSetAt = BigInt(message.walletSetAt)
  const toBlock = reader.blockNumber
  // Only a later setting could make it wrong, so nothing before is read.
  const event = yield* readWalletEvent(reader, registry, agentId, { fromBlock: walletSetAt, toBlock }).pipe(
    orNotRead("wallet-event")
  )
  if (event === undefined) return "wallet-set-at"
  if (event.wallet === undefined || !isSamePayee(event.wallet, agentWallet)) {
    return yield* new NotRead({ read: "wallet-event" })
  }
  if (event.block !== walletSetAt) return "wallet-set-at"

  const now = (yield* Clock.currentTimeMillis) / 1000
  const [validAfter, validUntil] = [Number(message.validAfter), Number(message.validUntil)]
  if (validAfter >= validUntil || validUntil - validAfter > maxWindow || now < validAfter || now >= validUntil) {
    return "window"
  }
  if (message.network !== requirements.network) return "network"
  if (!isSamePayee(message.payTo, requirements.payTo)) return "pay-to"
  if (message.asset !== "*" && !isSamePayee(message.asset, requirements.asset)) return "asset"
  if (message.origin !== "*" && originOf(message.origin) !== origin) return "origin"
  if (subject.isDeclared !== true) return "not-declared"

  return (yield* isSigned(reader, agentWallet, delegation)) ? null : "signature"
})
