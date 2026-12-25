import { OwnedNft } from "@awakened-fun/widget"
import { assert, describe, it } from "@effect/vitest"

const isUnrevealed = (name: string | null, tokenUri: string | null, url: string | null = null) =>
  OwnedNft.isUnrevealed({ name, tokenUri, image: { url, originalUrl: null } })

describe("OwnedNft.isUnrevealed", () => {
  it.each([
    ["Unrevealed agent", null],
    ["Azuki #1 (not revealed yet)", null],
    ["PRE-REVEAL", null],
    ["#12", "ipfs://bafy/unrevealed.json"],
    ["#12", "https://ipfs2.seadn.io/ipfs/bafy/hidden.json"],
    ["#12", "https://api.example.com/prereveal?id=12"]
  ])("is true for %s at %s", (name, tokenUri) => {
    assert.isTrue(isUnrevealed(name, tokenUri))
  })

  it("is true for a placeholder picture", () => {
    assert.isTrue(isUnrevealed("#12", "https://api.example.com/12", "ipfs://bafy/hidden.gif"))
  })

  it.each([
    ["Revealed #12", "ipfs://bafy/revealed/12.json"],
    ["The Unrevealing", "https://example.com/hidden/12.json"],
    ["Hidden Gems #4", "https://hidden.example.com/4"],
    [null, null]
  ])("is false for %s at %s", (name, tokenUri) => {
    assert.isFalse(isUnrevealed(name, tokenUri))
  })
})
