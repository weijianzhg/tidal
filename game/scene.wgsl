// Shared WGSL shading functions. Inputs are world-space metres, with Y up.
// The two cylindrical sky plates overlap at the sides and fade to a zenith.
fn sky(ray: vec3f, blur: f32) -> vec3f {
  let azi: f32 = atan2(ray.x, -ray.z);
  let el: f32 = asin(clamp(ray.y, 0.0, 1.0));
  let side: f32 = abs(azi);
  let east: f32 = 0.5 + clamp(azi,-1.7,1.7) * (0.388 - 0.033 * min(side*side,2.89));
  let west: f32 = 0.5 + (azi - sign(azi)*3.141593) * 0.264;
  // Ease into the zenith before reaching the upper edge of either plate.
  let crown: f32 = clamp((el-0.61)/0.51,0.0,1.0);
  let v: f32 = 1.1 * min(el,1.12) - 0.2805*crown*crown;
  let headland: f32 = 0.109*smoothstep(1.04,1.56,-azi)*exp(-el*6.8);
  let face: vec3f = frontSky(vec2f(east,0.9648 - v - headland), blur);
  let back: vec3f = backSky(vec2f(west,0.9594 - v), blur);
  let blendWidth: f32 = 0.15 + 0.15*smoothstep(0.0,0.19,el);
  let coastalHaze: f32 = smoothstep(1.15,1.49,-azi)*smoothstep(0.36,0.54,face.b)*(1.0-smoothstep(0.10,0.26,el));
  let texel: vec3f = mix(face,back,max(coastalHaze,smoothstep(1.563-blendWidth,1.563+blendWidth,side)));
  let s: vec3f = mix(texel, vec3f(0.09,0.305,0.55), smoothstep(0.68,1.12,el));
  // Inverse film shoulder recovers headroom around the sun and bright clouds.
  let luminosity: f32 = dot(s,vec3f(0.42,0.48,0.10));
  let clear: vec3f = s*s*(0.735 + 1.68*pow(luminosity,6.0));
  let sunset: f32 = pow(max(0.0,dot(ray,vec3f(.23641,.0249,-.97134))),60.0);
  let twilight: vec3f = clear*duskScale()+vec3f(.132,.033,.014)*u.frame.w*exp(-el*10.0)+u.frame.w*sunset*clear*vec3f(.42,.082,.001);
  return weatherSky(ray,twilight,blur);
}

fn sunStrength() -> f32 {
  return (1.0-smoothstep(0.0,0.95,u.weather.x))*(1.0-u.weather.y)*(1.0-.994*u.frame.w);
}

fn viewRay(screen: vec2f) -> vec3f {
  return normalize(u.forward.xyz + u.right.xyz * (screen.x*u.right.w) + u.up.xyz * (screen.y*u.forward.w));
}

fn toneMap(c: vec3f, screen: vec2f) -> vec3f {
  let vignette: f32 = 1.0 - 0.085 * dot(screen,screen);
  let l: vec3f = max(c * vignette * vec3f(0.99,1.05,1.14), vec3f(0.0));
  let mapped: vec3f = l * (1.38 + l * 0.40)/(1.0 + l*(0.94 + l*0.40));
  let film: vec3f = pow(mapped, vec3f(0.53));
  let graded: vec3f = film * 1.074 - 0.025 + vec3f(0.0,0.014,0.020) * (1.0-film);
  return clamp(graded,vec3f(0.0),vec3f(1.0));
}

fn sunDirection() -> vec3f {
  return vec3f(0.23641,0.0249,-0.97134);
}

// Closest approach between a camera ray and the twin beams. Fade the shaft
// at the first visible surface, so foreground rocks and houses occlude it.
fn beaconGlow(ray: vec3f, limit: f32) -> vec3f {
  let base: vec3f = u.beacon.xyz-u.eye.xyz;
  if(dot(base,base)>170000.0 || ray.y < -.05){return vec3f(0.0);}
  let a: f32 = u.eye.w*.76;
  let axis: vec3f = vec3f(sin(a),0.0,cos(a));
  let dr: f32 = dot(ray,axis);
  let t: f32 = clamp((dot(base,ray)-dot(base,axis)*dr)/max(.0001,1.0-dr*dr),0.0,limit);
  let q: vec3f = ray*t-base;
  let axial: f32 = dot(q,axis);
  let spread: f32 = 1.15+.053*abs(axial);
  let perp: vec3f = q-axis*axial;
  let cone: f32 = exp(-dot(perp,perp)/(spread*spread));
  let glow: f32 = cone*exp(-abs(axial)*.023)*(1.0-airOpacity(t));
  return vec3f(1.,.70,.32)*glow*(.035+.21*u.frame.w+.36*u.weather.y);
}
fn skyColor(screen: vec2f) -> vec3f {
  let ray: vec3f = viewRay(screen);
  let sun: f32 = length(ray-sunDirection());
  let radiance: vec3f = sky(ray, 0.0) + sunStrength()*vec3f(1.0,0.61,0.23) * (0.27 * exp(-sun*17.0) + 1.6*exp(-sun*66.0)+8.0*(1.0-smoothstep(0.009,0.014,sun)));
  return develop(radiance+beaconGlow(ray,460.0),screen);
}

// Project static scenery onto a plane perpendicular to the midday shadow
// rays. The bake is shared by buildings, foliage, the launch and the sea.
fn shadowPoint(p: vec3f) -> vec3f {
  let q: vec2f = p.xz - p.y*vec2f(0.694915,-1.38983);
  return vec3f(q/1024.0+vec2f(.5,.47),(160.0-p.y)/180.0);
}
fn sunlight(p: vec3f) -> f32 {
  let q: vec3f = shadowPoint(p);
  if(min(q.x,q.y)<.002 || max(q.x,q.y)>.998){return 1.0;}
  return sampleShade(q-vec3f(0.0,0.0,.00165));
}
fn lensGain(v: vec3f) -> f32 {
  let a: f32 = u.eye.w*.76;
  let beam: f32 = abs(dot(normalize(v.xz),vec2f(sin(a),cos(a))));
  return .53+11.0*pow(beam,94.0);
}
fn mirrorTint(p: vec3f,n: vec3f,tint: vec3f,kind: f32) -> vec3f {
  let strength: f32 = abs(dot(n,vec3f(.377,.541,-.748)));
  var c: vec3f = tint*tint*(vec3f(.25,.33,.39)*duskScale()+vec3f(.89,.61,.36)*strength*sunStrength());
  if(kind>2.5 && kind<3.5){c=tint*tint*5.2;}
  if(kind>11.5 && kind<12.5){c=tint*tint*3.5*lensGain(u.eye.xyz-p);}
  let dist: f32 = length(p-u.eye.xyz);
  let haze: f32 = 1.0-exp(-dist*(.0012+.002*u.weather.z+.009*u.weather.y));
  let air: vec3f = mix(vec3f(.173,.246,.327)*duskScale(),mistColor(normalize(p-u.eye.xyz)),u.weather.x);
  return mix(c,air,haze);
}
fn harbourWave(q: vec2f) -> f32 {
  let r: f32 = length((q-u.quay.xy)*vec2f(.67,1.0));
  return .28+.72*smoothstep(0.0,86.0,r);
}

// A polar, exponentially spaced grid keeps vertices dense near the observer.
// Each vertex retains its undisplaced horizontal coordinates for shading.
fn oceanPoint(grid: vec2f) -> vec2f {
  let a: f32 = grid.x * (1.45 + 1.691593 * grid.x*grid.x*grid.x*grid.x);
  let direction: vec2f = normalize(u.forward.xz);
  let radial: vec2f = direction*cos(a) + vec2f(-direction.y,direction.x)*sin(a);
  let r: f32 = 1.3 * (exp(7.94 * grid.y) - 1.0);
  return u.eye.xz + radial * r;
}

// Signed clearance to the launch at its waterline in boat coordinates.
fn launchGap(side: f32, aft: f32) -> f32 {
  let rake: f32 = max(0.0,-aft-1.72);
  let breadth: f32 = 1.677-0.141*rake*rake-0.025*max(aft,0.0);
  return max(abs(side)-breadth,max(aft-5.22,-5.13-aft));
}
fn shoulder(side: f32, aft: f32) -> vec2f {
  let pressure: f32 = mix(u.mast.w,u.aft.w,smoothstep(-0.3,0.3,side));
  let bow: f32 = 2.19+0.255*aft - 0.066*pow(max(0.0,-aft-2.5),2.0);
  let width: f32 = max(0.28,0.56+0.049*aft);
  let x: f32 = (abs(side)-bow)/width;
  let speed: f32 = smoothstep(0.0,10.0,u.boat.w);
  let force: f32 = (speed*0.18+pressure*0.29)*smoothstep(-5.2,-3.68,aft)*(1.0-smoothstep(-2.0,6.7,aft));
  let height: f32 = exp(-x*x)*force;
  return vec2f(height,-2.0*sign(side)*x*height/width);
}
fn wavePosition(q: vec2f) -> vec3f {
  let r: f32 = length(q-u.eye.xz);
  let halfTexel: vec2f = vec2f(0.5 * u.frame.z);
  let longWave: vec3f = disp(q / 240.0 + halfTexel, 0, 0.0);
  let waves: vec3f = disp(q / 48.0 + halfTexel, 1, 0.0);
  let chop: vec3f = disp(q / 9.6 + halfTexel, 2, 0.0);
  let d: vec3f = longWave * (1.0 - smoothstep(260.0,1500.0,r))
              + waves * (1.0 - smoothstep(35.0,145.0,r))
              + chop * (1.0 - smoothstep(5.0,29.0,r));
  var p: vec3f = vec3f(q.x,0.0,q.y) + d * u.up.w * harbourWave(q);
  let rel: vec3f = p-u.boat.xyz;
  if(dot(rel,rel)<96.0){
    let side: f32 = dot(rel,u.beam.xyz);
    let aft: f32 = dot(rel,u.aft.xyz);
    let gap: f32 = launchGap(side,aft);
    let localY: f32 = dot(rel,u.mast.xyz);
    let bow: f32 = shoulder(side,aft).x;
    // Keep heavy crests outside the gunwales even when pitching into a wave.
    p.y += mix(clamp(localY+bow,-0.51,0.53)-localY,bow,smoothstep(-0.27,0.48,gap))*smoothstep(.53,.87,u.mast.y);
  }
  if(u.splash.z>0.0 && u.surfacing.y>0.0 && u.surfacing.y<5.0){
    let ring: f32 = length(p.xz-u.splash.xy)-1.6-2.9*u.surfacing.y;
    p.y += 0.38*sin(ring*2.6)*exp(-ring*ring*0.29)*smoothstep(0.0,0.25,u.surfacing.y)*(1.0-smoothstep(0.2,5.0,u.surfacing.y));
  }
  return p;
}

fn project(p: vec3f) -> vec4f {
  let rel: vec3f = p - u.eye.xyz;
  let depth: f32 = dot(u.forward.xyz, rel);
  return vec4f(dot(u.right.xyz,rel)/u.right.w, dot(u.up.xyz,rel)/u.forward.w, depth - 0.035, depth);
}

// Approximate the visible horizon above a point on the water. Long crests
// block both the low sun and patches of sky reflected in the troughs.
fn heightAt(q: vec2f) -> f32 {
  let center: vec2f = vec2f(0.5*u.frame.z);
  return (disp(q/240.0 + center,0,0.0).y + disp(q/48.0 + center,1,0.0).y)*u.up.w*harbourWave(q);
}

// Simplified reflected silhouette of nearby headlands and dark shallows.
fn shore(q: vec2f, reflected: vec3f, land: vec4f) -> vec2f {
  let delta: vec2f = land.xy-q;
  let along: f32 = dot(delta,reflected.xz);
  let across: f32 = abs(delta.x*reflected.z-delta.y*reflected.x);
  let mask: f32 = smoothstep(0.0,land.z,along)*(1.0-smoothstep(land.z*0.65,land.z,across));
  let coast: f32 = 1.0-smoothstep(land.z*0.91,land.z*1.38,length(delta));
  return vec2f(mask*(1.0-smoothstep(0.25*land.w,land.w,reflected.y*along)),coast);
}

// Find the closest point along the ship's actual track, then use the age
// and speed at that point to evolve the propeller wash and spreading waves.
fn sternWake(p: vec2f, noise: f32) -> f32 {
  var best: f32 = 400.0;
  var at: vec2f = vec2f(0.0);
  var a: vec4f = u.trail[0];
  for(var j: i32 = 1; j<10; j++){
    let b: vec4f = u.trail[j];
    let axis: vec2f = b.xy-a.xy;
    let h: f32 = clamp(dot(p-a.xy,axis)/max(0.0001,dot(axis,axis)),0.0,1.0);
    let diff: vec2f = p-a.xy-axis*h;
    let d: f32 = dot(diff,diff);
    if(d<best){
      best = d;
      at = mix(a.zw,b.zw,h);
    }
    a = b;
  }
  let speed: f32 = smoothstep(0.1,10.7,at.x);
  let age: f32 = at.y;
  let distance: f32 = sqrt(best);
  let r: f32 = distance+(noise-0.5)*(0.58+age*1.55);
  let plume: f32 = 1.0-smoothstep(0.16+0.65*age,1.96+age*1.91,r);
  let ridge: f32 = abs(r-(3.43+0.235*at.x*age));
  let wing: f32 = 1.0-smoothstep(0.07,0.68+age*0.94,ridge);
  return max(wing*0.84,plume*(0.96-0.27*age))*speed*(1.0-smoothstep(0.26,3.16,age));
}
fn waterColor(q: vec2f, p: vec3f, screen: vec2f) -> vec3f {
  let V: vec3f = normalize(u.eye.xyz - p);
  let L: vec3f = sunDirection();
  let dist: f32 = length(u.eye.xyz - p);
  let amp: f32 = u.up.w*harbourWave(q);
  let t: f32 = u.eye.w;
  let halfTexel: vec2f = vec2f(0.5 * u.frame.z);
  let footprint: f32 = max(0.0001, dist * u.forward.w * 2.0 / u.frame.y);
  let elongated: f32 = footprint * clamp(1.0 / (0.026 + abs(V.y)),1.0,11.0);
  let level: f32 = log2(elongated / (u.frame.z * 9.6));
  let swell: vec4f = gradAt(q / 240.0 + halfTexel, 0, level-4.64);
  let waves: vec4f = gradAt(q / 48.0 + halfTexel, 1, level-2.32);
  let high: vec4f = gradAt(q / 9.6 + halfTexel, 2, level);
  let f: vec4f = (swell + waves + high) * amp;
  let J: vec2f = vec2f(1.0) + f.zw;
  let compression: f32 = J.x * J.y;
  // Small capillaries. Different fetches and phase velocities break up tiling.
  let micro: vec4f = gradAt((q + vec2f(0.078,0.16)*t)/2.18, 2, level + 2.14);
  let fine: vec4f = gradAt((vec2f(q.y,-q.x) + vec2f(0.31,0.12)*t)/0.63, 2, level + 3.93);
  let g: vec2f = f.xy + (0.246 * micro.xy + 0.158 * vec2f(-fine.y,fine.x)) * amp;
  let rel: vec3f = p-u.boat.xyz;
  let side: f32 = dot(rel,u.beam.xyz);
  let aft: f32 = dot(rel,u.aft.xyz);
  let bow: vec2f = shoulder(side,aft);
  let slope: vec2f = bow.y*(u.beam.xz-0.255*sign(side)*u.aft.xz);
  let N: vec3f = normalize(vec3f(-g.x / max(J.x,0.36)-slope.x,1.0,-g.y / max(J.y,0.36)-slope.y));
  let nv: f32 = max(0.0,dot(N,V));
  let R: vec3f = reflect(-V,N);
  let front: f32 = max(0.0,dot(-V,L));
  let light: f32 = max(0.0,dot(N,L));
  let ray: vec2f = -V.xz;
  let a: f32 = (heightAt(q + ray*1.6)-p.y)/1.6;
  let b: f32 = (heightAt(q + ray*4.2)-p.y)/4.2;
  let c: f32 = (heightAt(q + ray*9.4)-p.y)/9.4;
  let d: f32 = (heightAt(q + ray*18.0)-p.y)/18.0;
  let cutoff: f32 = max(0.008,max(max(a,b),max(c,d)));
  let horizon: f32 = smoothstep(cutoff-0.065,cutoff+0.095,R.y);
  let specShadow: f32 = 1.0 - smoothstep(0.015,0.115,cutoff);
  let F: f32 = 0.0204 + 0.9796 * pow(1.0 - min(1.0,nv),5.0);
  let reflected: vec3f = sky(normalize(vec3f(R.x,max(0.04,R.y),R.z)),clamp(2.3+0.48*level,1.7,3.95));
  let bounce: vec3f = vec3f(0.012,0.046,0.086) * (0.9+0.33*p.y);
  var nearby: vec2f = max(max(shore(p.xz,R,u.isle0),shore(p.xz,R,u.isle1)),max(shore(p.xz,R,u.isle2),max(shore(p.xz,R,u.isle3),shore(p.xz,R,u.isle4))));
  let coastX: f32 = p.x-u.quay.x;
  let shoreZ: f32 = u.quay.y-smoothstep(84.0,199.0,abs(coastX))*(39.0+16.0*sin(.029*coastX)+9.0*sin(.07*coastX)+3.0*cos(.19*coastX));
  nearby.y=max(nearby.y,1.0-smoothstep(0.0,17.0,shoreZ-p.z));
  // The mirror pass contains land only. Distort its projection with the
  // evolving wave slopes, preserving the air and water through gaps.
  let plane: vec4f = project(vec3f(p.x,0.0,p.z));
  let warp: vec2f = vec2f(dot(N.xz,u.right.xz),dot(N.xz,u.forward.xz));
  let uv: vec2f = plane.xy/max(.1,plane.w)+warp*vec2f(.24,.97);
  let mirror: vec4f = sampleMirror(uv);
  let coverage: f32 = mirror.w*(1.0-smoothstep(.95,1.0,max(abs(uv.x),abs(uv.y))));
  let bank: vec3f = mirror.rgb/max(vec3f(.08),vec3f(1.0)-mirror.rgb);
  let environment: vec3f = mix(mix(bounce*duskScale(),reflected * vec3f(0.94,1.0,1.08),horizon*.83*(1.0-.5*nearby.x)),bank*.89,coverage*.92);

  // Wavelength-dependent absorption and light transmitted through thin crests.
  let upwelling: f32 = (0.17 + 0.83*smoothstep(-0.28,0.66,p.y))*(0.48+0.52*specShadow);
  let edge: f32 = pow(front,5.0) * upwelling * (1.0 - smoothstep(0.27,1.04,compression));
  let body: vec3f = vec3f(0.0010,0.036,0.052) * (0.13 + 0.77 * upwelling + 0.8 * light)
                    + vec3f(0.008,0.159,0.135) * edge;
  var color: vec3f = mix(body*duskScale(),environment,F);

  // The finite solar disk is broadened by subpixel waves toward the horizon.
  let delta: vec3f = R - L;
  let sigma: f32 = 0.018 + 0.029 * smoothstep(-2.0,2.0,level) + 0.05 * smoothstep(1.0,5.0,level);
  let glitter: f32 = exp(-0.5*dot(delta,delta)/(sigma*sigma)) * 0.0138/(sigma*sigma);
  let direct: f32 = sunlight(p);
  let sunColor: vec3f = vec3f(1.0,0.57,0.19)*sunStrength()*(1.0-nearby.x)*direct;
  let visibility: f32 = smoothstep(-0.05,0.08,dot(N,L)) * smoothstep(0.001,0.06,nv);
  color += sunColor * visibility * glitter * ((0.39 + 1.58*F)*specShadow);
  color += sunColor * (0.047 * pow(front,39.0) * (0.25+F) * upwelling);
  color += lightningSea(R,V)*(1.0-nearby.x);

  // Broken water clings to material coordinates as crests contract and stretch.
  let history: vec2f = wake(q);
  let foamUV: vec2f = q/1.25;
  let foamLevel: f32 = log2(sqrt(footprint*elongated)*512.0/1.25);
  let frothNoise: vec4f = foamTexture(foamUV*0.41 + vec2f(0.012,0.005)*t,foamLevel-1.28);
  let cell: vec4f = foamTexture(foamUV+0.077*frothNoise.ra,foamLevel);
  let compressionFoam: f32 = 1.0-smoothstep(0.28,0.63,compression);
  let churn: f32 = max(compressionFoam,0.74*history.x);
  let amount: f32 = churn + (frothNoise.r-0.5)*0.73 + (cell.r-0.5)*0.74 + 0.25*cell.g;
  let bubbles: f32 = smoothstep(0.24,0.86,amount) * smoothstep(0.01,0.38,churn);
  let lace: f32 = (0.56*cell.g + 0.44*cell.b) * smoothstep(0.07,0.6,history.y + 0.44*(cell.r-0.5));
  let froth: vec3f = vec3f(0.46,0.57,0.65) + vec3f(1.0,0.79,0.51) * (light+0.29*specShadow);
  var foam: f32 = bubbles*(0.34 + 0.29*cell.g + cell.b*0.70)+lace*0.40;
  color = mix(color,vec3f(0.012,0.138,0.144)*duskScale(),nearby.y*0.41);
  let timber: f32 = max(abs(coastX)-u.quay.z,u.quay.y-u.quay.w-p.z);
  let occlusion: f32 = smoothstep(-1.4,1.3,min(timber,shoreZ-p.z));
  color *= (.32+.68*occlusion)*(.72+.28*direct);
  foam += nearby.y*nearby.y*0.64*cell.g*(0.25+frothNoise.r);
  let rough: f32 = frothNoise.r*0.55+cell.r*0.25+0.24*cell.g;
  if (amp>1.62) {
    // Streaks of spindrift are stretched along the wind. Their source
    // is the compressed lip of each wave, away from the sheltered pier.
    let gale: f32 = smoothstep(1.62,2.36,amp);
    let wind: vec2f = vec2f(.556,.831);
    let sprayUV: vec2f = vec2f(dot(q,wind)-1.8*t,dot(q,vec2f(wind.y,-wind.x)));
    let streak: f32 = foamTexture(sprayUV*vec2f(.053,.31)+frothNoise.ra*.053,foamLevel-1.65).r;
    let lip: f32 = (1.0-smoothstep(.38,.91,compression))*smoothstep(-.21,.48,p.y);
    let comb: f32 = smoothstep(.34,.78,streak*.58+rough*.53+.26*lip);
    foam += (.41+.58*gale)*smoothstep(1.62,1.97,amp)*comb*(.055+.94*lip);
    color *= mix(vec3f(1.0),vec3f(.63,.86,.82),gale);
    color += vec3f(.009,.086,.065)*lip*gale*duskScale();
  }
  var aeration: f32 = 0.0;
  if(dot(rel,rel)<2800.0){
    let gap: f32 = launchGap(side,aft);
    // The reflected ray meets the dark hull before it can reach the sky.
    let silhouette: vec2f = vec2f(dot(R,u.beam.xyz),dot(R,u.aft.xyz));
    let hit: vec2f = vec2f(side,aft) + silhouette*(0.76/max(R.y,0.13));
    let hull: f32 = 1.0-smoothstep(-0.1,0.44,launchGap(hit.x,hit.y));
    color = mix(color,vec3f(0.005,0.026,0.041)*duskScale(),hull*0.92);
    color *= 0.30+0.70*smoothstep(-0.07,1.08,gap);
    let speed: f32 = smoothstep(0.0,10.0,abs(u.boat.w));
    let contact: f32 = 1.0-smoothstep(0.03,0.40+0.31*speed,gap+(rough-0.41)*0.39);
    let slapped: f32 = smoothstep(-0.06,0.40,dot(rel,u.mast.xyz));
    let lapping: f32 = contact*(0.034+0.51*speed+0.28*slapped)*(0.36+0.88*rough);
    let astern: f32 = smoothstep(0.0,4.0,-u.boat.w)*(1.0-smoothstep(0.0,2.8,length(vec2f(side,aft-5.3))));
    let prop: f32 = sternWake(p.xz,rough)*max(smoothstep(2.45,5.13,aft),smoothstep(7.0,13.0,length(rel)));
    aeration = max(max(lapping,bow.x*2.6),max(prop,astern));
  }
  // A submerged back blocks the sun just below the surface. Disrupted
  // water, the breach ring and the fluke eddy linger at different places.
  let activity: f32 = u.surfacing.x;
  let elapsed: f32 = u.surfacing.y;
  if(activity>0.0 || u.splash.z>0.0 || u.splash.w>0.0){
    let deltaWhale: vec2f = p.xz-u.whale.xy;
    let along: f32 = dot(deltaWhale,u.whale.zw);
    let across: f32 = dot(deltaWhale,vec2f(-u.whale.w,u.whale.z));
    let raised: f32 = u.splash.z*smoothstep(-1.84,-1.1,elapsed)*(1.0-smoothstep(-0.58,0.1,elapsed));
    let bodyDist: f32 = length(vec2f(along*(0.153+raised*0.19),across*0.523));
    let shade: f32 = (1.0-smoothstep(0.78,1.68,bodyDist))*activity;
    color = mix(color,vec3f(0.003,0.031,0.046),shade*0.90);
    let boils: f32 = 1.0-smoothstep(0.1,0.53,abs(bodyDist-0.93)+(rough-0.5)*0.47);
    aeration = max(aeration,boils*activity*(0.48+raised*0.58));
    let impactR: f32 = length(p.xz-u.splash.xy)+(rough-0.5)*1.87;
    let ring: f32 = 1.0-smoothstep(0.25,1.26,abs(impactR-1.6-2.9*elapsed));
    let bed: f32 = 1.0-smoothstep(0.34,1.09,impactR/max(1.0,4.0+1.51*elapsed));
    let crown: f32 = max(0.76*ring,bed)*smoothstep(-0.29,0.22,elapsed)*(1.0-smoothstep(0.39,5.86,elapsed));
    let diveR: f32 = length(p.xz-u.surfacing.zw)+(rough-0.5)*1.26;
    let eddy: f32 = 1.0-smoothstep(0.35,1.49,abs(diveR-1.73-max(0.0,elapsed-4.6)*1.46));
    let splash: f32 = eddy*smoothstep(4.06,4.67,elapsed)*(1.0-smoothstep(4.72,7.6,elapsed));
    aeration = max(aeration,max(u.splash.z*crown,u.splash.w*splash*0.79));
  }
  aeration = clamp(aeration,0.0,1.0);
  color = mix(color,vec3f(0.045,0.29,0.32)*duskScale(),0.56*aeration);
  foam += aeration*(0.11+smoothstep(0.19,0.73,rough)*1.24+cell.b*0.34);
  color = mix(color,froth*(1.0-0.38*u.weather.x)*duskScale()+lightningSurface(N,V,1.0),clamp(foam,0.0,0.98));
  let haze: f32 = 1.0-exp(-dist*0.0017);
  let air: vec3f = mix(vec3f(0.26,0.34,0.43),vec3f(1.02,0.63,0.30),pow(front,16.0));
  let mist: vec3f = mistColor(-V);
  var scattered: vec3f = mix(air*duskScale(),mist,max(u.weather.x,u.weather.y));
  // At grazing angles the open sea dissolves into the sky directly
  // above it, including the warmer sky over the western headland.
  if (dist>180.0 && u.weather.x<.99) {
    let skyline: vec3f = sky(normalize(vec3f(-V.x,.006,-V.z)),2.5);
    scattered = mix(scattered,skyline,smoothstep(180.0,1450.0,dist)*(1.0-u.weather.x));
  }
  return develop(mix(mix(color,scattered,haze),mist,airOpacity(dist)),screen);
}
