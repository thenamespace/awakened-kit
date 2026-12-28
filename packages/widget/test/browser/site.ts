/** A page with the button on it, as a site has it. */
import { AwakenButton, OwnedNft } from "@awakened-fun/widget"
import * as Schema from "effect/Schema"

/** A picture that needs no network. */
const picture = (() => {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 240
  const context = canvas.getContext("2d")!
  context.fillStyle = "#4aa877"
  context.fillRect(0, 0, 240, 240)
  context.fillStyle = "#f9a03c"
  context.beginPath()
  context.arc(120, 130, 70, 0, 7)
  context.fill()

  return canvas.toDataURL()
})()

export const nftOf = (tokenId: number): OwnedNft.OwnedNft =>
  Schema.decodeUnknownSync(OwnedNft.OwnedNft)({
    chainId: 1,
    address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d",
    tokenId: `${tokenId}`,
    name: `Toad #${tokenId}`,
    image: { url: picture }
  })

/** Puts the button on the page. The result takes it away. */
export const put = (properties: Partial<AwakenButton.AwakenButton>) => {
  AwakenButton.define()
  const button = document.createElement(AwakenButton.tagName) as AwakenButton.AwakenButton
  Object.assign(button, properties)
  document.body.append(button)

  return {
    button,
    /** What the next event of this kind says. */
    told: <A>(event: string): Promise<A> =>
      new Promise((resolve) =>
        button.addEventListener(event, (told) => resolve((told as CustomEvent<A>).detail), { once: true })
      ),
    [Symbol.dispose]: () => button.remove()
  }
}
