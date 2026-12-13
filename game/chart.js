// North-up nautical chart. Both scales use the actual game coordinates.
function makeChart(canvas,large=false){
  const side=large?480:208, c=side/2;
  const px=large?2:2.5;
  const edge=c-(large?27:17);
  const factor=edge/chartSea.radius;
  const gold='#ffcf76',paper='#fbf7e9',aqua='#6de5cd';
  const land= document.createElement('canvas');
  land.width=canvas.width=side*px;land.height=canvas.height=side*px;
  const xOf=x=>c+x*factor, zOf=z=>c+(z-chartSea.centreZ)*factor;
  const g=land.getContext('2d');
  const rad=Math.PI/180;
  function circle(g,x,y,r,color,width=0){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);
    if(width){ g.strokeStyle=color;g.lineWidth=width;g.stroke(); }
    else { g.fillStyle=color;g.fill(); }
  }
  function line(g,x1,y1,x2,y2,color,width=1){
    g.strokeStyle=color;g.lineWidth=width;
    g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
  }
  g.scale(px,px);
  const deep=g.createRadialGradient(c,c,0,c,c,c);
  deep.addColorStop(0,'#163e49');deep.addColorStop(0.82,'#092634');deep.addColorStop(1,'#081c28');
  circle(g,c,c,c-1.5,deep);
  g.save();
  g.beginPath();g.arc(c,c,edge,0,2*Math.PI);g.clip();
  for(let j=-5;j<=5;j++){
    const p=c+j*100*factor;
    line(g,p,0,p,side,'#a1ded61d',0.65);
    line(g,0,p,side,p,'#a1ded61d',0.65);
  }
  for(let i=1;i<=2;i++){
    g.setLineDash([3,4]);circle(g,c,c,i*edge/3,'#a1ded631',0.65);g.setLineDash([]);
  }
  for(const isle of islands){
    const x=xOf(isle.x), y=zOf(isle.z);
    for(const [expand,tint,stroke] of [[34,'#26667247','#4e9caa49'],[17,'#36748460','#69b7b677'],[6,'#58a7a398','#7bbab699'],[0,'#99b294','#e1d9aa'],[-11,'#667f72','#aac4a379'],[-21,'#456959','#93b19f60']]){
      g.beginPath();
      for(let i=0;i<=156;i++){
        const a=2*Math.PI*i/156;
        const r=(shoreRadius(isle,a)+expand)*factor;
        g.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));
      }
      g.closePath();g.fillStyle=tint;g.fill();
      g.lineWidth=large?1:0.7;g.strokeStyle=stroke;g.stroke();
    }
  }
  for(const [offset,fill] of [[23,'#276772'],[10,'#58a7a3'],[0,'#99b294'],[-16,'#54766b'],[-47,'#38594f']]){
    g.beginPath();
    g.moveTo(0,side);
    for(let x=-630;x<=630;x+=3) g.lineTo(xOf(x),zOf(coastZ(x)-offset));
    g.lineTo(side,side);g.closePath();
    g.fillStyle=fill;g.fill();
    g.strokeStyle=offset===0?'#e1d9aa':'#a2cbba80';g.lineWidth=1;g.stroke();
  }
  line(g,xOf(mainland.x),zOf(mainland.z),xOf(mainland.x),zOf(mainland.z-pier.length),paper,large?3:1.5);
  g.restore();
  circle(g,c,c,c-2,'#ced8ceab',1.1);
  circle(g,c,c,edge,'#91beba66',0.9);
  for(let i=0;i<360;i+=5){
    if(i%90===0||i%90===5||i%90===85)continue;
    const major=i%15===0;
    const s=Math.sin(rad*i),t=Math.cos(rad*i),length=major?7:3.6;
    line(g,c+s*(edge+1),c+t*(edge+1),c+s*(edge+length),c+t*(edge+length),major?'#d8ece5a0':'#acded45f',0.9);
  }
  g.font=(large?'bold 14':'bold 10')+'px system-ui';g.textAlign='center';g.textBaseline='middle';
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2, r=(edge+c-2)/2;
    g.fillStyle=i===0?gold:'#e4eee4';
    g.fillText('NESW'[i],c+r*Math.sin(a),c-r*Math.cos(a)+0.5);
  }
  const ctx=canvas.getContext('2d');
  ctx.scale(px,px);
  let banksVisible=false;
  function draw(s,banks=s.mode==='fishing'){
    banksVisible=banks;
    const x=xOf(s.x),y=zOf(s.z);
    ctx.clearRect(0,0,side,side);
    ctx.drawImage(land,0,0,side,side);
    if(banks)for(const bank of grounds){
      ctx.beginPath();ctx.ellipse(xOf(bank.x),zOf(bank.z),bank.rx*factor,bank.rz*factor,0,0,Math.PI*2);
      ctx.fillStyle='#62e5cf35';ctx.fill();
      ctx.strokeStyle='#8cedd99a';ctx.lineWidth=large?1.35:.85;
      ctx.setLineDash(large?[4,3]:[2,2]);ctx.stroke();ctx.setLineDash([]);
    }
    const next=destinations[s.target];
    if(next){
      ctx.setLineDash(large?[4,4]:[2.5,2.8]);
      line(ctx,x,y,xOf(next.x),zOf(next.z),gold,large?2:1.4);
      ctx.setLineDash([]);
    }
    destinations.forEach((isle,i)=>{
      const a=xOf(isle.x),b=zOf(isle.z),selected=i===s.target,visited=s.visited.has(i);
      if(isle.kind==='ground'){
        if(!banks)return;
        const ink=selected?gold:aqua;
        circle(ctx,a,b,large?10:3,'#102a32');
        circle(ctx,a,b,large?10:3,ink,selected?2:1);
        if(large){
          ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle=ink;ctx.fillText(String.fromCharCode(65+i-islands.length-1),a,b);
        }
        return;
      }
      const r=large?11:5;
      if(selected){
        ctx.save();
        ctx.translate(a,b);ctx.rotate(Math.PI*0.25);
        ctx.fillStyle='#483416';ctx.fillRect(-r,-r,r*2,r*2);
        ctx.lineWidth=large?2.3:1.6;ctx.strokeStyle=gold;ctx.strokeRect(-r,-r,r*2,r*2);
        ctx.restore();
      }else circle(ctx,a,b,r,'#112d36');
      if(isle===harbour){
        ctx.save();ctx.translate(a,b);ctx.scale(r,r);
        const ink=selected?gold:aqua;
        circle(ctx,0,-.51,.18,ink,.14);
        line(ctx,0,-.35,0,.61,ink,.16);
        line(ctx,-.31,-.12,.31,-.12,ink,.14);
        ctx.beginPath();ctx.arc(0,-.04,.65,.23,Math.PI-.23);ctx.stroke();
        ctx.restore();
      }else if(visited){
        line(ctx,a-r*0.65,b,a-r*0.15,b+r*0.43,aqua,large?2:1.35);
        line(ctx,a-r*0.15,b+r*0.43,a+r*0.68,b-r*0.46,aqua,large?2:1.35);
      }else circle(ctx,a,b,large?4:2.7,selected?gold:paper);
      if(large){
        ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.strokeStyle='#0a212b';ctx.lineWidth=4;ctx.lineJoin='round';
        const labelY=b+(isle===harbour?26:-24);
        ctx.strokeText(isle.name,a,labelY);
        ctx.fillStyle=selected?gold:paper;ctx.fillText(isle.name,a,labelY);
      }
    });
    if(s.fish?.wire>0){
      const tow=s.fish.heading,len=factor*(5+22*s.fish.wire);
      line(ctx,x,y,x-len*Math.sin(tow),y+len*Math.cos(tow),'#ffc587',2);
    }
    ctx.save();ctx.translate(x,y);ctx.rotate(s.yaw);
    const r=large?14:8;
    ctx.scale(r,r);
    const slice=ctx.createLinearGradient(0,0,0,-4.8);
    slice.addColorStop(0,'#69faff85');slice.addColorStop(1,'#5be7ed00');
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,4.8,-2.07,-1.07);ctx.closePath();ctx.fillStyle=slice;ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-1.35);ctx.lineTo(0.83,0.96);ctx.lineTo(0,0.55);ctx.lineTo(-0.83,0.96);ctx.closePath();
    ctx.lineJoin='round';ctx.lineWidth=0.38;ctx.strokeStyle='#0b2d3f';ctx.stroke();
    ctx.fillStyle='#83fff1';ctx.fill();ctx.lineWidth=0.13;ctx.strokeStyle='white';ctx.stroke();ctx.restore();
  }
  function pick(event){
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*side/rect.width, y=(event.clientY-rect.top)*side/rect.height;
    return destinations.findIndex(isle=>isle.kind==='ground'?
      banksVisible&&((xOf(isle.x)-x)/(factor*isle.rx))**2+((zOf(isle.z)-y)/(factor*isle.rz))**2<=1.12:
      Math.hypot(xOf(isle.x)-x,zOf(isle.z)-y)<=Math.max(22,(isle.radius||0)*factor+5));
  }
  return {draw,pick};
}

function drawCompass(ctx,s){
  const w=360,c=w/2;
  ctx.clearRect(0,0,w,52);
  const angle=s.yaw*180/Math.PI;
  const yaw=Math.floor(angle/5)*5;
  ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.font='600 11px system-ui';
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  ctx.shadowColor='#03111e';ctx.shadowBlur=4;
  for(let deg=yaw-55;deg<=yaw+55;deg+=5){
    const x=c+(deg-angle)*3.6;
    const major=deg%15===0;
    ctx.globalAlpha=clamp((c-Math.abs(x-c))/38,0,1);
    ctx.fillStyle='#fffbe9';ctx.fillRect(x,major?17:21,major?1.65:1,major?9:5);
    if(deg%45===0) ctx.fillText(directions[((deg/45)%8+8)%8],x,8);
  }
  ctx.globalAlpha=1;
  ctx.fillStyle='#fff';ctx.font='600 13px system-ui';ctx.fillText(headingText(s.yaw),c,42);
  ctx.beginPath();ctx.moveTo(c-4,29);ctx.lineTo(c+4,29);ctx.lineTo(c,23);ctx.fill();
  if(s.target<0)return;
  const rel=wrapped(bearing(s,destinations[s.target])-s.yaw)*180/Math.PI;
  const dx=clamp(rel*3.6,-169,169);
  ctx.save();ctx.translate(c+dx,20);ctx.fillStyle='#ffce6b';ctx.strokeStyle='#72552a';ctx.lineWidth=1;
  ctx.beginPath();
  if(Math.abs(rel)>47){
    ctx.scale(Math.sign(rel),1);ctx.moveTo(-4,-6);ctx.lineTo(5,0);ctx.lineTo(-4,6);
  } else {
    ctx.moveTo(0,-7);ctx.lineTo(5,0);ctx.lineTo(0,7);ctx.lineTo(-5,0);
  }
  ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
}
