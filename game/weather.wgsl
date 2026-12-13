fn duskScale() -> vec3f {
  return mix(vec3f(1.0),vec3f(.062,.107,.21),u.frame.w);
}
// The same cloud bank lights the air, islands, boat and sea. The bearing
// advances between intervals, when the flash envelope in flash.js is zero.
fn lightningDir() -> vec3f {
  let azimuth: f32 = 0.292 + 2.399963 * floor(u.eye.w / 14.0);
  return vec3f(0.9851*sin(azimuth),0.172,-0.9851*cos(azimuth));
}

fn lightningSurface(n: vec3f, V: vec3f, wet: f32) -> vec3f {
  if (u.weather.w <= 0.0) { return vec3f(0.0); }
  let light: vec3f = lightningDir();
  let facing: f32 = max(0.0,0.80*dot(light,n)+0.20);
  let reflected: f32 = max(0.0,dot(reflect(-V,n),light));
  let sheen: f32 = pow(reflected,34.0)*wet;
  let scattered: f32 = 0.010*(1.0+n.y) + 0.102*facing;
  return vec3f(0.64,0.78,1.0)*u.weather.w*(scattered+0.47*sheen);
}

fn lightningSea(R: vec3f, V: vec3f) -> vec3f {
  if (u.weather.w <= 0.0) { return vec3f(0.0); }
  let light: vec3f = lightningDir();
  let halfCos: f32 = sqrt(max(0.0,0.5+0.5*dot(V,light)));
  let fresnel: f32 = 0.02 + 0.98*pow(max(0.0,1.0-halfCos),5.0);
  let aligned: f32 = max(0.0,dot(light,R));
  let sparkle: f32 = pow(aligned,172.0)*smoothstep(0.0,0.12,R.y);
  return vec3f(0.64,0.78,1.0)*u.weather.w*sparkle*(0.22+1.32*fresnel);
}

// Linear radiance shared by the sea fog and the horizon.
fn mistColor(ray: vec3f) -> vec3f {
  let slant: f32 = max(0.0,dot(ray,vec3f(0.23641,0.0249,-0.97134)));
  let rim: f32 = slant*slant*slant*slant;
  let salt: vec3f = vec3f(0.348,0.436,0.483) + vec3f(0.30,0.19,0.091)*rim;
  let squall: vec3f = vec3f(0.115,0.172,0.215) + vec3f(0.124,0.113,0.099)*rim;
  var flash: vec3f = vec3f(0.0);
  if (u.weather.w > 0.0) {
    let halo: f32 = pow(max(0.0,dot(ray,lightningDir())),7.0);
    flash = vec3f(0.64,0.78,1.0)*u.weather.w*(0.044+0.25*halo);
  }
  return mix(salt,squall,u.weather.z)*duskScale() + flash;
}

fn airOpacity(dist: f32) -> f32 {
  let density: f32 = 0.0093*u.weather.y + 0.0031*u.weather.z + 0.0005*u.weather.x;
  return 1.0-exp(-density*max(0.0,dist-4.0));
}

fn weatherSky(ray: vec3f, clear: vec3f, blur: f32) -> vec3f {
  let clouds: f32 = u.weather.x;
  let fog: f32 = u.weather.y;
  let rain: f32 = u.weather.z;
  if (clouds+fog+rain < 0.0001) { return clear; }

  // Project a pair of wind-driven layers above the viewer. Curving their
  // edges down at the horizon avoids singularities and angular seams.
  let y: f32 = max(0.0,ray.y);
  let path: f32 = 1.0/(y+0.105);
  let drift: vec2f = vec2f(7.5,3.6)*u.eye.w;
  let upper: vec2f = (u.eye.xz-drift)*0.00022 + ray.xz*(0.137*path);
  let lower: vec2f = (u.eye.xz-0.78*drift)*0.00054 + ray.xz*(0.193*path);
  let lod: f32 = max(0.0,0.39*path-0.78) + blur*0.64;
  let bank: vec4f = foamTexture(upper,lod);
  let curls: vec4f = foamTexture(lower + (bank.ra-0.5)*0.053,lod);
  var density: f32 = bank.r*0.57 + curls.a*0.11 + curls.r*0.32;
  // A second tap toward the light picks out ridges in the cloud deck.
  var edge: f32 = 0.0;
  if (blur < 0.5) {
    let sunward: f32 = foamTexture(upper+vec2f(0.005,-0.018),lod).r;
    let vapour: vec4f = foamTexture(lower*3.71+(curls.ra-0.5)*0.151,lod+0.32);
    density += 0.147*(vapour.r-0.5);
    edge = clamp(bank.r-sunward,-0.18,0.22);
  }
  let slant: f32 = max(0.0,dot(ray,vec3f(0.23641,0.0249,-0.97134)));
  let rim: f32 = slant*slant*slant*slant;
  let shade: f32 = smoothstep(0.145,0.754,density);
  let shoulder: vec3f = vec3f(0.22,0.262,0.31) + vec3f(0.17,0.124,0.066)*rim;
  let base: vec3f = mix(shoulder,vec3f(0.022,0.035,0.057),shade);
  let underside: vec3f = base*(1.0+edge*1.35)*(1.18-0.48*rain);
  var flash: vec3f = vec3f(0.0);
  if (u.weather.w > 0.0) {
    let light: f32 = max(0.0,dot(ray,lightningDir()));
    let glow: f32 = 0.050+0.39*pow(light,10.0)+0.78*pow(light,67.0);
    flash = vec3f(0.64,0.78,1.0)*u.weather.w*glow*(1.34-0.79*shade);
  }
  let mist: vec3f = mistColor(ray);
  let skyline: f32 = exp(-y*(8.0-4.8*fog));
  let cover: f32 = smoothstep(0.0,1.0,clouds+(density-0.5)*clouds*(1.0-clouds)*2.85);
  let deck: vec3f = mix(underside+flash,mist,skyline);
  let daylight: vec3f = mix(clear,deck*duskScale(),cover);
  return mix(daylight,mist,fog*(0.47+0.53*skyline));
}
