/** The egg: a shell with somebody in it, and the labels that are put on it once they are awake. */
import { Node } from "../../gpu/node.ts"
import { textureOf } from "../../gpu/texture.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { createEyes } from "./eyes.ts"
import { createFigure } from "./figure.ts"
import { papers, printLabel, printName, printShell, tallFor } from "./print.ts"
import { printed } from "./shape.ts"
import { createShell } from "./shell.ts"

/** Points of the print to one unit of the egg. */
const fine = 460

/** @internal */
export const createEgg = () => {
  const print = makeCanvas(printed.w * fine, printed.h * fine)
  const name = makeCanvas(papers.name.w, papers.name.h)
  const facts = makeCanvas(papers.facts.w, papers.facts.h)
  const maps = {
    uPrint: textureOf(print.canvas, { isColour: true }),
    uName: textureOf(name.canvas, { isColour: true }),
    uFacts: textureOf(facts.canvas, { isColour: true })
  }
  // From the back to the front: the inside, who is in it, and the shell in front of them.
  const shell = createShell(maps, { inside: 11, outside: 14 })
  const eyes = createEyes({ eyes: 12, shine: 15 })
  const figure = createFigure(13)
  // Only the shell turns. Who is in it goes on looking out.
  const group = new Node().add(shell.group, eyes.mesh, eyes.shine, figure.mesh)
  let look: Look | null = null

  return {
    group,
    shell,
    eyes,
    figure,
    /** Whole again, or as it is once somebody woke up in it. */
    reset: (isAwake: boolean): void => {
      shell.reset()
      const { uIsOpen, uNamed, uTold } = shell.uniforms
      uIsOpen.value = isAwake ? 1 : 0
      uNamed.value = isAwake ? 1 : 0
      uTold.value = isAwake ? 1 : 0
      figure.uniforms.uHeat.value = 0
      figure.mesh.isVisible = isAwake
      eyes.mesh.isVisible = false
    },
    setLook: (next: Look): void => {
      look = next
      printShell(print.context, next)
      maps.uPrint.touch()
      shell.setLook(next)
      eyes.setLook(next)
      figure.setLook(next)
    },
    print: (face: Face): void => {
      if (look === null) return
      printName(name.context, look, face)
      maps.uName.touch()
      // The back cannot be seen while somebody types.
      if (face.caret !== undefined) return
      printLabel(facts.context, look, face)
      maps.uFacts.touch()
      shell.uniforms.uTall.value = tallFor(face.facts.length)
    },
    dispose: (): void => {
      shell.dispose()
      eyes.dispose()
      figure.dispose()
      for (const map of Object.values(maps)) map.dispose()
    }
  }
}
