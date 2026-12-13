import {shoreRadius} from './islands.js';
import {harbour,landingGap} from './harbour.js';

// Metres, seconds, kilograms and integer pence. Catch rates, depths, prices
// and storm limits are gameplay values for the fictional Five Isles.
export const holdLimit=60, firstGoal=25000, knots=1.94384;
export const tankSize=40, startingFuel=24, startingCash=5000, dieselPrice=150;
export const chartSea={radius:605,centreZ:-140};
export const grounds=[
  {name:'South Bank',x:34,z:145,rx:71,rz:99,bed:'Muddy sand',depth:6.4},
  {name:'Eelgrass Reach',x:-204,z:6,rx:72,rz:92,bed:'Fine sand',depth:8.2},
  {name:'East Flats',x:174,z:-84,rx:96,rz:79,bed:'Sandy mud',depth:10.1},
  {name:'Outer Sound',x:-342,z:-326,rx:92,rz:116,bed:'Fine sand',depth:13.7},
  {name:'North Shoal',x:0,z:-501,rx:122,rz:86,bed:'Soft mud',depth:14.1},
  {name:'Far Sand',x:397,z:-213,rx:81,rz:118,bed:'Muddy sand',depth:16.4}
].map(g=>({...g,kind:'ground'}));
const bounded=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const money=p=>'£'+(p/100).toFixed(2);
export const weight=kg=>kg.toFixed(1)+' kg';
// Use the same tenth of a kilo and penny rounding on deck and at the market.
export const catchValue=f=>Math.round(Math.round(f.hold*10)*f.rate/10);
export function account(data={}){
  const read=v=>Number.isSafeInteger(v)&&v>=0?v:0;
  const cash=Number.isSafeInteger(data?.cash)&&data.cash>=0?data.cash:startingCash;
  const fuel=Number.isFinite(data?.fuel)?bounded(data.fuel,0,tankSize):startingFuel;
  return {cash,fuel,sales:read(data?.sales),landings:read(data?.landings),tenths:read(data?.tenths)};
}
export function migrateSales(old){
  if(!Number.isSafeInteger(old?.cash)||old.cash<0)return account();
  const sales=account(old);
  return account({...sales,cash:startingCash+sales.cash,sales:sales.cash});
}
// Fuel use is compressed to the scale of the map. A slow tow needs
// extra power for the net. A stopped or moored vessel burns nothing.
export function burnDiesel(s,dt){
  if(s.mode!=='fishing'||s.mooring||s.fish.wreck)return;
  const {bank,wire}=s.fish;
  const load=Math.abs(s.throttle);
  const rate=load>0?(.009+.063*load*load+.019*wire)*(1+.22*s.sky.rain):0;
  bank.fuel=Math.max(0,bank.fuel-rate*dt);
  if(!bank.fuel)s.throttle=0;
}
export function fuelQuote(bank,litres=tankSize){
  if(!Number.isFinite(litres)||litres<=0)return null;
  const space=tankSize-bank.fuel;
  const wanted=Math.min(space,litres);
  // Allow fractional litres at the pump. Round the price only once.
  const cost=Math.min(bank.cash,Math.round(wanted*dieselPrice));
  if(cost<=0)return null;
  return {litres:cost===Math.round(wanted*dieselPrice)?wanted:cost/dieselPrice,cost};
}
export function buyFuel(s,litres){
  if(s.mode!=='fishing'||s.mooring?.t!==1||s.fish.wreck)return null;
  const b=s.fish.bank;
  const quote=fuelQuote(b,litres);
  if(!quote)return null;
  b.cash-=quote.cost;
  b.fuel=Math.min(tankSize,b.fuel+quote.litres);
  return quote;
}
export function reserveFuel(s){
  if(s.mode!=='fishing'||s.mooring?.t!==1||s.fish.wreck)return false;
  const b=s.fish.bank;
  if(b.fuel>=1||b.cash>=dieselPrice||s.fish.hold)return false;
  b.fuel=4;
  return true;
}
function pocketField(seed){
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const pockets=[];
  for(const [i,g] of grounds.entries()){
    // A broad nursery along the first run. Only some of the other banks
    // hold a concentration on a given trip, and each has a different shape.
    const count=i===0?3:random()<.22?0:2+Math.floor(random()*3);
    for(let j=0;j<count;j++){
      const first=!i&&!j;
      const a=random()*6.283,r=.57*Math.sqrt(random());
      pockets.push({i,x:g.x+(first?(random()-.5)*16:g.rx*r*Math.sin(a)),
        z:g.z+(first?31+random()*24:g.rz*r*Math.cos(a)),
        rx:first?33:17+random()*24,rz:first?50:19+random()*26,
        phase:random()*6.283,stock:1,rich:.74+random()*.53});
    }
  }
  return pockets;
}
export function fishery(seed=Math.floor(Math.random()*4294967296),bank={}){
  return {bank:account(bank),seed,pockets:pocketField(seed),hold:0,net:0,hull:100,
    phase:'stowed',timer:0,wire:0,heading:0,roll:0,rollRate:0,peril:0,list:0,
    wreck:null,depth:0,bed:'',mark:0,dusk:false,lastHit:-10,rate:545+(seed%17)*8,
    lastHaul:0,haulTime:0,echo:[],nextEcho:0};
}
export function clearance(x,z,islands){
  let gap=landingGap(x,z);
  for(const land of islands){
    const dx=x-land.x,dz=z-land.z,d=Math.hypot(dx,dz);
    if(d<land.radius*1.1+Math.min(90,gap))gap=Math.min(gap,d-shoreRadius(land,Math.atan2(dz,dx)));
  }
  return gap;
}
export function seabed(s,x,z,islands){
  const gap=clearance(x,z,islands);
  const time=s.elapsed;
  let g=null,index=-1,dist=Infinity;
  for(let j=0;j<grounds.length;j++){
    const b=grounds[j],d=((x-b.x)/b.rx)**2+((z-b.z)/b.rz)**2;
    if(d<dist){dist=d;g=b;index=j;}
  }
  const ripples=.43*Math.sin(.073*x+.056*z)+.29*Math.sin(.18*z-.07*x);
  const shelf=bounded((dist-.5)/1.55);
  const depth=Math.max(1,Math.min(1.8+gap*.28,g.depth+(24-g.depth)*shelf+ripples+.5*Math.sin(time*.024)));
  const bed=gap<29?'Rock':dist<1.12?g.bed:'Gravel';
  let strength=0,source=null;
  if(gap>=29&&dist<1.12){
    for(const p of s.fish.pockets){
      if(p.i!==index)continue;
      const dx=x-p.x-10*Math.sin(time*.023+p.phase),dz=z-p.z-13*Math.cos(time*.017+p.phase);
      const q=1-(dx/p.rx)**2-(dz/p.rz)**2;
      const biomass=q*p.stock*p.rich*(.81+.19*Math.sin(.31*x+.16*z+p.phase));
      if(biomass>strength){strength=biomass;source=p;}
    }
  }
  return {depth,bed,mark:bounded(strength),source,gap};
}
export function gearAction(s,islands){
  if(s.passage)return false;
  const f=s.fish;
  if(!f||s.mode!=='fishing'||f.wreck||s.mooring)return false;
  const warn=(a,b)=>{s.notices.push([a,b]);return false};
  if(f.phase==='tow'||f.phase==='setting'){
    f.phase='haul';f.timer=0;f.startWire=f.wire;
    s.throttle=0;s.brake=true;
    return true;
  }
  if(f.phase!=='stowed')return false;
  if(!f.bank.fuel)return warn('Tank empty','Request a tow to South Quay for fuel');
  if(f.hold>=holdLimit)return warn('Hold full','Return to South Quay to sell the catch');
  if(s.speed<-.3||s.speed*knots>6)return warn('Slow down to set the trawl','Brake to less than 6 kn and face open water');
  if(Math.hypot(s.x-harbour.x,s.z-harbour.z)<48||
    [0,10,22,32].some(d=>clearance(s.x-d*Math.sin(s.yaw),s.z+d*Math.cos(s.yaw),islands)<25))
    return warn('Too close to shore','Find clear water with room for the net astern');
  f.phase='setting';f.heading=s.yaw;f.timer=f.net=f.wire=f.haulTime=0;
  s.throttle=.58;s.brake=false;
  return true;
}
export function sellCatch(s){
  if(s.passage)return;
  const f=s.fish;
  if(s.mode!=='fishing'||s.mooring?.t!==1||f.wreck||f.hold<=0||f.phase!=='stowed')return null;
  const tenths=Math.round(f.hold*10);
  const paid=catchValue(f);
  const goal=f.bank.sales<firstGoal&&f.bank.sales+paid>=firstGoal;
  f.bank.sales+=paid;f.bank.cash+=paid;f.bank.tenths+=tenths;f.bank.landings++;
  f.hold=0;
  // A new tide for the next outing. Selling twice or simply reopening
  // the market cannot refresh a depleted bank.
  f.pockets=pocketField(f.seed+Math.imul(f.bank.landings,0x9e3779b9));
  f.rate=545+(f.seed+f.bank.landings*7)%17*8;
  return {paid,goal,kg:tenths/10};
}
export function repairHull(s){
  if(s.mooring?.t!==1||s.fish.wreck||s.fish.hull>=100)return false;
  s.fish.hull=100;s.fish.list=0;
  return true;
}
function loseVessel(s,reason,sign){
  const f=s.fish;
  f.wreck={reason,sign:sign||1,time:0,loss:f.hold+f.net};
  f.phase='stowed';f.wire=f.net=f.hold=0;
  s.speed=s.throttle=s.turn=s.rudder=0;s.notices.length=0;
}
export function groundImpact(s,speed,obstacle){
  const f=s.fish;
  if(!f||s.mode!=='fishing'||f.wreck||obstacle==='Chart boundary'||Math.abs(speed)<1.15||s.elapsed-f.lastHit<1.2)return;
  f.lastHit=s.elapsed;
  const loss=Math.ceil((Math.abs(speed)-1)**1.7*(obstacle==='South Quay' ? .68 : 1.12));
  f.hull=Math.max(0,f.hull-loss);
  f.rollRate+=(Math.sign(s.turn)||1)*Math.min(1.36,loss*.038);
  if(!f.hull)return loseVessel(s,'Hull breached',Math.sign(f.rollRate));
  s.notices.push(['Grounding · −'+loss+'% hull',f.hull+'% remaining · Repairs at South Quay']);
}
function stability(s,f,dt,spectrum){
  // A damped roll response, forced by wave slope and a longer train of
  // gusts. Successive bad rolls accumulate faster than the boat can right.
  const side=Math.sin(s.yaw+.59),broad=Math.abs(side);
  const storm=bounded((s.sky.waves-1.1)/.52)*s.sky.rain;
  const shelter=bounded((Math.hypot(s.x-harbour.x,s.z-harbour.z)-25)/65);
  const gale=s.sky.gale||0, surge=s.sky.gust||0;
  const exposure=storm*shelter*(1+.12*gale+.38*surge);
  const load=f.hold/holdLimit,damage=1-f.hull/100;
  const stress=1+.32*load+.67*damage+.44*f.wire+.34*Math.abs(s.rudder)+.041*Math.abs(s.speed);
  const gust=Math.sin(1.64*s.time)+.35*Math.sin(2.28*s.time+.67);
  let slope=0;
  if(spectrum&&exposure>.01){
    const w=spectrum.sample(s.x,s.z,s.time,s.sky.waves);
    slope=w.dx*Math.cos(s.yaw)+w.dz*Math.sin(s.yaw);
  }
  const force=exposure*stress*(.365*side*gust+bounded(slope,-.26,.26));
  f.rollRate+=(5.4*(force-f.roll)-1.55*f.rollRate)*dt;
  f.roll+=f.rollRate*dt;
  f.list=damage*.17;
  // Charging through a wave train at full throttle can swamp even a
  // well-aligned boat. Easing off in a gust leaves room to recover.
  const pounding=bounded((Math.abs(s.speed)-5.9)/3.8)*(.43*gale+.37*surge);
  const hazard=exposure*((.21+.79*broad*broad)*stress+pounding)+Math.min(.35,Math.abs(f.roll)*.39);
  const rise=hazard>.83?(hazard-.83)*.20:-.12;
  f.peril=bounded(f.peril+dt*rise);
  if(f.peril>=1&&Math.abs(f.roll)>.25)loseVessel(s,'Capsized',Math.sign(f.roll));
}
export function fishStep(s,dt,islands,spectrum){
  if(s.mode!=='fishing')return;
  const f=s.fish;
  if(f.wreck){f.wreck.time+=dt;return;}
  if(s.mooring){
    f.peril=0;f.roll=f.rollRate=0;
    const bottom=seabed(s,s.x,s.z,islands);
    f.depth=bottom.depth;f.bed='Quay';f.mark=0;f.echo.length=0;f.nextEcho=s.elapsed;
    return;
  }
  stability(s,f,dt,spectrum);
  if(f.wreck)return;
  if(!f.bank.fuel&&(f.phase==='setting'||f.phase==='tow'))gearAction(s,islands);
  f.timer+=dt;
  for(const p of f.pockets)p.stock=Math.min(1,p.stock+dt*.00092);
  const diff=s.yaw-f.heading;
  f.heading+=Math.atan2(Math.sin(diff),Math.cos(diff))*dt*(.39+Math.abs(s.speed)*.11);
  const gear=f.phase!=='stowed';
  const ahead=seabed(s,s.x,s.z,islands);
  if(f.phase==='setting'){
    f.wire=bounded(f.timer/5.5);
    if(f.wire===1){f.phase='tow';f.timer=0;}
  }else if(f.phase==='haul'){
    f.wire=Math.max(0,f.startWire-f.timer/5.8);
    if(!f.wire){f.phase='empty';f.timer=0;}
  }else if(f.phase==='empty'&&f.timer>=3.6){
    f.lastHaul=Math.min(holdLimit-f.hold,Math.round(f.net*10)/10);
    f.hold=Math.round((f.hold+f.lastHaul)*10)/10;
    f.net=0;f.phase='stowed';f.timer=0;
    if(f.lastHaul>0){
      if(s.guided)s.target=islands.length;
      if(!s.guided)s.notices.push([weight(f.lastHaul)+' aboard','Sell at South Quay or try another tow']);
    }else s.notices.push(['Empty trawl','Try another strip of sand or a different bank']);
  }
  const reach=gear?5+f.wire*22:0;
  const under=gear?seabed(s,s.x-reach*Math.sin(f.heading),s.z+reach*Math.cos(f.heading),islands):ahead;
  Object.assign(f,{mark:under.mark,bed:under.bed,depth:under.depth});
  if(s.elapsed>=f.nextEcho){
    f.nextEcho=s.elapsed+.35;
    f.echo.push([under.depth,under.mark,under.bed==='Rock']);
    if(f.echo.length>58)f.echo.shift();
  }
  if(f.phase==='tow'){
    f.haulTime+=dt;
    const speed=Math.max(0,s.speed)*knots;
    const efficiency=bounded((speed-.55)/1.3)*bounded((4.35-speed)/1.2)*bounded(1-Math.abs(s.turn)*1.85);
    const caught=Math.min(holdLimit-f.hold-f.net,Math.max(0,s.speed)*dt*efficiency*under.mark*(f.dusk ? .91 : .69));
    f.net+=caught;
    if(under.source)under.source.stock=bounded(under.source.stock-caught/42);
  }
  if((f.phase==='tow'||f.phase==='setting')&&(f.hold+f.net>=holdLimit-.01||Math.min(ahead.gap,under.gap)<23||Math.hypot(s.x-harbour.x,s.z-harbour.z)<38)){
    gearAction(s,islands);
    s.notices.push([f.hold+f.net>=holdLimit-.01?'Hold limit reached':'Shoal ahead','Hauling the net automatically']);
  }
}
