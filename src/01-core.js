/* =====================================================================
   1. CORE: libraries, helpers, procedural textures, shared materials
   ===================================================================== */
const $ = id => document.getElementById(id);
const HINTS = ['Warming up the V8 at Sector 14…', 'Laying every real road in Dwarka…', 'Placing 1,692 real building footprints…', 'Calibrating Yashobhoomi highway lights…', 'Holding the Blue Line at Sector 12…',
  'Watering the bougainvillea on the divider…', 'Sweeping UER-II for a clean run…', 'Convincing an auto to use its indicator…', 'Lighting up the Vegas Mall sign…'];
let hintI = 0;
const hintTimer = setInterval(() => { $('hint').style.opacity = 0; setTimeout(() => { $('hint').textContent = HINTS[hintI++ % HINTS.length]; $('hint').style.opacity = 1; }, 280); }, 1700);
const progress = p => { $('arc').style.strokeDashoffset = 100 - p * 100; $('ndl').style.transform = `rotate(${-120 + 240 * p}deg)`; };
const fail = msg => { clearInterval(hintTimer); setTimeout(() => { $('hint').style.opacity = 1; $('hint').textContent = msg; }, 300); };

let THREE, GLTFLoader, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, ShaderPass;
try {
  [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { ShaderPass }, { GLTFLoader }] = await Promise.all([
    import('three'), import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'), import('three/addons/postprocessing/ShaderPass.js'), import('three/addons/loaders/GLTFLoader.js')]);
} catch (e) { fail('Could not load the 3D library. Check your connection and reload.'); throw e; }

const { PI, sin, cos, abs, min, max, sqrt, hypot, atan2, exp, sign: sgn, floor } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - exp(-k * dt));
let seed = 20251;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const pickOf = a => a[floor(rnd() * a.length)];
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MOBILE = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches;

/* ---- renderer & scene ---- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' }); }
catch (e) { fail('This browser could not start WebGL. Turn on hardware acceleration and reload.'); throw e; }
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const ANISO = min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, .25, 4500);
camera.layers.enable(1);                       // layer 1 = detail hidden from the reflection probe
const SUN = V3(-.84, .25, .46).normalize();     // low winter sun, west-south-west

/* Fog that glows towards the sun: patched into every material's fog chunk */
/* live values shared by every shader: plain objects, so three.js passes them by reference instead of copying */
const GU = { sun: { x: SUN.x, y: SUN.y, z: SUN.z }, fs: { x: 1.25, y: .72, z: .42 }, wx: { x: 0, y: 0, z: 0, w: 0 }, tint: { x: 1, y: 1, z: 1 } };
for (const u of [THREE.UniformsLib.fog, ...Object.values(THREE.ShaderLib).map(l => l.uniforms)]) if (u.fogDensity) { u.uSunD = { value: GU.sun }; u.uFogS = { value: GU.fs }; }
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;varying vec3 vFogDir;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth=-mvPosition.z;vFogDir=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;uniform vec3 uSunD;uniform vec3 uFogS;varying float vFogDepth;varying vec3 vFogDir;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;uniform float fogFar;\n#endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 float fogFactor=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth-vFogDepth*fogDensity*.22);
 float fs=max(dot(normalize(vFogDir+vec3(1e-5)),uSunD),0.);
 gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,uFogS,fs*fs*fs*.8),clamp(fogFactor,0.,1.));
#endif`;
THREE.ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb=mix(vec3(0.),min(max(gl_FragColor.rgb,vec3(0.)),vec3(48.)),vec3(greaterThanEqual(gl_FragColor.rgb,vec3(0.))));';
scene.fog = new THREE.FogExp2(0x000000, .00062);
scene.fog.color.setRGB(.42, .36, .47);

/* never let one bad reflection texel black out a surface */
THREE.ShaderChunk.envmap_physical_pars_fragment = '#ifdef USE_ENVMAP\nvec3 okc(vec3 c){uvec3 b=floatBitsToUint(c)&0x7f800000u;return vec3(b.x==0x7f800000u?0.:c.x,b.y==0x7f800000u?0.:c.y,b.z==0x7f800000u?0.:c.z);}\n#endif\n' + THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('return PI * envMapColor.rgb', 'return PI * okc(envMapColor.rgb)').replaceAll('return envMapColor.rgb', 'return okc(envMapColor.rgb)');
let viewK = 1;
const VN2 = `float gh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}`;
const AGE = `float ad_=length(vViewPosition);if(ad_<260.){float ag=uAg*(1.-smoothstep(170.,260.,ad_));float hz=vGp.x*.81+vGp.z*.59,y=vGp.y;float up=smoothstep(.5,.9,abs(vGn.y)),st=gn(vec2(hz*2.6,y*.11+gn(vec2(hz*.7,3.))*3.)),pt=gn(vec2(hz*.33,y*.42)),sp=smoothstep(1.5+gn(vec2(hz*1.9,7.))*1.3,.05,y),fn=gn(vec2(hz*9.,y*7.));
  float k=(1.-up)*(smoothstep(.52,.86,st)*.34+smoothstep(.5,.85,pt)*.2);diffuseColor.rgb*=1.-k*ag;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.215,.155)*(.7+.6*fn),sp*(1.-up)*.62*ag);
  float pl=smoothstep(.73,.8,pt*.7+fn*.3)*(1.-up);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.41,.37),pl*.5*ag);}`;
function aged(m, k = 1) { const f = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = s => { f.call(m, s); s.uniforms.uAg = { value: k }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp,vGn;').replace('#include <fog_vertex>', `#include <fog_vertex>
{vec4 gp=vec4(transformed,1.);vec3 gk=objectNormal;
#ifdef USE_INSTANCING
gp=instanceMatrix*gp;gk=mat3(instanceMatrix)*gk;
#endif
vGp=(modelMatrix*gp).xyz;vGn=normalize(mat3(modelMatrix)*gk);}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGp,vGn;uniform float uAg;' + VN2).replace('#include <color_fragment>', '#include <color_fragment>\n' + AGE); }; m.customProgramCacheKey = () => 'aged' + key; return m; }

/* ---- tileable value noise ---- */
function noiseTile(size, cells, oct, sd) {
  const out = new Float32Array(size * size), old = seed; seed = sd; let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= .5) {
    const g = new Float32Array(cells * cells).map(rnd); tot += amp;
    for (let y = 0; y < size; y++) {
      const fy = y / size * cells, y0 = floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = y0 * cells, r1 = (y0 + 1) % cells * cells;
      for (let x = 0; x < size; x++) {
        const fx = x / size * cells, x0 = floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
        const a = g[r0 + x0] + (g[r0 + x1] - g[r0 + x0]) * sx, b = g[r1 + x0] + (g[r1 + x1] - g[r1 + x0]) * sx;
        out[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  seed = old; return out;
}
const mkCanvas = (w, h = w, read = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: read })]; };
function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
}
function pixels(size, fn) { // fn(i,x,y,out) fills rgba
  const [c, g] = mkCanvas(size), im = g.createImageData(size, size), d = im.data, o = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { o[3] = 255; fn(i, x, y, o); d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = o[3]; }
  g.putImageData(im, 0, 0); return [c, g];
}
const N1 = noiseTile(1024, 8, 5, 11), N2 = noiseTile(1024, 128, 3, 12), N3 = noiseTile(1024, 512, 1, 13);

const over = (m, n) => { m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -n * 2; return m; };

/* ---- packed binary assets (photo textures, models) ---- */
const bytes = async id => { const t = atob($(id).textContent.trim()), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); $(id).remove(); return u; };
async function photo(id, size) { const im = new Image(); im.src = 'data:image/webp;base64,' + $(id).textContent.trim(); await im.decode(); $(id).remove(); const [c, g] = mkCanvas(size); g.drawImage(im, 0, 0, size, size); const t = tex(c); return t; }
async function model(id) { // gunzip natively, then parse; <img> texture path keeps it inside strict content policies
  const raw = await new Response(new Blob([await bytes(id)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), keep = window.createImageBitmap; window.createImageBitmap = undefined;
  try { return await new GLTFLoader().parseAsync(raw, ''); } finally { window.createImageBitmap = keep; } }
const std = o => new THREE.MeshStandardMaterial(o), PHOTO = {}, M = {};
const TS = 1024;
const NOISE = `varying vec3 vWp;
  float h21(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const s0 = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.a=1.-wetA*.98;'); }; };
function worldShader(m, map, rough = '', extra = {}, pars = '') { // shades from world position, so overlapping road pieces match exactly and never flicker
  m.onBeforeCompile = s => { Object.assign(s.uniforms, extra);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + pars).replace('#include <map_fragment>', map).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough); };
  if (extra.wetOut) s0(m); m.customProgramCacheKey = () => map.length + rough + pars; return m;
}
function makeMaterials() {
  const A = { tA: { value: PHOTO.asph }, uW: { value: GU.wx }, wetOut: { value: 1 } };
  M.road = worldShader(std({ roughness: .92 }), `vec2 q=vWp.xz;float cdr=length(vWp-cameraPosition),wn=vn(q*.09)*.55+vn(q*.027+7.)*.45;
    vec3 a1=texture2D(tA,q*.19).rgb,a2=texture2D(tA,(mat2(.8,.6,-.6,.8)*q)*.083+.37).rgb,a3=texture2D(tA,q*.9).rgb;float nr=1.-smoothstep(3.,26.,cdr);
    vec3 al=mix(a1,a2,.35+.4*vn(q*.05))*mix(vec3(1.),a3*2.6,.5*nr);al=mix(vec3(dot(al,vec3(.333))),al,.6);al*=vec3(1.07,1.,.9)*(1.4+.45*vn(q*.021));
    /* lanes: polished wheel tracks, an oil line down the middle, dust gathered at the kerb */
    float W=vTrk.y*2.,m=vTrk.x*W,on=vTrk.z*step(.5,vTrk.y),dust=0.;if(on>.001){float l=mod(max(m-.55,0.),3.5),inl=step(.55,m)*step(m,W-.5),tr=exp(-pow((abs(l-1.75)-.78)*3.4,2.)),oil=exp(-pow((l-1.75)*2.6,2.))*(.55+.6*vn(vec2(q.x+q.y,q.x-q.y)*.35));al*=1.-on*inl*(.13*tr+.2*oil);float eg=min(m,W-m);dust=on*smoothstep(1.5,.1,eg+(vn(q*1.7)-.5)*.9)*(.5+.6*vn(q*.31));}
    dust=max(dust,smoothstep(.66,.9,vn(q*.045+31.))*.55*(.6+.5*vn(q*1.3)));
    /* old cracks, thin and broken, only where they can be seen */
    float ck=0.;if(cdr<34.){float z1=smoothstep(.6,.74,vn(q*.13+3.));if(z1>.01){vec2 w=q*2.3+vec2(vn(q*5.),vn(q*5.+9.))*.5,ip=floor(w),fp=fract(w);float d1=9.,d2=9.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 g=vec2(i,j),c=g+vec2(h21(ip+g),h21(ip+g+7.7))-fp;float d=dot(c,c);if(d<d1){d2=d1;d1=d;}else d2=min(d2,d);}ck=smoothstep(.055,.012,sqrt(d2)-sqrt(d1))*z1*(1.-smoothstep(16.,34.,cdr));al*=1.-.5*ck;}}
    al=mix(al,vec3(.33,.265,.19)*(.75+.5*dot(a3,vec3(.5))),clamp(dust,0.,.8)*(1.-.6*uW.x));
    float low=smoothstep(.34,.62,wn)+.5*ck,wetA=max(smoothstep(.76,.9,wn)*(1.-dust),uW.x*clamp(.5+.5*low,0.,1.));
    diffuseColor.rgb*=al*mix(1.,.5,wetA);`, 'roughnessFactor=mix(clamp(1.05-dot(al,vec3(.6)),.6,1.),mix(.16,.07,uW.x),wetA);', A, 'uniform sampler2D tA;uniform vec4 uW;varying vec3 vTrk;');
  { const f = M.road.onBeforeCompile; M.road.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color;varying vec3 vTrk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrk=vec3(uv.y,uv.x,color.r);');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if(nr>.01){float hh=dot(a3,vec3(.33))*.006+dot(a1,vec3(.33))*.008-ck*.003;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2);normal=normalize(abs(dt)*normal-g*nr*(1.-wetA*.92));}`); }; }
  M.land = worldShader(std({ roughness: 1, vertexColors: true }), `vec2 q=vWp.xz;float cd=length(vWp-cameraPosition);
    vec3 gr=mix(texture2D(tG,q*.17).rgb,texture2D(tG,(mat2(.8,.6,-.6,.8)*q)*.045).rgb,.45),di=mix(texture2D(tD,q*.21).rgb,texture2D(tD,q*.043+.3).rgb,.4);
    gr=mix(vec3(dot(gr,vec3(.3,.6,.1))),gr,.62)*vec3(1.25,1.05,.9);float n=vn(q*.06)*.5+vn(q*.23)*.3+vn(q*1.1)*.2;
    float g=smoothstep(.62,.36,n-(vColor.r-.38)*.85+.02);g=1.-smoothstep(.36,.62,n-(vColor.r-.38)*.85);diffuseColor.rgb=mix(di*vec3(.8,.74,.66),gr,g)*(.8+.4*vn(q*.013))*(1.-.38*uW.x);`.replace("float g=smoothstep(.62,.36,n-(vColor.r-.38)*.85+.02);g=1.", 'float g=1.'), '', { tG: { value: PHOTO.grass }, tD: { value: PHOTO.dirt }, uW: { value: GU.wx } }, 'uniform sampler2D tG,tD;uniform vec4 uW;');
  M.land.polygonOffset = true; M.land.polygonOffsetFactor = 2; M.land.polygonOffsetUnits = 6;
  // painted lines: v runs in metres, dashes and wear are made in the shader so they stay crisp
  M.line = over(worldShader(std({ roughness: .6, vertexColors: true, transparent: true, depthWrite: false }), `diffuseColor.rgb*=vColor.rgb;float w=.72+.5*vn(vWp.xz*3.1)-.55*smoothstep(.62,.8,vn(vWp.xz*.8));if(vLn.y>.5){float f=mod(vLn.x,9.),e=fwidth(vLn.x);w*=smoothstep(0.,e+.02,f)*(1.-smoothstep(3.,3.+e+.02,f));}diffuseColor.a*=clamp(w,0.,.95);`, '', {}, '\nvarying vec2 vLn;'), 4);
  { const f = M.line.onBeforeCompile; M.line.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLn=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', ''); }; }
  M.land.userData.nc = 1; { const f = M.land.onBeforeCompile; M.land.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', ''); }; }
  { const [c, g] = mkCanvas(256, 32); for (let i = 0; i < 2; i++) { g.fillStyle = i ? '#2a292b' : '#d6d3ca'; g.fillRect(i * 128, 0, 128, 32); } for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${pickOf(['120,112,104', '60,54,50', '30,28,30'])},${rr(.05, .3)})`; g.fillRect(rnd() * 256, rnd() * 32, rr(1, 6), rr(1, 3)); } M.kerb = std({ map: tex(c), roughness: .9 }); }
  { const S = 1024, [c, g] = pixels(S, (i, x, y, o) => { const j = y * 1024 + x, v = 138 + (N1[j] - .5) * 60 + (N3[j] - .5) * 34 + (N2[j] - .5) * 24; o[0] = v * 1.04; o[1] = v * .98; o[2] = v * .92; }), [bc, bg] = mkCanvas(S); bg.fillStyle = '#999'; bg.fillRect(0, 0, S, S);
    for (let y = 0; y < 32; y++) for (let x = -1; x < 16; x++) { const X = (x + (y % 2) / 2) * 64, Y = y * 32; g.fillStyle = `rgba(${pickOf(['150,140,124', '122,116,108', '170,158,138', '146,120,100'])},${rr(.12, .4)})`; g.fillRect(X, Y, 64, 32); g.strokeStyle = 'rgba(38,32,32,.75)'; g.lineWidth = 2.4; g.strokeRect(X, Y, 64, 32); bg.strokeStyle = '#222'; bg.lineWidth = 4; bg.strokeRect(X, Y, 64, 32); }
    M.pave = std({ map: tex(c), bumpMap: tex(bc, { srgb: false }), bumpScale: .8, roughness: .88 }); M.plaza = std({ map: M.pave.map, bumpMap: M.pave.bumpMap, bumpScale: .5, color: 0xd9d4de, roughness: .5 }); }
  { const [c] = pixels(512, (i, x, y, o) => { const j = y * 2 * 1024 + x * 2, v = 205 + (N1[j] - .5) * 70 + (N2[j] - .5) * 30 + (N3[j] - .5) * 22 - smooth(.55, .8, N1[(j * 3 + x * 9) & 1048575]) * 28; o[0] = o[1] = o[2] = clamp(v, 0, 255); }); M.plaster = tex(c); }
  M.prop = aged(std({ vertexColors: true, roughness: .82, map: M.plaster })); aged(M.kerb, .9); aged(M.pave, .8); M.flat = std({ vertexColors: true, roughness: .7 });
  M.metal = std({ vertexColors: true, roughness: .38, metalness: .8 }); M.glass = std({ vertexColors: true, roughness: .08, metalness: .9, envMapIntensity: 1.3 }); M.glow = new THREE.MeshBasicMaterial({ vertexColors: true }); M.water = std({ color: 0x1c2c30, roughness: .06, metalness: .6 });
  M.blob = (() => { const [c] = pixels(128, (i, x, y, o) => { const q = (v, e) => smooth(0, e, v) * smooth(0, e, 1 - v); o[0] = o[1] = o[2] = 0; o[3] = 255 * q((x + .5) / 128, .3) * q((y + .5) / 128, .19); }); return tex(c, { repeat: false }); })();
}
/* ---- static geometry batching (one draw call per material) ---- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = V3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
const UP = V3(0, 1, 0);
const mat4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(sx, sy, sz));
const col = c => Array.isArray(c) ? c : (_c.set(c), [_c.r, _c.g, _c.b]);   // arrays are linear HDR values
class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  add(geo, m = null, color = 0xffffff, uv = null) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k = col(color);
    if (m) _n.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i); if (m) _v.applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i); if (m) _v.applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
      uv ? this.u.push(uv[0], uv[1]) : this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.c.push(k[0], k[1], k[2]);
    } return this;
  }
  box(x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0, uv = null) { return this.add(BOX, mat4(x, y, z, ry, w, h, d, rx, rz), color, uv); }
  cyl(x, y, z, r, h, color, r2 = r, seg = 12, rx = 0, rz = 0, ry = 0) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), mat4(x, y, z, ry, 1, 1, 1, rx, rz), color); }
  geo() { // packed tightly, and the CPU copy is dropped once the GPU has it
    const g = new THREE.BufferGeometry(), n = this.n.length, N = new Int8Array(n / 3 * 4), hdr = this.c.some(v => v > 1), C = hdr ? new Float32Array(this.c) : new Uint8Array(n / 3 * 4), free = function () { this.array = null; }; for (let i = 0, j = 0; i < n; i += 3, j += 4) { N[j] = Math.round(this.n[i] * 127); N[j + 1] = Math.round(this.n[i + 1] * 127); N[j + 2] = Math.round(this.n[i + 2] * 127); if (!hdr) { C[j] = Math.round(this.c[i] * 255); C[j + 1] = Math.round(this.c[i + 1] * 255); C[j + 2] = Math.round(this.c[i + 2] * 255); C[j + 3] = 255; } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.computeBoundingSphere(); g.computeBoundingBox(); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', hdr ? new THREE.BufferAttribute(C, 3) : new THREE.BufferAttribute(C, 4, true)); if (this.big) for (const k in g.attributes) g.attributes[k].onUpload(free); return g; }
  mesh(m, { cast = false, recv = true, layer = 0, parent = scene } = {}) { if (!this.p.length) return null; const o = new THREE.Mesh(this.geo(), m); o.castShadow = cast; o.receiveShadow = recv; o.layers.set(layer); parent?.add(o); return o; }
}
const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), PLANE = new THREE.PlaneGeometry(1, 1).toNonIndexed();
/* big lists of placements live in one flat array instead of a million small objects */
class Mats { constructor() { this.free(); } free() { this.c = []; this.length = 0; } push(m) { const i = this.length++, k = i >> 13; (this.c[k] ||= new Float32Array(131072)).set(m.elements, (i & 8191) * 16); } v(i, k) { return this.c[i >> 13][(i & 8191) * 16 + k]; } get(i, m) { return m.fromArray(this.c[i >> 13], (i & 8191) * 16); } copy(i, a, k) { const s = this.c[i >> 13], o = (i & 8191) * 16; for (let j = 0; j < 16; j++) a[k + j] = s[o + j]; } }
const dropCopy = function () { this.array = EMPTY; }; // once the GPU has it, forget it
function flatTile(geo, m, L, ids, colors, { lod, mxd, cast, recv, layer }) { const o = new THREE.InstancedMesh(geo, m, ids.length), a = o.instanceMatrix.array; for (let k = 0; k < ids.length; k++) { L.copy(ids[k], a, k * 16); if (colors) { const c = colors[ids[k]]; o.setColorAt(k, c.isColor ? c : _c.set(c)); } } o.castShadow = cast; o.receiveShadow = recv; o.layers.set(layer); o.computeBoundingSphere(); o.instanceMatrix.onUpload(dropCopy); if (colors) o.instanceColor.onUpload(dropCopy); scene.add(o); const c = o.boundingSphere; tiles.push({ near: o, far: null, x: c.center.x, z: c.center.z, r: c.radius, lod, mxd }); c.radius = c.radius * 1.3 + 30; return o; }
function flatTiled(geo, m, L, { colors, lod = 420, max: mxd = 1e9, size = 340, cast = false, recv = true, layer = 0 }) { const t = new Map(), out = []; for (let i = 0; i < L.length; i++) { const k = floor(L.v(i, 12) / size) * 65536 + floor(L.v(i, 14) / size); let q = t.get(k); if (!q) t.set(k, q = []); q.push(i); } for (const ids of t.values()) out.push(flatTile(geo, m, L, ids, colors, { lod, mxd, cast, recv, layer })); return out; }
const EMPTY = new Float32Array(0);
function instanced(geo, m, mats, { cast = false, recv = true, layer = 0, colors = null } = {}) {
  const o = new THREE.InstancedMesh(geo, m, mats.length); mats.forEach((k, i) => o.setMatrixAt(i, k)); if (colors) colors.forEach((k, i) => o.setColorAt(i, _c.set(k)));
  o.castShadow = cast; o.receiveShadow = recv; o.layers.set(layer); o.computeBoundingSphere(); scene.add(o); return o;
}
/* Same, split into 340 m tiles so off-screen tiles are culled; `far` is a cheap stand-in beyond `lod` metres */
const tiles = []; let lodK = 1;
function tiled(geo, m, mats, { colors, far = null, lod = 420, max: mxd = 1e9, size = 340, place = null, ...o } = {}) {
  if (mats instanceof Mats) return flatTiled(geo, m, mats, { colors, lod, max: mxd, size, ...o });
  const t = new Map(); mats.forEach((k, i) => { const e = k.elements, key = floor(e[12] / size) + ',' + floor(e[14] / size); (t.get(key) || t.set(key, []).get(key)).push(i); }); const out = [];
  for (const ids of t.values()) { const ms = ids.map(i => mats[i]), cs = colors && ids.map(i => colors[i]), near = instanced(geo, m, ms, { ...o, colors: cs }), c = near.boundingSphere, T = { near, far: far && instanced(far, m, ms, { ...o, cast: false, colors: cs }), x: c.center.x, z: c.center.z, r: c.radius, lod, mxd }; c.radius = c.radius * 1.3 + 30; tiles.push(T); out.push(near); if (place) ids.forEach((i, k) => place(i, near, k)); } return out;
}
/* the city is ~25,000 tiles; only the ones in range stay attached, so the renderer never walks the rest */
const LIVE = new THREE.Group(); LIVE.updateMatrixWorld = () => {}; let liveOn = false;
function goLive() { const S = new Set(); scene.updateMatrixWorld(true); for (const t of tiles) for (const o of [t.near, t.far]) if (o) { S.add(o); o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.parent = LIVE; } scene.children = scene.children.filter(o => !S.has(o)); scene.add(LIVE); liveOn = true; }
function updateLOD(x, z) { scanLOD(x, z); if (liveOn) { const L = LIVE.children; L.length = 0; for (const t of tiles) { if (t.near.visible) L.push(t.near); if (t.far && t.far.visible) L.push(t.far); } } }
function scanLOD(x, z) { for (const t of tiles) { const d = hypot(t.x - x, t.z - z) - t.r; t.near.visible = d < (t.far ? t.lod : t.mxd * lodK * viewK); if (t.far) t.far.visible = !t.near.visible; } }
function textTex(w, h, draw) { const [c, g] = mkCanvas(w, h); draw(g, w, h); return tex(c, { repeat: false }); }
function sign(x, y, z, w, h, ry, t, glow = 1, parent = ROOT) {
  const o = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .02 })); o.material.color.setScalar(glow);
  o.scale.set(w, h, 1); o.position.set(x, y, z); o.rotation.y = ry; parent.add(o); return o;
}

/* ---- collision: spatial hash of boxes and circles ---- */
const CELL = 24, grid = new Map();
const cellsOf = (x0, x1, z0, z1, f) => { for (let i = floor(x0 / CELL); i <= floor(x1 / CELL); i++) for (let j = floor(z0 / CELL); j <= floor(z1 / CELL); j++) f(i * 4096 + j); };
const put = o => cellsOf(o.x0 - 2.3, o.x1 + 2.3, o.z0 - 2.3, o.z1 + 2.3, k => { let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); });
const solidBox = (x, z, w, d, h = 50, ang = 0) => { const c = abs(cos(ang)), n = abs(sin(ang)), ex = (w * c + d * n) / 2, ez = (w * n + d * c) / 2, o = { x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, h, x, z, hw: w / 2, hd: d / 2, c: cos(ang), s: sin(ang) }; put(o); return o; }; // ang: heading of the w axis in the x-z plane
const boxNear = (o, x, z, out) => { const dx = x - o.x, dz = z - o.z, u = clamp(dx * o.c + dz * o.s, -o.hw, o.hw), v = clamp(-dx * o.s + dz * o.c, -o.hd, o.hd); out[0] = o.x + u * o.c - v * o.s; out[1] = o.z + u * o.s + v * o.c; return out; };
const inBox = (o, x, z, m = 0) => { const dx = x - o.x, dz = z - o.z; return abs(dx * o.c + dz * o.s) < o.hw + m && abs(-dx * o.s + dz * o.c) < o.hd + m; };
const solidPole = (x, z, r, extra) => { const o = { x0: x - r, x1: x + r, z0: z - r, z1: z + r, cx: x, cz: z, r, h: 9, ...extra }; put(o); return o; };
const near = (x, z, f) => { const a = grid.get(floor(x / CELL) * 4096 + floor(z / CELL)); if (a) for (const o of a) f(o); };
