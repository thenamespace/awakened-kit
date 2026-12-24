import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"

import { snapshotApi } from "../commands/apiSnapshot.ts"

const declarations = (docs: string, type: string) =>
  `/**\n * ${docs}\n *\n * @stability stable\n * @since 0.1.0\n */\nexport declare const get: () => ${type};\n//# sourceMappingURL=Nft.d.ts.map\n`

// A package with one public module, in both APIs, an internal one, and the build of one that was renamed.
const workspace = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "api-snapshot-" })
  const dist = path.join(root, "packages/kit/dist")
  yield* fs.makeDirectory(path.join(dist, "effect"), { recursive: true })
  yield* fs.makeDirectory(path.join(dist, "internal"))
  yield* fs.makeDirectory(path.join(root, "packages/kit/src/effect"), { recursive: true })
  yield* fs.writeFileString(path.join(root, "packages/kit/src/Nft.ts"), "")
  yield* fs.writeFileString(path.join(root, "packages/kit/src/effect/Nft.ts"), "")
  yield* fs.writeFileString(path.join(root, "packages/kit/package.json"), "{ \"name\": \"@scope/kit\" }")
  const write = (file: string, content: string) => fs.writeFileString(path.join(dist, file), content)
  yield* write("Nft.d.ts", declarations("Reads it.", "string"))
  yield* write("effect/Nft.d.ts", declarations("Reads it.", "string"))
  yield* write("internal/nft.d.ts", declarations("Reads it.", "string"))
  yield* write("Token.d.ts", declarations("Reads it.", "string"))

  return { root, write, snapshot: fs.readFileString(path.join(root, "packages/kit/api-snapshot.txt")) }
})

describe("snapshotApi", () => {
  it.effect("keeps the types of public modules and what they promise, without the docs", () =>
    Effect.gen(function*() {
      const { root, snapshot } = yield* workspace

      yield* snapshotApi({ root, check: false })

      assert.strictEqual(
        yield* snapshot,
        "=== Nft\n\n// stable\nexport declare const get: () => string;\n\n"
          + "=== effect/Nft\n\n// stable\nexport declare const get: () => string;\n"
      )
    }).pipe(Effect.provide(NodeServices.layer)))

  it.effect("fails with the module whose types changed, and not for other words in the docs", () =>
    Effect.gen(function*() {
      const { root, write } = yield* workspace
      yield* snapshotApi({ root, check: false })

      yield* write("Nft.d.ts", declarations("Reads it from the chain.", "string"))
      yield* snapshotApi({ root, check: true })
      yield* write("effect/Nft.d.ts", declarations("Reads it.", "number"))
      const error = yield* Effect.flip(snapshotApi({ root, check: true }))

      assert.deepStrictEqual(error._tag === "CheckFailed" ? error.problems.slice(0, -1) : error, [
        "@scope/kit/effect/Nft changed"
      ])
    }).pipe(Effect.provide(NodeServices.layer)))
})
