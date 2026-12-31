/* =====================================================================
   6. GAME: input, cameras, HUD, menu, quality, main loop
   ===================================================================== */
const keys = {}, touch = {}, inp = { up: 0, down: 0, steer: 0, hand: 0, nitro: 0 };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dwk-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dwk-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const cars = {}; let car, mode = 'load', camMode = 0, swoop = 0, orbitA = 2.4, time = 0, quality = 3, autoQ = true;
const SHOW = { x: 0, z: 0, yaw: 0 };
const CAMS = ['Chase', 'Cockpit', 'Bumper', 'Cinematic'];

/* ---- post-processing ---- */
let composer, bloom, grade;
function buildPost() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }); composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;uniform highp sampler2D tDiffuse;
    bool bad(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
    vec3 get(vec2 p){vec3 c=texture2D(tDiffuse,p).rgb;return bad(c.r)||bad(c.g)||bad(c.b)?vec3(-1.):clamp(c,0.,40.);}
    void main(){vec3 c=get(v);if(c.r<0.){vec2 e=1./vec2(textureSize(tDiffuse,0));vec3 s=vec3(0.);float n=0.;for(int i=0;i<4;i++){vec3 q=get(v+e*(i<2?vec2(float(i*2-1),0.):vec2(0.,float(i*2-5))));if(q.r>=0.){s+=q;n+=1.;}}c=n>0.?s/n:vec3(0.);}gl_FragColor=vec4(c,1.);}` }));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .32, .6, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
  grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, sp: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float sp,t;
    void main(){vec2 c=v-vec2(.5,.52);float r=dot(c,c);vec3 a=texture2D(tDiffuse,v).rgb;
     if(sp>.01){float m=smoothstep(.05,.5,r)*sp;for(float i=1.;i<6.;i++)a+=texture2D(tDiffuse,v-c*i*.013*m).rgb;a/=6.;a.r=mix(a.r,texture2D(tDiffuse,v-c*.009*m).r,.6);a.b=mix(a.b,texture2D(tDiffuse,v+c*.009*m).b,.6);}
     float l=dot(a,vec3(.3,.59,.11));a=mix(vec3(l),a,1.14);a=mix(a,a*a*(3.-2.*a),.16);a+=vec3(.012,.004,.02)*(1.-l);a*=1.-r*.34;
     a+=(fract(sin(dot(v*917.,vec2(12.9898,78.233)))*43758.5453)-.5)*.007;gl_FragColor=vec4(a,1.);}` }); composer.addPass(grade);
}
const Q = MOBILE ? [{ n: 'Low', pr: 1.2, sh: 1024, bl: 0, rf: 0, k: .5 }, { n: 'Medium', pr: 1.6, sh: 1024, bl: 0, rf: 0, k: .75 }, { n: 'High', pr: 2, sh: 2048, bl: 1, rf: 0, k: 1 }, { n: 'Ultra', pr: 2.5, sh: 2048, bl: 1, rf: 1, k: 1 }] : [{ n: 'Low', pr: .9, sh: 1024, bl: 0, rf: 0, k: .5 }, { n: 'Medium', pr: 1.1, sh: 1024, bl: 1, rf: 0, k: .75 }, { n: 'High', pr: 1.5, sh: 2048, bl: 1, rf: 1, k: 1 }, { n: 'Ultra', pr: 2, sh: 4096, bl: 1, rf: 1, k: 1.3 }];
function setQuality(q) { quality = q; const k = Q[q]; lodK = k.k; if (sunLight.shadow.mapSize.x !== k.sh) { sunLight.shadow.mapSize.setScalar(k.sh); sunLight.shadow.map?.dispose(); sunLight.shadow.map = null; } bloom.enabled = !!k.bl; useProbe(!!k.rf); resize(); }
function resize() { const w = innerWidth, h = innerHeight, pr = min(devicePixelRatio || 1, Q[quality].pr); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); bloom.setSize(w * pr / 2, h * pr / 2); camera.aspect = w / h; camera.updateProjectionMatrix(); const f = h * pr; smoke.o.material.uniforms.h.value = sparks.o.material.uniforms.h.value = f; }
/* live reflections: the cube is drawn one face per frame off-screen and only swapped in when complete */
let probe, probeRT, pmrem, probeEnv = null, face = 0, probeOn = false, probeAt = V3(1e9), pFresh = false;
const setEnv = e => { for (const c of Object.values(cars)) for (const m of [c.paint, c.glass, c.mats.chrome, c.mats.paint2]) if (m.envMap !== e) { const was = !!m.envMap; m.envMap = e; if (was !== !!e) m.needsUpdate = true; } };
function useProbe(on) { probeOn = on; if (!on) { setEnv(null); probeAt.set(1e9, 0, 0); } }
function buildProbe() { probeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }); probe = new THREE.CubeCamera(.5, 700, probeRT); scene.add(probe); pmrem = new THREE.PMREMGenerator(renderer); }
function updateProbe(all) {
  if (!probeOn) return; if (face === 0 && !all) { if (hypot(S.x - probeAt.x, S.z - probeAt.z) < 7) return; } if (face === 0) { probeAt.set(S.x, 0, S.z); probe.position.set(S.x, S.y + 1, S.z); probe.updateMatrixWorld(true); }
  car.root.visible = false; const a = renderer.getRenderTarget(); if (probe.coordinateSystem === null) { probe.update(renderer, scene); face = 5; } else { renderer.setRenderTarget(probeRT, face); renderer.render(scene, probe.children[face]); } car.root.visible = true; renderer.setRenderTarget(a); if (++face >= 6) { face = 0; const old = probeEnv; probeEnv = pmrem.fromCubemap(probeRT.texture); setEnv(probeEnv.texture); old?.dispose(); } }

/* ---- real lights that follow the player ---- */
let spots = [], lampL = [], flash, cabL;
function buildLights() {
  for (let i = 0; i < 2; i++) { const s = new THREE.SpotLight(0xdce8ff, 120, 95, .5, 1, 1.35); scene.add(s, s.target); spots.push(s); } for (let i = 0; i < (MOBILE ? 1 : 3); i++) { const p = new THREE.PointLight(0xffa860, 0, 30, 1.5); scene.add(p); lampL.push(p); } flash = new THREE.PointLight(0xff8a3a, 0, 13, 1.6); scene.add(flash); cabL = new THREE.PointLight(0xffffff, .6, 2.4, 1.7); scene.add(cabL);
}
let lampT = 0, nearL = [];
function updateLights(dt) {
  car.root.updateMatrixWorld(true); car.HL.forEach((h, i) => { const s = spots[i & 1]; if (i > 1) return; s.position.set(...h).applyMatrix4(car.body.matrixWorld); s.target.position.set(h[0] * 1.6, h[1] - 1.55, h[2] + 26).applyMatrix4(car.body.matrixWorld); s.target.updateMatrixWorld(); });
  if ((lampT -= dt) < 0) { lampT = .15; updateLOD(camera.position.x, camera.position.z); nearL = lampPos.filter(l => !l.fall && abs(l.x - S.x) < 60 && abs(l.z - S.z) < 60).sort((a, b) => hypot(a.x - S.x, a.z - S.z) - hypot(b.x - S.x, b.z - S.z)); }
  lampL.forEach((p, i) => { const l = nearL[i]; if (!l) { p.intensity = 0; return; } const sd = l.both ? sgn((S.x - l.x) * l.dz - (S.z - l.z) * l.dx) || 1 : -1; p.position.set(l.x + l.dz * sd * 2.8, 8.9, l.z - l.dx * sd * 2.8); p.intensity = 60 * smooth(46, 12, hypot(l.x - S.x, l.z - S.z)); });
  sunLight.target.position.set(S.x, 0, S.z).addScaledVector(_v.set(sin(S.yaw), 0, cos(S.yaw)), 18); sunLight.position.copy(sunLight.target.position).addScaledVector(SUN, 260); sunLight.target.updateMatrixWorld();
}

/* ---- car swap ---- */
function setCar(id, quiet) { if (car) { car.root.visible = false; cars[car.id].flames.forEach(f => f.visible = false); } car = cars[id]; car.root.visible = true; S.y += .12; S.vy = 0; S.gear = max(1, min(S.gear, 7)); S.wh.fill(ground(S.x, S.z).h); document.documentElement.style.setProperty('--ac', car.d.accent); ambUI(); audio.setCar(id); store.set('car2', id); document.querySelectorAll('[data-car]').forEach(b => { b.classList.toggle('sel', b.dataset.car === id); if (b.dataset.car === id && b.classList.contains('card')) b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); b.setAttribute('aria-pressed', b.dataset.car === id); }); if (!quiet && mode === 'drive') { toast(car.d.name); for (let i = 0; i < 14; i++) sparks.emit(S.x + rr(-1, 1), S.y + rr(.3, 1.2), S.z + rr(-2, 2), rr(-2, 2), rr(1, 4), rr(-2, 2), .5, .14, .02, 1.5, 1, .6, 1, 6); } }
function ambUI() { document.documentElement.style.setProperty('--amb', '#' + new THREE.Color(AMB[car.ambI][1]).getHexString()); $('ambL').textContent = AMB[car.ambI][0]; document.querySelectorAll('[data-amb]').forEach(b => b.classList.toggle('sel', +b.dataset.amb === car.ambI)); }
function cycleAmb(i) { setAmb(car, i ?? (car.ambI + 1) % AMB.length); ambUI(); if (mode === 'drive') toast('Cabin light: ' + AMB[car.ambI][0]); }
let toastT; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 1500); }

/* ---- UI ---- */
function buildUI() {
  $('cards').insertAdjacentHTML('afterbegin', CAR_IDS.map(id => { const d = CARS[id]; return `<button class="card glass" data-car="${id}" style="--c:${d.accent}"><h2>${d.name}</h2><p>${d.tag}</p>${Object.entries(d.stats || {}).map(([k, [v, f]]) => `<div class="st"><span>${k}</span><i style="--v:${f * 100}%"></i><b>${v}</b></div>`).join('')}</button>`; }).join(''));
  $('pills').innerHTML = CAR_IDS.map((id, i) => `<button data-car="${id}" title="${i + 1}">${CARS[id].name.split(' ')[0]}</button>`).join(''); $('dots').insertAdjacentHTML('beforeend', AMB.map(([n, c], i) => `<button data-amb="${i}" aria-label="${n}" title="${n}" style="--d:#${c.toString(16).padStart(6, '0')}"></button>`).join(''));
  document.querySelectorAll('[data-car]').forEach(b => b.onclick = () => { setCar(b.dataset.car); b.blur(); }); document.querySelectorAll('[data-amb]').forEach(b => b.onclick = () => cycleAmb(+b.dataset.amb));
  const click = (id, f) => $(id).onclick = e => { f(); e.currentTarget.blur(); }; click('drive', startDrive); click('bCam', nextCam); click('bAmb', () => cycleAmb()); click('bMute', toggleMute); $('map').onclick = () => toggleMap(); click('bMap', () => toggleMap()); click('bMenu', openMenu); click('bHelp', () => $('help').classList.toggle('on')); click('bQ', () => { const o = autoQ ? 3 : quality - 1; if (o < 0) { autoQ = true; fpsAcc = fpsN = 0; } else { autoQ = false; setQuality(o); } $('bQ').textContent = 'Graphics: ' + (autoQ ? 'Auto' : Q[quality].n); });
  const keymap = 0, map = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = map[e.code]; if (k) { if (mode === 'drive' || k !== 'hand') e.preventDefault(); keys[k] = 1; } if (e.repeat) return; if (bigMap && e.code === 'Escape') { toggleMap(); return; } if (/^Digit[1-6]$/.test(e.code)) setCar(CAR_IDS[e.code[5] - 1]); else if (e.code === 'KeyL') cycleAmb(); else if (e.code === 'KeyM') toggleMap(); else if (e.code === 'KeyX') toggleMute(); else if (mode === 'menu' && e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON') startDrive(); else if (mode === 'drive') { if (e.code === 'KeyC') nextCam(); else if (e.code === 'KeyR') { resetToRoad(); snapCam = true; toast('Back on the road'); } else if (e.code === 'Escape') openMenu(); } });
  addEventListener('keyup', e => { const k = map[e.code]; if (k) keys[k] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in touch) touch[k] = 0; });
  document.querySelectorAll('#touch button').forEach(b => { const k = b.dataset.k, on = v => e => { e.preventDefault(); touch[k] = v; b.classList.toggle('dn', !!v); if (v) try { b.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } }; b.addEventListener('pointerdown', on(1)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, on(0)); b.addEventListener('contextmenu', e => e.preventDefault()); });
  if (MOBILE) document.body.classList.add('touch'); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); audio.start(); }); addEventListener('keydown', () => audio.start()); addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (!audio.ctx) return; document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); });
}
function toggleMute() { audio.mute(!audio.muted); $('wav').setAttribute('d', audio.muted ? 'M16 9l6 6M22 9l-6 6' : 'M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12'); toast(audio.muted ? 'Sound off' : 'Sound on'); }
function nextCam() { camMode = (camMode + 1) % 4; $('camL').textContent = CAMS[camMode]; snapCam = true; toast(CAMS[camMode] + ' camera'); }
let swFrom = null, snapCam = true;
function startDrive() { audio.start(); mode = 'drive'; swoop = 1; swFrom = { p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov }; camMode = 0; $('camL').textContent = CAMS[0]; snapCam = true; $('menu').classList.remove('on'); $('hud').classList.add('on'); toast(MOBILE ? 'Hold GAS to go' : 'W to go. Space to drift.'); }
function openMenu() { if (bigMap) toggleMap(); mode = 'menu'; place(SHOW.x, SHOW.z, SHOW.yaw); S.wrot = S.wrotR = 0; S.nos = 1; car.flames.forEach(f => f.visible = false); $('hud').classList.remove('on'); $('menu').classList.add('on'); for (const k in keys) keys[k] = 0; for (const t of traffic) if (hypot(t.x - S.x, t.z - S.z) < 9) spawn(t); }

/* ---- maps: minimap, dash navigation and the full labelled map ---- */
const mapC = $('map').firstElementChild, mx = mapC.getContext('2d'), MS = MOBILE ? .36 : .5, MO = [2760, 3920]; let mapBase = null, route = [], way = null, bigMap = false;
const RCOL = ['#f0a35a', '#f0a35a', '#f3c98b', '#e9e4ee', '#aaa3ba'];
function paintMap(g, z, detail) { // world metres; caller sets the transform
  for (const a of areas) { g.fillStyle = a.k === 'w' ? '#2c5a86' : a.k === 'g' ? '#2f5a35' : '#28502f'; g.beginPath(); a.P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.fill(); }
  if (detail) { g.fillStyle = '#3c3654'; for (const b of stock) { g.save(); g.translate(b.x, b.z); g.rotate(b.t); g.fillRect(-b.w / 2, -b.d / 2, b.w, b.d); g.restore(); } }
  g.lineCap = g.lineJoin = 'round'; for (const pass of [0, 1]) for (let c = 9; c >= 0; c--) for (const e of edges) { if (e.c !== c) continue; const w = max(e.hw * 2, (c > 4 ? 1.2 : c > 3 ? 2 : c > 2 ? 3 : 4) / z); g.strokeStyle = pass ? RCOL[c > 4 ? 4 : c] : '#17132a'; g.lineWidth = pass ? w : w + 2.5 / z; g.beginPath(); e.path.p.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
  g.strokeStyle = '#3d8bff'; g.lineWidth = max(7, 3 / z); g.beginPath(); METRO.p.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke();
}
function buildMap() { const [c, g] = mkCanvas(MO[0] * 2 * MS, MO[1] * 2 * MS); g.fillStyle = '#1b1730'; g.fillRect(0, 0, c.width, c.height); g.setTransform(MS, 0, 0, MS, MO[0] * MS, MO[1] * MS); paintMap(g, .9, true); mapBase = c; }
const arrowAt = (g, x, y, a, s, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = s * .18; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .7, s * .75); g.lineTo(0, s * .36); g.lineTo(-s * .7, s * .75); g.closePath(); g.fill(); g.stroke(); g.restore(); };
const tag = (g, t, x, y, sz, c, a = 'center') => { g.font = `600 ${sz}px "Saira Semi Condensed",sans-serif`; g.textAlign = a; g.textBaseline = 'middle'; g.lineWidth = sz * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(18,14,34,.92)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
let mapT = 0;
function drawMap() {
  if ((mapT ^= 1) && !MOBILE) return; const W = 424, z = .82 / (1 + abs(S.u) / 60), k = z / MS, c = W / 2, big = document.body.classList.contains('touch') ? 1.7 : 1; mx.fillStyle = '#1b1730'; mx.fillRect(0, 0, W, W); mx.save(); mx.translate(c, c); mx.scale(k, k); mx.drawImage(mapBase, -(S.x + MO[0]) * MS, -(S.z + MO[1]) * MS); mx.restore();
  if (route.length) { mx.strokeStyle = '#5fc0ff'; mx.lineWidth = 9; mx.lineJoin = 'round'; mx.beginPath(); route.forEach((p, i) => i ? mx.lineTo(c + (p[0] - S.x) * z, c + (p[1] - S.z) * z) : mx.moveTo(c + (p[0] - S.x) * z, c + (p[1] - S.z) * z)); mx.stroke(); }
  mx.fillStyle = '#ffe9a8'; for (const t of traffic) { const x = c + (t.x - S.x) * z, y = c + (t.z - S.z) * z; if (x > 0 && x < W && y > 0 && y < W) mx.fillRect(x - 3, y - 3, 6, 6); }
  const put = (o, n, col, sz) => { const x = c + (o.x - S.x) * z, y = c + (o.z - S.z) * z; if (x < 4 || x > W - 4 || y < 14 || y > W - 6) return; tag(mx, n, clamp(x, 46, W - 46), y - 14, sz * big, col); return [x, y]; };
  for (const s of SECTORS) put(s, s.n.replace('Sector', 'Sec'), '#cfc6e6', 20); for (const s of STATIONS) { const p = put(s, s.n.replace('Dwarka Sector', 'Metro'), '#9cc4ff', 17); if (p) { mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(...p, 5, 0, 7); mx.fill(); } } for (const s of POIS) if ('myu'.includes(s.k)) { const p = put(s, s.n.replace(' (IICC)', '').replace(' Mall', ''), '#ffc7e2', 20); if (p) { mx.fillStyle = '#ff8fd0'; mx.beginPath(); mx.arc(...p, 6, 0, 7); mx.fill(); } }
  if (way) { let x = c + (way.x - S.x) * z, y = c + (way.z - S.z) * z; const d = max(abs(x - c), abs(y - c)); if (d > 192) { x = c + (x - c) / d * 192; y = c + (y - c) / d * 192; } mx.fillStyle = '#5fc0ff'; mx.strokeStyle = '#fff'; mx.lineWidth = 3; mx.beginPath(); mx.arc(x, y, 9, 0, 7); mx.fill(); mx.stroke(); }
  arrowAt(mx, c, c, PI - S.yaw, 19, car.d.accent);
}
function placeName() { let b = null, bd = 260; for (const m of POIS.concat(STATIONS)) { const d = hypot(m.x - S.x, m.z - S.z) - (m.k === 'y' ? 150 : m.k === 'm' ? 60 : 0); if (d < bd) { bd = d; b = m; } } let s = SECTORS[0], sd = 1e9; for (const q of SECTORS) { const d = hypot(q.x - S.x, q.z - S.z); if (d < sd) { sd = d; s = q; } } roadGap(S.x, S.z); if (RQ.g < 1 && RQ.e && RQ.e.c < 2) return [S.x > 200 && S.z > 3050 ? 'Dwarka Expressway' : 'UER-II, ' + s.n, 'UER-II']; return [b ? 'Near ' + b.n + ', ' + s.n.replace('Sector', 'Sec') : s.n + ', Dwarka', s.n]; }

/* shortest legal route over the real road graph */
function setWay(x, z) {
  way = { x, z }; const A = laneAt(S.x, S.z, S.yaw), B = laneAt(x, z, 0); if (!A || !B) return; const D = new Float64Array(nodes.length).fill(1e12), from = new Array(nodes.length), Q = []; const push = (n, d, f) => { if (d < D[n]) { D[n] = d; from[n] = f; let i = Q.length; Q.push([d, n]); while (i) { const p = i - 1 >> 1; if (Q[p][0] <= Q[i][0]) break; [Q[p], Q[i]] = [Q[i], Q[p]]; i = p; } } }, pop = () => { const t = Q[0], l = Q.pop(); if (Q.length) { Q[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[c][0] >= Q[i][0]) break; [Q[c], Q[i]] = [Q[i], Q[c]]; i = c; } } return t; };
  push(A.e.b, A.e.len - A.s, null); if (!A.e.one) push(A.e.a, A.s, null); while (Q.length) { const [d, n] = pop(); if (d > D[n]) continue; for (const e of nodes[n].e) { const c = e.len * [.6, .65, .9, 1, 1.15, 1.1, 1.1, 1.1, 1.1, 1.1][e.c]; if (e.a === n) push(e.b, d + c, [n, e, 1]); if (e.b === n && !e.one) push(e.a, d + c, [n, e, -1]); } }
  let end = D[B.e.a] < 1e12 ? B.e.a : null; if (!B.e.one && D[B.e.b] < (end === null ? 1e12 : D[end])) end = B.e.b; if (end === null) { route = []; return; } const segs = []; let n = end; while (from[n]) { const [p, e, d] = from[n]; segs.unshift(d > 0 ? e.path.p : e.path.p.slice().reverse()); n = p; } const first = n === A.e.b ? A.e.path.cut(A.s, A.e.len) : A.e.path.cut(0, max(.1, A.s)).reverse(), last = end === B.e.a ? B.e.path.cut(0, max(.1, B.s)) : B.e.path.cut(B.s, B.e.len).reverse(); route = first.concat(...segs, last); way.d = route.reduce((s, p, i) => i ? s + hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) : 0, 0);
}
function trimRoute() { if (!route.length) return; let bi = 0, bd = 1e9; for (let i = 1; i < min(route.length, 14); i++) { const [ax, az] = route[i - 1], [bx, bz] = route[i], dx = bx - ax, dz = bz - az, t = clamp(((S.x - ax) * dx + (S.z - az) * dz) / (dx * dx + dz * dz || 1)), d = hypot(S.x - ax - dx * t, S.z - az - dz * t); if (d < bd) { bd = d; bi = i; } } if (bi > 1) route.splice(0, bi - 1); if (hypot(way.x - S.x, way.z - S.z) < 45) { toast('You have arrived'); route = []; way = null; } else if (bd > 90) setWay(way.x, way.z); }

/* full-screen map: drag, pinch or scroll; tap to set a destination */
const BM = { x: 0, z: 0, k: .2, p: new Map(), moved: 0, raf: 0 };
const BIGPOI = { m: ['#ff8fd0', 'Mall'], y: ['#ffc46b', ''], u: ['#c7b3ff', ''], h: ['#ff9a9a', ''], p: ['#9ab8ff', ''], t: ['#ffd9a0', ''], s: ['#a8e0c0', ''] };
function drawBig() {
  BM.raf = 0; const c = $('bigc'), g = c.getContext('2d'), pr = min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (c.width !== W * pr || c.height !== H * pr) { c.width = W * pr; c.height = H * pr; } const k = BM.k, X = x => (x - BM.x) * k + W / 2, Y = z => (z - BM.z) * k + H / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1b1730'; g.fillRect(0, 0, c.width, c.height); g.setTransform(pr * k, 0, 0, pr * k, pr * (W / 2 - BM.x * k), pr * (H / 2 - BM.z * k)); paintMap(g, k, k > .13);
  if (route.length) { g.strokeStyle = '#5fc0ff'; g.lineWidth = 6 / k; g.beginPath(); route.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); } g.setTransform(pr, 0, 0, pr, 0, 0); const used = [], fit = (x, y, w, h) => { if (x < -w || x > W + w || y < 0 || y > H) return false; for (const u of used) if (abs(u[0] - x) < (u[2] + w) / 2 && abs(u[1] - y) < (u[3] + h) / 2) return false; used.push([x, y, w, h]); return true; };
  const put = (o, t, sz, col, dot) => { const x = X(o.x), y = Y(o.z), w = t.length * sz * .5, oy = dot ? sz * .95 : 0; if (!fit(x, y + oy, w, sz * 1.1)) { if (dot && k > .12) { g.fillStyle = dot; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } return; } if (dot) { g.fillStyle = dot; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke(); } tag(g, t, x, y + oy, sz, col); };
  for (const p of POIS) if ('my'.includes(p.k)) put(p, p.n, 15, '#fff', BIGPOI[p.k][0]); for (const s of STATIONS) put(s, k > .1 ? s.n : s.n.replace('Dwarka Sector ', 'Metro S'), 13.5, '#a9ccff', '#2f7bff'); for (const s of SECTORS) put(s, k > .09 ? s.n : s.n.replace('Sector ', 'S'), k > .2 ? 21 : 16, '#d9d0f0'); for (const a of areas) if (a.n && k > .11) put({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }, a.n, 13, a.k === 'w' ? '#a6d4ff' : '#a9e0a4'); if (k > .1) for (const r of ROADS) put(r, r.n, 13, '#ffd9ae'); if (k > .14) for (const p of POIS) if (!'my'.includes(p.k)) put(p, p.n, 13, '#f0e8f6', BIGPOI[p.k][0]);
  if (way) { const x = X(way.x), y = Y(way.z); g.fillStyle = '#5fc0ff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y - 13, 9, PI * .8, PI * 2.2); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke(); } arrowAt(g, X(S.x), Y(S.z), PI - S.yaw, 14, car.d.accent);
  const m = [100, 200, 500, 1000, 2000].find(v => v * k > 70) || 2000; g.fillStyle = '#fff'; g.fillRect(18, H - 24, m * k, 3); tag(g, m < 1000 ? m + ' m' : m / 1000 + ' km', 18, H - 36, 13, '#fff', 'left'); $('mapInfo').textContent = way ? (way.d ? (way.d / 1000).toFixed(1) + ' km by road' : 'No road route there') : 'Tap anywhere to set a destination';
  $('goThere').hidden = !way; $('clearWay').hidden = !way;
}
const redraw = () => { if (bigMap && !BM.raf) BM.raf = requestAnimationFrame(drawBig); };
function toggleMap() { if (mode !== 'drive') return; bigMap = !bigMap; $('bigmap').classList.toggle('on', bigMap); for (const k in keys) keys[k] = 0; if (bigMap) { BM.x = S.x; BM.z = S.z; BM.k = innerWidth < 700 ? .13 : .2; drawBig(); } }
{ const c = $('bigc'), at = e => [(e.clientX - innerWidth / 2) / BM.k + BM.x, (e.clientY - innerHeight / 2) / BM.k + BM.z], zoom = (f, cx, cy) => { const k = clamp(BM.k * f, .045, 1.4), wx = (cx - innerWidth / 2) / BM.k + BM.x, wz = (cy - innerHeight / 2) / BM.k + BM.z; BM.x = wx - (cx - innerWidth / 2) / k; BM.z = wz - (cy - innerHeight / 2) / k; BM.k = k; redraw(); };
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(exp(-e.deltaY * .0014), e.clientX, e.clientY); }, { passive: false });
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } BM.p.set(e.pointerId, [e.clientX, e.clientY]); if (BM.p.size === 1) BM.moved = 0; });
  c.addEventListener('pointermove', e => { const p = BM.p.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (BM.p.size === 1) { BM.x -= dx / BM.k; BM.z -= dy / BM.k; } else { const o = [...BM.p].find(q => q[0] !== e.pointerId)[1], a = hypot(p[0] - o[0], p[1] - o[1]), b = hypot(e.clientX - o[0], e.clientY - o[1]); if (a > 5) zoom(b / a, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); } BM.moved += abs(dx) + abs(dy); p[0] = e.clientX; p[1] = e.clientY; redraw(); });
  const up = e => { if (BM.p.delete(e.pointerId) && !BM.p.size && BM.moved < 8 && e.type === 'pointerup') { setWay(...at(e)); redraw(); } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  $('goThere').onclick = () => { const b = laneAt(way.x, way.z, S.yaw); place(b.x, b.z, b.yaw); snapCam = true; route = []; way = null; for (const t of traffic) if (hypot(t.x - S.x, t.z - S.z) < 14) spawn(t); toggleMap(); toast('Welcome to ' + placeName()[1]); }; $('clearWay').onclick = () => { way = null; route = []; redraw(); }; $('closeMap').onclick = () => toggleMap(); $('zIn').onclick = () => zoom(1.5, innerWidth / 2, innerHeight / 2); $('zOut').onclick = () => zoom(.67, innerWidth / 2, innerHeight / 2); }

/* ---- HUD ---- */
let hudT = 0, driftS = 0, driftT = 0, here = ['Sector 14', 'Sector 14'];
function hud(dt) {
  const kmh = floor(abs(S.u) * 3.6 + .4), P = car.d.ph, f = clamp(S.rpm / P.red); $('spd').textContent = kmh; $('gear').textContent = S.gear < 0 ? 'R' : S.gear; $('rpm').style.strokeDasharray = `${f * 100} 200`; $('dash').classList.toggle('flash', f > .93 && (time * 14 | 0) % 2 === 0); $('nos').setAttribute('width', 128 * S.nos);
  if ((hudT -= dt) < 0) { hudT = .3; here = placeName(); trimRoute(); if ($('badge').textContent !== here[0]) $('badge').textContent = here[0]; } drawMap();
  if (abs(S.slipR) > .16 && S.u > 9 && S.contact > .5) { driftS += abs(S.slipR) * S.u * dt * 34; driftT = 1.1; } else if ((driftT -= dt) < 0) driftS = 0; const show = driftS > 120; $('drift').style.opacity = show ? 1 : 0; if (show) $('drift').textContent = 'Drift ' + floor(driftS).toLocaleString('en-IN');
}

/* ---- cameras ---- */
const cp = V3(), ct = V3(), cq = new THREE.Quaternion(), lm = new THREE.Matrix4(); let camK = 1, cYaw = 0, shake = 0, fov = 60, near0 = .25;
function blocked(x, y, z) { let b = false; near(x, z, o => { if (o.hw && y < o.h && inBox(o, x, z, .3)) b = true; }); return b; }
function updateCamera(dt) {
  const sn = sin(S.yaw), cs = cos(S.yaw), sp = abs(S.u), wide = clamp(1.25 - camera.aspect, 0, .8); const tall = car.d.ph.h > .5; let f = 60, nr = .25; const eased = dt > 0;
  if (mode !== 'drive') { orbitA += dt * .16; const r = (car.d.L * 2 + 2.3) * (1 + wide * 1.25), h = 1.55 + .5 * sin(orbitA * .7); cp.set(S.x + sin(orbitA) * r, h + .1, S.z + cos(orbitA) * r); ct.set(S.x, wide > 0 ? .1 : .42, S.z); f = 46; cYaw = S.yaw; camera.position.copy(cp); camera.up.set(0, 1, 0); camera.lookAt(ct); }
  else if (camMode === 1 || camMode === 2) { car.root.updateMatrixWorld(true); if (camMode === 1) { cp.copy(car.eye); cp.x += clamp(S.ay * .0028, -.04, .04); cp.z += clamp(-S.ax * .0028, -.04, .03); ct.set(cp.x + S.steer * .9, cp.y - .42, cp.z + 4); f = 70 + 6 * smooth(20, 100, sp) + wide * 14; nr = .05; } else { cp.set(0, tall ? .8 : .5, car.d.L + .22); ct.set(0, cp.y - .1, car.d.L + 8); f = 70 + 14 * smooth(20, 110, sp); } camera.position.copy(cp).applyMatrix4(car.body.matrixWorld); ct.applyMatrix4(car.body.matrixWorld); camera.up.set(0, 1, 0).applyQuaternion(cq.setFromRotationMatrix(car.body.matrixWorld)); camera.lookAt(ct); cYaw = S.yaw; }
  else if (camMode === 3) { orbitA += dt * .22; const r = 8.6 * (1 + wide * .6); cp.set(S.x + sin(orbitA) * r, S.y + 1.7 + 1.1 * sin(orbitA * .53), S.z + cos(orbitA) * r); camera.position.copy(cp); camera.up.copy(UP); camera.lookAt(ct.set(S.x, S.y + .6, S.z)); f = 48; cYaw = S.yaw; }
  else { const vy = sp > 4 && S.u > 0 ? atan2(S.vx, S.vz) : S.yaw, want = S.yaw + clamp(atan2(sin(vy - S.yaw), cos(vy - S.yaw)), -.9, .9) * .55; if (snapCam) cYaw = want; cYaw += atan2(sin(want - cYaw), cos(want - cYaw)) * (1 - exp(-6.2 * dt));
    let r = car.d.L + (tall ? 3.9 : 3.55) + clamp(S.ax * .055, -.55, .75) + smooth(30, 110, sp) * .7 + wide * 1.6; const h = (tall ? 2.1 : 1.7) + wide * .5, sy = S.y * .8; let k = 1; for (let i = 1; i <= 5; i++) if (blocked(S.x - sin(cYaw) * r * i / 5, h, S.z - cos(cYaw) * r * i / 5)) { k = max(.5, (i - 1) / 5); break; } camK = snapCam ? k : damp(camK, k, k < camK ? 14 : 2.5, dt); r *= camK;
    cp.set(S.x - sin(cYaw) * r, sy + h, S.z - cos(cYaw) * r); ct.set(S.x + sin(cYaw) * 4 + sn * 1.2, sy + 1.0, S.z + cos(cYaw) * 4 + cs * 1.2); camera.position.copy(cp); camera.up.set(0, 1, 0); camera.lookAt(ct); camera.rotateZ(clamp(S.ay * -.0016, -.03, .03)); f = 60 + 24 * smooth(18, 112, sp) + (S.boost ? 7 : 0) + wide * 12; }
  if (shake > .002) { shake *= exp(-6 * dt); camera.position.x += rr(-1, 1) * shake * .12; camera.position.y += rr(-1, 1) * shake * .12; } if (mode === 'drive' && camMode !== 1 && sp > 55) camera.position.y += sin(time * 71) * .0045 * smooth(55, 110, sp);
  fov = snapCam ? f : damp(fov, f, 4.5, dt); snapCam = false;
  if (swoop > 0 && eased) { swoop = max(0, swoop - dt / 1.7); const t = 1 - swoop, e = t * t * (3 - 2 * t); camera.position.set(lerp(swFrom.p.x, camera.position.x, e), lerp(swFrom.p.y, camera.position.y, e) + sin(e * PI) * 1.7, lerp(swFrom.p.z, camera.position.z, e)); const cx = camera.position.x - S.x, cz = camera.position.z - S.z, d = hypot(cx, cz), R = 4.4; if (d < R) { const a = d > .1 ? atan2(cx, cz) : S.yaw + 1.6; camera.position.x = S.x + sin(a) * R; camera.position.z = S.z + cos(a) * R; } camera.lookAt(lerp(S.x, ct.x, e), lerp(.5, ct.y, e), lerp(S.z, ct.z, e)); fov = lerp(swFrom.f, f, e); }
  if (abs(camera.fov - fov) > .01 || camera.near !== nr) { camera.fov = fov; camera.near = nr; camera.updateProjectionMatrix(); }
}

/* ---- car visuals, exhaust, smoke ---- */
let pops = [], flameK = 0; const _m2 = new THREE.Matrix4();
function syncCar(dt) {
  const c = car; c.root.position.set(S.x, 0, S.z); c.root.rotation.y = S.yaw; c.body.position.y = S.y; c.body.rotation.set(-S.p, 0, S.q); c.ao.position.y = max(...S.wh) + .035; c.ao.material.opacity = .92 * clamp(1 - (S.y - S.wh[0]) * 1.4);
  $('hud').classList.toggle('inside', camMode === 1); c.seat.visible = mode !== 'drive' || camMode !== 1; c.wheels.forEach((w, i) => { w.g.position.y = c.d.r + max(S.wh[i], S.y + w.z * S.p + w.x * S.q - .12); w.g.rotation.y = w.front ? S.steer * 1.05 : 0; w.spin.rotation.x = (w.front ? S.wrot : S.wrotR) * w.s; }); c.sw.matrixAutoUpdate = false; c.sw.matrix.makeRotationX(c.tilt).multiply(_m.makeRotationZ(-S.steer * 4.6)).multiply(_m2.makeRotationX(-c.tilt)); c.sw.matrixWorldNeedsUpdate = true;
  const br = S.brk > .1 || S.hand > .3; c.tailM.color.setRGB(br ? 7.5 : 1.7, br ? .22 : .04, br ? .2 : .05); const inside = camMode === 1 && mode === 'drive'; c.cones.forEach(m => m.visible = mode !== 'drive' ? camera.aspect > 1.1 : camMode === 0 || camMode === 3); cabL.position.copy(c.ambP).applyMatrix4(c.body.matrixWorld); cabL.color.set(AMB[c.ambI][1]); cabL.intensity = inside ? (c.d.m === 'concept' ? 1.1 : .42) : .5; c.glass.specularIntensity = c.glass.clearcoat = inside ? 0 : 1; c.glass.opacity = inside ? .05 : c.d.m === 'concept' ? .74 : .6; if (inside && (scrT -= dt) < 0) { scrT = .05; drawCluster(c, { rpm: S.rpm, red: c.d.ph.red, gear: S.gear < 0 ? 'R' : S.gear, kmh: floor(abs(S.u) * 3.6 + .4), nos: S.nos, place: here[1], brk: S.brk > .1 || S.hand > .3, g: hypot(S.ax, S.ay) / G, gx: S.ay / G, gz: S.ax / G }); }
}
function schedulePops(n, t0, sp, v) { let t = t0; for (let i = 0; i < n; i++) { pops.push({ t, v: v * rr(.55, 1) }); t += rr(.035, sp); } }
function fxUpdate(dt) {
  const P = car.d.ph; for (const e of events.splice(0)) { if (e === 'up') { if (S.rpm > P.red * .6 && S.thr > .5) schedulePops(1 + (rnd() * 2.4 | 0), .02, .07, 1); } else if (e === 'lift') schedulePops(3 + (rnd() * 5 | 0), .06, .17, 1); else if (e === 'down') { if (S.brk > .4 && S.rpm > P.red * .4) schedulePops(1 + (rnd() * 2 | 0), .04, .1, .7); } else if (e.hit) { audio.crash(e.hit); shake = min(1.6, shake + e.hit * .09); if (e.x !== undefined) for (let i = 0; i < min(26, e.hit * 3); i++) sparks.emit(e.x, .35 + rnd() * .5, e.z, rr(-4, 4) + S.vx * .35, rr(1, 5), rr(-4, 4) + S.vz * .35, rr(.3, .8), .09, .02, 5, 2.4, .7, 1, 12); } }
  for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; if ((p.t -= dt) <= 0) { audio.pop(p.v); flameK = max(flameK, p.v * 1.25); pops.splice(i, 1); for (let k = 0; k < 3; k++) { const ex = pickOf(car.EX), w = _v.set(ex[0], ex[1], ex[2]).applyMatrix4(car.body.matrixWorld); sparks.emit(w.x, w.y, w.z, S.vx * .8 - sin(S.yaw) * rr(2, 6) + rr(-1, 1), rr(0, 1.6), S.vz * .8 - cos(S.yaw) * rr(2, 6) + rr(-1, 1), .3, .07, .02, 5, 2.4, .6, 1, 6); } } }
  flameK *= exp(-13 * dt); const k = max(flameK, S.boost ? .85 + .25 * rnd() : 0); car.flames.forEach(f => { f.visible = k > .06; const u = f.material.uniforms; u.t.value = time; u.k.value = min(1.5, k * rr(.8, 1.2)); u.b.value = S.boost ? 1 : 0; const l = (S.boost ? .95 : .62) * k * rr(.75, 1.2); f.scale.set(.15 + .09 * k, .15 + .09 * k, l); });
  { const e = car.EX[0]; flash.position.set(0, .35, -car.d.L - 1.7).applyMatrix4(car.body.matrixWorld); flash.intensity = k > .06 ? 11 * k * rr(.9, 1.1) : 0; flash.color.setRGB(S.boost ? .35 : 1, .5, S.boost ? 1.3 : .2); }
  // tyre smoke and skids
  const sn = sin(S.yaw), cs = cos(S.yaw), spd = hypot(S.vx, S.vz), lat = smooth(.13, .42, abs(S.slipR)) * smooth(4, 12, spd), lf = smooth(.16, .42, abs(S.slipF)) * smooth(6, 14, spd), wsp = S.spin * 1.7, lck = S.hand * smooth(3, 8, spd), abs1 = S.brk > .85 && spd > 9 ? .35 : 0, rear = S.contact > .4 ? clamp(max(lat, wsp, lck * .8, abs1)) : 0, fr = S.contact > .4 ? clamp(max(lf, abs1)) : 0;
  car.wheels.forEach((w, i) => { const a = w.front ? fr : rear, x = S.x + sn * w.z + cs * w.x, z = S.z + cs * w.z - sn * w.x, y = S.wh[i]; skid(i, x, y + .025, z, S.surf === 2 ? 0 : a * .75, .12); const dirt = S.surf === 2 && spd > 5 ? .5 : 0; if (rnd() < (a > .25 ? a : 0) * dt * (MOBILE ? 24 : 52) + dirt * dt * 26) { const c = dirt ? [.32, .24, .17] : [.5, .42, .46]; smoke.emit(x, y + .15, z, S.vx * .18 + rr(-.8, .8), rr(.4, 1.3), S.vz * .18 + rr(-.8, .8), rr(.8, 1.7), .4, rr(1.7, 3.3), ...c, dirt ? .2 : .07 + .13 * a); } });
  if (SK.dirty) { SK.g.attributes.position.needsUpdate = SK.g.attributes.color.needsUpdate = true; SK.dirty = false; }
  if (mode === 'drive' && spd < 3 && rnd() < dt * 7) { const e = pickOf(car.EX), w = _v.set(e[0], e[1], e[2]).applyMatrix4(car.body.matrixWorld); smoke.emit(w.x, w.y, w.z, -sn * .7, .25, -cs * .7, 1.3, .1, .8, .6, .52, .56, .06); }
  smoke.update(dt); sparks.update(dt); const scr = S.surf < 2 ? clamp(max(lat, lf * .7, lck * .9, wsp * .8)) * S.contact : 0; audio.update(mode === 'drive' ? 1 : .32, S, scr, spd);
}

/* working rear-view mirror */
let mirT = 0; function drawMirror() { if (!mirRT || mode !== 'drive' || camMode !== 1 || (mirT ^= 1)) return; const c = car; mirCam.position.copy(c.mir).applyMatrix4(c.body.matrixWorld); _v.set(c.mir.x * .2, c.mir.y - 1.1, -30).applyMatrix4(c.body.matrixWorld); mirCam.up.set(0, 1, 0); mirCam.lookAt(_v); c.root.visible = false; const a = renderer.getRenderTarget(); renderer.setRenderTarget(mirRT); renderer.render(scene, mirCam); renderer.setRenderTarget(a); c.root.visible = true; }
/* ---- main loop ---- */
let last = 0, acc = 0, fpsAcc = 0, fpsN = 0, warmUp = 0, edgeT = 0; const STEP = 1 / 120;
function readInput(dt) { const k = n => keys[n] || touch[n] ? 1 : 0, on = mode === 'drive' && swoop < .75; inp.up = on ? k('up') : 0; inp.down = on ? k('down') : 0; inp.hand = on ? k('hand') : mode === 'menu' ? 1 : 0; inp.nitro = on ? k('nitro') : 0; const s = on ? k('left') - k('right') : 0; inp.steer = damp(inp.steer, s, s ? 5.5 : 9, dt); }
function tick(dt) {
  time += dt; simT += dt; readInput(dt); acc = min(acc + dt, STEP * 12); while (acc >= STEP) { physics(car, inp, STEP); acc -= STEP; }
  if (abs(S.x) > 2900 || abs(S.z) > 4000) { if (mode === 'drive') { if (!edgeT) toast('Edge of Dwarka. Turn around!'); edgeT += dt; if (abs(S.x) > 3300 || abs(S.z) > 4400 || edgeT > 9) { resetToRoad(); S.yaw += 0; snapCam = true; edgeT = 0; } } } else edgeT = 0;
  updateTraffic(dt, car, true); updateTrains(dt); updateSignals(simT); updateFallen(dt); syncCar(dt); updateLights(dt); fxUpdate(dt); updateCamera(dt); updatePlants(camera.position.x, camera.position.z);
  { const t = time % 110, x = 3600 - t * 66; plane.position.set(x, 520 - t * 3.6, 2600 - t * 10); plane.rotation.y = PI - .17; }
  skyUni.uT.value = time; for (const m of ledMat) m.uniforms.t.value = time; sky.position.copy(camera.position); if (mode === 'drive') hud(dt);  grade.uniforms.sp.value = mode === 'drive' && camMode !== 3 ? smooth(38, 112, abs(S.u)) * .85 + (S.boost ? .3 : 0) : 0;
}
function draw() { updateProbe(false); drawMirror(); renderer.shadowMap.needsUpdate = true; composer.render(); }
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (document.hidden || raw <= 0) return; const dt = min(raw, .05); tick(dt); draw();
  if (autoQ && raw < .5 && ++warmUp > 90) { fpsAcc += raw; if (++fpsN >= 80) { const a = fpsAcc / fpsN; if (a > 1 / 47 && quality > 0) { setQuality(quality - 1); warmUp = 30; } fpsAcc = fpsN = 0; } }
}

/* ---- boot ---- */
const yieldUI = () => new Promise(r => setTimeout(r, 16));
async function boot() {
  const steps = [async () => { [PHOTO.asph, PHOTO.grass, PHOTO.dirt] = [await photo('a-asph', 1024), await photo('a-grass', 768), await photo('a-dirt', 512)]; }, makeMaterials, buildSky, buildRoads, buildLandmarks, buildCity, buildStreets, async () => buildPlants(await model('a-trees')), buildFurniture, buildMetro, async () => { unpackCars(await model('a-cars')); if (!MOBILE) { mirRT = new THREE.WebGLRenderTarget(384, 100, { type: THREE.HalfFloatType, samples: 2 }); mirRT.texture.wrapS = THREE.RepeatWrapping; mirRT.texture.repeat.x = -1; mirRT.texture.offset.x = 1; mirCam = new THREE.PerspectiveCamera(17, 3.84, .3, 1800); mirCam.layers.enable(1); } }, ...CAR_IDS.map(id => () => { cars[id] = buildCar(id); }), buildFX, () => { const v = LM.vegas; let b = null; site = { ...v, ox: -700, oz: -128, k: .92 }; const [x, z] = toW(-690, -183); SHOW.x = x; SHOW.z = z; SHOW.yaw = atan2(-cos(-v.th), -sin(-v.th)); S.x = x; S.z = z; }, buildTraffic, buildLights, buildPost, buildProbe, buildMap, buildUI];
  if (document.fonts?.load) await Promise.race([Promise.all(['600 40px Teko', '700 40px "Saira Semi Condensed"'].map(f => document.fonts.load(f, 'Dwarka द्वारका')).concat(document.fonts.load('600 40px Teko', 'यशोभूमि'))).catch(() => 0), new Promise(r => setTimeout(r, 2500))]);
  for (let i = 0; i < steps.length; i++) { await yieldUI(); await steps[i](); progress((i + 1) / (steps.length + 2)); }
  for (const id of CAR_IDS) setAmb(cars[id], cars[id].ambI); place(SHOW.x, SHOW.z, SHOW.yaw); const want = store.get('car2', 'neel'); setCar(cars[want] ? want : 'neel', true); setQuality(2); updateSignals(0);
  await yieldUI(); for (const c of Object.values(cars)) c.root.visible = true; renderer.compile(scene, camera); for (const c of Object.values(cars)) c.root.visible = c === car; updateProbe(true); progress(.95); await yieldUI(); mode = 'menu'; tick(.016); draw(); progress(1);
  await new Promise(r => setTimeout(r, 450)); clearInterval(hintTimer); $('load').classList.add('done'); $('menu').classList.add('on'); last = performance.now(); if (!window.__manual) requestAnimationFrame(frame);
}
window.__game = { S, surf, THREE, lane: laneAt, get sky() { return sky; }, edges, plants, tiles, stock, signals, areas, toggleMap, setWay, get route() { return route; }, grid, traffic, tick, draw, keys, cars, setCar, startDrive, openMenu, place, nextCam, trains, get car() { return car; }, get mode() { return mode; }, renderer, camera, scene, setCam(i) { camMode = i; snapCam = true; }, setOrbit(a) { orbitA = a; }, get quality() { return quality; }, setQuality, physics, pops, resetToRoad, get swoop() { return swoop; }, set swoop(v) { swoop = v; }, step: boot };
try { await boot(); } catch (e) { fail('Something went wrong while building the city. Reload to try again.'); throw e; }
</script>
</body>
</html>
