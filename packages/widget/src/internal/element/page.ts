/** Runs something when the page has nothing better to do. The result calls it off. @internal */
export const whenIdle = (run: () => void): () => void => {
  // Safari does not tell when it is idle.
  if (typeof window.requestIdleCallback !== "function") {
    const timer = setTimeout(run, 600)

    return () => clearTimeout(timer)
  }
  const id = window.requestIdleCallback(run, { timeout: 4000 })

  return () => window.cancelIdleCallback(id)
}

/** Whether the visitor asked for less to be downloaded. @internal */
export const savesData = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

/** Keeps the page from scrolling behind the awakening. The result lets it go. @internal */
export const lockScroll = (): () => void => {
  const { style } = document.documentElement
  const before = { overflow: style.overflow, paddingRight: style.paddingRight }
  const bar = window.innerWidth - document.documentElement.clientWidth
  style.overflow = "hidden"
  // Without its scroll bar the page would jump to the side.
  if (bar > 0) style.paddingRight = `${bar}px`

  return () => {
    style.overflow = before.overflow
    style.paddingRight = before.paddingRight
  }
}
