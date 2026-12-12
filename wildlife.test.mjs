import test from 'node:test';
import assert from 'node:assert/strict';
import {newVoyage,advanceVoyage,writeTrack,changeWeather,islands,toCoast} from './game/voyage.js';
import {lightningAt} from './game/flash.js';
import {geometry} from './game/mesh.js';
import {createEncounters,whaleCrossing,whalePose} from './game/encounters.js';
import {createSpray} from './game/spray.js';

const calm={sample:()=>({height:0})};
const idle={up:false,down:false,left:false,right:false,stop:false};

test('the stern trail keeps its course through a turn and expires after stopping',()=>{
  const s=newVoyage(),frame=new Float32Array(112);
  advanceVoyage(s,{...idle,up:true},6);
  const trace=s.track[0], before={...trace};
  advanceVoyage(s,{...idle,right:true},1.6);
  assert.deepEqual(trace,before);
  assert.ok(s.track.includes(trace));
  writeTrack(s,frame);
  assert.ok(frame[75]===0 && frame[111]>=3.18 && frame[111]<=3.64);
  const dx=trace.x-frame[72],dz=trace.z-frame[73];
  assert.ok(Math.abs(dx*Math.cos(s.yaw)+dz*Math.sin(s.yaw))>4);
  advanceVoyage(s,{...idle,stop:true},6);
  writeTrack(s,frame);
  assert.equal(s.track.length,9);
  assert.ok(s.track.every(p=>p.speed===0));
});

test('squall light has a continuous envelope and manual weather resets it',()=>{
  const s=newVoyage();
  s.time=8.5;
  changeWeather(s,'squall',true);
  assert.ok(s.sky.flash>.35);
  advanceVoyage(s,idle,.74);
  assert.equal(s.sky.flash,0);
  changeWeather(s,'clear',true);
  assert.equal(s.sky.flash,0);
  let previous=0, last=-100, count=0;
  for(let i=0;i<=18000;i++){
    const t=i/60, intensity=lightningAt(t,1);
    assert.equal(lightningAt(t,.7),0);
    assert.ok(intensity>=0 && intensity<.4 && Math.abs(previous-intensity)<.05);
    if(intensity>0 && !previous){assert.ok(t-last>7);last=t;count++;}
    previous=intensity;
  }
  assert.ok(count>=20);
});

test('humpback paths leave room around the shore throughout the dive',()=>{
  let clear=0;
  for(const land of islands){
    for(let i=0;i<24;i++){
      const yaw=i*Math.PI/12,range=land.radius+17;
      // Alternate between facing into the shore, along it, and away.
      const s={...newVoyage(),x:land.x-range*Math.sin(yaw),z:land.z+range*Math.cos(yaw),yaw:yaw+(i%3)*Math.PI/2};
      const path=whaleCrossing(s,i);
      if(!path) continue;
      clear++;
      for(let n=0;n<48;n++){
        const pose=whalePose(path,n*.25,0);
        for(const shore of islands)assert.ok(toCoast(pose,shore)>9);
      }
    }
  }
  assert.ok(clear>=60 && clear<120,'safe paths accepted and unsafe paths skipped');
});

test('birds and whale recur with quiet gaps, with finite geometry, blow and flukes',()=>{
  const s=newVoyage(), animate=createEncounters(), spray=createSpray();
  const frame=new Float32Array(112), data=[], mesh=geometry(data);
  let seen=0;
  for(const t of [3.3,5.4,7.45,9.82,11,13.9,15.28,24,42,54,65,73,95,113,133,160,175]){
    s.time=t;
    data.length=0;
    const event=animate(s,mesh,frame,calm);
    const particles=spray(s,frame,event);
    if(event.whale>=0) seen++;
    assert.ok(frame.every(Number.isFinite) && particles.every(Number.isFinite));
    assert.ok(data.length%33===0 && data.length<4096*33 && data.every(Number.isFinite));
    assert.ok(particles.length%6===0 && particles.length<3072*6);
    if(t===3.3) assert.equal(data[9],7);
    if(t===7.45 || t===9.82 || t===13.9){
      assert.equal(data.at(-2),6);
      assert.ok(particles.length>0);
      if(t===7.45)assert.ok(event.blow[1]>0.4);
      if(t===9.82)assert.ok(event.blow[1]>4);
      if(t===13.9)assert.ok(event.tail[1]>2);
    }
    if(t===24) assert.equal(data.length,0);
  }
  assert.ok(seen>=8);
  s.time=3.3;
  const reset=animate(s,mesh,frame,calm);
  assert.equal(reset.gulls,0);
  assert.equal(reset.whale,-1);
});

test('steering towards a whale triggers a dive and cancels the breach',()=>{
  const s=newVoyage(), animate=createEncounters(), mesh={tri(){},quad(){}};
  const frame=new Float32Array(112);
  s.time=5.5;
  animate(s,mesh,frame,calm);
  s.x=frame[60];s.z=frame[61];s.time=6.1;
  animate(s,mesh,frame,calm);
  s.time=7.5;
  const event=animate(s,mesh,frame,calm);
  assert.equal(event.visible,0);
  assert.equal(event.breach,false);
  assert.equal(event.blow,undefined);
  assert.equal(frame[64],0);
});

test('spray at speed survives an engine stop, freezes on pause and falls back',()=>{
  const s=newVoyage(), spray=createSpray(), f=new Float32Array(112);
  f[28]=f[33]=f[38]=f[35]=f[39]=1;
  const silent={whale:-1};
  s.speed=12;
  for(let i=0;i<60;i++){s.time+=1/60;spray(s,f,silent);}
  s.speed=f[35]=f[39]=0;
  s.time+=.02;
  const falling=spray(s,f,silent).slice();
  assert.ok(falling.length>0);
  assert.deepEqual(spray(s,f,silent),falling);
  for(let i=0;i<6;i++){s.time+=.24;spray(s,f,silent);}
  assert.equal(spray(s,f,silent).length,0);
});
