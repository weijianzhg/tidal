import {mainland,pier,coastZ} from './harbour.js';

const waterline=x=>mainland.z-coastZ(mainland.x-x);
function blend(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
// Two overlapping watersheds. A lower saddle opens behind South Quay.
// Shift the gullies as they climb, so the ridges have depth when seen
// along the coast and the two silhouettes move past one another at sea.
function uplands(x,d){
  const {sin,cos,exp}=Math;
  const belt=(center,width)=>exp(-(((d-center)/width)**2));
  const bend=x+18*sin(.019*d+.004*x)+9*cos(.037*x-.013*d);
  const valley=exp(-((bend/88)**2));
  const ribs=sin(.045*bend+.009*d)+.44*cos(.106*bend-.017*d)
    +.19*sin(.255*x+.063*d)+.09*cos(.54*x-.09*d);
  const spur=belt(228+36*cos(.02*x),82)*(22+10*cos(.022*x-.5)+5*ribs);
  const middle=belt(335+44*sin(.016*x),99)*(51+17*sin(.021*x+.6)+9*ribs-17*valley);
  const crest=sin(.015*x-1.12)+.43*cos(.033*bend+.5);
  const far=belt(610+42*cos(.011*x),139)*(98+25*crest+11*ribs);
  const highest=Math.max(spur,middle,far);
  return .53*highest+.41*(spur+middle+far);
}
export function mainlandHeight(x,z){
  const {sin,cos,abs}=Math;
  const d=waterline(x)-z;
  if(d<0)return Math.max(-6,d*.73);
  const town=1-blend(66,124,abs(x));
  const apron=2.54+3.9*blend(18,25,d)+5.6*blend(36,44,d)+4.3*blend(58,78,d);
  const folded=sin(.031*x+.019*d)+.42*cos(.085*x-.034*d)+.25*sin(.118*x+.25*d)+.15*cos(.37*x-.14*d);
  const rocks=(5.1+1.55*folded)*blend(0,14,d)+blend(13,124,d)*(17+5*folded);
  const foot=rocks*(1-town)+apron*town+1.4*folded*blend(65,155,d);
  const hills=d>74?uplands(x,d)*blend(74,159,d):0;
  // Drop both headlands below the water before the edge of the mesh.
  return (foot+hills)*(1-blend(775,1070,abs(x)))-3*blend(1030,1080,abs(x));
}

export function buildMainland(tools){
  const {terrain,tri,quad,box,rod,post,outcrop,lantern,bushes,cottage,pine,trail,rand,vary,choose,tint}=tools;
  const {sin,cos,abs}=Math;
  const chalk=0xe5ddc7, granite=0x938678, iron=0x253034, oak=0x806043;
  // Follow the same coast for the beach, cliffs and the raised streets.
  const depths=[-14,-3,-.12,0,1,2.5,4,7,11,15,18,20,23,25,30,36,39,42,44,49,54,58,65,71,78,86,96,110,120,135,155,179,211,248,288,339,404,520,740];
  let prev;
  // Subdivide inland strips without consuming extra random numbers from
  // the village generator. The original rows fix the trees and houses.
  const rows=[],halfColumns=155,originalHalf=127;
  for(const d of depths){
    const start=rows.at(-1)??d;
    const steps=Math.ceil((d-start)/(d>460?13:8));
    for(let j=1;j<steps;j++)rows.push(start+(d-start)*j/steps);
    rows.push(d);
  }
  for(const d of rows){
    const original=depths.includes(d);
    const row=[];
    for(let i=-halfColumns;i<=halfColumns;i++){
      const x=i*4+Math.sign(i)*Math.max(0,abs(i)-90)**2*.11;
      const z=waterline(x)-d;
      const p=[x,terrain(x,z),z];
      if(d>5)p.normal=[terrain(x-2,z)-terrain(x+2,z),4,terrain(x,z-2)-terrain(x,z+2)];
      row.push(p);
    }
    if(prev)for(let i=1;i<row.length;i++){
      const a=prev[i-1],b=prev[i],c=row[i],e=row[i-1];
      const steep=Math.abs(a[1]-e[1])/(a[2]-e[2]);
      const wet=d<=1,rock=steep>.69||d<4;
      const meadow=cos(a[0]*.052+d*.027)+sin(d*.115-a[0]*.072);
      const col=wet?0x49473f:rock?0x6e6a5b:d>180?0x48574c:meadow>.65?0x686e41:0x545e39;
      const column=i-halfColumns;
      const villageSeed=original&&column>-originalHalf&&column<=originalHalf;
      const v=1+(villageSeed?vary(.06):0);
      const extra=villageSeed?vary(.045):0;
      const surface=d>110?14:rock?5:11;
      tri(a,b,c,tint(col,v),surface);
      tri(c,e,a,tint(col,v+extra),surface);
    }
    prev=row;
  }
  for(let i=0;i<380;i++){
    const x=vary(465);
    if(abs(x)<84)continue;
    const z=waterline(x)-rand()*10, r=1.2+rand()*3.5;
    outcrop(x,-2,z,r,2.4+terrain(x,z)+r*.5,r*.81,choose([0x625e53,0x55534b,0x746e5e]),5,vary(.84));
  }
  // Groups of wind-sheltered conifers follow the folds in the hillside.
  for(let i=0;i<64;i++){
    const cx=vary(385), d=65+rand()*150;
    for(let j=0;j<9;j++){
      const x=cx+vary(17),z=waterline(x)-d+vary(17);
      if(abs(x)<80 && z>-73)continue;
      pine(x,z,6+rand()*10);
    }
  }
  for(let i=0;i<105;i++){
    const x=(i%2?1:-1)*(76+rand()*188), z=waterline(x)-9-rand()*42;
    bushes(x,z,1.3+rand()*2.7,i%4===0);
  }
  // The sea wall, stone coping, cobbled walk and two terraced streets.
  box(0,-3,-.92,168,5.52,2.2,granite,8);
  box(0,2.36,-3.7,164,.25,7.65,0x968b77,8);
  box(0,2.29,-5.4,155,.38,3.2,0x5f5e55,5);
  for(const [z,y] of [[-23,6.44],[-42,12.04]]){
    box(0,y-6,z,133,6,1.3,granite,8);
    box(0,y,z,134,.27,1.5,0xb8ad98,8);
    box(0,y-.23,z-2.6,130,.29,4.15,0x766958,5);
  }
  for(let i=-41;i<=41;i++){
    const x=2*i;
    box(x,2.47,.03,1.97,.24,.65,tint(0xb9aa95,1+vary(.06)),8);
    if(i%4===0 && i!==0){
      post(x,2.68,-.1,.49,.16,.145,iron,6);
      post(x,3.12,-.1,.12,.22,.22,iron,6);
      box(x,-1,.23,.29,3.34,.36,0x453f36,4);
    }
  }
  const paint=[0xc88d65,0xdec395,0xe6ded1,0x92a9a6,0xb76a54,0x688890,0xe7cfb1,0xd8be7d];
  for(const row of [0,1,2]){
    for(let i=-6;i<=6;i++){
      if(!row && (i===0||i===-4||i===4))continue;
      if(row===1 && (i===-1||i===0||i===3))continue;
      const x=i*10.15+vary(.38)+(row?1.2:0),z=[-11.8,-31.6,-51.9][row]+vary(.72);
      if(row<2) cottage(x,z,8.8+vary(.92),choose(paint),i%4===0?1:rand()<.42?3:2,!row&&i%2!==0);
      else {
        const w=7+rand()*2,y=terrain(x,z),h=3.2+rand()*5;
        box(x,y-2,z,w,h+2,6,choose(paint),10);
        for(const s of [-1,1]){
          quad([x-w*.55,y+h,z+s*3.4],[x+w*.55,y+h,z+s*3.4],[x+w*.55,y+h+2.6,z],[x-w*.55,y+h+2.6,z],0x494445,9);
          tri([x+s*w/2,y+h,z-3.2],[x+s*w/2,y+h+2.6,z],[x+s*w/2,y+h,z+3.2],chalk,10);
          for(const a of [-1,1]){
            const lit=rand()<.36;
            box(x+s*2,y+h-2,z+a*3,.9,1.31,.14,lit?0xf1a454:iron,lit?3:2);
          }
        }
        box(x+2.2,y+h,z,.76,3.3,.7,granite,8);
      }
    }
  }
  // A copper clock cupola above the old customs hall, visible down the lane.
  const cx=-5,cz=-31.6,base=terrain(cx,cz);
  box(cx,base-.2,cz,15,7.9,9,chalk,10);
  box(cx,base+7.5,cz,15.8,.66,9.6,iron,9);
  for(const x of [-11,-8,-2,1]){
    post(x,base,-26.37,7.26,.32,.29,chalk,8);
    for(const y of [1,4.7])box(x,base+y,-27,1.45,2.11,.19,0xfdb366,3);
  }
  box(cx,base+7.8,cz,5.9,8.1,5.9,0xd8c4a4,8);
  for(const h of [9.3,15.6])box(cx,base+h,cz,6.5,.42,6.5,iron);
  for(const dir of [-1,1]){
    const face=(r,y,d)=>[cx+r,base+12.67+y,cz+dir*d];
    rod(face(0,0,2.95),face(0,0,3.1),2.11,2.11,iron,28);
    rod(face(0,0,3.1),face(0,0,3.14),1.82,1.82,0xe8b565,28,3);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      rod(face(sin(a)*1.45,cos(a)*1.45,3.17),face(sin(a)*1.72,cos(a)*1.72,3.17),.067,.067,iron,4);
    }
    for(const [x,y] of [[-.9,.52],[1.22,.71]]) rod(face(0,0,3.19),face(x,y,3.19),.114,.057,iron,5);
  }
  for(const [y,r,h,r2] of [[16,4.5,2,2.18],[18,2.18,2.8,1.84],[20.8,2.27,2,.61],[22.8,.61,3,.08]])
    post(cx,base+y,cz,h,r,r2,0x386259,8);
  for(let i=-5;i<=5;i++){
    const x=i*14;
    if(i)lantern(x,2.6,-1.27);
    if(i%2)lantern(x+2,6.5,-23.3);
    bushes(x+3,-19,1.53,true);
    bushes(x,-39,2.2);
  }
  for(const side of [-1,1]){
    for(let j=0;j<25;j++)box(side*40.6,2.55,-16.5-j*.4,2.8,.18+j*.16,.42,granite,8);
    trail([[side*68,-4],[side*75,-26],[side*87,-51],[side*115,-73],[side*142,-104]],3.1,true);
    // Bench slats, square planters and mooring crates.
    for(const x of [5,25,45,57]){
      for(const k of [-1,1])box(side*x+k*.84,2.57,-2.36,.095,.5,.58,iron);
      for(let j=0;j<3;j++){
        box(side*x,3.02,-2.4+j*.19,2.24,.07,.168,oak,4);
        box(side*x,3.16+j*.16,-2.7,2.24,.12,.073,oak,4);
      }
      box(side*(x+2.4),2.56,-2.4,1.24,.58,1.24,granite,8);
      bushes(side*(x+2.4),-2.4,1.13,true);
    }
  }
  // Plank pier, braces, rubber fenders, brass bollards and boarding ladders.
  const {deck:y,half:w,length:l}=pier;
  for(let j=0;j<120;j++){
    const z=l-.15-j*.30;
    const top=y+Math.max(0,5-z)*.19;
    box(0,top-.23,z,2*w,.23,.298,tint(oak,1+vary(.16)),4);
  }
  for(const side of [-1,1]){
    const x=side*(w-.32);
    box(x,y-.56,l/2,.36,.36,l,0x483425,4);
    for(let z=4;z<=l;z+=4){
      post(x,-2,z,3.69,.26,.22,0x483d2f,8,4);
      box(side*w,-.75,z,.29,2.43,.43,0x292728,4);
      if(z<l)rod([x,-.36,z],[x,1.42,z+4],.12,.12,0x654a34,5,4);
      const bx=side*2.18;
      post(bx,y,z,.28,.13,.118,iron,8);
      post(bx,y+.26,z,.085,.19,.19,0xc6ab73,8);
    }
    for(const z of [10,26]){
      for(const dz of [-.39,.39]){
        rod([side*2.67,-.7,z+dz],[side*2.67,2.46,z+dz],.051,.051,0xbdb7a4,6,1);
        rod([side*2.67,2.46,z+dz],[side*2.31,1.78,z+dz],.052,.052,0xbdb7a4,6,1);
      }
      for(let j=0;j<6;j++)box(side*2.67,.02+j*.34,z,.124,.06,.84,0xbcaf94,1);
    }
    lantern(side*1.88,y,35.2,2.42);
    lantern(side*1.88,y,7.86,3.18);
    for(let j=0;j<3;j++){
      const z=12+j*1.2;
      box(side*1.24,y,z,.94,.79,.96,tint(oak,1+vary(.22)),4);
      for(const k of [-1,1])box(side*1.24+k*.34,y,z,.065,.81,.98,iron);
    }
  }
}
