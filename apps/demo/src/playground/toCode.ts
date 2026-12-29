import { forStyle, type Looks } from "./looks.ts"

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

/** One look, or one for each NFT that has its own. */
const appearanceCode = ({ own, site }: Looks): string => {
  if (Object.keys(own).length === 0) return `button.appearance = ${toCode(forStyle(site))}`
  // An NFT's own look replaces the site's, except for what belongs to the site.
  const shared = (["button", "share", "words"] as const)
    .filter((part) => !isUnset(site[part]))
    .map((part) => `${part}: site.${part}`)
  const look = "looks[`${nft.chainId}:${nft.address.toLowerCase()}:${nft.tokenId}`]"

  return `
// What each NFT without a look of its own gets.
const site = ${toCode(forStyle(site))}

const looks = ${toCode(Object.fromEntries(Object.entries(own).map(([id, look]) => [id, forStyle(look)])))}

button.appearance = (nft) => {
  const own = nft === null ? undefined : ${look}

  return own === undefined ? site : ${shared.length === 0 ? "own" : `{ ...own, ${shared.join(", ")} }`}
}`
}

/** What a site writes to get these looks. */
export const snippetOf = (looks: Looks): string =>
  `import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { AwakenButton, Feature, NftSource } from "@awakened-fun/widget"

AwakenButton.define()

const button = document.createElement("awakened-button")
button.config = {
  client: Wagmi.fromConfig(wagmiConfig),
  source: NftSource.alchemy({ url: "/api/nfts" }),
  features: [Feature.nftWallet()]
}
${appearanceCode(looks)}
button.actions = { connect: () => openYourWalletDialog() }
button.account = account
document.body.append(button)`
