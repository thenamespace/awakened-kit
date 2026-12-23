import { assert, beforeAll, describe, it } from "@effect/vitest"
import { execFileSync } from "node:child_process"
import * as Path from "node:path"

const root = Path.resolve(import.meta.dirname, "../../..")
const fixtures = Path.join(import.meta.dirname, "fixtures", "sdk")

type Report = { readonly diagnostics: ReadonlyArray<{ readonly code: string; readonly filename: string }> }

// Runs the real oxlint over the fixture package; it exits non-zero when it reports errors.
const lint = (): Report => {
  const args = ["exec", "oxlint", "-c", Path.join(fixtures, "oxlintrc.json"), "--format", "json", fixtures]
  try {
    return JSON.parse(execFileSync("pnpm", args, { cwd: root, encoding: "utf8" }))
  } catch (error) {
    return JSON.parse((error as { readonly stdout: string }).stdout)
  }
}

describe("awakened-kit's lint rules", () => {
  let report: Report
  beforeAll(() => {
    report = lint()
  })

  it("fire on each violation in the fixture package and nowhere else", () => {
    const found = report.diagnostics.map(({ code, filename }) =>
      `${Path.relative(fixtures, Path.resolve(root, filename))} ${code}`
    )

    assert.deepStrictEqual(found.sort(), [
      "src/Barrel.ts effect(no-import-from-barrel-package)",
      "src/Runner.ts awakened(no-effect-run)",
      "src/Runner.ts awakened(no-effect-run)",
      "src/effect/owner/Owner.ts awakened(no-foreign-internal)",
      "src/traits/Traits.ts awakened(no-foreign-internal)"
    ])
  })
})
