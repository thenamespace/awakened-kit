import type { ReferenceModule } from "./model.ts"
import type { TypeShape } from "./types.ts"

/** A page of the reference and the types its source declares. */
export interface ReferencePage {
  readonly module: ReferenceModule
  readonly types: ReadonlyMap<string, TypeShape>
  /** The anchor of each name on the page. */
  readonly anchors: ReadonlyMap<string, string>
}

/** Every page of the reference, by module name. */
export type Pages = ReadonlyMap<string, ReferencePage>

/** Where the reference is on the docs site. */
export const basePath = "/kit/reference"

const isErrorModule = (name: string) => name.endsWith("Error")

const pageOf = (pages: Pages, name: string) => {
  const page = pages.get(name)

  return page === undefined || !isErrorModule(name) ? undefined : `${basePath}/${name}`
}

// `AlreadyRegistered` alone, as "`AgentError` (`AlreadyRegistered`)" writes it. Each reason belongs to one family.
const reasonLink = (pages: Pages, name: string) => {
  for (const [module, { anchors, module: { sections } }] of pages) {
    if (isErrorModule(module) && sections.some((section) => section.name === name && section.category === "errors")) {
      return `${basePath}/${module}#${anchors.get(name)}`
    }
  }

  return undefined
}

/** The link of a name as the docs write it: `Write.send`, `Nft.Nft`, `AgentError` or a reason such as `NotHolder`. */
export const linkOf = (pages: Pages, name: string): string | undefined => {
  const [module = "", member] = name.replace(/\(.*\)$/u, "").split(".")
  if (member === undefined) {
    return /^[A-Z]\w+$/u.test(module)
      ? pageOf(pages, module) ?? reasonLink(pages, module)
      : undefined
  }
  const anchor = pages.get(module)?.anchors.get(member)

  return anchor === undefined ? undefined : `${basePath}/${module}#${anchor}`
}

/**
 * Text for an MDX page: the names of the SDK become links to the reference, and the characters MDX reads as JSX or as
 * expressions are escaped. Code stays as it is.
 */
export const prose = (text: string, pages: Pages, self?: string): string =>
  text
    .split(/(```[\s\S]*?```|\[`[^`\n]*`\]|`[^`\n]*`)/u)
    .map((part, index) => {
      if (index % 2 === 0) return part.replace(/[{}<]/gu, (character) => `\\${character}`)
      const name = /^`([^`]+)`$/u.exec(part)?.[1]
      const link = name === undefined || name === self ? undefined : linkOf(pages, name)

      return link === undefined ? part : `[${part}](${link})`
    })
    .join("")
