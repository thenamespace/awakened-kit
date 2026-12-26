import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"

import type { Api, Model } from "../reference/model.ts"
import { writeReference } from "../reference/write.ts"

const promise = "@awakened-fun/sdk/Reviews"
const errors = "@awakened-fun/sdk/AgentError"

const files: Record<string, string> = {
  "packages/sdk/src/Reviews.ts": `
export interface Comment extends Base { readonly text: string }
export declare namespace comment {
  export interface Parameters { readonly nft: string; readonly secret: number }
  export type Options = Omit<Parameters, "secret"> & (
    | { readonly file: string; readonly url?: undefined }
    | { readonly url: string; readonly file?: undefined }
  )
  export type ErrorType = AgentError.AgentError
}
`,
  "packages/sdk/src/AgentError.ts": "export class NotHolder extends reason<Fields & { readonly sender: string }> {}\n"
}

const api = (moduleName: string, apiName: string, fields: Partial<Api> = {}): Api => ({
  kind: "root-declaration",
  moduleName,
  apiName,
  signature: null,
  importable: true,
  source: { file: `packages/sdk/src/${moduleName.split("/").at(-1)}.ts`, range: [1, 2] },
  description: { short: `Short ${apiName}.`, whenToUse: null, details: null, gotchas: null },
  examples: [],
  tags: { category: "models", stability: "stable", default: null },
  ...fields
})

const model: Model = {
  files: [promise, errors].map((module) => ({
    file: `packages/sdk/src/${module.split("/").at(-1)}.ts`,
    moduleJSDoc: { raw: "/**\n * Comments on `{ agents }`.\n *\n * @stability unstable\n */" },
    imports: { module, barrel: { module: "@awakened-fun/sdk" } }
  })),
  apis: [
    api(promise, "Comment"),
    api(promise, "comment", {
      signature: "declare function comment(options: comment.Options): Write.Write<Comment, comment.ErrorType>",
      description: {
        short: "Writes {text}, see `Reviews.Comment`.",
        whenToUse: null,
        details: "Fails with `NotHolder`.",
        gotchas: null
      },
      tags: { category: "writing", stability: "stable", default: null }
    }),
    api(promise, "comment.Parameters.nft", {
      kind: "member",
      importable: false,
      description: { short: "What it is about.", whenToUse: null, details: null, gotchas: null }
    }),
    api(errors, "NotHolder", { tags: { category: "errors", stability: "stable", default: null } })
  ]
}

// A repository with two modules, and a docs site whose sidebar lists `pages`.
const workspace = Effect.fnUntraced(function*(pages: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "reference-" })
  yield* fs.makeDirectory(path.join(root, "packages/sdk/src"), { recursive: true })
  yield* fs.makeDirectory(path.join(root, "docs/kit/reference"), { recursive: true })
  for (const [file, content] of Object.entries(files)) yield* fs.writeFileString(path.join(root, file), content)
  yield* fs.writeFileString(path.join(root, "docs/kit/reference/Removed.mdx"), "an old page")
  yield* fs.writeFileString(
    path.join(root, "docs/docs.json"),
    JSON.stringify({ navigation: { tabs: [{ groups: [{ group: "Modules", pages }] }] } })
  )

  return {
    write: writeReference({ root, docs: path.join(root, "docs"), model, repository: "https://example.com/kit" }),
    read: (name: string) => fs.readFileString(path.join(root, "docs/kit/reference", `${name}.mdx`)),
    exists: (name: string) => fs.exists(path.join(root, "docs/kit/reference", `${name}.mdx`))
  }
})

describe("writeReference", () => {
  it.effect("shows a function's options, answer and errors, linked to the pages that explain them", () =>
    Effect.gen(function*() {
      const { exists, read, write } = yield* workspace(["kit/reference/Reviews", "kit/reference/AgentError"])

      yield* write
      const page = yield* read("Reviews")

      // `Comment` is the second heading of that name on the page, so the site numbers its anchor.
      assert.include(
        page,
        "Writes \\{text}, see [`Reviews.Comment`](/kit/reference/Reviews#comment-2).".replace("}", "\\}")
      )
      assert.include(page, "Fails with [`NotHolder`](/kit/reference/AgentError#notholder).")
      assert.include(page, "<ResponseField name=\"nft\" type=\"string\" required>\n\nWhat it is about.")
      // Either of the two is enough, so neither is required.
      assert.include(page, "<ResponseField name=\"file\" type=\"string\">")
      assert.include(page, "<ResponseField name=\"url\" type=\"string\">")
      assert.notInclude(page, "secret")
      assert.include(page, "Its `value` is [`Comment`](/kit/reference/Reviews#comment-2).")
      assert.include(page, "**Fails with**: [`AgentError`](/kit/reference/AgentError).")
      assert.include(page, "[Source](https://example.com/kit/blob/main/packages/sdk/src/Reviews.ts#L2)")
      assert.include(yield* read("AgentError"), "<ResponseField name=\"sender\" type=\"string\">")
      assert.isFalse(yield* exists("Removed"))
    }).pipe(Effect.provide(NodeServices.layer)))

  it.effect("fails with the module that the sidebar does not list, and writes nothing", () =>
    Effect.gen(function*() {
      const { exists, write } = yield* workspace(["kit/reference/Reviews"])

      const error = yield* Effect.flip(write)

      assert.strictEqual(error._tag, "CheckFailed")
      assert.deepStrictEqual("problems" in error ? error.problems : [], [
        "kit/reference/AgentError is not in docs.json"
      ])
      assert.isTrue(yield* exists("Removed"))
    }).pipe(Effect.provide(NodeServices.layer)))
})
