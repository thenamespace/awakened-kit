import type { Appearance } from "@awakened-fun/widget"

const isPlain = (value: unknown): value is object => typeof value === "object" && value !== null

const isUnset = (value: unknown): boolean =>
  value === undefined || (isPlain(value) && !Array.isArray(value) && Object.values(value).every(isUnset))

/** A value as it is written in JavaScript, without what is not set. */
export const toCode = (value: unknown, indent = ""): string => {
  if (typeof value === "function") return value.toString().replaceAll("\n", `\n${indent}`)
  if (!isPlain(value)) return JSON.stringify(value) ?? "undefined"
  const deeper = `${indent}  `
  const [open, close, lines] = Array.isArray(value)
    ? ["[", "]", value.map((item) => toCode(item, deeper))]
    : [
      "{",
      "}",
      Object.entries(value)
        .filter(([, item]) => !isUnset(item))
        .map(([key, item]) => `${/^[a-z_$][\w$]*$/iu.test(key) ? key : JSON.stringify(key)}: ${toCode(item, deeper)}`)
    ]
  if (lines.length === 0) return open + close
  const short = `${open}${open === "{" ? " " : ""}${lines.join(", ")}${open === "{" ? " " : ""}${close}`
  if (short.length + indent.length < 76 && !short.includes("\n")) return short

  return `${open}\n${lines.map((line) => deeper + line).join(",\n")}\n${indent}${close}`
}

/** What a site writes to get this look. */
export const snippetOf = (appearance: Appearance.Appearance): string =>
  `import { AwakenButton } from "@awakened-fun/widget"

AwakenButton.define()

const button = document.createElement("awakened-button")
button.nfts = nfts
button.appearance = ${toCode(appearance)}
button.actions = { connect, awaken, name }
document.body.append(button)`
