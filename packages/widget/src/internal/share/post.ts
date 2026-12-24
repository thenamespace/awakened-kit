import type { Resolved } from "../look/resolve.ts"
import { fillTemplate, type Values } from "./template.ts"

/** @internal */
export interface Post {
  readonly text: string
  /** `null` when the site wants none. */
  readonly link: string | null
  /** Opens X with all of it filled in. */
  readonly url: string
}

/** `seed` picks one of several texts. @internal */
export const postOf = ({ hashtags, link, post, via }: Resolved["share"], values: Values, seed: number): Post => {
  const templates = typeof post === "string" ? [post] : post
  const text = fillTemplate(templates[seed % Math.max(1, templates.length)] ?? "", values)
  const target = link === null ? "" : fillTemplate(link, values)
  const query = new URLSearchParams({ text })
  if (target !== "") query.set("url", target)
  if (via !== null && via !== "") query.set("via", via.replace(/^@/u, ""))
  if (hashtags.length > 0) query.set("hashtags", hashtags.map((tag) => tag.replace(/^#/u, "")).join(","))

  // A plus is a space only to some of the apps that open this.
  return {
    text,
    link: target === "" ? null : target,
    url: `https://x.com/intent/post?${`${query}`.replaceAll("+", "%20")}`
  }
}
