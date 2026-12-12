import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrum} from './spectrum.js';
import {createCPUFFT} from './cpu-fft.js';

const N=128, spectrum=createSpectrum(N);
const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance, a+' differs from '+b);

test('packed spectra retain the conjugate of the opposing mode',()=>{
  const {data}=spectrum;
  for(let layer=0; layer<3; layer++){
    for(let x=0; x<N; x++)for(let z=0; z<N; z++){
      const index=(i,j)=>4*((layer*N+j)*N+i);
      const a=index(x,z), b=index((N-x)%N,(N-z)%N);
      assert.equal(data[a+2],data[b]);
      assert.equal(data[a+3],-data[b+1]);
    }
  }
});

// Independent direct summation of the complex travelling waves at a grid point.
function direct(layer,x,z,t) {
  const {data,lengths,chop}=spectrum;
  const k0=2*Math.PI/lengths[layer];
  let height=0, dx=0, dz=0;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const kx=i<N/2?i:i-N, kz=j<N/2?j:j-N;
    const k=Math.hypot(kx,kz);
    if(!k) continue;
    const a=4*((layer*N+j)*N+i);
    const phase=2*Math.PI*(kx*x+kz*z)/N + t*Math.sqrt(9.81*k0*k);
    const c=Math.cos(phase), s=Math.sin(phase);
    height+=2*(data[a]*c-data[a+1]*s);
    const shift=-2*chop[layer]*(data[a]*s+data[a+1]*c)/k;
    dx+=kx*shift;
    dz+=kz*shift;
  }
  return [dx,height,dz];
}

test('FFT matches direct waves and centered derivatives at tile boundaries and inside',()=>{
  const run=createCPUFFT(spectrum,N);
  for(const time of [0,3.3,93.75]){
    const {displacements,derivatives}=run(time);
    for(let layer=0;layer<3;layer++)for(const [x,z] of [[0,N-1],[27,47]]){
      const i=4*((layer*N+z)*N+x);
      const f=(a,b)=>direct(layer,a,b,time);
      const p=f(x,z), left=f(x-1,z), right=f(x+1,z), low=f(x,z-1), high=f(x,z+1);
      for(let c=0;c<3;c++) near(displacements[i+c],p[c]);
      const scale=N/(2*spectrum.lengths[layer]);
      [right[1]-left[1], high[1]-low[1], right[0]-left[0], high[2]-low[2]]
        .forEach((d,c)=>near(derivatives[i+c],d*scale,2e-6));
    }
  }
});

test('camera tracks the same swells on both renderers with continuous slopes',()=>{
  const gpu=createSpectrum(256);
  let min=Infinity,max=-Infinity;
  for(let i=0;i<100;i++) {
    const t=i*0.19, x=0.18*t, z=0.09*t;
    const a=spectrum.sample(x,z,t), b=gpu.sample(x,z,t);
    near(a.height,b.height);
    near(a.dx,b.dx);
    near(a.dz,b.dz);
    const h=(i,j)=>spectrum.sample(x+i,z+j,t).height;
    near(a.dx,(h(.01,0)-h(-.01,0))/0.02,0.002);
    near(a.dz,(h(0,.01)-h(0,-.01))/0.02,0.002);
    min=Math.min(min,a.height);
    max=Math.max(max,a.height);
  }
  assert.ok(max-min>0.9);
});
