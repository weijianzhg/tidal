fn boatBasis(point: vec3f) -> vec3f {
  var aft: f32 = point.z;
  if(point.y>4.91 && point.x>0.2 && point.z<0.85){
    aft += point.x*0.09*sin(u.eye.w*(5.5+2.6*u.weather.z)-point.x*6.0);
  }
  return point.x*u.beam.xyz + point.y*u.mast.xyz + aft*u.aft.xyz;
}
fn materialColor(p: vec3f, norm: vec3f, tint: vec3f, props: vec2f, pos: vec3f, screen: vec2f) -> vec3f {
  let kind: f32 = props.x;
  let V: vec3f = normalize(u.eye.xyz - p);
  var n: vec3f = normalize(norm);
  if(dot(n,V)<0.0){ n = -n; }
  let L: vec3f = normalize(vec3f(0.41,0.59,-0.82));
  let direct: f32 = max(0.0,dot(n,L));
  let hemi: f32 = 0.5+0.5*n.y;
  let sunPower: f32 = 1.0 - u.weather.x*0.92;
  let dim: f32 = 1.0 - u.weather.x*0.29 - u.weather.z*0.16;
  let R: vec3f = reflect(-V,n);
  let rim: f32 = pow(1.0-clamp(dot(n,V),0.0,1.0),4.0);
  let sheen: f32 = pow(max(0.0,dot(R,L)),33.0);
  var warm: vec3f = vec3f(1.3,0.88,0.52)*sunPower;
  let ambient: vec3f = mix(vec3f(0.105,0.18,0.21),vec3f(0.63,0.73,0.95),hemi)*dim;
  let bounced: vec3f = vec3f(0.125,0.086,0.07)*(1.0-abs(n.y))*sunPower;
  let dist: f32 = length(p-u.eye.xyz);
  let lod: f32 = clamp(log2(dist*0.085),0.0,5.4);
  var paint: vec3f = tint*tint;
  if(kind>4.5 && kind<5.5) {
    let uv: vec2f = p.xz + vec2f(0.42,-0.78)*p.y;
    let rocky: vec4f = foamTexture(uv/26.0,lod-1.5);
    let flecks: vec4f = foamTexture(uv/4.0,lod);
    paint *= (0.35+0.72*rocky.x+0.49*flecks.x+0.19*flecks.y);
  }
  if(kind>3.5 && kind<4.5) {
    let wood: vec4f = foamTexture(vec2f(pos.x*1.7+pos.y*0.33,pos.z*0.10+pos.y*0.32),lod);
    paint *= 0.81+0.31*wood.a+0.08*wood.b;
  }
  // Project the wheelhouse roof onto the moving deck in ship coordinates.
  if(props.y>0.5 && pos.y<3.16){
    let sail: vec2f = vec2f(dot(u.beam.xyz,L),dot(u.aft.xyz,L))/max(dot(u.mast.xyz,L),0.25);
    let hit: vec2f = abs(pos.xz + sail*(3.29-pos.y)+vec2f(0.0,0.22))-vec2f(1.34,1.74);
    let shadow: f32 = 1.0-smoothstep(-0.07,0.13,max(hit.x,hit.y));
    warm *= 1.0-0.92*shadow;
  }
  var lit: vec3f = paint*(ambient+bounced+direct*warm);
  var wet: f32 = u.weather.z*0.42;
  if(kind<0.5 || (kind>3.5 && kind<4.5)){
    lit += warm*sheen*0.09 + vec3f(0.072,0.080,0.095)*rim*hemi;
  } else if(kind<2.5){
    wet = 1.0;
    let environment: vec3f = mix(vec3f(0.016,0.044,0.052),sky(R,2.5),smoothstep(-0.14,0.08,R.y));
    if(kind<1.5) {
      lit = lit*0.78 + environment*(0.23+0.43*rim) + warm*sheen;
    } else {
      let reflection: vec3f = sky(normalize(vec3f(R.x,0.06+0.34*hemi,R.z)),2.9);
      lit = paint*0.23 + mix(environment,reflection,0.25)*(0.18+0.53*rim) + vec3f(0.002,0.005,0.009);
    }
  } else if(kind<3.5) {
    lit = paint * 3.7;
  } else if(kind>5.5 && kind<6.5){
    wet = 1.0;
    let glint: vec3f = sky(normalize(vec3f(R.x,max(0.026,R.y),R.z)),3.5);
    lit = lit*0.70+glint*(0.055+0.34*rim)*smoothstep(-0.26,0.42,R.y);
    lit += warm*(0.34*sheen+0.57*pow(max(0.0,dot(R,sunDirection())),65.0));
  } else if(kind>6.5){
    let back: f32 = max(0.0,dot(-V,sunDirection()));
    lit *= 0.79-0.59*pow(back,5.0)*sunPower;
    lit += paint*warm*rim*0.11;
  }
  if(props.y>0.5 && pos.y<0.85){
    // Damp paint at the moving waterline picks up narrow reflections.
    let line: f32 = heightAt(p.xz);
    let filmWet: f32 = 1.0-smoothstep(0.035,0.53,p.y-line);
    wet = max(wet,filmWet);
    lit = mix(lit,lit*0.65+vec3f(0.008,0.035,0.045)*(0.5+rim)+warm*sheen*0.48,filmWet);
  }
  lit += lightningSurface(n,V,wet);
  if(props.y>0.5){
    // Contact shading under the wheelhouse, along the hull and under the roof.
    let foot: vec2f = max(vec2f(0.0),abs(pos.xz+vec2f(0.0,0.33))-vec2f(1.19,1.86));
    let occlusion: f32 = 1.0-0.42*exp(-length(foot)*2.8)*(1.0-smoothstep(1.0,1.43,pos.y));
    let overhang: f32 = 1.0-0.43*smoothstep(2.74,3.26,pos.y)*(1.0-smoothstep(3.26,3.46,pos.y));
    lit *= (0.54+0.46*smoothstep(-0.28,0.78,pos.y))*occlusion*overhang;
    if(pos.y<1.14 && pos.z>1.2 && pos.z<5.2) {
      let deckAO: f32 = clamp(min(1.22-abs(pos.x),min(pos.z-1.36,5.01-pos.z)),0.0,1.0);
      lit *= 0.72+0.28*smoothstep(0.0,0.36,deckAO);
    }
  } else {
    lit *= 0.50 + 0.50*smoothstep(-0.55,2.15,p.y);
    let horizon: vec3f = mix(vec3f(0.28,0.37,0.50),vec3f(0.99,0.60,0.32),pow(max(0.0,dot(-V,sunDirection())),18.0));
    lit = mix(lit,horizon,(1.0-exp(-dist*0.00079))*(1.0-0.6*u.weather.x));
  }
  return develop(mix(lit,mistColor(-V),airOpacity(dist)),screen);
}

fn sprayColor(radial: vec3f, screen: vec2f) -> vec4f {
  let r2: f32 = dot(radial.xy,radial.xy);
  let opacity: f32 = radial.z * (1.0-smoothstep(0.0,1.0,r2));
  let sun: f32 = pow(max(0.0,dot(viewRay(screen),sunDirection())),14.0);
  let glow: vec3f = vec3f(1.0,0.74,0.40)*sunStrength()*(0.12+sun*0.59);
  let mist: vec3f = vec3f(0.45,0.56,0.63)*(1.0-0.51*u.weather.x)+glow+vec3f(0.41,0.56,0.80)*u.weather.w;
  return vec4f(develop(mist,screen),opacity);
}
