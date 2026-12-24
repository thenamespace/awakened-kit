import { resolve } from "@awakened-fun/widget/internal/look/resolve"
import { postOf } from "@awakened-fun/widget/internal/share/post"
import { fillTemplate } from "@awakened-fun/widget/internal/share/template"
import { assert, describe, it } from "@effect/vitest"

const momo = { name: "Momo", nft: "Ape #7 & <Co>", agent: null }

describe("a template", () => {
  it.each([
    ["{{name}} and {{ nft }}", "Momo and Ape #7 & <Co>"],
    ["{{{nft}}}", "Ape #7 & <Co>"],
    ["Agent {{agent}}{{typo}}{{constructor}}.", "Agent ."],
    ["{{#if agent}}#{{agent}}{{else}}no number{{/if}}", "no number"],
    ["{{#unless agent}}{{#if agent}}#{{agent}}{{else}}{{name}}{{/if}}, for now{{/unless}}", "Momo, for now"]
  ])("%s says %s", (template, expected) => {
    assert.strictEqual(fillTemplate(template, momo), expected)
  })
})

it("a post on X has the site's text, link, account and hashtags", () => {
  const { share } = resolve({
    share: {
      post: "{{name}} is up & about",
      link: "https://a.example/?x={{name}}",
      via: "@site",
      hashtags: ["#gm", "nft"]
    }
  })
  const { searchParams } = new URL(postOf(share, momo, 0).url)

  assert.deepStrictEqual(Object.fromEntries(searchParams), {
    text: "Momo is up & about",
    url: "https://a.example/?x=Momo",
    via: "site",
    hashtags: "gm,nft"
  })
})
