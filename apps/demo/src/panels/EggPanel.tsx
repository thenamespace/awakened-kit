import { Color } from "../controls/Color.tsx"
import { File } from "../controls/File.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { FactChoice } from "./FactChoice.tsx"

export const EggPanel = () => {
  const [{ facts, ink = null, inside = null, isLifted = true, paper = null, wrap = null }, change] = useSettings("egg")

  return (
    <>
      <div className="grid gap-2">
        <Color
          label="Inside of the shell"
          value={inside}
          onChange={(value) => change({ inside: value ?? undefined })}
        />
        <Color label="Labels" value={paper} onChange={(value) => change({ paper: value ?? undefined })} />
        <Color label="Text on them" value={ink} onChange={(value) => change({ ink: value })} />
      </div>
      <Toggle
        label="Lift the character out"
        hint="Works for pictures with a plain background. Otherwise the picture stands in the egg in an oval frame."
        value={isLifted}
        onChange={(value) => change({ isLifted: value })}
      />
      <File
        label="Your picture over the whole shell"
        hint="25 wide by 28 high, with the front in the middle. It replaces the colours and the patterns."
        value={wrap}
        onChange={(url) => change({ wrap: url })}
      />
      <FactChoice value={facts} onChange={(value) => change({ facts: value })} />
    </>
  )
}
