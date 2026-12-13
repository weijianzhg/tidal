// Tips follow the vessel rather than a fixed tutorial sequence. Players
// can pick another bank, tow again or head to port at any time.
function coach(s,dock,touch){
  const f=s.fish,phase=f.phase;
  const dest=destinations[s.target],home=dest===harbour;
  const steer=touch?'Steer with the left arrows':'Steer with A / D';
  const stop=touch?'Tap the square':'Press Space';
  if(s.mooring){
    if(s.mooring.t<1)return [3,'Securing the lines','Wait for the boat to settle alongside.'];
    if(f.hold)return [4,'Sell your shrimp','Open the harbour office to sell '+weight(f.hold)+' for '+money(catchValue(f))+'.'];
    if(f.bank.fuel<5)return [0,'Refuel before sailing','Buy diesel in the harbour office.'];
    return [1,'Ready to sail','Cast off and '+(Math.cos(s.yaw)<0?'reverse away from the pier.':'head out towards South Bank.')];
  }
  if(phase==='haul'||phase==='empty')return [2,phase==='haul'?'Hauling the net':'Sorting the catch','The crew will stow the gear and stop the boat.'];
  if(!f.bank.fuel)return [0,'Out of fuel','A free tow takes you and your catch back to South Quay.'];
  if(phase==='setting')return [2,'Lowering the trawl','The engine sets a steady towing speed for you.'];
  if(phase==='tow'){
    if(s.speed*knots<1.4||s.speed*knots>3.65)return [2,'Aim for 2–3 kn',touch?'Use the throttle arrows on the right.':'Adjust the throttle with W / S.'];
    if(f.net>=5||f.haulTime>35&&f.net>=.05)return [2,'Bring in the catch','Haul now or keep towing for a bigger catch.'];
    if(f.haulTime>30&&f.net<.05)return [2,'Try another strip','The net is empty. Haul and check another patch of sand.'];
    return [2,'Keep a steady tow','Check your net after 30 seconds. Watch for a strong signal.'];
  }
  if(s.departing&&!f.hold)return [1,'Leave the pier',Math.cos(s.yaw)<0?
    (touch?'Reverse with the down arrow.':'Hold S to reverse clear of the pier.'):(touch?'Use the up arrow to sail out.':'Hold W to sail out to South Bank.')];
  if(dock==='Moor')return [3,'Tie up at the pier','Moor here to reach the harbour office.'];
  if(dock==='Slow below 4 kn')return [3,'Slow down',stop+' to brake below 4 kn.'];
  if(dock==='Approach the pier')return [3,'Come alongside','Get within 12 m of the pier at less than 4 kn.'];
  if(home){
    const turn=wrapped(bearing(s,harbour)-s.yaw);
    const back=Math.abs(turn)>2.85&&Math.abs(s.x-harbour.x)<4;
    const how=back?(touch?'Hold the down arrow to reverse.':'Hold S to reverse straight back.'):
      Math.abs(turn)>.13?'Turn '+(turn>0?'right':'left')+' towards the pier.':'Keep the pier ahead of you.';
    return [3,'Return to South Quay',how+' '+stop+' to brake.'];
  }
  if(islands.includes(dest))return [0,'Explore the islands','Choose a fishing ground on the chart when you’re ready.'];
  if(f.hold>=holdLimit)return [3,'Hold full','Choose South Quay on the chart to sell the catch.'];
  const bank=dest?.kind==='ground'?dest:grounds[0];
  const onBank=grounds.some(g=>((s.x-g.x)/g.rx)**2+((s.z-g.z)/g.rz)**2<=1.12);
  if(!onBank||dest&&distanceTo(s,bank)>bank.rz*1.05){
    return [1,'Find soft ground',dest?steer+' towards '+bank.name+'. Look for the dashed outline.':'Choose a fishing ground on the chart.'];
  }
  if(s.speed*knots>6||s.speed<-.3)return [1,'Slow to set the net',stop+' to stop over the bank.'];
  return [1,'Ready to fish','You’re over '+f.bed.toLowerCase()+'. Lower the net to start a slow tow.'];
}

function instruments($,touch){
  const trace=$('echo').getContext('2d');
  let previousPing=-1;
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

  const textAt=(id,value)=>{
    if($(id).textContent!==value)$(id).textContent=value;
  };
  const setAction=(id,key,label)=>{
    const btn=$(id);
    if(btn.dataset.label===label)return;
    btn.dataset.label=label;
    btn.innerHTML=(!touch&&key?'<kbd>'+key+'</kbd>':'')+label;
  };
  return function updateInstruments(){
    const f=game.fish,w=f.wreck,run=game.passage,working=game.mode==='fishing'&&!run;
    const dock=dockState(game),atPier=game.mooring?.t===1;
    const ready=f.phase==='stowed',towing=f.phase==='tow',dry=!f.bank.fuel;
    const stranded=working&&dry&&ready&&!game.mooring;
    $('operations').hidden=!!w||!working&&!dock&&!run;
    $('mission').hidden=!run&&(!working||!game.guided&&!stranded);
    $('tips').hidden=!working||game.guided||stranded;
    $('tow').hidden=!stranded;
    if(run){
      const left=Math.max(0,Math.ceil(run.limit-(run.finish||game.elapsed)));
      const distance=distanceTo(game,harbour);
      const fast=Math.abs(game.speed)*knots>12;
      const risk=f.peril>.07||distance>80&&Math.abs(Math.sin(game.yaw+.59))>.64;
      textAt('stage','Storm run · '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
      $('stage').classList.toggle('urgent',left<=20);
      $('hideHints').hidden=true;
      textAt('objective',game.mooring?'Securing lines':'Land '+f.hold+' kg at South Quay');
      let hint=innerWidth<=720?'Follow the gold route on the map.':'Keep the gold marker centred.';
      if(game.mooring)hint='Catch aboard. Hold tight.';
      else if(dock==='Moor')hint=touch?'Tap Moor to finish.':'Press E to moor.';
      else if(dock==='Slow below 4 kn')hint=touch?'Ease back below 4 kn.':'Ease back with S to under 4 kn.';
      else if(distance<65)hint='Get within 12 m of the pier below 4 kn.';
      else if(risk)hint=innerWidth<=720?'Roll risk! Slow down and turn towards the quay.':'Roll risk! Slow down and steer near 146°.';
      else if(fast)hint='Ease off to 8–11 kn before the next wave.';
      else if(game.speed<3.9)hint=touch?'Raise the throttle to reach 8–11 kn.':'Hold W for 8–11 kn. Steer with A/D.';
      else if(game.sky.gust>.37)hint='Gust! Watch for southeast drift.';
      $('advice').classList.toggle('urgent',distance>=65&&(fast||risk));
      textAt('advice',hint);
    }else if(!$('mission').hidden){
      $('stage').classList.remove('urgent');
      $('advice').classList.remove('urgent');
      const [step,title,detail]=coach(game,dock,touch);
      textAt('stage',step?'Step '+step+' of 4':'Fishing');
      textAt('objective',title);textAt('advice',detail);
      $('hideHints').hidden=stranded;
    }
    const braking=dock==='Slow below 4 kn';
    const canDock=dock==='Moor'||dock==='Cast off'&&!dry||braking;
    $('dock').hidden=!dock||working&&atPier&&dry;
    $('dock').disabled=!canDock;
    setAction('dock',braking?'Space':canDock?'E':'',braking?'Brake':dock);
    const label=atPier?'Harbour office':ready?(f.hold>=holdLimit?'Mark harbour':'Set trawl'):towing?'Haul net':f.phase==='setting'?'Setting net…':f.phase==='haul'?'Hauling…':'Unloading…';
    const headingHome=game.guided&&game.target===islands.length&&ready;
    const leaving=game.departing&&!f.hold;
    $('trawl').hidden=!working||stranded||!!dock&&!atPier||headingHome&&!atPier;
    $('tasks').hidden=run?!dock:game.guided&&(headingHome&&!dock||leaving)&&!stranded;
    $('trawl').disabled=!!w||!ready&&!towing;
    setAction('trawl',ready||towing?'T':'',label);
    $('ledger').hidden=!working||!!w;
    $('catchLine').hidden=!working||!!w||atPier||!f.hold&&!towing;
    $('sounder').hidden=!working||!!w||!!dock||!towing&&(game.guided||!ready);
    if(working&&!w){
      const b=f.bank;
      textAt('balance',money(b.cash));
      textAt('litres',b.fuel>0&&b.fuel<.1?'<0.1 L':b.fuel.toFixed(1)+' L');
      $('fuel').classList.toggle('low',b.fuel<6);
      $('integrity').hidden=f.hull===100;
      textAt('integrity','Hull '+f.hull+'%');
      textAt('cargo','Hold '+weight(f.hold));
      $('cargo').hidden=!f.hold;
      textAt('netWeight',ready?money(catchValue(f)):'Net '+weight(f.net));
      textAt('sensor',towing?Math.floor(f.haulTime)+' s':'Sounder');
      if(!$('sounder').hidden)drawSounder(f);
    }
    const alert=!working||w||game.mooring||stranded?'':f.peril>.1&&game.sky.gale>.5?
      'Roll risk · Slow down and steer 326° or 146°':f.peril>.1?'Roll risk · Haul, slow down and steer 326° or 146°':
      f.hull<=40?'Hull damaged · Repair at South Quay':
      f.bank.fuel<6?'Low fuel · Refuel at South Quay':
      game.weather==='auto'&&game.cycle===1&&game.forecast<16?'Squall in '+Math.ceil(game.forecast)+' s · Watch for waves from the side':'';
    $('warning').hidden=!alert;textAt('warning',alert);
    const dest=destinations[game.target];
    const onGround=dest?.kind==='ground'&&((game.x-dest.x)/dest.rx)**2+((game.z-dest.z)/dest.rz)**2<=1.12;
    $('course').hidden=!dest||!!game.mooring||!!w||onGround&&towing;
    $('compass').hidden=$('course').hidden||onGround;
    if(dest){
      textAt('place',dest.name);
      const course=bearing(game,dest),turn=wrapped(course-game.yaw);
      const direction=Math.abs(turn)<.1?'Ahead':(turn>0?'↱ ':'↰ ')+Math.round(Math.abs(turn)*180/Math.PI)+'°';
      const metres=run&&dock?pierGap(game.x,game.z):toCoast(game,dest);
      textAt('distance',run&&dock?Math.max(0,Math.ceil(metres))+' m to pier':
        Math.max(0,Math.ceil(metres))+' m · '+(innerWidth<=720?direction:headingText(course)));
    }
    textAt('speed',(Math.abs(game.speed)*knots).toFixed(1));
    const fraction=game.throttle;
    textAt('gear',game.mooring?(atPier?'Moored':'Mooring'):working&&dry?'No fuel':fraction<0?'Reverse':'Throttle');
    $('bar').style.background=fraction<0?'var(--gold)':'var(--aqua)';
    const level=Math.round(Math.abs(fraction)*100)+'%';
    textAt('throttle',game.mooring?'':level);
    $('bar').style.width=level;
    if(!working&&Math.abs(game.speed)>.3)game.startedDriving??=game.elapsed;
    $('guide').hidden=!!run||working||game.elapsed-game.startedDriving>10;
  };
}
