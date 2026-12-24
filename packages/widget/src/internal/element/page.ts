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
