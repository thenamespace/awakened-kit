/**
 * What a style is made of. Each part is a file of its own, so a site loads only the style it shows, and only when it shows it. A new name in
 * `Appearance.styles` does not compile until it has all of them.
 */
import type { Style } from "../../Appearance.ts"
import type { Cue } from "../../Sound.ts"
import type { Look } from "../look/look.ts"
import type { Box, Size } from "../stage/layout.ts"
import type * as Portrait from "./card/portrait.ts"
import type * as Snapshot from "./card/snapshot.ts"
import type { CardStage } from "./card/stage.ts"

/** What it looks like before it is opened, drawn flat. Both pictures are 2 wide by 3 high. @internal */
export interface Cover {
  /** A few millimetres high, for the button. */
  readonly printSmall: (context: CanvasRenderingContext2D, look: Look) => void
  /** As large as on the stage. */
  readonly print: (context: CanvasRenderingContext2D, look: Look) => void
  /** Where it stands on the stage. */
  readonly boxIn: (size: Size) => Box
}

/** The scene. `style` tells which one it is. @internal */
export type Stage = CardStage

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. */
type StageOn = (canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) => Promise<Stage>

interface Parts {
  readonly cover: () => Promise<{ readonly cover: Cover }>
  readonly stage: () => Promise<{ readonly stageOn: StageOn }>
  /** Still pictures of it before it is opened, for lists. */
  readonly snapshot: () => Promise<Pick<typeof Snapshot, "drawClosed">>
  /** A still picture of it awake, to share. */
  readonly portrait: () => Promise<Pick<typeof Portrait, "drawPortrait">>
  /** The sounds of opening it. */
  readonly cues: ReadonlyArray<Cue>
}

/** @internal */
export const styles: Readonly<Record<Style, Parts>> = {
  card: {
    cover: () => import("./card/cover.ts"),
    stage: () => import("./card/stage.ts"),
    snapshot: () => import("./card/snapshot.ts"),
    portrait: () => import("./card/portrait.ts"),
    cues: ["grab", "tear", "rip", "drop"]
  }
}
