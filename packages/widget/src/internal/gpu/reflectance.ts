/** How much a rough sheet sends back, by how rough it is and how flat it is seen. It is the same for every look, so it is worked out once. */
import { type Gpu, keep } from "./device.ts"
import { sampling } from "./sampling.ts"
import * as usage from "./usage.ts"

const size = 32

const code = /* wgsl */ `${sampling}
@group(0) @binding(0) var into: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn table(@builtin(global_invocation_id) id: vec3u) {
  let at = (vec2f(id.xy) + .5) / ${size}.;
  let alpha = at.x * at.x;
  let a2 = alpha * alpha;
  let v = vec3f(sqrt(1. - at.y * at.y), 0., at.y);
  var sum = vec2f(0.);
  for (var i = 0u; i < 512u; i++) {
    let x = spread(i, 512u);
    let c = sqrt((1. - x.y) / (1. + (a2 - 1.) * x.y));
    let s = sqrt(1. - c * c);
    let h = vec3f(s * cos(2. * PI * x.x), s * sin(2. * PI * x.x), c);
    let vh = max(dot(v, h), 0.);
    let l = 2. * vh * h.z - v.z;
    if (l <= 0.) { continue; }
    let seen = .5 / (l * sqrt(a2 + (1. - a2) * v.z * v.z) + v.z * sqrt(a2 + (1. - a2) * l * l));
    let g = 4. * l * seen * vh / max(h.z, 1e-4);
    let f = pow(1. - vh, 5.);
    sum += vec2f(1. - f, f) * g;
  }
  textureStore(into, id.xy, vec4f(sum / 512., 0., 1.));
}`

/** The part of the colour it has, and what is added in white. @internal */
export const reflectanceTable = (gpu: Gpu): GPUTexture =>
  keep(gpu, "reflectance", () => {
    const { device } = gpu
    const texture = device.createTexture({
      format: "rgba16float",
      size: [size, size],
      usage: usage.texture.storage | usage.texture.read
    })
    const pipeline = device.createComputePipeline({
      layout: "auto",
      compute: { module: device.createShaderModule({ code }) }
    })
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: texture.createView() }]
      })
    )
    pass.dispatchWorkgroups(size / 8, size / 8)
    pass.end()
    device.queue.submit([encoder.finish()])

    return texture
  })
