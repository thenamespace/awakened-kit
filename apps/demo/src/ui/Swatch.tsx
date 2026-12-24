/** A colour as a small tile. */
export const Swatch = ({ color }: { readonly color: string | null }) => (
  <span
    className="block size-5 rounded-md shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"
    style={color === null
      ? { background: "conic-gradient(from 90deg, #ff5d8f, #ffd23f, #3bceac, #4d7cfe, #b45dff, #ff5d8f)" }
      : { background: color }}
  />
)
