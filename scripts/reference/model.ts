import { Array as Arr, Schema } from "effect"

const Text = Schema.NullOr(Schema.String)

/** One API of the jsdocs model (`.data/jsdocs.json`), with the fields the reference reads. */
export const Api = Schema.Struct({
  kind: Schema.Literals(["root-declaration", "namespace", "namespace-declaration", "member"]),
  moduleName: Schema.String,
  apiName: Schema.String,
  signature: Text,
  importable: Schema.Boolean,
  source: Schema.Struct({ file: Schema.String, range: Schema.Tuple([Schema.Number, Schema.Number]) }),
  description: Schema.Struct({ short: Schema.String, whenToUse: Text, details: Text, gotchas: Text }),
  examples: Schema.Array(Schema.Struct({ title: Schema.String, body: Text, code: Schema.String })),
  tags: Schema.Struct({ category: Text, stability: Schema.String, default: Text })
})

/** One API of the jsdocs model. */
export type Api = typeof Api.Type

/** The jsdocs model: each source file with its module TSDoc and import path, and every API. */
export const Model = Schema.Struct({
  files: Schema.Array(
    Schema.Struct({
      file: Schema.String,
      moduleJSDoc: Schema.optionalKey(Schema.Struct({ raw: Schema.String })),
      imports: Schema.Struct({
        module: Schema.String,
        barrel: Schema.NullOr(Schema.Struct({ module: Schema.String }))
      })
    })
  ),
  apis: Schema.Array(Api)
})

/** The jsdocs model. */
export type Model = typeof Model.Type

/** One name of a module: what the Promise API declares under it, and what the Effect API does. */
export interface Section {
  readonly name: string
  readonly category: string
  readonly promise: Api | undefined
  readonly effect: Api | undefined
}

/** One page of the reference: a module, with its Promise and Effect APIs together. */
export interface ReferenceModule {
  readonly name: string
  readonly file: string
  /** The module's TSDoc as Markdown, without its tags. */
  readonly description: string
  readonly stability: string
  /** The import of each API. */
  readonly imports: { readonly promise: string; readonly effect: string | undefined }
  readonly sections: ReadonlyArray<Section>
  /** The TSDoc of what the module declares inside its names, such as `get.Options.signal`. */
  readonly documented: ReadonlyMap<string, Api>
}

/** The module TSDoc's text without its comment markers, and its stability. */
export const parseModuleJSDoc = (raw: string): { readonly description: string; readonly stability: string } => {
  const text = raw
    .replace(/^\/\*\*/u, "")
    .replace(/\*\/$/u, "")
    .replace(/^\s*\* ?/gmu, "")
  const tags = text.search(/^@\w/mu)

  return {
    description: (tags === -1 ? text : text.slice(0, tags)).replace(/```ts import\.meta\.vitest/gu, "```ts").trim(),
    stability: /^@stability (\w+)/mu.exec(text)?.[1] ?? "stable"
  }
}

const packageName = "@awakened-fun/sdk"

/** Groups the model into pages: one per public module, with its `effect/<Module>` twin on the same page. */
export const referenceModules = (model: Model): ReadonlyArray<ReferenceModule> => {
  const apisOf = (module: string) => model.apis.filter((api) => api.moduleName === module)
  const isRoot = (api: Api) => api.kind === "root-declaration" && api.importable
  const importOf = (name: string, file: Model["files"][number]) =>
    file.imports.barrel === null
      ? `import * as ${name} from "${file.imports.module}"`
      : `import { ${name} } from "${file.imports.barrel.module}"`

  return model.files.flatMap((file) => {
    const name = file.imports.module.slice(packageName.length + 1)
    if (
      !file.imports.module.startsWith(`${packageName}/`) || name.startsWith("effect") || file.moduleJSDoc === undefined
    ) {
      return []
    }

    const effectModule = `${packageName}/effect/${name}`
    const effectFile = model.files.find(({ imports }) => imports.module === effectModule)
    const [promise, effect] = [apisOf(file.imports.module), apisOf(effectModule)]
    const names = Arr.dedupe([...promise, ...effect].filter(isRoot).map((api) => api.apiName))

    return [{
      name,
      file: file.file,
      ...parseModuleJSDoc(file.moduleJSDoc.raw),
      imports: {
        promise: importOf(name, file),
        effect: effectFile === undefined ? undefined : importOf(name, effectFile)
      },
      sections: names.map((apiName) => {
        // A name can be a type and a value, and a page shows the value.
        const find = (apis: ReadonlyArray<Api>) => {
          const own = apis.filter((api) => isRoot(api) && api.apiName === apiName)

          return own.find((api) => api.signature !== null) ?? own[0]
        }
        const section = { name: apiName, promise: find(promise), effect: find(effect) }

        return { ...section, category: (section.promise ?? section.effect)?.tags.category ?? "models" }
      }),
      documented: new Map(
        [...effect, ...promise].filter((api) => api.kind !== "root-declaration").map((api) => [api.apiName, api])
      )
    }]
  })
}
