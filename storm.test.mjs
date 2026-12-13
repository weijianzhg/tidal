import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrum} from './spectrum.js';
import {gearAction,sellCatch} from './game/fishery.js';
import {newTrip,newCruise,newStormRun,changeWeather,advanceVoyage,wrapped,bearing,distanceTo,islands} from './game/voyage.js';
import {harbour,dockState,toggleMooring} from './game/harbour.js';

const idle={up:false,down:false,right:false,left:false,stop:false};

test('a manual storm builds, gusts, pushes a stopped boat and clears without charging Cruise',()=>{
  const s=newCruise();
  Object.assign(s,{x:0,z:0,yaw:1});
  const bank={...s.fish.bank};
  changeWeather(s,'storm');
  const wind=[];
  for(let i=0;i<22;i++){
    advanceVoyage(s,idle,1);
    wind.push(s.sky.wind);
  }
  assert.ok(wind[0]<37&&Math.max(...wind)>50&&Math.min(...wind.slice(5))<38);
  assert.ok(s.x>6&&s.z>8);
  assert.equal(s.fish.wreck,null);
  assert.equal(s.fish.hull,100);
  assert.deepEqual(s.fish.bank,bank);
  changeWeather(s,'clear',true);
  assert.equal(s.sky.gale,0);
  assert.equal(s.sky.gust,0);
  assert.equal(s.sky.flash,0);
  const {x,z}=s;
  advanceVoyage(s,idle,4);
  assert.deepEqual([s.x,s.z],[x,z]);
});

test('taking the seas on the beam or charging into gusts can capsize the loaded boat',()=>{
  const sea=createSpectrum();
  for(const setup of [{yaw:Math.PI/2-.59},{throttle:1}]){
    const s=Object.assign(newStormRun(),setup);
    advanceVoyage(s,idle,40,sea);
    assert.equal(s.passage.result,'wreck');
    assert.equal(s.fish.wreck.reason,'Capsized');
    assert.equal(s.fish.wreck.loss,28);
  }
  const alongside=Object.assign(newStormRun(),{x:harbour.x-6,z:harbour.z,yaw:Math.PI/2-.59});
  advanceVoyage(alongside,idle,30);
  assert.equal(alongside.fish.peril,0);
});

test('the delivery is winnable with the regular helm, without spending the fishing account',()=>{
  const trip=newTrip(),bank={...trip.fish.bank};
  const s=newStormRun();
  assert.equal(s.target,islands.length);
  assert.equal(gearAction(s,islands),false);
  changeWeather(s,'clear',true);
  assert.equal(s.weather,'storm');
  let ready=false;
  for(let i=0;i<1000&&!s.passage.result;i++){
    const d=distanceTo(s,harbour);
    const error=wrapped(bearing(s,harbour)-s.yaw);
    const controls={...idle,up:i<8,left:d>25&&error<-.06,right:d>25&&error>.06,
      down:d<20&&s.throttle>.16};
    if(dockState(s)==='Moor'){
      ready=true;
      toggleMooring(s);
    }
    advanceVoyage(s,controls,.1);
  }
  assert.ok(ready);
  assert.equal(s.passage.result,'landed');
  assert.ok(s.passage.finish>0&&s.passage.finish<s.passage.limit);
  assert.equal(s.mooring.t,1);
  assert.equal(sellCatch(s),undefined);
  assert.equal(s.fish.hold,28);
  assert.equal(s.fish.hull,100);
  assert.ok(s.fish.bank.fuel<bank.fuel);
  assert.deepEqual(trip.fish.bank,bank);
});

test('the deadline freezes the run, but pressing Moor in time allows the lines to finish',()=>{
  const s=newStormRun();
  advanceVoyage(s,idle,106);
  assert.equal(s.passage.result,'timeout');
  const t=s.elapsed;
  advanceVoyage(s,idle,12);
  assert.equal(s.elapsed,t);
  const last=newStormRun();
  Object.assign(last,{x:harbour.x,z:harbour.z,elapsed:99.99});
  toggleMooring(last);
  advanceVoyage(last,idle,12);
  assert.equal(last.passage.result,'landed');
  assert.ok(last.passage.finish<100);
});
