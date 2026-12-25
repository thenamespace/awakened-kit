import type * as Nft from "@awakened-fun/sdk/Nft"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { decodeFunctionResult, encodeFunctionData, type Hex, isHex, parseAbi } from "viem"

import { rpcUrl } from "../providers/Alchemy.ts"
import { ask } from "../providers/ask.ts"
import { Settings } from "../Settings.ts"
import { byChain, idOf, type Token } from "../token.ts"

const abi = parseAbi([
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function uri(uint256 id) view returns (string)"
])

const functionOf = (standard: Nft.Standard | null) => standard === "erc1155" ? "uri" : "tokenURI"

const Answers = Schema.Array(Schema.Struct({ id: Schema.Int, result: Schema.optional(Schema.Unknown) }))

const decode = Option.liftThrowable((data: Hex, functionName: "tokenURI" | "uri") =>
  decodeFunctionResult({ abi, functionName, data })
)

// ERC-1155 gives one link for all tokens, with a place for the ID.
const withId = (link: string, tokenId: bigint) => link.replaceAll("{id}", tokenId.toString(16).padStart(64, "0"))

/**
 * Where each NFT's contract says its metadata is, by the NFT's ID. One without an answer is missing: CryptoPunks have no such function.
 *
 * They go as separate calls in one request. A multicall fails as a whole when one contract uses up its gas.
 */
export const readTokenUris = Effect.fn("readTokenUris")(function*(
  tokens: ReadonlyArray<Token & { readonly standard: Nft.Standard | null }>
) {
  const { alchemyKey } = yield* Settings
  const found = yield* Effect.forEach(byChain(tokens), ([chain, group]) =>
    ask(
      "chain",
      HttpClientRequest.post(rpcUrl(alchemyKey, chain)).pipe(
        HttpClientRequest.bodyJsonUnsafe(
          Arr.map(group, ({ address, standard, tokenId }, id) => ({
            jsonrpc: "2.0",
            id,
            method: "eth_call",
            params: [
              { to: address, data: encodeFunctionData({ abi, functionName: functionOf(standard), args: [tokenId] }) },
              "latest"
            ]
          }))
        )
      ),
      Answers
    ).pipe(
      Effect.map((answers) =>
        Arr.flatMap(answers, ({ id, result }): ReadonlyArray<readonly [string, string]> => {
          const token = group[id]
          if (token === undefined || !isHex(result)) return []
          const link = Option.getOrElse(decode(result, functionOf(token.standard)), () => "").trim()

          return link === "" ? [] : [[idOf(token), withId(link, token.tokenId)]]
        })
      ),
      // A chain that does not answer hides no picture: a provider's is shown, whether it is old or not.
      Effect.orElseSucceed(() => [])
    ), { concurrency: "unbounded" })

  return new Map(Arr.flatten(found))
})
