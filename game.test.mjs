import test from 'node:test';
import assert from 'node:assert/strict';
import {newVoyage,advanceVoyage,condition,changeWeather,conditions,islands,wrapped,bearing,toCoast} from './game/voyage.js';

function drive(s,seconds,commands=''){
  const pad={};
  for(const k of ['up','down','left','right','stop'])pad[k]=commands.split(' ').includes(k);
  advanceVoyage(s,pad,seconds);
}

test('throttle latches, steering works both ways, stop and reverse work',()=>{
  const s=newVoyage();
  drive(s,2,'up');
  drive(s,4);
  assert.equal(s.throttle,1);
  assert.ok(s.speed>12 && s.z<-30);
  const initial=s.yaw;
  drive(s,1,'left');
  assert.ok(s.yaw<initial);
  drive(s,1.5,'right');
  assert.ok(s.yaw>initial);
  drive(s,2,'stop');
  assert.equal(s.speed,0);
  drive(s,1,'down');
  assert.ok(s.speed<0);
});

test('throttle-only approach discovers the lighthouse and stays clear of rock',()=>{
  const s=newVoyage();
  drive(s,23,'up');
  assert.ok(s.visited.has(0) && s.target!==0);
  assert.equal(s.speed,0);
  const gap=toCoast(s,islands[0]);
  assert.ok(gap>=9.39);
  drive(s,3,'down');
  assert.ok(toCoast(s,islands[0])>gap);
});

test('the five destinations can all be reached with player controls in a single voyage',()=>{
  const s=newVoyage();
  // Approach the islands in clockwise order and brake on first sighting.
  for(const index of [0,1,2,3,4]){
    const isle=islands[index];
    s.target=index;
    for(let step=0;step<1150&&!s.visited.has(index);step++){
      const turn=wrapped(bearing(s,isle)-s.yaw-0.18*s.turn);
      const steer=Math.abs(turn)<0.03?'':turn>0?'right':'left';
      const engine=Math.abs(turn)>0.38?'stop':s.throttle<0.72?'up':'';
      drive(s,0.08,steer+' '+engine);
      for(const land of islands) assert.ok(toCoast(s,land)>=9.39);
    }
    assert.ok(s.visited.has(index),'Arrival at '+isle.name);
    drive(s,2,'stop');
  }
  assert.equal(s.target,-1);
  assert.equal(s.visited.size,5);
  assert.equal(s.completed,true);
  assert.equal(s.notices.filter(([title])=>title==='Archipelago explored').length,1);
  drive(s,1,'down');
  assert.ok(s.speed<0,'Still free to explore after finishing');
});

test('the weather cycle covers all conditions and a manual override holds until cleared',()=>{
  const s=newVoyage(), seen=new Set();
  for(let i=0;i<180;i++){
    drive(s,1);
    seen.add(condition(s));
  }
  assert.deepEqual(seen,new Set(Object.keys(conditions)));
  changeWeather(s,'squall');
  drive(s,90);
  assert.ok(s.sky.rain>0.99&&s.sky.waves>1.5);
  changeWeather(s,'fog');
  drive(s,6);
  assert.ok(s.sky.rain<0.01 && s.sky.fog>0.98);
  changeWeather(s,'auto');
  const current=condition(s);
  drive(s,33);
  assert.notEqual(condition(s),current);
});
