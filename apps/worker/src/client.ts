import * as Awakened from "@awakened-fun/sdk/effect/Awakened"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import { http } from "viem"
import { mainnet } from "viem/chains"

import { chains } from "./chains.ts"
import { Settings } from "./Settings.ts"

/**
 * The SDK's client, a new one for each request. It joins reads that happen at the same time into one, and a Worker may not wait for what
 * another request sent.
 */
export const makeClient = Effect.gen(function*() {
  const { alchemyKey, ipfsGateway } = yield* Settings
  const key = Redacted.value(alchemyKey)

  return yield* Awakened.make({
    chain: mainnet,
    transports: Object.fromEntries(
      chains.map(({ alchemy, chainId }) => [chainId, http(`https://${alchemy}.g.alchemy.com/v2/${key}`)])
    ),
    ...ipfsGateway !== undefined && { gateways: { ipfs: ipfsGateway } }
  })
}).pipe(Effect.orDie)
