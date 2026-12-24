/** @internal */
export interface Canvas {
  readonly canvas: HTMLCanvasElement
  readonly context: CanvasRenderingContext2D
}

/** @internal */
export const makeCanvas = (
  width: number,
  height: number,
  options?: CanvasRenderingContext2DSettings
): Canvas => {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext("2d", options)
  if (context === null) throw new Error("This browser has no 2D canvas.")

  return { canvas, context }
}
