import test from 'node:test';
import assert from 'node:assert/strict';
import {newCruise,newTrip,advanceVoyage,changeWeather,islands} from './game/voyage.js';
import {account,migrateSales,gearAction,sellCatch,tankSize,firstGoal,
  startingCash,startingFuel,burnDiesel,buyFuel,reserveFuel,fuelQuote} from './game/fishery.js';
import {harbour,toggleMooring,towToPort} from './game/harbour.js';

const idle={up:false,down:false,left:false,right:false,stop:false};
function step(s,t,keys={}){advanceVoyage(s,{...idle,...keys},t)}
function berth(s){
  Object.assign(s,{x:harbour.x,z:harbour.z,speed:0});
  toggleMooring(s);step(s,5);
  assert.equal(s.mooring.t,1);
}

test('cruising works through storms, stops at shore and never charges the fishing account',()=>{
  const s=newCruise();
  assert.equal(s.target,-1);
  assert.equal(gearAction(s,islands),false);
  s.yaw=.98;
  changeWeather(s,'squall',true);
  step(s,35);
  assert.equal(s.fish.wreck,null);
  Object.assign(s,{x:0,z:300,yaw:Math.PI,throttle:1,speed:12});
  step(s,4,{up:true});
  assert.ok(s.z<326);
  assert.equal(s.speed,0);
  assert.equal(s.fish.hull,100);
  assert.equal(s.fish.bank.fuel,startingFuel);
  berth(s);
  assert.equal(buyFuel(s,5),null);
  assert.equal(sellCatch(s),null);
});

test('the opening float is separate from earnings and older saves migrate once',()=>{
  const original={cash:14550,landings:2,tenths:235};
  assert.deepEqual(migrateSales(null),account());
  assert.deepEqual(migrateSales(original),{...original,cash:14550+startingCash,sales:14550,fuel:startingFuel});
  const saved=account(JSON.parse(JSON.stringify(migrateSales(original))));
  assert.equal(saved.cash,19550);
  assert.equal(account({cash:0,fuel:0}).fuel,0);
  assert.equal(account({cash:0}).cash,0);
  assert.equal(account({fuel:500}).fuel,tankSize);
  const s=newTrip({sales:firstGoal-100,cash:5000});
  berth(s);
  buyFuel(s,5);
  assert.equal(s.fish.bank.sales,firstGoal-100);
  s.fish.hold=1;
  assert.equal(sellCatch(s).goal,true);
});

test('consumption depends on load, weather and gear, and stops at idle or alongside',()=>{
  function spent(throttle,wire=0,rain=0){
    const s=newTrip();
    s.throttle=throttle;s.sky.rain=rain;s.fish.wire=wire;
    burnDiesel(s,20);
    return startingFuel-s.fish.bank.fuel;
  }
  assert.equal(spent(0),0);
  assert.ok(spent(-.35)>0);
  assert.ok(spent(1)>spent(.5));
  assert.ok(spent(.5,1)>spent(.5));
  assert.ok(spent(.5,1,1)>spent(.5,1));
  const s=newTrip();
  step(s,10,{up:true});
  assert.ok(s.fish.bank.fuel<startingFuel);
  berth(s);
  const level=s.fish.bank.fuel;
  step(s,40,{up:true});
  assert.equal(s.fish.bank.fuel,level);
});

test('fuel can only be purchased while moored, never beyond capacity or available funds',()=>{
  const s=newTrip();
  assert.equal(buyFuel(s,5),null);
  berth(s);
  const b=s.fish.bank;
  for(const invalid of [-3,0,Infinity,NaN])assert.equal(buyFuel(s,invalid),null);
  assert.deepEqual(buyFuel(s,5),{cost:750,litres:5});
  assert.equal(b.cash,4250);
  assert.equal(b.fuel,29);
  assert.deepEqual(buyFuel(s),{cost:1650,litres:11});
  assert.equal(b.fuel,tankSize);
  assert.equal(buyFuel(s),null);
  assert.equal(b.cash,2600);
  b.fuel=11.5;b.cash=300;
  const offered=fuelQuote(b);
  assert.deepEqual(offered,{cost:300,litres:2});
  assert.deepEqual(buyFuel(s),offered);
  assert.equal(b.cash,0);
  assert.equal(b.fuel,13.5);
  assert.equal(buyFuel(s),null);
  assert.equal(reserveFuel(s),false);
  assert.deepEqual(newTrip(JSON.parse(JSON.stringify(b))).fish.bank,b);
});

test('running dry hauls the net, cuts propulsion and offers a tow with the catch intact',()=>{
  const s=newTrip({fuel:1.8},1),f=s.fish;
  assert.equal(gearAction(s,islands),true);
  assert.equal(towToPort(s),false);
  step(s,50);
  assert.equal(f.phase,'stowed');
  assert.ok(f.hold>0);
  assert.equal(f.bank.fuel,0);
  const kg=f.hold,z=s.z;
  step(s,4,{up:true});
  assert.equal(s.speed,0);assert.equal(s.z,z);
  assert.equal(gearAction(s,islands),false);
  assert.equal(towToPort(s),true);
  assert.equal(s.mooring.t,1);
  assert.equal(f.hold,kg);
  toggleMooring(s);
  assert.equal(s.mooring.t,1);
  assert.ok(sellCatch(s));
  assert.ok(buyFuel(s,5));
  toggleMooring(s);
  step(s,2,{up:true});
  assert.ok(s.speed>0);
});

test('an empty tank and empty wallet still leave a way back to sea',()=>{
  const s=newTrip({fuel:0,cash:0});
  assert.equal(reserveFuel(s),false);
  assert.equal(towToPort(s),true);
  assert.equal(reserveFuel(s),true);
  assert.equal(reserveFuel(s),false);
  toggleMooring(s);
  step(s,10,{up:true});
  assert.ok(s.z<250);
  assert.equal(s.fish.bank.cash,0);
});
