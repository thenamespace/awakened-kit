import { Design, type OwnedNft } from "@awakened-fun/widget"
import { useEffect, useState } from "react"

/** The best looks for an NFT and a taste. The ones for another taste stay until the new ones are there. */
export const useSuggestions = (
  nft: OwnedNft.OwnedNft,
  taste: Design.Taste,
  count: number
): ReadonlyArray<Design.Design> => {
  const [made, setMade] = useState<
    { readonly nft: OwnedNft.OwnedNft; readonly designs: ReadonlyArray<Design.Design> } | null
  >(null)

  useEffect(() => {
    let isWanted = true
    void Design.suggest(nft, { count, appearance: { taste } }).then((designs) => {
      if (isWanted) setMade({ nft, designs })
    })

    return () => {
      isWanted = false
    }
  }, [count, nft, taste])

  return made?.nft === nft ? made.designs : []
}
