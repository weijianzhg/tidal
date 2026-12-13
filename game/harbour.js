// The mainland continues past both edges of the chart. Its local X points
// west and local Z points out to sea, matching the island village builders.
export const mainland={kind:'mainland', x:40, z:326, seed:1786, heading:Math.PI};
export const pier={half:2.6, length:36, deck:1.76};
export const harbour={name:'South Quay',x:mainland.x-5.6,z:mainland.z-24,kind:'berth'};
export function coastZ(x){
  const d=x-mainland.x, a=Math.abs(d);
  const side=Math.min(1,Math.max(0,(a-84)/115));
  return mainland.z-side*side*(3-2*side)*(39+16*Math.sin(d*.029)+9*Math.sin(d*.07)+3*Math.cos(d*.19));
}
export function pierGap(x,z){
  const dx=Math.abs(x-mainland.x)-pier.half, dz=mainland.z-pier.length-z;
  return Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz));
}
export function landingGap(x,z){
  return Math.min(coastZ(x)-z,pierGap(x,z));
}
export function dockState(s){
  if(s.fish&&(s.fish.wreck||s.fish.phase!=='stowed'))return '';
  if(s.mooring) return s.mooring.t<1?'Securing lines':'Cast off';
  if(s.z<mainland.z-pier.length-22 || Math.abs(s.x-mainland.x)>30) return '';
  const gap=pierGap(s.x,s.z);
  if(Math.abs(s.speed)*1.94384>=4) return 'Slow below 4 kn';
  if(gap>12) return 'Approach the pier';
  return 'Moor';
}

// Sweep the bow, keel and transom against the pier. A circular exclusion
// zone the length of the boat would leave a large gap when parallel.
export function clearMainland(s){
  if(s.z<mainland.z-85) return '';
  const shore=coastZ(s.x);
  const limit=shore-(Math.abs(s.x-mainland.x)<80?7:11);
  let hit='';
  if(s.z>limit){s.z=limit;hit='Seawall';}
  if(Math.abs(s.x-mainland.x)>11 || s.z<mainland.z-pier.length-9) return hit;
  const dx=Math.sin(s.yaw),dz=-Math.cos(s.yaw);
  for(const h of [-3.6,-1.8,0,1.8,3.6]){
    const x=s.x+dx*h-mainland.x, z=s.z+dz*h-(mainland.z-pier.length);
    const side=Math.abs(x)-pier.half;
    if(side>=2.45 || z<=-2.45)continue;
    if(side< -z) s.z-=z+2.45;
    else s.x+=(Math.sign(x)||1)*(2.45-side);
    hit='South Quay';
  }
  return hit;
}
export function toggleMooring(s){
  if(s.fish?.wreck)return;
  if(s.fish&&s.fish.phase!=='stowed'){
    const towing=s.fish.phase==='tow'||s.fish.phase==='setting';
    s.notices.push(['Trawl in use',towing?'Haul the net before mooring':'Wait for the crew to finish unloading']);
    return;
  }
  if(s.mooring){
    if(s.mooring.t<1)return;
    if(s.mode==='fishing'&&!s.fish.bank.fuel){
      s.notices.push(['Tank empty','Open the harbour office to refuel before casting off']);
      return;
    }
    s.notices.push(['Lines released',Math.cos(s.yaw)<0?'Hold S to reverse away from the quay':'Hold W to sail out']);
    if(s.mode==='fishing')s.departing=true;
    s.mooring=null;
    return;
  }
  if(dockState(s)!=='Moor'){
    s.notices.push(['South Quay','Come within 12 m of the pier at less than 4 kn']);
    return;
  }
  const side=s.x<mainland.x?-1:1;
  s.departing=false;
  const heading=Math.cos(s.yaw)<0?Math.PI:0;
  const angle=Math.atan2(Math.sin(heading-s.yaw),Math.cos(heading-s.yaw));
  const z=Math.max(mainland.z-29,Math.min(mainland.z-11,s.z));
  const x=mainland.x+side*(pier.half+2.5);
  const width=pier.half+2.5+3.6*Math.abs(Math.sin(s.yaw));
  // When arriving at the nose of the pier, first clear its corner at
  // constant heading. Only then start rotating the boat into the berth.
  const move=Math.max(0,width-Math.abs(s.x-mainland.x));
  const lead=move>.06 ? .33 : 0;
  s.mooring={t:0,side,x,z,angle,x0:s.x,z0:s.z,yaw:s.yaw,lead,move,width,
    duration:1.4+Math.hypot(x-s.x,z-s.z)*.23+Math.abs(angle)*.6+move*.34};
  s.speed=s.throttle=s.rudder=s.turn=s.blocked=0;
  s.brake=true;
}
export function haulAlongside(s,dt){
  const m=s.mooring;
  if(m.t===1) return;
  m.t=Math.min(1,m.t+dt/m.duration);
  const ease=t=>t*t*(3-2*t);
  const along=Math.max(0,(m.t-m.lead)/(1-m.lead));
  const k=ease(along);
  const cross=m.lead?ease(Math.min(1,m.t/m.lead)):1;
  s.yaw=m.yaw+m.angle*ease(Math.min(1,along*1.5));
  const spare=Math.abs(m.x0-mainland.x)+cross*m.move-m.width;
  s.x=m.x+m.side*(3.6*Math.abs(Math.sin(s.yaw))+spare*(1-k));
  s.z=m.z0+(m.z-m.z0)*k;
  clearMainland(s);
  if(m.t===1){
    s.x=m.x;s.z=m.z;
    if(s.mode!=='fishing')s.notices.push(['Moored at South Quay','Engine off · Cast off to sail again']);
  }
}

// With the engine out, the harbour launch takes the boat in. The trip
// keeps its catch and damage. Only a wreck requires a replacement boat.
export function towToPort(s){
  if(s.mode!=='fishing'||s.fish.bank.fuel>0||s.fish.wreck||s.mooring||s.fish.phase!=='stowed')return false;
  Object.assign(s,{x:harbour.x,z:harbour.z,yaw:0,speed:0,target:-1,track:[],notices:[]});
  s.fish.peril=s.fish.roll=s.fish.rollRate=0;
  toggleMooring(s);
  haulAlongside(s,20);
  return true;
}

// Draw the two lines from the moving cleats to the nearest fixed bollards.
export function mooringLines(s,mesh,frame){
  const m=s.mooring;
  if(!m || m.t<1)return;
  const side=-m.side*Math.sign(Math.cos(s.yaw));
  for(const [x,y,z] of [[1.31,1.43,-4.08],[1.66,1.23,4]]){
    const a=[0,1,2].map(i=>frame[24+i]+side*x*frame[28+i]+y*frame[32+i]+z*frame[36+i]);
    const post=Math.max(0,Math.min(8,Math.round((mainland.z-a[2]-1.35*Math.sign(z*Math.cos(s.yaw)))/4)-1));
    const b=[mainland.x+m.side*2.18,pier.deck+.24,mainland.z-4-4*post];
    let last=a;
    for(let i=1;i<=8;i++){
      const t=i/8;
      const p=a.map((v,j)=>v+(b[j]-v)*t-(j===1 ? .25*t*(1-t) : 0));
      mesh.tube(last,p,.037,.037,0xd3b287,4,4);
      last=p;
    }
  }
}
