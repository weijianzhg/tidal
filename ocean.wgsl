// Two complex FFTs transport three real channels (height, drift x + i drift z).
// One workgroup handles a row. The second pass reads down columns.
const N = 256u;
const HALF = 128u;
const SIZES = vec3f(240.0, 48.0, 9.6);
const CHOP = vec3f(1.5, 1.65, 1.30);
const TAU = 6.28318530718;

@group(0) @binding(0) var<uniform> timing: vec4f;
@group(0) @binding(1) var<storage, read> initial: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> partials: array<vec4f>;
@group(0) @binding(3) var surface: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var<storage, read> rotations: array<vec2f>;
var<workgroup> wave: array<vec4f, 256>;

fn evolve(x: u32, y: u32, band: u32) -> vec4f {
  let k = (vec2f((vec2u(x,y) + HALF) % N) - f32(HALF)) * (TAU / SIZES[band]);
  let magnitude = max(length(k), 0.000001);
  let phase = sqrt(9.81 * magnitude) * timing.x;
  let h0 = initial[(band * N + y) * N + x];
  let h = (h0.xy + h0.zw) * cos(phase) + vec2f(h0.w - h0.y, h0.x - h0.z) * sin(phase);
  let offsets = (h.yx * vec2f(-1.0, 1.0) * k.x - h * k.y) * (CHOP[band] / magnitude);
  return vec4f(h, offsets);
}

fn transform(i: u32) {
  workgroupBarrier();
  for(var m = 1u; m < N; m *= 2u) {
    let j = i & (m - 1u);
    let left = 2u * i - j;
    let a = wave[left];
    let b = wave[left + m];
    let w = rotations[j * HALF / m];
    let t = b * w.x + b.yxwz * vec4f(-1.,1.,-1.,1.) * w.y;
    wave[left] = a + t;
    wave[left + m] = a - t;
    workgroupBarrier();
  }
}

@compute @workgroup_size(128)
fn rows(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) i: u32) {
  let j = reverseBits(i) >> 24u;
  wave[j] = evolve(i, group.x, group.y);
  wave[j + 1u] = evolve(i + HALF, group.x, group.y);
  transform(i);
  let dest = (group.y * N + group.x) * N + i;
  partials[dest] = wave[i];
  partials[dest+HALF] = wave[i+HALF];
}

@compute @workgroup_size(128)
fn columns(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) i: u32) {
  let j = reverseBits(i) >> 24u;
  let src = (group.y * N + i) * N + group.x;
  wave[j] = partials[src];
  wave[j+1u] = partials[src + HALF * N];
  transform(i);
  textureStore(surface, vec2u(group.x, i), group.y, vec4f(wave[i].zxw, 0.0));
  textureStore(surface, vec2u(group.x, i+HALF), group.y, vec4f(wave[i+HALF].zxw, 0.0));
}

@group(0) @binding(5) var field: texture_2d_array<f32>;
@group(0) @binding(6) var gradients: texture_storage_2d_array<rgba16float, write>;
fn fetch(position: vec2i, band:u32) -> vec3f {
  return textureLoad(field, position & vec2i(255), band, 0).xyz;
}

@compute @workgroup_size(8,8)
fn derivatives(@builtin(global_invocation_id) id: vec3u) {
  let xy = vec2i(id.xy);
  let x = fetch(xy + vec2i(1,0), id.z) - fetch(xy - vec2i(1,0), id.z);
  let z = fetch(xy + vec2i(0,1), id.z) - fetch(xy - vec2i(0,1), id.z);
  textureStore(gradients, xy, id.z, vec4f(x.y,z.y,x.x,z.z) * (0.5 * f32(N) / SIZES[id.z]));
}

@compute @workgroup_size(8,8)
fn downsample(@builtin(global_invocation_id) id: vec3u) {
  let xy = vec2i(id.xy * 2u);
  let mean = textureLoad(field, xy, id.z, 0)
           + textureLoad(field, xy + vec2i(1,0), id.z, 0)
           + textureLoad(field, xy + vec2i(0,1), id.z, 0)
           + textureLoad(field, xy + vec2i(1,1), id.z, 0);
  textureStore(gradients, id.xy, id.z, mean * 0.25);
}

// Dissipating whitecaps. The history is stored in the same undeformed
// coordinates as the waves, so each parcel moves with the surface.
@group(0) @binding(7) var repeatLinear: sampler;
@group(0) @binding(8) var previous: texture_2d<f32>;
@group(0) @binding(9) var breaking: texture_storage_2d<rgba16float, write>;
@group(0) @binding(10) var<uniform> foamFrame: vec4f;
@compute @workgroup_size(8,8)
fn whitecaps(@builtin(global_invocation_id) id: vec3u) {
  let q = (vec2f(id.xy)+0.5-256.0)/16.0 + foamFrame.xy;
  let d0 = textureSampleLevel(field,repeatLinear,q/SIZES.x+0.5/256.0,0,0.0);
  let d1 = textureSampleLevel(field,repeatLinear,q/SIZES.y+0.5/256.0,1,0.0);
  let d2 = textureSampleLevel(field,repeatLinear,q/SIZES.z+0.5/256.0,2,0.0);
  let jac = vec2f(1.0) + (d0.zw + d1.zw + d2.zw) * timing.z;
  let foam = 1.0-smoothstep(0.31,0.595,jac.x*jac.y);
  let pos = vec2i(id.xy)+vec2i(foamFrame.zw);
  let last = textureLoad(previous,clamp(pos,vec2i(0),vec2i(511)),0).xy;
  let strength = select(0.0,1.0,all(pos>=vec2i(0)) && all(pos<vec2i(512)));
  let life = last * strength * exp(-vec2f(1.65,0.82) * timing.y);
  textureStore(breaking,id.xy,vec4f(max(life,vec2f(foam)),0.0,0.0));
}
