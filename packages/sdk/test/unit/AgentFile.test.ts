import { AgentFile } from "@awakened-fun/sdk"
import { AgentFile as EffectAgentFile } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"

describe("AgentFile", () => {
  it("makes a file in ERC-8004's form", () => {
    const file = AgentFile.make({
      name: "Momo",
      description: "A bored ape that plays chess.",
      image: "https://example.com/momo.png",
      services: [{ name: "web", endpoint: "https://example.com/momo" }],
      ensName: "momo.example.eth",
      agent: { chainId: 8453, agentId: 57013n }
    })

    assert.deepStrictEqual(JSON.parse(JSON.stringify(file)), {
      type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
      name: "Momo",
      description: "A bored ape that plays chess.",
      image: "https://example.com/momo.png",
      services: [
        { name: "web", endpoint: "https://example.com/momo" },
        { name: "ENS", endpoint: "momo.example.eth", version: "v1" }
      ],
      active: true,
      x402Support: false,
      registrations: [{ agentId: 57013, agentRegistry: "eip155:8453:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" }]
    })
  })

  it("keeps an agent ID a JSON number cannot hold exactly", () => {
    const agent = { chainId: 1, agentId: 2n ** 53n + 1n }
    const file = AgentFile.make({ name: "Momo", description: "", image: "", agent })

    assert.strictEqual(file.registrations?.[0]?.agentId, "9007199254740993")
  })

  it("names the testnet's own registry for an agent on Sepolia", () => {
    const agent = { chainId: 11155111, agentId: 13179n }
    const file = AgentFile.make({ name: "Momo", description: "", image: "", agent })

    assert.strictEqual(
      file.registrations?.[0]?.agentRegistry,
      "eip155:11155111:0x8004A818BFB912233c491871b3d84c89A494BD9e"
    )
  })

  // Files in use have fields of their own, leave standard ones out, and name no agent until it is registered.
  it("reads a file with unknown fields and missing ones, and changes nothing", () => {
    const json = {
      name: "Momo",
      registrations: [{ agentId: null, agentRegistry: "eip155:1:0x8004", chainId: 1 }],
      services: [{ name: "MCP", endpoint: "https://example.com/mcp", mcpTools: ["play"] }],
      attributes: [{ trait_type: "Fur", value: "Brown" }]
    }

    assert.deepStrictEqual(AgentFile.parse(JSON.stringify(json)), json)
  })

  it("refuses what is not an agent's file", () => {
    const inputs = [
      "<html></html>",
      "[]",
      "null",
      { name: 7 },
      { services: [{ name: "web" }] },
      { registrations: "all of them" }
    ]
    const codes = inputs.map((input) =>
      Result.match(EffectAgentFile.parse(input), { onFailure: (e) => e.code, onSuccess: () => "ok" })
    )

    assert.deepStrictEqual(codes, inputs.map(() => "FILE_INVALID"))
  })

  it("writes text outside ASCII into a data URL", () => {
    const url = AgentFile.toDataUrl({ name: "Mömo 🐵" })

    assert.strictEqual(url, "data:application/json;base64,eyJuYW1lIjoiTcO2bW8g8J+QtSJ9")
  })
})
