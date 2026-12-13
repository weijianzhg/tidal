import {buildMainland,mainlandHeight} from './coast.js';
import {mainland} from './harbour.js';
// The chart, hull collision and the zero-height terrain ring share this contour.
// The angle is in horizontal world coordinates, measured from +X toward +Z.
export function shoreRadius(island, angle) {
  const t = island.x*0.043 + island.z*0.087;
  const edge = 0.92 + 0.077*Math.cos(2*angle+t) + 0.05*Math.sin(3*angle-2*t)
    + 0.036*Math.sin(6*angle+t) + 0.021*Math.cos(11*angle-3*t)
    + 0.014*Math.sin(19*angle+3*t) + 0.008*Math.cos(29*angle+t);
  return island.radius * Math.max(0.77,Math.min(1.08,edge));
}

export function buildIslands(mesh, islands) {
  const {sin,cos,atan2,hypot,PI}=Math;
  const tau = 2*PI;
  function tint(color, value) {
    const byte = n => Math.min(255,Math.max(0,Math.round(n*value)));
    return (byte(color>>16)<<16) | (byte((color>>8)&255)<<8) | byte(color&255);
  }
  for(const island of islands) {
    const {radius:R, height:H, kind} = island;
    let seed = (Number(island.seed) || island.x*5487 + island.z*6719) | 0;
    const rand = ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    const vary = r => (2*rand()-1)*r;
    const choose = array => array[Math.floor(rand()*array.length)];
    // Positive local Z faces the anchorage. This keeps the village and the
    // opening through the stacks visible from the middle of the archipelago.
    const heading=island.heading??atan2(-island.x,-island.z), c=cos(heading), s=sin(heading);
    const point=p=>{
      const [x,y,z]=p;
      const v=[island.x+x*c+z*s,y,island.z-x*s+z*c];
      if(p.normal){
        const [a,b,d]=p.normal;
        v.normal=[a*c+d*s,b,-a*s+d*c];
      }
      return v;
    };
    const tri=(a,b,d,color,mat=0)=>mesh.tri(point(a),point(b),point(d),color,mat);
    const quad=(a,b,d,e,color,mat=0)=>mesh.quad(point(a),point(b),point(d),point(e),color,mat);
    const rod=(a,b,lo,hi,color,n=8,mat=0)=>mesh.tube(point(a),point(b),lo,hi,color,n,mat);
    const post=(x,y,z,h,r,top,color,n,mat)=>rod([x,y,z],[x,y+h,z],r,top,color,n,mat);
    const edge=a=>shoreRadius(island,a-heading);
    const smooth=(a,b,x)=>{
      const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
      return t*t*(3-2*t);
    };
    function box(x,y,z,w,h,d,color,mat=0) {
      const p=[x-w/2,x+w/2], q=[z-d/2,z+d/2];
      const v=[[p[0],y,q[0]],[p[1],y,q[0]],[p[1],y,q[1]],[p[0],y,q[1]]];
      const u=v.map(([a,b,f])=>[a,b+h,f]);
      for(let k=0;k<4;k++) quad(v[k],v[(k+1)%4],u[(k+1)%4],u[k],color,mat);
      quad(...u,color,mat);
      quad(...v,tint(color,0.58),mat);
    }
    const phase = rand()*tau;
    function terrain(x,z) {
      if(island===mainland)return mainlandHeight(x,z);
      const a=atan2(z,x), r=hypot(x,z)/edge(a);
      const ridge=0.49*sin(x*0.16+z*0.085+phase) + 0.34*sin(z*0.28-phase)
        + 0.22*sin(x*0.41-z*0.24) + 0.11*cos(x*0.86+z*0.73);
      const apron=smooth(0.88,1.0,r);
      if (kind==='arches') return 2.6*(1-apron) + 1.5*ridge*(1-apron) + 1.8*(1-smooth(0,0.65,r));
      const cliff = 0.83+0.18*cos(a*3.0+phase)+0.095*sin(6*a+phase);
      const summit = 1-0.47*smooth(0.04,0.94,r);
      let h = H*(summit+(cliff-1.0)*smooth(0.16,0.76,r));
      h += H*(0.05+0.10*smooth(0,0.67,r))*ridge;
      if(kind==='pines') {
        h+=3.6*ridge+0.09*x;
        const clearing=smooth(0.33,0.52,z/R)*(1-smooth(0.18,0.43,Math.abs(x/R)));
        h+=(9.5+0.67*ridge-h)*clearing;
      }
      if(kind==='port') h*=1-0.77*smooth(-0.03,0.83,z/R);
      if(kind==='port'||kind==='pines') h*=1-0.62*smooth(0.63,0.92,z/R);
      return Math.max(2.5,h)*(1-apron);
    }
    const grass=kind==='pines'?0x4c5834:kind==='ruin'?0x717141:0x696f36;
    const basalt=kind==='arches'?0x685e52:0x555350;
    const angular=96;
    function buildTerrain(){
    let prev;
    for(const r of [0.085,0.17,0.265,0.37,0.47,0.56,0.65,0.72,0.78,0.84,0.89,0.93,0.965,0.987,1,1.023]) {
      const ring=[];
      for(let i=0;i<angular;i++){
        const a=(i+vary(0.17))*tau/angular;
        const length=edge(a)*(r+vary(r>=1?0:r>0.96?0.002:r>0.89?0.008:0.015));
        const x=length*cos(a), z=length*sin(a);
        const v=[x,r>1?-3.5:r===1?0:terrain(x,z),z];
        if(r<.86)v.normal=[terrain(x-1,z)-terrain(x+1,z),2,terrain(x,z-1)-terrain(x,z+1)];
        ring.push(v);
      }
      for(let i=0;i<angular;i++) {
        const j=(i+1)%angular;
        if(!prev){tri(ring[i],ring[j],[0,terrain(0,0),0],grass,5); continue;}
        const a=ring[i], b=ring[j], d=prev[j], e=prev[i];
        const steep=Math.abs(a[1]-e[1])/(hypot(a[0]-e[0],a[2]-e[2])+0.05);
        const stone=kind==='arches'||r>0.93||steep>0.86+vary(0.16);
        const base = r>=1?0x383b3b:r>0.965?0x535453:stone?basalt:grass;
        const k=1+vary(0.095)+0.075*sin(0.21*a[2]+0.14*a[0]);
        tri(a,b,d,tint(base,k),stone?5:11);
        tri(d,e,a,tint(base,k+vary(0.07)),stone?5:11);
      }
      prev=ring;
    }
    }
    // Irregular exposed strata, with a darker wet band between the tides.
    function outcrop(x,y,z,rx,h,rz,color,sides=6,lean=0){
      const a0=rand()*tau;
      const foot=[], top=[];
      for(let i=0;i<sides;i++) {
        const a=a0+tau*(i+vary(0.18))/sides;
        const m=0.93+vary(0.19);
        const dx=m*rx*cos(a), dz=m*rz*sin(a);
        foot.push([x+dx,y,z+dz]);
        top.push([x+dx*0.76+lean,y+h*(0.84+vary(0.13)),z+dz*0.75]);
      }
      const peak=[x+lean+rx*vary(0.26),y+h,z+rz*vary(0.26)];
      for(let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        quad(foot[i],foot[j],top[j],top[i],tint(color,0.84+vary(0.115)),5);
        tri(top[i],top[j],peak,tint(color,1+vary(0.11)),5);
      }
    }
    function buildRocks(){
    for(let i=0;i<116;i++) {
      const a=tau*(i+rand())/116, d=edge(a)*(0.935+vary(0.06));
      const x=d*cos(a), z=d*sin(a);
      const boulder=terrain(x,z);
      const size=1.1+rand()*2.4;
      const h=Math.max(boulder+vary(2.3),0.6+rand()*2.7);
      if((kind==='port'||kind==='pines') && z>0 && Math.abs(x)<5)continue;
      outcrop(x,-2,z,size,h+2,size*(0.62+rand()*0.48),tint(basalt,h<3?0.69:1+vary(0.17)),5,vary(0.84));
    }
    for(let i=0;i<38;i++){
      const a=rand()*tau, r=edge(a)*(0.7+vary(0.18));
      const x=r*cos(a), z=r*sin(a), w=0.55+rand()*2.4;
      if((kind==='port'&&z>0)||(kind==='pines'&&z>0&&Math.abs(x)<17)) continue;
      outcrop(x,terrain(x,z)-w,z,w*1.4,1.8*w,w,tint(rand()<0.32?grass:basalt,1+vary(0.18)),5);
    }

    }
    const ivory=0xece5d3, iron=0x2a3436, red=0xb43926, slate=0x384451;
    function lantern(x,y,z,height=3.9){
      post(x,y-.65,z,height+.65,.091,.056,iron,6);
      post(x,y-.1,z,.67,.19,.125,iron,6);
      post(x,y+height-.22,z,.22,.085,.27,iron,6);
      post(x,y+height,z,.52,.191,.255,0xffad52,6,3);
      post(x,y+height+.52,z,.28,.36,.045,iron,6);
      for(let i=0;i<6;i++){
        const a=i*PI/3;
        rod([x+.193*cos(a),y+height,z+.193*sin(a)],[x+.26*cos(a),y+height+.53,z+.26*sin(a)],.016,.023,iron,4);
      }
      post(x,y+height+.78,z,.153,.056,.031,iron,6);
      mesh.light?.(point([x,y+height+.24,z]),height);
    }
    function bushes(x,z,r,flower=false){
      const floor=terrain(x,z);
      const shade=choose([0x464f29,0x617137,0x3f5432,0x6c7338,0x57653b]);
      for(let j=0;j<3;j++){
        const a=x+vary(.6*r), b=z+vary(.65*r), h=terrain(a,b);
        if(h<.8||Math.abs(h-floor)>r)continue;
        const w=r*(.44+rand()*.54);
        outcrop(a,h-.56*w,b,w,1.45*w,.74*w,tint(shade,1+vary(.18)),5,vary(.25*w));
        if(flower){
          for(let i=0;i<6;i++){
            const u=a+vary(.56*w),v=b+vary(.38*w);
            tri([u-.12,h+.63*w,v],[u+.15,h+.61*w,v+.02],[u,h+.95*w,v+.13],0xdca73d,11);
          }
        }
      }
    }
    function trail(points,width=1.6,wall=false){
      let previous, last;
      for(let i=1;i<points.length;i++){
        const [x0,z0]=points[i-1], [x1,z1]=points[i];
        const dx=x1-x0,dz=z1-z0,d=hypot(dx,dz),n=Math.ceil(d/1.5);
        for(let j=0;j<=n;j++){
          const x=x0+dx*j/n,z=z0+dz*j/n;
          const row=[-1,1].map(sign=>{
            const a=x+sign*dz/d*width/2, b=z-sign*dx/d*width/2;
            return [a,terrain(a,b)+.14,b];
          });
          if(previous) quad(previous[0],previous[1],row[1],row[0],tint(0xb39a77,1+vary(.06)),5);
          if(wall && j%2===0){
            const [a,h,b]=row[0];
            post(a,h-.6,b,1.68,.082,.065,0x765940,5,4);
            for(const lift of [.51,.95]){
              if(last) rod([a,h+lift,b],[last[0],last[1]+lift,last[2]],.045,.045,0x998168,4,4);
            }
            last=row[0];
          }
          previous=row;
        }
      }
    }
    function cottage(x,z,w,color,floors=1,shop=false){
      const y=terrain(x,z), h=floors*2.85, d=w*0.69, e=y+h, ridge=e+w*0.26;
      const roof=choose([slate,0x454647,0x824e3a,0x464a4b,0x664339]);
      const door=choose([0x294753,0x963e32,0x254941,0x34576b,0x493732]);
      const wood=choose([0x9f4534,0x335453,0x40506a,0x434737]);
      box(x,y-9,z,w+0.2,9.17,d+0.18,0x786f62,8);
      box(x,y,z,w,h,d,color,10);
      box(x,ridge-.03,z,w+.57,.18,.23,tint(roof,.87),9);
      for(const sign of [-1,1]){
        const a=x+sign*w/2, b=z+sign*d/2;
        tri([a,e,z-d/2],[a,ridge,z],[a,e,z+d/2],color,10);
        for(const end of [-1,1]){
          rod([a+sign*.19,e-.1,z+end*(d/2+.25)],[a+sign*.19,ridge,z],.11,.11,ivory,4);
        }
        box(a,e-1.86,z,0.17,1.1,0.92,ivory);
        box(a+sign*0.08,e-1.77,z,0.09,0.92,0.74,iron);
        const lip=b+sign*0.25;
        quad([x-w/2-0.21,e-0.1,lip],[x+w/2+0.21,e-0.1,lip],
             [x+w/2+0.21,ridge,z],[x-w/2-0.21,ridge,z],roof,9);
        box(x,e-0.22,lip,w+0.42,0.15,0.11,iron);
        box(x,e-0.39,b,w,0.18,0.15,tint(color,0.65));
        box(x-sign*w*0.466,y,b,0.12,h-0.12,0.13,iron);
        for(let floor=0;floor<floors;floor++) {
          const base=y+2.85*floor+0.82;
          for(const side of [-1,1]){
            const wx=x+side*w*0.295;
            box(wx,base,b,1.1,1.34,0.21,ivory);
            const lit=rand()<(sign>0?.51:.29);
            box(wx,base+0.1,b+sign*0.091,0.87,1.09,0.09,lit?choose([0xffb460,0xef9b48,0xffd297,0xffaf55]):0x26373e,lit?3:2);
            box(wx,base+0.6,b+sign*0.135,0.9,0.08,0.08,ivory);
            box(wx,base-0.12,b,1.29,0.14,0.39,0xb5b1ab);
            if(sign>0){
              box(wx,base+.08,b+.15,.06,1.13,.053,ivory);
              if(floors>1 && w>7.2)for(const hand of [-1,1])box(wx+hand*.76,base,b+.065,.34,1.32,.09,wood,4);
              if(floor>0 && rand()<.32){
                box(wx,base-.24,b+.19,1.21,.21,.34,0x994e34,4);
                for(let j=-2;j<3;j++)box(wx+j*.236,base-.06,b+.25,.22,.12+rand()*.18,.25,j%2?0x67733b:0xcc6952);
              }
            }
          }
        }
        box(x,y+.04,b,1.36,2.35,.22,ivory);
        box(x,y+.04,b+sign*.08,1.07,2.2,.16,door,4);
        box(x,y+1.32,b+sign*.17,.75,.68,.04,0x32404b,2);
        if(sign>0){
          box(x+.36,y+1,b+.21,.09,.11,.1,0xc8a05d,1);
          box(x,y+2.41,b+.23,1.65,.13,.74,slate,9);
          box(x+.97,y+1.87,b+.19,.19,.31,.23,0xffaa4e,3);
          if(shop){
            const awning=choose([0x923e31,0x325961,0x376359]);
            box(x,y+2.64,b+.08,w-.12,.32,.22,awning);
            for(let j=0;j<15;j++){
              const p=x-w*.45+w*.06*j, q=p+w*.06, stripe=j%2?ivory:awning;
              quad([p,y+2.66,b+.17],[q,y+2.66,b+.17],[q,y+2.19,b+1.44],[p,y+2.19,b+1.44],stripe);
              quad([p,y+2.19,b+1.44],[q,y+2.19,b+1.44],[q,y+2.03,b+1.44],[p,y+2.03,b+1.44],stripe);
            }
          }
        }
      }
      box(x+w*0.366,e,z+0.08,0.68,ridge-e+0.81,0.7,0x93755d,8);
      box(x+w*0.366,ridge+0.75,z+0.08,0.85,0.22,0.84,0x625d57);
      for(const hand of [-1,1])post(x+w*.366+hand*.2,ridge+.97,z+.08,.47,.15,.13,0x874c35,6);
      for(let step=0;step<10;step++){
        const q=z+d/2+0.23+step*0.36;
        const level=y+0.05-0.24*step;
        if(terrain(x,q)>level) break;
        box(x,level-2.7,q,1.78,2.7,0.37,step%2?0x897e6f:0x81786a,5);
      }
    }

    function pine(x,z,h){
      const y=terrain(x,z)-1.7;
      const crown=choose([0x1e3229,0x2d3e27,0x3c492e,0x27382f,0x192f29]);
      const lean=vary(h*0.08);
      post(x,y,z,h*0.52,0.20,0.13,0x443d32,4);
      for(let row=0;row<3;row++){
        const r=h*(0.184-0.035*row);
        const y0=y+h*(0.27+row*0.205);
        const peak=[x+lean,y0+h*(row===2?.41:.34),z];
        const low=[x+lean*row*0.4,y0+h*0.08,z];
        const a0=rand()*tau;
        const ring=[];
        for(let i=0;i<6;i++){
          const a=a0+tau*i/6;
          const spread=r*(1+0.20*sin(3*a+row));
          ring.push([low[0]+cos(a)*spread,y0+vary(0.93),z+sin(a)*spread]);
        }
        for(let j=0;j<6;j++){
          const a=ring[j],b=ring[(j+1)%6];
          tri(a,b,peak,tint(crown,0.92+row*0.13+vary(0.11)),13);
          tri(a,b,low,tint(crown,0.54),13);
          if(island!==mainland||z>-103){
            // Stagger each fan around the trunk. The hanging tips break up
            // the silhouette at the crest of the forest, even from the sea.
            for(let tier=0;tier<2;tier++){
              const theta=a0+tau*(j+tier*.53)/6;
              const reach=r*(1.43-.51*tier+.27*sin(x+theta*3.6));
              const height=y0+h*(.077+.113*tier+.036*cos(7*theta+z));
              const root=[low[0]+lean*.37,height+h*.124,z];
              const tip=[root[0]+cos(theta)*reach,height-.067*h,root[2]+sin(theta)*reach];
              const sides=[-1,1].map(hand=>[root[0]+cos(theta+hand*.56)*reach*.75,height-h*.03,z+sin(theta+hand*.56)*reach*.75]);
              tri(root,tip,sides[0],tint(crown,.81+.09*row+.13*tier),13);
              tri(root,tip,sides[1],tint(crown,.96+.13*row+.12*tier),13);
            }
          }
        }
      }
    }

    if(island===mainland){
      buildMainland({terrain,tri,quad,box,rod,post,outcrop,lantern,bushes,cottage,pine,trail,rand,vary,choose,tint});
      continue;
    }
    buildTerrain();
    buildRocks();
    if(kind==='light'){
      const y=terrain(0,0);
      post(0,y-2,0,3,5.1,4.9,0x79756d,18,8);
      post(0,y+0.8,0,1.1,4.35,4.12,iron,20);
      const radius=h=>4.12-h*0.082;
      for(const [base,h,paint] of [[1.9,7.1,ivory],[9,4.4,red],[13.4,5.2,ivory],[18.6,4.4,red],[23,2.2,ivory]]){
        post(0,y+base,0,h,radius(base),radius(base+h),paint,32,10);
        post(0,y+base,0,.16,radius(base)+.077,radius(base)+.046,tint(paint,.84),32);
      }
      for(let i=0;i<5;i++){
        const h=5+i*4;
        for(const sign of [-1,1]){
          box(0,y+h,sign*radius(h+.6),.92,1.58,.22,iron);
          box(0,y+h+.13,sign*(radius(h+.6)+.1),.61,1.27,.15,0xf2aa58,i%2?2:3);
          box(0,y+h+.71,sign*(radius(h+.6)+.18),.75,.084,.115,iron);
          box(0,y+h-.07,sign*radius(h),1.11,.16,.54,0x977965,8);
        }
      }
      box(0,y+1.4,3.91,1.5,2.64,0.33,iron);
      post(0,y+24.7,0,0.92,2.06,3.57,ivory,24);
      post(0,y+25.62,0,0.38,3.65,3.65,iron,24);
      post(0,y+26,0,0.92,2.17,2.14,red,20);
      post(0,y+26.91,0,3.3,2.07,2.07,0xffc670,24,12);
      mesh.beacon?.(point([0,y+28.56,0]));
      for(let i=0;i<3;i++)post(0,y+27.73+i*.82,0,.063,2.11,2.11,iron,24);
      for(let i=0;i<16;i++) {
        const a=i*tau/16, b=(i+1)*tau/16;
        post(sin(a)*2.07,y+26.9,cos(a)*2.07,3.48,0.095,0.095,iron,5);
        post(sin(a)*3.41,y+26,cos(a)*3.41,1.15,0.06,0.06,iron,4);
        rod([sin(a)*3.41,y+27.13,cos(a)*3.41],[sin(b)*3.41,y+27.13,cos(b)*3.41],0.062,0.062,iron,4);
      }
      post(0,y+30.16,0,0.38,2.52,2.52,iron,20);
      post(0,y+30.54,0,1.83,2.6,0.49,red,20);
      post(0,y+32.35,0,2.05,0.29,0.09,iron,7);
      cottage(-11,4,9.7,ivory);
      cottage(10,-6,7.9,0xdac29a);
      trail([[0,4],[1,12],[13,16],[19,22],[9,28],[-5,31]],1.51,true);
      lantern(-2.5,terrain(-2.5,5),5,2.65);
      lantern(13,terrain(13,16),16,2.51);
      // Signal mast, tensioned stays and a small string of maritime pennants.
      const pole=terrain(-18,9);
      post(-18,pole-.62,9,11,.14,.07,ivory,7);
      rod([-20,pole+8,9],[-16,pole+8,9],.08,.08,ivory,6);
      for(const hand of [-1,1]){
        const x=-18+hand*3.2;
        rod([-18,pole+9,9],[x,terrain(x,11),11],.028,.028,iron,4);
        for(let j=0;j<3;j++){
          const a=-18+1.95*hand,b=pole+7.95-j*1.17;
          const q=-18+hand*(1.95+.5*j);
          tri([q,b,9],[q+hand*1.46,b-.42,9.52],[q,b-.92,9.09],[red,ivory,0x244679][j]);
          rod([a,pole+8,9],[q,b-.92,9.09],.025,.025,iron,4);
        }
      }
      for(let i=0;i<9;i++){
        const x=(i-4)*3.6;
        const z=10+cos(x*0.18);
        post(x,terrain(x,z)-1,z,2.4,0.16,0.14,0x836f53,5,4);
        if(i<8) rod([x,terrain(x,z)+0.95,z],[x+3.6,terrain(x+3.6,10+cos((x+3.6)*0.18))+0.95,10+cos((x+3.6)*0.18)],0.10,0.10,0x836f53,4,4);
      }
    }

    if(kind==='port'){
      const paint=[0xd48d4d,0xe2d3ba,0x879d9a,0xb85741,0xebc175,0xc9d0cf,0x6d949c];
      for(let row=0;row<2;row++){
        for(let i=-3;i<=3;i++){
          const x=10.7*i+vary(0.75)+row*2.3;
          const z=R*(0.60-row*0.224)-0.009*x*x+vary(1.5);
          cottage(x,z,8.05+vary(1.1),paint[(i+3+row*3)%paint.length],rand()<0.5?1:2,row===0&&i%2===0);
        }
      }
      cottage(-5,-1,13.5,ivory,2);
      const y=terrain(4,0);
      box(4,y-5,0,5,18,5,0xd1cbba,8);
      for(const level of [2.5,8.1,11.8])box(4,y+level,0,5.39,.3,5.39,0xab9f89,8);
      box(4,y+12.8,0,5.6,0.73,5.6,slate);
      for(const sign of [-1,1]){
        box(4,y+9,sign*2.5,1.48,2.44,0.13,0xf6b361,3);
        for(let j=0;j<6;j++)box(4,y+9.13+j*.4,sign*2.63,1.59,.24,.17,iron,4);
        for(const hand of [-1,1])box(4+hand*2.33,y,sign*2.33,.55,12.92,.55,0xa79a89,8);
        box(4+sign*2.5,y+9,0,0.13,2.44,1.48,iron);
      }
      post(4,y+13.53,0,9.8,3.56,0.11,slate,8);
      post(4,y+23.3,0,2.4,0.12,0.1,ivory,6);
      for(const x of [-24,17]) cottage(x,-2,8.3,choose(paint),1);
      const street=[];
      for(let x=-36;x<=36;x+=3){
        const z=45-x*x*.009,h=terrain(x,z);
        street.push([x,z]);
        if(x%12===0 && x)lantern(x,h,z,3.44);
      }
      trail(street,2.63,true);
      trail([[-33,34],[-28,26],[-13,29],[0,30],[15,28],[26,25],[35,20]],1.76);
      // A working harbour with a timber derrick and a suspended pulley.
      const hx=-15,hz=46,floor=terrain(hx,hz);
      box(hx,floor-4,hz,4.76,4.44,4.4,0x766d60,8);
      post(hx,floor,hz,8.2,.27,.18,0x674c34,8,4);
      rod([hx,floor+2,hz],[hx-4,floor+6,hz+3],.21,.12,0x745438,7,4);
      rod([hx,floor+8,hz],[hx-4,floor+6,hz+3],.048,.048,iron,5);
      post(hx-4,floor+3,hz+3,3,.041,.041,iron,5);
      box(hx-4,floor+2.5,hz+3,.41,.7,.34,iron);
    }

    if(kind==='pines'){
      cottage(-8,R*0.5,9.5,0x8a4d31,2);
      cottage(5,R*0.58,7.6,0xb76d43);
      trail([[-13,36],[-9,37],[0,40],[8,40],[17,34],[19,22]],1.65,true);
      lantern(-6,terrain(-6,36),36,2.83);
      // A covered porch, stacked logs and split rails in the forest clearing.
      const y=terrain(-8,R*.5);
      box(-8,y-.34,34.58,9.65,.43,2.66,0x815c3f,4);
      quad([-13,y+2.91,33],[-3,y+2.91,33],[-3,y+2.4,36],[-13,y+2.4,36],slate,9);
      for(const x of [-12.6,-10.1,-5.9,-3.4])post(x,y-1.1,35.58,3.6,.12,.11,0x78482e,6,4);
      for(let j=0;j<4;j++)for(let i=0;i<6-j;i++){
        const x=-11.72+.41*i+j*.205,h=y+.26+j*.36;
        rod([x,h,34],[x,h,35.4+vary(.12)],.204,.18,0x956841,7,4);
      }
    }
    if(kind==='port'||kind==='pines'){
      const z=edge(PI/2)+3.1;
      const w=kind==='port'?4.8:2.9;
      lantern(-w*.36,2.02,z-1.37,2.94);
      for(const sign of [-1,1]){
        box(sign*(w*.5-.31),2.07,z-3.18,.43,.28,.34,iron);
        for(let j=0;j<3;j++){
          box(sign*(w*.5-.46),2.08,z-5.16-j*.95,.73,.54,.86,j===1?0x66756c:0x876543,4);
        }
      }
      box(0,1.61,z-7,w,0.46,14,0x81654b,4);
      for(let i=0;i<=5;i++)for(const sign of [-1,1]){
        const x=sign*(w/2-0.16), d=z-i*2.7;
        post(x,-2,d,4.84,0.22,0.2,0x4e4536,6,4);
        post(x,2.5,d,0.33,0.215,0.215,ivory,6);
      }
      // The short timber landing becomes a stairway on the steep part
      // of the bank, with piles and a handrail following the rise.
      let last;
      const end=kind==='port'?R*0.68:R*0.66;
      for(let i=0;z-i*0.5>end;i++){
        const d=z-i*0.5;
        const y=Math.max(1.93,terrain(0,d)+0.63);
        const width=y>2?2.3:w+0.04;
        box(0,y-0.62,d,width,0.62,0.505,i%2?0x785e43:0x866e4e,4);
        if(i%4===0&&y>1.93){
          for(const sign of [-1,1]){
            const x=sign*1.08;
            post(x,y-1.53,d,2.6,0.082,0.082,0x584330,5,4);
            if(last) rod([x,y+1,d],[x,last.y+1,last.d],0.074,0.074,0x705539,5,4);
          }
          last={y,d};
        }
      }
    }

    if(kind==='ruin'){
      const base=terrain(0,0);
      const stone=0x978e7c;
      for(const [x,z,h,r] of [[-11,7,18,4.7],[11,7,12.5,3.9],[-11,-8,12,4.1],[11,-8,20.8,5]]){
        const y=base+h;
        post(x,base-7,z,h+7,r*1.07,r,stone,20,8);
        post(x,y-1.2,z,0.9,r+0.1,r+0.6,0x776f5e,20,8);
        post(x,y-0.32,z,0.8,r+0.6,r+0.6,stone,20,8);
        post(x,base-4,z,6,r+1.76,r+.15,0x7f7967,20,8);
        for(let j=0;j<20;j++){
          const a=tau*j/20;
          box(x+r*1.04*cos(a),y-1.88,z+r*1.04*sin(a),.63,1.19,.72,0x877865,8);
          if(z>0&&j%3===0)box(x+r*1.05*cos(a),y-9,z+r*1.05*sin(a),.36,1.63,.36,iron);
        }
        for(let j=0;j<13;j++){
          const a=tau*j/13, px=x+r*cos(a), pz=z+r*sin(a);
          if(rand()<0.8) box(px,y+0.31,pz,1.22,1+rand(),1.21,tint(stone,0.9+vary(0.12)),5);
          if(j%2===0) box(px,y-5.3,pz,0.51,2.43,0.51,0x2b2d2c);
        }
      }
      for(const sign of [-1,1]){
        box(sign*11,base-7,0,2.5,16,15,stone,8);
        box(sign*6.5,base-7,7,8.2,15.5,2.6,stone,8);
        lantern(sign*3.49,base,9.31,3.8);
        for(let j=0;j<5;j++){
          box(sign*(.21+j*.46),base-2,8.14,.117,5.6,.15,iron,4);
          if(sign>0)box(0,base+j*.65,8.11,4.27,.087,.17,iron);
        }
        for(let i=0;i<6;i++)box(sign*11,base+9,6-i*2.6,2,rand()*3,1.8,tint(stone,0.94),5);
      }
      box(0,base+4.8,7,6,3.7,2.6,stone,8);
      trail([[0,8],[0,16],[-12,22],[-6,27],[13,31],[22,28],[31,17]],2.35,true);
      box(0,base-4,7.85,4.8,8.9,0.25,0x332d2a,4);
      for(let j=0;j<9;j++){
        const a=PI*j/9,b=PI*(j+1)/9;
        const voussoir=(angle,r)=>[cos(angle)*r,base+3.48+sin(angle)*r,8.45];
        quad(voussoir(a,2.1),voussoir(b,2.1),voussoir(b,2.95),voussoir(a,2.95),tint(stone,j%2?0.91:1.14),5);
      }
      for(const sign of [-1,1]) {
        for(let j=0;j<8;j++){
          box(sign*2.52,base-3.32+j*0.85,8.31,0.85,0.86,0.27,tint(stone,j%2?0.91:1.14),5);
        }
        for(let j=0;j<4;j++){
          const x=sign*(1.19+j*2.02);
          box(x,base+8.29,7,1.15,1.49,2.44,stone,5);
          if(j>1) box(x,base+3.85,8.3,0.33,1.64,0.12,iron);
        }
      }
      box(0,base-7,-8,22,20,3.3,0x827864,8);
      box(-4,base+13,-8,6,4.6,3.3,stone,8);
      for(let j=0;j<7;j++)box(-8+j*2.5,base+7.6,-6.2,0.86,2.6,0.15,iron);
      for(let i=0;i<14;i++) {
        const x=vary(17), z=13+vary(3);
        outcrop(x,terrain(x,z)-1,z,1.55,1.4+rand()*1.7,1.1,stone,5);
      }
    }

    if(kind==='arches'){
      // A rock bridge built from a sequence of ragged cross sections.
      // The opening is genuine empty space from either side.
      const sections=[];
      const columns=24, sectionsCount=27;
      for(let i=0;i<=sectionsCount;i++){
        const a=PI*i/sectionsCount, x=-20*cos(a)+3*sin(a), y=H*sin(a)*(1+0.11*cos(a));
        const rx=8.4+vary(1.51)+2.6*cos(2*a)+1.9*sin(5*a);
        const rz=8.7+vary(0.84)+1.8*cos(2*a);
        const ring=[];
        for(let j=0;j<columns;j++){
          const b=tau*j/columns;
          const step=rx*cos(b)*(1+vary(0.10));
          ring.push([x-step*cos(a),y+step*sin(a),rz*sin(b)*(1+vary(0.1))+2*sin(4*a)]);
        }
        sections.push(ring);
      }
      for(let i=0;i<sectionsCount;i++)for(let j=0;j<columns;j++){
        const k=(j+1)%columns, a=sections[i], b=sections[i+1];
        const stone=cos(tau*j/columns)>0.57&&i>6&&i<20?grass:basalt;
        const shade=0.9+0.073*sin(0.85*a[j][1])+vary(0.11);
        tri(a[j],a[k],b[k],tint(stone,shade),5);
        tri(a[j],b[k],b[j],tint(stone,shade+vary(0.09)),5);
      }
      for(const sign of [-1,1]){
        for(let i=0;i<27;i++) {
          const x=sign*(22+vary(7.5)), z=vary(10);
          const h=1.8+rand()*(27-hypot(x-sign*20,z));
          outcrop(x,0,z,2.8+rand()*2.6,h,3+rand()*2.5,basalt,6,-sign*rand()*3);
        }
      }
      for(let i=0;i<12;i++){
        const sign=rand()<0.5?-1:1;
        outcrop(sign*(31+vary(2)),0,vary(8),3+rand()*1.6,8+rand()*27,4,basalt,7,sign*3);
      }
      for(let i=0;i<30;i++){
        const x=vary(15);
        const z=vary(3);
        const y=H*Math.sqrt(1-((x-3)/22)**2);
        outcrop(x,y-2,z,2.7+rand()*1.5,6+rand()*6,3.3,rand()<0.66?basalt:grass,6,vary(2));
      }
      // Eroded shelves step out from the arch abutments. Sea thrift and
      // nesting birds occupy the sheltered ledges above the spray line.
      for(const sign of [-1,1])for(let i=0;i<11;i++){
        const x=sign*(21+vary(4)),z=7.4+vary(1.3),y=2.5+i*1.72;
        const span=4.4+rand()*3;
        outcrop(x,y-5.47,z-2.43,span*.9,5.63,4.22,tint(basalt,.77),7);
        outcrop(x,y-1.9,z,span,2.34,3.22,tint(basalt,.72+vary(.14)),8,sign*.4);
        if(i%2===1)outcrop(x,y-.45,z+.5,span*.87,1.24,2.51,0x6a7041,7);
        for(let j=0;j<5;j++){
          const a=x+vary(2.3),b=z+1.71+vary(.41),h=y+(i%2?.56:.26);
          post(a,h-.13,b,.28,.22,.16,0xd1cfc5,5);
          post(a-.135,h+.079,b,.178,.091,.08,ivory,5);
          tri([a-.19,h+.1,b],[a-.19,h+.21,b],[a-.38,h+.121,b+.06],0xcf8a27);
        }
      }
    } else {
      const count = kind==='pines'?237:kind==='port'?56:kind==='ruin'?16:5;
      for(let i=0;i<count;i++) {
        const a=rand()*tau;
        const r=edge(a)*(kind==='pines'?0.81*Math.sqrt(rand()):0.53+rand()*0.29);
        const x=cos(a)*r,z=sin(a)*r;
        if(kind==='port'&&z>-6) continue;
        if(kind==='pines'&&z>R*0.33&&Math.abs(x)<16) continue;
        if(kind==='light'&&z>0) continue;
        pine(x,z,kind==='pines'?6.7+rand()*9:4.7+rand()*6.2);
      }
    }
    for(let i=0;i<(kind==='arches'?46:95);i++){
      const a=tau*rand(),d=edge(a)*(.62+rand()*.31);
      const x=d*cos(a),z=d*sin(a);
      if(z>0 && Math.abs(x)<5 || kind==='port' && z>6 && z<46-.009*x*x)continue;
      if(kind==='pines' && z>19 && Math.abs(x)<14)continue;
      bushes(x,z,(.51+rand()*1.29)*(kind==='arches'?.62:1),i%4===0);
    }
    // Tufts of marram catch the light along the upper waterline.
    for(let i=0;i<310;i++){
      const a=rand()*tau,d=edge(a)*(.69+rand()*.25);
      const x=d*cos(a),z=d*sin(a),h=terrain(x,z);
      if(h<1.62 || z>0&&Math.abs(x)<4)continue;
      const hay=choose([0x94894a,0xb3a468,0x7d7d39,0x566437]);
      for(let k=0;k<6;k++){
        const u=x+vary(.52),v=z+vary(.46),f=terrain(u,v);
        tri([u-.095,f-.22,v],[u+.095,f-.22,v+.17],[u+vary(.25)-.23,f+.41+rand()*.69,v+.21],hay,11);
      }
    }
  }
}
