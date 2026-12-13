// WebGL2 fallback. Depends on createCPUFFT from cpu-fft.js.
export async function makeWebGL(canvas, images, spectrum, grid, scene, world) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: true });
  if (!gl) throw new Error('This browser could not start WebGPU or WebGL2.');
  const N = 128;
  const evaluate = createCPUFFT(spectrum, N);

  // Only the typed, shared shading functions are translated. The entry points
  // and resource declarations belong to the individual rendering APIs.
  const functions = scene
    .replace(/\bfn\s+(\w+)\s*\(([^)]*)\)\s*->\s*(\w+)/g, '$3 $1($2)')
    .replace(/\b(?:let|var)\s+(\w+)\s*:\s*(\w+)/g, '$2 $1')
    .replace(/\b(\w+)\s*:\s*(vec[234]f|f32|i32)\b/g, '$2 $1')
    .replace(/\bvec([234])f\b/g, 'vec$1')
    .replace(/\bf32\b/g, 'float')
    .replace(/\bi32\b/g, 'int')
    .replace(/\batan2\b/g, 'atan');
  const header = `#version 300 es
#define develop toneMap
precision highp float;
precision highp int;
precision highp sampler2DArray;
precision highp sampler2D;
layout(std140) uniform Camera {
  vec4 eye, forward, right, up, frame, weather, boat, beam, mast, aft, isle0, isle1, isle2, isle3, isle4;
  vec4 whale, surfacing, splash, trail[10], lamps[8], quay, beacon;
} u;
uniform sampler2D atlantic, leeward, cells;
uniform highp sampler2DShadow shadeMap;
uniform sampler2D mirrorMap;
float sampleShade(vec3 p) { return texture(shadeMap,p); }
vec4 sampleMirror(vec2 screen) { return textureLod(mirrorMap,.5+screen*.5,0.); }
vec4 foamTexture(vec2 uv, float lod) { return textureLod(cells,uv,lod); }
vec2 wake(vec2 q) { return vec2(0.0); }
uniform sampler2DArray offsets, gradients;
vec3 frontSky(vec2 uv, float lod) { return textureLod(atlantic, uv, lod).rgb; }
vec3 backSky(vec2 uv, float lod) { return textureLod(leeward, uv, lod).rgb; }
vec3 disp(vec2 uv, int band, float lod) { return textureLod(offsets, vec3(uv,float(band)),lod).xyz; }
vec4 gradAt(vec2 uv, int band, float lod) { return textureLod(gradients, vec3(uv,float(band)),lod); }
${functions}
`;
  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, header + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    const cameraBlock=gl.getUniformBlockIndex(p,'Camera');
    if(cameraBlock!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,cameraBlock,0);
    ['atlantic', 'leeward', 'offsets', 'gradients', 'cells','shadeMap','mirrorMap'].forEach((name, unit) => {
      gl.uniform1i(gl.getUniformLocation(p, name), unit);
    });
    return p;
  }
  const shadow=program(`
    layout(location=0) in vec3 p;
    void main(){ gl_Position=vec4(2.*shadowPoint(p)-1.,1.); }`,`
    void main(){}`);
  const mirror=program(`
    layout(location=0) in vec3 p;
    layout(location=1) in vec3 n;
    layout(location=2) in vec3 tint;
    layout(location=3) in vec2 props;
    out vec3 radiance;
    out float elevation;
    void main(){
      gl_Position=project(p*vec3(1.,-1.,1.));
      gl_Position.z=2.*gl_Position.z-gl_Position.w;
      radiance=mirrorTint(p,n,tint,props.x);
      elevation=p.y;
    }`,`
    in vec3 radiance;
    in float elevation;
    out vec4 pixel;
    void main(){
      if(elevation<0.)discard;
      pixel=vec4(radiance/(1.+radiance),1.);
    }`);
  const background = program(`
    void main() {
      vec2 xy = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      gl_Position = vec4(xy, 1.0, 1.0);
    }`, `
    out vec4 pixel;
    void main() {
      vec2 screen = gl_FragCoord.xy * 2.0 / u.frame.xy - 1.0;
      pixel = vec4(skyColor(screen), 1.0);
    }`);
  const water = program(`
    layout(location = 0) in vec2 vertex;
    out vec2 q;
    out vec3 p;
    void main() {
      q = oceanPoint(vertex);
      p = wavePosition(q);
      gl_Position = project(p);
      gl_Position.z = 2.0 * gl_Position.z - gl_Position.w;
    }`, `
    in vec2 q;
    in vec3 p;
    out vec4 pixel;
    void main() {
      vec2 screen = gl_FragCoord.xy * 2.0 / u.frame.xy - 1.0;
      pixel = vec4(waterColor(q, p, screen), 1.0);
    }`);

  const solid = program(`
    layout(location=0) in vec3 vertex;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 tint;
    layout(location=3) in vec2 properties;
    out vec3 point, N, color, model;
    out vec2 props;
    void main(){
      point=mix(vertex,u.boat.xyz+boatBasis(vertex),properties.y);
      N=mix(normal,boatBasis(normal),properties.y);
      color=tint; model=vertex; props=properties;
      gl_Position=project(point);
      gl_Position.z=2.*gl_Position.z-gl_Position.w;
    }`, `
    in vec3 point, N, color, model;
    in vec2 props;
    out vec4 pixel;
    void main(){
      vec2 screen=gl_FragCoord.xy*2.0/u.frame.xy-1.0;
      pixel=vec4(materialColor(point,N,color,props,model,screen),1.0);
    }`);
  const spray = program(`
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 size;
    out vec3 radial;
    void main(){
      vec2 corner=vec2(gl_VertexID & 1,gl_VertexID >> 1)*2.-1.;
      vec3 world=point+u.right.xyz*(corner.x*size.x)+u.up.xyz*(corner.y*size.y);
      gl_Position=project(world);
      gl_Position.z=2.*gl_Position.z-gl_Position.w;
      radial=vec3(corner,size.z);
    }`,`
    in vec3 radial;
    out vec4 pixel;
    void main(){
      pixel=sprayColor(radial,gl_FragCoord.xy*2.0/u.frame.xy-1.0);
    }`);
  function stream(data,instanced=false){
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,typeof data==='number'?gl.STREAM_DRAW:gl.STATIC_DRAW);
    for(let i=0;i<(instanced?2:4);i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===3?2:3,gl.FLOAT,false,instanced?24:44,i*12);
      if(instanced) gl.vertexAttribDivisor(i,1);
    }
    return vertices=>{
      gl.bindVertexArray(vao);
      if(vertices){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
      }
    };
  }
  const objects=stream(world), animals=stream(animalCapacity*4), mist=stream(sprayCapacity*4,true);
  gl.bindVertexArray(null);
  const camera = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, camera);
  gl.bufferData(gl.UNIFORM_BUFFER, frameSize * 4, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, camera);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, grid.vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW);

  const sky = gl.TEXTURE_2D, array = gl.TEXTURE_2D_ARRAY;
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  images.forEach((image, unit) => {
    // The panoramas are 2172 px wide. Some devices only accept 2048 px.
    if (image.width > limit) {
      const surface = document.createElement('canvas');
      surface.width = limit;
      surface.height = Math.round(limit * image.height / image.width);
      surface.getContext('2d').drawImage(image, 0, 0, surface.width, surface.height);
      image = surface;
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(sky, gl.createTexture());
    gl.texParameteri(sky, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(sky, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(sky, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(sky, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(sky);
  });
  for (const unit of [2, 3]) {
    const levels = unit === 2 ? 1 : 6;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(array, gl.createTexture());
    gl.texStorage3D(array, levels, gl.RGBA16F, N, N, 3);
    gl.texParameteri(array, gl.TEXTURE_MAX_LEVEL, levels - 1);
    gl.texParameteri(array, gl.TEXTURE_MIN_FILTER, levels === 1 ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(array, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(sky, gl.createTexture());
  gl.texStorage2D(sky, 7, gl.RGBA8, 512, 512);
  gl.texParameteri(sky, gl.TEXTURE_MAX_LEVEL, 6);
  gl.texParameteri(sky, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  foamMips((data,size,i)=>gl.texSubImage2D(sky,i,0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data));
  // Float texture mip generation requires optional render-target support.
  const canGenerate = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const scratch = new Float32Array(3 * N * N);
  function gradientMips(src) {
    if (canGenerate) return gl.generateMipmap(array);
    for (let level = 1; level <= 5; level++) {
      const size = N >> level;
      for (let row = 0; row < 3 * size; row++) {
        for (let x = 0; x < size; x++) {
          const i = 4 * (row * size + x);
          const j = 8 * (row * size * 2 + x);
          for (let c = 0; c < 4; c++) {
            const k = j + c;
            scratch[i + c] = (src[k] + src[k + 4] + src[k + 8 * size] + src[k + 8 * size + 4]) * 0.25;
          }
        }
      }
      gl.texSubImage3D(array, level, 0, 0, 0, size, size, 3, gl.RGBA, gl.FLOAT, scratch);
      src = scratch;
    }
  }

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  function renderTarget(unit,w,h,depth){
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(sky,gl.createTexture());
    gl.texStorage2D(sky,1,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h);
    gl.texParameteri(sky,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(sky,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(sky,mode,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,sky,gl.getParameter(gl.TEXTURE_BINDING_2D),0);
    if(depth){
      gl.texParameteri(sky,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
      gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    }else{
      gl.bindRenderbuffer(gl.RENDERBUFFER,gl.createRenderbuffer());
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,gl.getParameter(gl.RENDERBUFFER_BINDING));
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete scenery buffer');
    return fbo;
  }
  const edge=Math.min(3072,limit);
  const sunBuffer=renderTarget(5,edge,edge,true);
  gl.viewport(0,0,edge,edge);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(shadow);objects();
  gl.drawArrays(gl.TRIANGLES,world.shipCount,world.length/11-world.shipCount);
  gl.deleteFramebuffer(sunBuffer);
  const reflections=renderTarget(6,640,384,false);
  let simulatedTime = NaN;
  return function draw(uniforms,fauna,sprayData) {
    if (simulatedTime !== uniforms[3]) {
      simulatedTime = uniforms[3];
      const { displacements, derivatives } = evaluate(simulatedTime);
      gl.activeTexture(gl.TEXTURE2);
      gl.texSubImage3D(array, 0, 0, 0, 0, N, N, 3, gl.RGBA, gl.FLOAT, displacements);
      gl.activeTexture(gl.TEXTURE3);
      gl.texSubImage3D(array, 0, 0, 0, 0, N, N, 3, gl.RGBA, gl.FLOAT, derivatives);
      gradientMips(derivatives);
    }
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, uniforms);
    const ranges=world.visible(uniforms);
    gl.bindFramebuffer(gl.FRAMEBUFFER,reflections);
    gl.viewport(0,0,640,384);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
    objects();gl.useProgram(mirror);
    for(const b of ranges)gl.drawArrays(gl.TRIANGLES,b.start,b.count);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    objects();
    gl.useProgram(solid);
    gl.drawArrays(gl.TRIANGLES,0,world.shipCount);
    for(const b of ranges)gl.drawArrays(gl.TRIANGLES,b.start,b.count);
    if(fauna.length){
      animals(fauna);
      gl.drawArrays(gl.TRIANGLES,0,fauna.length/11);
    }
    gl.bindVertexArray(null);
    gl.useProgram(water);
    gl.drawElements(gl.TRIANGLE_STRIP, grid.indices.length, gl.UNSIGNED_INT, 0);
    gl.useProgram(background);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if(sprayData.length){
      mist(sprayData);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(spray);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,sprayData.length/6);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    }
  };
}
