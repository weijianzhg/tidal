export const animalCapacity=15500*33, sprayCapacity=3328*6, frameSize=152;

// Interleaved triangle list. Flat faces preserve hard chines and rocky outcrops.
export function geometry(data,moving=0) {
  const sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=v=>{const length=Math.hypot(...v)||1;return v.map(k=>k/length)};
  function tri(a,b,c,color,kind=0) {
    const [x,y,z]=unit(cross(sub(b,a),sub(c,a)));
    if(!x&&!y&&!z) return;
    const red=((color>>16)&255)/255,green=((color>>8)&255)/255,blue=(color&255)/255;
    for(const v of [a,b,c]){
      const n=v.normal;
      data.push(v[0],v[1],v[2],n?n[0]:x,n?n[1]:y,n?n[2]:z,red,green,blue,kind,moving);
    }
  }
  function quad(a,b,c,d,color,kind=0){
    tri(a,b,c,color,kind);tri(c,d,a,color,kind);
  }
  function box(p,size,color,kind=0){
    const v=Array.from({length:8},(_,k)=>p.map((n,i)=>n+size[i]*((k>>i&1)-0.5)));
    for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,2,6,4],[1,5,7,3],[0,4,5,1],[2,3,7,6]])
      quad(v[a],v[b],v[c],v[d],color,kind);
  }
  function tube(a,b,r1,r2,color,sides=10,kind=0){
    const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])>0.9?[1,0,0]:[0,1,0])),v=cross(axis,u);
    const ring=(p,r,i)=>p.map((n,k)=>n+r*(u[k]*Math.cos(i*2*Math.PI/sides)+v[k]*Math.sin(i*2*Math.PI/sides)));
    let start=ring(a,r1,0),end=ring(b,r2,0);
    for(let i=1;i<=sides;i++){
      const f=ring(a,r1,i),g=ring(b,r2,i);
      quad(start,f,g,end,color,kind);
      tri(a,f,start,color,kind);tri(b,end,g,color,kind);
      start=f;end=g;
    }
  }
  function ball(p,r,color,segments=10,rings=6,kind=0){
    const point=(i,j)=>{
      const a=2*Math.PI*i/segments,b=Math.PI*(j/rings-0.5);
      return [p[0]+r[0]*Math.cos(a)*Math.cos(b),p[1]+r[1]*Math.sin(b),p[2]+r[2]*Math.sin(a)*Math.cos(b)];
    };
    for(let i=0;i<segments;i++)for(let j=0;j<rings;j++)
      quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),color,kind);
  }
  return {tri,quad,box,tube,ball};
}
function createWorld(islands) {
  const data=[], lights=[], sectors=new Map();
  buildShip(geometry(data,1));
  const shipCount=data.length/11;
  const land=geometry(data);
  let beacon;
  land.beacon=p=>{beacon=p};
  land.light=([x,y,z],strength)=>lights.push([x,y,z,strength]);
  buildIslands(land,[...islands,mainland]);
  // Group static triangles into tiles so the detailed town costs no draws
  // when sailing away. Include the real bounds of long walls and ridges.
  for(let i=shipCount*11;i<data.length;i+=33){
    const key=Math.floor(data[i]/64)+','+Math.floor(data[i+2]/64);
    if(!sectors.has(key))sectors.set(key,{indices:[],x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity});
    const b=sectors.get(key);
    b.indices.push(i);
    for(let j=i;j<i+33;j+=11){
      b.x0=Math.min(b.x0,data[j]);b.x1=Math.max(b.x1,data[j]);
      b.z0=Math.min(b.z0,data[j+2]);b.z1=Math.max(b.z1,data[j+2]);
    }
  }
  const world=new Float32Array(data.length);
  let p=shipCount*11;
  world.set(data.slice(0,p));
  const bounds=[];
  for(const b of sectors.values()){
    bounds.push({x:(b.x0+b.x1)/2,z:(b.z0+b.z1)/2,r:.5*Math.hypot(b.x1-b.x0,b.z1-b.z0),start:p/11,count:b.indices.length*3});
    for(const i of b.indices)for(let j=i;j<i+33;j++)world[p++]=data[j];
  }
  if(world.length%33!==0 || !world.every(Number.isFinite)) throw Error('Invalid world geometry');
  world.shipCount=shipCount;
  world.visible=u=>{
    const ranges=[];
    for(const b of bounds){
      const x=b.x-u[0],z=b.z-u[2],along=x*u[4]+z*u[6],across=Math.abs(x*u[8]+z*u[10]);
      if(along+b.r+12<0 || across>b.r+12+u[11]*(along+b.r+Math.abs(u[5])*145+6)) continue;
      const last=ranges.at(-1);
      if(last && last.start+last.count===b.start)last.count+=b.count;
      else ranges.push({start:b.start,count:b.count});
    }
    return ranges;
  };
  world.lamps=u=>{
    const score=p=>(p[0]-u[24])**2+(p[2]-u[26])**2;
    lights.sort((a,b)=>score(a)-score(b));
    for(let i=0;i<8;i++)u.set(lights[i],112+4*i);
    u.set([mainland.x,mainland.z,pier.half,pier.length],144);
    u.set(beacon,148);
  };
  return world;
}
function foamMips(send) {
  let pixels = createFoamTexture();
  for(let size=512, i=0;i<7;i++,size>>=1) {
    send(pixels,size,i);
    const out = new Uint8Array(size*size);
    for(let row=0;row<size/2;row++) {
      for(let x=0;x<size/2;x++) {
        for(let c=0;c<4;c++){
          const p=(row*size+x)*8+c;
          out[(row*size/2+x)*4+c] = (pixels[p]+pixels[p+4]+pixels[p+4*size]+pixels[p+4*size+4]+2)>>2;
        }
      }
    }
    pixels=out;
  }
}

function buildGrid(cols, rows) {
  const vertices = new Float32Array((cols+1)*(rows+1)*2);
  const indices = new Uint32Array((2*(cols+1)+1)*rows);
  let v = 0, k = 0;
  for(let j=0;j<=rows;j++){
    for(let i=0;i<=cols;i++){
      vertices[v++] = 2*i/cols-1;
      vertices[v++] = j/rows;
      if(j<rows){
        indices[k++] = (cols+1)*j+i;
        indices[k++] = (cols+1)*(j+1)+i;
      }
    }
    if(j<rows) indices[k++] = 0xffffffff;
  }
  return {vertices,indices};
}
