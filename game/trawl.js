import {holdLimit} from './fishery.js';

// Live gear is built in the vessel's coordinate frame at the stern. The
// submerged end follows the delayed heading of the tow, free of hull roll.
function overboard(f){
  const t=Math.min(1,f.wire/.19);
  return t*t*(3-2*t);
}
export function drawTrawl(s,mesh,frame){
  const f=s.fish;
  if(!f||s.mode==='cruise'||f.wreck)return null;
  const {sin,cos,PI,min,max}=Math;
  const settle=t=>{t=max(0,min(1,t));return t*t*(3-2*t)};
  const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  const local=(x,y,z)=>[0,1,2].map(i=>frame[24+i]+x*frame[28+i]+y*frame[32+i]+z*frame[36+i]);
  const rod=(a,b,r,c,m=0,n=5)=>mesh.tube(a,b,r,r,c,n,m);
  const strand=(a,b,r,color)=>{
    // Two crossing ribbons keep the open mesh thin at glancing angles.
    const d=[0,r*.71,r*.71],e=[r,0,0];
    for(const v of [d,e]){
      const edge=(p,h)=>p.map((n,i)=>n+v[i]*h);
      mesh.quad(edge(a,-1),edge(a,1),edge(b,1),edge(b,-1),color);
    }
  };
  const wire=f.wire,over=overboard(f),open=settle((wire-.025)/.29);
  const lower=settle((wire-.15)/.85);
  const dump=f.phase==='empty'?f.timer:-1;
  const swing=settle((dump-.03)/1.08)*(1-settle((dump-2.68)/.92));
  const release=settle((dump-1.15)/1.06);
  const fill=min(1,f.net/28)*(1-release);
  const width=1.11+open*.89;
  const colour=0x2b7669,trim=0xc3b480;
  function seaPoint(side,depth,reach){
    return [s.x+side*cos(f.heading)-reach*sin(f.heading),depth,s.z+side*sin(f.heading)+reach*cos(f.heading)];
  }
  const beam=(side)=>{
    const p=local(side*width,2.65+.72*swing-.87*over+.42*sin(over*PI),4.96+1.43*over);
    return mix(p,seaPoint(side*width,.98-f.depth,27),lower);
  };
  const core=beam(0);
  const bag=mix(local(.09*sin(s.time*2)*over,1.86+.63*swing-.44*over+.68*sin(over*PI),4.49-1.12*swing+3.87*over),
    seaPoint(0,.55-f.depth,33),lower);
  const left=beam(-1),right=beam(1);
  rod(left,right,.079,0xe5b23c,0,10);
  for(const hand of [-1,1]){
    // The drum and its painted witness marks turn with the length of
    // cable paid out. The colours reverse direction when hauling.
    const angle=hand*wire*22/.303;
    for(let i=0;i<3;i++){
      const a=angle+i*2*PI/3;
      const point=(r,z)=>local(hand*1.18+r*cos(a),1.39+r*sin(a),z);
      rod(point(.308,3.23),point(.308,3.57),.018,i?0x454d4c:0xeabe69,0,4);
      rod(point(.309,3.657),point(.361,3.657),.018,i?0x574532:0xffeaac,0,4);
    }
    const eye=local(hand*1.14,4.13,5.31),tip=beam(hand);
    let last=eye;
    for(let i=1;i<=9;i++){
      const k=i/9,p=mix(eye,tip,k);
      p[1]-=k*(1-k)*(.22+2.9*lower);
      rod(last,p,.023,trim,4);
      last=p;
    }
    const foot=tip.slice();foot[1]-=.22+.65*open;
    rod(tip,foot,.052,0x515a51,1);
    const inner=mix(foot,core,.089);inner[1]=foot[1];
    rod(foot,inner,.128,0x283533,0,7);
    rod(eye,local(hand*.86,4.13,5.36),.052,0xbf923e);
  }
  const axis=bag.map((v,i)=>v-core[i]);
  const across=right.map((v,i)=>(v-left[i])/(2*width));
  const cross=[axis[1]*across[2]-axis[2]*across[1],axis[2]*across[0]-axis[0]*across[2],axis[0]*across[1]-axis[1]*across[0]];
  const length=Math.hypot(...cross)||1;
  const normal=cross.map(v=>v/length);
  const centre=t=>{
    const c=mix(core,bag,t);
    c[1]-=open*(.41+.39*sin(PI*t))+.17*sin(PI*t)*(1-open);
    c[0]+=.047*sin(t*PI)*sin(s.time*2.2+5*t)*over;
    return c;
  };
  // Diamond knots stretch along the tow and gather into a swollen codend.
  let prev;
  for(let j=0;j<=14;j++){
    const t=j/14,round=sin(PI*settle((t-.51)/.55));
    const c=centre(t);
    const r=width*(1-t)**1.72+.11+(.20+.275*fill)*round+.21*release*swing*t**6;
    const h=.135+.304*open*(1-t)+(.105+.32*fill)*round;
    const row=[];
    for(let i=0;i<18;i++){
      const a=(i+(j%2)*.5)*2*PI/18;
      const p=c.map((v,k)=>v+across[k]*cos(a)*r+normal[k]*sin(a)*h);
      row.push(p);
      if(prev){
        const k=(i+(j%2?1:17))%18;
        strand(prev[i],p,.014,colour);
        strand(prev[k],p,.014,0x428d75);
        if(i===0||i===9)rod(prev[i],p,.023,trim,4,4);
      }
    }
    if(j===0||j===14||j===8){
      for(let i=0;i<18;i++)strand(row[i],row[(i+1)%18],.026,trim);
    }
    prev=row;
  }
  if(dump>=0){
    // The lifting hook takes the weight as the bag swings over the box.
    rod(local(0,4.09,5.15),centre(.62),.029,0xb79557,4);
  }
  // A curved, segmented abdomen, head and splayed tail. During discharge
  // each shrimp leaves the codend at a different time and falls under gravity.
  function shrimp(p,i,size){
    const a=i*2.4+s.time*.17*(size>1?1:0);
    const v=(x,y,z)=>[p[0]+size*(x*cos(a)-z*sin(a)),p[1]+size*y,p[2]+size*(x*sin(a)+z*cos(a))];
    const shell=[0x985c3f,0xb66d49,0xcd945d,0x79573d,0xdab588][i%5];
    mesh.tube(v(-.048,0,0),v(.016,.009,0),.019,.023,shell,4);
    mesh.tube(v(.016,.009,0),v(.054,-.009,.018),.023,.009,0xe2c299,4);
    mesh.tri(v(.047,-.01,.013),v(.086,-.027,.009),v(.069,-.019,.049),shell);
    mesh.tri(v(-.089,-.01,-.012),v(-.037,.011,-.014),v(-.04,.011,.013),shell);
    for(const side of [-1,1]){
      mesh.tri(v(-.051,.014,side*.014),v(-.042,.024,side*.012),v(-.037,.014,side*.015),0x24180f);
      mesh.tri(v(-.077,.001,0),v(-.051,.01,side*.01),v(-.13,.019,side*.043),0xb28c6b);
    }
  }
  const guide=centre(.82);
  // The falling catch takes about half a second to reach the bin. Build
  // up a mound beneath the opening before it spreads towards the walls.
  const landed=(f.hold+f.net*settle((dump-1.56)/1.1))/holdLimit;
  const spread=min(1,Math.sqrt(landed)*2.25);
  const top=(x,z)=>1.293+.24*landed+spread*(.082*max(0,1-x*x-z*z)+.009*sin(11*x+21*z));
  if(landed>.0001){
    const peak=(x,z)=>local(.61*spread*x,top(x,z),3.61+.655*spread*z);
    for(let i=-4;i<4;i++)for(let j=-4;j<4;j++){
      const shade=[0xb99974,0x9b795c,0xc7a781,0xb28965,0xc4a687][(i*i+2*j*j+i+5)%5];
      const x=i/4,z=j/4;
      mesh.quad(peak(x,z),peak(x,z+.25),peak(x+.25,z+.25),peak(x+.25,z),shade);
    }
    for(let i=0;i<Math.ceil(82*spread);i++){
      const x=.9*sin(i*32.69),z=.9*cos(i*43.31);
      const p=local(.61*spread*x,top(x,z)+.018+.01*cos(i),3.61+.655*spread*z);
      shrimp(p,i,.91);
    }
  }
  if(f.net>.01&&wire<.48){
    const count=min(84,Math.ceil(7+f.net*9));
    for(let i=0;i<count;i++){
      const age=dump-1.15-i/count*1.01;
      const p=guide.slice();
      const r=.14+fill*.17;
      p[0]+=r*cos(i*2.141)*sin(i);p[1]+=r*sin(i*3.84)*.66;p[2]+=r*cos(i*.76);
      if(age>=0){
        const x=.81*sin(8.341*i),z=.8*cos(4.47*i);
        const radius=min(1,Math.sqrt((f.hold+f.net*(i+1)/count)/holdLimit)*2.25);
        const target=local(.61*x*radius,top(x,z)+.021,3.61+.655*z*radius);
        const end=Math.sqrt(max(.03,p[1]-target[1])/4.905);
        if(age>end)continue;
        p[0]+=(target[0]-p[0])*age/end;p[2]+=(target[2]-p[2])*age/end;
        p[1]-=4.905*age*age;
      }
      shrimp(p,i,1.03);
    }
  }
  return {bag:guide,core,wire,active:f.phase==='setting'||f.phase==='haul',drain:f.phase==='haul'&&wire<.36||dump>=0&&dump<1.2};
}
