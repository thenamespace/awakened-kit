/**
 * What a style is made of. Each part is a file of its own, so a site loads only the style it shows, and only when it shows it. A new name in
 * `Appearance.styles` does not compile until it has all of them.
 */
import type { Style } from "../../Appearance.ts"
import type { Cue } from "../../Sound.ts"
import type { Look } from "../look/look.ts"
import type { Box, Size } from "../stage/layout.ts"
import type * as Snapshot from "../stage/snapshot.ts"
import type * as Stage from "../stage/stage.ts"

/** What it looks like before it is opened, drawn flat. Both pictures are 2 wide by 3 high. @internal */
export interface Cover {
  /** A few millimetres high, for the button. */
  readonly printSmall: (context: CanvasRenderingContext2D, look: Look) => void
  /** As large as on the stage. */
  readonly print: (context: CanvasRenderingContext2D, look: Look) => void
  /** Where it stands on the stage. */
  readonly boxIn: (size: Size) => Box
}

interface Parts {
  readonly cover: () => Promise<{ readonly cover: Cover }>
  /** The scene. */
  readonly stage: () => Promise<Pick<typeof Stage, "stageOn">>
  /** Still pictures of it, for lists. */
  readonly snapshot: () => Promise<Pick<typeof Snapshot, "drawPack">>
  /** The sounds of opening it. */
  readonly cues: ReadonlyArray<Cue>
}

/** @internal */
export const styles: Readonly<Record<Style, Parts>> = {
  card: {
    cover: () => import("./cardCover.ts"),
    stage: () => import("../stage/stage.ts"),
    snapshot: () => import("../stage/snapshot.ts"),
    cues: ["grab", "tear", "rip", "drop"]
  }
}
