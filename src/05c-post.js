/* =====================================================================
   5c. LENS AND LIGHT: depth-based passes
   soft contact shading, wet-road reflections, light shafts, rain on the
   windscreen with wipers, depth of field, motion blur
   ===================================================================== */
const FSQ = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}';
const PF = { on: {}, sz: new THREE.Vector2(4, 4), pv: new THREE.Matrix4(), cur: new THREE.Matrix4(), has: false, blur: 1 };
let gRT, aoRT, aoRT2, shRT, fsCam, fsMesh, aoM, blM, shM, mixM, dofM, mbM;
const fsPass = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FSQ, fragmentShader, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
const DEPTH = `uniform highp sampler2D tZ;uniform mat4 iP;uniform vec2 nf;
  float rawZ(vec2 p){return texture2D(tZ,p).r;}
  float linZ(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
  vec3 vPos(vec2 p,float d){vec4 q=iP*vec4(vec3(p,d)*2.-1.,1.);return q.xyz/q.w;}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
function buildLens() {
  const H = { type: THREE.HalfFloatType }, dt = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); gRT = new THREE.WebGLRenderTarget(4, 4, { ...H, samples: MOBILE ? 2 : 4, depthTexture: dt });
  const B = { depthBuffer: false }; aoRT = new THREE.WebGLRenderTarget(4, 4, B); aoRT2 = new THREE.WebGLRenderTarget(4, 4, B); shRT = new THREE.WebGLRenderTarget(4, 4, { ...B, ...H });
  fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); fsMesh.frustumCulled = false;
  const Z = () => ({ tZ: { value: dt }, iP: { value: camera.projectionMatrixInverse }, nf: { value: new THREE.Vector2() } });
  aoM = fsPass({ ...Z(), P: { value: camera.projectionMatrix }, res: { value: new THREE.Vector2() } }, `varying vec2 v;${DEPTH}uniform mat4 P;uniform vec2 res;
   void main(){float d=rawZ(v);if(d>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=vPos(v,d);float z=-p.z;if(z>170.){gl_FragColor=vec4(1.);return;}vec2 e=1./res;
    vec3 a=vPos(v+vec2(e.x,0.),rawZ(v+vec2(e.x,0.)))-p,b=p-vPos(v-vec2(e.x,0.),rawZ(v-vec2(e.x,0.))),c=vPos(v+vec2(0.,e.y),rawZ(v+vec2(0.,e.y)))-p,f=p-vPos(v-vec2(0.,e.y),rawZ(v-vec2(0.,e.y)));
    vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(f.z)?c:f)+vec3(0.,0.,1e-7));
    float R=mix(.35,2.4,smoothstep(.8,16.,z)),r=R*P[1][1]*.5/z;r=clamp(r,e.y*3.,.22);float o=0.,w=0.,j=ign(gl_FragCoord.xy),an=j*6.283;
    for(int i=0;i<NS;i++){float t=(float(i)+.5+j*.5)/float(NS);an+=2.39996;vec2 q=v+vec2(cos(an)*res.y/res.x,sin(an))*r*t;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)continue;vec3 s=vPos(q,rawZ(q))-p;float l=length(s)+1e-4,k=max(dot(n,s)/l-.09,0.);o+=k/(1.+pow(l/R,4.)*2.);w+=1.;}
    o=clamp(1.-o/max(w,1.)*2.5,0.,1.);gl_FragColor=vec4(mix(o,1.,smoothstep(110.,170.,z)),0.,0.,1.);}`, { NS: 12 });
  blM = fsPass({ ...Z(), t: { value: aoRT.texture }, res: { value: new THREE.Vector2() } }, `varying vec2 v;${DEPTH}uniform sampler2D t;uniform vec2 res;void main(){float z=linZ(rawZ(v)),s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 q=v+(vec2(x,y)+.5)/res;float k=exp(-abs(linZ(rawZ(q))-z)*6./(.25+z*.06));s+=texture2D(t,q).r*k;w+=k;}gl_FragColor=vec4(w>.01?s/w:texture2D(t,v).r);}`);
  shM = fsPass({ ...Z(), t: { value: gRT.texture }, sun: { value: new THREE.Vector3() }, asp: { value: 1 } }, `varying vec2 v;${DEPTH}uniform sampler2D t;uniform vec3 sun;uniform float asp;
   void main(){vec2 d=(sun.xy-v)*.9;float L=length(d*vec2(asp,1.));d*=min(1.,.55/max(L,1e-3))/float(NS);vec2 p=v+d*ign(gl_FragCoord.xy);vec3 s=vec3(0.);float w=1.,k=0.;for(int i=0;i<NS;i++){if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.&&rawZ(p)>=.99999){vec2 q=(p-sun.xy)*vec2(asp,1.);s+=min(texture2D(t,p).rgb,vec3(2.2))*w*exp(-dot(q,q)*12.);}k+=w;w*=.965;p+=d;}gl_FragColor=vec4(s/k*sun.z,1.);}`, { NS: 28 });
  mixM = fsPass({ ...Z(), P: { value: camera.projectionMatrix }, t: { value: gRT.texture }, tA: { value: aoRT2.texture }, tS: { value: shRT.texture }, res: { value: new THREE.Vector2() }, V: { value: camera.matrixWorldInverse }, iV: { value: camera.matrixWorld }, k: { value: new THREE.Vector4() }, T: { value: 0 }, rain: { value: 0 }, L2: { value: new THREE.Matrix4() }, eye: { value: V3() }, gl: { value: new THREE.Vector4() }, wp: { value: new THREE.Vector4() }, spd: { value: 0 }, gy: { value: 0 } }, `varying vec2 v;${DEPTH}uniform mat4 P,V,iV,L2;uniform sampler2D t,tA,tS;uniform vec2 res;uniform vec4 k,gl,wp;uniform vec3 eye;uniform float T,rain,spd,gy;
   bool bad(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
   vec4 get(vec2 p){vec4 c=texture2D(t,p);return bad(c.r)||bad(c.g)||bad(c.b)?vec4(-1.):vec4(clamp(c.rgb,0.,40.),c.a);}
   vec4 safe(vec2 p){vec4 c=get(p);if(c.r<0.){vec2 e=1./res;vec4 s=vec4(0.);float n=0.;for(int i=0;i<4;i++){vec4 q=get(p+e*(i<2?vec2(float(i*2-1),0.):vec2(0.,float(i*2-5))));if(q.r>=0.){s+=q;n+=1.;}}c=n>0.?s/n:vec4(0.,0.,0.,1.);}return c;}
   float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
   float n1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
   /* rain on glass: p in metres on the pane, age = seconds since a wiper last passed */
   vec3 drops(vec2 p,float age,float run){vec2 o=vec2(0.);float m=0.;
    for(int L=0;L<2;L++){float s=L==0?62.:118.;vec2 q=p*s+float(L)*7.3,i=floor(q);float a=h1(i+3.1),b=h1(i+9.7),born=a*(L==0?8.:6.),R=(.16+.27*b)*smoothstep(0.,1.1,age-born);vec2 d=fract(q)-.5-(vec2(b,h1(i+1.7))-.5)*.5;d.y*=.82;float l=length(d);if(R>.02&&l<R&&b<(L==0?.35+.6*rain:.45)){float u=l/R;o+=d/R*u*(L==0?1.:.6);m=max(m,1.-smoothstep(.72,1.,u));}}
    {float w=.034;float cx=floor(p.x/w),r=h1(vec2(cx,4.)),sp=mix(.05,.35,r)+run*.25;float y=fract(p.y/.62+T*sp+r*9.)*.62,wob=sin(p.y*46.+r*20.)*.0032;vec2 d=vec2(fract(p.x/w)*w-w*.5-wob,y-.31);float on=step(.42,r)*smoothstep(.5,2.2,age)*step(r,.42+.55*rain);float l=length(d*vec2(1.,.72));if(l<.0062){o+=d/.0062*on;m=max(m,on*(1.-smoothstep(.0045,.0062,l)));}float tr=smoothstep(.0024,.0008,abs(d.x))*smoothstep(.0,.02,d.y)*smoothstep(.3,.02,d.y);o.x+=d.x*120.*tr*on;m=max(m,tr*on*.45);}
    return vec3(o,m);}
   float swept(vec2 p,vec2 c,float dirx){vec2 d=p-c;d.x*=dirx;float r=length(d),a=atan(d.y,d.x),q=(wp.x-a)/(wp.x-wp.y);if(r<.05||r>wp.z||q<0.||q>1.)return 99.;float w=wp.w,ph=mod(T*w,6.28319),up=acos(clamp(1.-2.*q,-1.,1.));float a1=mod(ph-up,6.28319),a2=mod(ph+up,6.28319);return min(a1,a2)/w;}
   void main(){vec2 uvv=v;float d=rawZ(v);vec3 p=vPos(v,d);float z=-p.z;float fogd=0.;vec3 tint=vec3(1.);float dm=0.;
    if(gl.w>.5&&z>gl.z){vec3 r=normalize((L2*vec4(normalize((iV*vec4(normalize(vPos(v,.5)),0.)).xyz),0.)).xyz);
      float den=r.z+r.y*gl.y,tt=(gl.x-eye.z-eye.y*gl.y)/max(den,1e-3);vec3 h=eye+r*tt;vec3 o;if(den>.05&&abs(h.x)<wp.y*0.+.86){float y=(h.y-gy)*sqrt(1.+gl.y*gl.y);float ag=min(99.,min(swept(vec2(h.x,y),vec2(-.1,0.),1.),swept(vec2(h.x,y),vec2(.46,0.),1.)));ag=min(ag,9.);o=drops(vec2(h.x,y),ag,spd*.02);fogd=smoothstep(.0,1.4,ag)*.1*rain;}
      else{float sx=sign(r.x);tt=(.84*sx-eye.x)/r.x;h=eye+r*tt;vec2 q=vec2(h.z+h.y*spd*.02,h.y);o=drops(q,9.,spd*.03);fogd=.1*rain;}
      uvv=clamp(v-o.xy*vec2(1.,1.)*.045*o.z,.002,.998);dm=o.z;if(rawZ(uvv)<d*.5)uvv=v;}
    vec4 c=safe(uvv);if(dm>0.||fogd>0.){vec3 b=(safe(uvv+vec2(3.,2.)/res).rgb+safe(uvv-vec2(3.,2.)/res).rgb+safe(uvv+vec2(-3.,3.)/res).rgb)/3.;c.rgb=mix(c.rgb,b,.5*clamp(fogd*6.,0.,1.))*(1.-.1*dm)+vec3(.02)*fogd;d=rawZ(uvv);p=vPos(uvv,d);z=-p.z;}
    float ref=clamp(1.-c.a,0.,1.);
    if(k.y>.5&&ref>.02&&d<.99999&&z<220.){vec3 wpS=(iV*vec4(p,1.)).xyz;vec2 rp=wpS.xz;float rn=rain*smoothstep(40.,6.,z);vec3 N=normalize(vec3((n1(rp*3.1+T*.7)-.5)*.014+(n1(rp*17.+T*3.)-.5)*.09*rn,1.,(n1(rp*3.1+9.-T*.6)-.5)*.014+(n1(rp*17.+5.-T*3.)-.5)*.09*rn));
      vec3 n=normalize((V*vec4(N,0.)).xyz),e=normalize(p),r=reflect(e,n);float F=.03+.97*pow(1.-clamp(dot(-e,n),0.,1.),5.);vec3 q=p+n*.02*(1.+z*.05);float st=.16+z*.03,hit=0.;vec2 huv=vec2(0.);st*=.6+.8*ign(gl_FragCoord.xy);vec3 pr=q;
      for(int i=0;i<NS;i++){pr=q;q+=r*st;st*=1.16;vec4 s=P*vec4(q,1.);vec2 u=s.xy/s.w*.5+.5;if(s.w<=0.||u.x<0.||u.x>1.||u.y<0.||u.y>1.)break;float sz=linZ(rawZ(u)),df=-q.z-sz;if(df>0.&&df<st*1.7+.25){vec3 a=pr,b=q;for(int j=0;j<5;j++){vec3 m=(a+b)*.5;s=P*vec4(m,1.);u=s.xy/s.w*.5+.5;if(-m.z-linZ(rawZ(u))>0.)b=m;else a=m;}huv=u;hit=1.;break;}}
      if(hit>.5){vec2 f=smoothstep(vec2(0.),vec2(.09),huv)*smoothstep(vec2(0.),vec2(.09),1.-huv);vec2 e1=vec2(1.5,5.)/res*(1.+rn*2.);vec3 R=(safe(huv).rgb*2.+safe(huv+vec2(0.,e1.y)).rgb+safe(huv-vec2(0.,e1.y)).rgb+safe(huv+vec2(e1.x,0.)).rgb+safe(huv-vec2(e1.x,0.)).rgb)/6.;c.rgb=mix(c.rgb,R,clamp(F*1.15*ref,0.,.92)*f.x*f.y*smoothstep(220.,120.,z));}}
    if(k.x>.01){float ao=texture2D(tA,uvv).r;float l=dot(c.rgb,vec3(.3,.6,.1));c.rgb*=mix(1.,ao,k.x*(1.-smoothstep(1.2,3.,l)));}
    c.rgb+=texture2D(tS,v).rgb*k.z;gl_FragColor=vec4(max(c.rgb,vec3(0.)),1.);}`, { NS: 26 });
  dofM = fsPass({ ...Z(), t: { value: null }, res: { value: new THREE.Vector2() }, f: { value: new THREE.Vector3(8, .02, 9) } }, `varying vec2 v;${DEPTH}uniform sampler2D t;uniform vec2 res;uniform vec3 f;float coc(float z){return clamp(abs(z-f.x)/z*f.y*res.y-.6,0.,f.z);}
   void main(){float z=linZ(rawZ(v)),c=coc(z);vec3 s=texture2D(t,v).rgb;float w=1.,a=ign(gl_FragCoord.xy)*6.283;for(int i=1;i<=30;i++){float r=sqrt(float(i)/30.)*f.z;a+=2.39996;vec2 q=v+vec2(cos(a),sin(a))*r/res;float z2=linZ(rawZ(q)),c2=coc(z2);if(z2>z)c2=min(c2,c*1.6);float k=smoothstep(r-1.,r+.5,c2);vec3 x=min(texture2D(t,q).rgb,vec3(9.));k*=1.+dot(x,vec3(.3))*.35;s+=x*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`);
  mbM = fsPass({ ...Z(), t: { value: null }, iV: { value: camera.matrixWorld }, pv: { value: PF.pv }, CI: { value: new THREE.Matrix4() }, box: { value: V3() }, k: { value: 1 }, nr: { value: 0 } }, `varying vec2 v;${DEPTH}uniform sampler2D t;uniform mat4 iV,pv,CI;uniform vec3 box;uniform float k,nr;
   vec2 vel(vec2 u){float d=rawZ(u);vec3 p=vPos(u,d);if(-p.z<nr)return vec2(0.);vec4 w=iV*vec4(p,1.);vec3 l=(CI*w).xyz;if(abs(l.x)<box.x&&l.y<box.y&&l.y>box.y-2.02&&abs(l.z)<box.z)return vec2(0.);vec4 q=pv*w;vec2 m=(u-(q.xy/q.w*.5+.5))*k;float n=length(m);return n>.02?m*.02/n:m;}
   void main(){vec2 m=vel(v);vec3 c=texture2D(t,v).rgb;if(dot(m,m)<2e-7){gl_FragColor=vec4(c,1.);return;}float j=ign(gl_FragCoord.xy)-.5,w=1.;for(int i=-4;i<=4;i++){if(i==0)continue;vec2 q=v+m*(float(i)+j)/8.;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)continue;vec2 o=vel(q);float a=dot(o,o)>1e-7?1.:0.;c+=min(texture2D(t,q).rgb,vec3(12.))*a;w+=a;}gl_FragColor=vec4(c/w,1.);}`);
}
function fsDraw(m, rt) { fsMesh.material = m; renderer.setRenderTarget(rt); renderer.render(fsMesh, fsCam); }
/* one composer pass that draws the world and everything that needs its depth */
class LensPass {
  constructor() { this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; }
  setSize(w, h) { PF.sz.set(w, h); const f = (r, k) => r.setSize(max(4, w * k | 0), max(4, h * k | 0)); gRT.setSize(w, h); f(aoRT, .5); f(aoRT2, .5); f(shRT, .25); aoM.uniforms.res.value.set(aoRT.width, aoRT.height); blM.uniforms.res.value.set(aoRT.width, aoRT.height); for (const m of [mixM, dofM]) m.uniforms.res.value.set(w, h); shM.uniforms.asp.value = w / h; }
  render(R, out, inp) {
    const q = PF.on, au = R.autoClear, sa = R.shadowMap.autoUpdate; R.setRenderTarget(gRT); R.clear(); R.render(scene, camera); R.autoClear = false; for (const m of [aoM, blM, shM, mixM, dofM, mbM]) m.uniforms.nf.value.set(camera.near, camera.far);
    const need = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; if (q.ao) { fsDraw(aoM, aoRT); fsDraw(blM, aoRT2); }
    _v.copy(WX.dir).multiplyScalar(900).add(camera.position).project(camera); const fw = _A.set(0, 0, -1).applyQuaternion(camera.quaternion).dot(WX.dir), ss = q.rays && !WX.moon ? smooth(.1, .55, fw) * smooth(1.9, .9, max(abs(_v.x), abs(_v.y))) * (1 - max(WX.rain, WX.fog * .5)) * smooth(.62, .2, SUN.y) : 0; if (ss > .01) { shM.uniforms.sun.value.set(_v.x * .5 + .5, _v.y * .5 + .5, ss); fsDraw(shM, shRT); }
    const u = mixM.uniforms; u.k.value.set(q.ao ? .92 : 0, q.ssr && (WX.wet > .02 || q.ssr > 1) ? 1 : 0, ss > .01 ? .2 : 0, 0); u.T.value = time % 900; u.rain.value = WX.rain;
    const ins = mode === 'drive' && camMode === 1 && WX.rain > .03 && swoop <= 0; u.gl.value.w = ins ? 1 : 0; if (ins) { u.L2.value.copy(car.body.matrixWorld).invert(); u.eye.value.copy(camera.position).applyMatrix4(u.L2.value); const g = car.wsc; u.gl.value.set(g.z0 + g.y0 * g.k, g.k, 1.9, 1); u.gy.value = g.y0 - .1; u.wp.value.set(WIPE.a0, WIPE.a1, .62, WIPE.w); u.spd.value = min(40, abs(S.u)); }
    const dof = q.dof && (mode !== 'drive' || camMode === 3), mb = q.mb && PF.blur && PF.has && mode === 'drive' && !dof, ex = (dof ? 1 : 0) + (mb ? 1 : 0); let a = inp, b = out; fsDraw(mixM, ex & 1 ? a : b); let src = ex & 1 ? a : b, dst = ex & 1 ? b : a;
    if (dof) { dofM.uniforms.t.value = src.texture; const D = camera.position.distanceTo(_v.set(S.x, S.y + .6, S.z)); dofM.uniforms.f.value.set(D, .0042 * 50 / camera.fov * D * .26, PF.sz.y * .008); fsDraw(dofM, dst); [src, dst] = [dst, src]; }
    PF.cur.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (mb) { const m = mbM.uniforms; m.t.value = src.texture; m.pv.value = PF.pv; m.CI.value.copy(car.root.matrixWorld).invert(); m.box.value.set(1.35, S.y + 2.1, car.d.L + .35); m.nr.value = camMode === 1 ? 1.9 : 0; m.k.value = clamp(.34 / max(1e-3, PF.dt * 60), .1, .45) * PF.blur; fsDraw(mbM, dst); }
    PF.pv.copy(PF.cur); PF.has = true; R.autoClear = au; R.shadowMap.needsUpdate = need;
  }
  dispose() { /* lives as long as the page */ }
}
/* light that is added on top must not erase the wetness mask stored in the frame's alpha */
function keepAlpha() { scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.transparent && !m.ka) { m.ka = 1; const add = m.blending === THREE.AdditiveBlending; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; } }); }

/* ---- what the road does to the car: dents, broken lamps, dust, rain ---- */
function dent(e) { const c = car, dx = e.x - S.x, dz = e.z - S.z, sn = sin(S.yaw), cs = cos(S.yaw); let z = dx * sn + dz * cs, x = dx * cs - dz * sn; const L = c.d.L, W = HALFW[c.id] - .16; x = clamp(x, -W, W); z = clamp(z, -L, L); const end = abs(z) / L > abs(x) / W, d = clamp((e.hit - 2.2) * .016, 0, .2) * (end ? 1 : .55); if (d < .012) return; c.dmg += d; z -= c.zc; const y = c.d.ph.h > .5 ? .68 : .5, D = c.U.D.value, N = c.U.N.value; let k = -1, best = .55; for (let i = 0; i < 8; i++) if (D[i].w > 0 && hypot(D[i].x - x, D[i].z - z) < best) { best = hypot(D[i].x - x, D[i].z - z); k = i; } if (k < 0) { k = 0; for (let i = 0; i < 8; i++) if (D[i].w < D[k].w) k = i; D[k].set(x, y + rr(-.1, .12), z, d); } else D[k].w = min(.27, D[k].w + d * .7); N[k].set(end ? 0 : -sgn(x), -.08, end ? -sgn(z) : 0); if (end && z > 0 && abs(x) > .22 && D[k].w > .1) c.lit[x > 0 ? 0 : 1] = 0; }
function repair(c = car, quiet) { c.U.D.value.forEach(v => v.set(0, 0, 0, 0)); c.dmg = 0; c.lit = [1, 1]; c.U.dirt.value = .12; if (!quiet) toast('Repaired and washed'); }
function updateBody(dt) { const c = car, U = c.U, sp = abs(S.u); U.rain.value = WX.rain; U.wet.value = damp(U.wet.value, WX.rain > .3 ? 1 : 0, WX.rain > .3 ? .8 : .12, dt); let r = S.surf === 2 ? .02 : WX.wet > .3 ? .0035 : .0006; U.dirt.value = clamp(U.dirt.value + r * min(sp, 25) / 12 * dt - (WX.rain > .5 && S.surf < 2 && U.dirt.value > .45 ? .004 * dt : 0), 0, .95);
  if (c.dmg > .5 && mode === 'drive' && rnd() < dt * min(14, c.dmg * 9)) { const w = _v.set(rr(-.4, .4), .85, c.d.L - .7).applyMatrix4(c.body.matrixWorld), g = c.dmg > 1.3 ? .08 : .5; smoke.emit(w.x, w.y, w.z, S.vx * .5, rr(.8, 1.6), S.vz * .5, rr(.9, 1.8), .25, rr(1.1, 2), g, g, g, c.dmg > 1.3 ? .22 : .1); } }

/* ---- wipers: two arms sweeping the real windscreen plane ---- */
const WIPE = { a0: 2.95, a1: 1.05, w: 4.6, k: 0 };
function windscreen(c) { // fit a plane through the windscreen glass: z = z0 - k (y - y0)
  const con = c.d.m === 'concept', X = DIM[c.d.m], e = c.eye, k = con ? 2.5 : 1.25, z0 = con ? 1.16 : X.ip[2] + .02, y0 = con ? .88 : X.ip[1] + .12; c.wsc = { k, z0, y0 };
  const g = new THREE.Group(); g.visible = false; for (const x of [-.1, .46]) { const a = new THREE.Group(), b = new Batch(); b.box(.3, 0, 0, .6, .012, .01, 0x0a0a0b); b.box(.36, 0, -.012, .5, .02, .008, 0x050505); b.cyl(0, 0, 0, .02, .03, 0x111112, .02, 10, PI / 2); b.mesh(M.flat, { parent: a }); a.position.x = x; g.add(a); } const th = Math.atan(k); g.position.set(0, y0 - .1, z0 + .1 * k - .02); g.rotation.x = -th; c.body.add(g); c.wip = g; }
function updateWipers() { const on = WX.rain > .08 && mode === 'drive', c = car; c.wip.visible = on; if (!on) return; const q = .5 - .5 * cos((time % 900) * WIPE.w), a = lerp(WIPE.a0, WIPE.a1, q); for (const k of c.wip.children) k.rotation.z = a; }
