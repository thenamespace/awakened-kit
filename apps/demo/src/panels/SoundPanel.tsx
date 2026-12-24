import { Sound } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { File } from "../controls/File.tsx"
import { Slider } from "../controls/Slider.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { useSettings } from "../playground/useSettings.ts"
import { labelOf } from "./choices.ts"

const voices = ["token", ...Sound.voices, null] as const

export const SoundPanel = () => {
  const [{ cues = {}, isOn = true, voice = "token", volume = 1 }, change] = useSettings("sound")

  return (
    <>
      <Toggle label="Sound" value={isOn} onChange={(value) => change({ isOn: value })} />
      <Slider label="Volume" min={0} max={1} value={volume} onChange={(value) => change({ volume: value })} />
      <Choice
        label="Voice"
        hint="It talks through an instrument. By default each NFT has one that it keeps."
        of={voices}
        value={voice}
        labelOf={(value) => value === "token" ? "Its own" : value === null ? "Silent" : labelOf(value)}
        onChange={(value) => change({ voice: value })}
      />
      <details className="grid gap-4">
        <summary className="text-[13px] font-medium text-zinc-200">Sounds of your own</summary>
        <div className="mt-4 grid gap-4">
          {Sound.cues.map((cue) => (
            <div key={cue} className="grid gap-2">
              <File
                accept="audio/*"
                label={labelOf(cue)}
                value={cues[cue] ?? null}
                onChange={(url) => change({ cues: { ...cues, [cue]: url ?? undefined } })}
              />
              <Toggle
                label="Silent"
                value={cues[cue] === null}
                onChange={(isSilent) => change({ cues: { ...cues, [cue]: isSilent ? null : undefined } })}
              />
            </div>
          ))}
        </div>
      </details>
    </>
  )
}
