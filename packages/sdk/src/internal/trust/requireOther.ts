import * as Effect from "effect/Effect"
import type { Address } from "viem"

import * as AgentError from "../../AgentError.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import type { Token } from "../nft/token.ts"
import { relationNow } from "./relation.ts"

/**
 * Fails with `OwnAgent` when `sender` holds the NFT or is its wallet. The payment address is not asked for: finding it takes
 * the agent's ID, and a summary leaves its ratings out anyway.
 *
 * @internal
 */
export const requireOther = Effect.fnUntraced(function*(
  context: NftContext,
  token: Token,
  sender: Address
): Effect.fn.Return<void, AgentError.AgentError | ReadError> {
  const relationOf = yield* relationNow(context, token, null)
  if ((yield* relationOf(sender)) === null) return

  return yield* new AgentError.AgentError({
    reason: new AgentError.OwnAgent({ sender }),
    ...context.reader.context,
    account: sender
  })
})
