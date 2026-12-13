import {islands,toCoast} from './voyage.js';
import {drawGulls} from './gulls.js';
import {drawWhale} from './whale.js';
import {landingGap} from './harbour.js';

const easeAt=(a,b,x)=>{
  if(x<=a) return 0;
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return u*u*(3-2*u);
};

// Swim across the field of view, then turn out to sea for the dive. The
// integrated circular arc keeps the animal moving nose first throughout.
function course(path,t){
  const lead=Math.min(t,5.25),arc=t-lead,rate=path.side*0.315;
  const yaw=path.yaw+arc*rate;
  const dx=lead*Math.sin(path.yaw)+(Math.cos(path.yaw)-Math.cos(yaw))/rate;
  const dz=-lead*Math.cos(path.yaw)+(Math.sin(path.yaw)-Math.sin(yaw))/rate;
  return {x:path.x+path.speed*dx,z:path.z+path.speed*dz,yaw};
}

export function whaleCrossing(s,seed,narrow=0){
  const {sin,cos,max}=Math;
  const speed=max(0,s.speed);
  // Allow a ship that is getting under way room to accelerate.
  const lead=speed*4.65+Math.min(19,max(0,s.throttle*12.6-speed)*3);
  const hand=seed%2===0?1:-1;
  for(const [side,reach] of [[hand,1],[-hand,1],[hand,0.48],[-hand,0.48]]){
    const forward=(21+lead+narrow*(8+speed*1.3))*reach;
    const right=side*(26.3+speed*0.57-4.22*narrow);
    const path={
      x:s.x+forward*sin(s.yaw)+right*cos(s.yaw),
      z:s.z-forward*cos(s.yaw)+right*sin(s.yaw),
      yaw:s.yaw-side*(1.33-0.022*speed),side,
      speed:1.94+0.08*speed,breach:seed%3!==1,evade:Infinity
    };
    let clear=true;
    for(let i=0;i<=12;i++){
      const p=course(path,i);
      if(landingGap(p.x,p.z)<14 || islands.some(land=>toCoast(p,land)<12)) {clear=false;break;}
    }
    if(clear) return path;
  }
  return null;
}

export function whalePose(path,t,surface){
  const p=course(path,t);
  const step=(a,b)=>easeAt(a,b,t);
  const emerge=step(0,1.72), arch=step(6.3,8.45);
  let y=-4.4+3.87*emerge+0.24*Math.sin(t*1.87-1);
  let pitch=0.13*emerge-0.20*step(1.5,3.2);
  let roll=0.095*Math.sin(1.7*t);
  if(path.breach){
    // A preparatory dip, a thrust and an approximately ballistic fall.
    y-=1.1*(step(2.29,3.28)-step(3.28,4.35));
    const high=t-4.56;
    y+=Math.max(0,2.27-2.63*high*high)*step(3.6,4.05);
    y-=1.13*(step(5.18,5.95)-step(5.95,6.9));
    pitch+=0.97*(step(3.05,4.25)-step(4.38,5.66));
    roll-=path.side*1.06*(step(3.88,5.36)-step(5.36,6.86));
  }
  const dive=step(6.44,8.51);
  pitch-=0.61*arch;
  y-=2.32*arch+5.9*step(8.54,11.0);
  y-=10*step(path.evade,path.evade+1.22);
  return {...p,y:y+surface,pitch,roll,phase:t*2.34,dive};
}

// Each encounter is anchored just once. Looking away, steering or pausing
// therefore leaves the world and its occupants in their correct places.
export function createEncounters(){
  let flock,path,previous=-1,flight,swim,flockId,whaleId;
  return function animate(s,mesh,frame,spectrum){
    const now=s.time;
    if(previous<0 || now<previous){
      flight=3.3;swim=5.3;flockId=whaleId=0;
      flock=path=null;
    }
    previous=now;
    while(now>=flight){
      flock={x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,first:!flockId,seed:flockId,boat:s,islands,time:flight};
      flight+=31+7*Math.sin(2.57*++flockId);
    }
    while(now>=swim){
      const narrow=frame[17]?1-easeAt(.47,1.04,frame[16]/frame[17]):0;
      path=whaleCrossing(s,whaleId,narrow);
      if(path) path.time=swim;
      swim+=path?52+10*Math.sin(3.86*++whaleId):5;
    }
    const gulls=flock && now-flock.time<20 ? now-flock.time : -1;
    if(gulls>=0) drawGulls(mesh,flock,gulls);
    const ambient={gulls,whale:-1,breach:false,distance:0};
    frame.fill(0,60,72);
    if(!path || now-path.time>13) return ambient;
    const age=now-path.time;
    const {sin,cos,hypot}=Math;
    const {x,z}=course(path,age);
    const dist=hypot(s.x-x,s.z-z);
    if(dist<14+Math.abs(s.speed)*0.77) path.evade=Math.min(path.evade,age);
    const surface=spectrum.sample(x,z,now,s.sky.waves).height;
    const pose=whalePose(path,age,surface);
    const visible=1-easeAt(path.evade,path.evade+1,age);
    const breach=path.breach && path.evade>5.35;
    const landing=course(path,5.35), dive=course(path,9.95);
    const tailX=dive.x-sin(dive.yaw)*2.9,tailZ=dive.z+cos(dive.yaw)*2.9;
    const strength=visible*easeAt(.38,1.4,age)*(1-easeAt(8.9,10.5,age));
    frame.set([x,z,sin(pose.yaw),-cos(pose.yaw),
      strength,age-5.35,tailX,tailZ,
      landing.x+sin(landing.yaw)*2.0,landing.z-cos(landing.yaw)*2.0,Number(breach),Number(path.evade>9.8)],60);
    if(age<11.1 && visible>0){
      const body=drawWhale(mesh,pose);
      Object.assign(ambient,body,{yaw:pose.yaw,surface,velocity:path.speed});
    }
    return Object.assign(ambient,{whale:age,breach,distance:dist,visible});
  };
}
