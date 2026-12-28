/**
 * The way to be heard. Browsers start sound only while a press is handled, and that can be before the rest of the widget is there. So the
 * button has this, and hands it on.
 *
 * @internal
 */
export class Outlet {
  context: AudioContext | null = null

  /** Has to be called while a tap or a key press is handled. */
  open(): void {
    this.context ??= new AudioContext({ latencyHint: "interactive" })
    if (this.context.state !== "running") void this.context.resume()
  }

  close(): void {
    void this.context?.close()
    this.context = null
  }
}
