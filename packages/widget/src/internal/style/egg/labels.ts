/** Where the labels are on the egg. */

/**
 * The labels. Each lies as if it was seen from the front while the egg leans by `lean`, so its text is straight then. `y` is how high its
 * middle is seen, `w` and `h` are half its size, and `bow` is how far its ends come up. The first has the name, the other the facts.
 *
 * @internal
 */
export const labels = {
  name: { lean: 0.05, y: -0.605, w: 0.47, h: 0.155, round: 0.155, bow: 0.16 },
  facts: { lean: -0.6, y: -0.4, w: 0.55, h: 0.265, round: 0.06, bow: 0.03 }
} as const
