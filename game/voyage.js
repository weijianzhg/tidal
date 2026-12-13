import {shoreRadius} from './islands.js';
import {lightningAt} from './flash.js';
import {harbour,clearMainland,haulAlongside} from './harbour.js';
import {fishery,fishStep,burnDiesel,groundImpact,grounds,chartSea} from './fishery.js';

// World units are metres and seconds. North is -Z, angles clockwise from north.
export const islands = [
  {name:'Beacon Isle', x:-76,z:-192,radius:42,height:14,kind:'light',seed:91},
  {name:'Port Rowan', x:188,z:-304,radius:65,height:21,kind:'port',seed:127},
  {name:'Castle Rock', x:252,z:96,radius:58,height:21,kind:'ruin',seed:237},
  {name:'The Narrows', x:-126,z:185,radius:49,height:32,kind:'arches',seed:351},
  {name:'Pine Haven', x:-315,z:-95,radius:60,height:24,kind:'pines',seed:495}
];
export const destinations=[...islands,harbour,...grounds];
export const conditions = {
  clear:{name:'Clear',cloud:0,fog:0,rain:0,waves:0.92,wind:8},
  overcast:{name:'Overcast',cloud:0.86,fog:0.05,rain:0,waves:1.08,wind:13},
  squall:{name:'Squall',cloud:1,fog:0.035,rain:1,waves:1.62,wind:26},
  fog:{name:'Sea fog',cloud:0.55,fog:1,rain:0,waves:0.65,wind:5}
};
// Severe weather is a deliberate choice, never part of the automatic cycle.
export const weatherOptions={...conditions,storm:{name:'Storm',cloud:1,fog:.17,rain:1,waves:1.98,wind:37}};
const gustIncrease={cloud:0,fog:.14,rain:0,waves:.42,wind:16};
const weatherCycle=['clear','overcast','squall','overcast','fog'];
const clamp=(value,a,b)=>Math.max(a,Math.min(b,value));
export const wrapped=a=>Math.atan2(Math.sin(a),Math.cos(a));
const degrees=a=>(Math.round(a*180/Math.PI)%360+360)%360;
const headingText=a=>String(degrees(a)).padStart(3,'0')+'°';
export const distanceTo=(boat,isle)=>Math.hypot(boat.x-isle.x,boat.z-isle.z);
export const bearing=(boat,isle)=>Math.atan2(isle.x-boat.x,boat.z-isle.z);
export function toCoast(boat,isle){
  if(isle===harbour||isle.kind==='ground')return distanceTo(boat,isle);
  const a=Math.atan2(boat.z-isle.z,boat.x-isle.x);
  return distanceTo(boat,isle)-shoreRadius(isle,a);
}

export function newVoyage(fromQuay=false) {
  return {
    ...(fromQuay?{x:harbour.x,z:183,yaw:Math.PI}:{x:0,z:0,yaw:-0.19}),
    speed:0,throttle:0,rudder:0,turn:0,brake:false,blocked:0,impactYaw:0,mooring:null,
    time:3.3, elapsed:0, weather:'auto',cycle:0,forecast:40,sky:{...conditions.clear,flash:0,gale:0,gust:0},
    target:fromQuay?islands.length:0, visited:new Set(), notices:[], lastContact:-20, completed:false,
    track:[], nextSample:0
  };
}
export function newTrip(bank,seed){
  const s=newVoyage();
  Object.assign(s,{mode:'fishing',guided:true,x:harbour.x,z:220,yaw:0,target:islands.length+1,fish:fishery(seed,bank)});
  fishStep(s,0,islands);
  return s;
}
export function newCruise(){
  const s=newTrip();
  return Object.assign(s,{mode:'cruise',guided:false,target:-1});
}
// A repeatable delivery on a separate boat. Its account never enters the ledger.
export function newStormRun(){
  const s=newTrip(undefined,731);
  Object.assign(s,{x:-78,z:-56,yaw:2.78,guided:false,target:islands.length});
  s.fish.hold=28;
  s.fish.heading=s.yaw;
  s.passage={limit:100,result:'',finish:0};
  changeWeather(s,'storm',true);
  return s;
}
export function condition(state){
  return state.weather==='auto'?weatherCycle[state.cycle]:state.weather;
}
export function changeWeather(state,key,immediate=false){
  if(state.passage&&key!=='storm')return;
  state.weather=key;
  state.forecast=32;
  if(immediate) {
    advanceWeather(state,0,true);
  }
}
function advanceWeather(s,dt,immediate=false){
  if(s.weather==='auto' && (s.forecast-=dt)<=0) {
    s.cycle=(s.cycle+1)%weatherCycle.length;
    s.forecast=[45,24,31,23,36][s.cycle];
  }
  const target=weatherOptions[condition(s)];
  const blend=immediate?1:1-Math.exp(-dt*(s.weather==='auto' ? .29 : 1.45));
  // Groups of larger seas build and pass. The wind, foam, rain and hull
  // all respond to the same envelope, with a small variation between sets.
  const sky=s.sky;
  sky.gale+=((s.weather==='storm'?1:0)-sky.gale)*blend;
  sky.gust=sky.gale*Math.pow(.5+.5*Math.cos(.385*(s.time-9)+.49*Math.sin(s.time*.21)),3);
  for(const k of ['cloud','fog','rain','waves','wind']){
    sky[k]+=(target[k]+gustIncrease[k]*sky.gust-sky[k])*blend;
  }
  s.sky.flash=lightningAt(s.time,s.sky.rain);
}
// Samples are fixed in the world. They survive a change of heading or a stop.
function stern(s){
  return {x:s.x-4.9*Math.sin(s.yaw),z:s.z+4.9*Math.cos(s.yaw),speed:s.speed,time:s.time};
}
export function writeTrack(s,buffer){
  let point=stern(s);
  for(let i=0;i<10;i++){
    if(i && s.track[i-1]) point=s.track[i-1];
    buffer.set([point.x,point.z,Math.max(0,point.speed),s.time-point.time],72+4*i);
  }
}
function markArrival(s,i){
  const fresh=!s.visited.has(i);
  if(fresh) s.visited.add(i);
  if(s.target===i){
    const next=islands.map((isle,j)=>({j,d:distanceTo(s,isle)}))
      .filter(n=>!s.visited.has(n.j)).sort((a,b)=>a.d-b.d)[0];
    s.target=!s.mode&&next?next.j:-1;
  }
  if(fresh && s.visited.size===islands.length) {
    s.completed=true;
    s.notices.push(['Archipelago explored','All five islands visited · Keep exploring at your own pace']);
  } else {
    s.notices.push([islands[i].name, fresh?'Island discovered · '+s.visited.size+' of 5':'Destination reached']);
  }
}
// Maintain the engine setting when the helmsman releases a throttle key.
// Integrating in short steps keeps shoreline contacts stable at low frame rates.
export function advanceVoyage(s, input, seconds, spectrum){
  let remaining=seconds;
  while(remaining>1e-7){
    const run=s.passage;
    if(run?.result)break;
    const dt=Math.min(remaining,1/60);
    remaining-=dt;
    if(s.time>=s.nextSample){
      s.track.unshift(stern(s));
      if(s.track.length>9) s.track.pop();
      s.nextSample=(s.nextSample || s.time)+0.4;
    }
    s.elapsed+=dt;
    s.time+=dt;
    advanceWeather(s,dt);
    if(s.fish){
      fishStep(s,dt,islands,spectrum);
      if(s.fish.wreck){
        if(run&&s.fish.wreck.time>4.1)run.result='wreck';
        continue;
      }
    }
    if(run&&!s.mooring&&s.elapsed>=run.limit-1e-7){
      run.result='timeout';
      break;
    }
    if(s.mooring){
      if(run&&!run.finish)run.finish=s.elapsed-dt;
      haulAlongside(s,dt);
      if(run&&s.mooring.t===1)run.result='landed';
      if(s.mooring.t===1 && s.target===islands.length) s.target=-1;
      continue;
    }
    const throttle=Number(input.up)-Number(input.down);
    // Holding the key against a shoal should not repeatedly restart the boat.
    if(s.blocked!==throttle || Math.abs(s.yaw-s.impactYaw)>0.22) s.blocked=0;
    if(input.stop){s.throttle=0;s.brake=true;}
    else if(throttle && !s.blocked){
      s.brake=false;
      s.throttle=clamp(s.throttle+dt*throttle*0.66,-0.36,1);
    }
    const towing=s.fish&&s.fish.phase!=='stowed';
    if(towing)s.throttle=['haul','empty'].includes(s.fish.phase)?0:clamp(s.throttle,0,1);
    burnDiesel(s,dt);
    const power=s.fish?.hull<55 ? .51+s.fish.hull*.0089 : 1;
    const topSpeed=towing?2.38:(12.6-2.7*s.sky.rain)*power;
    const goal=s.throttle*topSpeed;
    const accel=s.brake?6.7:(goal*s.speed<0 || Math.abs(goal)<Math.abs(s.speed)?3.3:2.35);
    s.speed+=clamp(goal-s.speed,-accel*dt,accel*dt);
    if(Math.abs(s.speed)<0.015 && !throttle && Math.abs(s.throttle)<0.002) s.speed=s.throttle=0;
    const rudder=Number(input.right)-Number(input.left);
    s.rudder+=(rudder-s.rudder)*(1-Math.exp(-dt*6.2));
    const agility=0.33+0.24*Math.min(1,Math.abs(s.speed)/4)-0.12*Math.max(0,(s.speed-5)/7.6);
    s.turn=s.rudder*agility*(towing ? .58 : 1)*(s.mode==='fishing'&&!s.fish.bank.fuel?Math.min(1,Math.abs(s.speed)):1);
    // Wind from 326° pushes the hull downwind, even in neutral. The
    // breakwater takes the force off the boat on the final approach.
    if(s.sky.gale>.001){
      const exposed=clamp((distanceTo(s,harbour)-25)/65,0,1);
      const drift=exposed*(.51*s.sky.gale+1.08*s.sky.gust);
      s.x+=Math.sin(.59)*drift*dt;
      s.z+=Math.cos(.59)*drift*dt;
      s.turn+=.045*drift*Math.sin(s.yaw+.59);
    }
    s.yaw+=s.turn*dt;
    s.x+=Math.sin(s.yaw)*s.speed*dt;
    s.z-=Math.cos(s.yaw)*s.speed*dt;
    if(s.departing&&(distanceTo(s,harbour)>48||Math.cos(s.yaw)*s.speed<-.1))s.departing=false;
    let contact=clearMainland(s);
    for(let i=0;i<islands.length;i++){
      const isle=islands[i], d=distanceTo(s,isle);
      if(d>isle.radius*1.09+45) continue;
      const gap=toCoast(s,isle);
      if(gap<=38 && (!s.visited.has(i)||s.target===i)) markArrival(s,i);
      if(gap<9.4){
        const a=Math.atan2(s.z-isle.z,s.x-isle.x);
        s.x+=Math.cos(a)*(9.42-gap);
        s.z+=Math.sin(a)*(9.42-gap);
        contact='Shallow water';
      }
    }
    const {radius,centreZ}=chartSea;
    const r=Math.hypot(s.x,s.z-centreZ);
    if(r>radius){
      s.x*=(radius-.02)/r;
      s.z=(s.z-centreZ)*(radius-.02)/r+centreZ;
      contact='Chart boundary';
    }
    if(contact){
      const impact=s.speed;
      s.blocked=Math.sign(s.speed);
      s.impactYaw=s.yaw;
      s.throttle=s.speed=0;
      groundImpact(s,impact,contact);
      if(s.fish&&(s.fish.wreck||s.elapsed===s.fish.lastHit))continue;
      if(s.elapsed-s.lastContact>4){
        if(contact!=='South Quay') s.notices.push([contact,'Turn or reverse to head back out']);
        s.lastContact=s.elapsed;
      }
    }
  }
}
