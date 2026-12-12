// A humpback built around a curved spine. Stations are metres aft of the
// torso, half-breadth, height of the crown and depth of the underside.
const whaleSections = [
  [-6.50,.032,.05,-.038],[-6.39,.49,.26,-.16],[-6.06,.85,.49,-.35],
  [-5.52,1.121,.68,-.62],[-4.88,1.28,.84,-.92],[-4.2,1.39,1.01,-1.18],
  [-3.59,1.475,1.25,-1.41],[-3.13,1.532,1.36,-1.52],[-2.5,1.59,1.39,-1.60],
  [-1.54,1.67,1.45,-1.635],[-.61,1.70,1.49,-1.6],[0,1.69,1.50,-1.54],
  [1.15,1.549,1.427,-1.35],[2.07,1.313,1.321,-1.14],[2.78,1.057,1.213,-.964],
  [3.48,.798,.919,-.80],[4.3,.51,.684,-.62],[5.03,.346,.491,-.445],
  [6.01,.258,.209,-.207],[6.51,.17,.08,-.09]
];
const whaleArc = [0,.308,.62,.912,1.18,1.395,1.612,1.90,2.19,2.46,2.714,2.934,Math.PI];

export function drawWhale(mesh, pose) {
  const {x,y,z,yaw,pitch=0,roll=0,phase=0,dive=0}=pose;
  const {sin,cos,PI}=Math;
  const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch),sr=sin(roll),cr=cos(roll);
  const dark=0x17242e, slate=0x293c4c, blue=0x304555, silver=0x5c737e;
  const light=0xabbec0, bone=0xd6ded7, eye=0x0b1319;
  const tri=(a,b,c,tint)=>mesh.tri(a,b,c,tint,6);
  const quad=(a,b,c,d,tint)=>mesh.quad(a,b,c,d,tint,6);
  function world(lateral,up,aft){
    const side=cr*lateral-sr*up, belly=sr*lateral+cr*up;
    const back=sp*belly+cp*aft;
    return [x+cy*side-sy*back,y+cp*belly-sp*aft,z+sy*side+cy*back];
  }
  // A travelling dorsoventral wave carries the flukes up and down. Integrate
  // tangent angles so that the animal never stretches during a stroke.
  function bend(s){
    if(s<0) return -s*(.008*sin(phase+.56)-.012*dive);
    const t=s/6;
    return .77*dive*t*t*(3-2*t) + (.405-.35*dive)*t*t*sin(phase+1.75-1.7*t);
  }
  const frames=whaleSections.map(([s,w,top,bottom])=>({
    s,w,top,bottom,up:0,aft:0,sa:sin(bend(s)),ca:cos(bend(s))
  }));
  const origin=11;
  for(const direction of [-1,1]){
    for(let i=origin+direction;frames[i];i+=direction){
      const f=frames[i], prev=frames[i-direction], half=(f.s-prev.s)*.5;
      f.up=prev.up+(f.sa+prev.sa)*half;
      f.aft=prev.aft+(f.ca+prev.ca)*half;
    }
  }
  function point(f,lateral,height,extra=0){
    return world(lateral,f.up+height*f.ca+extra*f.sa,f.aft-height*f.sa+extra*f.ca);
  }
  const rings=frames.map((f,i)=>{
    const back=i>8;
    const ring=[];
    for(let j=0;j<24;j++){
      const k=j<=12?j:24-j;
      const a=whaleArc[k], sign=j<=12?1:-1;
      // Break the round section at the overhanging lower jaw.
      const w=!back && k===6 ? 1.024 : sin(a);
      const mid=(f.top+f.bottom)*.5;
      const v=f.top-mid;
      const h=mid+v*cos(a);
      ring.push(point(f,sign*f.w*w,h));
    }
    return ring;
  });
  // Differentiate the bent skin along the spine and around the girth.
  // Interpolating these normals lets glints flow smoothly over the back.
  for(let i=0;i<rings.length;i++){
    const prev=rings[i-1]||rings[i],next=rings[i+1]||rings[i];
    for(let j=0;j<24;j++){
      const a=rings[i][(j+23)%24],b=rings[i][(j+1)%24];
      const u=next[j].map((p,k)=>p-prev[j][k]),v=b.map((p,k)=>p-a[k]);
      const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const length=Math.hypot(...normal)||1;
      rings[i][j].normal=normal.map(n=>n/length);
    }
  }
  function mixPoint(a,b,t){
    const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    if(a.normal && b.normal) p.normal=a.normal.map((n,i)=>n+(b.normal[i]-n)*t);
    return p;
  }
  for(let i=0;i<rings.length-1;i++){
    const row=rings[i], next=rings[i+1];
    for(let j=0;j<24;j++){
      const k=j<12?j:23-j, l=(j+1)%24;
      const a=row[j],b=row[l],c=next[l],d=next[j];
      const mottled=(i*7+j*11)%9;
      let hue=k<3?slate:k<6?blue:0x415867;
      if(k<5 && mottled===1) hue=k<3?0x304351:0x364d5b;
      if(k===5 && i<8) hue=dark;
      if(k>=7){
        const end=(k-8)*1.6+9;
        hue=i<end?light:i<end+1?silver:0x445e69;
      }
      if(i<k+1 && k>=8){
        hue=k===8?0x9fb3bc:(k%2===0?0xc2ccc6:0xb4c5c5);
        // Recessed seams between the long, expandable throat pleats.
        const e=mixPoint(a,b,.16), h=mixPoint(d,c,.16);
        quad(a,e,h,d,silver);
        quad(e,b,c,h,hue);
      }else if(k===5 && i<8){
        const e=mixPoint(a,b,.76),h=mixPoint(d,c,.76);
        quad(a,e,h,d,blue);
        quad(e,b,c,h,eye);
      }else quad(a,b,c,d,hue);
    }
  }
  for(const i of [0,frames.length-1]){
    const f=frames[i], center=point(f,0,0);
    for(let j=0;j<24;j++)tri(center,rings[i][j],rings[i][(j+1)%24],slate);
  }

  // Elliptical tubercles along the centre and lateral ridges of the rostrum.
  // The smaller ovals also form the nostrils and dark eye patches.
  function mound(f,angle,r,w,h,col,base,lateral=0) {
    const dx=sin(angle),dy=cos(angle), mid=(f.top+f.bottom)/2;
    const lift=(s,t,v)=>point(f,dx*(f.w+v)+dy*s+lateral,mid+dy*(f.top-mid+v)-dx*s,t);
    const tip=lift(0,0,h);
    let prev=lift(r,0,base);
    for(let i=1;i<=6;i++){
      const theta=i*2*PI/6, next=lift(r*cos(theta),w*sin(theta),base);
      tri(prev,tip,next,col);
      prev=next;
    }
    return tip;
  }
  for(let i=1;i<=5;i++){
    const f=frames[i];
    mound(f,0,.11,.135,.101,i===2?silver:blue,-.019);
    for(const side of [-1,1]){
      mound(f,side*1.168,.096,.121,.092,i%3===0?silver:slate,-.011);
      if(i<5) mound(f,side*.626,.069,.102,.075,blue,-.013);
    }
  }
  const blow=point(frames[7],0,1.382);
  for(const side of [-1,1]){
    mound(frames[7],0,.05,.157,.015,eye,-.004,.098*side);
    mound(frames[8],side*1.59,.114,.246,.047,dark,.004);
    mound(frames[8],side*1.59,.066,.112,.073,eye,.038);
  }

  // Short, swept dorsal fin rising from the low hump behind the rib cage.
  const hump=frames[14];
  const outline=[[-1.01,1.14],[-.49,1.36],[-.18,1.51],[.142,1.768],[.39,1.822],
    [.297,1.64],[.249,1.41],[.335,1.253],[.886,.87]];
  const finL=outline.map(([s,h],i)=>point(hump,i===4?-.009:-.045,h,s));
  const finR=outline.map(([s,h],i)=>point(hump,i===4?.009:.045,h,s));
  for(let i=1;i<outline.length;i++){
    for(const side of [-1,1]){
      const fin=side===1?finR:finL;
      tri(fin[i-1],fin[i],point(hump,.198*side,1.10,.068),i<4?blue:slate);
    }
    quad(finL[i-1],finR[i-1],finR[i],finL[i],blue);
  }

  // Each foil follows two curved edges. Three chordwise strips on each face
  // allow thickness, countershading and a dark irregular trailing edge.
  function foil(edge,section,isTail,side){
    let last;
    edge.forEach(([u,start,end],i)=>{
      const width=end-start;
      const scale=(isTail ? .102 : .136)*Math.min(1,width/.94);
      const sample=(p,v)=>section(u,start+width*p,v*scale);
      const trailing=.91-.024*(i%3)-.027*sin(3.8*i+side*1.2);
      const leading=.158+.055*(i%4)+.042*cos(4.5*i+side*2.17);
      const patch=[sample(0,0),sample(.29,1),sample(.84,.37),sample(1,0),
        sample(trailing,-.24),sample(leading,-.92)];
      if(last) {
        const tones=isTail?[blue,slate,dark,dark,i===1?silver:bone,slate]:
          [i%3===0?bone:light,i<7?slate:i<10?silver:light,dark,silver,bone,light];
        for(let j=0;j<6;j++) {
          const k=(j+1)%6;
          // A unique, asymmetric sprinkling of dark pigmentation on the
          // white underside, inlaid in the surface to avoid depth fighting.
          if(isTail && j===4 && (side===1?[3,4,9]:[2,5,11]).includes(i)){
            const a=last[j],b=last[k],c=patch[k],d=patch[j];
            const r=.28+.47*(.5+.5*sin(i*12.1+side));
            const dot=(u,t)=>mixPoint(mixPoint(a,b,t),mixPoint(d,c,t),u);
            const e=dot(.01,r), f=dot(.36,r+.079), g=dot(.82,r-.024), h=dot(.52,r-.142);
            quad(a,b,f,e,bone);
            quad(b,c,g,f,bone);
            quad(c,d,h,g,bone);
            quad(d,a,e,h,bone);
            quad(e,f,g,h,i%2===0?silver:blue);
          }else quad(last[j],last[k],patch[k],patch[j],tones[j]);
        }
      }
      last=patch;
    });
  }
  const peduncle=frames[18];
  const flex=(.27-.20*dive)*cos(phase-.37)+.052*dive;
  const wing=(u,s,v)=>{
    const d=s-peduncle.s;
    // Wing tips lag the centre during the slower return stroke.
    const bow=(.11*sin(phase-.9)-.17*dive)*(u/2.53)**2;
    return point(peduncle,u,v*cos(flex)+d*sin(flex)+bow,d*cos(flex)-v*sin(flex));
  };
  const flukes=[
    [0,5.39,6.885],[.16,5.431,7.289],[.40,5.49,7.394],[.618,5.553,7.346],
    [.882,5.65,7.426],[1.08,5.744,7.322],[1.29,5.869,7.381],
    [1.512,5.96,7.302],[1.66,6.078,7.363],[1.865,6.188,7.291],
    [2.038,6.317,7.342],[2.212,6.495,7.306],[2.42,6.736,7.346],
    [2.558,7.046,7.411],[2.632,7.498,7.499]
  ];
  // Long scalloped pectorals with broad pale undersides.
  const fins=[
    [1.26,-2.12,-.713],[1.65,-1.96,-.404],[1.77,-1.724,-.34],
    [2.18,-1.627,-.128],[2.32,-1.355,.034],[2.667,-1.337,.242],
    [2.79,-1.063,.498],[3.136,-.924,.863],[3.226,-.63,1.073],
    [3.552,-.393,1.354],[3.641,-.038,1.589],[3.943,.343,1.828],
    [4.086,.912,2.084],[4.16,1.48,2.266],[4.052,2.38,2.381]
  ];
  for(const side of [-1,1]){
    foil(flukes,(u,s,v)=>wing(u*side,s,v),true,side);
    foil(fins,(u,s,v)=>{
      const ext=(u-1.26)/2.90;
      const lift=ext*(.34*sin(phase*.57+.62*side)+.18*dive);
      return world(u*side,-.487-.78*ext-.42*ext*ext+lift+v-.094*s,s);
    },false,side);
  }
  return {blow,tail:wing(0,6.57,0)};
}
