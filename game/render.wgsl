struct Camera {
  eye: vec4f,
  forward: vec4f,
  right: vec4f,
  up: vec4f,
  frame: vec4f,
  weather: vec4f,
  boat: vec4f,
  beam: vec4f,
  mast: vec4f,
  aft: vec4f,
  isle0: vec4f,
  isle1: vec4f,
  isle2: vec4f,
  isle3: vec4f,
  isle4: vec4f,
  whale: vec4f,
  surfacing: vec4f,
  splash: vec4f,
  trail: array<vec4f,10>,
  lamps: array<vec4f,8>,
  quay: vec4f,
  beacon: vec4f
}
@group(0) @binding(0) var<uniform> u: Camera;
@group(0) @binding(1) var atlantic: texture_2d<f32>;
@group(0) @binding(2) var leeward: texture_2d<f32>;
@group(0) @binding(3) var clampSampler: sampler;
@group(0) @binding(4) var water: texture_2d_array<f32>;
@group(0) @binding(5) var slopes: texture_2d_array<f32>;
@group(0) @binding(6) var wrapSampler: sampler;
@group(0) @binding(10) var shadeMap: texture_depth_2d;
@group(0) @binding(11) var shadeSampler: sampler_comparison;
@group(0) @binding(12) var mirrorMap: texture_2d<f32>;
fn sampleShade(p: vec3f) -> f32 {
  return textureSampleCompareLevel(shadeMap,shadeSampler,p.xy,p.z);
}
fn sampleMirror(screen: vec2f) -> vec4f {
  return textureSampleLevel(mirrorMap,clampSampler,vec2f(.5)+screen*vec2f(.5,-.5),0.);
}
@vertex fn shadowVert(@location(0) p: vec3f) -> @builtin(position) vec4f {
  let q = shadowPoint(p);
  return vec4f((q.xy-.5)*vec2f(2.,-2.),q.z,1.);
}
struct MirrorSample {
  @builtin(position) clip: vec4f,
  @location(0) linear: vec3f,
  @location(1) elevation: f32
}
@vertex fn mirrorVert(@location(0) p: vec3f,@location(1) n: vec3f,@location(2) tint: vec3f,@location(3) props: vec2f) -> MirrorSample {
  return MirrorSample(project(p*vec3f(1.,-1.,1.)),mirrorTint(p,n,tint,props.x),p.y);
}
@fragment fn mirrorFrag(f: MirrorSample) -> @location(0) vec4f {
  if(f.elevation<0.0){discard;}
  return vec4f(f.linear/(1.+f.linear),1.);
}

fn frontSky(uv: vec2f, lod: f32) -> vec3f {
  return textureSampleLevel(atlantic,clampSampler,uv,lod).xyz;
}
fn backSky(uv: vec2f, lod: f32) -> vec3f {
  return textureSampleLevel(leeward,clampSampler,uv,lod).xyz;
}
fn disp(uv: vec2f, band: i32, lod: f32) -> vec3f {
  return textureSampleLevel(water,wrapSampler,uv,band,lod).xyz;
}
fn gradAt(uv: vec2f, band: i32, lod: f32) -> vec4f {
  return textureSampleLevel(slopes,wrapSampler,uv,band,lod);
}
struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) q: vec2f,
  @location(1) p: vec3f,
}
@vertex fn seaVert(@location(0) grid: vec2f) -> Varyings {
  let q = oceanPoint(grid);
  let p = wavePosition(q);
  return Varyings(project(p),q,p);
}
fn screenPosition(frag: vec4f) -> vec2f {
  return (frag.xy/u.frame.xy - 0.5)*vec2f(2.0,-2.0);
}
@fragment fn seaFrag(input: Varyings) -> @location(0) vec4f {
  return vec4f(waterColor(input.q,input.p,screenPosition(input.clip)),1.0);
}
@vertex fn skyVert(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i&1u)*4.0-1.0, f32(i&2u)*2.0-1.0, 1.0, 1.0);
}
@fragment fn skyFrag(@builtin(position) coord: vec4f) -> @location(0) vec4f {
  return vec4f(skyColor(screenPosition(coord)),1.0);
}

// Retain HDR through the water and sky pass. Downsampling in linear light
// models the lens' broad scattering around small bright reflections.
fn develop(c: vec3f, screen: vec2f) -> vec3f {
  return clamp(c, vec3f(0.0), vec3f(18.0));
}
@group(0) @binding(7) var film: texture_2d<f32>;
struct ScreenVertex {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f
}
@vertex fn fullScreen(@builtin(vertex_index) i: u32) -> ScreenVertex {
  let v = vec2f(f32(i&1u)*2.0, f32(i&2u));
  return ScreenVertex(vec4f(v*2.0-1.0,0.0,1.0),vec2f(v.x,1.0-v.y));
}
fn readFilm(uv: vec2f, lod: f32) -> vec3f {
  return textureSampleLevel(film,clampSampler,uv,lod).rgb;
}
@fragment fn reduce(input: ScreenVertex) -> @location(0) vec4f {
  let d = 0.81 / vec2f(textureDimensions(film,0));
  let e = vec2f(d.x,-d.y);
  let uv = input.uv;
  let corner = readFilm(uv+d,0.0)+readFilm(uv-d,0.0)+readFilm(uv+e,0.0)+readFilm(uv-e,0.0);
  return vec4f((readFilm(uv,0.0)*2.0+corner)/6.0,1.0);
}
@fragment fn resolve(input: ScreenVertex) -> @location(0) vec4f {
  let uv = input.uv;
  let screen = uv*2.0-1.0;
  let original = readFilm(uv,0.0);
  let neighborhood = readFilm(uv,1.0);
  let glow = readFilm(uv,2.0)*0.30+readFilm(uv,3.0)*0.27+readFilm(uv,4.0)*0.23+readFilm(uv,5.0)*0.20;
  let d = 0.55 / vec2f(textureDimensions(film,0));
  let nearby = (readFilm(uv+vec2f(d.x,0.),0.)+readFilm(uv-vec2f(d.x,0.),0.)
               +readFilm(uv+vec2f(0.,d.y),0.)+readFilm(uv-vec2f(0.,d.y),0.))*0.25;
  let detail = mix(original, nearby, 0.65);
  let l = mix(detail,neighborhood,0.105) + 0.10*max(glow - 0.35,vec3f(0.0));
  let grain = fract(52.982*fract(dot(input.clip.xy,vec2f(0.06711056,0.00583715))))-0.5;
  return vec4f(toneMap(l,screen)+grain/310.0,1.0);
}

@group(0) @binding(8) var cells: texture_2d<f32>;
@group(0) @binding(9) var caps: texture_2d<f32>;
fn foamTexture(uv: vec2f, lod: f32) -> vec4f {
  return textureSampleLevel(cells,wrapSampler,uv,lod);
}
fn wake(q: vec2f) -> vec2f {
  let center = floor(u.eye.xz * 16.0) / 16.0;
  let r = (q-center)/32.0;
  return textureSampleLevel(caps,clampSampler,0.5+r,0.0).xy * (1.0-smoothstep(0.35,0.5,length(r)));
}

struct SurfaceSample {
  @builtin(position) clip: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) tint: vec3f,
  @location(3) params: vec2f,
  @location(4) local: vec3f
}
@vertex fn solidVert(@location(0) point: vec3f, @location(1) normal: vec3f,
                    @location(2) tint: vec3f, @location(3) params: vec2f) -> SurfaceSample {
  let world = mix(point,u.boat.xyz+boatBasis(point),params.y);
  let n = mix(normal,boatBasis(normal),params.y);
  return SurfaceSample(project(world),world,n,tint,params,point);
}
@fragment fn solidFrag(f: SurfaceSample) -> @location(0) vec4f {
  return vec4f(materialColor(f.point,f.normal,f.tint,f.params,f.local,screenPosition(f.clip)),1.0);
}

struct Droplet {
  @builtin(position) clip: vec4f,
  @location(0) radial: vec3f
}
@vertex fn sprayVert(@builtin(vertex_index) i: u32, @location(0) point: vec3f, @location(1) size: vec3f) -> Droplet {
  let corner = vec2f(f32(i&1u),f32(i>>1u))*2.0-1.0;
  let world = point + u.right.xyz*(corner.x*size.x) + u.up.xyz*(corner.y*size.y);
  return Droplet(project(world),vec3f(corner,size.z));
}
@fragment fn sprayFrag(input: Droplet) -> @location(0) vec4f {
  return sprayColor(input.radial,screenPosition(input.clip));
}
