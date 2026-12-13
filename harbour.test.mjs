import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceVoyage,newVoyage,islands,changeWeather} from './game/voyage.js';
import {harbour,mainland,coastZ,pierGap,clearMainland,dockState,toggleMooring,haulAlongside,mooringLines} from './game/harbour.js';
import {whaleCrossing,whalePose} from './game/encounters.js';
import {geometry} from './game/mesh.js';

const idle={up:false,down:false,left:false,right:false,stop:false};
const drive=(s,t,command)=>advanceVoyage(s,command?{...idle,[command]:true}:idle,t);

test('approach South Quay from the opening view, brake, moor, hold and leave',()=>{
  const s=newVoyage(true);
  assert.equal(s.target,islands.length);
  assert.equal(s.x,harbour.x);
  toggleMooring(s);
  assert.equal(s.mooring,null);
  drive(s,2,'up');
  while(s.z<282 && s.elapsed<18)drive(s,.04);
  assert.equal(dockState(s),'Slow below 4 kn');
  toggleMooring(s);
  assert.equal(s.mooring,null);
  drive(s,2,'stop');
  assert.equal(dockState(s),'Moor');
  toggleMooring(s);
  drive(s,9);
  assert.equal(dockState(s),'Cast off');
  const {x,z,yaw}=s;
  changeWeather(s,'squall',true);
  drive(s,10,'up');drive(s,4,'left');
  assert.deepEqual([s.x,s.z,s.yaw,s.throttle,s.speed],[x,z,yaw,0,0]);
  assert.equal(s.visited.size,0);
  assert.equal(s.target,-1);
  const vertices=[],frame=new Float32Array(152);
  frame.set([s.x,0,s.z,0,-1,0,0,0,0,1,0,0,0,0,-1],24);
  mooringLines(s,geometry(vertices),frame);
  assert.ok(vertices.length>0&&vertices.every(Number.isFinite));
  s.target=0;toggleMooring(s);drive(s,12,'down');
  assert.ok(s.z<280&&s.speed<0);
  assert.equal(s.target,0);
});

test('both berths are reachable from the end or the sides without crossing the pier',()=>{
  let tries=0;
  for(let x=26;x<=54;x+=1.6)for(let z=279;z<=319;z+=2)for(let i=0;i<18;i++){
    const s={...newVoyage(true),x,z,yaw:i*Math.PI/9};
    if(clearMainland(s)||dockState(s)!=='Moor')continue;
    toggleMooring(s);
    tries++;
    while(s.mooring.t<1){
      const prev=[s.x,s.z];
      haulAlongside(s,.04);
      assert.ok(Math.hypot(s.x-prev[0],s.z-prev[1])<.5,'continuous approach at '+[x,z,i]);
      for(const h of [-3.6,-1.8,0,1.8,3.6]){
        const d=pierGap(s.x+h*Math.sin(s.yaw),s.z-h*Math.cos(s.yaw));
        assert.ok(d>=2.449,'keel clearance');
      }
    }
    assert.equal(Math.sign(s.x-mainland.x),x<mainland.x?-1:1);
    assert.ok(Math.abs(Math.sin(s.yaw))<1e-6);
  }
  assert.ok(tries>3000);
});

test('mainland and pier stop a full-throttle boat, leaving room to reverse',()=>{
  for(let x=-280;x<320;x+=8){
    // Start in the channel beyond the southern rocks of The Narrows.
    const s={...newVoyage(true),x,z:249};
    drive(s,14,'up');
    assert.equal(s.speed,0);
    assert.ok(s.z<=coastZ(s.x)-7);
    assert.ok(pierGap(s.x,s.z)>2.44);
    const start=s.z;
    drive(s,1,'down');
    assert.ok(s.z<start);
  }
});

test('whales stay offshore on the final approach',()=>{
  for(let i=0;i<28;i++){
    const s={...newVoyage(true),z:273+i,yaw:i*.6};
    const path=whaleCrossing(s,i);
    if(!path)continue;
    for(let j=0;j<=48;j++){
      const {x,z}=whalePose(path,j*.25,0);
      assert.ok(coastZ(x)-z>10&&pierGap(x,z)>10);
    }
  }
});
