import { Array as Arr, Order } from "effect"

import { basePath, linkOf, type Pages, prose } from "./links.ts"
import type { ReferenceModule, Section } from "./model.ts"
import { bothApis, type RenderContext, renderSection } from "./section.ts"

/** The categories in the order a page shows them, with their headings: what runs first, then what it works with. */
const categories: ReadonlyArray<readonly [string, string]> = [
  ["constructors", "Constructors"],
  ["layers", "Layers"],
  ["services", "Services"],
  ["reading", "Reading"],
  ["writing", "Writing"],
  ["sending", "Sending"],
  ["progress", "Progress"],
  ["routes", "Routes"],
  ["signing", "Signing"],
  ["payments", "Paying"],
  ["selling", "Getting paid"],
  ["encoding", "Encoding"],
  ["decoding", "Decoding"],
  ["combinators", "Combining"],
  ["getters", "Getters"],
  ["validation", "Checking"],
  ["constants", "Constants"],
  ["errors", "Errors"],
  ["guards", "Guards"],
  ["type IDs", "Type IDs"],
  ["models", "Types"]
]

/** The sections of a module by the heading they are under, in the order of the page. */
const groupsOf = (module: ReferenceModule): ReadonlyArray<readonly [string, ReadonlyArray<Section>]> => {
  const known = new Set(categories.map(([category]) => category))
  const others = Arr.dedupe(module.sections.map(({ category }) => category).filter((category) => !known.has(category)))

  return [...others.map((category) => [category, category] as const), ...categories]
    .map(([category, title]) =>
      [
        title,
        // An error module's own error leads its reasons.
        Arr.sortWith(
          module.sections.filter((section) => section.category === category),
          (section) => section.name === module.name ? 0 : 1,
          Order.Number
        )
      ] as const
    )
    .filter(([, sections]) => sections.length > 0)
}

/** The anchor the site gives each name of a page. A name written twice, such as `star` and `Star`, gets a number. */
export const anchorsOf = (module: ReferenceModule): ReadonlyMap<string, string> => {
  const taken = new Map<string, number>()
  const anchorOf = (heading: string) => {
    const slug = heading.toLowerCase().replace(/\s+/gu, "-")
    const count = (taken.get(slug) ?? 0) + 1
    taken.set(slug, count)

    return count === 1 ? slug : `${slug}-${count}`
  }

  return new Map(
    groupsOf(module).flatMap(([title, sections]) => {
      anchorOf(title)

      return sections.map((section) => [section.name, anchorOf(section.name)] as const)
    })
  )
}

const summaryOf = (module: ReferenceModule): string =>
  (module.description.split(/\n\s*\n/u)[0] ?? "").replace(/\s+/gu, " ").trim()

const longestDescription = 160

/** What a search result shows, and the page under its title: as many whole sentences of the summary as fit. */
const metaDescriptionOf = (module: ReferenceModule): string => {
  const [first = "", ...sentences] = summaryOf(module).split(/(?<=\.) (?=[A-Z])/u)

  return sentences.reduce(
    (text, sentence) => `${text} ${sentence}`.length <= longestDescription ? `${text} ${sentence}` : text,
    first
  )
}

/** The module's description after what the page shows under its title already. */
const introductionOf = (module: ReferenceModule): string => {
  const [, ...details] = module.description.split(/\n\s*\n/u)
  const rest = summaryOf(module).slice(metaDescriptionOf(module).length).trim()

  return Arr.join([rest, ...details].filter((part) => part !== "" && part !== "**Details**"), "\n\n")
}

const isListed = ({ effect, promise }: Section) => ((promise ?? effect)?.signature ?? null) !== null

const contentsOf = (module: ReferenceModule, pages: Pages): string => {
  const isErrors = module.name.endsWith("Error")
  const listed = groupsOf(module)
    .flatMap(([, sections]) => sections)
    .filter((section) => isErrors ? section.category === "errors" && section.name !== module.name : isListed(section))
  if (listed.length === 0) return ""
  const rows = listed.map((section) => {
    const short = (section.promise ?? section.effect)?.description.short.replace(/\s+/gu, " ").replace(/\|/gu, "\\|") ??
      ""

    return `| [\`${section.name}\`](${linkOf(pages, `${module.name}.${section.name}`)}) | ${prose(short, pages)} |`
  })

  return Arr.join([
    `| ${isErrors ? "Reason" : "Function"} | What it ${isErrors ? "means" : "does"} |`,
    "| --- | --- |",
    ...rows
  ], "\n")
}

/** A module's page: what it is for, its import, a list of its functions, then each of its names. */
export const renderModulePage = (module: ReferenceModule, context: RenderContext): string => {
  const { pages } = context
  const tag = module.stability === "stable" ? [] : [`tag: "${module.stability.toUpperCase()}"`]
  const title = module.name.endsWith("Error") ? "Reasons" : undefined
  const parts = [
    Arr.join([
      "---",
      `title: "${module.name}"`,
      `description: ${JSON.stringify(metaDescriptionOf(module).replace(/`/gu, ""))}`,
      ...tag,
      "---"
    ], "\n"),
    prose(introductionOf(module), pages),
    bothApis(module.imports.promise, module.imports.effect),
    ...(title === undefined
      ? []
      : [`An error of this family has one of these reasons. [Handle errors](/kit/errors) shows how to read them.`]),
    contentsOf(module, pages),
    ...groupsOf(module).flatMap(([heading, sections]) => [
      `## ${heading}`,
      ...sections.map((section) => renderSection(section, context))
    ])
  ]

  return `${Arr.join(parts.filter((part) => part !== ""), "\n\n")}\n`
}

/** The first page of the reference: every module with its summary, in the groups of the site's sidebar. */
export const renderIndex = (
  groups: ReadonlyArray<{ readonly title: string; readonly modules: ReadonlyArray<string> }>,
  pages: Pages
): string => {
  const parts = [
    `---\ntitle: "API reference"\nsidebarTitle: "All modules"\ndescription: "Every public module of @awakened-fun/sdk: its functions, options, types and errors, in the Promise and the Effect API. Generated from the source."\n---`,
    "Each page covers one module of `@awakened-fun/sdk`, in its Promise API and its Effect API. The pages are made from the comments in the source, so they say what the code does.",
    "A module marked unstable or experimental can still change. [Stability](/kit/stability) says how.",
    ...groups.flatMap(({ modules, title }) => [
      `## ${title}`,
      Arr.join(
        modules.flatMap((name) => {
          const page = pages.get(name)

          return page === undefined ? [] : [`- [${name}](${basePath}/${name}): ${prose(summaryOf(page.module), pages)}`]
        }),
        "\n"
      )
    ])
  ]

  return `${Arr.join(parts, "\n\n")}\n`
}
