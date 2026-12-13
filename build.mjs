// Bundle the complete game, including local assets, into one portable document.
import {readFileSync,writeFileSync} from 'node:fs';
const local = name => new URL(name, import.meta.url);
const read = name => readFileSync(local(name),'utf8');
const scripts = ['foam.js','spectrum.js','cpu-fft.js','game/audio.js','game/webgpu.js',
  'game/webgl.js','game/mesh.js','game/ship.js','game/harbour.js','game/coast.js','game/islands.js','game/flash.js',
  'game/fishery.js','game/trawl.js','game/voyage.js',
  'game/gulls.js','game/whale.js','game/encounters.js','game/spray.js',
  'game/chart.js','game/instruments.js','game/interface.js','game/main.js'];
const bundle = scripts.map(file=>'// '+file+'\n'+read(file).replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
const images = ['atlantic','leeward'].map(name => 'data:image/png;base64,'+
  readFileSync(local('assets/'+name+'.png')).toString('base64'));
const shared = ['weather','scene','materials'].map(name=>read('game/'+name+'.wgsl')).join('\n');
const shaders = [shared,read('game/render.wgsl'),read('ocean.wgsl')];
const data = 'const [scene,renderCode,oceanCode] = '+JSON.stringify(shaders)+';\nconst images = '+JSON.stringify(images)+';\n';
const icon = 'data:image/svg+xml;base64,'+readFileSync(local('assets/tidal.svg')).toString('base64');
const html = read('game/shell.html')
  .replace('/* styles */',()=>read('game/ui.css'))
  .replace('<!doctype html>', '<!doctype html>\n<!--\n'+read('LICENSE')+'-->')
  .replace('href="data:,"', 'href="'+icon+'"')
  .replace('<!-- bundle -->',()=>'<script type="module">\n'+data+bundle+'\n</script>');
writeFileSync(local('index.html'),html);
