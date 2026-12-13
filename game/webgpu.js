async function makeWebGPU(device, canvas, images, spectrum, grid, scene, renderCode, oceanCode, world) {
  const ctx = canvas.getContext("webgpu");
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({device, format, alphaMode:'opaque'});
  const {queue} = device;
  const B = GPUBufferUsage, T = GPUTextureUsage;
  function upload(label, data, usage) {
    const buffer = device.createBuffer({label, size:data.byteLength, usage:usage | B.COPY_DST});
    queue.writeBuffer(buffer, 0, data);
    return buffer;
  }
  const makeGroup = (pipeline, entries) => device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:Object.entries(entries).map(([binding,resource])=>({binding:+binding,resource}))
  });
  const module = (label,code) => device.createShaderModule({label, code});
  const ocean = module('Wave spectrum & inverse FFT',oceanCode);
  const sceneShader = module('Air & water',renderCode+'\n'+scene);
  const compute = entryPoint => device.createComputePipelineAsync({
    layout:'auto', label:entryPoint, compute:{module:ocean,entryPoint}
  });
  const drawPipeline = (name, sea) => device.createRenderPipelineAsync({
    layout:'auto',label:name,
    vertex:{
      module:sceneShader,entryPoint:name+'Vert',
      buffers:sea?[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:'float32x2'}]}]:[]
    },
    primitive:sea?{topology:'triangle-strip',stripIndexFormat:'uint32'}:{topology:'triangle-list'},
    depthStencil:{format:'depth24plus',depthWriteEnabled:sea,depthCompare:'less-equal'},
    fragment:{module:sceneShader,entryPoint:name+'Frag',targets:[{format:"rgba16float"}]}
  });
  const post = (entryPoint,target) => device.createRenderPipelineAsync({
    layout:'auto',label:entryPoint,
    vertex:{module:sceneShader,entryPoint:'fullScreen'},
    fragment:{module:sceneShader,entryPoint,targets:[{format:target}]}
  });
  const scenery = (name,format) => device.createRenderPipelineAsync({
    label:name,layout:'auto',
    vertex:{module:sceneShader,entryPoint:name+'Vert',buffers:[{
      arrayStride:44,attributes:[0,1,2,3].map(i=>({
        shaderLocation:i,offset:i*12,format:i===3?'float32x2':'float32x3'
      }))
    }]},
    depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'},
    fragment:format?{module:sceneShader,entryPoint:name+'Frag',targets:[{format}]}:undefined
  });
  const droplets=device.createRenderPipelineAsync({
    label:'Spray & mist',layout:'auto',
    vertex:{module:sceneShader,entryPoint:'sprayVert',buffers:[{
      arrayStride:24,stepMode:'instance',attributes:[0,1].map(i=>({
        shaderLocation:i,offset:i*12,format:'float32x3'
      }))
    }]},
    primitive:{topology:'triangle-strip'},
    depthStencil:{format:'depth24plus',depthWriteEnabled:false,depthCompare:'less-equal'},
    fragment:{module:sceneShader,entryPoint:'sprayFrag',targets:[{format:'rgba16float',blend:{
      color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
      alpha:{srcFactor:'zero',dstFactor:'one'}
    }}]}
  });
  const [rows,columns,derivatives,downsample,sky,sea,reduce,resolve,whitecaps,solid,spray,shadow,mirror] = await Promise.all([
    ...['rows','columns','derivatives','downsample'].map(compute),
    drawPipeline('sky',false), drawPipeline('sea',true),
    post('reduce','rgba16float'),post('resolve',format), compute('whitecaps'), scenery('solid','rgba16float'), droplets,
    scenery('shadow'),scenery('mirror','rgba8unorm')
  ]);

  const N = 256, mipLevelCount = 6;
  const timing = upload('Clock',new Float32Array(4),B.UNIFORM);
  const camera = upload('View',new Float32Array(frameSize),B.UNIFORM);
  const animals = device.createBuffer({label:'Wildlife',size:animalCapacity*4,usage:B.VERTEX|B.COPY_DST});
  const mist = device.createBuffer({label:'Spray',size:sprayCapacity*4,usage:B.VERTEX|B.COPY_DST});
  const initial = upload('H0',spectrum.data,B.STORAGE);
  const temp = device.createBuffer({label:'Partial inverse FFT',size:spectrum.data.byteLength,usage:B.STORAGE});
  const terrain = upload('Ship & islands',world,B.VERTEX);
  const vertices = upload('Polar grid',grid.vertices,B.VERTEX);
  const indices = upload('Triangle strips',grid.indices,B.INDEX);
  const roots = new Float32Array(N);
  for(let i=0;i<N/2;i++){
    const phase = 2*Math.PI*i/N;
    roots[2*i] = Math.cos(phase);
    roots[2*i+1] = Math.sin(phase);
  }
  const rotation = upload('Roots of unity',roots,B.STORAGE);
  const field = (label,levels) => device.createTexture({
    label,size:[N,N,3],format:'rgba16float',mipLevelCount:levels,usage:T.TEXTURE_BINDING|T.STORAGE_BINDING
  });
  const height = field('Choppy displacement',1);
  const gradient = field('Slopes & compression',mipLevelCount);
  const level = i=>gradient.createView({baseMipLevel:i,mipLevelCount:1});
  const steps = [];
  function dispatch(pipeline,bindings,x,y,z=1){
    steps.push({pipeline,group:makeGroup(pipeline,bindings),x,y,z});
  }
  dispatch(rows,{0:{buffer:timing},1:{buffer:initial},2:{buffer:temp},4:{buffer:rotation}},N,3);
  dispatch(columns,{2:{buffer:temp},3:height.createView(),4:{buffer:rotation}},N,3);
  dispatch(derivatives,{5:height.createView(),6:level(0)},N/8,N/8,3);
  for(let i=1;i<mipLevelCount;i++){
    const dim = (N>>i)/8;
    dispatch(downsample,{5:level(i-1),6:level(i)},dim,dim,3);
  }

  const linear = {magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'};
  const clamp = device.createSampler(linear);
  const wrap = device.createSampler({...linear,addressModeU:'repeat',addressModeV:'repeat'});
  // Generate the small sky prefilter once. copyExternalImageToTexture uses
  // the same top-left texture origin as our cylindrical UV mapping.
  const panorama = image => {
    const texture = device.createTexture({
      size:[image.width,image.height],format:'rgba8unorm',mipLevelCount:5,
      usage:T.COPY_DST|T.TEXTURE_BINDING|T.RENDER_ATTACHMENT
    });
    const surface = new OffscreenCanvas(image.width,image.height);
    const painter = surface.getContext('2d',{alpha:false});
    painter.imageSmoothingQuality = 'high';
    for(let mipLevel=0;mipLevel<5;mipLevel++){
      const w = image.width>>mipLevel, h = image.height>>mipLevel;
      painter.drawImage(image,0,0,w,h);
      queue.copyExternalImageToTexture({source:surface},{texture,mipLevel},[w,h]);
    }
    return texture.createView();
  };
  const cells = device.createTexture({
    size:[512,512],format:'rgba8unorm',mipLevelCount:7,usage:T.COPY_DST|T.TEXTURE_BINDING
  });
  foamMips((data,size,mipLevel)=>queue.writeTexture({texture:cells,mipLevel},data,{bytesPerRow:size*4},[size,size]));
  const whitecap = () => device.createTexture({
    size:[512,512],format:'rgba16float',usage:T.TEXTURE_BINDING|T.STORAGE_BINDING
  }).createView();
  const foam = [whitecap(),whitecap()];
  const foamFrame = upload('Foam origin',new Float32Array(4),B.UNIFORM);
  const evolveFoam = foam.map((view,i)=>makeGroup(whitecaps,{
    0:{buffer:timing},5:level(0),7:wrap,8:foam[1-i],9:view,10:{buffer:foamFrame}
  }));
  let x0=0, z0=0, active=0, lastAmp=0;
  const shared = {0:{buffer:camera},1:panorama(images[0]),2:panorama(images[1]),3:clamp,6:wrap,8:cells.createView()};
  // The sun and land are stationary. Only the reflected view moves.
  const depthView=(size,usage=0)=>device.createTexture({
    size,format:'depth24plus',usage:T.RENDER_ATTACHMENT|usage
  }).createView();
  const shadowView=depthView([3072,3072],T.TEXTURE_BINDING);
  const sunEncoder=device.createCommandEncoder();
  const sunPass=sunEncoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
    view:shadowView,depthLoadOp:'clear',depthStoreOp:'store',depthClearValue:1}});
  sunPass.setPipeline(shadow);sunPass.setVertexBuffer(0,terrain);
  sunPass.draw(world.length/11-world.shipCount,1,world.shipCount);
  sunPass.end();queue.submit([sunEncoder.finish()]);
  const shadowGroup={10:shadowView,11:device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})};
  const reflection=device.createTexture({size:[640,384],format:'rgba8unorm',usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING}).createView();
  const mirrorDepth=depthView([640,384]);
  const mirrorGroup=makeGroup(mirror,{0:{buffer:camera}});
  const objectGroup = makeGroup(solid,{...shared,...shadowGroup,4:height.createView()});
  const sprayGroup = makeGroup(spray,{0:{buffer:camera}});
  const airGroup = makeGroup(sky,shared);
  const waterGroup = foam.map(view=>makeGroup(sea,{
    ...shared,...shadowGroup,4:height.createView(),5:gradient.createView(),6:wrap,8:cells.createView(),9:view,12:reflection
  }));
  let depth, film, views, filters, finish, simulatedTime = NaN;
  return function draw(uniforms, fauna, sprayData) {
    const {width,height} = canvas;
    if(!depth || depth.width!==width || depth.height!==height) {
      depth?.destroy();
      film?.destroy();
      const levels = Math.min(6, 1+Math.floor(Math.log2(Math.max(width,height))));
      film = device.createTexture({label:'HDR scene',size:[width,height],mipLevelCount:levels,
        format:'rgba16float',usage:T.RENDER_ATTACHMENT|T.TEXTURE_BINDING});
      views = Array.from({length:levels},(_,i)=>film.createView({baseMipLevel:i,mipLevelCount:1}));
      filters = views.slice(0,-1).map(input=>makeGroup(reduce,{3:clamp,7:input}));
      finish = makeGroup(resolve,{3:clamp,7:film.createView()});
      depth = device.createTexture({size:[width,height],format:'depth24plus',usage:T.RENDER_ATTACHMENT});
    }
    queue.writeBuffer(camera,0,uniforms);
    const encoder = device.createCommandEncoder();
    if(simulatedTime !== uniforms[3] || lastAmp !== uniforms[15]){
      const dt = Math.abs(uniforms[3]-simulatedTime) || (lastAmp===uniforms[15]?0:10);
      simulatedTime = uniforms[3];
      lastAmp = uniforms[15];
      const x = Math.floor(uniforms[0]*16), z = Math.floor(uniforms[2]*16);
      queue.writeBuffer(timing,0,new Float32Array([simulatedTime,dt,lastAmp,0]));
      queue.writeBuffer(foamFrame,0,new Float32Array([x/16,z/16,x-x0,z-z0]));
      x0=x;
      z0=z;
      active=1-active;
      const pass = encoder.beginComputePass();
      for(const {pipeline,group,x,y,z} of steps){
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,group);
        pass.dispatchWorkgroups(x,y,z);
      }
      pass.setPipeline(whitecaps);
      pass.setBindGroup(0,evolveFoam[active]);
      pass.dispatchWorkgroups(64,64);
      pass.end();
    }
    const ranges=world.visible(uniforms);
    const reflected=encoder.beginRenderPass({
      colorAttachments:[{view:reflection,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],
      depthStencilAttachment:{view:mirrorDepth,depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:1}
    });
    reflected.setPipeline(mirror);reflected.setBindGroup(0,mirrorGroup);
    reflected.setVertexBuffer(0,terrain);
    for(const b of ranges)reflected.draw(b.count,1,b.start);
    reflected.end();
    const pass = encoder.beginRenderPass({
      colorAttachments:[{view:views[0],loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],
      depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:1}
    });
    pass.setPipeline(solid);
    pass.setBindGroup(0,objectGroup);
    pass.setVertexBuffer(0,terrain);
    pass.draw(world.shipCount);
    for(const b of ranges)pass.draw(b.count,1,b.start);
    if(fauna.length){
      queue.writeBuffer(animals,0,fauna);
      pass.setVertexBuffer(0,animals);
      pass.draw(fauna.length/11);
    }
    pass.setPipeline(sea);
    pass.setBindGroup(0,waterGroup[active]);
    pass.setVertexBuffer(0,vertices);
    pass.setIndexBuffer(indices,'uint32');
    pass.drawIndexed(grid.indices.length);
    pass.setPipeline(sky);
    pass.setBindGroup(0,airGroup);
    pass.draw(3);
    if(sprayData.length){
      queue.writeBuffer(mist,0,sprayData);
      pass.setPipeline(spray);
      pass.setBindGroup(0,sprayGroup);
      pass.setVertexBuffer(0,mist);
      pass.draw(4,sprayData.length/6);
    }
    pass.end();
    function apply(pipeline,group,view){
      const effect = encoder.beginRenderPass({colorAttachments:[{
        view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]
      }]});
      effect.setPipeline(pipeline);
      effect.setBindGroup(0,group);
      effect.draw(3);
      effect.end();
    }
    filters.forEach((group,i)=>apply(reduce,group,views[i+1]));
    apply(resolve,finish,ctx.getCurrentTexture().createView());
    queue.submit([encoder.finish()]);
    return queue.onSubmittedWorkDone();
  };
}
