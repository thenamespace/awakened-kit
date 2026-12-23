import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { type Address, isAddress, isAddressEqual, isHex } from "viem"
import { signMessage, verifyMessage } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Name from "../../Name.ts"
import * as NameError from "../../NameError.ts"
import { fromViem } from "../errors/fromViem.ts"
import { requireAgent } from "../identity/find.ts"
import { requireController } from "../identity/planAgent.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import type { Signer } from "../write/signer.ts"
import { checkLabel } from "./label.ts"
import { recordsOf } from "./records.ts"

// Long enough to read and approve, short enough that a stolen request is soon worth nothing.
const lifetime = 600

const AddressText = Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text, { strict: false })))
const Digits = Schema.String.pipe(Schema.refine((text): text is string => /^\d{1,78}$/u.test(text)))
const Hex = Schema.String.pipe(Schema.refine((text): text is `0x${string}` => isHex(text)))

// `records` is not read: whoever made the request could have written any.
const decode = Schema.decodeUnknownResult(Schema.Struct({
  label: Schema.String,
  nft: Schema.Struct({ chainId: Schema.Number, address: AddressText, tokenId: Digits }),
  agentId: Digits,
  signature: Schema.optional(Schema.Struct({ account: AddressText, expiresAt: Schema.Number, value: Hex }))
}))

// The wallet shows this text, so it says what it allows.
const messageOf = (request: Pick<Name.Request, "label" | "nft" | "agentId">, expiresAt: number): string =>
  [
    `Give my agent the name "${request.label}".`,
    "",
    `NFT: eip155:${request.nft.chainId}:${request.nft.address.toLowerCase()} #${request.nft.tokenId}`,
    `Agent: ${request.agentId}`,
    `Expires: ${new Date(expiresAt * 1000).toISOString()}`
  ].join("\n")

/**
 * The request with the sender's signature.
 *
 * @internal
 */
export const sign = Effect.fnUntraced(function*(
  request: Name.Request,
  { account, address, wallet }: Signer,
  context: AwakenedError.Context
): Effect.fn.Return<Name.Request, AwakenedError.AwakenedError> {
  const expiresAt = Math.floor((yield* Clock.currentTimeMillis) / 1000) + lifetime
  const value = yield* Effect.tryPromise({
    try: () => signMessage(wallet, { account, message: messageOf(request, expiresAt) }),
    catch: (cause) => fromViem(cause, { ...context, functionName: "personal_sign" })
  })

  return { ...request, signature: { account: address, expiresAt, value } }
})

const accountOf = Effect.fnUntraced(function*(
  { reader }: NftContext,
  request: Name.Request,
  session: Address | undefined
) {
  const invalid = (detail: string) =>
    new NameError.NameError({ reason: new NameError.RequestInvalid({ detail }), ...reader.context })
  const { signature } = request
  if (signature === undefined) {
    return session ?? (yield* invalid("it has no signature, and no `account` of a signed-in user was given"))
  }
  if (session !== undefined && !isAddressEqual(session, signature.account)) {
    return yield* invalid("another account signed it")
  }
  const now = (yield* Clock.currentTimeMillis) / 1000
  if (now > signature.expiresAt) return yield* invalid("its signature expired")

  const { account, expiresAt, value } = signature
  // A date outside of what `Date` holds, which no wallet signed.
  if (!Number.isSafeInteger(expiresAt) || expiresAt > now + 2 * lifetime) {
    return yield* invalid("it is valid for too long")
  }

  const isSigned = yield* Effect.tryPromise({
    // Asks a contract account whether the signature is its own (ERC-1271).
    try: () =>
      verifyMessage(reader.client, { address: account, message: messageOf(request, expiresAt), signature: value }),
    catch: (cause) => fromViem(cause, { ...reader.context, functionName: "isValidSignature" })
  })

  return isSigned ? account : yield* invalid("its signature is wrong")
})

/** @internal */
export const checkRequest = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Name.checkRequest.Parameters
): Effect.fn.Return<Name.CheckedRequest, AwakenedError.AwakenedError> {
  const operation = "Name.checkRequest"
  const decoded = decode(options.request)
  if (Result.isFailure(decoded)) {
    return yield* new NameError.NameError({
      reason: new NameError.RequestInvalid({ detail: decoded.failure.message, cause: decoded.failure }),
      operation
    })
  }

  const request = decoded.success
  const { chainId, address, tokenId } = request.nft
  const context = yield* Effect.fromResult(
    nftContext(awakened, { chainId, address, tokenId: BigInt(tokenId) }, { operation })
  )
  const label = yield* checkLabel(request.label, context.reader.context)
  const account = yield* accountOf(context, { ...request, records: { texts: {}, addresses: [] } }, options.account)
  const agent = yield* requireAgent(context, BigInt(request.agentId))
  yield* requireController(context, agent.agentId, account)

  return {
    nft: context.nft,
    agentId: agent.agentId,
    label,
    account,
    records: yield* recordsOf(context, agent)
  }
})
