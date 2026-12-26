import { Array as Arr, Effect, FileSystem, Path, Schema } from "effect"

import { CheckFailed } from "../errors.ts"
import { basePath, type Pages } from "./links.ts"
import { type Api, type Model, referenceModules } from "./model.ts"
import { anchorsOf, renderIndex, renderModulePage } from "./page.ts"
import { readTypes } from "./types.ts"

/** The part of a Mintlify `docs.json` the reference reads: the groups of each tab. */
const DocsJson = Schema.fromJsonString(Schema.Struct({
  navigation: Schema.Struct({
    tabs: Schema.Array(Schema.Struct({
      groups: Schema.Array(Schema.Struct({ group: Schema.String, pages: Schema.Array(Schema.Unknown) }))
    }))
  })
}))

/**
 * Writes the reference of the SDK in `root` to the docs site in `docs`: one page per module and an index. The sidebar in
 * the site's `docs.json` says how the index groups them, so it fails naming the modules the sidebar does not have.
 */
export const writeReference = Effect.fn("reference.write")(function*(options: {
  readonly root: string
  readonly docs: string
  readonly model: Model
  readonly repository: string
}) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { docs, model, repository, root } = options

  const modules = referenceModules(model)
  const files = Arr.dedupe(model.apis.map((api) => api.source.file).concat(modules.map(({ file }) => file)))
  const sources = new Map(
    yield* Effect.forEach(
      files,
      (file) => Effect.map(fs.readFileString(path.join(root, file)), (source) => [file, source] as const)
    )
  )
  const sourceUrl = (api: Api) => {
    const line = sources.get(api.source.file)?.slice(0, api.source.range[0]).split("\n").length

    return `${repository}/blob/main/${api.source.file}#L${line}`
  }
  const pages: Pages = new Map(modules.map((module) => [
    module.name,
    { module, types: readTypes(sources.get(module.file) ?? ""), anchors: anchorsOf(module) }
  ]))

  const { navigation } = yield* Schema.decodeUnknownEffect(DocsJson)(
    yield* fs.readFileString(path.join(docs, "docs.json"))
  )
  const folder = basePath.slice(1)
  const groups = navigation.tabs.flatMap((tab) => tab.groups).flatMap(({ group, pages: listed }) => {
    const names = listed.flatMap((page) =>
      typeof page === "string" && page.startsWith(`${folder}/`) && page !== `${folder}/index`
        ? [page.slice(folder.length + 1)]
        : []
    )

    return names.length === 0 ? [] : [{ title: group, modules: names }]
  })
  const listed = new Set(groups.flatMap((group) => group.modules))
  const missing = modules.filter(({ name }) => !listed.has(name))
  if (missing.length > 0) {
    return yield* CheckFailed.make({
      check: "reference",
      problems: missing.map(({ name }) => `${folder}/${name} is not in docs.json`)
    })
  }

  // The folder is replaced, so a module that is gone leaves no page.
  yield* fs.remove(path.join(docs, folder), { recursive: true, force: true })
  yield* fs.makeDirectory(path.join(docs, folder), { recursive: true })
  for (const module of modules) {
    yield* fs.writeFileString(
      path.join(docs, folder, `${module.name}.mdx`),
      renderModulePage(module, { pages, module: module.name, sourceUrl })
    )
  }
  yield* fs.writeFileString(path.join(docs, folder, "index.mdx"), renderIndex(groups, pages))

  return modules.length
})
