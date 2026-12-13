function setupGame(redraw){
  const $=id=>document.getElementById(id);
  const shapes={
    clear:'<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    overcast:'<path d="M7 18a5 5 0 0 1-.8-9.94A6.5 6.5 0 0 1 18.6 10 4 4 0 1 1 18 18Z"/>',
    squall:'<path d="M5 15a4.5 4.5 0 0 1 1-8.7 6 6 0 0 1 11.7 1.1 4 4 0 0 1 1.4 7.6M9 14l-2 5m7-4-2 6m6-4-1 3"/>',
    fog:'<path d="M5 6h16M2 10h14m4 0h2M8 14h13M3 18h15"/>',
    auto:'<path d="M3.5 10A8.5 8.5 0 0 1 19 7l1.6 2m0-5v5h-5M20.5 14A8.5 8.5 0 0 1 5 17l-1.6-2m0 5v-5h5"/>',
    down:'<path d="m5 9 7 7 7-7"/>',up:'<path d="m5 15 7-7 7 7"/>',
    left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
    pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>', stop:'<rect x="6" y="6" width="12" height="12" rx="1.3" fill="currentColor"/>',
    expand:'<path d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    chart:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6 2V5"/>',
    mute:'<path d="M3 9h4l5-4v14l-5-4H3ZM16.5 9.5l5 5m0-5-5 5"/>',
    sound:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12"/>',
    camera:'<path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="4"/>',
    tick:'<path d="m4 12 5 5L20 6"/>'
  };
  const icon=(id,cls='')=>'<svg class="'+cls+'" viewBox="0 0 24 24" aria-hidden="true">'+shapes[id]+'</svg>';
  const mini=makeChart($('map')),large=makeChart($('large'),true);
  const compass=$('compass').getContext('2d');
  compass.scale(2.5,2.5);
  const rain=$('rain').getContext('2d');
  const drops=Array.from({length:460},(_,i)=>[Math.random(),Math.random(),0.44+Math.random(),i%4]);
  const touch=matchMedia('(pointer:coarse)').matches;
  const modal=$('modal');
  const wx=$('forecast');
  const message=$('message');
  let until=-1, previousWeather='',lastFocus, confirmReset=false, lastDock='';
  function notify(title,sub,seconds=3.8){
    message.querySelector('b').textContent=title;
    message.querySelector('small').textContent=sub;
    message.classList.add('on');
    until=game.elapsed+seconds;
  }
  function drawRain(){
    const el=rain.canvas, strength=game.sky.rain;
    if(strength<0.015){el.hidden=true;return}
    el.hidden=false;
    const w=innerWidth,h=innerHeight;
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    rain.clearRect(0,0,w,h);
    const wind=(0.19*Math.cos(game.yaw)+game.turn*0.25);
    const t=game.time;
    for(let i=0;i<4;i++){
      rain.beginPath();
      for(const [x,y,r,layer] of drops){
        if(layer!==i)continue;
        const u=((x+t*r*0.145)%1)*w;
        const v=((y+t*r*1.29)%1)*(h+24)-12;
        const length=(7+i*3)*r;
        rain.moveTo(u,v);rain.lineTo(u+length*wind,v+length);
      }
      rain.lineWidth=0.55+i*0.24;
      rain.strokeStyle='rgba(219,241,255,'+strength*(0.24-i*0.042)+')';
      rain.stroke();
    }
  }
  const trace=$('echo').getContext('2d');
  let previousPing=-1,previousAction='',showBanks=true;
  function drawSounder(f){
    if(previousPing===f.nextEcho)return;
    previousPing=f.nextEcho;
    const g=trace;
    g.clearRect(0,0,320,94);
    g.fillStyle='#031623';g.fillRect(0,0,320,94);
    g.fillStyle='#87d5ce29';
    for(let i=1;i<4;i++)g.fillRect(0,20*i,320,1);
    const ticks=f.echo.length;
    f.echo.forEach(([depth,mark,rock],i)=>{
      const x=320-(ticks-i)*5.53,h=17+depth*2.26;
      g.fillStyle=rock?'#74564c':'#124155';g.fillRect(x,h,6,95-h);
      g.fillStyle=rock?'#eb9963':'#67cfbd';g.fillRect(x,h,6,3.4);
      g.fillStyle='#65a39b99';g.fillRect(x,h+6,6,2);
      for(let j=0;j<mark*12-.45;j++){
        g.fillStyle=j%3?'#f0a653':'#ffe2a1';
        const a=(f.nextEcho-.35*(ticks-i))*33+j*73;
        g.fillRect(x+2+2*Math.sin(a),h-4-(1+Math.cos(a*1.31))*(2+mark*8),3.4,2.4);
      }
    });
    $('depth').textContent=f.depth.toFixed(1)+' m';
    $('sediment').textContent=f.bed;
    $('activity').textContent=f.mark>.53?'Strong':f.mark>.19?'Fair':f.mark>.04?'Faint':'Quiet';
    $('activity').style.color=f.mark>.19?'var(--gold)':'var(--aqua)';
  }
  function fishingHUD(){
    const f=game.fish,w=f.wreck,atPier=game.mooring?.t===1;
    const ready=f.phase==='stowed',towing=f.phase==='tow';
    const task=atPier?'Market':ready?'Set trawl':towing?'Haul net':f.phase==='setting'?'Setting…':f.phase==='haul'?'Hauling…':f.net>=.05?'Unloading…':'Stowing…';
    if(previousAction!==task){
      $('trawl').innerHTML=(touch||!ready&&!towing?'':'<kbd>T</kbd>')+task;
      previousAction=task;
    }
    $('trawl').hidden=!!game.mooring&&!atPier||!atPier&&ready&&dockState(game)!=='';
    $('trawl').disabled=!!w||!ready&&!towing||!!game.mooring&&!atPier;
    $('homePort').hidden=!!w||!!game.mooring||dockState(game)!==''||game.target===islands.length;
    $('balance').textContent=money(f.bank.cash)+(f.bank.cash<firstGoal?' / £250':' earned');
    $('integrity').textContent='Hull '+f.hull+'%';
    $('integrity').style.color=f.hull<55?'#ffae82':'';
    $('cargo').textContent='Hold '+f.hold.toFixed(1)+' / '+holdLimit+' kg';
    $('holdBar').style.width=(100*(f.net+f.hold)/holdLimit)+'%';
    $('netWeight').textContent=ready?atPier?money(f.rate)+'/kg':f.hold?money(catchValue(f)):'Net ready':'Net '+weight(f.net);
    $('sensor').textContent=towing?'Net · '+Math.floor(f.haulTime)+' s':'Sounder';
    drawSounder(f);
    const alert=w?'':f.peril>.10?'Roll risk '+Math.round(f.peril*100)+'% · Haul, slow down and steer 326° or 146°':
      towing&&(game.speed*knots<1.4||game.speed*knots>3.65)?'Adjust throttle · Tow at 2–3 kn':
      !atPier&&game.weather==='auto'&&game.cycle===1&&game.forecast<16?'Squall in '+Math.ceil(game.forecast)+' s · Watch for beam seas':
      !atPier&&f.hull<45?'Hull damaged · Return to South Quay for repairs':'';
    $('warning').hidden=!alert;$('warning').textContent=alert;
    if(w){
      $('message').classList.remove('on');
      $('work').hidden=true;
      if(w.time>4.1&&!view.dialog)dialog('loss');
    }
  }
  function update(){
    fishingHUD();
    const dest=destinations[game.target];
    const dock=dockState(game);
    if(dock!==lastDock){
      const action=dock==='Moor'||dock==='Cast off';
      $('dock').hidden=!dock;
      $('dock').disabled=!action;
      $('dock').innerHTML=(touch?'':action?'<kbd>E</kbd>':dock==='Slow below 4 kn'?'<kbd>Space</kbd>':'')+dock;
      lastDock=dock;
    }
    $('place').textContent=dest?dest.name:game.mooring?'South Quay':'Free sailing';
    $('distance').textContent=(dest?Math.max(0,Math.ceil(toCoast(game,dest)))+' m  ·  ':'')+
      (dest?.kind==='ground'?dest.bed:dest===harbour?'Mainland pier':game.visited.size+' / 5 explored');
    $('speed').textContent=(Math.abs(game.speed)*1.94384).toFixed(1);
    const fraction=game.throttle;
    $('gear').textContent=game.mooring?(game.mooring.t<1?'Mooring':'Moored'):fraction<0?'Reverse':'Throttle';
    $('bar').style.background=fraction<0?'var(--gold)':'var(--aqua)';
    $('throttle').textContent=Math.round(Math.abs(fraction)*100)+'%';
    $('bar').style.width=Math.abs(fraction)*100+'%';
    const key=condition(game),wind=Math.round(game.sky.wind);
    if(previousWeather!==key+wind){
      $('weather').innerHTML=icon(key)+'<span><b>'+conditions[key].name+'</b><small>'+wind+' kn wind</small></span>'+icon('down','down');
      previousWeather=key+wind;
    }
    if(game.notices.length){
      const [title,sub]=game.notices.shift();
      notify(title,sub,game.completed?6:3.8);
    }
    if(game.elapsed>until)message.classList.remove('on');
    mini.draw(game);
    drawCompass(compass,game);
    drawRain();
  }
  function selectRoute(i){
    if(i<0)return;
    game.target=i;
    dialog('');
    const dest=destinations[i];
    notify(dest.name,'Course set · '+headingText(bearing(game,dest))+' · '+Math.ceil(toCoast(game,dest))+(dest===harbour?' m to pier':dest.kind==='ground'?' m to bank':' m to shore'),2.2);
  }
  function showRoutes(){
    $('progress').textContent='Nautical chart · '+game.visited.size+' / 5 explored';
    large.draw(game);
    $('banks').setAttribute('aria-pressed',String(showBanks));
    $('isles').setAttribute('aria-pressed',String(!showBanks));
    const choices=[harbour,...(showBanks?grounds:islands)];
    $('routes').replaceChildren(...choices.map(isle=>{
      const i=destinations.indexOf(isle);
      const button=document.createElement('button');
      const visited=game.visited.has(i);
      button.className='row'+(visited?' visited':'');
      button.setAttribute('aria-pressed',String(i===game.target));
      const bank=isle.kind==='ground';
      const symbol=bank?String.fromCharCode(65+grounds.indexOf(isle)):isle===harbour?'⚓':visited?icon('tick'):'0'+(i+1);
      button.innerHTML='<em>'+symbol+'</em><span><strong>'+isle.name+'</strong><small>'+
        (isle===harbour?'Market · ':bank?isle.bed+' · ':'')+Math.ceil(toCoast(game,isle))+' m · '+headingText(bearing(game,isle))+'</small></span>'+icon('right');
      button.onclick=()=>selectRoute(i);
      return button;
    }));
  }
  $('banks').onclick=()=>{showBanks=true;showRoutes()};
  $('isles').onclick=()=>{showBanks=false;showRoutes()};
  function market(note){
    const f=game.fish,total=catchValue(f);
    const rows=[['Brown shrimp',weight(f.hold)],[f.hold?'Price per kg':'Next price per kg',money(f.rate)],['Catch value',money(total)],
      ['Lifetime landings',weight(f.bank.tenths/10)],['Balance',money(f.bank.cash)]];
    $('receipt').innerHTML=rows.map(([name,value])=>'<div><span>'+name+'</span><b>'+value+'</b></div>').join('');
    $('saleInfo').textContent=note||(f.hold?'Sell your whole catch at the current price.':'Bring back shrimp to make a sale.');
    $('sell').disabled=!f.hold;
    $('sell').textContent=f.hold?'Sell catch · '+money(total):'Hold empty';
    $('repair').disabled=f.hull===100;
    $('repair').textContent=f.hull===100?'Hull sound · 100%':'Repair hull · Free at the quay';
  }
  $('sell').onclick=()=>{
    syncLedger();
    const sale=sellCatch(game);
    if(!sale)return;
    const saved=saveLedger();
    market((sale.goal?'£250 goal reached! ':'')+'Sold '+weight(sale.kg)+' for '+money(sale.paid)+'. '+(saved?'Earnings saved on this device.':'Storage unavailable. Earnings last for this session.'));
    redraw();
  };
  $('repair').onclick=()=>{if(repairHull(game)){market('Hull repaired. Full engine power restored.');redraw()}};
  $('book').onclick=$('fieldGuide').onclick=()=>dialog('guide');
  $('homePort').onclick=()=>selectRoute(islands.length);
  $('leave').onclick=$('guideDone').onclick=()=>dialog('');
  function workGear(){
    simulate();
    if(game.fish.wreck)return;
    if(game.mooring?.t===1)return dialog('market');
    if(gearAction(game,islands)){
      release();
      message.classList.remove('on');
      if(view.deck&&!reduceMotion.matches){view.deck=false;resetCamera()}
    }
    $('trawl').blur();redraw();
  }
  $('trawl').onclick=workGear;
  async function listen(){
    try{await audio.setEnabled(view.sound&&!document.hidden&&!view.dialog);}
    catch(e){view.sound=false;notify('Sound unavailable',e.message);}
    $('audio').innerHTML=icon(view.sound?'sound':'mute')+(view.sound?'Sound on':'Sound off');
  }
  function release(){
    for(const key in helm)helm[key]=false;
    document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
  }
  function dialog(which){
    simulate();
    if(game.fish.wreck&&which!=='loss')return;
    weatherMenu(false);
    release();
    if(which && !view.dialog)lastFocus=document.activeElement;
    view.dialog=which;
    modal.hidden=!which;
    $('hud').inert=!!which;
    for(const name of ['chart','pause','guide','market','loss'])$(name+'Panel').hidden=which!==name;
    if(which==='chart'){
      showBanks=game.target<0||game.target>=islands.length;
      showRoutes();
    }
    if(which==='market')market();
    if(which==='guide'){
      const f=game.fish;
      $('goal').textContent=(f.bank.cash>=firstGoal?'First goal reached. Keep fishing for a new personal best.':'Earn £250 by selling shrimp at South Quay.')+' You have earned '+money(f.bank.cash)+' from '+f.bank.landings+' sales. Sales are saved locally. Unsold shrimp stay with this voyage.';
    }
    if(which==='loss'){
      const w=game.fish.wreck;
      $('reason').textContent=w.reason;
      $('lost').textContent='Your crew was rescued. You lost '+weight(w.loss)+' of shrimp. Your '+money(game.fish.bank.cash)+' in earnings is safe. A repaired boat awaits you at the pier.';
    }
    if(which==='pause'){
      confirmReset=false;
      $('graphics').textContent=canvas.dataset.renderer+' · '+canvas.width+' × '+canvas.height;
      $('restart').textContent='Start over';
      $('switch').innerHTML=icon('camera')+(view.deck?'Chase view':'Deck view');
      $('light').innerHTML=icon('clear')+(view.dusk?'Switch to daylight':'Switch to dusk')+' · L';
      $('full').innerHTML=icon('expand')+(document.fullscreenElement?'Exit full':'Fullscreen');
    }
    if(which){
      $(which+'Panel').scrollTop=0;
      $(which+'Panel').querySelector('.close, #rescue').focus({preventScroll:true});
    }
    else lastFocus?.blur();
    listen();redraw();
  }
  function weatherMenu(open){
    wx.hidden=!open;
    $('weather').setAttribute('aria-expanded',String(open));
    for(const el of wx.children)el.setAttribute('aria-pressed',String(el.dataset.key===game.weather));
  }
  for(const key of ['auto',...Object.keys(conditions)]){
    const button=document.createElement('button');
    button.className='item';button.dataset.key=key;button.setAttribute('role','menuitemradio');
    button.innerHTML=icon(key)+(key==='auto'?'Automatic':conditions[key].name);
    button.onclick=()=>{
      changeWeather(game,key,shot);
      weatherMenu(false);redraw();
      notify(key==='auto'?'Automatic weather':conditions[key].name,key==='auto'?'Conditions will change as you sail':'Select Automatic to resume the weather cycle',2.6);
    };
    wx.append(button);
  }
  function resetCamera(){Object.assign(view,defaults);redraw();}
  function changeCamera(){view.deck=!view.deck;resetCamera();if(view.dialog)dialog('');}
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
    }catch(e){notify('Fullscreen unavailable',e.message);}
    $('full').innerHTML=icon('expand')+(document.fullscreenElement?'Exit full':'Fullscreen');
  }
  $('mini').onclick=$('course').onclick=$('toggleChart').onclick=$('showChart').onclick=()=>dialog('chart');
  $('large').onclick=e=>selectRoute(large.pick(e));
  $('expand').innerHTML=icon('expand');
  $('toggleChart').innerHTML=icon('chart')+'Chart';
  $('weather').onclick=()=>weatherMenu(wx.hidden);
  $('pause').innerHTML=icon('pause');
  $('pause').onclick=()=>dialog('pause');
  $('switch').onclick=$('look').onclick=changeCamera;
  $('audio').onclick=()=>{view.sound=!view.sound;listen()};
  $('light').onclick=()=>{
    view.dusk=!view.dusk;
    if(view.dialog)dialog('');
    redraw();
  };
  $('full').hidden=!document.fullscreenEnabled;
  $('full').onclick=fullscreen;
  $('resume').onclick=()=>dialog('');
  function fresh(rescue){
    const state=newTrip(game.fish.bank);
    if(rescue){
      Object.assign(state,{x:harbour.x,z:harbour.z,yaw:0});
      toggleMooring(state);
      haulAlongside(state,20);
      state.notices=[['Safe at South Quay','Cast off to start another trip']];
    }
    Object.assign(game,state);
    $('work').hidden=false;previousPing=-1;
    camera.roll=camera.winch=camera.close=camera.pitchHull=0;
    view.deck=false;resetCamera();camera.follow=game.yaw;
    message.classList.remove('on');dialog('');
  }
  $('rescue').onclick=()=>fresh(true);
  $('restart').onclick=()=>{
    if(!confirmReset){confirmReset=true;$('restart').textContent='Discard unsold catch and restart';return}
    fresh(false);
  };
  $('instructions').textContent=(touch?'Use the arrows to steer and set the throttle. Tap the square to stop.':'W / S set throttle. A / D steer. Space brakes. C switches views. M opens the chart.')+' Earn £250 selling shrimp. '+(touch?'Tap Set trawl to begin.':'T sets or hauls the net. H marks the harbour. E moors. T opens the market when moored.');
  for(const btn of modal.querySelectorAll('.close')){
    btn.innerHTML=icon('close');btn.onclick=()=>dialog('');
  }
  modal.onclick=e=>{if(e.target===modal&&view.dialog!=='loss')dialog('')};
  function brake(){game.throttle=0;game.brake=true;redraw();}
  $('stop').onclick=brake;
  function moor(){
    simulate();release();
    toggleMooring(game);
    $('dock').blur();redraw();
  }
  $('dock').onclick=moor;
  for(const button of document.querySelectorAll('[data-drive]')){
    const key=button.dataset.drive;
    button.innerHTML=icon(key);
    button.onpointerdown=e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);simulate();
      button.classList.add('pressed');helm[key]=true;
      if(key==='stop')brake();
    };
    button.onpointerup=button.onlostpointercapture=button.onpointercancel=()=>{
      simulate();button.classList.remove('pressed');helm[key]=false;
    };
  }
  const keyMap={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'stop'};
  addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const code=e.code;
    if(game.fish.wreck)return;
    if(code==='KeyG'&&!e.repeat){dialog(view.dialog==='guide'?'':'guide');return;}
    if(code==='Escape'||code==='KeyP'){
      if(e.repeat)return;
      if(!wx.hidden)weatherMenu(false);
      else dialog(view.dialog?'':'pause');
      return;
    }
    if(code==='KeyM'&&!e.repeat){dialog(view.dialog==='chart'?'':'chart');return;}
    if(view.dialog)return;
    if(keyMap[code]){
      if(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&code==='Space')return;
      e.preventDefault();
      if(e.repeat)return;
      simulate();helm[keyMap[code]]=true;
      if(code==='Space')brake();
    }else if(!e.repeat){
      if(code==='KeyE')moor();
      if(code==='KeyT'&&!$('trawl').disabled)workGear();
      if(code==='KeyH')selectRoute(islands.length);
      if(code==='KeyL')$('light').click();
      if(code==='KeyC')changeCamera();
      if(code==='KeyR')resetCamera();
      if(code==='KeyF')fullscreen();
      if(code==='KeyV')weatherMenu(wx.hidden);
      if(code==='KeyB')$('audio').click();
    }
  });
  addEventListener('keyup',e=>{
    if(keyMap[e.code]){simulate();helm[keyMap[e.code]]=false;}
  });
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{release();listen()});
  addEventListener('pointerdown',e=>{
    if(!e.target.closest('#forecast,#weather'))weatherMenu(false);
  });
  const touches=new Map();
  function spread(){
    const [a,b]=touches.values();
    return Math.max(4,Math.hypot(a.x-b.x,a.y-b.y));
  }
  function zoom(delta){view.zoom=clamp(view.zoom*delta,0.68,view.deck?2:1.28);redraw();}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  canvas.onpointermove=e=>{
    const point=touches.get(e.pointerId);
    if(!point)return;
    const old=touches.size===2?spread():0;
    const dx=e.clientX-point.x,dy=e.clientY-point.y;
    point.x=e.clientX;point.y=e.clientY;
    if(old)zoom(spread()/old);
    else{
      const factor=2.75/Math.max(innerWidth,innerHeight*0.65);
      view.orbit-=dx*factor;
      if(view.deck)view.orbit=clamp(view.orbit,-1.11,1.45);
      view.pitch=clamp(view.pitch+dy*factor,view.deck?-0.65:-0.69,view.deck?0.48:-0.04);
      redraw();
    }
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>touches.delete(e.pointerId);
  canvas.ondblclick=resetCamera;
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-220,220)*0.0013));},{passive:false});
  $('hud').hidden=false;
  if(!shot&&!game.fish.bank.landings)notify('Earn £250 at South Quay',touch?'Tap Set trawl to start fishing · Guide for tips':'Press T to set the trawl · G opens the guide',7);
  return {update};
}
