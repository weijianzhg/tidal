function setupGame(redraw){
  const $=id=>document.getElementById(id);
  const shapes={
    clear:'<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    overcast:'<path d="M7 18a5 5 0 0 1-.8-9.94A6.5 6.5 0 0 1 18.6 10 4 4 0 1 1 18 18Z"/>',
    storm:'<path d="M6 15a5 5 0 0 1 0-9 6 6 0 0 1 11 1 4.2 4.2 0 0 1 1 8M13 10l-4 6h5l-3 6"/>',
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
    minus:'<path d="M5 12h14"/>',
    book:'<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>',
    wallet:'<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 9V5l14-3v4m4 5h-6v4h6"/>',
    tips:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
    tick:'<path d="m4 12 5 5L20 6"/>'
  };
  const icon=(id,cls='')=>'<svg class="'+cls+'" viewBox="0 0 24 24" aria-hidden="true">'+shapes[id]+'</svg>';
  const mini=makeChart($('map')),large=makeChart($('large'),true);
  const compass=$('compass').getContext('2d');
  compass.scale(2.5,2.5);
  const rain=$('rain').getContext('2d');
  const drops=Array.from({length:1080},()=>[Math.random(),Math.random(),0.57+Math.random()*.72]);
  let rainClock=0,rainDrift=0;
  const touch=matchMedia('(pointer:coarse)').matches;
  const modal=$('modal');
  const wx=$('forecast');
  const message=$('message');
  let until=-1, previousWeather='',confirmReset=false, showBanks=false,previousMode='';
  function notify(title,sub,seconds=3.8){
    message.querySelector('b').textContent=title;
    message.querySelector('small').textContent=sub;
    message.hidden=false;
    until=game.elapsed+seconds;
  }
  function drawRain(){
    const el=rain.canvas, strength=game.sky.rain;
    if(strength<0.015){el.hidden=true;return}
    el.hidden=false;
    const w=innerWidth,h=innerHeight;
    if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
    rain.clearRect(0,0,w,h);
    // Project the wind relative to the moving camera. Integrate lateral
    // travel so drops don't teleport when the boat turns or a gust hits.
    const {gale,gust}=game.sky;
    const dx=frameData[8],dz=frameData[10];
    const apparent=(.556*dx+.831*dz)*game.sky.wind-game.speed*(Math.sin(game.yaw)*dx-Math.cos(game.yaw)*dz)*1.94;
    const wind=clamp(apparent*.028,-1.6,1.6);
    const t=game.time, reduced=reduceMotion.matches;
    const dt=clamp(t-rainClock,0,.25);
    rainClock=t;
    if(!reduced)rainDrift+=dt*wind*1.29*h/w;
    const count=460+Math.floor(440*gale+180*gust);
    const opacity=strength*(view.deck ? .77 : 1)*(reduced ? .4 : 1);
    for(let i=0;i<4;i++){
      rain.beginPath();
      for(let j=i;j<count;j+=4){
        const [x,y,r]=drops[j];
        const u=((x+rainDrift*r)%1+1)%1*(w+90)-45;
        const v=((y+(reduced?0:t*r*1.29))%1)*(h+42)-21;
        const length=(6+i*3)*r*(1+.37*gale+.27*gust);
        rain.moveTo(u,v);rain.lineTo(u+length*(wind+.08*(r-1)),v+length);
      }
      rain.lineWidth=.55+i*.24;
      rain.strokeStyle='rgba(219,241,255,'+opacity*(.21-i*.036+frameData[23]*.14)+')';
      rain.stroke();
    }
  }

  const updateInstruments=instruments($,touch);
  function update(){
    const modeKey=game.passage?'passage':game.mode;
    if(previousMode!==modeKey){
      previousMode=modeKey;
      $('weather').disabled=$('modes').hidden=!!game.passage;
      $('endRun').hidden=!game.passage;
      previousWeather='';
      for(const mode of ['cruise','fishing'])$(mode).setAttribute('aria-pressed',String(mode===game.mode));
    }
    updateInstruments();
    const key=condition(game),wind=Math.round(game.sky.wind);
    if(previousWeather!==key+wind){
      $('weather').innerHTML=icon(key)+'<span>'+weatherOptions[key].name+' · '+wind+' kn</span>'+icon('down','down');
      $('weather').title=weatherOptions[key].name+' · '+wind+' kn wind'+(game.passage?'':' (V)');
      $('weather').setAttribute('aria-label',game.passage?$('weather').title:'Change weather');
      previousWeather=key+wind;
    }
    if(game.notices.length)notify(...game.notices.shift());
    if(game.elapsed>until||game.fish.wreck)message.hidden=true;
    mini.draw(game,game.mode==='fishing'&&!game.passage);
    if(!$('compass').hidden)drawCompass(compass,game);
    drawRain();
    if((game.passage?.result||game.fish.wreck?.time>4.1)&&!view.dialog)dialog('loss');
  }
  function selectRoute(i){
    if(i<0||game.passage&&i!==islands.length)return;
    game.target=i;
    message.hidden=true;dialog('');
  }
  function showRoutes(){
    $('progress').textContent=game.passage?'Storm run · South Quay':'Chart · '+game.visited.size+' of 5 islands visited';
    $('chartTabs').hidden=!!game.passage||game.mode==='cruise';
    $('clearRoute').hidden=!!game.passage||game.target<0;
    large.draw(game,showBanks);
    $('banks').setAttribute('aria-pressed',String(showBanks));
    $('isles').setAttribute('aria-pressed',String(!showBanks));
    const choices=game.passage?[harbour]:[harbour,...(showBanks?grounds:islands)];
    $('routes').replaceChildren(...choices.map(isle=>{
      const i=destinations.indexOf(isle);
      const button=document.createElement('button');
      button.className='row';
      button.setAttribute('aria-pressed',String(i===game.target));
      const symbol=isle.kind==='ground'?String.fromCharCode(65+grounds.indexOf(isle)):isle===harbour?'⚓':game.visited.has(i)?icon('tick'):'0'+(i+1);
      button.innerHTML='<em>'+symbol+'</em><span><strong>'+isle.name+'</strong><small>'+
        Math.ceil(toCoast(game,isle))+' m · '+headingText(bearing(game,isle))+'</small></span>';
      button.onclick=()=>selectRoute(i);
      return button;
    }));
  }
  $('banks').onclick=()=>{showBanks=true;showRoutes()};
  $('isles').onclick=()=>{showBanks=false;showRoutes()};
  $('clearRoute').onclick=()=>{game.target=-1;dialog('')};

  function market(note=''){
    const f=game.fish,b=f.bank,atPier=game.mooring?.t===1;
    $('office').textContent=atPier?'Harbour office':'Boat & funds';
    const rows=[['Available cash',money(b.cash)],['Hold',weight(f.hold)+' / '+holdLimit+' kg'],
      ['Shrimp price',money(f.rate)+'/kg']];
    if(f.hold&&!atPier)rows.push(['Catch value',money(catchValue(f))]);
    if(f.hull<100)rows.push(['Hull condition',f.hull+'%']);
    $('receipt').innerHTML=rows.map(([name,value])=>'<div class="line"><span>'+name+'</span><b>'+value+'</b></div>').join('');
    $('saleInfo').hidden=!note;
    $('saleInfo').textContent=note;
    $('sell').hidden=!atPier||!f.hold;
    $('sell').textContent='Sell catch for '+money(catchValue(f));
    $('repair').hidden=!atPier||f.hull===100;
    $('repair').textContent='Repair hull · Free';
    $('homePort').hidden=!!game.mooring;
    $('tank').textContent=b.fuel.toFixed(1)+' / '+tankSize+' L';
    $('gauge').firstElementChild.style.width=b.fuel/tankSize*100+'%';
    $('dieselInfo').textContent=money(dieselPrice)+'/L at South Quay. '+(!atPier?'Moor to buy fuel, sell shrimp or repair the hull.':b.fuel>39.99?'Tank full.':'Buy a little or top up the tank.');
    const top=fuelQuote(b),small=fuelQuote(b,5);
    $('purchases').hidden=!atPier||!top;
    $('reserve').hidden=!atPier||b.fuel>=1||b.cash>=dieselPrice||f.hold>0;
    $('reserve').textContent='Emergency diesel · Free to 4 L';
    if(top){
      $('smallFill').hidden=small.cost>=top.cost;
      $('smallFill').innerHTML='Add 5 L<small>'+money(small.cost)+'</small>';
      $('fill').innerHTML=(top.litres+b.fuel>=tankSize-.0001?'Fill tank':'Add '+top.litres.toFixed(2)+' L')+'<small>'+money(top.cost)+'</small>';
    }
    $('goal').innerHTML='<b>'+(b.sales>=firstGoal?'Sales goal reached':'Sales goal · '+money(b.sales)+' / £250')+
      '</b>'+weight(b.tenths/10)+' sold across '+b.landings+(b.landings===1?' landing.':' landings.')+
      (storageOK?' Cash and fuel save locally.':' Storage unavailable. Progress lasts for this session.');
  }
  refreshMarket=()=>market();
  function transact(action){
    syncLedger();
    const result=action();
    if(!result){market('The balance or tank has changed. Check the new totals.');return}
    saveLedger();market(result);redraw();
  }
  $('sell').onclick=()=>transact(()=>{
    const sale=sellCatch(game);
    if(!sale)return;
    const first=game.fish.bank.landings===1;
    if(first)setTips(false);
    return (sale.goal?'£250 goal reached! ':first?'First trip complete! ':'')+'Sold '+weight(sale.kg)+' for '+money(sale.paid)+'.'+
      (first?' Pick any bank for your next trip. Select Tips for guidance.':'');
  });
  function refuel(litres){
    transact(()=>{
      const order=buyFuel(game,litres);
      if(order)return 'Added '+order.litres.toFixed(2)+' L for '+money(order.cost)+'.';
    });
  }
  $('fill').onclick=()=>refuel(tankSize);
  $('smallFill').onclick=()=>refuel(5);
  $('reserve').onclick=()=>transact(()=>reserveFuel(game)&&'Emergency diesel aboard. You can sail again.');
  $('repair').onclick=()=>{if(repairHull(game)){market('Hull repaired. Full engine power restored.');redraw()}};
  $('tow').onclick=()=>{
    if(towToPort(game)){
      camera.follow=game.yaw;
      resetCamera();dialog('market');
      market('Towed to South Quay. Buy diesel before casting off.');
    }
  };
  $('ledger').onclick=$('accounts').onclick=()=>dialog('market');
  $('fieldGuide').onclick=()=>dialog('guide');
  $('homePort').onclick=()=>selectRoute(islands.length);
  $('leave').onclick=$('guideDone').onclick=()=>dialog('');
  function workGear(){
    simulate();
    if(game.passage||game.fish.wreck)return;
    if(game.mode==='cruise'){changeMode('fishing');return}
    if(game.mooring?.t===1)return dialog('market');
    if(game.fish.hold>=holdLimit&&game.fish.phase==='stowed')return selectRoute(islands.length);
    if(gearAction(game,islands)){
      release();message.hidden=true;
      if(view.deck&&!reduceMotion.matches){view.deck=false;resetCamera()}
    }
    $('trawl').blur();redraw();
  }
  $('trawl').onclick=workGear;
  function setTips(enable){
    game.guided=enable;
    if(enable&&!game.mooring&&game.fish.phase==='stowed'){
      if(game.fish.hold)game.target=islands.length;
      else if(game.target<0)game.target=islands.length+1;
    }
    try{localStorage.setItem('tidal.south-quay.guided',String(enable))}catch{}
    redraw();
  }
  $('hideHints').innerHTML=icon('minus');
  $('hideHints').onclick=()=>setTips(false);
  $('tips').onclick=()=>setTips(true);
  $('toggleHints').onclick=()=>{setTips(!game.guided);dialog('')};
  function resetView(){
    release();message.hidden=true;weatherMenu(false);
    game.notices.length=0;
    camera.roll=camera.winch=camera.close=camera.pitchHull=0;
    camera.follow=game.yaw;view.deck=false;
    Object.assign(view,defaults);
    clock=0;redraw();
  }
  let pausedTrip;
  function stormRun(){
    simulate();
    if(!game.passage){
      if(game.fish.wreck)return;
      saveConsumption(true);
      pausedTrip=game;
    }
    game=newStormRun();
    resetView();dialog('');
  }
  function returnTrip(){
    game=pausedTrip;
    pausedTrip=null;
    resetView();dialog('');
  }
  $('endRun').innerHTML=icon('close')+'Leave run';
  $('endRun').onclick=$('returnTrip').onclick=returnTrip;
  function changeMode(mode){
    if(game.passage||mode===game.mode||game.fish.wreck)return;
    simulate();
    if(game.fish.wreck)return;
    saveConsumption(true);
    if(mode==='fishing'&&!fishingTrip){
      lastBank=readLedger();
      fishingTrip=newTrip(lastBank);
      let guided=!lastBank.landings;
      try{
        const preference=localStorage.getItem('tidal.south-quay.guided');
        if(preference!=null)guided=preference==='true';
      }catch{}
      fishingTrip.guided=guided;
      if(!guided)fishingTrip.target=-1;
      if(!lastBank.fuel)towToPort(fishingTrip);
    }
    game=mode==='cruise'?cruise:fishingTrip;
    resetView();
  }
  $('fishing').onclick=()=>changeMode('fishing');
  $('cruise').onclick=()=>changeMode('cruise');
  async function listen(){
    try{await audio.setEnabled(view.sound&&!document.hidden&&!view.dialog);}
    catch(e){view.sound=false;notify('Sound unavailable',e.message);}
    $('audio').innerHTML=icon(view.sound?'sound':'mute')+'Sound<span>'+(view.sound?'On':'Off')+'</span>';
  }
  function release(){
    for(const key in helm)helm[key]=false;
    document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
  }

  function menu(){
    const working=game.mode==='fishing';
    confirmReset=false;
    $('voyageTitle').textContent=game.passage?'Storm run':working?'Shrimp fishing':'Free cruise';
    $('instructions').textContent=game.passage?'Bring 28 kg of shrimp back to South Quay before time runs out. Steer around 146° in heavy seas. Slow below 4 kn and moor within 12 m of the pier. Your regular trip is paused.':working?'Sell shrimp at South Quay. Cruise pauses this trip. Closing the game discards unsold shrimp.':
      'Take the boat anywhere, with no fuel costs or damage. Choose Fishing when you’re ready for a working trip.';
    $('graphics').textContent=canvas.dataset.renderer+' · '+canvas.width+' × '+canvas.height;
    $('restart').textContent=game.passage?'Restart storm run':working?'Restart fishing trip':'Restart cruise';
    $('switch').innerHTML=icon('camera')+'Camera<span>'+(view.deck?'Deck':'Chase')+'</span>';
    $('light').innerHTML=icon('clear')+'Lighting<span>'+(view.dusk?'Dusk':'Daylight')+'</span>';
    $('full').innerHTML=icon('expand')+(document.fullscreenElement?'Exit fullscreen':'Fullscreen');
    $('fieldGuide').innerHTML=icon('book')+'Fishing guide<kbd>G</kbd>';
    $('fieldGuide').hidden=!!game.passage;
    $('accounts').hidden=$('toggleHints').hidden=!working||!!game.passage;
    $('accounts').innerHTML=icon('wallet')+'Boat & funds<span>'+money(game.fish.bank.cash)+'</span>';
    $('toggleHints').innerHTML=icon('tips')+'Fishing tips<span>'+(game.guided?'On':'Off')+'</span>';
    const keys=[['W / S','Throttle and reverse'],['A / D','Steer'],['Space','Brake'],['M / H','Chart / mark harbour'],['E','Moor or cast off'],
      ['T',working?'Set trawl, haul or open office':'Switch to Fishing'],['C / R','Camera / reset view'],game.passage?['L','Lighting']:['V / L','Weather / lighting'],['B','Sound']];
    $('controls').innerHTML=keys.filter(([key])=>!game.passage||key!=='T').map(([key,label])=>'<div class="line">'+label+'<kbd>'+key+'</kbd></div>').join('');
  }
  function dialog(which){
    simulate();
    if((game.fish.wreck||game.passage?.result)&&which!=='loss')return;
    if(which)saveConsumption(true);
    weatherMenu(false);
    release();
    view.dialog=which;
    modal.hidden=!which;
    $('hud').hidden=!!which;
    for(const name of ['chart','pause','guide','market','loss'])$(name+'Panel').hidden=which!==name;
    if(which==='chart'){
      showBanks=!game.passage&&game.mode==='fishing'&&(game.target<0||game.target>=islands.length);
      showRoutes();
    }
    if(which==='market')market();
    if(which==='guide'&&!$('guidePanel').querySelector('details[open]')){
      const topics=$('guidePanel').querySelectorAll('details');
      topics[game.fish.phase==='tow'?1:game.fish.hold?3:0].open=true;
    }
    if(which==='loss'){
      const w=game.fish.wreck,run=game.passage;
      $('returnTrip').hidden=!run;
      $('rescue').textContent=run?'Try again':'Return to South Quay';
      $('report').textContent=run?'South Quay · Storm run':'South Quay · Rescue report';
      if(run){
        const landed=run.result==='landed';
        $('reason').textContent=landed?'Safely alongside':w?.reason||'Time’s up';
        $('lost').textContent=landed?
          weight(game.fish.hold)+' landed in '+run.finish.toFixed(1)+' seconds with '+game.fish.hull+'% hull remaining.':
          w?.reason==='Capsized'?'Try a steadier course near 146° and ease back to 8–11 kn in the gusts.':
          w?'Slow down before the pier. Get within 12 m and moor below 4 kn.':
          'The landing window closed. Aim for 8–11 kn on the way in and brake near the pier.';
      }else{
        $('reason').textContent=w.reason;
        $('lost').textContent='Your crew was rescued. You lost '+weight(w.loss)+' of shrimp. Your balance of '+money(game.fish.bank.cash)+' is safe. A repaired boat awaits at the pier.';
      }
    }
    if(which==='pause')menu();
    if(which){
      $(which+'Panel').scrollTop=0;
      $(which+'Panel').querySelector('.close, #rescue').focus({preventScroll:true});
    }else document.activeElement?.blur();
    listen();redraw();
  }
  function weatherMenu(open){
    if(game.passage||game.fish.wreck)open=false;
    wx.hidden=!open;
    $('weather').setAttribute('aria-expanded',String(open));
    if(!open)return;
    for(const el of wx.querySelectorAll('[data-key]'))el.setAttribute('aria-pressed',String(el.dataset.key===game.weather));
  }
  for(const key of ['auto',...Object.keys(weatherOptions)]){
    const button=document.createElement('button');
    button.className='item';button.dataset.key=key;
    button.innerHTML=icon(key)+(key==='auto'?'Automatic':weatherOptions[key].name);
    button.onclick=()=>{
      changeWeather(game,key,shot);
      weatherMenu(false);redraw();
      if(key==='storm')notify('Storm · Wind from 326°',game.mode==='cruise'?'Free cruise · No damage or fuel costs':'Aim for 8–11 kn. Avoid taking waves side-on.');
      else notify(key==='auto'?'Automatic weather':weatherOptions[key].name,key==='auto'?'Conditions will change as you sail':'Select Automatic to resume the weather cycle',2.6);
    };
    wx.append(button);
  }
  const launch=document.createElement('button');
  launch.id='stormRun';launch.className='item';
  launch.innerHTML=icon('right')+'<span>Storm run<small>Land 28 kg in 100 s<br>Your trip stays safe</small></span>';
  launch.onclick=stormRun;
  wx.append(launch);
  function resetCamera(){Object.assign(view,defaults);redraw();}
  function changeCamera(){view.deck=!view.deck;resetCamera();if(view.dialog)dialog('');}
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
    }catch(e){notify('Fullscreen unavailable',e.message);}
    $('full').innerHTML=icon('expand')+(document.fullscreenElement?'Exit full':'Fullscreen');
  }
  $('mini').onclick=$('course').onclick=$('toggleChart').onclick=()=>dialog('chart');
  $('large').onclick=e=>selectRoute(large.pick(e));
  $('expand').innerHTML=icon('expand');
  $('toggleChart').innerHTML=icon('chart')+'Nautical chart<kbd>M</kbd>';
  $('weather').onclick=()=>weatherMenu(wx.hidden);

  $('pause').onclick=()=>dialog('pause');
  $('switch').onclick=changeCamera;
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
    saveConsumption(true);
    if(game.mode==='fishing'){
      const state=newTrip(game.fish.bank);
      state.guided=game.guided;
      if(!state.guided)state.target=-1;
      if(rescue||!state.fish.bank.fuel){
        Object.assign(state,{x:harbour.x,z:harbour.z,yaw:0,target:-1});
        toggleMooring(state);
        haulAlongside(state,20);
      }
      game=fishingTrip=state;
    }else game=cruise=newCruise();
    resetView();dialog('');
  }
  $('rescue').onclick=()=>game.passage?stormRun():fresh(true);
  $('restart').onclick=()=>{
    if(game.passage)return stormRun();
    if(!confirmReset){
      confirmReset=true;
      $('restart').textContent=game.fish.hold||game.fish.net?'Discard unsold catch and restart':'Confirm restart';
      return;
    }
    fresh(false);
  };
  for(const btn of modal.querySelectorAll('.close')){
    btn.innerHTML=icon('close');btn.onclick=()=>dialog('');
  }
  modal.onclick=e=>{if(e.target===modal&&view.dialog!=='loss')dialog('')};
  function brake(){game.throttle=0;game.brake=true;redraw();}
  $('stop').onclick=brake;
  function moor(){
    simulate();release();
    toggleMooring(game);
    if(game.departing&&game.guided&&game.target<0)game.target=islands.length+1;
    $('dock').blur();redraw();
  }
  $('dock').onclick=()=>dockState(game)==='Slow below 4 kn'?brake():moor();
  // A pointer-activated button should never steal the next Space brake.
  $('hud').addEventListener('click',e=>{if(e.detail)e.target.closest('button')?.blur()});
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
    if(game.fish.wreck||game.passage?.result)return;
    if(!game.passage&&code==='KeyG'&&!e.repeat){dialog(view.dialog==='guide'?'':'guide');return;}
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
      if(code==='KeyT'&&(game.mode==='cruise'||!$('trawl').disabled))workGear();
      if(code==='KeyH')selectRoute(islands.length);
      if(code==='KeyL')$('light').click();
      if(code==='KeyC')changeCamera();
      if(code==='KeyR')resetCamera();
      if(code==='KeyF')fullscreen();
      if(code==='KeyV'&&!game.passage)weatherMenu(wx.hidden);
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
  return {update};
}
