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

/** One name of a module, as the Promise API declares it. */
export interface Section {
  readonly name: string
  readonly category: string
  readonly api: Api
  /** The signature of its Effect twin, which says what a Promise can fail with. */
  readonly effectSignature: string | undefined
}

/** One page of the reference: a module of the Promise API. */
export interface ReferenceModule {
  readonly name: string
  readonly file: string
  /** The module's TSDoc as Markdown, without its tags. */
  readonly description: string
  readonly stability: string
  /** The code that imports it. */
  readonly importCode: string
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

/** Groups the model into pages: one per public module. The site has one guide for the Effect API, and no reference. */
export const referenceModules = (model: Model): ReadonlyArray<ReferenceModule> => {
  const apisOf = (module: string) => model.apis.filter((api) => api.moduleName === module)
  const isRoot = (api: Api) => api.kind === "root-declaration" && api.importable
  // A name can be a type and a value, and a page shows the value.
  const find = (apis: ReadonlyArray<Api>, name: string) => {
    const own = apis.filter((api) => isRoot(api) && api.apiName === name)

    return own.find((api) => api.signature !== null) ?? own[0]
  }

  return model.files.flatMap((file) => {
    const name = file.imports.module.slice(packageName.length + 1)
    if (
      !file.imports.module.startsWith(`${packageName}/`) || name.startsWith("effect") || file.moduleJSDoc === undefined
    ) {
      return []
    }

    const { barrel, module } = file.imports
    const own = apisOf(module)
    const twins = apisOf(`${packageName}/effect/${name}`)

    return [{
      name,
      file: file.file,
      ...parseModuleJSDoc(file.moduleJSDoc.raw),
      importCode: barrel === null
        ? `import * as ${name} from "${module}"`
        : `import { ${name} } from "${barrel.module}"`,
      sections: Arr.dedupe(own.filter(isRoot).map((api) => api.apiName)).flatMap((apiName) => {
        const api = find(own, apiName)

        return api === undefined ? [] : [{
          name: apiName,
          category: api.tags.category ?? "models",
          api,
          // Inside an Effect module, `Root` is its Promise twin.
          effectSignature: find(twins, apiName)?.signature?.replace(/\bRoot\./gu, "")
        }]
      }),
      documented: new Map(own.filter((api) => api.kind !== "root-declaration").map((api) => [api.apiName, api]))
    }]
  })
}
