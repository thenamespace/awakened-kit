import { Sound } from "@awakened-fun/widget"
import { Collapsible } from "@base-ui/react/collapsible"
import { ChevronDown } from "lucide-react"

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
      <Collapsible.Root className="border-t border-line pt-3">
        <Collapsible.Trigger className="group flex h-9 w-full items-center justify-between rounded-lg text-[13px] font-medium text-zinc-200">
          Sounds of your own
          <ChevronDown className="size-4 text-quiet transition-transform duration-200 group-data-panel-open:rotate-180" />
        </Collapsible.Trigger>
        <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
          <div className="grid gap-4 pt-3">
            {Sound.cues.map((cue) => (
              <div key={cue} className="grid gap-1">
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
        </Collapsible.Panel>
      </Collapsible.Root>
    </>
  )
}
