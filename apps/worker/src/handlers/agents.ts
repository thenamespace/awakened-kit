import * as Agent from "@awakened-fun/sdk/effect/Agent"
import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import * as NftWallet from "@awakened-fun/sdk/effect/NftWallet"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"

import { Api } from "../api/Api.ts"
import { NotFound } from "../api/problems.ts"
import { chainOf } from "../chains.ts"
import { makeClient } from "../client.ts"
import { holdingsOf } from "../holdings.ts"
import { readLooks } from "../look/Looks.ts"
import { displays } from "../look/toDisplay.ts"
import * as Alchemy from "../providers/Alchemy.ts"
import * as OpenSea from "../providers/OpenSea.ts"
import { Settings } from "../Settings.ts"
import { encodeToken } from "../token.ts"
import { problemOf, readErrors } from "./failures.ts"

export const layer = HttpApiBuilder.group(Api, "agents", (handlers) =>
  handlers.handleAll({
    agent: Effect.fn(function*({ params: { chainId, contract, tokenId } }) {
      const { ensName, holder, identity, nft, paymentAddress, profile, standard, wallet } = yield* Agent.get({
        nft: { chainId, address: contract, tokenId }
      }).pipe(
        Effect.catchTag("AgentError", () => Effect.fail(new NotFound({}))),
        Effect.catchTag(readErrors, problemOf)
      )
      const looks = yield* readLooks([{ ...nft, standard }])
      const displayOf = yield* displays

      return {
        nft: encodeToken(nft),
        standard,
        display: displayOf(looks, nft),
        openSeaUrl: OpenSea.pageOf(nft),
        holder,
        agent: identity === null ? null : {
          agentId: `${identity.agentId}`,
          ubid: identity.ubid,
          fileUrl: identity.fileUrl,
          profile,
          paymentAddress,
          ensName
        },
        wallet
      }
    }, Effect.provideServiceEffect(Awakened, makeClient)),

    holdings: Effect.fn(function*({ params: { chainId, contract, tokenId }, query }) {
      const { alchemyKey } = yield* Settings
      const wallet = yield* NftWallet.getAddress({ nft: { chainId, address: contract, tokenId } }).pipe(
        Effect.catchTag("AgentError", ({ code }) =>
          // Many can hold this token, so it has no wallet of its own.
          code === "NO_SINGLE_OWNER" ? Effect.succeed(null) : Effect.fail(new NotFound({}))),
        Effect.catchTag(["ChainError", "ConfigError", "InputError"], problemOf)
      )
      if (wallet === null) return { wallet: null, tokens: [], cursor: null }
      const { cursor, tokens } = yield* Alchemy.readTokens(alchemyKey, chainOf(chainId), wallet, query.cursor)

      return { wallet, tokens: holdingsOf(tokens), cursor }
    }, Effect.provideServiceEffect(Awakened, makeClient))
  }))
