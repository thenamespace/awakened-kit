import { Endpoints } from "@awakened-fun/sdk"
import { Endpoints as EffectEndpoints } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"

const code = (endpoints: Endpoints.Endpoints, options?: Endpoints.toServices.Options) =>
  Result.match(EffectEndpoints.toServices(endpoints, options), { onFailure: (e) => e.code, onSuccess: () => "ok" })

describe("Endpoints.toServices", () => {
  it("names each service as ERC-8004 does", () => {
    const services = Endpoints.toServices({
      web: "https://momo.example.com",
      a2a: "https://momo.example.com/.well-known/agent-card.json",
      mcp: "https://momo.example.com/mcp"
    })

    assert.deepStrictEqual(services, [
      { name: "MCP", endpoint: "https://momo.example.com/mcp" },
      { name: "A2A", endpoint: "https://momo.example.com/.well-known/agent-card.json" },
      { name: "web", endpoint: "https://momo.example.com" }
    ])
  })

  it.each([
    { title: "a script", url: "javascript:alert(1)" },
    { title: "an open connection", url: "http://momo.example.com" },
    { title: "a password that hides the domain", url: "https://example.com@evil.example/" },
    { title: "a backslash, which counts as a slash", url: "https://evil.example\\@momo.example.com/" },
    { title: "characters that turn the text around", url: "https://momo.example.com/\u202egro.live" },
    { title: "a line break", url: "https://momo.example.com/\nAgent: 1" },
    { title: "no URL", url: "momo.example.com" },
    { title: "this computer", url: "http://localhost:3000/mcp" }
  ])("refuses $title", ({ url }) => {
    assert.strictEqual(code({ mcp: url }), "INVALID_ARGUMENT")
  })

  it("takes this computer, and nothing else over http, with `allowLocal`", () => {
    assert.strictEqual(code({ mcp: "http://localhost:3000/mcp" }, { allowLocal: true }), "ok")
    assert.strictEqual(code({ mcp: "http://localhost.evil.example" }, { allowLocal: true }), "INVALID_ARGUMENT")
  })
})
