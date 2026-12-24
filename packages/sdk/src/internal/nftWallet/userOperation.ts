import * as Effect from "effect/Effect"
import { type Address, concatHex, formatEther, hashMessage, type Hex } from "viem"
import {
  type BundlerClient,
  getUserOperationHash,
  prepareUserOperation,
  type SmartAccount
} from "viem/account-abstraction"
import { signMessage } from "viem/actions"

import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { entryPointAbi } from "../abis.ts"
import { type CallError, fromViem, type ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { make as makePlan } from "../plan/plan.ts"
import { readContract } from "../rpc/readContract.ts"
import type { Signer } from "../write/signer.ts"
import { estimatePlan } from "../write/simulate.ts"
import { isWalletCreated } from "./address.ts"
import { createCall } from "./create.ts"
import { acceptedSignature } from "./signature.ts"

type Operation = NftWallet.sponsoredVia.Operation

/**
 * An ERC-4337 operation of an NFT's wallet, before anybody said what its gas is.
 *
 * @internal
 */
export type Draft = Pick<Operation, "callData" | "initCode" | "nonce" | "sender">

const version = "0.6"

// A signature in the right form that nobody made: the wallet answers "wrong signature" to whoever estimates the gas, where it
// would revert for bytes that are no signature.
const stubSignature: Hex =
  "0xfffffffffffffffffffffffffffffff0000000000000000000000000000000007aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1c"

/**
 * What the wallet at `sender` will do with `callData`. Its nonce makes one of two drafts made at the same time fail.
 *
 * @internal
 */
export const draftOf = Effect.fnUntraced(function*(
  context: NftContext,
  options: NftWallet.Selection,
  { callData, entryPoint, sender }: { readonly callData: Hex; readonly entryPoint: Address; readonly sender: Address }
): Effect.fn.Return<Draft, ReadError> {
  const [isCreated, nonce] = yield* Effect.all([
    isWalletCreated(context, sender),
    readContract(context.reader, {
      address: entryPoint,
      abi: entryPointAbi,
      functionName: "getNonce",
      args: [sender, BigInt(0)]
    })
  ], { concurrency: "unbounded" })
  const { data, to } = createCall(context, options)

  return { sender, nonce, callData, initCode: isCreated ? "0x" : concatHex([to, data]) }
})

// 0.02 ETH: more than an operation costs, even while Ethereum is busy.
const defaultMaxGasCost = BigInt(20_000_000_000_000_000)

/**
 * The draft with the fees, gas and paymaster that `bundler` asks for, unsigned. It rejects with what the bundler or its
 * paymaster says, and when the NFT's wallet would pay more than `maxGasCost`: the holder signs a hash, and cannot see it.
 *
 * @internal
 */
export const forBundler = async (
  bundler: BundlerClient,
  entryPoint: Address,
  draft: Draft,
  maxGasCost: bigint = defaultMaxGasCost
): Promise<Operation> => {
  // viem asks the account for what an operation lacks, and the draft has all of that.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
  const account = {
    type: "smart",
    address: draft.sender,
    entryPoint: { abi: entryPointAbi, address: entryPoint, version }
  } as unknown as SmartAccount
  const prepared = await prepareUserOperation(bundler, {
    ...draft,
    account,
    signature: stubSignature,
    parameters: ["factory", "fees", "gas", "paymaster", "signature"]
  })
  const {
    callGasLimit,
    maxFeePerGas,
    maxPriorityFeePerGas,
    paymasterAndData,
    preVerificationGas,
    verificationGasLimit
  } = prepared
  if ((paymasterAndData ?? "0x") === "0x") {
    if (bundler.paymaster !== undefined) throw new Error("the paymaster answered without paying")
    const cost = (callGasLimit + verificationGasLimit + preVerificationGas) * maxFeePerGas
    if (cost > maxGasCost) {
      throw new Error(`the NFT's wallet would pay up to ${formatEther(cost)} ETH for gas, more than \`maxGasCost\``)
    }
  }

  return {
    ...draft,
    callGasLimit,
    verificationGasLimit,
    preVerificationGas,
    maxFeePerGas,
    maxPriorityFeePerGas,
    paymasterAndData: paymasterAndData ?? "0x",
    signature: "0x"
  }
}

// Creating the wallet and checking a Safe's signature take a part of this. Gas that is not used costs nothing.
const relayVerificationGas = BigInt(1_000_000)

/**
 * The draft for somebody who pays the transaction it is sent in, unsigned: its own fees are 0, so the wallet pays nothing.
 *
 * @internal
 */
export const forRelay = Effect.fnUntraced(function*(
  { nft, reader }: NftContext,
  signer: Address,
  calls: ReadonlyArray<Plan.Call>,
  draft: Draft
): Effect.fn.Return<Operation, Write.Write.SendError> {
  const operation = reader.context.operation ?? "NftWallet.sponsoredVia"
  const { chainId } = nft
  const { gas } = yield* estimatePlan(
    { client: reader.client, chainId, account: signer, operation },
    makePlan({ operation, chainId, account: signer, steps: [{ id: "execute", description: operation, calls }] }),
    Effect.fail
  )

  return {
    ...draft,
    // The estimate leaves out gas that calls inside calls need at hand but do not use.
    callGasLimit: gas * BigInt(2),
    verificationGasLimit: relayVerificationGas,
    preVerificationGas: BigInt(0),
    maxFeePerGas: BigInt(0),
    maxPriorityFeePerGas: BigInt(0),
    paymasterAndData: "0x",
    signature: "0x"
  }
})

/**
 * An operation's hash for version 0.6 of the EntryPoint: what the holder signs, and what its logs call the operation. The
 * signature is no part of it.
 *
 * @internal
 */
export const operationHash = (chainId: number, entryPoint: Address, operation: Operation): Hex =>
  getUserOperationHash({
    chainId,
    entryPointAddress: entryPoint,
    entryPointVersion: version,
    userOperation: operation
  })

/**
 * The operation with the holder's signature, a message (`personal_sign`) over its ERC-4337 hash.
 *
 * @internal
 */
export const signed = Effect.fnUntraced(function*(
  { nft, reader }: NftContext,
  { account, address, wallet }: Signer,
  entryPoint: Address,
  operation: Operation
): Effect.fn.Return<Operation, CallError> {
  const raw = operationHash(nft.chainId, entryPoint, operation)
  const signature = yield* Effect.tryPromise({
    try: () => signMessage(wallet, { account, message: { raw } }),
    catch: (cause) => fromViem(cause, { ...reader.context, account: address, functionName: "personal_sign" })
  })

  return { ...operation, signature: yield* acceptedSignature(signature, hashMessage({ raw }), address) }
})
