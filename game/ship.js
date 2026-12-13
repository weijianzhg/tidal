// 11 metre shrimp trawler. The origin is on the waterline, with the bow at -Z.
function buildShip(mesh) {
  const navy=0x0e3444, dark=0x071d29, rubber=0x182128;
  const orange=0xf14d1a, amber=0xffa12e, ivory=0xfff2d6, white=0xfffcf4;
  const chrome=0xcfd5d1, alloy=0x919fa3, teak=0xa86432, oak=0x704325, glass=0x173944;
  const rope=0xe1cdaa, sides=[-1,1], turn=Math.PI*2;
  const panel=(a,b,c,d,col,mat=0)=>mesh.quad(a,b,c,d,col,mat);
  const box=(x,y,z,w,h,d,c,m=0)=>mesh.box([x,y,z],[w,h,d],c,m);
  const pipe=(a,b,r,c=chrome,mat=1,n=6)=>mesh.tube(a,b,r,r,c,n,mat);
  const post=(x,z,y1,y2,r,c=chrome,m=1,n=8)=>pipe([x,y1,z],[x,y2,z],r,c,m,n);
  const cap=(x,y,z,w,h,d,c,m=0)=>mesh.ball([x,y,z],[w,h,d],c,8,4,m);
  const mirror=(v,s)=>[s*v[0],v[1],v[2]];
  function join(path,c,m=0) {
    for(let i=1;i<path.length;i++){
      const a=path[i-1], b=path[i];
      for(let j=1;j<a.length;j++)
        panel(a[j-1],a[j],b[j],b[j-1],c,m);
    }
  }
  function rail(path,r=0.026,c=chrome,m=1,n=6){
    for(let i=1;i<path.length;i++) pipe(path[i-1],path[i],r,c,m,n);
  }

  // Half breadths and sheer at the boatbuilder's stations. The upper strakes
  // project in steps to make a raised rubber rubbing strip and teak gunwale.
  const frames=[
    [-5.75,.038,1.55],[-5.48,.39,1.50],[-5.12,.74,1.45],[-4.65,1.09,1.39],
    [-4.08,1.37,1.33],[-3.46,1.57,1.28],[-2.72,1.71,1.235],[-1.9,1.79,1.20],
    [-.92,1.83,1.18],[.15,1.84,1.16],[1.35,1.83,1.15],[2.8,1.79,1.14],
    [4.0,1.74,1.135],[4.87,1.68,1.13],[5.12,1.61,1.13],[5.25,1.42,1.13]
  ];
  function section([z,w,y]) {
    const rake=Math.max(0,(-z-2.8)/2.95);
    const keel=-.96+Math.max(0,z)*.072+.26*rake;
    return [
      [0,keel,z+1.63*rake],[w*.50,keel+.12,z+1.43*rake],
      [w*.78,-.40,z+1.22*rake],[w*.88,-.17,z+.84*rake],[w*.91,.003,z+.73*rake],
      [w*.922,.07,z+.69*rake],[w*.93,.105,z+.66*rake],[w*.98,y-.36,z+.18*rake],
      [w*.986,y-.30,z+.14*rake],[w*.99,y-.22,z+.08*rake],
      [w*1.021,y-.19,z+.05*rake],[w*1.021,y-.084,z],[w,y-.061,z],
      [w,y,z],[w*.912,y,z],[w*.912,y-.048,z],[w*.912,floor(z,y)-.01,z]
    ];
  }
  function floor(z,y){return y-.225+.142*Math.min(1,Math.max(0,(-z+1)/3));}
  const hull=frames.map(section);
  const layers=[0x511f1b,0x892e24,0x952d22,navy,ivory,amber,navy,orange,navy,
    rubber,0x13191d,alloy,oak,teak,oak,ivory];
  for(let i=1;i<hull.length;i++){
    const a=hull[i-1], b=hull[i];
    for(let j=0;j<layers.length;j++){
      const mat=j>11&&j<15 ? 4 : j===11 ? 1 : 0;
      for(const s of sides) panel(...[a[j],a[j+1],b[j+1],b[j]].map(p=>mirror(p,s)),layers[j],mat);
    }
    const [za,wa,ya]=frames[i-1], [zb,wb,yb]=frames[i];
    const da=floor(za,ya), db=floor(zb,yb);
    panel([-wa*.914,da-.003,za],[wa*.914,da-.003,za],[wb*.914,db-.003,zb],[-wb*.914,db-.003,zb],oak,4);
    for(let j=0;j<22;j++) {
      const x1=(j-11)*.083+.003,x2=x1+.077;
      panel([wa*x1,da,za],[wa*x2,da,za],[wb*x2,db,zb],[wb*x1,db,zb],
        [0xb57743,0xc78750,0xb97f4b,0xc2844c,0xcc9059][j%5],4);
    }
  }
  for(const row of [hull[0],hull.at(-1)]){
    for(let j=0;j<13;j++){
      if(j===0) mesh.tri(row[0],row[1],mirror(row[1],-1),layers[j]);
      else panel(row[j],row[j+1],mirror(row[j+1],-1),mirror(row[j],-1),layers[j]);
    }
  }
  box(0,1.105,5.17,2.84,.058,.19,teak,4);
  box(0,.99,5.149,2.77,.195,.10,ivory);
  box(0,.83,5.254,2.79,.051,.016,orange);

  // Raised brass lettering and the transom's boarding ladder.
  const glyphs=[
    [[0,1,1,1],[.5,1,.5,0]],[[.5,1,.5,0],[.21,1,.79,1],[.21,0,.79,0]],
    [[0,0,0,1],[0,1,.64,1],[.64,1,1,.74],[1,.74,1,.26],[1,.26,.64,0],[.64,0,0,0]],
    [[0,0,.5,1],[.5,1,1,0],[.17,.36,.83,.36]],[[0,1,0,0],[0,0,1,0]]
  ];
  glyphs.forEach((letter,i)=>{
    for(const [x1,y1,x2,y2] of letter){
      const x=i*.264-.615, y=.488, w=.176, h=.235;
      const a=Math.atan2((y2-y1)*h,(x2-x1)*w), dx=.018*Math.sin(a),dy=-.018*Math.cos(a);
      panel([x+x1*w-dx,y+y1*h-dy,5.258],[x+x1*w+dx,y+y1*h+dy,5.258],
            [x+x2*w+dx,y+y2*h+dy,5.258],[x+x2*w-dx,y+y2*h-dy,5.258],ivory);
    }
  });
  for(const x of [.913,1.282]){
    rail([[x,.07,5.36],[x,1.19,5.36],[x,1.24,5.27],[x,1.21,5.11],[x,1.12,5.11]],.026);
    pipe([x,.29,5.26],[x,.29,5.36],.022);
  }
  for(let j=0;j<4;j++) box(1.097,.19+.26*j,5.36,.404,.044,.103,alloy,1);
  for(const x of [-1.14,-.86]){
    pipe([x,.465,5.24],[x,.465,5.296],.085,alloy,1,12);
    pipe([x,.465,5.29],[x,.465,5.299],.057,rubber,0,12);
  }

  // Wheelhouse. Each band has its own rake, giving the windows a slight
  // inward tumblehome and the forward windscreen a steeper slope.
  function cabin(w,y,f,b){
    return [[-w,y,b],[w,y,b],[w,y,f],[-w,y,f],[-w,y,b]];
  }
  join([cabin(1.27,.86,-2.15,1.32),cabin(1.26,1.19,-2.10,1.32)],navy);
  join([cabin(1.26,1.19,-2.10,1.32),cabin(1.23,2.11,-1.99,1.32)],ivory);
  join([cabin(1.264,2.08,-2.035,1.35),cabin(1.264,2.17,-2.035,1.35)],teak,4);
  join([cabin(1.24,2.17,-2.01,1.32),cabin(1.09,3.11,-1.63,1.32)],rubber);
  join([cabin(1.09,3.11,-1.63,1.32),cabin(1.105,3.24,-1.677,1.35)],ivory);
  // Windows with bevelled surrounds, rubber gaskets and a glint at the sill.
  function panes(at,limits) {
    const edges=[0,...limits,1];
    function sheet(l,r,b,t,offset,c,m){
      panel(at(l,b,offset),at(r,b,offset),at(r,t,offset),at(l,t,offset),c,m);
    }
    for(let i=1;i<edges.length;i++){
      const l=edges[i-1],r=edges[i];
      sheet(l,r,0,1,.005,ivory,0);
      sheet(l+.012,r-.012,.052,.94,.018,dark,0);
      sheet(l+.022,r-.022,.094,.90,.024,glass,2);
      sheet(l+.022,r-.022,.068,.092,.026,alloy,1);
    }
  }
  const width=v=>1.24-.15*v, front=v=>-2.01+.38*v;
  panes((u,v,d)=>[(2*u-1)*width(v),2.17+.94*v,front(v)-d],[.327,.673]);
  panes((u,v,d)=>[(2*u-1)*width(v),2.17+.94*v,1.32+d],[.323,.677]);
  for(const s of sides){
    panes((u,v,d)=>[s*(width(v)+d),2.17+.94*v,front(v)+(1.32-front(v))*u],[.303,.664]);
    pipe([.7*s,2.27,-2.007],[.51*s,2.955,-1.744],.017,rubber,0);
    pipe([.51*s,2.955,-1.744],[.51*s,2.45,-1.945],.022,rubber,0);
    rail([[1.265*s,2.035,.59],[1.345*s,2.035,.59],[1.345*s,2.035,-1.56],[1.265*s,2.035,-1.56]],.028);
    for(const z of [-1.42,-.73,-.04]){
      pipe([1.21*s,1.65,z],[1.281*s,1.65,z],.206,alloy,1,16);
      pipe([1.265*s,1.65,z],[1.289*s,1.65,z],.159,glass,2,16);
    }
    // Handholds on either side of the sliding aft door.
    rail([[.525*s,1.51,1.33],[.525*s,1.51,1.437],[.525*s,2.10,1.437],[.525*s,2.10,1.335]],.024);
  }
  box(0,2.04,1.36,.87,2.12,.092,dark);
  box(0,2.045,1.412,.798,2.03,.034,teak,4);
  box(0,2.6,1.44,.681,.799,.032,rubber);
  box(0,2.6,1.465,.615,.724,.023,glass,2);
  box(0,1.623,1.444,.65,.863,.047,oak,4);
  for(let i=0;i<6;i++) box((i-2.5)*.105,1.617,1.468,.098,.817,.02,teak,4);
  box(.296,2.097,1.482,.058,.146,.061,alloy,1);
  box(.225,2.113,1.518,.183,.029,.027,chrome,1);
  box(0,1.033,1.54,.93,.23,.40,navy);
  box(0,1.155,1.54,.97,.036,.43,teak,4);
  box(.913,1.681,1.329,.517,.435,.046,alloy,1);
  for(let j=0;j<6;j++)box(.913,1.528+j*.06,1.356,.453,.034,.022,dark);
  box(0,3.124,1.441,.296,.095,.112,dark);
  box(0,3.119,1.51,.245,.063,.052,0xffd584,3);

  // Four reflective patches wrap around the lifebuoy on the cabin bulkhead.
  const ringPt=(angle,d)=>[-.914+Math.cos(angle)*d,1.7+Math.sin(angle)*d,1.439];
  for(let i=0;i<32;i++){
    const a=turn*i/32,b=turn*(i+1)/32;
    pipe(ringPt(a,.288),ringPt(b,.288),.083,(i+1)%8<2?white:0xff5110,0,8);
    const linePt=t=>ringPt(t,.368+.045*Math.sin(4*t)**2);
    pipe(linePt(a),linePt(b),.012,rope,0,4);
  }

  // Cambered orange roof, with overhanging rolled edges.
  function roof(w,y,f,b){
    return [[-w+.15,y,b],[w-.15,y,b],[w,y,b-.15],[w,y,f+.15],[w-.15,y,f],
            [-w+.15,y,f],[-w,y,f+.15],[-w,y,b-.15],[-w+.15,y,b]];
  }
  const ledge=roof(1.33,3.19,-1.98,1.54),top=roof(1.20,3.424,-1.84,1.42);
  join([ledge,roof(1.335,3.25,-1.98,1.54)],dark);
  join([roof(1.335,3.25,-1.98,1.54),roof(1.317,3.33,-1.96,1.52),top],orange);
  for(let i=0;i<8;i++){
    mesh.tri(ledge[i],ledge[i+1],[0,3.19,0],ivory);
    mesh.tri(top[i],top[i+1],[0,3.47,0],orange);
  }
  box(0,3.477,-.996,1.22,.079,.976,ivory);
  box(0,3.529,-.996,1.121,.052,.849,dark);
  box(0,3.561,-.996,1.041,.024,.778,glass,2);
  for(const s of sides){
    rail([[s*.984,3.4,1.24],[s*.984,3.586,1.17],[s*.984,3.586,-1.51],[s*.984,3.42,-1.59]],.027);
    post(s*.984,-.17,3.41,3.58,.023);
    box(1.21*s,3.44,-.51,.26,.123,.37,dark);
    post(1.225*s,-.51,3.47,3.615,.105,s===1?0x24e495:0xff2912,3);
    post(1.225*s,-.51,3.615,3.651,.112,alloy);
    post(1.051*s,1.011,3.41,3.71,.056,dark);
    mesh.tube([1.05*s,3.705,1.011],[1.17*s,s===1?4.83:5.29,1.274],.022,.01,white,6,1);
  }
  // Tripod mast, navigation radome, aft floodlights and swallowtail burgee.
  const mz=.42;
  box(0,3.5,mz,.45,.09,.48,alloy,1);
  mesh.tube([0,3.544,mz],[0,5.55,mz],.079,.043,ivory,8,1);
  post(0,mz,5.527,5.584,.097,dark);
  post(0,mz,5.584,5.711,.088,0xffe2a6,3);
  post(0,mz,5.711,5.74,.093,chrome);
  for(const s of sides){
    pipe([s*.699,3.42,1.16],[0,4.58,mz],.035,chrome);
    pipe([s*.637,3.43,-.07],[0,4.3,mz],.027,alloy);
    box(s*.627,4.515,mz,.266,.16,.141,rubber);
    box(s*.627,4.515,mz+.078,.225,.121,.044,ivory);
  }
  box(0,4.485,mz,1.45,.072,.087,chrome,1);
  box(0,4.066,.129,.28,.08,.683,ivory);
  post(0,-.167,4.108,4.247,.403,ivory,0,16);
  post(0,-.167,4.247,4.286,.414,dark,0,16);
  mesh.tube([0,4.286,-.167],[0,4.415,-.167],.404,.34,white,16);
  const edge=[[.045,5.382,mz],[.36,5.371,.533],[.71,5.296,.727],[1.138,5.261,.769]];
  const hem=[[.045,4.957,mz],[.36,4.981,.533],[.71,4.938,.727],[1.137,4.916,.769]];
  for(let i=0;i<2;i++)panel(edge[i],hem[i],hem[i+1],edge[i+1],i?ivory:orange);
  mesh.tri(edge[2],edge[3],[.82,5.114,.733],orange);
  mesh.tri(hem[2],hem[3],[.82,5.114,.733],orange);
  mesh.tri(edge[2],hem[2],[.82,5.114,.733],orange);

  // Bow and cockpit guardrails. The aft starboard gap leads to the ladder.
  function cleat(x,y,z){
    box(x,y,z,.115,.045,.255,alloy,1);
    for(const h of [-.062,.062])post(x,z+h,y,y+.093,.027);
    pipe([x,y+.09,z-.17],[x,y+.09,z+.17],.033);
  }
  function edgeAt(i,s,d){const [z,w,y]=frames[i];return [w*.955*s,y+d,z];}
  for(const s of sides){
    for(const ids of [[0,1,2,3,4,5,6,7,8,9],[10,11,12,13,14,15]]){
      const height=ids[0]===0?.61:.592;
      rail(ids.map(i=>edgeAt(i,s,height)),.027);
      rail(ids.map(i=>edgeAt(i,s,height*.48)),.017);
      for(const i of ids){
        if([1,3,5,8,14].includes(i))continue;
        const [x,y,z]=edgeAt(i,s,0);
        post(x,z,y-.01,y+height,.023);
        post(x,z,y,y+.047,.056,alloy);
      }
    }
    for(const i of [4,9,12]){
      const [x,y,z]=edgeAt(i,s,.02);cleat(x,y,z);
    }
    // Hanging soft fenders with dark collars on both shoulders.
    for(const i of [6,10,12]){
      const [x,y,z]=edgeAt(i,s,.44);
      const tx=(frames[i][1]+.156)*s;
      pipe([x,y,z],[tx,1.151,z+.09],.014,rope,0,5);
      post(tx,z+.09,.432,1.084,.14,ivory,0);
      cap(tx,.432,z+.09,.14,.103,.14,navy);
      cap(tx,1.084,z+.09,.14,.103,.14,navy);
    }
    // The stern gantry carries two winches, travelling blocks and work lamps.
    const safety=0xe99828;
    const stern=[s*1.42,1.03,4.73],head=[s*1.33,4.15,5.19];
    box(1.42*s,1.13,4.72,.37,.37,.46,navy);
    pipe(stern,head,.097,safety,0,10);
    pipe([s*1.49,1.07,2.54],head,.069,alloy,1);
    pipe(head,[s*.79,4.15,5.21],.096,safety,0);
    pipe([s*1.35,3.48,5.09],[s*.78,4.15,5.2],.056,safety,0);
    pipe([s*1.32,4.16,5.2],[s*.91,3.47,1.13],.016,rubber,0);
    for(const z of [3.05,3.74])box(1.18*s,1.234,z,.68,.62,.063,navy);
    for(const z of [3.19,3.61])pipe([1.18*s,1.39,z-.036],[1.18*s,1.39,z+.036],.37,safety,0,14);
    pipe([1.18*s,1.39,3.19],[1.18*s,1.39,3.61],.296,0x455258,1,16);
    for(let i=0;i<8;i++){
      const z=3.23+i*.047;
      pipe([1.18*s,1.39,z],[1.18*s,1.39,z+.03],.303,0x97928a,1,14);
    }
    pipe([1.18*s,1.68,3.58],[s*1.14,4.24,5.19],.025,rope,4,5);
    box(s*.97,4.35,5.18,.4,.205,.17,dark);
    box(s*.97,4.35,5.275,.334,.134,.029,0xffdfa2,3);
    pipe([s*1.21,4.12,5.19],[s*1.03,4.12,5.19],.18,0x354851,1,10);
    for(let i=0;i<3;i++){
      const z=2.01+.28*i;
      cap(s*1.29,1.18,z,.172,.216,.152,i%2?ivory:orange,0);
      pipe([s*1.29,1.39,z],[s*1.36,1.73,z],.018,rope,4);
    }
  }
  box(0,4.14,5.19,2.91,.155,.18,0xf7ad38);
  box(0,4.04,5.19,2.78,.061,.24,navy);
  for(let i=-4;i<=4;i++)box(.24*i,4.15,5.289,.09,.164,.018,dark);
  pipe([-1.27,1.33,5.28],[1.27,1.33,5.28],.122,chrome,1,12);
  for(const h of [.284,.592]){
    pipe(edgeAt(15,-1,h),[-1.35,1.13+h,5.25],h>.4 ? .027 : .017);
    pipe(edgeAt(15,1,h),[1.345,1.13+h,5.25],h>.4 ? .027 : .017);
  }
  for(const h of [.61,.61*.48]) pipe(edgeAt(0,-1,h),edgeAt(0,1,h),h>.4?.027:.017);
  for(const x of [-1.35,1.35]) post(x,5.25,1.13,1.722,.023);
  // Coaming, engine access hatch, hinges and a neatly coiled mooring warp.
  box(0,.943,3.355,1.367,.049,1.775,alloy,1);
  box(0,.978,3.355,1.298,.04,1.703,oak,4);
  for(let j=-5;j<=5;j++)box(.111*j,1.002,3.355,.105,.024,1.612,j%2?0xba7643:teak,4);
  for(const x of [-.408,.408]) {
    box(x,1.021,2.531,.116,.037,.127,alloy,1);
    box(x,1.022,4.081,.099,.026,.127,alloy,1);
  }
  const coil=[];
  for(let i=0;i<=72;i++){
    const a=i*turn/16,r=.078+.00246*i;
    coil.push([-.78+r*Math.cos(a),.95+i*.00044,4.643+1.23*r*Math.sin(a)]);
  }
  coil.push([-.986,.969,4.77],[-1.232,1.01,4.806],[-1.586,1.104,4.645],edgeAt(12,-1,.094));
  rail(coil,.02,rope,0,4);
  // Insulated fish box with a perforated liner under the unloading tackle.
  box(0,1.127,3.61,1.36,.26,1.47,0x10434b);
  box(0,1.267,3.61,1.28,.04,1.4,0xadced0);
  for(const side of sides){
    box(side*.659,1.404,3.61,.062,.44,1.48,0x168088);
    box(0,1.404,3.61+side*.704,1.36,.44,.069,0x19676c);
    box(side*.661,1.625,3.61,.085,.057,1.5,0x37b0ac);
    box(0,1.625,3.61+side*.717,1.38,.057,.084,0x37b0ac);
    for(let j=-4;j<=4;j++)box(j*.128,1.455,3.61+side*.742,.086,.128,.019,0x0c3e43);
  }

  // Foredeck hatch and anchor windlass are visible from above the bow.
  box(0,1.198,-3.095,1.18,.16,.974,oak,4);
  box(0,1.288,-3.095,1.128,.079,.926,ivory);
  box(0,1.336,-3.095,.97,.042,.773,glass,2);
  box(0,1.343,-3.095,.045,.055,.773,alloy,1);
  box(0,1.362,-4.652,.47,.162,.525,dark);
  pipe([-.295,1.508,-4.654],[.295,1.508,-4.654],.124,alloy,1,10);
  for(const x of [-.245,.245])pipe([x-.028,1.508,-4.654],[x+.028,1.508,-4.654],.157,chrome,1,12);
  rail([[0,1.572,-4.68],[0,1.485,-5.151],[0,1.554,-5.76]],.034,rope,0);
}
