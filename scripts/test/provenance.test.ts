import { assert, describe, it } from "@effect/vitest"

import { provenanceProblems } from "../release/provenance.ts"

const repository = "https://github.com/thenamespace/awakened-kit"
const release = { name: "@awakened-fun/sdk", version: "0.1.0", sha512Hex: "ab12" }

// The parts of npm's answer that the check reads, as npm writes them.
const attested = (
  workflow: object,
  digest = "ab12",
  predicateType = "https://slsa.dev/provenance/v1"
) => ({
  attestations: [{
    predicateType,
    bundle: {
      dsseEnvelope: {
        payload: Buffer.from(JSON.stringify({
          subject: [{ name: "pkg:npm/%40awakened-fun/sdk@0.1.0", digest: { sha512: digest } }],
          predicate: {
            buildDefinition: {
              externalParameters: {
                workflow: { repository, path: ".github/workflows/release.yml", ref: "refs/heads/main", ...workflow }
              }
            }
          }
        })).toString("base64")
      }
    }
  }]
})

describe("provenanceProblems", () => {
  it("accepts this tarball from the release workflow on main, and nothing else", () => {
    const problems = (attestations: ReturnType<typeof attested>) =>
      provenanceProblems(attestations, release, repository).length

    assert.strictEqual(problems(attested({})), 0)
    assert.deepStrictEqual([
      problems(attested({ ref: "refs/heads/feature" })),
      problems(attested({ path: ".github/workflows/ci.yml" })),
      problems(attested({ repository: "https://github.com/somebody/awakened-kit" })),
      problems(attested({}, "cd34")),
      problems(attested({}, "ab12", "https://example.com/other"))
    ], [1, 1, 1, 1, 1])
  })
})
