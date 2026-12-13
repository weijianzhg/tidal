const params=new URLSearchParams(location.search);
let canvas=document.querySelector('#ocean');
const status=document.querySelector('#status');
const defaults={orbit:0.17,pitch:-0.127,zoom:1};
const ledgerKey='tidal.south-quay.account.v2';
function readLedger(){
  try{
    const saved=localStorage.getItem(ledgerKey);
    if(saved)return account(JSON.parse(saved));
    return migrateSales(JSON.parse(localStorage.getItem('tidal.south-quay.sales.v1')));
  }catch{return account()}
}
// Keep the idle mode frozen, including its position, weather and gear.
// Money and fuel belong only to the working boat.
let cruise=newCruise(),fishingTrip=null,game=cruise;
let lastBank=readLedger(),storageOK=true;
function syncLedger(){
  if(!fishingTrip||!storageOK)return;
  const latest=readLedger(),bank=fishingTrip.fish.bank;
  const used=Math.max(0,lastBank.fuel-bank.fuel);
  Object.assign(bank,latest,{fuel:Math.max(0,latest.fuel-used)});
  lastBank=latest;
}
function saveLedger(){
  if(!fishingTrip)return true;
  lastBank=account(fishingTrip.fish.bank);
  try{localStorage.setItem(ledgerKey,JSON.stringify(lastBank));storageOK=true}
  catch{storageOK=false}
  return storageOK;
}
function saveConsumption(force=false){
  if(!fishingTrip)return;
  const left=fishingTrip.fish.bank.fuel;
  if(left===lastBank.fuel||(!force&&left>0&&lastBank.fuel-left<.12))return;
  syncLedger();saveLedger();
}
addEventListener('pagehide',()=>saveConsumption(true));
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveConsumption(true)});
addEventListener('storage',e=>{
  if(e.key!==ledgerKey)return;
  syncLedger();
  if(game===fishingTrip&&view.dialog==='market')refreshMarket();
});
let refreshMarket=()=>{};
const helm={up:false,down:false,left:false,right:false,stop:false};
const view={...defaults,deck:false,dialog:'',sound:false,dusk:false};
const audio=createAmbience();
const frameData=new Float32Array(frameSize);
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let clock=0,seaSpectrum;
function simulate(){
  const now=performance.now();
  game.fish.dusk=view.dusk;
  if(clock && !document.hidden && !view.dialog && !shot){
    advanceVoyage(game,helm,clamp((now-clock)*0.001,0,0.32),seaSpectrum);
    if(game===fishingTrip)saveConsumption();
  }
  clock=now;
}
const shot=params.has('t');
if(shot) game.time=clamp(Number(params.get('t'))||0,0,36000);
if(Object.hasOwn(weatherOptions,params.get('weather'))) changeWeather(game,params.get('weather'),true);
if(params.get('camera')==='deck') view.deck=true;
if(params.has('yaw')) game.yaw=Number(params.get('yaw'))||0;
const camera={...defaults,follow:game.yaw,roll:0,pitchHull:0,y:0,port:0,starboard:0,dusk:0,winch:0,close:0};

function cameraFrame(spectrum,N,w,h,dt,initial) {
  const {sin,cos}=Math;
  const {x,z,yaw,time,speed,sky,turn}=game;
  const cy=cos(yaw),sy=sin(yaw);
  const shelter=clamp(Math.hypot((x-mainland.x)*.67,z-mainland.z)/86,0,1);
  const sea=sky.waves*(.28+.72*shelter*shelter*(3-2*shelter));
  const center=spectrum.sample(x,z,time,sea);
  const fore=spectrum.sample(x+sy*3.7,z-cy*3.7,time,sea);
  const back=spectrum.sample(x-sy*3.7,z+cy*3.7,time,sea);
  const smooth=(key,goal,rate)=>{
    camera[key]+=(goal-camera[key])*(initial?1:1-Math.exp(-rate*dt));
    return camera[key];
  };
  const f=game.fish, wreck=f.wreck;
  const tip=t=>t*t*(3-2*t);
  const fall=wreck?tip(clamp(wreck.time/3.2,0,1)):0;
  const y=smooth('y',(fore.height+center.height*2+back.height)*.25-.056+.010*Math.abs(speed)
    -.09*f.hold/holdLimit-fall*(wreck?.reason==='Hull breached'?2.9:.69),9);
  const trim=smooth('pitchHull',(fore.height-back.height)/7.4+0.003*speed,6);
  const normalRoll=clamp(clamp((center.dx*cy+center.dz*sy)*.82-.022*speed*turn,-.19,.19)+f.list+f.roll,-1.14,1.14);
  const heel=smooth('roll',wreck?normalRoll*(1-fall)+wreck.sign*fall*(wreck.reason==='Hull breached' ? .98 : 2.93):normalRoll,8);
  const sp=sin(trim),cp=cos(trim),sr=sin(heel),cr=cos(heel);
  const beam=[cy*cr-sy*sp*sr,cp*sr,sy*cr+cy*sp*sr];
  const mast=[-cy*sr-sy*sp*cr,cp*cr,-sy*sr+cy*sp*cr];
  const aft=[-sy*cp,-sp,cy*cp];
  // Relative water height and wave slope at each shoulder of the bow.
  // Throw more spray on the immersed side and when climbing into a crest.
  const across=fore.dx*cy+fore.dz*sy;
  const climb=(fore.dx*sy-fore.dz*cy)*speed;
  function pressure(hand){
    const depth=fore.height-y-3.7*sp+hand*1.38*(across-beam[1]);
    const energy=clamp(.042*Math.max(0,speed)+.37*Math.max(0,climb)+depth*1.3-.056,0,1);
    return smooth(hand<0?'port':'starboard',energy,13);
  }
  const nearPier=clamp((55-distanceTo(game,harbour))/35,0,1);
  const restingOrbit=defaults.orbit-(defaults.orbit+.075)*nearPier*nearPier*(3-2*nearPier);
  const working=['setting','haul','empty'].includes(f.phase);
  const winch=smooth('winch',working&&!reduceMotion.matches?1:0,2.3);
  const lifting=f.phase==='haul'?tip(clamp(1-f.wire/.41,0,1)):f.phase==='empty'?1-tip(clamp((f.timer-2.51)/1.21,0,1)):0;
  const close=smooth('close',!view.deck&&!reduceMotion.matches?lifting:0,3.36);
  const offset=view.deck?0:restingOrbit*(1-clamp(Math.abs(speed)/10,0,1))*clamp((w/h-.38)*1.9,.28,1)+winch*.51;
  const orbit=smooth('orbit',view.orbit-defaults.orbit+offset,9);
  const pitch=smooth('pitch',view.pitch,10);
  const zoom=smooth('zoom',view.zoom,10);
  const follow=smooth('follow',yaw,5.75);
  let eye,pan,tilt,roll;
  if(view.deck&&!wreck) {
    eye=mast.map((v,i)=>[x,y,z][i]+v*2.72-aft[i]*2.28);
    pan=yaw+orbit;
    tilt=pitch-0.092+trim*0.8;
    roll=reduceMotion.matches?0:heel*0.7;
  } else {
    pan=follow+orbit+.47*close;
    const distance=(17.8+Math.max(0,1.18-w/h)*4.9)/zoom;
    // Increase elevation while pitching downward so the ship remains framed.
    tilt=pitch-.20*winch-.085*close;
    let arm=distance*Math.cos(pitch+0.10);
    for(const isle of islands){
      if(distanceTo(game,isle)>isle.radius*1.10+arm+4)continue;
      for(let d=7.7;d<arm;d+=0.6){
        if(toCoast({x:x-sin(pan)*d,z:z+cos(pan)*d},isle)<1.8){arm=d;break;}
      }
    }
    for(let d=7.7;d<arm;d+=.55){
      const cx=x-sin(pan)*d,cz=z+cos(pan)*d;
      if(coastZ(cx)-cz<1.6){arm=d;break;}
    }
    // Move the camera's point of interest aft from the wheelhouse to the
    // sorting box, keeping the descending bag clear of the foreground rail.
    arm+=(4.68+Math.max(0,1.25-w/h)*2.3-arm)*close;
    const pivot=close*(4.09+1.65*overboard(f));
    eye=[x-sy*pivot-sin(pan)*arm,(wreck?0:y*.68)+2.49-.49*close+arm*(.033-Math.tan(tilt)),z+cy*pivot+cos(pan)*arm];
    roll=reduceMotion.matches?0:clamp(.20*heel,-.085,.085)*(1-fall);
  }
  const s=sin(pan),c=cos(pan),s2=sin(tilt),c2=cos(tilt),ss=sin(roll),cc=cos(roll);
  const room=view.deck&&!wreck?1/zoom:1+(1-close)*(clamp(13.9/Math.hypot(eye[0]-x,eye[2]-z),1,1.74)-1);
  const tanY=clamp(0.81*h/w,0.435,0.78)*room;
  frameData.set([
    ...eye,time,
    s*c2,s2,-c*c2,tanY,
    c*cc-s*s2*ss,c2*ss,s*cc+c*s2*ss,tanY*w/h,
    -c*ss-s*s2*cc,c2*cc,-s*ss+c*s2*cc,sky.waves,
    w,h,1/N,shot||reduceMotion.matches?Number(view.dusk):smooth('dusk',Number(view.dusk),3),
    sky.cloud,sky.fog,sky.rain,reduceMotion.matches?0:sky.flash,
    x,y,z,speed,...beam,turn,...mast,pressure(-1),...aft,pressure(1)
  ]);
  for(let i=0;i<islands.length;i++){
    const isle=islands[i];
    frameData.set([isle.x,isle.z,isle.radius,isle.height*1.3],40+i*4);
  }
  writeTrack(game,frameData);
  return center.height;
}

async function initGraphics(assets,world){
  let device;
  try{
    const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
    device=await adapter?.requestDevice();
    if(device){
      device.addEventListener('uncapturederror',e=>console.error(e.error.message));
      const N=256;
      const spectrum=createSpectrum(N);
      const render=await makeWebGPU(device,canvas,assets,spectrum,buildGrid(448,342),scene,renderCode,oceanCode,world);
      return {device,N,spectrum,render};
    }
  }catch(e){
    console.warn("WebGPU initialization failed. Trying WebGL2.",e);
    // A canvas that has acquired a WebGPU context cannot become a WebGL canvas.
    // Replace it before the input handlers bind to it.
    device?.destroy();
    const replacement=canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas=replacement;
  }
  const N=128;
  const spectrum=createSpectrum(N);
  const render=await makeWebGL(canvas,assets,spectrum,buildGrid(262,205),scene,world);
  return {N,spectrum,render};
}

async function start(){
  const assets=await Promise.all(images.map(async src=>{
    const image=new Image();image.src=src;await image.decode();return image;
  }));
  const world=createWorld(islands);
  const {device,N,spectrum,render}=await initGraphics(assets,world);
  seaSpectrum=spectrum;
  const animate=createEncounters(),spray=createSpray();
  const vertices=new Float32Array(animalCapacity);
  let used=0;
  const wildlife=geometry({push(x,y,z,nx,ny,nz,r,g,b,kind,moving){
    vertices[used++]=x; vertices[used++]=y; vertices[used++]=z;
    vertices[used++]=nx; vertices[used++]=ny; vertices[used++]=nz;
    vertices[used++]=r; vertices[used++]=g; vertices[used++]=b;
    vertices[used++]=kind; vertices[used++]=moving;
  }});
  canvas.dataset.renderer=device?'WebGPU':'WebGL2';
  console.info(canvas.dataset.renderer,world.length/33,'triangles');
  let last=0, pixels=3000000, count=0, sampleStart=0, initial=true;
  let busy=false,scheduled=false,dirty=false,failed=false;
  let hud;
  function requestDraw(){
    dirty=true;
    if(scheduled||busy||failed||document.hidden) return;
    scheduled=true;
    requestAnimationFrame(frame);
  }
  async function draw(dt){
    const scale=Math.min(devicePixelRatio,Math.sqrt(pixels/(innerWidth*innerHeight)),8192/Math.max(innerWidth,innerHeight));
    const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
    if(canvas.width!==w) canvas.width=w;
    if(canvas.height!==h) canvas.height=h;
    const height=cameraFrame(spectrum,N,w,h,dt,initial);
    world.lamps(frameData);
    initial=false;
    used=0;
    const ambient=animate(game,wildlife,frameData,spectrum);
    mooringLines(game,wildlife,frameData);
    ambient.trawl=drawTrawl(game,wildlife,frameData);
    ambient.engineOff=!!game.mooring||!!game.fish.wreck||!game.fish.bank.fuel;
    if(used>vertices.length)throw Error('Animated mesh buffer exceeded');
    ambient.impact=Math.max(frameData[35],frameData[39]);
    const drops=spray(game,frameData,ambient);
    audio.update(game.time,game.sky.waves,height,game.speed,game.sky.rain,ambient);
    hud?.update();
    await render(frameData,vertices.subarray(0,used),drops);
  }
  async function frame(now){
    scheduled=false;dirty=false;busy=true;
    const dt=last?clamp((now-last)/1000,0,0.23):1/60;
    last=now;
    try{
      simulate();
      await draw(dt);
      busy=false;
      if(!view.dialog && !shot){
        if(!count) sampleStart=now;
        const span=now-sampleStart;
        if(++count>=9 && span>1200){
          const fps=(count-1)*1000/span;
          const physical=innerWidth*innerHeight*devicePixelRatio**2;
          if(fps<25) pixels=Math.max(400000,Math.round(Math.min(physical,pixels)*Math.max(0.48,fps/32)));
          if(fps>49) pixels=Math.min(3000000,Math.round(pixels*1.14));
          count=0;
        }
        requestDraw();
      }else { count=0; last=0; if(dirty) requestDraw(); }
    }catch(e){failed=true;showError(e);}
  }
  if(!params.has('clean')) hud=setupGame(requestDraw);
  await draw(0);
  if(shot){
    window.tidalRenderAt=async seconds=>{
      const span=seconds-game.time;
      if(span>0 && span<1) advanceVoyage(game,helm,span,spectrum);
      else {
        game.time=seconds;
        if(game.weather==='storm')advanceWeather(game,0,true);
        else game.sky.flash=lightningAt(seconds,game.sky.rain);
      }
      await draw(Math.max(0,span));
    };
  }
  if(device) device.lost.then(()=>{failed=true;showError(Error('Graphics device disconnected. Reload to reconnect.'));});
  addEventListener('resize',requestDraw);
  document.addEventListener('visibilitychange',()=>{last=0;clock=0;count=0;if(!document.hidden) requestDraw()});
  status.hidden=true;
  window.tidalReady=true;
  if(!shot)requestDraw();
}
function showError(e){
  status.hidden=false;
  status.querySelector('span').textContent=window.tidalReady
    ? 'The game stopped rendering. Reload to start a new voyage.'
    : 'Tidal could not start. Open the downloaded HTML file in a current browser with graphics acceleration enabled. Your browser needs WebGPU or WebGL2.';
  console.error(e);
}
start().catch(showError);
