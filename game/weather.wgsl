fn duskScale() -> vec3f {
  return mix(vec3f(1.0),vec3f(.062,.107,.21),u.frame.w);
}
// The automatic cycle tops out at 1.62. Use the wave envelope shared
// by both renderers so the front rolls in as the sea builds.
fn stormForce() -> f32 {
  return smoothstep(1.62,1.97,u.up.w);
}

// The same cloud bank lights the air, islands, boat and sea. The bearing
// advances between intervals, when the flash envelope in flash.js is zero.
fn lightningDir() -> vec3f {
  let azimuth: f32 = 0.292 + 2.37*stormForce() + 2.399963 * floor(u.eye.w / 14.0);
  return vec3f(0.9851*sin(azimuth),0.172,-0.9851*cos(azimuth));
}

// World-space discharge. Its path stays fixed throughout a single flash.
fn boltOffset(h: f32) -> f32 {
  let seed: f32 = h+floor(u.eye.w/14.0);
  return 0.012*sin(65.0*seed)+0.005*sin(177.0*seed)+0.0027*sin(460.0*seed)+0.0016*sin(913.0*seed);
}
fn lightningBolt(ray: vec3f) -> f32 {
  let axis: vec3f = lightningDir();
  if (dot(ray,axis)<0.91 || ray.y>0.24) { return 0.0; }
  let h: f32 = ray.y;
  let x: f32 = dot(ray.xz,vec2f(axis.z,-axis.x)) - 0.19*(h-0.11);
  let channel: f32 = x-boltOffset(h);
  let fork: f32 = x-boltOffset(0.122)+0.65*(h-0.122)-0.55*(boltOffset(0.244-h)-boltOffset(0.122));
  let branch: f32 = (1.0-smoothstep(0.0003,0.0018,abs(fork)))*smoothstep(0.054,0.12,h)*(1.0-smoothstep(0.12,0.124,h));
  let core: f32 = 1.0-smoothstep(0.0005,0.0023,abs(channel));
  let aura: f32 = exp(-abs(channel)*92.0);
  return (core+0.12*aura+0.42*branch)*smoothstep(0.0,0.024,h)*(1.0-smoothstep(0.118,0.226,h));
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
  let elevation: f32 = smoothstep(.016,.17,ray.y);
  let storm: vec3f = mix(vec3f(.068,.104,.117),vec3f(.021,.038,.054),elevation)+vec3f(.082,.068,.044)*rim;
  return mix(mix(salt,squall,u.weather.z),storm,stormForce())*duskScale() + flash;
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
  let drift: vec2f = mix(vec2f(7.5,3.6),vec2f(8.5,12.7),stormForce())*u.eye.w;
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
  var deck: vec3f = mix(underside+flash,mist,skyline);
  let gale: f32 = stormForce();
  if (gale>0.0) {
    // A low shelf cloud seen edge-on. Shafts of rain obscure the
    // pale strip of daylight under its lip and continue into the mist.
    let veilUV: vec2f = ray.xz*(.59+.067*y)-drift*.00033+vec2f(.28,.42)*y;
    let veil: f32 = foamTexture(veilUV,1.2+blur).r;
    let shaft: f32 = smoothstep(.28,.71,veil+.19*(density-.5));
    let height: f32 = y-.104-.107*(density-.48)-.037*(veil-.5)+.03*ray.x;
    let sill: f32 = 1.0-smoothstep(-.048,.009,height);
    let fringe: f32 = exp(-abs(height+.012)*63.0);
    let gap: vec3f = mix(vec3f(.40,.33,.22),vec3f(.058,.092,.102),shaft);
    let scud: vec3f = underside*vec3f(.29,.4,.47)+vec3f(.033,.041,.052)*fringe;
    let backlight: vec3f = mix(mist,mix(scud,gap,sill),smoothstep(.0,.066,y));
    var front: vec3f = backlight+flash*(.66+.68*shaft);
    if (blur<.5 && u.weather.w>.015) {
      front += vec3f(.66,.8,1.0)*lightningBolt(ray)*smoothstep(.08,.31,u.weather.w)*4.2;
    }
    deck = mix(deck,front,gale);
  }
  let daylight: vec3f = mix(clear,deck*duskScale(),cover);
  return mix(daylight,mist,fog*(0.47+0.53*skyline));
}
