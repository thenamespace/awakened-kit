/** The pack, in units of its own. `strip` is the end that comes off, and `band` the tape along its lower edge. @internal */
export const pack = { w: 252, h: 378, strip: 58, band: 17 } as const

/** Where the middle of the eyes is on the pack, as a part of its height. @internal */
export const eyesAt = 0.45

/** The card. `plate` is the part under the picture. @internal */
export const card = { w: 630, h: 880, plate: 250 } as const
