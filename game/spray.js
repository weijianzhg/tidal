import {sprayCapacity} from './mesh.js';

// Short-lived particles are launched in world space. The bow can heave,
// change speed or turn independently while droplets are still in flight.
export function createSpray(){
  const data=new Float32Array(sprayCapacity);
  const pending=[];
  let index=0,previous=-1,serial=0;
  const random=i=>{
    let v=Math.imul(i^(i>>>16),0x7feb352d);
    v=Math.imul(v^(v>>>15),0x846ca68b);
    return ((v^(v>>>16))>>>0)/4294967296;
  };
  function drop(x,y,z,rx,ry,alpha){
    if(alpha<.008 || y< -2 || index>=data.length) return;
    data[index++]=x; data[index++]=y; data[index++]=z;
    data[index++]=rx; data[index++]=ry; data[index++]=alpha;
  }
  function hull(s,frame){
    const now=s.time;
    if(previous<0 || now<previous || now-previous>1){
      pending.length=0;
      previous=now-1/60;
      serial=0;
    }
    const speed=Math.min(1,Math.abs(s.speed)/12);
    const dt=now-previous;
    previous=now;
    for(const hand of [-1,1]){
      const impact=frame[hand<0?35:39];
      const force=Math.min(1,.56*speed+impact*.91);
      const count=Math.floor(dt*(impact*580+speed*465)+random(++serial));
      for(let j=0;j<count;j++){
        const key=++serial*10;
        const side=random(key+1), jet=random(key+2),size=random(key+3);
        const elapsed=dt*random(key+4);
        const stern=side<.21 || s.speed<0;
        const aft=stern?5.16-random(key+5)*.56:-4.5+3.7*side;
        const lateral=hand*(stern?1.49:1.71-.187*Math.max(-aft-1.94,0)**2);
        const h=.03+random(key+6)*.14;
        const born=a=>frame[24+a]+lateral*frame[28+a]+aft*frame[36+a]+h*frame[32+a];
        const out=hand*(.51+.94*force+jet*2.62*force)*(stern?.69:1);
        const advance=s.speed*(.16+.49*random(key+7))-(stern?1.85:.5)*speed;
        const vx=frame[28]*out-frame[36]*advance;
        const vz=frame[30]*out-frame[38]*advance;
        const vy=(.54+force*(1.62+3.18*random(key+8)**1.8))*(stern?.76:1);
        const mist=size>.72;
        pending.push({t:now-elapsed,x:born(0)+s.speed*frame[36]*elapsed,y:born(1),
          z:born(2)+s.speed*frame[38]*elapsed,vx,vy,vz,
          size:mist?.052+.078*jet:.009+.024*jet,alpha:(mist?.30:.96)*(.32+.68*force),mist});
      }
    }
    let live=0;
    for(const p of pending){
      const age=now-p.t;
      const y=p.y+age*(p.vy-4.905*age);
      if(age>1.26 || y<p.y-.67) continue;
      pending[live++]=p;
      const radius=p.size*(p.mist?1+age*2.1:1);
      const fade=Math.max(0,1-age/(.36+p.vy*.17));
      const drift=(s.sky.gale||0)*age*age*(p.mist?4.2:1.5)*(1+.7*(s.sky.gust||0));
      drop(p.x+age*p.vx+.556*drift,y,p.z+age*p.vz+.831*drift,radius,radius*(p.mist?1.11:1.62),p.alpha*fade);
    }
    pending.length=live;
  }
  function burst(x,z,t,strength,scale){
    if(t<=0 || t>2.45) return;
    for(let i=0;i<700*scale;i++){
      const k=i*8+239;
      const a=t-.39*random(k);
      if(a<0) continue;
      const theta=6.283*random(k+1), v=random(k+2);
      const r=scale*(1.95*random(k+3)+(1.3+4.2*v)*a);
      const vy=(2.1+6.1*random(k+4))*Math.sqrt(scale);
      const y=.18+a*(vy-4.905*a);
      if(y<-.72) continue;
      const mist=i%3!==0;
      const radius=scale*(mist?.078+.192*a+.24*random(k+5):.028+.058*v);
      drop(x+r*Math.cos(theta),y,z+r*Math.sin(theta),radius,radius*1.32,
        strength*(mist?.39:.97)*Math.max(0,1-a/1.85));
    }
  }
  function wildlife(s,frame,event){
    const {whale:t,blow,tail,yaw,visible}=event;
    if(t<0) return;
    if(event.breach) burst(frame[68],frame[69],t-5.19,1,1);
    if(frame[71]) burst(frame[66],frame[67],t-9.78,.78,.54);
    if(blow && t>=1.55 && t<3.87){
      for(let i=0;i<255;i++){
        const k=99+i*6;
        const a=t-1.55-.90*random(k);
        if(a<0 || a>1.42)continue;
        const angle=6.283*random(k+1);
        const height=(3.1+2.46*random(k+2))*(1-Math.exp(-3.28*a));
        const spread=(.12+1.72*random(k+3))*a;
        const r=.089+(.19+.49*random(k+4))*a;
        drop(blow[0]+Math.cos(angle)*spread+(.38+.42*s.sky.rain)*a-event.velocity*Math.sin(yaw)*a,
          Math.max(.67,blow[1])+height-.25*a*a,blow[2]+Math.sin(angle)*spread+event.velocity*Math.cos(yaw)*a,
          r,r*1.34,.18*visible*(1-a/1.42)**1.9);
      }
    }
    if(event.breach && t>3.56 && t<5.42 && blow){
      // Sheets lifted by the rising shoulders break into narrow fans.
      for(let i=0;i<550;i++){
        const k=3448+i*7;
        const age=t-3.56-1.11*random(k);
        if(age<0 || age>.96) continue;
        const side=(i%2?1:-1)*(1.25+random(k+1)*.45+age*(.65+1.96*random(k+2)));
        const along=4.48*(random(k+3)-.5)-age*event.velocity;
        const y=event.surface+.29+age*(1.15+4.88*random(k+4)-4.905*age);
        if(y<event.surface-.46) continue;
        const radius=.014+.105*random(k+5)**2;
        drop(frame[60]+Math.cos(yaw)*side+Math.sin(yaw)*along,y,
          frame[61]+Math.sin(yaw)*side-Math.cos(yaw)*along,radius,radius*1.97,
          visible*(.93-5*radius)*(1-age));
      }
    }
    // Water streams off the trailing edges of the raised flukes.
    if(tail && t>7.3 && t<10.2 && tail[1]>.08){
      for(let i=0;i<184;i++){
        const k=i*3+500;
        const a=(random(k)+t*1.44)%1;
        const w=5.07*(random(k+1)-.5);
        const back=.38+.15*Math.abs(w)+a*.99;
        const r=.012+.036*random(k+2);
        drop(tail[0]+Math.cos(yaw)*w-back*Math.sin(yaw),tail[1]-.05-3.84*a*a,
          tail[2]+Math.sin(yaw)*w+back*Math.cos(yaw),r,r*(1.9+3*a),visible*.69*(1-a));
      }
    }
  }
  return function spray(s,frame,event){
    index=0;
    hull(s,frame);
    wildlife(s,frame,event);
    const gear=event.trawl;
    if(gear?.drain){
      for(let i=0;i<92;i++){
        const age=(s.time*1.52+random(i*7))%1;
        const p=i%3?gear.bag:gear.core;
        const x=p[0]+(random(i*7+2)-.5)*.67,z=p[2]+(random(i*7+3)-.5)*.7;
        const y=p[1]-2.2*age*age;
        if(y>0)drop(x,y,z,.017,.025+.072*age,.54*(1-age));
      }
    }
    return data.subarray(0,index);
  };
}
