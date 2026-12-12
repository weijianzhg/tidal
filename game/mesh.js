const animalCapacity=4096*33, sprayCapacity=3072*6, frameSize=112;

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
  const data = [];
  buildShip(geometry(data,1));
  buildIslands(geometry(data),islands);
  const world=new Float32Array(data);
  if(world.length%33!==0 || !world.every(Number.isFinite)) throw Error('Invalid world geometry');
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
