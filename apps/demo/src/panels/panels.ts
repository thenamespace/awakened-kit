import type { Appearance, AwakenButton } from "@awakened-fun/widget"
import {
  AppWindow,
  CreditCard,
  Egg,
  Eye,
  Layers,
  LayoutGrid,
  type LucideIcon,
  MessageSquareText,
  MousePointerClick,
  Palette,
  Shapes,
  Share2,
  Snowflake,
  Sparkles,
  Sun,
  SwatchBook,
  Type,
  Volume2,
  Wallet
} from "lucide-react"
import type { ComponentType } from "react"

import type { Look } from "../playground/looks.ts"
import { AnswersPanel } from "./AnswersPanel.tsx"
import { AutoPanel } from "./AutoPanel.tsx"
import { ButtonPanel } from "./ButtonPanel.tsx"
import { CardPanel } from "./CardPanel.tsx"
import { ColorsPanel } from "./ColorsPanel.tsx"
import { EggPanel } from "./EggPanel.tsx"
import { EyesPanel } from "./EyesPanel.tsx"
import { IcePanel } from "./IcePanel.tsx"
import { LightPanel } from "./LightPanel.tsx"
import { MaterialPanel } from "./MaterialPanel.tsx"
import { PagePanel } from "./PagePanel.tsx"
import { PatternPanel } from "./PatternPanel.tsx"
import { PresetPanel } from "./PresetPanel.tsx"
import { PrintPanel } from "./PrintPanel.tsx"
import { SharePanel } from "./SharePanel.tsx"
import { SoundPanel } from "./SoundPanel.tsx"
import { StylePanel } from "./StylePanel.tsx"
import { WordsPanel } from "./WordsPanel.tsx"

/** What the preview shows: a step, or the button on its page. */
export type View = AwakenButton.Step | "button"

export interface Panel {
  readonly name: string
  readonly Icon: LucideIcon
  readonly Fields: ComponentType
  /** Where its settings can be seen. */
  readonly views: ReadonlyArray<View>
  /** The part of the look it changes, when it is one that can be put back. */
  readonly part: Exclude<keyof Look, "preset" | "taste"> | null
  /** Whose settings they are: an NFT can have its own, or there is one for the site. */
  readonly of: "look" | "site" | "demo"
  /** The styles that have it. Without any it is for every style. */
  readonly styles?: ReadonlyArray<Appearance.Style>
}

export const panels: ReadonlyArray<Panel> = [
  { name: "Style", Icon: SwatchBook, Fields: StylePanel, views: ["sealed"], part: null, of: "look" },
  { name: "Auto", Icon: Sparkles, Fields: AutoPanel, views: ["sealed", "asleep"], part: null, of: "look" },
  { name: "Presets", Icon: LayoutGrid, Fields: PresetPanel, views: [], part: null, of: "look" },
  { name: "Colours", Icon: Palette, Fields: ColorsPanel, views: [], part: "colors", of: "look" },
  {
    name: "Pattern",
    Icon: Shapes,
    Fields: PatternPanel,
    views: ["sealed", "asleep"],
    part: "pattern",
    of: "look",
    styles: ["card", "egg"]
  },
  {
    name: "Material",
    Icon: Layers,
    Fields: MaterialPanel,
    views: ["sealed"],
    part: "material",
    of: "look",
    styles: ["card", "egg"]
  },
  { name: "Print", Icon: Type, Fields: PrintPanel, views: ["sealed"], part: "print", of: "look" },
  { name: "Eyes", Icon: Eye, Fields: EyesPanel, views: ["sealed", "asleep"], part: "eyes", of: "look" },
  {
    name: "Card",
    Icon: CreditCard,
    Fields: CardPanel,
    views: ["awake", "naming"],
    part: "card",
    of: "look",
    styles: ["card"]
  },
  { name: "Egg", Icon: Egg, Fields: EggPanel, views: ["awake", "naming"], part: "egg", of: "look", styles: ["egg"] },
  { name: "Ice", Icon: Snowflake, Fields: IcePanel, views: ["sealed"], part: "ice", of: "look", styles: ["ice"] },
  { name: "Light", Icon: Sun, Fields: LightPanel, views: ["awake", "naming", "waking"], part: "light", of: "look" },
  { name: "Page", Icon: AppWindow, Fields: PagePanel, views: [], part: "page", of: "look" },
  { name: "Sound", Icon: Volume2, Fields: SoundPanel, views: [], part: "sound", of: "look" },
  { name: "Button", Icon: MousePointerClick, Fields: ButtonPanel, views: ["button"], part: "button", of: "site" },
  { name: "Share", Icon: Share2, Fields: SharePanel, views: ["awake"], part: "share", of: "site" },
  { name: "Texts", Icon: MessageSquareText, Fields: WordsPanel, views: [], part: "words", of: "site" },
  { name: "Wallet", Icon: Wallet, Fields: AnswersPanel, views: [], part: null, of: "demo" }
]
