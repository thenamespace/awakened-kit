import type { Appearance } from "@awakened-fun/widget"

import { Hint } from "../controls/Field.tsx"
import { PackGrid } from "../controls/PackGrid.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { styles } from "./choices.ts"

export const StylePanel = () => {
  const { change, look: { style = "card" }, nft } = usePlayground()

  return (
    <>
      <Hint>What the NFT wakes up in. Each has its own settings. Colours and light work with both.</Hint>
      <PackGrid
        choices={styles}
        nft={nft}
        value={style}
        onChoose={({ key }) => change({ style: key as Appearance.Style })}
      />
    </>
  )
}
