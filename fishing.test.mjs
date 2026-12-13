import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrum} from './spectrum.js';
import {newTrip,advanceVoyage,islands,changeWeather} from './game/voyage.js';
import {harbour,dockState,toggleMooring} from './game/harbour.js';
import {account,catchValue,firstGoal,gearAction,grounds,holdLimit,knots,repairHull,seabed,sellCatch} from './game/fishery.js';
import {drawTrawl} from './game/trawl.js';
import {geometry,animalCapacity} from './game/mesh.js';

const idle={up:false,down:false,left:false,right:false,stop:false};
const step=(s,seconds,keys={})=>advanceVoyage(s,{...idle,...keys},seconds);
const trawl=s=>gearAction(s,islands);
function alongside(s){
  Object.assign(s,{x:harbour.x,z:harbour.z,speed:0});
  toggleMooring(s);
  step(s,6);
  assert.equal(s.mooring.t,1);
}

test('from South Bank to a paid landing using the helm, brake and lines',()=>{
  const s=newTrip({},1),f=s.fish;
  assert.ok(trawl(s));
  step(s,36);
  assert.equal(f.phase,'tow');
  assert.ok(s.speed*knots>2 && s.speed*knots<3);
  assert.ok(f.net>0 && f.hold===0);
  assert.ok(f.pockets.some(p=>p.stock<1));
  assert.ok(trawl(s));
  step(s,6);
  assert.equal(f.phase,'empty');
  assert.equal(f.hold,0);
  step(s,4);
  assert.equal(f.phase,'stowed');
  assert.equal(f.net,0);
  assert.equal(s.target,islands.length);
  assert.equal(sellCatch(s),null);
  const estimate=catchValue(f);
  for(let i=0;i<400 && s.z<296;i++)step(s,.1,{down:true});
  assert.equal(dockState(s),'Slow below 4 kn');
  step(s,1,{stop:true});
  assert.equal(dockState(s),'Moor');
  toggleMooring(s);
  assert.equal(sellCatch(s),null);
  step(s,5);
  const previous=f.pockets,opening=f.bank.cash;
  const sale=sellCatch(s);
  assert.notDeepEqual(previous,f.pockets);
  const next=f.pockets;
  assert.equal(sale.paid,estimate);
  assert.equal(f.bank.cash,opening+estimate);
  assert.equal(f.bank.sales,estimate);
  assert.equal(f.bank.tenths,Math.round(sale.kg*10));
  assert.equal(sellCatch(s),null);
  assert.equal(f.pockets,next);
  assert.equal(f.bank.landings,1);
  assert.equal(f.hold,0);
  toggleMooring(s);
  assert.equal(s.mooring,null);
  step(s,5,{up:true});
  assert.ok(s.z<290);
});

test('banks shift with the tide, differ by trip and can be completely empty',()=>{
  const a=newTrip({},2),b=newTrip({},1);
  assert.deepEqual(newTrip({},2).fish.pockets,a.fish.pockets);
  assert.notDeepEqual(a.fish.pockets,b.fish.pockets);
  const index=grounds.findIndex((g,i)=>!a.fish.pockets.some(p=>p.i===i));
  assert.ok(index>0);
  const g=grounds[index],p=b.fish.pockets.find(p=>p.i===index);
  assert.ok(seabed(b,p.x,p.z,islands).mark>0);
  const initial=seabed(b,p.x,p.z,islands).mark;
  b.elapsed+=90;
  assert.notEqual(seabed(b,p.x,p.z,islands).mark,initial);
  Object.assign(a,{x:g.x,z:g.z});
  assert.ok(trawl(a));
  step(a,33);
  assert.equal(a.fish.bed,g.bed);
  assert.equal(a.fish.net,0);
  assert.ok(trawl(a));
  step(a,10);
  assert.equal(a.fish.hold,0);
  assert.equal(a.notices.at(-1)[0],'Empty trawl');
});

test('dusk improves a matching tow, and stopped gear earns nothing',()=>{
  const day=newTrip({},3),dusk=newTrip({},3);
  dusk.fish.dusk=true;
  for(const s of [day,dusk]){
    trawl(s);
    step(s,36);
    step(s,1,{stop:true});
    const caught=s.fish.net;
    step(s,10);
    assert.equal(s.fish.net,caught);
    assert.equal(s.fish.echo.length,58);
  }
  assert.ok(dusk.fish.net>day.fish.net);
});

test('guard the pier, limit setting speed and haul automatically on a full hold',()=>{
  const s=newTrip({},1),f=s.fish;
  s.z=276;
  assert.equal(trawl(s),false);
  s.z=220;s.speed=5;
  assert.equal(trawl(s),false);
  s.speed=0;f.hold=59.5;
  assert.ok(trawl(s));
  toggleMooring(s);
  assert.equal(s.mooring,null);
  assert.equal(s.notices.at(-1)[0],'Trawl in use');
  step(s,48);
  assert.equal(f.hold,holdLimit);
  assert.equal(f.phase,'stowed');
  assert.equal(trawl(s),false);
  assert.equal(f.net,0);
});

test('sales round to pennies and the first goal and earnings survive a fresh trip',()=>{
  const s=newTrip({sales:firstGoal-1},1);
  s.fish.hold=2.3;s.fish.rate=545;
  alongside(s);
  assert.equal(catchValue(s.fish),1254);
  assert.deepEqual(sellCatch(s),{kg:2.3,paid:1254,goal:true});
  const again=newTrip(JSON.parse(JSON.stringify(s.fish.bank)),2);
  assert.deepEqual(again.fish.bank,s.fish.bank);
  assert.equal(again.fish.hold,0);
  alongside(again);
  again.fish.hold=1;
  assert.equal(sellCatch(again).goal,false);
  assert.equal(s.fish.bank.landings,1);
  assert.deepEqual(account({cash:-50,tenths:NaN,landings:'2'}),account(null));
});

test('hard island and mainland impacts damage the hull, grazing and chart limits do not',()=>{
  function crash(x,z,yaw,speed){
    const s=newTrip({},4);
    Object.assign(s,{x,z,yaw,speed,throttle:speed/12.6});
    step(s,5);
    return s;
  }
  const island=crash(-76,-110,0,12.6);
  const pier=crash(40,270,Math.PI,12.6);
  const wall=crash(0,300,Math.PI,12.6);
  assert.ok(island.fish.hull<55 && wall.fish.hull<55);
  assert.ok(pier.fish.hull<100 && pier.fish.hull>wall.fish.hull);
  assert.equal(crash(0,317,Math.PI,.8).fish.hull,100);
  assert.equal(crash(0,-730,0,12.6).fish.hull,100);
  assert.equal(repairHull(island),false);
  alongside(island);
  assert.ok(repairHull(island));
  assert.equal(island.fish.hull,100);
  assert.equal(island.fish.list,0);
  Object.assign(wall,{z:300,speed:12.6,throttle:1});
  step(wall,3);
  assert.equal(wall.fish.wreck.reason,'Hull breached');
  assert.equal(wall.fish.hull,0);
  assert.equal(wall.speed,0);
});

test('a loaded boat can capsize broadside, recover by turning or take shelter at the pier',()=>{
  const waves=createSpectrum(128);
  for(const mode of ['broadside','turn','pier']){
    const s=newTrip({cash:14000},23),f=s.fish;
    Object.assign(s,{x:0,z:0,yaw:.98});
    f.hold=40;
    if(mode==='pier')alongside(s);
    changeWeather(s,'squall',true);
    advanceVoyage(s,idle,4,waves);
    if(mode!=='pier')assert.ok(f.peril>.1 && f.peril<1);
    if(mode==='turn')advanceVoyage(s,{...idle,left:true},4.75,waves);
    advanceVoyage(s,idle,22,waves);
    if(mode==='broadside'){
      assert.equal(f.wreck.reason,'Capsized');
      assert.equal(f.wreck.loss,40);
      assert.equal(f.hold,0);
      assert.equal(f.bank.cash,14000);
      assert.equal(trawl(s),false);
    }else{
      assert.equal(f.wreck,null);
      assert.equal(f.peril,0);
      assert.equal(f.hold,40);
    }
  }
});

test('moving gear, a full bag and shrimp discharge fit alongside the wildlife mesh',()=>{
  const s=newTrip({},1),f=s.fish,frame=new Float32Array(40);
  frame.set([s.x,0,s.z,0,1,0,0,0,0,1,0,0,0,0,1,0],24);
  Object.assign(f,{net:27,hold:33,depth:8});
  for(const [phase,wire,timer] of [['setting',.3,1.65],['tow',1,10],['haul',.1,5.22],['empty',0,1.7],['empty',0,2.43],['stowed',0,0]]){
    Object.assign(f,{phase,wire,timer});
    if(phase==='stowed'){f.net=0;f.hold=60;}
    const data=[];
    const rig=drawTrawl(s,geometry(data),frame);
    assert.ok(data.length>1000 && data.every(Number.isFinite));
    assert.ok(data.length+4480*33<animalCapacity);
    if(phase==='tow')assert.ok(Math.abs(rig.core[2]-s.z-27)<.001 && rig.core[1]<0);
  }
});
