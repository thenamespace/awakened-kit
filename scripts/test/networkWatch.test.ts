import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

import { networkProblems } from "../commands/networkWatch.ts"

const [registry, adapter] = ["0x00000000000000000000000000000000000000a1", "0x00000000000000000000000000000000000000a2"]
const [code, otherCode] = ["0x00000000000000000000000000000000000000c1", "0x00000000000000000000000000000000000000c2"]
const word = (address: string) => `0x${address.slice(2).padStart(64, "0")}`
const network = { name: "ethereum", chainId: 1, rpcUrl: "https://rpc.example", contracts: { registry, adapter } }

// An RPC that has one answer for each method and address.
const rpc = (answers: Readonly<Record<string, string>>) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : "{}"
        const { method, params } = JSON.parse(body)

        return HttpClientResponse.fromWeb(
          request,
          Response.json({ result: answers[[method, params[0]].join(" ").trim()] })
        )
      })
    )
  )

const healthy = {
  "eth_chainId": "0x1",
  [`eth_getCode ${registry}`]: "0x60",
  [`eth_getCode ${adapter}`]: "0x60",
  [`eth_getStorageAt ${registry}`]: word("0x"),
  [`eth_getStorageAt ${adapter}`]: word(code)
}

describe("networkProblems", () => {
  it.effect.each([
    { title: "nothing when all is as it was", changes: {}, expected: [] },
    {
      title: "an RPC of another chain",
      changes: { "eth_chainId": "0x2105" },
      expected: ["ethereum: https://rpc.example is chain 8453, not 1"]
    },
    {
      title: "a contract that is gone",
      changes: { [`eth_getCode ${registry}`]: "0x" },
      expected: [`ethereum: nothing is deployed at registry ${registry}`]
    },
    {
      title: "code that was replaced",
      changes: { [`eth_getStorageAt ${adapter}`]: word(otherCode) },
      expected: [`ethereum: adapter ${adapter} runs ${otherCode} now, and ran ${code}`]
    }
  ])("reports $title", ({ changes, expected }) =>
    Effect.gen(function*() {
      const problems = yield* networkProblems(network, { adapter: code })

      assert.deepStrictEqual(problems, expected)
    }).pipe(Effect.provide(rpc({ ...healthy, ...changes }))))
})
