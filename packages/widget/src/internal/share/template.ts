/** Texts with values in them, written like Handlebars: only the parts of it that a post needs, and nothing that runs code. */

/** @internal */
export type Values = Readonly<Record<string, string | null>>

type Part =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "value"; readonly name: string }
  | { readonly type: "choice"; readonly name: string; readonly known: Array<Part>; readonly unknown: Array<Part> }

const tag = /\{\{\{?\s*(#if|#unless|else|\/if|\/unless)?\s*([\w.]*)\s*\}?\}\}/gu

const parse = (template: string): ReadonlyArray<Part> => {
  const all: Array<Part> = []
  // Where the next part goes, and the choices around it that are still open.
  let into = all
  const open: Array<{ readonly before: Array<Part>; readonly other: Array<Part> }> = []
  let from = 0
  for (const found of template.matchAll(tag)) {
    const [whole, word, name = ""] = found
    if (found.index > from) into.push({ type: "text", text: template.slice(from, found.index) })
    from = found.index + whole.length
    if (word === undefined) into.push({ type: "value", name })
    else if (word === "else") into = open.at(-1)?.other ?? into
    else if (word.startsWith("/")) into = open.pop()?.before ?? into
    else {
      const [yes, no]: [Array<Part>, Array<Part>] = [[], []]
      const isIf = word === "#if"
      into.push({ type: "choice", name, known: isIf ? yes : no, unknown: isIf ? no : yes })
      open.push({ before: into, other: no })
      into = yes
    }
  }
  if (from < template.length) into.push({ type: "text", text: template.slice(from) })

  return all
}

const write = (parts: ReadonlyArray<Part>, values: Values): string =>
  parts.map((part) => {
    if (part.type === "text") return part.text
    const value = Object.hasOwn(values, part.name) ? values[part.name] ?? "" : ""
    if (part.type === "value") return value

    return write(value === "" ? part.unknown : part.known, values)
  }).join("")

/** Fills a template in. A value that is not known is empty. @internal */
export const fillTemplate = (template: string, values: Values): string => write(parse(template), values).trim()
