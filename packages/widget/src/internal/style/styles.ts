/**
 * What a style is made of. Each part is a file of its own, so a site loads only the style it shows, and only when it shows it. A new name in
 * `Appearance.styles` does not compile until it has all of them.
 */
import type { Style } from "../../Appearance.ts"
import type { Cue } from "../../Sound.ts"
import type { Look } from "../look/look.ts"
import type { Face } from "../print/card.ts"
import type { Box, Size } from "../stage/layout.ts"
import type { Pose } from "../stage/portrait.ts"
import type { CardStage } from "./card/stage.ts"
import type { EggStage } from "./egg/stage.ts"
import type { IceStage } from "./ice/stage.ts"

type Print = (context: CanvasRenderingContext2D, look: Look) => void

/** What it looks like before it is opened, drawn flat. @internal */
export interface Cover {
  /** The size of what sticks out of the button, in pixels. */
  readonly small: { readonly w: number; readonly h: number }
  /** A few millimetres high, for the button. */
  readonly printSmall: Print
  /** The same, once somebody woke up in it. */
  readonly printAwake: Print
  /** As large as on the stage. */
  readonly print: Print
  /** Where it stands on the stage. */
  readonly boxIn: (size: Size) => Box
}

/** The scene. `style` tells which one it is. @internal */
export type Stage = CardStage | EggStage | IceStage

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. */
type StageOn = (canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) => Promise<Stage>

interface Parts {
  readonly cover: () => Promise<{ readonly cover: Cover }>
  readonly stage: () => Promise<{ readonly stageOn: StageOn }>
  /** Still pictures of it before it is opened, for lists. */
  readonly snapshot: () => Promise<{ readonly drawClosed: (look: Look, width: number) => Promise<HTMLCanvasElement> }>
  /** A still picture of it awake, to share. */
  readonly portrait: () => Promise<
    { readonly drawPortrait: (look: Look, face: Face, pose: Pose) => Promise<HTMLCanvasElement> }
  >
  /** The sounds only this style has. */
  readonly cues: {
    readonly open: ReadonlyArray<Cue>
    /** Somebody stirs in it. */
    readonly stir: Cue | null
    /** It gives way, under the sound of the light. */
    readonly burst: Cue | null
  }
}

/** @internal */
export const styles: Readonly<Record<Style, Parts>> = {
  card: {
    cover: () => import("./card/cover.ts"),
    stage: () => import("./card/stage.ts"),
    snapshot: () => import("./card/snapshot.ts"),
    portrait: () => import("./card/portrait.ts"),
    cues: { open: ["grab", "tear", "rip", "drop"], stir: null, burst: null }
  },
  egg: {
    cover: () => import("./egg/cover.ts"),
    stage: () => import("./egg/stage.ts"),
    snapshot: () => import("./egg/snapshot.ts"),
    portrait: () => import("./egg/portrait.ts"),
    cues: { open: ["crack", "shell"], stir: "knock", burst: "shatter" }
  },
  ice: {
    cover: () => import("./ice/cover.ts"),
    stage: () => import("./ice/stage.ts"),
    snapshot: () => import("./ice/snapshot.ts"),
    portrait: () => import("./ice/portrait.ts"),
    cues: { open: ["frost", "melt"], stir: "creak", burst: "smash" }
  }
}
