import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { Account, Address } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import type * as Nft from "../../Nft.ts"
import { requireAgent } from "../identity/find.ts"
import { requireController } from "../identity/planAgent.ts"
import { nftContext } from "../nft/reader.ts"
import { resolveSigner } from "../write/signer.ts"
import { isConfirmed } from "./ens.ts"
import { askIssuer, isName, issuerFailed } from "./issuer.ts"
import { checkLabel, checkName } from "./label.ts"
import { recordsOf } from "./records.ts"
import { sign } from "./request.ts"

const operation = "Name.issue"

/** @internal */
export const issue = Effect.fn("Name.issue")(function*<E>(
  awakened: Awakened.Awakened,
  options: Name.Additions & {
    readonly nft: Nft.Nft
    readonly issuer: EffectName.Issuer<E>
    readonly label: string
    readonly agentId?: bigint | undefined
    readonly sign?: boolean | undefined
    readonly account?: Account | Address | undefined
  }
): Effect.fn.Return<Name.Name, E | Name.issue.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation })
  const { nft, reader } = context
  const label = yield* checkLabel(options.label, reader.context)
  const parent = yield* checkName(options.issuer.parent, reader.context)
  const agent = yield* requireAgent(context, options.agentId)
  const unsigned: Name.Request = {
    label,
    parent,
    nft: { chainId: nft.chainId, address: nft.address, tokenId: `${nft.tokenId}` },
    agentId: `${agent.agentId}`,
    ...(options.endpoints === undefined ? {} : { endpoints: options.endpoints }),
    ...(options.context === undefined ? {} : { context: options.context }),
    records: yield* recordsOf(context, agent, options)
  }
  const signed = Effect.gen(function*() {
    const signer = yield* resolveSigner(awakened, nft.chainId, options.account)
    yield* requireController(context, agent.agentId, signer.address)

    return yield* sign(unsigned, signer, reader.context)
  })
  const request = options.sign === true ? yield* signed : unsigned

  const name = yield* askIssuer("issue", options.issuer.issue(request), isName, reader.context)
  const checked = yield* Effect.result(checkName(name, reader.context))
  if (Result.isFailure(checked)) {
    return yield* issuerFailed("issue", { detail: `it issued ${name}`, cause: checked.failure }, reader.context)
  }

  // The name is issued now. A read that fails must not look like a name that was not.
  return { name, isConfirmed: yield* Effect.orElseSucceed(isConfirmed(context, agent.agentId, name), () => false) }
})
