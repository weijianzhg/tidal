fn boatBasis(point: vec3f) -> vec3f {
  var aft: f32 = point.z;
  if(point.y>4.91 && point.x>0.2 && point.z<0.85){
    aft += point.x*0.09*sin(u.eye.w*(5.5+2.6*u.weather.z)-point.x*6.0);
  }
  return point.x*u.beam.xyz + point.y*u.mast.xyz + aft*u.aft.xyz;
}
// Broken bonds on dressed stone, overlapping slate courses and salt stains.
// Fade individual joints before they become smaller than a screen pixel.
fn courses(uv: vec2f, scale: f32, dist: f32) -> f32 {
  let row: f32 = floor(uv.y*scale);
  let brick: vec2f = vec2f(uv.x*scale*.53+fract(row*.5),uv.y*scale);
  let cell: vec2f = floor(brick);
  let noise: f32 = fract(52.982*fract(dot(cell,vec2f(.06711056,.00583715))));
  let joint: vec2f = min(fract(brick),1.0-fract(brick));
  let width: f32 = min(.22,.018+dist*scale*.00046);
  let gap: f32 = smoothstep(.012,.012+width,min(joint.x*1.9,joint.y));
  let grain: f32 = .86+noise*.27+.12*fract(brick.y);
  return mix(grain*(.56+.44*gap),1.0,smoothstep(58.0,183.0,dist*scale));
}
// Keep cloud detail behind the skyline. Light scattered in front of each
// ridge comes from the same sky, but the solid slope still occludes the
// light source. Low mist pools in the valleys before it covers the peaks.
fn landAir(lit: vec3f, p: vec3f, ray: vec3f, dist: f32, kind: f32) -> vec3f {
  let fog: f32 = u.weather.y;
  let rain: f32 = u.weather.z;
  let gale: f32 = stormForce();
  let mist: vec3f = mistColor(ray);
  let near: vec3f = mix(lit,mist,airOpacity(dist));
  if (dist<58.0) { return near; }
  let height: f32 = max(0.0,p.y);
  let valley: f32 = exp(-height*.024);
  let bank: f32 = smoothstep(58.0,265.0,dist);
  let overcast: f32 = u.weather.x;
  let sampleY: f32 = mix(.027+.21*ray.y,ray.y,overcast);
  let horizon: vec3f = sky(normalize(vec3f(ray.x,sampleY,ray.z)),mix(4.75,2.55,overcast));
  let air: vec3f = mix(vec3f(.217,.304,.412)*duskScale(),horizon,.44);
  let shade: vec3f = mix(air,mist,overcast);
  var haze: vec3f = shade*(.91+.09*valley);
  var depth: f32 = dist*(.00097+.00027*valley+.00032*overcast+.00102*rain+.0089*fog*(1.0-.85*gale));
  if (overcast>.01) {
    // Sample a layer in the air between the camera and the hills.
    // Projecting onto the ground instead would stretch clouds over cliffs.
    let point: vec3f = u.eye.xyz+ray*min(dist,325.0);
    let wind: vec2f = mix(vec2f(7.5,3.6),vec2f(8.5,12.7),gale)*u.eye.w;
    let uv: vec2f = (point.xz-wind)*.00128+vec2f(.0012,.0047)*point.y;
    let cloud: vec4f = foamTexture(uv,1.85);
    let tendril: f32 = foamTexture(uv*2.79+cloud.ra*.095,2.55).r;
    let vapour: f32 = smoothstep(.24,.69,.71*cloud.r+.29*tendril);
    let high: f32 = smoothstep(11.0,60.0,point.y+21.0*(vapour-.5));
    let scattering: f32 = high*overcast*(.21+.37*vapour);
    haze = mix(haze,horizon,scattering);
    haze *= 1.0-overcast*(.13+.31*high)*(.98-.63*vapour);
    depth *= 1.0+overcast*(.53*(vapour-.42)+.28*valley);
  }
  // Rain darkens the hillside while lightning lights the air around it.
  let ambient: vec3f = lit*mix(1.0,.43+.12*valley,gale);
  let far: vec3f = mix(ambient,haze,1.0-exp(-depth));
  if (abs(kind-3.0)<.5) { return near; }
  let distant: f32 = smoothstep(490.0,1150.0,dist);
  return mix(near,mix(far,mix(air,horizon,overcast),.24*distant),bank);
}

fn materialColor(p: vec3f, norm: vec3f, tint: vec3f, props: vec2f, pos: vec3f, screen: vec2f) -> vec3f {
  let kind: f32 = props.x;
  let V: vec3f = normalize(u.eye.xyz - p);
  var n: vec3f = normalize(norm);
  if(dot(n,V)<0.0){ n = -n; }
  let L: vec3f = normalize(vec3f(0.41,0.59,-0.82));
  let direct: f32 = max(0.0,dot(n,L));
  let hemi: f32 = 0.5+0.5*n.y;
  let sunPower: f32 = (1.0 - u.weather.x*0.92)*(1.0-u.frame.w*.935);
  let dim: f32 = 1.0 - u.weather.x*0.29 - u.weather.z*0.16;
  let R: vec3f = reflect(-V,n);
  let rim: f32 = pow(1.0-clamp(dot(n,V),0.0,1.0),4.0);
  let sheen: f32 = pow(max(0.0,dot(R,L)),33.0);
  let exposure: f32 = sunlight(p+n*.17);
  var warm: vec3f = vec3f(1.3,0.88,0.52)*sunPower*exposure;
  let ambient: vec3f = mix(vec3f(0.105,0.18,0.21),vec3f(0.63,0.73,0.95),hemi)*dim*duskScale();
  let bounced: vec3f = vec3f(0.125,0.086,0.07)*(1.0-abs(n.y))*sunPower;
  let dist: f32 = length(p-u.eye.xyz);
  let lod: f32 = clamp(log2(dist*0.085),0.0,5.4);
  var paint: vec3f = tint*tint;
  if(kind>4.5 && kind<5.5) {
    let uv: vec2f = p.xz + vec2f(0.42,-0.78)*p.y;
    let rocky: vec4f = foamTexture(uv/26.0,lod-1.5);
    let flecks: vec4f = foamTexture(uv/4.0,lod);
    let strata: f32 = foamTexture(vec2f(uv.x*.032,(p.y+.11*p.x-.16*p.z)*.43),lod).r;
    paint *= (0.10+0.68*rocky.x+0.51*flecks.x+0.30*flecks.y+.57*strata);
    let damp: f32 = 1.0-smoothstep(.3,2.45,p.y+.74*(flecks.x-.5));
    paint *= mix(vec3f(1.0),vec3f(.39,.54,.51),damp);
    paint += vec3f(.077,.103,.026)*smoothstep(.53,.81,rocky.x)*smoothstep(.3,.84,n.y)*(1.0-damp);
  }
  if(kind>3.5 && kind<4.5) {
    let wood: vec4f = foamTexture(vec2f(pos.x*1.7+pos.y*0.33,pos.z*0.10+pos.y*0.32),lod);
    paint *= 0.61+0.59*wood.a+0.17*wood.b;
  }
  if(kind>7.5 && kind<11.5){
    let coords: vec2f = vec2f(p.x+p.z*.69,p.z*.41+p.y-.32*p.x);
    let patina: vec4f = foamTexture(coords*.134,lod-.82);
    let dust: vec4f = foamTexture(coords*1.42,lod+.75);
    let face: f32 = dot(p.xz,normalize(vec2f(.0001,0.)+vec2f(n.z,-n.x)));
    if(kind<8.5){
      let v: f32 = mix(p.y,p.z,smoothstep(.78,.95,abs(n.y)));
      let u1: f32 = mix(face,p.x,smoothstep(.78,.95,abs(n.y)));
      paint *= courses(vec2f(u1,v)+.038*patina.rg,2.3,dist)*(.52+.63*patina.r+.28*dust.a);
      let tide: f32 = smoothstep(.36,1.7,p.y-.56*patina.r);
      paint *= mix(vec3f(.21,.31,.24),vec3f(1.0),tide);
    }else if(kind<9.5){
      paint *= courses(vec2f(face,p.y*1.54),3.7,dist)*(.63+.45*patina.r+.18*dust.b);
    }else if(kind<10.5){
      let stains: f32 = foamTexture(vec2f(face*.37,p.y*.046),lod).r;
      paint *= .62+.29*patina.a+.21*stains+.07*dust.b;
    }else{
      let field: f32 = foamTexture(p.xz*.029+vec2f(.11)*patina.r,lod-2.7).r;
      paint *= .41+.59*field+.42*patina.r+.21*dust.a;
      paint += vec3f(.089,.059,.004)*smoothstep(.52,.84,field);
    }
  }
  if(kind>13.5){
    // Exposed seams of rock on the upper slopes, dark scrub in the
    // gullies. World-space detail crosses the terrain triangle edges.
    let uv: vec2f = vec2f(p.x-.31*p.y,p.z*.74+.45*p.y);
    let folds: vec4f = foamTexture(uv*.0087,lod-3.3);
    let grain: vec4f = foamTexture(uv*.045+folds.ra*.075,lod-1.15);
    let exposed: f32 = smoothstep(.34,.71,1.0-n.y+.29*folds.r+.0019*p.y);
    let rock: vec3f = vec3f(.121,.12,.11)*(.41+.56*folds.r+.39*grain.a);
    let heath: vec3f = vec3f(.054,.081,.043)*(.25+.84*folds.r+.53*grain.r);
    let slope: vec3f = mix(heath,rock,exposed);
    let scrub: vec3f = vec3f(.094,.118,.052)*(.35+.79*folds.r+.51*grain.r);
    paint = mix(scrub,slope,smoothstep(20.0,62.0,p.y));
  } else if(kind>12.5){
    let needles: vec4f = foamTexture(vec2f(p.x+.79*p.z,p.y*.66+p.z*.17)*.78,lod-.3);
    paint *= .42+.74*needles.x+.4*needles.a;
  }
  // Project the wheelhouse roof onto the moving deck in ship coordinates.
  if(props.y>0.5 && pos.y<3.16){
    let sail: vec2f = vec2f(dot(u.beam.xyz,L),dot(u.aft.xyz,L))/max(dot(u.mast.xyz,L),0.25);
    let hit: vec2f = abs(pos.xz + sail*(3.29-pos.y)+vec2f(0.0,0.22))-vec2f(1.34,1.74);
    let shadow: f32 = 1.0-smoothstep(-0.07,0.13,max(hit.x,hit.y));
    warm *= 1.0-0.92*shadow;
  }
  var lit: vec3f = paint*((ambient+bounced)*(.68+.32*exposure)+direct*warm);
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
    let wavering: f32 = .87+.16*foamTexture(vec2f(p.x+.8*p.z,p.y)*.67,lod).a;
    lit = paint * (1.68+1.33*u.weather.x+1.6*u.frame.w)*wavering;
  } else if(kind>5.5 && kind<6.5){
    wet = 1.0;
    let glint: vec3f = sky(normalize(vec3f(R.x,max(0.026,R.y),R.z)),3.5);
    lit = lit*0.70+glint*(0.055+0.34*rim)*smoothstep(-0.26,0.42,R.y);
    lit += warm*(0.34*sheen+0.57*pow(max(0.0,dot(R,sunDirection())),65.0));
  } else if(kind>6.5 && kind<7.5){
    let back: f32 = max(0.0,dot(-V,sunDirection()));
    lit *= 0.79-0.59*pow(back,5.0)*sunPower;
    lit += paint*warm*rim*0.11;
  } else if(kind>11.5 && kind<12.5){
    lit=paint*lensGain(V);
  }
  if(dist<170.0 && kind!=3.0){
    var pool: f32 = 0.0;
    for(var i: i32=0;i<8;i++){
      let delta: vec3f = u.lamps[i].xyz-p;
      let radius2: f32 = dot(delta,delta);
      let fall: f32 = max(0.0,1.0-radius2*.010);
      pool += fall*fall*max(.12,dot(n,normalize(delta)))*u.lamps[i].w/(1.0+radius2);
    }
    lit += (paint+.04)*vec3f(1.0,.485,.155)*pool*(1.42+u.weather.x+2.9*u.frame.w);
  }
  if(props.y>0.5 && pos.y<0.85){
    // Damp paint at the moving waterline picks up narrow reflections.
    let line: f32 = heightAt(p.xz);
    let filmWet: f32 = 1.0-smoothstep(0.035,0.53,p.y-line);
    wet = max(wet,filmWet);
    lit = mix(lit,lit*0.65+vec3f(0.008,0.035,0.045)*(0.5+rim)+warm*sheen*0.48,filmWet);
  }
  if (props.y>0.5 && kind<2.5) {
    let slick: f32 = stormForce()*smoothstep(.33,.97,n.y);
    let skyFilm: vec3f = mistColor(R)*(.14+.94*rim);
    lit = mix(lit,.74*lit+skyFilm,slick);
    wet = max(wet,slick);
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
    lit *= 0.48 + 0.52*smoothstep(-0.25,2.15,p.y);
  }
  return develop(landAir(lit,p,-V,dist,kind)+beaconGlow(-V,dist),screen);
}

fn sprayColor(radial: vec3f, screen: vec2f) -> vec4f {
  let r2: f32 = dot(radial.xy,radial.xy);
  let opacity: f32 = radial.z * (1.0-smoothstep(0.0,1.0,r2));
  let sun: f32 = pow(max(0.0,dot(viewRay(screen),sunDirection())),14.0);
  let glow: vec3f = vec3f(1.0,0.74,0.40)*sunStrength()*(0.12+sun*0.59);
  let mist: vec3f = vec3f(0.45,0.56,0.63)*(1.0-0.51*u.weather.x)+glow+vec3f(0.41,0.56,0.80)*u.weather.w;
  return vec4f(develop(mist*duskScale(),screen),opacity);
}
