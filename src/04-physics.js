/* =====================================================================
   4. PHYSICS: two-axle tyre model, 7-speed box, 4-corner suspension
   lateral axis points LEFT; positive steer / yaw rate = left turn
   ===================================================================== */
const G = 9.81;
const S = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, r: 0, y: 0, vy: 0, p: 0, pv: 0, q: 0, qv: 0, wh: [0, 0, 0, 0], steer: 0, thr: 0, brk: 0, hand: 0, gear: 1, rpm: 900, shiftT: 0, cool: 0, nos: 1, boost: false, ax: 0, ay: 0, u: 0, v: 0, slipF: 0, slipR: 0, spin: 0, contact: 1, surf: 0, wrot: 0, wrotR: 0, load: 0 };
const events = [];     // 'up' | 'down' | 'lift' | {hit}
const interp = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x < t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t.at(-1)[1] * max(0, 1 - (x - t.at(-1)[0]) / 400); };
function place(x, z, yaw, y = 0) { ground(x, z, y + .4); Object.assign(S, { x, z, yaw, vx: 0, vz: 0, r: 0, y: surf.h + .05, vy: 0, p: 0, pv: 0, q: 0, qv: 0, gear: 1, rpm: 900, steer: 0, ax: 0, ay: 0, u: 0, v: 0, slipF: 0, slipR: 0, spin: 0, yf: 0, yr: 0 }); S.wh.fill(surf.h); S.deck = surf.deck; lampT = 0; }

function physics(car, inp, dt) {
  const P = car.d.ph, L = P.a + P.b, W = P.m * G, sn = sin(S.yaw), cs = cos(S.yaw);
  let u = S.vx * sn + S.vz * cs, v = S.vx * cs - S.vz * sn; const au = abs(u), spd = hypot(u, v);
  // driver inputs, reverse logic
  let thr = inp.up, brk = inp.down;
  if (S.gear > 0 && brk > .1 && u < .7 && thr < .1) S.gear = -1; if (S.gear < 0 && thr > .1 && u > -.7) S.gear = 1; if (S.gear < 0) [thr, brk] = [brk, thr];
  if (S.thr > .55 && thr < .1 && S.rpm > P.red * .58 && S.gear > 0) events.push('lift');
  S.thr = damp(S.thr, thr, thr > S.thr ? 5 : 12, dt); S.brk = damp(S.brk, brk, 9, dt); S.hand = damp(S.hand, inp.hand, 18, dt);
  // speed-sensitive steering: never asks for much more than the front tyres can give
  const beta = u > 4 ? atan2(v, u) : 0, muF = P.mu * [1, .9, .6][S.surf], lim = min(P.steer, atan2(L * muF * G * (1 + spd * spd * .6 * P.cl / W), max(u * u, 1)) + .112 + .16 * S.hand);
  const tgt = clamp(inp.steer * lim + beta * .78 * smooth(.03, .22, abs(beta)), -P.steer, P.steer); S.steer += clamp(tgt - S.steer, -2.5 * dt, 2.5 * dt) * (1 - .42 * smooth(12, 70, au));
  // axle loads: static + longitudinal transfer + downforce
  const q = .6 * u * u, tr = P.m * S.ax * P.h / L, df = q * P.cl, Ff = max(W * P.b / L - tr + df * .42, W * .06) * S.contact, Fr = max(W * P.a / L + tr + df * .58, W * .06) * S.contact;
  const slipMu = [1, .92, .6][S.surf], mu = P.mu * slipMu * (S.surf < 2 ? WX.grip : 1);
  // drivetrain
  const ratio = (S.gear < 0 ? 3.4 : P.gears[S.gear - 1]) * P.fin; S.shiftT = max(0, S.shiftT - dt); S.cool = max(0, S.cool - dt);
  const wheelRpm = au / car.d.r * ratio * 9.549 * (1 + S.spin), launch = P.idle + S.thr * P.red * .36; let rpmT = max(P.idle, wheelRpm, S.gear === 1 || S.gear < 0 ? launch : 0);
  if (S.shiftT > 0) rpmT = min(rpmT, S.rpm); S.rpm = damp(S.rpm, min(rpmT, P.red * 1.02), S.shiftT > 0 ? 13 : 24, dt); S.rpm += S.rpm > P.red * .995 ? -rnd() * 160 : 0;
  if (S.shiftT <= 0 && S.gear > 0 && S.cool <= 0 && S.contact > .3) {
    const f = wheelRpm / P.red; if (S.gear < 7 && f > (S.thr > .3 ? .6 + .365 * S.thr : .46)) { S.gear++; S.shiftT = P.shift; S.cool = P.shift + .25; events.push('up'); }
    else if (S.gear > 1 && f * P.gears[S.gear - 2] / P.gears[S.gear - 1] < (S.brk > .3 ? .66 : .36 + .42 * S.thr)) { S.gear--; S.shiftT = P.shift * .7; S.cool = .22; events.push('down'); }
  }
  const pull = S.shiftT > 0 ? .06 : 1; let F = S.thr * interp(P.tq, S.rpm) * ratio * .88 / car.d.r * pull; if (S.gear < 0) F *= u < -13 ? 0 : -.6;
  F -= (1 - S.thr) * .085 * W * clamp(S.rpm / P.red) * clamp(u / 3, -1, 1) * (S.gear > 0 && S.gear < 5 ? 1 : .6);
  S.load = damp(S.load, S.thr * pull, 14, dt);
  // brakes with ABS, handbrake locks the rear
  const B = P.brake * S.brk, stop = c => -c * clamp(u / .6, -1, 1); let xf = F * P.front, xr = F * (1 - P.front); xf += stop(min(B * .6, mu * Ff * .93)); xr += stop(min(B * .4, mu * Fr * .86));
  // traction control: backs off as the tail steps out, leaves room for power slides
  const wantR = abs(F * (1 - P.front)), capR = mu * Fr * (P.front ? .86 : .9) * (1 - .3 * smooth(.16, .5, abs(S.slipR))), capF = mu * Ff * .92; S.spin = damp(S.spin, clamp((wantR / capR - 1) * .3, 0, .42) * (S.gear > 0 ? 1 : 0), 9, dt);
  xf = clamp(xf, -mu * Ff * .95, capF); xr = clamp(xr, -mu * Fr * .95, capR); const lock = S.hand * clamp(u / 1.5, -1, 1); xr = lerp(xr, -mu * Fr * .5 * lock + F * .25 * (1 - P.front), S.hand);
  // lateral: Pacejka-style curve inside the friction ellipse
  const den = max(au, 3.2), af = atan2(v + P.a * S.r, den) - S.steer * (u < -1 ? -1 : 1), ar = atan2(v - P.b * S.r, den); S.slipF = af; S.slipR = ar;
  const ell = (x, N) => sqrt(max(.16, 1 - (x / (mu * N + 1)) ** 2)), mf = a => sin(1.42 * Math.atan(8.4 * a)); const rl = 1 - exp(-max(au, 4) * dt / .42); S.yf = lerp(S.yf || 0, -mu * Ff * mf(af) * ell(xf, Ff), rl); S.yr = lerp(S.yr || 0, -mu * Fr * 1.06 * mf(ar) * ell(xr, Fr) * (1 - .56 * S.hand), rl); const yf = S.yf, yr = S.yr;
  // nitro is direct thrust
  S.boost = inp.nitro > .5 && S.nos > .02 && S.gear > 0 && thr > .1; if (S.boost) { S.nos = max(0, S.nos - dt * .2); } else S.nos = min(1, S.nos + dt * (.035 + (abs(ar) > .14 && spd > 8 ? .1 : 0)));
  const drag = q * P.cd * sgn(u) + W * (S.surf === 2 ? .05 : .02) * clamp(u / 1.0, -1, 1), cd = cos(S.steer), sd = sin(S.steer);
  const ax = (xf * cd - yf * sd + xr - drag + (S.boost ? P.nos * S.contact : 0)) / P.m, ay = (yf * cd + xf * sd + yr) / P.m;
  S.r += ((P.a * (yf * cd + xf * sd) - P.b * yr) / P.Iz) * dt; S.r -= S.r * dt * (.55 + 1.5 * smooth(5, 0, spd) + (abs(beta) > .7 ? 1.7 : 0)); if (spd < .5 && S.thr < .05) S.r *= 1 - 8 * dt;
  S.vx += (ax * sn + ay * cs) * dt; S.vz += (ax * cs - ay * sn) * dt; if (spd < .35 && S.thr < .05) { S.vx *= 1 - 7 * dt; S.vz *= 1 - 7 * dt; }
  S.ax = damp(S.ax, ax, 11, dt); S.ay = damp(S.ay, ay, 11, dt); S.yaw += S.r * dt; S.x += S.vx * dt; S.z += S.vz * dt; S.u = u; S.v = v;
  S.wrot += u / car.d.r * dt; S.wrotR += (S.hand > .6 ? 0 : u * (1 + S.spin * 1.4) + (au < 6 ? S.spin * 22 : 0)) / car.d.r * dt;
  // suspension: spring-damper at each corner drives heave, pitch and roll
  let sf = 0, sp = 0, sq = 0, on = 0, st = 0; car.wheels.forEach((w, i) => {
    ground(S.x + sn * w.z + cs * w.x, S.z + cs * w.z - sn * w.x); st += surf.t; const h = S.y + w.z * S.p + w.x * S.q, o = S.wh[i]; let n = damp(o, surf.h, 45, dt); const wv = clamp((n - o) / dt, -4, 9); S.wh[i] = n;
    const f = clamp(W / 4 + P.k * (n - h) + P.c * (wv - S.vy - w.z * S.pv - w.x * S.qv), 0, W * 2.2); if (h - n < .16) on++; const ff = h - n > .2 ? 0 : f; sf += ff; sp += ff * w.z; sq += ff * w.x; });
  S.contact = damp(S.contact, on / 4, 22, dt); S.surf = st > 5 ? 2 : st > 2 ? 1 : 0;
  S.vy += (sf / P.m - G) * dt; S.pv += (sp + P.m * S.ax * P.h * P.cp * 1.25 * S.contact) / (P.Iz * .85) * dt; S.qv += (sq + P.m * S.ay * P.h * P.cr * 1.3 * S.contact) / (P.m * .62) * dt;
  if (S.contact < .2) { S.pv *= 1 - .6 * dt; S.qv *= 1 - dt; } S.y += S.vy * dt; S.p = clamp(S.p + S.pv * dt, -.5, .5); S.q = clamp(S.q + S.qv * dt, -.35, .35);
  const lo = (S.wh[0] + S.wh[1] + S.wh[2] + S.wh[3]) / 4 - .11; if (S.y < lo) { S.y = lo; if (S.vy < -2) events.push({ hit: -S.vy * .5, land: 1 }); S.vy = max(S.vy, 0); }
  S.deck = surf.deck; { ground(S.x, S.z, S.y); S.deck = surf.deck; } collide(car, P);
}
function impulse(nx, nz, px, pz, depth, m, Iz, other) { // contact normal points away from the obstacle
  S.x += nx * depth; S.z += nz * depth; const rx = px - S.x, rz = pz - S.z, vx = S.vx + S.r * rz - (other?.vx || 0), vz = S.vz - S.r * rx - (other?.vz || 0), vn = vx * nx + vz * nz; if (vn > 0) return 0;
  const k = rz * nx - rx * nz, j = -1.28 * vn / (1 / m + k * k / Iz + (other ? 1 / other.m : 0)), tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * m * .25, -j * .32, j * .32);
  S.vx += (nx * j + tx * jt) / m; S.vz += (nz * j + tz * jt) / m; S.r += clamp((k * j + (rz * tx - rx * tz) * jt) / Iz, -3.2, 3.2); if (other) { other.vx -= nx * j / other.m; other.vz -= nz * j / other.m; } return -vn;
}
const _bn = [0, 0];
const hitCircles = car => { const l = car.d.L; return [l * .62, 0, -l * .62]; };
/* the car collides as its true outline, door mirrors included, so nothing pokes through walls or traffic */
const HALFW = { neel: 1.14, vajra: 1.14, suv: 1.08, sedan: 1.06, hatch: 1.03, pickup: 1.13 }, CB = { s: 0, c: 1, w: 1, l: 2 }, CT = { nx: 0, nz: 0, d: 0, px: 0, pz: 0 };
function boxHit(o, low) { // separating axes between the car and a turned box; fills CT with the shallowest way out
  const w = low ? CB.w - .14 : CB.w, dx = S.x - o.x, dz = S.z - o.z, f = abs(CB.s * o.c + CB.c * o.s), l = abs(CB.c * o.c - CB.s * o.s), du = dx * o.c + dz * o.s, dv = -dx * o.s + dz * o.c, ou = o.hw + CB.l * f + w * l - abs(du); if (ou <= 0) return false; const ov = o.hd + CB.l * l + w * f - abs(dv); if (ov <= 0) return false;
  const df = dx * CB.s + dz * CB.c, dl = dx * CB.c - dz * CB.s, of = CB.l + o.hw * f + o.hd * l - abs(df); if (of <= 0) return false; const ol = w + o.hw * l + o.hd * f - abs(dl); if (ol <= 0) return false;
  // long thin walls come in segments: never catch on the joints between them
  const thin = o.hw > o.hd * 4 ? .7 : 0, flat = o.hd > o.hw * 4 ? .7 : 0; let m = ou + thin, nx = o.c * sgn(du), nz = o.s * sgn(du), d = ou; if (ov + flat < m) { m = ov + flat; d = ov; nx = -o.s * sgn(dv); nz = o.c * sgn(dv); } if (of + .05 < m) { m = of + .05; d = of; nx = CB.s * sgn(df); nz = CB.c * sgn(df); } if (ol + .05 < m) { d = ol; nx = CB.c * sgn(dl); nz = -CB.s * sgn(dl); }
  let px = 0, pz = 0, n = 0; for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = S.x + CB.s * CB.l * a + CB.c * w * b, z = S.z + CB.c * CB.l * a - CB.s * w * b; if (inBox(o, x, z, .03)) { px += x; pz += z; n++; } const X = o.x + o.c * o.hw * a - o.s * o.hd * b, Z = o.z + o.s * o.hw * a + o.c * o.hd * b, ex = X - S.x, ez = Z - S.z; if (abs(ex * CB.s + ez * CB.c) < CB.l + .03 && abs(ex * CB.c - ez * CB.s) < w + .03) { px += X; pz += Z; n++; } }
  CT.nx = nx; CT.nz = nz; CT.d = d; if (n) { CT.px = px / n; CT.pz = pz / n; } else { CT.px = S.x - nx * w; CT.pz = S.z - nz * w; } return true;
}
function poleHit(k) { const dx = k.cx - S.x, dz = k.cz - S.z, a = dx * CB.s + dz * CB.c, b = dx * CB.c - dz * CB.s, qa = clamp(a, -CB.l, CB.l), qb = clamp(b, -CB.w, CB.w); let ea = a - qa, eb = b - qb, d = hypot(ea, eb); if (d >= k.r) return false;
  if (d < 1e-4) { const fa = CB.l - abs(a), fb = CB.w - abs(b); if (fa < fb) { ea = sgn(a) || 1; eb = 0; d = -fa; } else { eb = sgn(b) || 1; ea = 0; d = -fb; } CT.d = k.r - d; } else { ea /= d; eb /= d; CT.d = k.r - d; }
  CT.nx = -(CB.s * ea + CB.c * eb); CT.nz = -(CB.c * ea - CB.s * eb); CT.px = S.x + CB.s * qa + CB.c * qb; CT.pz = S.z + CB.c * qa - CB.s * qb; return true; }
const frame_ = car => { CB.s = sin(S.yaw); CB.c = cos(S.yaw); CB.w = HALFW[car.id] || 1; CB.l = car.d.L; };
let stamp = 0;
function collide(car, P) {
  frame_(car); stamp++; const R = 1.08; for (const o of hitCircles(car)) {
    const cx = S.x + CB.s * o, cz = S.z + CB.c * o; if (S.deck > .7) { deckAt(cx, cz, S.y); if (DQ.g > -R && DQ.g < 3 && DQ.at > .6) { const nx = DQ.nx, nz = DQ.nz, e = impulse(nx, nz, cx - nx * R, cz - nz * R, DQ.g + R, P.m, P.Iz); if (e > 1.2) events.push({ hit: e, x: cx - nx * R, z: cz - nz * R }); } } if (S.deck > 1.6) continue;
    near(cx, cz, k => { if (k.t_ === stamp) return; k.t_ = stamp; if (S.y > k.h || k.dead) return; if (!(k.cx !== undefined ? poleHit(k) : boxHit(k, k.h < 1))) return;
      const sp = hypot(S.vx, S.vz); if (k.lamp !== undefined && sp > 6) { const l = lampPos[k.lamp]; if (!l.fall) { l.fall = .02; l.fx = S.vx / sp; l.fz = S.vz / sp; k.dead = l; S.vx *= .86; S.vz *= .86; events.push({ hit: sp * .45, x: k.cx, z: k.cz, lamp: 1 }); fallen.push({ l, k }); } return; }
      const x = CT.px, z = CT.pz, e = impulse(CT.nx, CT.nz, x, z, CT.d, P.m, P.Iz); if (e > 1.2) events.push({ hit: e, x, z }); });
  }
}
const fallen = [];
function updateFallen(dt) { for (let i = fallen.length - 1; i >= 0; i--) { const f = fallen[i], l = f.l; if (l.fall < 1.47) { l.w = (l.w || 2.2) + 7 * sin(l.fall) * dt + 1.2 * dt; l.fall = min(1.48, l.fall + l.w * dt); setLamp(l); } else { f.t = (f.t || 0) + dt; if (f.t > 40 && hypot(l.x - S.x, l.z - S.z) > 120) { l.fall = 0; l.w = 0; f.k.dead = null; setLamp(l); fallen.splice(i, 1); } } } }
/* snap to the nearest real lane, facing the legal way */
function laneAt(x, z, yaw, big = false) { let b = null, bd = 1e9; for (const e of edges) { if (e.link || e.round || e.len < (e.small ? 16 : 40) || (big && e.c > 3)) continue; const [d, s0] = nearestOn(e.path, x, z); if (d < bd) { const s = clamp(s0, min(e.t0 + 8, e.len / 2), max(e.len - e.t1 - 12, e.len / 2)), a = e.path.at(s, {}), f = e.one || sin(yaw) * a.dx + cos(yaw) * a.dz >= 0 ? 1 : -1, o = e.small ? (e.one ? 0 : e.hw * .42) : e.one ? e.hw - .55 - 1.75 - (e.lanes > 2 ? 3.5 : 0) : 1.75; bd = d; b = { x: a.x + a.dz * f * o, z: a.z - a.dx * f * o, yaw: atan2(a.dx * f, a.dz * f), y: a.y, e, s }; } } return b; }
function resetToRoad() { const b = laneAt(S.x, S.z, S.yaw); place(b.x, b.z, b.yaw, b.y); }
