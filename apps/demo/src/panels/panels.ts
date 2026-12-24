import type { AwakenButton } from "@awakened-fun/widget"
import type { ComponentType } from "react"

import { AnswersPanel } from "./AnswersPanel.tsx"
import { CardPanel } from "./CardPanel.tsx"
import { CodePanel } from "./CodePanel.tsx"
import { ColorsPanel } from "./ColorsPanel.tsx"
import { EyesPanel } from "./EyesPanel.tsx"
import { LightPanel } from "./LightPanel.tsx"
import { MaterialPanel } from "./MaterialPanel.tsx"
import { NftPanel } from "./NftPanel.tsx"
import { ButtonPanel, PagePanel } from "./PagePanel.tsx"
import { PatternPanel } from "./PatternPanel.tsx"
import { PresetPanel } from "./PresetPanel.tsx"
import { PrintPanel } from "./PrintPanel.tsx"
import { SoundPanel } from "./SoundPanel.tsx"
import { WordsPanel } from "./WordsPanel.tsx"

/** What the preview shows: a step, or the button on its page. */
export type View = AwakenButton.Step | "button"

export interface Panel {
  readonly name: string
  readonly Fields: ComponentType
  /** Where its settings can be seen. */
  readonly views: ReadonlyArray<View>
}

export const panels: ReadonlyArray<Panel> = [
  { name: "Preset", Fields: PresetPanel, views: [] },
  { name: "NFT", Fields: NftPanel, views: [] },
  { name: "Colours", Fields: ColorsPanel, views: [] },
  { name: "Pattern", Fields: PatternPanel, views: ["sealed", "asleep"] },
  { name: "Material", Fields: MaterialPanel, views: ["sealed"] },
  { name: "Print", Fields: PrintPanel, views: ["sealed"] },
  { name: "Eyes", Fields: EyesPanel, views: ["sealed", "asleep"] },
  { name: "Card", Fields: CardPanel, views: ["awake", "naming"] },
  { name: "Light", Fields: LightPanel, views: ["awake", "naming", "waking"] },
  { name: "Button", Fields: ButtonPanel, views: ["button"] },
  { name: "Page", Fields: PagePanel, views: [] },
  { name: "Sound", Fields: SoundPanel, views: [] },
  { name: "Words", Fields: WordsPanel, views: [] },
  { name: "Answers", Fields: AnswersPanel, views: [] },
  { name: "Code", Fields: CodePanel, views: [] }
]
