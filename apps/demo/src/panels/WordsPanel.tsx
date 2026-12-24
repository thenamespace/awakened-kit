import { Words } from "@awakened-fun/widget"

import { Text } from "../controls/Text.tsx"
import { usePlayground } from "../playground/Playground.tsx"

const label = (key: string) => {
  const words = key.replace(/[A-Z]/gu, (letter) => ` ${letter.toLowerCase()}`)

  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const WordsPanel = () => {
  const { appearance, change } = usePlayground()
  const words = appearance.words ?? {}

  return (
    <>
      <p className="text-xs leading-snug text-quiet">
        Every text, for another tone or another language. {"{nft}"} and {"{name}"} are filled in.
      </p>
      {(Object.keys(Words.english) as ReadonlyArray<keyof Words.Words>).map((key) => (
        <Text
          key={key}
          label={label(key)}
          value={words[key] ?? ""}
          placeholder={Words.english[key]}
          onChange={(value) => {
            const { [key]: _, ...rest } = words
            change({ words: value === "" ? rest : { ...rest, [key]: value } })
          }}
        />
      ))}
    </>
  )
}
