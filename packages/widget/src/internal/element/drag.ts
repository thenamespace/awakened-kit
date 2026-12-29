/** One finger, followed. Positions are in the pixels of `root`. */

/** @internal */
export interface DragPoint {
  readonly x: number
  readonly y: number
  /** How far it has come since it went down. */
  readonly dx: number
  readonly dy: number
  /** Since the last event, and the speed over the last 80 ms, in pixels a second. */
  readonly stepX: number
  readonly stepY: number
  readonly vx: number
}

/** @internal */
export interface DragHandlers {
  readonly onStart?: (at: Pick<DragPoint, "x" | "y">) => void
  readonly onMove: (at: DragPoint) => void
  /** `isTap`: it never really moved. `isLost`: the page took the finger to scroll. `on`: what was taken hold of. */
  readonly onEnd: (
    at: DragPoint,
    how: { readonly isTap: boolean; readonly isLost: boolean; readonly on: EventTarget | null }
  ) => void
}

interface Trail {
  readonly x: number
  readonly y: number
  readonly t: number
}

/** @internal */
export class Drag {
  private readonly root: () => HTMLElement | null
  private readonly handlers: DragHandlers
  private wasTap = true
  private held: { readonly id: number; readonly x: number; readonly y: number; readonly trail: Array<Trail> } | null =
    null

  constructor(root: () => HTMLElement | null, handlers: DragHandlers) {
    this.root = root
    this.handlers = handlers
  }

  readonly down = (event: PointerEvent): void => {
    const root = this.root()
    if (root === null || this.held !== null || event.button !== 0) return
    const box = root.getBoundingClientRect()
    const [x, y] = [event.clientX - box.left, event.clientY - box.top]
    this.held = { id: event.pointerId, x, y, trail: [{ x, y, t: event.timeStamp }] }
    if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId)
    this.handlers.onStart?.({ x, y })
  }

  readonly move = (event: PointerEvent): void => {
    const at = this.read(event)
    if (at !== null) this.handlers.onMove(at)
  }

  readonly up = (event: PointerEvent): void => this.finish(event, false)

  readonly lose = (event: PointerEvent): void => this.finish(event, true)

  /** Letting go of a link after a drag is not a click on it. */
  readonly click = (event: MouseEvent): void => {
    if (!this.wasTap && event.detail > 0) event.preventDefault()
  }

  private finish(event: PointerEvent, isLost: boolean): void {
    const at = this.read(event)
    if (at === null) return
    this.held = null
    this.wasTap = !isLost && Math.hypot(at.dx, at.dy) < 7
    this.handlers.onEnd(at, { isTap: this.wasTap, isLost, on: event.currentTarget })
  }

  private read(event: PointerEvent): DragPoint | null {
    const { held } = this
    const root = this.root()
    if (root === null || held?.id !== event.pointerId) return null
    const box = root.getBoundingClientRect()
    const now = { x: event.clientX - box.left, y: event.clientY - box.top, t: event.timeStamp }
    const last = held.trail.at(-1) ?? now
    held.trail.push(now)
    while (held.trail.length > 2 && now.t - (held.trail[0]?.t ?? 0) > 80) held.trail.shift()
    const oldest = held.trail[0] ?? now
    const seconds = Math.max(0.008, (now.t - oldest.t) / 1000)

    return {
      x: now.x,
      y: now.y,
      dx: now.x - held.x,
      dy: now.y - held.y,
      stepX: now.x - last.x,
      stepY: now.y - last.y,
      vx: (now.x - oldest.x) / seconds
    }
  }
}
