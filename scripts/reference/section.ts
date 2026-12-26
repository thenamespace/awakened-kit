import { Array as Arr } from "effect"

import { linkOf, type Pages, prose } from "./links.ts"
import type { Api, Section } from "./model.ts"
import { type Field, readSignature, type Signature, type TypeShape } from "./types.ts"

/** What rendering needs besides the section: every page, the module it is on and the link to a declaration's source. */
export interface RenderContext {
  readonly pages: Pages
  readonly module: string
  readonly sourceUrl: (api: Api) => string
}

const blocks = (parts: ReadonlyArray<string>) => Arr.join(parts.filter((part) => part !== ""), "\n\n")

/** A TypeScript code block. */
export const codeBlock = (code: string, title?: string): string =>
  `\`\`\`ts${title === undefined ? "" : ` ${title}`}\n${code.trim()}\n\`\`\``

/** The same code in both APIs, as tabs, or one block when there is only one. */
export const bothApis = (promise: string | undefined, effect: string | undefined): string => {
  if (promise === undefined || effect === undefined) return codeBlock(promise ?? effect ?? "")

  return `<CodeGroup>\n${codeBlock(promise, "Promise wrap")}\n\n${codeBlock(effect, "Effect wrap")}\n</CodeGroup>`
}

interface FoundType {
  readonly module: string
  readonly name: string
  readonly shape: TypeShape
}

/** The type a name in the source of `module` means. Inside `get.Options`, `Parameters` is `get.Parameters`. */
const findType = (pages: Pages, module: string, name: string, scope?: string): FoundType | undefined => {
  const own = pages.get(module)?.types
  for (const candidate of scope === undefined ? [name] : [`${scope}.${name}`, name]) {
    const shape = own?.get(candidate)
    if (shape !== undefined) return { module, name: candidate, shape }
  }
  const [other = "", ...rest] = name.split(".")
  const shape = pages.get(other)?.types.get(Arr.join(rest, "."))

  return shape === undefined ? undefined : { module: other, name: Arr.join(rest, "."), shape }
}

const scopeOf = (name: string) => name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : undefined

interface DocumentedField extends Field {
  readonly api: Api | undefined
}

/** The fields of a type with those of its parents, and whether each parent was found. */
const fieldsOf = (pages: Pages, { module, name, shape }: FoundType): ReadonlyArray<DocumentedField> => {
  const own = shape.fields.map((field) => ({
    ...field,
    api: pages.get(module)?.module.documented.get(`${name}.${field.name}`)
  }))
  const inherited = shape.parents.flatMap((parent) => {
    const found = findType(pages, module, parent.name, scopeOf(name))

    return found === undefined ? [] : fieldsOf(pages, found)
      .filter((field) => !parent.without.includes(field.name))
      .map((field) => parent.isAlternative ? { ...field, isOptional: true } : field)
  })

  return Arr.dedupeWith([...inherited, ...own].reverse(), (a, b) => a.name === b.name).reverse()
}

const isObject = (pages: Pages, found: FoundType): boolean =>
  found.shape.isObject || (found.shape.parents.length > 0 && found.shape.parents.every((parent) => {
    const next = findType(pages, found.module, parent.name, scopeOf(found.name))

    return next !== undefined && isObject(pages, next)
  }))

const longestType = 70

// Only what a caller passes is required. A field of an answer is there or is `undefined`.
const renderField = (field: DocumentedField, context: RenderContext, isInput: boolean): string => {
  const { api, isOptional, name } = field
  const type = isOptional && !isInput ? `${field.type} | undefined` : field.type
  const isLong = type.length > longestType
  const shown = isLong ? (type.startsWith("(") ? "function" : type.startsWith("{") ? "object" : "union") : type
  const link = api === undefined ? linkOf(context.pages, field.type) : undefined
  const fallback = api === undefined ? undefined : api.tags.default

  return blocks([
    `<ResponseField name="${name}" type=${shown.includes("\"") ? `'${shown}'` : `"${shown}"`}${
      isOptional || !isInput ? "" : " required"
    }>`,
    prose((api?.description.short ?? "").trim(), context.pages),
    prose(api?.description.details ?? "", context.pages),
    ...(link === undefined ? [] : [`See [\`${field.type}\`](${link}).`]),
    ...(isLong ? [codeBlock(type)] : []),
    ...(fallback === undefined || fallback === null
      ? []
      : [`Default: ${/^\S+$/u.test(fallback) ? `\`${fallback}\`` : prose(fallback, context.pages)}.`]),
    "</ResponseField>"
  ])
}

/** A type as its fields, or as code when it is no object. */
const renderType = (found: FoundType, context: RenderContext, isInput = false): string =>
  // An answer that is one of several types says which ones.
  isObject(context.pages, found) && (isInput || !found.shape.parents.some((parent) => parent.isAlternative))
    ? blocks(fieldsOf(context.pages, found).map((field) => renderField(field, context, isInput)))
    : codeBlock(found.shape.text)

/** The error families in the code of a type, with those of the types it names. */
const familiesOf = (
  code: string,
  { module, pages, scope, seen }: {
    readonly pages: Pages
    readonly module: string
    readonly scope: string | undefined
    readonly seen: ReadonlySet<string>
  }
): Array<string> =>
  Arr.dedupe(
    Arr.fromIterable(code.matchAll(/[A-Za-z][\w.]*/gu)).flatMap(([name]) => {
      const [family = ""] = name.split(".")
      if (family.endsWith("Error") && pages.has(family)) return [family]
      const found = findType(pages, module, name, scope)
      const key = `${found?.module}.${found?.name}`

      return found === undefined || seen.has(key)
        ? []
        : familiesOf(found.shape.text.slice(found.shape.text.indexOf("=") + 1), {
          pages,
          module: found.module,
          scope: scopeOf(found.name),
          seen: new Set([...seen, key])
        })
    })
  ).sort()

// A write says what it fails with. A Promise does not, so its Effect twin or its `ErrorType` does.
const errorsOf = (
  section: Section,
  signature: Signature,
  effect: Signature | undefined,
  { module, pages }: RenderContext
): string => {
  const code = signature.failsWith ?? effect?.failsWith ?? `${section.name}.ErrorType`
  const families = familiesOf(code, { pages, module, scope: undefined, seen: new Set() })
  if (families.length === 0) return ""
  const links = Arr.join(families.map((family) => `[\`${family}\`](${linkOf(pages, family)})`), ", ")
  const sending = signature.returns.startsWith("Write.Write<")
    ? ` Sending it can also fail as [\`Write.send\`](${linkOf(pages, "Write.send")}) does.`
    : ""

  return `**Fails with**: ${links}.${sending}`
}

const returnsOf = (returns: string, { module, pages }: RenderContext): string => {
  const linked = (type: string) => {
    const link = linkOf(pages, type) ?? linkOf(pages, `${module}.${type}`)

    return link === undefined ? `\`${type}\`` : `[\`${type}\`](${link})`
  }
  const write = /^Write\.Write<(.+), [\w.]+(?:<.*>)?>$/u.exec(returns)?.[1]
  if (write !== undefined) {
    const value = write === "void" ? "It has no `value`." : `Its \`value\` is ${linked(write)}.`

    return `**Returns**: a write for [\`Write.send\`](${linkOf(pages, "Write.send")}). ${value}`
  }
  const value = /^Promise<(.+)>$/u.exec(returns)?.[1] ?? returns
  const [only = value, ...rest] = value.split(" | ")

  return `**Returns**: ${rest.length === 1 && rest[0] === "null" ? `${linked(only)} or \`null\`` : linked(value)}.`
}

const describe = (api: Api, context: RenderContext, name: string): string => {
  const { details, gotchas, short, whenToUse } = api.description
  const text = (value: string | null) => prose(value ?? "", context.pages, `${context.module}.${name}`)

  return blocks([
    text(short),
    text(whenToUse),
    ...api.examples.flatMap(({ body, code, title }) => [
      text(body),
      codeBlock(code, title.replace(/`/gu, ""))
    ]),
    text(details),
    ...(gotchas === null ? [] : [`**Gotchas**`, text(gotchas)])
  ])
}

// Most Effect TSDoc only points at the Promise API, and says nothing of its own.
const saysMore = (api: Api) =>
  !api.description.short.includes("in the Promise API") || api.description.details !== null
  || api.description.gotchas !== null || api.examples.length > 0

const effectNotes = ({ effect, name, promise }: Section, context: RenderContext): string => {
  if (promise === undefined || effect === undefined || !saysMore(effect)) return ""
  const isPointer = effect.description.short.includes("in the Promise API")
  const description = isPointer ? { ...effect.description, short: "" } : effect.description
  if (!isPointer && effect.description.short === promise.description.short && effect.examples.length === 0) return ""

  return `<Accordion title="In the Effect API">\n\n${
    describe({ ...effect, description }, context, name)
  }\n\n</Accordion>`
}

const parametersOf = (parameters: ReadonlyArray<Field>, context: RenderContext): string => {
  const { module, pages } = context
  const rendered = parameters.filter(({ type }) => type !== "Awakened.Awakened").map((parameter) => {
    const typeName = parameter.type.replace(/<.*>$/u, "")
    const options = parameter.name === "options" ? findType(pages, module, typeName) : undefined

    return { parameter, options }
  })
  const [first] = rendered
  if (first === undefined) return ""
  const isOnlyOptions = rendered.length === 1 && first.options !== undefined && !first.parameter.isOptional

  return blocks([
    isOnlyOptions ? "**Options**" : "**Parameters**",
    ...rendered.flatMap(({ options, parameter }) =>
      options === undefined ? [renderField({ ...parameter, api: undefined }, context, true)] : [
        ...(isOnlyOptions ? [] : [`In \`${parameter.name}\`${parameter.isOptional ? ", which can be left out" : ""}:`]),
        renderType(options, context, true)
      ]
    )
  ])
}

/** The types a type takes all its fields from, which show with it. */
const partsOf = (pages: Pages, { module, name, shape }: FoundType): ReadonlyArray<string> =>
  shape.parents.flatMap((parent) => {
    const found = findType(pages, module, parent.name, scopeOf(name))

    return found === undefined || parent.isAlternative
      ? []
      : [`${found.module}.${found.name}`, ...partsOf(pages, found)]
  })

// `getMany.Answer`: what a name declares besides the options, which its parameters show, and the errors.
const otherTypesOf = (section: Section, context: RenderContext): string => {
  const { module, pages } = context
  const options = findType(pages, module, `${section.name}.Options`)
  const shown = new Set(options === undefined || !isObject(pages, options) ? [] : partsOf(pages, options))
  const names = Arr.fromIterable(pages.get(module)?.types.keys() ?? []).filter((name) =>
    name.startsWith(`${section.name}.`) && !/\.(?:Options|Parameters|ErrorType)$/u.test(name)
    && !shown.has(`${module}.${name}`)
  )

  return blocks(names.flatMap((name) => {
    const found = findType(pages, module, name)
    const api = pages.get(module)?.module.documented.get(name)

    return found === undefined || api === undefined
      ? []
      : [`#### ${module}.${name}`, describe(api, context, name), renderType(found, context)]
  }))
}

// A page says how stable its module is, so only what differs says it again.
const stabilityOf = (api: Api, { module, pages }: RenderContext): string => {
  const { stability } = api.tags
  if (stability === pages.get(module)?.module.stability) return ""

  return `<Badge>${stability}</Badge> [What it means](/kit/stability)`
}

/** One name of a module: its heading, what it is for, examples, then its signature, options, answer and errors. */
export const renderSection = (section: Section, context: RenderContext): string => {
  const { effect, name, promise } = section
  const api = promise ?? effect
  if (api === undefined) return ""
  // Inside an Effect module, `Root` is its Promise twin.
  const [promiseCode, effectCode] = [promise, effect].map((one) => one?.signature?.replace(/\bRoot\./gu, ""))
  const code = promiseCode ?? effectCode
  const signature = code === undefined ? undefined : readSignature(code)
  const type = api.signature === null ? findType(context.pages, context.module, name) : undefined

  return blocks([
    `### ${name}`,
    stabilityOf(api, context),
    ...(promise === undefined ? ["Only in the Effect API."] : []),
    ...(effect === undefined && promise !== undefined && signature !== undefined
        && context.pages.get(context.module)?.module.imports.effect !== undefined
      ? ["Only in the Promise API."]
      : []),
    describe(api, context, name),
    ...(code === undefined ? [] : [bothApis(promiseCode, effectCode)]),
    ...(type === undefined || (type.shape.text === "" && type.shape.fields.length === 0)
      ? []
      : [renderType(
        // The fields every reason has are on the page about errors.
        section.category === "errors" ? { ...type, shape: { ...type.shape, parents: [], isObject: true } } : type,
        context
      )]),
    ...(signature === undefined ? [] : [
      parametersOf(signature.parameters, context),
      returnsOf(signature.returns, context),
      errorsOf(section, signature, effectCode === undefined ? undefined : readSignature(effectCode), context)
    ]),
    effectNotes(section, context),
    otherTypesOf(section, context),
    `[Source](${context.sourceUrl(api)})`
  ])
}
