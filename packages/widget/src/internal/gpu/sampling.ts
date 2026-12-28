/** For the shaders that work out how light spreads on a rough sheet. @internal */
export const sampling = /* wgsl */ `
const PI = 3.14159265;
/** Points that cover a square evenly. */
fn spread(i: u32, count: u32) -> vec2f { return vec2f(f32(i) / f32(count), f32(reverseBits(i)) * 2.3283064e-10); }
`
