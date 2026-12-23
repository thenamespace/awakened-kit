import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import {
  type Address,
  encodeFunctionData,
  getAbiItem,
  type Hex,
  isAddressEqual,
  toFunctionSelector,
  toHex,
  zeroAddress
} from "viem"
import { namehash, packetToBytes } from "viem/ens"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Name from "../../Name.ts"
import * as NameError from "../../NameError.ts"
import type * as Write from "../../Write.ts"
import { ensAbi, ensV2Abi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { requireAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { make as makePlan } from "../plan/plan.ts"
import { probeContract, readContract } from "../rpc/readContract.ts"
import type { Explainer } from "../write/explain.ts"
import { make as makeWrite } from "../write/write.ts"
import { type EnsContext, ensContext, readAddress, readText } from "./ens.ts"
import { checkName } from "./label.ts"
import { recordsOf } from "./records.ts"

const operation = "Name.set"

// `IAddressSetter`: the resolver takes the name written out.
const addressSetter = "0xb4436dde"

const notWritable = (ensName: string | undefined, detail: string, context: AwakenedError.Context, cause?: unknown) =>
  new NameError.NameError({ reason: new NameError.NameNotWritable({ ensName, detail, cause }), ...context })

// Where the name's own records are written. A parent's resolver may answer for it too, and takes no records for it.
const resolverOf = Effect.fnUntraced(function*(
  { contracts, reader, universalResolver }: EnsContext,
  name: string
): Effect.fn.Return<Address, NameError.NameError | ReadError> {
  const [found, , offset] = yield* readContract(reader, {
    address: universalResolver,
    abi: ensAbi,
    functionName: "findResolver",
    args: [toHex(packetToBytes(name))]
  })
  const { ensRegistry, ensV1Resolver } = contracts
  const isInV1 = ensRegistry !== undefined && ensV1Resolver !== undefined && isAddressEqual(found, ensV1Resolver)
  const resolver = isInV1
    ? yield* readContract(reader, {
      address: ensRegistry,
      abi: ensAbi,
      functionName: "resolver",
      args: [namehash(name)]
    })
    : offset === BigInt(0)
    ? found
    : zeroAddress

  return resolver === zeroAddress
    ? yield* notWritable(name, "it has no resolver of its own", reader.context)
    : resolver
})

const settersOf = (name: string, records: Name.Records, byName: boolean): ReadonlyArray<Hex> => {
  const dns = toHex(packetToBytes(name))
  const node = namehash(name)

  return [
    ...Arr.map(Object.entries(records.texts), ([key, value]) =>
      byName
        ? encodeFunctionData({ abi: ensV2Abi, functionName: "setText", args: [dns, key, value] })
        : encodeFunctionData({ abi: ensAbi, functionName: "setText", args: [node, key, value] })),
    ...Arr.map(records.addresses, ({ address, coinType }) =>
      byName
        ? encodeFunctionData({ abi: ensV2Abi, functionName: "setAddress", args: [dns, BigInt(coinType), address] })
        : encodeFunctionData({ abi: ensAbi, functionName: "setAddr", args: [node, BigInt(coinType), address] }))
  ]
}

// The records without those the name has a value of its own for, and what those are.
const withoutTaken = Effect.fnUntraced(function*(ens: EnsContext, name: string, records: Name.Records) {
  const { avatar, ...texts } = records.texts
  const hasAvatar = avatar !== undefined && ![null, avatar].includes(yield* readText(ens, name, "avatar"))
  const addresses = yield* Effect.filter(records.addresses, ({ address, coinType }) =>
    Effect.map(
      readAddress(ens, name, coinType),
      (current) => current === null || current.toLowerCase() === address.toLowerCase()
    ))

  return {
    records: { texts: hasAvatar ? texts : records.texts, addresses },
    kept: [...(hasAvatar ? ["avatar"] : []), ...(addresses.length < records.addresses.length ? ["address"] : [])]
  }
})

const multicallSelector = toFunctionSelector(getAbiItem({ abi: ensAbi, name: "multicall" }))

// Resolvers revert without a reason.
const explainRefusal: Explainer<NameError.NameError> = ({ context, error, plan, revert }) => {
  const { contract } = revert
  const isResolver = contract !== undefined
    && plan.calls.some((call) => isAddressEqual(call.to, contract) && call.data.startsWith(multicallSelector))

  return Effect.succeed(
    isResolver
      ? Option.some(notWritable(undefined, "its resolver refused the sender", context, error))
      : Option.none()
  )
}

/** @internal */
export const set = (options: Name.set.Options): Write.Write<void, Name.set.ErrorType> =>
  makeWrite<void, Name.set.ErrorType>({
    operation,
    options,
    explain: [explainRefusal],
    plan: Effect.fnUntraced(function*({ account, awakened, earlier }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { reader } = context
      const name = yield* checkName(options.name, reader.context)
      const agent = yield* requireAgent(context, options.agentId)
      const wanted = yield* recordsOf(context, agent, options, earlier)
      const ens = yield* Effect.fromResult(ensContext(context))
      const resolver = yield* resolverOf(ens, name)
      const { kept, records } = options.replace === true
        ? { records: wanted, kept: [] }
        : yield* withoutTaken(ens, name, wanted)
      const byName = yield* probeContract(ens.reader, {
        address: resolver,
        abi: ensAbi,
        functionName: "supportsInterface",
        args: [addressSetter]
      })

      return makePlan({
        operation,
        chainId: ens.reader.chainId,
        account,
        steps: [{
          id: "setName",
          description: `Name agent ${agent.agentId} ${name}`,
          calls: [{
            to: resolver,
            data: encodeFunctionData({
              abi: ensAbi,
              functionName: "multicall",
              args: [settersOf(name, records, byName === true)]
            }),
            value: BigInt(0)
          }]
        }],
        warnings: kept.length === 0 ? [] : [{
          code: "NAME_RECORDS_KEPT",
          message: `${name} keeps the ${kept.join(" and ")} it has. \`replace\` points them at the NFT.`
        }]
      })
    }),
    value: () => undefined
  })
