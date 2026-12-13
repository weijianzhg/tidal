import {coastZ} from './harbour.js';
// Six herring gulls share a flight direction but keep their own stroke, bank,
// and altitude. Coordinates in this formation are starboard, forward, height.
const gullFormation = [
  [-3.0, -1.6, 7.9, -0.19],
  [ 4.3,  0.1, 8.9,  0.21],
  [12.7,  6.5, 8.4,  0.12],
  [ 4.4, 12.0, 7.5, -0.14],
  [-7.1, 14.1, 4.5, -0.29],
  [-13.8,22.0, 3.4, -0.22]
];

export function drawGulls(mesh, flock, age) {
  if(age<0 || age>=20) return;
  const {sin,cos,hypot,atan2,PI}=Math;
  const tau=2*PI, turn=sin(flock.yaw), fore=cos(flock.yaw);
  const speed=Math.max(0,flock.speed);
  const side=flock.first||flock.seed%2===0 ? 1 : -1;
  const wind=flock.seed*2.931;
  const boat=flock.boat || {x:flock.x+turn*age*speed,z:flock.z-fore*age*speed};
  const ease=(a,b,t)=>{
    const m=Math.min(1,Math.max(0,(t-a)/(b-a)));
    return m*m*(3-2*m);
  };
  const tri=(a,b,c,paint)=>mesh.tri(a,b,c,paint,7);
  const quad=(a,b,c,d,paint)=>mesh.quad(a,b,c,d,paint,7);
  for(let i=0;i<gullFormation.length;i++){
    const [right,along,alt,angle]=gullFormation[i];
    const phase=wind+i*2.371;
    const scale=1+0.06*sin(phase+0.78);
    // The opening flight peels away in a wide arc. Later groups cross
    // the course from either beam, matching some of the ship's speed.
    function path(t) {
      let x,z;
      if(flock.first) {
        const v=10.65+1.4*cos(phase);
        const omega=0.16+0.023*sin(phase);
        x=right+v*(cos(angle)-cos(angle+omega*t))/omega;
        z=along+v*(sin(angle+omega*t)-sin(angle))/omega;
      }else{
        // Share the long-term velocity, allowing each bird to weave within
        // its own lane without drifting into the next bird's wings.
        x=side*(71+0.95*right-(10.7+1.2*cos(wind))*t+1.2*sin(t*0.55+phase));
        z=15+along*0.91+(speed*0.96+1.3*sin(wind))*t+3.2*sin(t*0.44+wind)+1.4*sin(t*0.49+phase);
      }
      x+=1.21*(sin(t*0.79+phase)-sin(phase));
      z+=0.85*(cos(t*0.53+phase)-cos(phase));
      const px=flock.x+fore*x+turn*z, pz=flock.z+turn*x-fore*z;
      let y=alt+1.74*(sin(t*0.67+phase)-sin(phase))+1.24*sin(t*0.41);
      // Clear the mast and the island skylines. Low birds skim the crests
      // between shoals, then gain altitude as the flock departs.
      y=Math.max(2.32+0.26*sin(phase+t),y) + 12*ease(10,19,t);
      const lift=1-ease(7.1,21,hypot(px-boat.x,pz-boat.z));
      y+=lift*Math.max(0,7.65-y);
      for(const isle of flock.islands||[]){
        const gap=hypot(px-isle.x,pz-isle.z)-isle.radius;
        y+=(1-ease(5,99,gap))*Math.max(0,53-y);
      }
      y+=(1-ease(0,65,coastZ(px)-pz))*Math.max(0,41-y);
      return [px,y,pz];
    }
    const [x,y,z]=path(age), a=path(age-0.10), b=path(age+0.10);
    const dx=b[0]-a[0], dz=b[2]-a[2], dy=b[1]-a[1];
    const yaw=atan2(dx,-dz);
    const pitch=atan2(dy,hypot(dx,dz))*0.74;
    const bank=(flock.first?-0.17:0.12*side)+0.23*sin(phase+age*0.86)+0.08*cos(age*1.75+phase);
    const sy=sin(yaw), cy=cos(yaw), sp=sin(pitch), cp=cos(pitch), sr=sin(bank), cr=cos(bank);
    const beat=tau*age*(2.13+0.27*sin(phase))+phase+0.46;
    const flap=ease(-0.32,0.43,sin(phase*1.9+age*1.47+0.13));
    const heave=-0.036*sin(beat)*flap;
    // Body coordinates are lateral, vertical, forward. The axis frame
    // follows the flight tangent, with a small opposing heave per stroke.
    function p(lateral,h,f){
      const u=lateral*cr-h*sr, v=lateral*sr+h*cr;
      const advance=f*cp-v*sp;
      return [x+scale*(cy*u+sy*advance), y+heave+scale*(v*cp+sp*f), z+scale*(sy*u-cy*advance)];
    }
    const white=0xf4f5f3, cloud=0xd9e0e5, mantle=0xa3afb9, dark=0x222934;
    // A continuous tapered body, neck and rounded head.
    let previous;
    for(const [f,h,rx,ry] of [
      [-0.225,0.015,0.034,0.024],[-0.12,0.003,0.067,0.060],
      [0.003,0.000,0.081,0.084],[0.113,0.012,0.071,0.074],
      [0.172,0.036,0.044,0.050],[0.226,0.049,0.051,0.054],
      [0.271,0.044,0.027,0.027]
    ]){
      const ring=[];
      for(let k=0;k<8;k++) ring.push(p(rx*sin(tau*k/8),h+ry*cos(tau*k/8),f));
      if(previous){
        for(let k=0;k<8;k++){
          const j=(k+1)%8;
          const paint=f<0.16 && (k===0 || k===7) ? mantle : white;
          quad(previous[k],previous[j],ring[j],ring[k],paint);
        }
      }
      previous=ring;
    }
    for(let k=0;k<8;k++){
      tri(previous[k],previous[(k+1)%8],p(0,0.031,0.352),k<4?0xe6ad35:0xf4be45);
    }
    for(const hand of [-1,1]){
      tri(p(hand*0.048,0.063,0.227),p(hand*0.047,0.043,0.24),p(hand*0.052,0.047,0.22),dark);
      // Fan tail and its narrow trailing edge.
      const end=p(hand*0.103,0.023,-0.322);
      quad(p(0,0.023,-0.16),p(hand*0.05,0.022,-0.16),end,p(0,0.034,-0.343),white);
      tri(p(hand*0.05,0.022,-0.16),end,p(0,-0.018,-0.17),cloud);
      tri(end,p(0,-0.018,-0.17),p(0,0.034,-0.343),cloud);

      // Rotate the upper wing and hand independently. A delayed wrist
      // reversal gives a cupped recovery and a flatter driving stroke.
      const arm=0.30+0.074*sin(phase+age*1.9)+flap*(0.82*sin(beat)-0.14);
      const wrist=-0.36+0.076*hand*sin(age*1.12+phase)+flap*(0.92*sin(beat-0.86)+0.10);
      const pivot=0.357;
      function section(r,rise,front,rear){
        const inner=Math.min(pivot,r), outer=Math.max(0,r-pivot);
        const span=hand*(0.038+inner*cos(arm)+outer*cos(wrist));
        const up=0.023+rise+inner*sin(arm)+outer*sin(wrist);
        const mid=front*0.6+rear*0.4;
        const camber=0.098*(front-rear);
        return [p(span,up,front),p(span,up+camber,mid),p(span,up-0.014,rear),p(span,up-0.55*camber,mid)];
      }
      let root=section(0,0,0.095,-0.115);
      for(const [r,rise,front,rear,paint] of [
        [0.19,-0.008,0.082,-0.138,mantle],
        [pivot,0.018,0.130,-0.082,mantle],
        [0.46,0.027,0.086,-0.099,0x94a0ac],
        [0.56,0.029,0.022,-0.125,0x717d8b],
        [0.666,0.033,-0.080,-0.166,dark]
      ]) {
        const next=section(r,rise,front,rear);
        for(let j=0;j<4;j++){
          const k=(j+1)%4;
          const color=paint===dark ? dark : j===1 ? cloud : j>=2 ? white : paint;
          quad(root[j],root[k],next[k],next[j],color);
        }
        root=next;
      }
      const tip=section(0.765,0.046,-0.187,-0.201)[0];
      for(let k=0;k<4;k++) tri(root[k],root[(k+1)%4],tip,dark);
      tri(root[1],root[2],section(0.726,0.018,-0.217,-0.22)[0],dark);
      tri(root[2],root[3],section(0.692,0.012,-0.23,-0.24)[0],dark);
    }
  }
}
