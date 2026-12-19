/* ===== 科學擲骰引擎（2026/12/17）=====
   從物理實驗室（lab.js）搬過來的核心：三顆骰子 → 仰角、初速、方向 → 球的飛行／滾動 → 野手防守圓與傳球時間。
   參數固定（PDEF，跟實驗室校準後的值一樣）；跑壘由經典引擎的擲骰對決處理，這裡提供距離與姿勢修正（runMod）和傳球時間（thrT）。
   實驗室調參數後要同步到這裡的 PDEF。 */
(function (root) {
  'use strict';
  const DEG = Math.PI / 180, G = 9.8;
  const PDEF = {
    aOff: 15, devMax: 48, ovK: 1, baseFlat: 13.7, baseSky: 19.5, skyEVk: 1, pwK: 6, pwDev: 15, pwEV: 6,
    evLo: 100, evHi: 172, evCap: 185, mishit: 0.79, sprSd: 26, pull: 5,
    drag: 0.73, wallL: 100, wallC: 122, hang: 1.0, gbFac: 0.74, gbDec: 3.2, rollK: 0.44, rollDec: 6,
    ofDeep: 0.95, reach: 1.3, react: 0.86, vrun: 7, rmaxIF: 18.4, rmaxOF: 42, rmaxC: 9.5, rmaxP: 5, jump: 2.45,
    triPhi: 8, lineDeg: 32, triAI: 0.62, tTrans: 0.58, ofTrans: 0.65, chaseK: 0.78, thrLo: 24, thrHi: 42, runFast: 3.85, runSlow: 4.75, bsLo: 6.4, bsHi: 7.85, margin: 0.25, errK: 0.01,
    ofIn: 0.88, ofBack: 1.07, tagBase: 65, tagK: 2, tagCome: 10, tagStretch: 8, tagAI: 0.7,
    infIn: 0.85, adv2H: 45, adv13: 45, adv1H: 60, advK: 2, advTwo: 12, leadOff: 3.5, dpPivot: 0.55, skyAI: 5,
    mvFree: 3, mvK: 0.025, revK: 0.5, skillCut: 1, mvErr: 0.05,
    buntEV: 40, buntIdeal: -15, dragIdeal: -10, buntDev: 0.4, buntSk: 2, buntDir: 22, buntSd: 7, cornIn: 0.7, dragReact: 0.25, dragRun: 0.25, sqHead: 1.3, pScale: 0.85, buntK: 0.4, sacHead: 0.6, buntCharge: 0.4, buntPivot: 0.3
  };
  const P = Object.assign({}, PDEF);
  /* ---------- 球場 ---------- */
  const BASES = { '1B': [19.4, 19.4], '2B': [0, 38.8], '3B': [-19.4, 19.4], H: [0, 0] };
  const SPOT = { P: [0, 18.4], C: [0, -1.2], '1B': [16.5, 26], '2B': [10, 41], SS: [-10, 41], '3B': [-16.5, 26], LF: [-33, 80], CF: [0, 94], RF: [33, 80] };
  const IF = ['P', 'C', '1B', '2B', 'SS', '3B'], OF = ['LF', 'CF', 'RF'];
  let ofMul = 1, infMul = 1; const OFPOS = { in: '前進', norm: '正常', back: '後退' };
  const spot = k => OF.includes(k) ? [SPOT[k][0] * P.ofDeep * ofMul, SPOT[k][1] * P.ofDeep * ofMul] : ['1B', '2B', 'SS', '3B'].includes(k) ? [SPOT[k][0] * infMul, SPOT[k][1] * infMul] : SPOT[k];   // 外野站位深度可以調
  const wall = phi => P.wallC - (P.wallC - P.wallL) * Math.pow(Math.abs(phi) / (Math.PI / 4), 2);   // 規格書是兩翼 100、中外野 112；預設改成大巨蛋／大聯盟常見的 100、122
  const ZONE_DIR = { C: [0, 45], '1B': [37, 7], '2B': [16, 9], '3B': [-37, 7], SS: [-16, 9], LF: [-28, 13], CF: [0, 15], RF: [28, 13] };   // 守位區 → 方向（中心°、範圍±°）
  const ZONE_N = { K: '三振', BB: '四壞', C: '捕手前', '1B': '一壘方向', '2B': '二壘方向', '3B': '三壘方向', SS: '游擊方向', LF: '左外野', CF: '中外野', RF: '右外野' };
  const POSZ = { P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', SS: '游擊手', '3B': '三壘手', LF: '左外野手', CF: '中外野手', RF: '右外野手' };
  /* ---------- 亂數 ---------- */
  let seed = (Date.now() % 2147483646) + 1;
  let RNG = null; const rnd = () => RNG ? RNG() : (seed = seed * 16807 % 2147483647) / 2147483647;
  const d100 = () => 1 + Math.floor(rnd() * 100);
  function probit(p) {   // 常態分布反函數（Acklam 近似）
    const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924], b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857], c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878], d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
    const q = Math.min(0.9999, Math.max(0.0001, p));
    if (q < 0.02425) { const r = Math.sqrt(-2 * Math.log(q)); return (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); }
    if (q > 1 - 0.02425) { const r = Math.sqrt(-2 * Math.log(1 - q)); return -(((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); }
    const r = q - 0.5, t = r * r; return (((((a[0] * t + a[1]) * t + a[2]) * t + a[3]) * t + a[4]) * t + a[5]) * r / (((((b[0] * t + b[1]) * t + b[2]) * t + b[3]) * t + b[4]) * t + 1);
  }

  /* ---------- 球員 → 物理數值 ---------- */
  const cap = v => Math.max(-25, Math.min(25, v));
  const zw = (p, k) => p.tb[k] ? p.tb[k][1] - p.tb[k][0] + 1 : 0;
  const AVG_IF = 0.557;   // 中職投手內野區比例的平均（實驗室算出來的）
  const gbLean = p => { const bip = Math.max(1, 100 - zw(p, 'K') - zw(p, 'BB')); return ((zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS')) / bip - AVG_IF) * 2; };   // >0：滾地球型投手
  // 失誤值：照正式比賽（engine.js erOf）—— 沒寫失誤值的球員依主守位給基準，守備範圍大的少一點，再依編號固定起伏，1～6
  const ER_BASE = { C: 2, '1B': 1.5, '2B': 3, '3B': 4.5, SS: 4, LF: 2, CF: 2, RF: 2 }, INFP = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1 };
  function idNoise(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000 - 0.5; }
  const errOf = f => { if (f.er != null) return f.er; const pos0 = (f.pos && f.pos[0]) || 'LF', base = ER_BASE[pos0] != null ? ER_BASE[pos0] : 3, dv = ((f.hi - f.lo) - (INFP[pos0] && pos0 !== 'C' ? 64 : 59)) / 6; return Math.max(1, Math.min(6, Math.round(base - Math.max(-1, Math.min(1, (dv || 0) * 0.4)) + idNoise(f.id) * 1.2))); };
  function fielderOf(pos, f) {   // 守位 pos、球員 f（投手位置用投手資料）
    if (pos === 'P' || !f) { const vel = f && f.vel != null ? f.vel : 50; return { pos, n: f ? f.n : '投手', scale: P.pScale, vrun: P.vrun * 0.95, thr: P.thrLo + (P.thrHi - P.thrLo) * Math.max(0, Math.min(1, (vel - 25) / 60)), rmax: P.rmaxP * P.pScale, err: 3, pit: true }; }
    const w = (f.hi - f.lo), off = f.pos && !f.pos.includes(pos) && !(OF.includes(pos) && f.pos.some(x => OF.includes(x)));
    let scale = Math.max(0.8, Math.min(1.2, 0.85 + (w - 55) / 30 * 0.3)) * (off ? 0.85 : 1);
    if (pos === 'C') scale = 1;
    const vrun = P.vrun * (0.88 + 0.24 * Math.max(0, Math.min(1, (f.sp - 20) / 60)));
    const thr = P.thrLo + (P.thrHi - P.thrLo) * Math.max(0, Math.min(1, (f.ar - 25) / 60));
    const rmax = (pos === 'C' ? P.rmaxC : OF.includes(pos) ? P.rmaxOF : P.rmaxIF) * scale;
    return { pos, n: f.n, scale, vrun, thr, rmax, err: errOf(f) + (off ? 1 : 0), f };
  }
  const R = (fd, t, nolim) => { const r = (P.reach + fd.vrun * Math.max(0, t - P.react - (fd.ra || 0))) * fd.scale; return nolim ? r : Math.min(fd.rmax, r); };
  const bs = r => P.bsLo + (P.bsHi - P.bsLo) * Math.max(0, Math.min(1, ((r && r.sp != null ? r.sp : 50) - 20) / 60));   // 壘間跑速 m/s（看跑速）
  const runT = b => P.runSlow - (P.runSlow - P.runFast) * Math.max(0, Math.min(1, (b.sp - 20) / 60)) - (b.b === 'L' ? 0.08 : 0);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const zIF = p => zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS'), zOF = p => zw(p, 'LF') + zw(p, 'CF') + zw(p, 'RF');
  function gauss() { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
  const BN = ['本壘', '一壘', '二壘', '三壘', '本壘'], BK = [null, '1B', '2B', '3B', 'H'], LEG = 27.43;
  const BUNT_N = { sac: '犧牲觸擊', sq: '強迫取分', drag: '偷點' };
  function buntCore(bat, pit, def, bk) {
    const ev = { swing: 'bunt', bunt: bk, bat: bat.n, pit: pit.n }, dc = cap(bat.sk - pit.ctl), sh = Math.trunc(dc / 2);
    const k = zw(pit, 'K'), i1 = zIF(pit), o1 = zOF(pit), R0 = d100(), r = Math.max(1, Math.min(100, R0 + sh));
    let zone = r <= k * P.buntK ? 'K' : r <= k + i1 + o1 ? 'IF' : 'BB';
    if (R0 <= 2) zone = 'K'; else if (R0 >= 98 && R0 <= 99) zone = 'BB'; else if (R0 === 100) zone = 'HBP';
    Object.assign(ev, { R0, sh, zone, tb4: [k, i1, o1, 100 - k - i1 - o1] });
    if (zone === 'K') { ev.res = 'BF'; ev.txt = `${BUNT_N[bk.kind]}失敗：點成界外飛球被接殺`; return ev; }
    if (zone === 'BB' || zone === 'HBP') { ev.res = zone; ev.txt = zone === 'BB' ? '四壞保送（沒有觸擊）' : '觸身球'; return ev; }
    const D2 = d100(), q = Math.round((bat.sk - pit.vel) * P.buntSk), Q = D2 + q, dev = Math.max(0, 100 - Q) * P.buntDev, up = D2 % 2 === 1;
    const ideal = bk.kind === 'drag' ? P.dragIdeal : P.buntIdeal, th = ideal + (up ? dev : -dev), kmh = P.buntEV, v = kmh / 3.6;
    const phiDeg = Math.max(-44, Math.min(44, (bk.side === '1B' ? P.buntDir : -P.buntDir) + gauss() * P.buntSd)), phi = phiDeg * DEG, dir = [Math.sin(phi), Math.cos(phi)];
    Object.assign(ev, { D2, q, Q, dev, up, th, kmh, phiDeg, base: ideal, dc, dp: 0 });
    ev.type = th <= 10 ? 'GB' : 'PU';
    const F = Object.keys(SPOT).map(k2 => { const f = Object.assign(fielderOf(k2, k2 === 'P' ? pit : def[k2]), { at: spot(k2) }); if (bk.kind !== 'drag' && (k2 === '1B' || k2 === '3B')) f.at = [f.at[0] * P.cornIn, f.at[1] * P.cornIn]; if (bk.kind === 'drag') f.ra = P.dragReact; else if (['P', '1B', '3B'].includes(k2)) f.ra = -P.buntCharge; return f; });
    ev.F = F; if (bk.kind === 'drag') ev.runAdj = P.dragRun;
    if (ev.type === 'GB') { const vg = v * Math.max(0.2, Math.min(1, 1.08 + 0.024 * th)); return ground(ev, bat, F, v, dir, th, vg); }
    return air(ev, bat, F, v, dir, th, phi);
  }
  function paCore(bat, pit, def, swing) {
    const ev = { swing, bat: bat.n, pit: pit.n }, dc = cap(bat.sk - pit.ctl), dp = cap(bat.pw - pit.vel), sh = Math.trunc(dc / 2) - (swing === 'sky' ? P.pwK : 0);   // 強振：揮空變多
    // 第 1 顆：投手骰。投球表只分四塊：三振／內野／外野／四壞（技巧−控球平移、保底照現行規則）
    const k = zw(pit, 'K'), i1 = zIF(pit), o1 = zOF(pit), R0 = d100(), r = Math.max(1, Math.min(100, R0 + sh));
    let zone = r <= k ? 'K' : r <= k + i1 ? 'IF' : r <= k + i1 + o1 ? 'OF' : 'BB';
    if (R0 <= 3) zone = 'K'; else if (R0 >= 98 && R0 <= 99) zone = 'BB'; else if (R0 === 100) zone = 'HBP';
    Object.assign(ev, { R0, sh, zone, tb4: [k, i1, o1, 100 - k - i1 - o1] });
    if (zone === 'K' || zone === 'BB' || zone === 'HBP') { ev.res = zone; ev.txt = zone === 'K' ? '三振' : zone === 'BB' ? '四壞保送' : '觸身球'; return ev; }
    // 第 2 顆：角度骰。100＝沒有偏離；0＝偏 devMax°；超過 100 的點數加到力量骰；低於 0 照比例偏更多
    const D2 = d100(), A = D2 + dc + P.aOff - (swing === 'sky' ? P.pwDev : 0), dev = Math.max(0, (100 - A) / 100 * P.devMax), ov = Math.max(0, A - 100) * P.ovK;
    const base = swing === 'sky' ? P.baseSky : P.baseFlat, th = base + (zone === 'IF' ? -dev : dev);
    // 第 3 顆：力量骰。0～100 → evLo～evHi（超出照比例延伸）；偏離越大初速越低；強振加初速
    const D3 = d100(), W = D3 + dp + ov;
    let kmh = P.evLo + (P.evHi - P.evLo) * W / 100 - P.mishit * dev; if (swing === 'sky') kmh = kmh * P.skyEVk + P.pwEV;   // 強振：揮得更用力
    if (kmh > P.evCap) kmh = P.evCap + (kmh - P.evCap) * 0.35; kmh = Math.max(25, kmh);
    // 方向：中間多、兩邊少，稍微偏拉打方向（右打偏左、左打偏右）
    const pull = bat.b === 'L' ? P.pull : bat.b === 'S' ? 0 : -P.pull, phiDeg = Math.max(-44, Math.min(44, pull + gauss() * P.sprSd)), phi = phiDeg * DEG;
    Object.assign(ev, { D2, A, dev, ov, D3, W, dc, dp, th, kmh, phiDeg, base });
    const v = kmh / 3.6, dir = [Math.sin(phi), Math.cos(phi)];
    ev.type = th < 10 ? 'GB' : th < 25 ? 'LD' : th < 50 ? 'FB' : 'PU';
    const F = Object.keys(SPOT).map(k2 => Object.assign(fielderOf(k2, k2 === 'P' ? pit : def[k2]), { at: spot(k2) }));
    ev.F = F;
    if (ev.type === 'GB') return ground(ev, bat, F, v, dir, th);
    return air(ev, bat, F, v, dir, th, phi);
  }
  function tEnd(ev) {
    let T = ev.pick ? ev.pick.t + 0.2 : ev.tair ? ev.tair + 0.3 : 0; for (const h of (ev.thrs || (ev.thr ? [ev.thr] : []))) T = Math.max(T, h.t1 + 0.25);
    if (ev.after && T) for (const m of ev.after.mv) T = Math.max(T, (m.stop != null ? Math.min(m.stop, m.t1) : m.t1) + 0.25);
    if (ev.after && ev.after.dz) for (const z of ev.after.dz) T = Math.max(T, z[2] + 0.7);
    return ev.res === 'HR' ? Math.min(T, (ev.tair || 4) + 2.5) : Math.min(T, 14);
  }
  function along(dir, s) { return [dir[0] * s, dir[1] * s]; }
  /* 內野手移動後傳球：移動越遠出手越慢；移動方向和傳球方向相反（例如游擊往三壘方向撲、再回身傳一壘）更慢；守備範圍大的可以減免 */
  function thrPen(fd, pt, to) {
    const tg = BASES[to] || [0, 0], mv = [pt[0] - fd.at[0], pt[1] - fd.at[1]], m = Math.hypot(...mv), tv = [tg[0] - pt[0], tg[1] - pt[1]], tl = Math.hypot(...tv) || 1;
    const cosv = m > 0.5 ? (mv[0] * tv[0] + mv[1] * tv[1]) / (m * tl) : 0, rng = fd.rng != null ? fd.rng : fd.f && fd.f.hi != null ? fd.f.hi - fd.f.lo : 60;
    const cut = Math.max(0, Math.min(1, (rng - 55) / 30)) * P.skillCut, raw = Math.max(0, m - P.mvFree) * P.mvK + Math.max(0, -cosv) * Math.min(1, m / 8) * P.revK;
    const pen = raw * (1 - cut);
    return { pen, raw, m, cosv, cut, txt: pen >= 0.03 || raw >= 0.03 ? `移動 ${m.toFixed(1)} 公尺${cosv < -0.3 ? '後逆向傳球' : ''}，出手慢 ${pen.toFixed(2)} 秒${cut > 0.05 && raw > 0.02 ? `（守備範圍 ${rng} 減免 ${Math.round(cut * 100)}%）` : ''}` : '' };
  }
  function fieldAndThrow(ev, bat, fd, pt, t, why) {   // 野手在 t 秒、pt 位置拿到球 → 傳一壘 vs 打者
    if (rnd() < fd.err * P.errK) { ev.res = 'E'; ev.ek = 'C'; ev.txt = `${POSZ[fd.pos]} ${fd.n} 失誤（失誤值 ${fd.err}）！打者上一壘`; ev.pick = { fd, pt, t }; return ev; }
    ev.why = `${why}，${POSZ[fd.pos]} ${fd.n} 在 ${t.toFixed(2)} 秒拿到球`;
    const tp = fd.pos === '1B' ? null : thrPen(fd, pt, '1B'); ev.tpen = tp;
    if (tp && rnd() < tp.pen * P.mvErr) { ev.res = 'E'; ev.ek = 'T'; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} ${tp.txt}，傳一壘暴傳 → 失誤`; ev.pick = { fd, pt, t }; return ev; }
    let tb = fd.pos === '1B' ? t + dist(pt, BASES['1B']) / fd.vrun : t + P.tTrans + tp.pen + dist(pt, BASES['1B']) / fd.thr; const tr = runT(bat) - (ev.runAdj || 0);
    if (fd.pos === '1B' && dist(pt, BASES['1B']) > 8) {   // 一壘手離壘包太遠：投手（觸擊時是二壘手）補位一壘
      const cv = ev.bunt ? ['二壘手', spot('2B'), 0.3] : ['投手', spot('P'), P.react * 0.6], tc = cv[2] + dist(cv[1], BASES['1B']) / (P.vrun * 0.95);
      tb = Math.max(t + P.tTrans + dist(pt, BASES['1B']) / fd.thr, tc + 0.1); ev.cover = cv[0]; why += `，${cv[0]}補位一壘（${tc.toFixed(2)} 秒到）`;
      ev.thr = { from: pt, to: '1B', t0: t + P.tTrans, t1: tb };
    }
    if (tp && tp.txt) why += `，${tp.txt}`;
    ev.pick = { fd, pt, t, tdef: tb, trun: tr };
    if (!ev.cover) ev.thr = { from: pt, to: '1B', t0: fd.pos === '1B' ? t : t + P.tTrans + tp.pen, t1: tb, run: fd.pos === '1B' };
    if (tb <= tr) { ev.res = 'GO'; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} ${fd.pos === '1B' && !ev.cover ? '自己踩壘' : '傳一壘'}（${tb.toFixed(2)} 秒）比打者（${tr.toFixed(2)} 秒）快 → 刺殺出局`; }
    else { ev.res = '1B'; ev.ifh = true; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} 傳一壘 ${tb.toFixed(2)} 秒，打者 ${tr.toFixed(2)} 秒先到 → 內野安打`; }
    return ev;
  }
  function ground(ev, bat, F, v, dir, th, vgOv) {
    const vg = vgOv != null ? vgOv : v * Math.cos(Math.max(0, th) * DEG) * P.gbFac * (th < 0 ? 0.87 : 1), a = P.gbDec;
    const sStop = a > 0 ? vg * vg / (2 * a) : 1e9, tAt = s => a > 0 ? (vg - Math.sqrt(Math.max(0, vg * vg - 2 * a * s))) / a : s / vg;
    ev.vg = vg; ev.gA = a; let best = null;
    for (const fd of F) {
      if (OF.includes(fd.pos)) continue;
      const s = fd.at[0] * dir[0] + fd.at[1] * dir[1], perp = Math.abs(fd.at[0] * dir[1] - fd.at[1] * dir[0]);
      if (s <= 0 && fd.pos !== 'C') continue;
      let t, pt;
      if (fd.pos === 'C' && sStop > 8) continue;   // 捕手只處理本壘前的軟弱滾地球
      if (fd.pos !== 'C' && s < sStop) { t = tAt(s); if (perp > R(fd, t)) continue; pt = along(dir, s); }
      else {   // 球在野手前面就會停：野手往前衝，在球還在滾的時候撿起來（每 0.05 秒檢查一次）
        const tS = tAt(sStop); t = null;
        for (let u = 0.05; u <= tS + 0.001; u += 0.05) { const q = along(dir, Math.min(sStop, a > 0 ? vg * u - a * u * u / 2 : vg * u)); if (dist(fd.at, q) <= R(fd, u, true) && dist(fd.at, q) <= fd.rmax * 1.6) { t = Math.max(u, P.react + (fd.ra || 0), 0.4); pt = q; break; } }
        if (t == null) { pt = along(dir, sStop); const d = dist(fd.at, pt); if (d > fd.rmax * 1.6) continue; t = Math.max(tS, (d / fd.scale - P.reach) / fd.vrun + P.react + (fd.ra || 0)); }
      }
      if (!best || t < best.t) best = { fd, t, pt };
    }
    ev.tline = { kind: 'gb', vg, a, dir };
    const sOf = t => Math.min(sStop, a > 0 ? (t < vg / a ? vg * t - a * t * t / 2 : sStop) : vg * t);
    ev.anim = { pos: t => along(dir, Math.min(sOf(t), wall(Math.atan2(dir[0], dir[1])) - 1)) };
    if (best) return fieldAndThrow(ev, bat, best.fd, best.pt, best.t, `滾地球（初速 ${ev.kmh.toFixed(0)} km/h）被 ${POSZ[best.fd.pos]} 攔到`);
    return chase(ev, bat, F, dir, (t) => { const s = Math.min(sStop, a > 0 ? vg * t - a * t * t / 2 : vg * t); return Math.min(s, wall(Math.atan2(dir[0], dir[1])) - 1); }, 0, `滾地球穿越內野`);
  }
  function air(ev, bat, F, v, dir, th, phi) {
    const vy = v * Math.sin(th * DEG), tair = 2 * vy / G * P.hang, rl = v * Math.cos(th * DEG) * (2 * vy / G) * P.drag, vh = rl / tair;
    const hAt = t => 1 + vy * t - G * t * t / 2 * (1 / P.hang) * (1 / P.hang) + 0;   // 擊球高度約 1 公尺
    Object.assign(ev, { tair, rl, vh, wall: wall(phi), vy, vr0: v * Math.cos(th * DEG) * P.rollK, s0: Math.min(rl, wall(phi) - 0.5) });
    if (ev.type === 'PU' && rl > 55) ev.type = 'FB';   // 仰角很高但飛到外野：算高飛球，不是內野飛球
    ev.tline = { kind: 'air', vh, tair, dir, rl }; ev.hAt = t => t <= tair ? Math.max(0, hAt(t)) : 0;
    ev.anim = { pos: t => along(dir, vh * Math.min(t, tair)) };
    if (rl >= wall(phi) && th >= 14) { ev.res = 'HR'; ev.txt = `飛行 ${rl.toFixed(0)} 公尺，超過全壘打牆（${wall(phi).toFixed(0)} 公尺）→ 全壘打！`; return ev; }
    // 平飛球被內野手半空攔下
    if (th < 25) for (const fd of F) {
      if (OF.includes(fd.pos) || fd.pos === 'C') continue;
      const s = fd.at[0] * dir[0] + fd.at[1] * dir[1], perp = Math.abs(fd.at[0] * dir[1] - fd.at[1] * dir[0]);
      if (s <= 0 || s >= rl) continue; const t = s / vh, h = hAt(t);
      if (h > 0 && h <= P.jump && perp <= R(fd, t)) { if (rnd() < fd.err * P.errK) { ev.res = 'E'; ev.ek = 'C'; ev.txt = `平飛球通過 ${POSZ[fd.pos]}，${fd.n} 漏接 → 失誤（失誤值 ${fd.err}）`; ev.pick = { fd, pt: along(dir, s), t }; return ev; } ev.res = 'LO'; ev.txt = `平飛球通過 ${POSZ[fd.pos]} 時高 ${h.toFixed(1)} 公尺，${fd.n} 跳接 → 平飛接殺`; ev.pick = { fd, pt: along(dir, s), t }; return ev; }
    }
    const land = along(dir, Math.min(rl, wall(phi) - 0.5));
    if (rl < wall(phi)) {
      let best = null; for (const fd of F) { const d = dist(fd.at, land); if (d <= R(fd, tair) && (!best || d / R(fd, tair) < best.k)) best = { fd, k: d / R(fd, tair) }; }
      if (best && rnd() < Math.max(0, best.fd.err - (ev.type === 'PU' || rl < 40 ? 1 : 0)) * P.errK) { ev.res = 'E'; ev.ek = OF.includes(best.fd.pos) ? 'O' : 'C'; ev.txt = `${ev.type === 'PU' ? '內野飛球' : ev.type === 'LD' ? '平飛球' : '高飛球'}落點在 ${POSZ[best.fd.pos]} ${best.fd.n} 範圍內，但漏接 → 失誤（失誤值 ${best.fd.err}）`; ev.pick = { fd: best.fd, pt: land, t: tair }; return ev; }
      if (best) { const ifc = IF.includes(best.fd.pos); if (ev.type === 'PU' && !ifc) ev.type = 'FB'; ev.res = ifc && ev.type !== 'LD' ? 'PO' : ev.type === 'LD' ? 'LO' : 'FO'; ev.txt = `${ev.res === 'PO' ? '內野飛球' : ev.type === 'LD' ? '平飛球' : '高飛球'}滯空 ${tair.toFixed(1)} 秒，落點離 ${POSZ[best.fd.pos]} ${best.fd.n} ${dist(best.fd.at, land).toFixed(1)} 公尺（他的範圍 ${R(best.fd, tair).toFixed(1)}）→ 接殺`; ev.pick = { fd: best.fd, pt: land, t: tair }; return ev; }
    }
    const vr = v * Math.cos(th * DEG) * P.rollK, a = P.rollDec, s0 = Math.min(rl, wall(phi) - 0.5);
    const roll = dt => dt < vr / a ? vr * dt - a * dt * dt / 2 : vr * vr / (2 * a);
    if (s0 < 50) {   // 小飛球、平飛球落在內野或內外野交界沒人接：內野手（含投手、捕手）比外野手先撿到，就撿起來傳壘（2026/12/18：原本只到 30 公尺）
      let pk = null, of = Infinity;
      for (const fd of F) { const isOF = OF.includes(fd.pos); for (let u = tair; u < tair + 4; u += 0.05) { const q = along(dir, s0 + roll(u - tair)); if (dist(fd.at, q) <= R(fd, u, true)) { if (isOF) of = Math.min(of, u); else if (!pk || u < pk.t) pk = { fd, t: Math.max(u, P.react + (fd.ra || 0)), pt: q }; break; } } }
      if (pk && (s0 < 30 || pk.t <= of)) { ev.type = ev.type === 'PU' ? 'PU' : ev.type; ev.anim = { pos: t => along(dir, t <= tair ? s0 * t / tair : s0 + roll(t - tair)) }; ev.tline.kind = 'air'; return fieldAndThrow(ev, bat, pk.fd, pk.pt, pk.t, `${ev.type === 'LD' ? '平飛球' : '小飛球'}落地（${s0.toFixed(0)} 公尺）沒人接到`); }
    }
    return chase(ev, bat, F, dir, t => t <= tair ? s0 * t / tair : Math.min(wall(phi) - 0.5, s0 + roll(t - tair)), tair, rl >= wall(phi) ? '打到全壘打牆彈回來' : `${ev.type === 'LD' ? '平飛球' : ev.type === 'PU' ? '小飛球' : '高飛球'}落地（${s0.toFixed(0)} 公尺）沒人接到`);
  }
  const PW = {}; function pWin(a, d) { const k = a + ',' + d; if (PW[k] == null) { let w = 0; for (let i = 1; i <= 100; i++) for (let j = 1; j <= 100; j++) if (i + a > j + d) w++; PW[k] = w / 1e4; } return PW[k]; }   // 跑壘擲骰：d100＋跑速 > d100＋肩膀（平手算守方）
  function chase(ev, bat, F, dir, posAt, t0, why) {   // 球沒被攔到：野手追球（落地後半徑不受上限）、再算打者能跑到幾壘
    let pick = null;
    for (let t = t0 + 0.05; t < t0 + 15 && !pick; t += 0.05) {
      const pt = along(dir, posAt(t));
      for (const fd of F) { if (fd.pos === 'P' || fd.pos === 'C') continue; if (dist(fd.at, pt) <= R(fd, t, true) * P.chaseK) { if (!pick || t < pick.t) pick = { fd, pt, t }; } }
    }
    if (!pick) pick = { fd: F.find(f => f.pos === 'CF'), pt: along(dir, posAt(t0 + 15)), t: t0 + 15 };
    const tr = runT(bat), base = [null, '1B', '2B', '3B'], bt = k => tr + (k - 1) * 27.43 / bs(bat);
    let k = 1;
    { const thr = pick.t + P.ofTrans + dist(pick.pt, BASES['2B']) / pick.fd.thr; if (bt(2) + P.margin < thr) k = 2; }   // 二壘：時間賽跑
    const behind = ev.tline.kind === 'air' && ev.phiDeg > P.triPhi && Math.min(ev.rl, ev.wall) > Math.hypot(...spot(ev.phiDeg > 22 ? 'RF' : 'CF')) + 3;   // 偏右邊、落在外野手後方
    const line1 = ev.tline.kind === 'gb' && ev.phiDeg >= P.lineDeg;   // 沿一壘邊線穿過內野
    if (line1) k = Math.max(k, 2);
    ev.res = base[k]; ev.pick = Object.assign(pick, { trun: tr });
    ev.anim = { pos: t => along(dir, posAt(Math.min(t, pick.t))) };
    { const to = k === 1 ? '2B' : '3B', t0 = pick.t + P.ofTrans; ev.thr = { from: pick.pt, to, t0, t1: t0 + dist(pick.pt, BASES[to]) / pick.fd.thr }; }
    ev.txt = `${why}，${POSZ[pick.fd.pos]} ${pick.fd.n} 在 ${pick.t.toFixed(1)} 秒撿到球（離本壘 ${Math.hypot(...pick.pt).toFixed(0)} 公尺）→ ${['', '一壘安打', '二壘安打', '三壘安打'][k]}${ev.errAdd ? '（傳球失誤多跑一個壘）' : ''}`;
    return ev;
  }
  const RES_N = { BF: '觸擊失敗', K: '三振', BB: '四壞', HBP: '觸身', '1B': '一壘安打', '2B': '二壘安打', '3B': '三壘安打', HR: '全壘打', GO: '滾地出局', FO: '高飛接殺', LO: '平飛接殺', PO: '內野飛球接殺', E: '失誤上壘', '2BX': '二壘安打（衝三壘出局）' };
  const TYPE_N = { GB: '滾地球', LD: '平飛球', FB: '高飛球', PU: '內野飛球' };
  const HIT_RES = ['1B', '2B', '3B', 'HR', 'E', '2BX'];
  function w2c(x, y, W, H) { const sc = Math.min(H * 0.86 / 128, W * 0.94 / 178); return [W / 2 + x * sc, H * 0.95 - y * sc, sc]; }
  function relevant(ev, t) {   // 跟這顆球最有關的 1～2 位野手
    if (!ev.F || !ev.anim) return [];
    const tgt = ev.pick ? ev.pick.pt : ev.anim.pos(tEnd(ev)), free = ev.tair != null && HIT_RES.includes(ev.res) && t > ev.tair;
    const out = ev.F.filter(f => f.pos !== 'C' || (ev.pick && ev.pick.fd === f)).map(f => ({ f, k: dist(f.at, tgt) / Math.max(0.1, R(f, Math.max(t, 0.5), free)) })).sort((x, y) => x.k - y.k);
    const r = ev.pick ? [ev.pick.fd] : []; for (const o of out) { if (r.length >= 2) break; if (!r.includes(o.f) && (r.length === 0 || o.k < 1.9)) r.push(o.f); }
    return r;
  }
  function drawField(cv, ev, t, done, DOTS, RES) {
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const P2 = (x, y) => w2c(x, y, W, H), [hx, hy, sc] = P2(0, 0);
    c.fillStyle = '#0f2a1b'; c.fillRect(0, 0, W, H);
    // 外野草皮＋全壘打牆
    c.beginPath(); c.moveTo(hx, hy); for (let i = 0; i <= 60; i++) { const a = (-45 + 1.5 * i) * DEG, r = wall(a), q = P2(r * Math.sin(a), r * Math.cos(a)); c.lineTo(q[0], q[1]); } c.closePath(); c.fillStyle = '#1f6b3a'; c.fill();
    c.save(); c.clip(); for (let r = 30; r <= 130; r += 16) { c.beginPath(); c.arc(hx, hy, r * sc, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,255,255,.04)'; c.lineWidth = 8 * sc; c.stroke(); } c.restore();
    c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (-45 + 1.5 * i) * DEG, r = wall(a), q = P2(r * Math.sin(a), r * Math.cos(a)); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.strokeStyle = '#eab308'; c.lineWidth = 3; c.stroke();
    { const q = P2(0, wall(0) + 3); c.fillStyle = 'rgba(250,204,21,.8)'; c.font = '600 11px system-ui'; c.textAlign = 'center'; c.fillText(`${Math.round(wall(0))}m`, q[0], q[1]); const l = P2(-wall(45 * DEG) * 0.707 + 4, wall(45 * DEG) * 0.707 + 4); c.fillText(`${Math.round(wall(45 * DEG))}m`, l[0], l[1]); }
    // 內野紅土、草皮、邊線、壘包
    c.beginPath(); c.moveTo(hx, hy); c.arc(hx, hy, 42 * sc, -Math.PI * 0.75, -Math.PI * 0.25); c.closePath(); c.fillStyle = '#7a5233'; c.fill();
    const b1 = P2(...BASES['1B']), b2 = P2(...BASES['2B']), b3 = P2(...BASES['3B']);
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(b1[0], b1[1]); c.lineTo(b2[0], b2[1]); c.lineTo(b3[0], b3[1]); c.closePath(); c.fillStyle = '#1f6b3a'; c.fill();
    const lc = P2(-wall(-45 * DEG) * 0.7071, wall(-45 * DEG) * 0.7071), rc = P2(wall(45 * DEG) * 0.7071, wall(45 * DEG) * 0.7071);
    c.beginPath(); c.moveTo(lc[0], lc[1]); c.lineTo(hx, hy); c.lineTo(rc[0], rc[1]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; c.stroke();
    const md = P2(0, 18.4); c.beginPath(); c.arc(md[0], md[1], 2.6 * sc, 0, Math.PI * 2); c.fillStyle = '#8a5f3d'; c.fill();
    for (const q of [[hx, hy], b1, b2, b3]) { c.fillStyle = '#fff'; c.fillRect(q[0] - 3, q[1] - 3, 6, 6); }
    // 過去的落點
    for (const d of (DOTS || [])) { const q = P2(d[0], d[1]); if (d[2] === 'HR') { c.fillStyle = '#fbbf24'; c.font = '13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', q[0], q[1]); c.textBaseline = 'alphabetic'; } else if (HIT_RES.includes(d[2]) && d[2] !== '2BX') { c.beginPath(); c.arc(q[0], q[1], 3, 0, Math.PI * 2); c.fillStyle = 'rgba(52,211,153,.85)'; c.fill(); } else { c.strokeStyle = 'rgba(251,113,133,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(q[0] - 2.5, q[1] - 2.5); c.lineTo(q[0] + 2.5, q[1] + 2.5); c.moveTo(q[0] + 2.5, q[1] - 2.5); c.lineTo(q[0] - 2.5, q[1] + 2.5); c.stroke(); } }
    // 野手（相關的畫防守圓，撿球的人跑向球）
    const rel = ev ? relevant(ev, t) : [], isOut = ev && !HIT_RES.includes(ev.res);
    const Fs = ev && ev.F ? ev.F : Object.keys(SPOT).map(k => ({ pos: k, at: spot(k) }));
    for (const f of Fs) {
      const on = rel.includes(f), me = ev && ev.pick && ev.pick.fd === f, [fx, fy] = P2(...f.at);
      if (on && f.scale != null) {
        const free = ev.tair != null && HIT_RES.includes(ev.res) && t > ev.tair || (ev.tline && ev.tline.kind === 'gb' && !ev.thr ? true : false);
        const tr = isOut && ev.pick ? Math.min(t, ev.pick.t) : t, r = R(f, tr, free) * (free ? P.chaseK : 1) * sc; c.beginPath(); c.arc(fx, fy, r, 0, Math.PI * 2);
        if (me && done) { c.fillStyle = isOut ? 'rgba(251,113,133,.25)' : 'rgba(251,191,36,.25)'; c.strokeStyle = isOut ? 'rgba(251,113,133,.95)' : 'rgba(251,191,36,.95)'; c.lineWidth = 2; }
        else { c.fillStyle = 'rgba(56,189,248,.16)'; c.strokeStyle = 'rgba(56,189,248,.7)'; c.lineWidth = 1.5; }
        c.fill(); c.stroke();
      }
      let px = fx, py = fy;
      const cv = ev && ev.after && ev.after.cov && ev.after.cov.find(q => q[0] === f.pos);
      if (cv && !me) { const tg = cv[1] === 'H' ? [0, -0.8] : BASES[cv[1]], d = dist(f.at, tg), ta = Math.max(0.35, cv[2]), u = Math.max(0, Math.min(1, (t - 0.25) / Math.max(0.1, ta - 0.25))), q = P2(f.at[0] + (tg[0] - f.at[0]) * u, f.at[1] + (tg[1] - f.at[1]) * u); px = q[0]; py = q[1]; }
      if (me && f.vrun) { const tgt = ev.pick.pt, d = dist(f.at, tgt), m = Math.min(d, Math.max(0, t - P.react) * f.vrun * (f.scale || 1)), u = d ? m / d : 0, q = P2(f.at[0] + (tgt[0] - f.at[0]) * u, f.at[1] + (tgt[1] - f.at[1]) * u); px = q[0]; py = q[1]; }
      c.beginPath(); c.arc(px, py, on ? 5 : 4, 0, Math.PI * 2); c.fillStyle = me ? '#fbbf24' : on ? '#38bdf8' : '#cbd5e1'; c.fill();
      c.fillStyle = on ? '#fff' : 'rgba(226,232,240,.75)'; c.font = (on ? '800 11px' : '600 10px') + ' system-ui'; c.textAlign = 'center'; c.fillText(f.pos, px, py - 8);
    }
    if (!ev || !ev.anim) return;
    // 球：地面路徑＋影子＋高度
    const tp = ev.pick ? Math.min(t, ev.pick.t) : t, gp = ev.anim.pos(Math.min(tp, ev.res === 'HR' ? ev.tair : 99)), [gx, gy] = P2(...gp);
    c.beginPath(); c.moveTo(hx, hy);
    const air = ev.tline.kind === 'air', land = air ? ev.anim.pos(ev.tair) : null;
    if (air && t > ev.tair && ev.res !== 'HR') { const [lx, ly] = P2(...land); c.setLineDash([5, 4]); c.lineTo(lx, ly); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(lx, ly, 4, 0, Math.PI * 2); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.stroke(); c.beginPath(); c.moveTo(lx, ly); c.lineTo(gx, gy); c.strokeStyle = '#fbbf24'; c.lineWidth = 2.4; c.stroke(); }
    else { if (air) c.setLineDash([5, 4]); c.lineTo(gx, gy); c.strokeStyle = air ? 'rgba(255,255,255,.75)' : 'rgba(251,191,36,.9)'; c.lineWidth = air ? 2 : 2.6; c.stroke(); c.setLineDash([]); }
    const TH = ev.thrs || (ev.thr ? [ev.thr] : []), act = TH.filter(h => t >= h.t0);
    if (!act.length) {
      const h = air && ev.hAt ? ev.hAt(tp) : 0;
      c.beginPath(); c.arc(gx, gy, 3.5, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill();
      drawBall(c, gx, gy - h * sc * 0.55, 4.5 + Math.min(13, h * 0.24), ev, tp);
    } else for (let k = 0; k < act.length; k++) {   // 傳球（雙殺會有兩段）
      const h = act[k], u = Math.min(1, (t - h.t0) / Math.max(0.05, h.t1 - h.t0)), [fx0, fy0] = P2(...h.from), [tx, ty] = P2(...(BASES[h.to] || [0, 0])), x = fx0 + (tx - fx0) * u, y = fy0 + (ty - fy0) * u;
      c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(x, y); c.strokeStyle = h.run ? '#38bdf8' : '#fb923c'; c.lineWidth = 2.6; c.stroke();
      if (k === act.length - 1 && (u < 1 || k === TH.length - 1)) {   // 傳球的球：拋物線越高畫越大
        const L = dist(h.from, BASES[h.to] || [0, 0]), hm = h.run ? 0 : Math.min(9, L * 0.09), hh = hm * 4 * u * (1 - u);
        c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill();
        drawBall(c, x, y - hh * sc * 0.55, 4.5 + hh * 0.9, ev, t);
      }
    }
    // 跑者（打者＋壘上跑者）
    const path = [[0, 0], BASES['1B'], BASES['2B'], BASES['3B'], [0, 0]], posOf = leg => { const i = Math.min(3, Math.max(0, Math.floor(leg))), u = leg - i; return [path[i][0] + (path[i + 1][0] - path[i][0]) * u, path[i][1] + (path[i + 1][1] - path[i][1]) * u]; };
    const dot = (pp, col) => { const q = P2(...pp); c.beginPath(); c.arc(q[0], q[1], 5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.strokeStyle = '#063'; c.lineWidth = 1.2; c.stroke(); };
    if (ev.after) {
      for (const m of ev.after.mv) {
        const tt = m.stop != null ? Math.min(t, m.stop) : t, u = Math.max(0, Math.min(1, (tt - m.t0) / Math.max(0.05, m.t1 - m.t0))), leg = m.from + (m.to - m.from) * u;
        const isOutNow = m.out && (t >= m.t1 || (m.stop != null && t >= m.stop));
        if ((m.to >= 4 && u >= 1 && !m.out) || (m.hide && u >= 1)) continue;   // 回到本壘得分就消失
        dot(posOf(leg), isOutNow ? '#fb7185' : m.from === 0 ? '#34d399' : '#a7f3d0');
      }
      for (const i of [1, 2, 3]) { const r = ev.sit && ev.sit['r' + i]; if (r && !ev.after.mv.some(m => m.from === i)) dot(path[i], '#a7f3d0'); }
    } else if (ev.sit) { for (const i of [1, 2, 3]) if (ev.sit['r' + i]) dot(path[i], '#a7f3d0'); }
    if (ev.after && ev.after.dz) for (const z of ev.after.dz) {   // 判決：SAFE／OUT 在壘包旁跳出來
      if (t < z[2]) continue; const q = P2(...path[z[0]]), k = Math.min(1, (t - z[2]) / 0.25), sz = (z[3] === 1 ? 17 : 14) * (0.6 + 0.4 * k);
      c.save(); c.font = `900 ${sz.toFixed(0)}px system-ui`; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.7)';
      const off = [null, [30, 2], [0, -16], [-30, 2], [0, 22]][z[0]] || [0, -14], tx = z[1] ? 'SAFE!' : 'OUT!', xx = q[0] + off[0], yy = q[1] + off[1]; c.strokeText(tx, xx, yy); c.fillStyle = z[1] ? '#34d399' : '#fb7185'; c.fillText(tx, xx, yy);
      if (z[3]) { const nt = z[3] === 1 ? '差一點！' : z[1] ? '傳球偏了' : '起步慢了'; c.font = '700 11px system-ui'; c.strokeText(nt, xx, yy - sz); c.fillStyle = '#fde68a'; c.fillText(nt, xx, yy - sz); }
      c.restore();
    }
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 13px system-ui'; c.textAlign = 'left'; c.fillText(`${t.toFixed(1)} 秒`, 10, 20);
    if (done || RES) { c.font = `800 ${done ? 16 : 22}px system-ui`; c.fillStyle = HIT_RES.includes(ev.res) && ev.res !== '2BX' ? '#fbbf24' : '#fb7185'; c.fillText(ev.after && ev.after.dp ? '雙殺打' : ev.res === 'GO' && ev.type && ev.type !== 'GB' ? '落地・傳一壘出局' : RES_N[ev.res], 10, 42); if (ev.after) { c.font = '700 13px system-ui'; c.fillStyle = ev.after.runs ? '#34d399' : '#e2e8f0'; c.fillText(ev.after.txt, 10, 62); } }
  }
  /* 會轉的棒球：越高畫越大（離觀眾越近），紅色縫線依每顆球隨機的旋轉軸和轉速轉動 */
  function drawBall(c, x, y, r, ev, t) {
    if (!ev.spin) ev.spin = { a0: Math.random() * Math.PI * 2, w: (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 14), tilt: Math.random() * Math.PI, w2: 3 + Math.random() * 6 };
    const g = ev.spin, a = g.a0 + g.w * t, sq = Math.cos(g.tilt + g.w2 * t);   // a：在畫面上的轉角；sq：繞另一軸翻轉造成的縫線壓扁
    c.save();
    const grd = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.7, '#f1f1ec'); grd.addColorStop(1, '#c9c6bb');
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = grd; c.fill(); c.lineWidth = Math.max(0.6, r * 0.06); c.strokeStyle = 'rgba(90,90,90,.6)'; c.stroke();
    c.clip(); c.translate(x, y); c.rotate(a); c.scale(1, 0.35 + 0.65 * Math.abs(sq));
    const seam = side => {   // 兩條 C 形縫線，左右各一
      const cx = side * r * 1.05, rr = r * 0.78, a1 = side > 0 ? Math.PI * 0.62 : -Math.PI * 0.38, a2 = side > 0 ? Math.PI * 1.38 : Math.PI * 0.38;
      c.beginPath(); c.arc(cx, 0, rr, a1, a2); c.strokeStyle = '#d42a2a'; c.lineWidth = Math.max(0.8, r * 0.1); c.stroke();
      if (r >= 6) for (let k = 1; k < 8; k++) {   // 縫線的小針腳
        const u = a1 + (a2 - a1) * k / 8, px = cx + rr * Math.cos(u), py = rr * Math.sin(u), nx = Math.cos(u), ny = Math.sin(u), tx = -ny, ty = nx, L = r * 0.16;
        c.beginPath(); c.moveTo(px - nx * L * 0.3 - tx * L * 0.5, py - ny * L * 0.3 - ty * L * 0.5); c.lineTo(px + nx * L * 0.3 + tx * L * 0.5, py + ny * L * 0.3 + ty * L * 0.5); c.lineWidth = Math.max(0.6, r * 0.05); c.stroke();
      }
    };
    seam(1); seam(-1);
    c.restore();
  }

  /* ===== 給正式引擎用的介面 ===== */
  const r2 = v => Math.round(v * 100) / 100;
  // 打一球（不處理壘上跑者：跑壘交給經典引擎的擲骰對決）。opt：{ of:'in'|'norm'|'back', inf:'in'|'norm', bunt:{kind,side} }
  function batted(bat, pit, def, swing, opt) {
    opt = opt || {}; ofMul = opt.of === 'in' ? P.ofIn : opt.of === 'back' ? P.ofBack : 1; infMul = opt.inf === 'in' ? P.infIn : 1;
    const ev = opt.bunt ? buntCore(bat, pit, def, opt.bunt) : paCore(bat, pit, def, swing);
    ev.AN = pack(ev); return ev;
  }
  // 動畫要用的精簡資料（可以存進存檔）
  function pack(ev) {
    if (!ev.F) return null;
    const A = { res: ev.res, type: ev.type, phi: r2(ev.phiDeg || 0), F: ev.F.map(f => [f.pos, f.n, r2(f.at[0]), r2(f.at[1]), r2(f.scale), r2(f.vrun), r2(f.ra || 0), r2(f.rmax)]) };
    if (ev.tline && ev.tline.kind === 'gb') A.g = [r2(ev.vg), r2(ev.gA)];
    else if (ev.tair != null) A.a = [r2(ev.tair), r2(ev.rl), r2(ev.s0), r2(ev.vr0), r2(ev.vy)];
    if (ev.pick) A.pk = [ev.pick.fd.pos, r2(ev.pick.pt[0]), r2(ev.pick.pt[1]), r2(ev.pick.t), ev.pick.trun != null ? r2(ev.pick.trun) : null];
    const TH = ev.thrs || (ev.thr ? [ev.thr] : []); A.th = TH.map(h => [r2(h.from[0]), r2(h.from[1]), h.to, r2(h.t0), r2(h.t1), h.run ? 1 : 0]);
    return A;
  }
  // 精簡資料 → drawField 認得的樣子
  function unpack(A) {
    if (!A) return null;
    const phi = A.phi * DEG, dir = [Math.sin(phi), Math.cos(phi)], wl = wall(phi);
    const F = A.F.map(x => ({ pos: x[0], n: x[1], at: [x[2], x[3]], scale: x[4], vrun: x[5], ra: x[6], rmax: x[7] }));
    const ev = { res: A.res, type: A.type, phiDeg: A.phi, F };
    if (A.g) { const [vg, a] = A.g, sStop = a > 0 ? vg * vg / (2 * a) : 1e9; ev.tline = { kind: 'gb' }; ev.anim = { pos: t => along(dir, Math.min(wl - 1, sStop, a > 0 ? (t < vg / a ? vg * t - a * t * t / 2 : sStop) : vg * t)) }; }
    if (A.a) {
      const [tair, rl, s0, vr, vy] = A.a, rd = P.rollDec, roll = dt => dt < vr / rd ? vr * dt - rd * dt * dt / 2 : vr * vr / (2 * rd);
      Object.assign(ev, { tair, rl, wall: wl }); ev.tline = { kind: 'air' };
      ev.hAt = t => t <= tair ? Math.max(0, 1 + vy * t - G * t * t / 2 / P.hang / P.hang) : 0;
      ev.anim = { pos: t => along(dir, A.res === 'HR' ? rl * Math.min(t, tair) / tair : t <= tair ? s0 * t / tair : Math.min(wl - 0.5, s0 + roll(t - tair))) };
    }
    if (A.pk) ev.pick = { fd: F.find(f => f.pos === A.pk[0]), pt: [A.pk[1], A.pk[2]], t: A.pk[3], trun: A.pk[4] };
    if (A.th && A.th.length) ev.thrs = A.th.map(h => ({ from: [h[0], h[1]], to: h[2], t0: h[3], t1: h[4], run: !!h[5] }));
    if (A.sit) ev.sit = { r1: A.sit[0], r2: A.sit[1], r3: A.sit[2] };
    if (A.af) {   // 跑壘動畫（正式比賽）：跑者、傳球、補位、SAFE／OUT
      const f = A.af;
      ev.after = { mv: f.mv.map(m => ({ from: m[0], to: m[1], t0: m[2], t1: m[3], out: !!m[4], hide: !!m[5] })), txt: f.txt || '', runs: f.runs, dp: f.dp, dz: f.dz || [], cov: f.cov || [] };
      if (f.th) ev.thrs = f.th.map(h => ({ from: [h[0], h[1]], to: h[2], t0: h[3], t1: h[4], run: !!h[5] }));
    }
    return ev;
  }
  // 跑壘對決的修正（混合版：照舊擲骰，加上距離和接球姿勢）。pk：{ at:[x,y], pt:[x,y], t, scale, vrun, rmax, ra }
  // kind：'tag'（高飛犧牲打）、'2H'（一安二壘跑者回本壘）、'13'（一安一壘跑者衝三壘）、'1H'（二安一壘跑者回本壘）
  function runMod(kind, pk, to, outs) {
    const tgt = BASES[to], dT = dist(pk.pt, tgt), base = kind === 'tag' ? P.tagBase : kind === '2H' ? P.adv2H : kind === '13' ? P.adv13 : P.adv1H;
    const dm = Math.round((dT - base) * (kind === 'tag' ? P.tagK : P.advK));
    const mv = [pk.pt[0] - pk.at[0], pk.pt[1] - pk.at[1]], m = Math.hypot(...mv), ut = [(tgt[0] - pk.pt[0]) / dT, (tgt[1] - pk.pt[1]) / dT];
    const cosv = m > 0.5 ? (mv[0] * ut[0] + mv[1] * ut[1]) / m : 0, pm = Math.round(cosv * Math.min(1, m / 15) * P.tagCome);
    const stretch = kind === 'tag' && m / Math.max(0.1, R(pk, pk.t)) > 0.85 ? -P.tagStretch : 0, two = kind !== 'tag' && outs === 2 ? P.advTwo : 0;
    const pose = cosv > 0.3 ? '往前衝，順勢傳' : cosv < -0.3 ? '退後撿球要轉身' : '橫向移動';
    return { dT, runAdd: dm + two, armAdd: pm + stretch, note: `${kind === 'tag' ? '接殺點' : '撿球點'}離${to === 'H' ? '本壘' : '三壘'} ${dT.toFixed(0)} 公尺：跑者 ${dm >= 0 ? '+' : '−'}${Math.abs(dm)}${two ? `、兩出局起跑 +${two}` : ''}；${pose} ${pm >= 0 ? '+' : '−'}${Math.abs(pm)}${stretch ? `、勉強接到 ${stretch}` : ''}` };
  }
  // 內野手撿到球後傳到某個壘的時間（含移動後出手延遲）。pk：{ pos, at, pt, t, thr, vrun, rng }
  function thrT(pk, to) {
    const d = dist(pk.pt, BASES[to]);
    if ((to === '2B' && (pk.pos === '2B' || pk.pos === 'SS') && d < 6) || (to === '3B' && pk.pos === '3B' && d < 6) || (to === '1B' && pk.pos === '1B' && d < 8) || (to === 'H' && pk.pos === 'C' && d < 4)) return pk.t + d / pk.vrun;
    return pk.t + P.tTrans + thrPen(pk, pk.pt, to).pen + d / pk.thr;
  }
  const runnerT = (r, legs, head) => 0.15 + (legs * LEG - P.leadOff) / bs(r) - (head || 0);   // 壘上跑者（離壘 leadOff）跑 legs 個壘
  function play(cv, A, opt) {   // 播放動畫：opt.onDone、opt.dots
    const ev = unpack(A); if (!ev || !cv) return;
    const T = tEnd(ev), dur = Math.max(1.3, Math.min(4.5, T * 0.55)), t0 = performance.now(), id = (play.n = (play.n || 0) + 1);
    const step = now => { if (id !== play.n || !cv.isConnected) return; const u = Math.min(1, (now - t0) / 1000 / dur); drawField(cv, ev, u * T, u >= 1, opt && opt.dots); if (u < 1) requestAnimationFrame(step); else if (opt && opt.onDone) opt.onDone(); };
    if (!T) { drawField(cv, ev, 0, true, opt && opt.dots); return; }
    requestAnimationFrame(step);
  }
  function durOf(A) { const ev = unpack(A); return ev ? Math.max(1.3, Math.min(A.af ? 6.5 : 4.5, tEnd(ev) * 0.6)) : 0; }
  function frame(cv, A, u, dots, res) { const ev = unpack(A); if (!ev || !cv) return; const T = tEnd(ev); drawField(cv, ev, Math.min(1, u) * T, u >= 1, dots, res); }   // 畫第 u（0～1）時刻的畫面
  const api = { durOf, frame, P, PDEF, setP: o => Object.assign(P, o), setRng: f => { RNG = f; }, batted, pack, unpack, runMod, thrT, runnerT, runT, bs, dist, BASES, SPOT, POSZ, RES_N, TYPE_N, drawField, play, tEnd, pWin, LEG, wall, fielderOf };
  if (typeof module !== 'undefined') module.exports = api; else root.YQSCI = api;
})(typeof window !== 'undefined' ? window : this);
