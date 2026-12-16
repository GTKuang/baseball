/* ===== 物理擊球實驗室（2026/12/16）=====
   依使用者的規格書「雙百面骰（2d100）棒球物理模擬系統」做的測試頁，改動：
   1. 第一步照投手投球表擲一次：三振／四壞／觸身照舊（技巧−控球的平移、保底照現行規則），打進場內時「守位區」決定大致方向
   2. D1（偏離）：扣掉「技巧 − 控球」（封頂 ±25）＋基本準度；D2（力道）：加上「力量 − 球威」（封頂 ±25）
   3. 初速改成常態分布（中間多、兩邊少），不再是平均分布
   4. 滾地／平飛／高飛／內野飛界線用真實標準（10°／25°／50°）
   5. 每個打席可以選「平揮」或「強振」（打擊率降低、長打提升）
   6. 野手防守圓套球員能力：守備範圍→半徑倍率、跑速→擴張速度、肩膀→傳球速度、失誤值→失誤率；打者跑速→衝一壘時間
   這頁只做單一打席（壘上無人），用來調參數、看分布；還沒接進正式比賽。 */
(function () {
  'use strict';
  const D = window.YQ_CP26;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DEG = Math.PI / 180, G = 9.8;

  /* ---------- 可調參數 ---------- */
  const PDEF = {
    aOff: 15, devMax: 48, ovK: 1, baseFlat: 13.7, baseSky: 19.5, skyEVk: 1, pwK: 6, pwDev: 15, pwEV: 6,
    evLo: 100, evHi: 177, evCap: 185, mishit: 0.79, sprSd: 26, pull: 5,
    drag: 0.73, wallL: 100, wallC: 122, hang: 1.0, gbFac: 0.74, gbDec: 3.2, rollK: 0.44, rollDec: 6,
    ofDeep: 0.95, reach: 1.85, react: 0.69, vrun: 7, rmaxIF: 18.4, rmaxOF: 42, rmaxC: 9.5, rmaxP: 3.6, jump: 2.45,
    triPhi: 8, lineDeg: 32, triAI: 0.62, tTrans: 0.58, ofTrans: 0.65, chaseK: 0.78, thrLo: 26, thrHi: 39, runFast: 3.85, runSlow: 4.75, baseRun: 7.2, margin: 0.25, errK: 0.009,
    ofIn: 0.88, ofBack: 1.07, tagBase: 65, tagK: 2, tagCome: 10, tagStretch: 8, tagAI: 0.7
  };
  const PSPEC = [
    ['角度骰（第 2 顆）', [['baseFlat', '平揮基準角', 0, 30, 0.1], ['baseSky', '強振基準角', 10, 45, 0.1], ['devMax', '角度骰 0 的偏離°', 10, 60, 1], ['aOff', '角度骰另外加減', -30, 30, 1], ['ovK', '超過 100 的點數→力量骰倍率', 0, 2, 0.1]]],
    ['力量骰（第 3 顆）', [['evLo', '力量骰 0 的初速 km/h', 30, 120, 1], ['evHi', '力量骰 100 的初速 km/h', 140, 220, 1], ['evCap', '初速軟上限', 160, 210, 1], ['mishit', '每偏 1° 初速 −（切到球皮）', 0, 2, 0.05], ['pwEV', '強振初速 + km/h', -20, 30, 1]]],
    ['💥 強振的代價', [['pwK', '三振增加（投手骰往三振平移）', 0, 15, 1], ['pwDev', '角度骰 −（比較容易打偏）', 0, 40, 1]]],
    ['方向', [['sprSd', '左右分布寬度（標準差°）', 8, 40, 1], ['pull', '往拉打方向偏°', 0, 15, 1]]],
    ['飛行與滾動', [['drag', '空氣阻力（飛距倍率）', 0.5, 1, 0.01], ['wallL', '兩翼全壘打牆 m', 85, 115, 1], ['wallC', '中外野全壘打牆 m', 100, 135, 1], ['hang', '滯空時間倍率', 0.7, 1.3, 0.01], ['gbFac', '滾地球速度倍率', 0.5, 1, 0.01], ['gbDec', '滾地球減速 m/s²', 0, 8, 0.1], ['rollK', '落地後滾動倍率', 0.2, 0.8, 0.01], ['rollDec', '落地後減速 m/s²', 1, 12, 0.5]]],
    ['守備', [['ofDeep', '外野站位深度倍率', 0.8, 1.25, 0.01], ['reach', '靜態撲接半徑 m', 0.5, 4, 0.05], ['react', '反應時間 s', 0.1, 0.8, 0.01], ['vrun', '野手跑速 m/s', 4, 9, 0.1], ['rmaxIF', '內野最大半徑', 6, 25, 0.5], ['rmaxOF', '外野最大半徑', 10, 50, 0.5], ['rmaxC', '捕手最大半徑', 3, 15, 0.5], ['rmaxP', '投手最大半徑', 1, 8, 0.2], ['jump', '跳接高度 m', 1.5, 3.5, 0.05], ['errK', '每點失誤值的失誤率', 0, 0.03, 0.001]]],
    ['傳球與跑壘', [['tTrans', '內野撿球到出手 s', 0.2, 1.2, 0.02], ['ofTrans', '外野追到球到傳出 s', 0.3, 2, 0.05], ['chaseK', '落地後追球速度倍率', 0.5, 1.2, 0.01], ['thrLo', '傳球速度（肩膀最差）m/s', 18, 35, 0.5], ['thrHi', '傳球速度（肩膀最好）m/s', 28, 45, 0.5], ['runFast', '最快跑到一壘 s', 3.4, 4.3, 0.05], ['runSlow', '最慢跑到一壘 s', 4.2, 5.3, 0.05], ['baseRun', '壘間跑速 m/s', 6, 9, 0.1], ['margin', '跑二壘要提前 s', 0, 1, 0.05]]],
    ['外野守位與高飛犧牲打', [['ofIn', '外野前進：站位倍率', 0.75, 1, 0.01], ['ofBack', '外野後退：站位倍率', 1, 1.2, 0.01], ['tagBase', '接殺點離目標壘幾公尺＝不加減', 50, 100, 1], ['tagK', '每多（少）1 公尺跑者 +（−）', 0, 2, 0.05], ['tagCome', '往前衝著接、順勢傳球最多 +', 0, 25, 1], ['tagStretch', '勉強接到（用掉 85% 以上範圍）傳球 −', 0, 25, 1], ['tagAI', '電腦成功率多少以上才跑', 0, 1, 0.01]]],
    ['三壘安打（玩家選擇＋跑壘骰）', [['triPhi', '飛球偏右幾度以上可以衝', -45, 45, 1], ['lineDeg', '一壘邊線滾地球（幾度以上）', 20, 44, 1], ['triAI', '電腦成功率多少以上才衝', 0, 1, 0.01]]]
  ];
  let P = Object.assign({}, PDEF); try { Object.assign(P, JSON.parse(localStorage.getItem('yq_lab_params4')) || {}); } catch (e) { }
  const saveP = () => { try { localStorage.setItem('yq_lab_params4', JSON.stringify(P)); } catch (e) { } };

  /* ---------- 球場 ---------- */
  const BASES = { '1B': [19.4, 19.4], '2B': [0, 38.8], '3B': [-19.4, 19.4], H: [0, 0] };
  const SPOT = { P: [0, 18.4], C: [0, -1.2], '1B': [16.5, 26], '2B': [10, 41], SS: [-10, 41], '3B': [-16.5, 26], LF: [-33, 80], CF: [0, 94], RF: [33, 80] };
  const IF = ['P', 'C', '1B', '2B', 'SS', '3B'], OF = ['LF', 'CF', 'RF'];
  let ofMul = 1; const OFPOS = { in: '前進', norm: '正常', back: '後退' };
  const spot = k => OF.includes(k) ? [SPOT[k][0] * P.ofDeep * ofMul, SPOT[k][1] * P.ofDeep * ofMul] : SPOT[k];   // 外野站位深度可以調
  const wall = phi => P.wallC - (P.wallC - P.wallL) * Math.pow(Math.abs(phi) / (Math.PI / 4), 2);   // 規格書是兩翼 100、中外野 112；預設改成大巨蛋／大聯盟常見的 100、122
  const ZONE_DIR = { C: [0, 45], '1B': [37, 7], '2B': [16, 9], '3B': [-37, 7], SS: [-16, 9], LF: [-28, 13], CF: [0, 15], RF: [28, 13] };   // 守位區 → 方向（中心°、範圍±°）
  const ZONE_N = { K: '三振', BB: '四壞', C: '捕手前', '1B': '一壘方向', '2B': '二壘方向', '3B': '三壘方向', SS: '游擊方向', LF: '左外野', CF: '中外野', RF: '右外野' };
  const POSZ = { P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', SS: '游擊手', '3B': '三壘手', LF: '左外野手', CF: '中外野手', RF: '右外野手' };

  /* ---------- 亂數 ---------- */
  let seed = (Date.now() % 2147483646) + 1;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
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
  const AVG_IF = (() => { const a = D.pitchers.map(p => (zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS')) / Math.max(1, 100 - zw(p, 'K') - zw(p, 'BB'))); return a.reduce((x, y) => x + y, 0) / a.length; })();
  const gbLean = p => { const bip = Math.max(1, 100 - zw(p, 'K') - zw(p, 'BB')); return ((zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS')) / bip - AVG_IF) * 2; };   // >0：滾地球型投手
  const errOf = f => f.er != null ? f.er : 3;
  function fielderOf(pos, f) {   // 守位 pos、球員 f（投手位置用投手資料）
    if (pos === 'P' || !f) return { pos, n: f ? f.n : '投手', scale: 0.25, vrun: P.vrun, thr: (P.thrLo + P.thrHi) / 2, rmax: P.rmaxP, err: 3 };
    const w = (f.hi - f.lo), off = f.pos && !f.pos.includes(pos) && !(OF.includes(pos) && f.pos.some(x => OF.includes(x)));
    let scale = Math.max(0.8, Math.min(1.2, 0.85 + (w - 55) / 30 * 0.3)) * (off ? 0.85 : 1);
    if (pos === 'C') scale = 1;
    const vrun = P.vrun * (0.88 + 0.24 * Math.max(0, Math.min(1, (f.sp - 20) / 60)));
    const thr = P.thrLo + (P.thrHi - P.thrLo) * Math.max(0, Math.min(1, (f.ar - 25) / 60));
    const rmax = (pos === 'C' ? P.rmaxC : OF.includes(pos) ? P.rmaxOF : P.rmaxIF) * scale;
    return { pos, n: f.n, scale, vrun, thr, rmax, err: errOf(f) + (off ? 1 : 0), f };
  }
  const R = (fd, t, nolim) => { const r = (P.reach + fd.vrun * Math.max(0, t - P.react)) * fd.scale; return nolim ? r : Math.min(fd.rmax, r); };
  const runT = b => P.runSlow - (P.runSlow - P.runFast) * Math.max(0, Math.min(1, (b.sp - 20) / 60)) - (b.b === 'L' ? 0.08 : 0);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* ---------- 一個打席 ---------- */
  const zIF = p => zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS'), zOF = p => zw(p, 'LF') + zw(p, 'CF') + zw(p, 'RF');
  function gauss() { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
  function pa(bat, pit, def, swing, sit) {
    sit = sit || {}; ofMul = sit.of === 'in' ? P.ofIn : sit.of === 'back' ? P.ofBack : 1;
    const ev = paCore(bat, pit, def, swing); ev.sit = sit; tagChk(ev, sit); return ev;
  }
  /* ---------- 高飛犧牲打：外野接殺、未滿兩出局，壘上跑者可以回壘起跑 ---------- */
  function tagChk(ev, sit) {
    if (!['FO', 'LO'].includes(ev.res) || !ev.pick || !OF.includes(ev.pick.fd.pos) || (sit.outs || 0) >= 2 || !(sit.r3 || sit.r2)) return;
    const from = sit.r3 ? '3B' : '2B', to = sit.r3 ? 'H' : '3B', rn = sit.r3 || sit.r2, fd = ev.pick.fd, pt = ev.pick.pt, tgt = BASES[to];
    const dT = dist(pt, tgt), dm = Math.round((dT - P.tagBase) * P.tagK);
    // 接球姿勢：野手移動方向 vs 傳球方向（往前衝著接＝順勢）；用掉 85% 以上範圍＝勉強接到
    const mv = [pt[0] - fd.at[0], pt[1] - fd.at[1]], m = Math.hypot(...mv), ut = [(tgt[0] - pt[0]) / dT, (tgt[1] - pt[1]) / dT];
    const cosv = m > 0.5 ? (mv[0] * ut[0] + mv[1] * ut[1]) / m : 0, pm = Math.round(cosv * Math.min(1, m / 15) * P.tagCome), stretch = m / Math.max(0.1, R(fd, ev.pick.t)) > 0.85 ? -P.tagStretch : 0;
    const a = (rn.sp || 50) + dm, d = (fd.f ? fd.f.ar : 50) + pm + stretch;
    ev.tag = { from, to, rn: rn.n, sp: rn.sp || 50, dT, dm, pm, stretch, ar: fd.f ? fd.f.ar : 50, fdn: fd.n, fdp: fd.pos, cosv, a, d, p: pWin(a, d), tr: sit.r3 && sit.r2 };
  }
  function tagRun(ev) {
    const g = ev.tag, x = d100(), y = d100(); g.roll = [x, y]; g.go = true; g.safe = x + g.a > y + g.d;
    const nm = g.to === 'H' ? '本壘' : '三壘';
    ev.txt += `。${g.from === '3B' ? '三壘' : '二壘'}跑者 ${g.rn} 回壘起跑衝${nm}！跑壘骰 ${x}＋${g.a}＝${x + g.a} 對 ${y}＋${g.d}＝${y + g.d} → ${g.safe ? (g.to === 'H' ? '回到本壘得分，高飛犧牲打！' : '安全上三壘') : `被${POSZ[g.fdp]}傳殺在${nm}（雙殺${(ev.sit.outs || 0) >= 1 ? '，三出局攻守交換' : ''}）`}${g.tr && (g.safe || !(ev.sit.outs || 0)) ? '；二壘跑者趁傳本壘跟著上三壘' : ''}`;
    // 動畫：跑者接殺後起跑、外野手傳球；依骰子結果讓先到的一方先到
    const tc = ev.pick.t, runT = 27.43 / P.baseRun, t0 = tc + P.ofTrans * 0.8;
    let rArr = tc + runT, bArr = t0 + g.dT / ev.pick.fd.thr;
    if (g.safe && bArr <= rArr) bArr = rArr + 0.35; if (!g.safe && bArr >= rArr - 0.2) rArr = bArr + 0.35;
    g.an = { tc, rArr, t0, bArr };
    ev.thr = { from: ev.pick.pt, to: g.to, t0, t1: bArr };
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
    const F = Object.keys(SPOT).map(k2 => Object.assign(fielderOf(k2, def[k2]), { at: spot(k2) }));
    ev.F = F;
    if (ev.type === 'GB') return ground(ev, bat, F, v, dir, th);
    return air(ev, bat, F, v, dir, th, phi);
  }
  function tEnd(ev) { if (ev.tag && ev.tag.an) return Math.max(ev.tag.an.rArr, ev.tag.an.bArr) + 0.4; return ev.thr ? ev.thr.t1 + 0.2 : ev.pick ? ev.pick.t + 0.2 : ev.tair ? ev.tair + 0.3 : 0; }
  function along(dir, s) { return [dir[0] * s, dir[1] * s]; }
  function fieldAndThrow(ev, bat, fd, pt, t, why) {   // 野手在 t 秒、pt 位置拿到球 → 傳一壘 vs 打者
    if (rnd() < fd.err * P.errK) { ev.res = 'E'; ev.txt = `${POSZ[fd.pos]} ${fd.n} 失誤！打者上一壘`; ev.pick = { fd, pt, t }; return ev; }
    const tb = fd.pos === '1B' ? t + dist(pt, BASES['1B']) / fd.vrun : t + P.tTrans + dist(pt, BASES['1B']) / fd.thr, tr = runT(bat);
    ev.pick = { fd, pt, t, tdef: tb, trun: tr };
    ev.thr = { from: pt, to: '1B', t0: fd.pos === '1B' ? t : t + P.tTrans, t1: tb, run: fd.pos === '1B' };
    if (tb <= tr) { ev.res = 'GO'; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} ${fd.pos === '1B' ? '自己踩壘' : '傳一壘'}（${tb.toFixed(2)} 秒）比打者（${tr.toFixed(2)} 秒）快 → 刺殺出局`; }
    else { ev.res = '1B'; ev.ifh = true; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} 傳一壘 ${tb.toFixed(2)} 秒，打者 ${tr.toFixed(2)} 秒先到 → 內野安打`; }
    return ev;
  }
  function ground(ev, bat, F, v, dir, th) {
    const vg = v * Math.cos(Math.max(0, th) * DEG) * P.gbFac * (th < 0 ? 0.87 : 1), a = P.gbDec;
    const sStop = a > 0 ? vg * vg / (2 * a) : 1e9, tAt = s => a > 0 ? (vg - Math.sqrt(Math.max(0, vg * vg - 2 * a * s))) / a : s / vg;
    ev.vg = vg; let best = null;
    for (const fd of F) {
      if (OF.includes(fd.pos)) continue;
      const s = fd.at[0] * dir[0] + fd.at[1] * dir[1], perp = Math.abs(fd.at[0] * dir[1] - fd.at[1] * dir[0]);
      if (s <= 0 && fd.pos !== 'C') continue;
      let t, pt;
      if (fd.pos === 'C') { if (sStop > 8) continue; pt = along(dir, sStop); t = Math.max(tAt(sStop), (dist(fd.at, pt) / fd.scale - P.reach) / fd.vrun + P.react); }   // 捕手只處理本壘前的軟弱滾地球
      else if (s < sStop) { t = tAt(s); if (perp > R(fd, t)) continue; pt = along(dir, s); }
      else { pt = along(dir, sStop); const d = dist(fd.at, pt); t = Math.max(tAt(sStop), (d / fd.scale - P.reach) / fd.vrun + P.react); if (d > fd.rmax * 1.6) continue; }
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
    Object.assign(ev, { tair, rl, vh, wall: wall(phi) });
    ev.tline = { kind: 'air', vh, tair, dir, rl }; ev.hAt = t => t <= tair ? Math.max(0, hAt(t)) : 0;
    ev.anim = { pos: t => along(dir, vh * Math.min(t, tair)) };
    if (rl >= wall(phi) && th >= 14) { ev.res = 'HR'; ev.txt = `飛行 ${rl.toFixed(0)} 公尺，超過全壘打牆（${wall(phi).toFixed(0)} 公尺）→ 全壘打！`; return ev; }
    // 平飛球被內野手半空攔下
    if (th < 25) for (const fd of F) {
      if (OF.includes(fd.pos) || fd.pos === 'C') continue;
      const s = fd.at[0] * dir[0] + fd.at[1] * dir[1], perp = Math.abs(fd.at[0] * dir[1] - fd.at[1] * dir[0]);
      if (s <= 0 || s >= rl) continue; const t = s / vh, h = hAt(t);
      if (h > 0 && h <= P.jump && perp <= R(fd, t)) { ev.res = 'LO'; ev.txt = `平飛球通過 ${POSZ[fd.pos]} 時高 ${h.toFixed(1)} 公尺，${fd.n} 跳接 → 平飛接殺`; ev.pick = { fd, pt: along(dir, s), t }; return ev; }
    }
    const land = along(dir, Math.min(rl, wall(phi) - 0.5));
    if (rl < wall(phi)) {
      let best = null; for (const fd of F) { const d = dist(fd.at, land); if (d <= R(fd, tair) && (!best || d / R(fd, tair) < best.k)) best = { fd, k: d / R(fd, tair) }; }
      if (best) { ev.res = ev.type === 'PU' || rl < 40 ? 'PO' : ev.type === 'LD' ? 'LO' : 'FO'; ev.txt = `${ev.type === 'PU' ? '內野飛球' : ev.type === 'LD' ? '平飛球' : '高飛球'}滯空 ${tair.toFixed(1)} 秒，落點離 ${POSZ[best.fd.pos]} ${best.fd.n} ${dist(best.fd.at, land).toFixed(1)} 公尺（他的範圍 ${R(best.fd, tair).toFixed(1)}）→ 接殺`; ev.pick = { fd: best.fd, pt: land, t: tair }; return ev; }
    }
    const vr = v * Math.cos(th * DEG) * P.rollK, a = P.rollDec, s0 = Math.min(rl, wall(phi) - 0.5);
    const roll = dt => dt < vr / a ? vr * dt - a * dt * dt / 2 : vr * vr / (2 * a);
    return chase(ev, bat, F, dir, t => t <= tair ? s0 * t / tair : Math.min(wall(phi) - 0.5, s0 + roll(t - tair)), tair, rl >= wall(phi) ? '打到全壘打牆彈回來' : `${ev.type === 'LD' ? '平飛球' : ev.type === 'PU' ? '小飛球' : '高飛球'}落地（${s0.toFixed(0)} 公尺）沒人接到`);
  }
  const PW = {}; function pWin(a, d) { const k = a + ',' + d; if (PW[k] == null) { let w = 0; for (let i = 1; i <= 100; i++) for (let j = 1; j <= 100; j++) if (i + a > j + d) w++; PW[k] = w / 1e4; } return PW[k]; }   // 跑壘擲骰：d100＋跑速 > d100＋肩膀（平手算守方）
  function triRun(ev) {   // 玩家選擇衝三壘：擲跑壘骰
    const x = d100(), y = d100(); ev.tri.roll = [x, y]; ev.tri.go = true;
    if (x + ev.tri.a > y + ev.tri.d) { ev.res = '3B'; ev.txt += `。衝三壘！跑壘骰 ${x}＋跑速 ${ev.tri.a}＝${x + ev.tri.a} 對 ${y}＋肩膀 ${ev.tri.d}＝${y + ev.tri.d} → 安全上壘，三壘安打！`; }
    else { ev.res = '2BX'; ev.txt += `。衝三壘！跑壘骰 ${x}＋跑速 ${ev.tri.a}＝${x + ev.tri.a} 對 ${y}＋肩膀 ${ev.tri.d}＝${y + ev.tri.d} → 被${ev.tri.rf}傳殺在三壘（記二壘安打＋出局）`; }
    return ev;
  }
  function chase(ev, bat, F, dir, posAt, t0, why) {   // 球沒被攔到：野手追球（落地後半徑不受上限）、再算打者能跑到幾壘
    let pick = null;
    for (let t = t0 + 0.05; t < t0 + 15 && !pick; t += 0.05) {
      const pt = along(dir, posAt(t));
      for (const fd of F) { if (fd.pos === 'P' || fd.pos === 'C') continue; if (dist(fd.at, pt) <= R(fd, t, true) * P.chaseK) { if (!pick || t < pick.t) pick = { fd, pt, t }; } }
    }
    if (!pick) pick = { fd: F.find(f => f.pos === 'CF'), pt: along(dir, posAt(t0 + 15)), t: t0 + 15 };
    const tr = runT(bat), base = [null, '1B', '2B', '3B'], bt = k => tr + (k - 1) * 27.43 / P.baseRun;
    let k = 1;
    { const thr = pick.t + P.ofTrans + dist(pick.pt, BASES['2B']) / pick.fd.thr; if (bt(2) + P.margin < thr) k = 2; }   // 二壘：時間賽跑
    const behind = ev.tline.kind === 'air' && ev.phiDeg > P.triPhi && Math.min(ev.rl, ev.wall) > Math.hypot(...spot(ev.phiDeg > 22 ? 'RF' : 'CF')) + 3;   // 偏右邊、落在外野手後方
    const line1 = ev.tline.kind === 'gb' && ev.phiDeg >= P.lineDeg;   // 沿一壘邊線穿過內野
    if (line1) k = Math.max(k, 2);
    if (rnd() < pick.fd.err * P.errK * 0.5) { k = Math.min(2, k + 1); ev.errAdd = true; }
    if (k === 2 && (behind || line1)) { const rf = F.find(f => f.pos === 'RF'), a = bat.sp, d = rf.f ? rf.f.ar : 50; ev.tri = { a, d, p: pWin(a, d), rf: rf.n, why: line1 ? '沿一壘邊線穿過內野' : '落在右半邊外野手後方' }; }
    ev.res = base[k]; ev.pick = Object.assign(pick, { trun: tr });
    ev.anim = { pos: t => along(dir, posAt(Math.min(t, pick.t))) };
    { const to = k === 1 ? '2B' : '3B', t0 = pick.t + P.ofTrans; ev.thr = { from: pick.pt, to, t0, t1: t0 + dist(pick.pt, BASES[to]) / pick.fd.thr }; }
    ev.txt = `${why}，${POSZ[pick.fd.pos]} ${pick.fd.n} 在 ${pick.t.toFixed(1)} 秒撿到球（離本壘 ${Math.hypot(...pick.pt).toFixed(0)} 公尺）→ ${['', '一壘安打', '二壘安打', '三壘安打'][k]}${ev.errAdd ? '（傳球失誤多跑一個壘）' : ''}`;
    return ev;
  }

  /* ---------- 球隊守備：每個守位挑守備最好的人 ---------- */
  function defense(team) {
    const ids = D.teams[team] || [], fs = ids.map(id => D.fielders.find(f => f.id === id)).filter(Boolean), used = new Set(), out = {};
    for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B']) {
      const c = fs.filter(f => !used.has(f.id) && f.pos.includes(pos)).sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))[0] || fs.filter(f => !used.has(f.id)).sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo))[0];
      if (c) { out[pos] = c; used.add(c.id); }
    }
    return out;
  }

  /* ---------- 畫面 ---------- */
  const dotOf = ev => { if (!ev.anim) return; const p = ev.res === 'HR' ? ev.anim.pos(ev.tair) : ev.pick ? ev.pick.pt : ev.anim.pos(tEnd(ev)); st.dots.push([p[0], p[1], ev.res]); if (st.dots.length > 150) st.dots.shift(); };
  const st = { sit: { outs: 0, r3: null, r2: null, of: 'norm' }, tagPol: 'ai', dots: [], anim: 0, triPol: 'ai', team: '中信兄弟', bat: null, pit: null, swing: 'flat', last: null, log: [], sim: null, simSw: 'flat', simMode: 'pick', anim: 0 };
  st.bat = D.fielders.find(f => f.n === '陳傑憲') || D.fielders[0]; st.pit = D.pitchers.find(p => p.n === '徐若熙') || D.pitchers[0];
  const RES_N = { K: '三振', BB: '四壞', HBP: '觸身', '1B': '一壘安打', '2B': '二壘安打', '3B': '三壘安打', HR: '全壘打', GO: '滾地出局', FO: '高飛接殺', LO: '平飛接殺', PO: '內野飛球接殺', E: '失誤上壘', '2BX': '二壘安打（衝三壘出局）' };
  const TYPE_N = { GB: '滾地球', LD: '平飛球', FB: '高飛球', PU: '內野飛球' };
  /* ---------- 擊球動畫（Canvas）：球飛／滾、相關野手防守圓隨時間擴大、野手跑向球、傳球線、打者跑壘 ---------- */
  const HIT_RES = ['1B', '2B', '3B', 'HR', 'E', '2BX'];
  function w2c(x, y, W, H) { const sc = Math.min(H * 0.86 / 128, W * 0.94 / 178); return [W / 2 + x * sc, H * 0.95 - y * sc, sc]; }
  function relevant(ev, t) {   // 跟這顆球最有關的 1～2 位野手
    if (!ev.F || !ev.anim) return [];
    const tgt = ev.pick ? ev.pick.pt : ev.anim.pos(tEnd(ev)), free = ev.tair != null && HIT_RES.includes(ev.res) && t > ev.tair;
    const out = ev.F.filter(f => f.pos !== 'C' || (ev.pick && ev.pick.fd === f)).map(f => ({ f, k: dist(f.at, tgt) / Math.max(0.1, R(f, Math.max(t, 0.5), free)) })).sort((x, y) => x.k - y.k);
    const r = ev.pick ? [ev.pick.fd] : []; for (const o of out) { if (r.length >= 2) break; if (!r.includes(o.f) && (r.length === 0 || o.k < 1.9)) r.push(o.f); }
    return r;
  }
  function drawField(cv, ev, t, done) {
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
    for (const d of st.dots) { const q = P2(d[0], d[1]); if (d[2] === 'HR') { c.fillStyle = '#fbbf24'; c.font = '13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', q[0], q[1]); c.textBaseline = 'alphabetic'; } else if (HIT_RES.includes(d[2]) && d[2] !== '2BX') { c.beginPath(); c.arc(q[0], q[1], 3, 0, Math.PI * 2); c.fillStyle = 'rgba(52,211,153,.85)'; c.fill(); } else { c.strokeStyle = 'rgba(251,113,133,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(q[0] - 2.5, q[1] - 2.5); c.lineTo(q[0] + 2.5, q[1] + 2.5); c.moveTo(q[0] + 2.5, q[1] - 2.5); c.lineTo(q[0] - 2.5, q[1] + 2.5); c.stroke(); } }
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
    const thrOn = ev.thr && t >= ev.thr.t0;
    if (!thrOn) {
      const h = air && ev.hAt ? ev.hAt(tp) : 0;
      c.beginPath(); c.arc(gx, gy, 3.5, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill();
      c.beginPath(); c.arc(gx, gy - h * sc * 0.55, 4 + Math.min(4, h * 0.08), 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#ef4444'; c.lineWidth = 1; c.stroke();
    } else {   // 傳球
      const u = Math.min(1, (t - ev.thr.t0) / Math.max(0.05, ev.thr.t1 - ev.thr.t0)), [fx0, fy0] = P2(...ev.thr.from), [tx, ty] = P2(...(BASES[ev.thr.to] || [0, 0])), x = fx0 + (tx - fx0) * u, y = fy0 + (ty - fy0) * u;
      c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(x, y); c.strokeStyle = ev.thr.run ? '#38bdf8' : '#fb923c'; c.lineWidth = 2.6; c.stroke();
      c.beginPath(); c.arc(x, y, 4.2, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    }
    // 打者跑壘
    if (ev.res && ev.pick && ev.pick.trun || ev.res === 'HR') {
      const tr = ev.pick && ev.pick.trun || 4.3, seg = 27.43 / P.baseRun, goal = { '1B': 1, E: 1, GO: 1, '2B': 2, '3B': 3, '2BX': 3, HR: 4 }[ev.res] || 1;
      const stopT = ['FO', 'LO', 'PO'].includes(ev.res) && ev.pick ? ev.pick.t : Infinity, tt = Math.min(t, stopT);
      let leg = tt <= tr ? tt / tr : 1 + (tt - tr) / (ev.res === 'HR' ? seg * 1.4 : seg); leg = Math.max(0, Math.min(goal, leg)); if (!isFinite(leg)) leg = 0;
      const path = [[0, 0], BASES['1B'], BASES['2B'], BASES['3B'], [0, 0]], i = Math.min(3, Math.floor(leg)), u = leg - i, a0 = path[i], a1 = path[i + 1], q = P2(a0[0] + (a1[0] - a0[0]) * u, a0[1] + (a1[1] - a0[1]) * u);
      c.beginPath(); c.arc(q[0], q[1], 5, 0, Math.PI * 2); c.fillStyle = '#34d399'; c.fill(); c.strokeStyle = '#063'; c.lineWidth = 1.2; c.stroke();
    }
    if (ev.sit) for (const b of ['2B', '3B']) {
      const rn = b === '3B' ? ev.sit.r3 : ev.sit.r2; if (!rn) continue;
      let pos = BASES[b]; const g = ev.tag;
      if (g && g.an && (g.from === b || g.tr)) { const to = b === '3B' ? BASES.H : BASES['3B'], u = Math.max(0, Math.min(1, (t - g.an.tc) / (g.an.rArr - g.an.tc))); pos = [pos[0] + (to[0] - pos[0]) * u, pos[1] + (to[1] - pos[1]) * u]; }
      const q = P2(...pos), outNow = g && g.an && g.from === b && !g.safe && t >= g.an.bArr;
      c.beginPath(); c.arc(q[0], q[1], 5, 0, Math.PI * 2); c.fillStyle = outNow ? '#fb7185' : '#a7f3d0'; c.fill(); c.strokeStyle = '#063'; c.lineWidth = 1.2; c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 13px system-ui'; c.textAlign = 'left'; c.fillText(`${t.toFixed(1)} 秒`, 10, 20);
    if (done) { c.font = '800 16px system-ui'; c.fillStyle = HIT_RES.includes(ev.res) && ev.res !== '2BX' ? '#fbbf24' : '#fb7185'; c.fillText(RES_N[ev.res], 10, 42); if (ev.tag && ev.tag.go) { c.fillStyle = ev.tag.safe ? '#34d399' : '#fb7185'; c.fillText(ev.tag.safe ? (ev.tag.to === 'H' ? '高飛犧牲打，得分！' : '跑者上三壘') : `跑者${ev.tag.to === 'H' ? '本壘' : '三壘'}出局`, 10, 64); } }
  }
  function animate(ev) {
    const cv = document.getElementById('fieldCv'); if (!cv) return;
    const T = tEnd(ev), dur = Math.max(1.3, Math.min(4.5, T * 0.55)), t0 = performance.now(), id = ++st.anim;
    const step = now => { if (id !== st.anim || !document.getElementById('fieldCv')) return; const u = Math.min(1, (now - t0) / 1000 / dur); drawField(document.getElementById('fieldCv'), ev, u * T, u >= 1); if (u < 1) requestAnimationFrame(step); else ev.shown = true; };
    if (!T) { drawField(cv, ev, 0, true); ev.shown = true; return; }
    requestAnimationFrame(step);
  }
  function field() { return `<div style="position:relative;width:100%;max-width:760px;aspect-ratio:16/13"><canvas id="fieldCv" style="width:100%;height:100%;border-radius:14px;display:block"></canvas></div>
    <div class="row sm mute" style="margin-top:4px;gap:12px"><span>🔵 相關野手防守圓</span><span style="color:#34d399">● 安打</span><span style="color:#fb7185">✕ 出局</span><span style="color:#fbbf24">★ 全壘打</span><span>○ 第一落點</span><span style="color:#fb923c">— 傳球</span><button class="sm" data-a="replay" style="min-height:30px;padding:3px 10px">🔁 重播</button><button class="sm" data-a="clrdots" style="min-height:30px;padding:3px 10px">清除落點</button></div>`; }
  function side(ev) {   // 側面：高度 vs 距離
    if (!ev || !ev.tline || ev.tline.kind !== 'air') return '';
    const n = 40, pts = [], vy = ev.kmh / 3.6 * Math.sin(ev.th * DEG); let hmax = 0;
    for (let i = 0; i <= n; i++) { const t = ev.tair * i / n, x = ev.vh * t, h = 1 + vy * t / P.hang - G * t * t / 2 / P.hang / P.hang; hmax = Math.max(hmax, h); pts.push([x, Math.max(0, h)]); }
    const W = Math.max(130, ev.rl + 10), H = Math.max(20, hmax + 5);
    return `<svg viewBox="0 ${-H} ${W} ${H + 2}" preserveAspectRatio="none" style="width:100%;max-width:720px;height:110px;background:#163b25;border-radius:10px;margin-top:6px">
      <line x1="${ev.wall}" y1="0" x2="${ev.wall}" y2="-4" stroke="#e8e2c8" stroke-width="1.2"/><polyline points="${pts.map(p => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join(' ')}" fill="none" stroke="#fff" stroke-width="0.8" vector-effect="non-scaling-stroke"/>
      <line x1="0" y1="0" x2="${W}" y2="0" stroke="#7a9" stroke-width="0.5" vector-effect="non-scaling-stroke"/></svg><p class="mute sm">側面：最高 ${hmax.toFixed(0)} 公尺、飛行 ${ev.rl.toFixed(0)} 公尺、牆 ${ev.wall.toFixed(0)} 公尺</p>`;
  }
  function detail(ev) {
    if (!ev) return '<p class="mute">選好打者、投手、揮法，按「🎲 擲骰」。</p>';
    const triBox = ev.tri && !ev.tri.go ? `<div style="border:1px solid #ffd95a;border-radius:10px;padding:8px;margin:8px 0"><b>🏃 ${esc(ev.tri.why)}，要衝三壘嗎？</b><br><span class="mute sm">跑壘骰：d100＋打者跑速 ${ev.tri.a} 對 d100＋右外野手 ${esc(ev.tri.rf)} 肩膀 ${ev.tri.d}（平手算出局），成功率 ${Math.round(ev.tri.p * 100)}%</span><div class="row" style="margin-top:6px"><button class="go" data-a="tri" data-v="1">衝！</button><button data-a="tri" data-v="0">停在二壘</button></div></div>` : '';
    const g = ev.tag, sg = x => (x >= 0 ? '+' : '−') + Math.abs(x), nm = g ? (g.to === 'H' ? '本壘' : '三壘') : '';
    const tagBox = g && !g.go ? `<div style="border:1px solid #6ee7b7;border-radius:10px;padding:8px;margin:8px 0"><b>🏃 ${g.from === '3B' ? '三壘' : '二壘'}跑者 ${esc(g.rn)} 要回壘起跑衝${nm}嗎？</b>${g.tr ? '<span class="mute sm">（二壘跑者會跟著跑）</span>' : ''}<br>
      <span class="sm">跑者：d100＋跑速 ${g.sp} ${sg(g.dm)}（接殺點離${nm} ${g.dT.toFixed(0)} 公尺）＝ d100${sg(g.a)}<br>守備：d100＋${POSZ[g.fdp]} ${esc(g.fdn)} 肩膀 ${g.ar} ${sg(g.pm)}（${g.cosv > 0.3 ? '往前衝著接，順勢傳' : g.cosv < -0.3 ? '退後接球，要轉身' : '橫向移動接球'}）${g.stretch ? ` ${sg(g.stretch)}（勉強接到）` : ''} ＝ d100${sg(g.d)}<br>平手算出局，成功率 <b>${Math.round(g.p * 100)}%</b></span>
      <div class="row" style="margin-top:6px"><button class="go" data-a="tag" data-v="1">跑！</button><button data-a="tag" data-v="0">不跑</button></div></div>` : '';
    const tag = ['1B', '2B', '3B', 'HR', 'BB', 'HBP', 'E'].includes(ev.res) ? 'ok' : 'bad';
    const ZN = { K: '三振', IF: '內野（角度往下）', OF: '外野（角度往上）', BB: '四壞', HBP: '觸身' };
    let h = `<h2 class="${tag}">${RES_N[ev.res]}</h2><p>${esc(ev.txt)}</p>${triBox}${tagBox}<table class="t"><tbody>
      <tr><td>① 投手骰</td><td><b>${ev.R0}</b>${ev.sh ? `（技巧−控球平移 ${ev.sh > 0 ? '+' : ''}${ev.sh}）` : ''} → ${ZN[ev.zone]}<br><span class="mute sm">投球表：三振 ${ev.tb4[0]}・內野 ${ev.tb4[1]}・外野 ${ev.tb4[2]}・四壞 ${ev.tb4[3]}</span></td></tr>`;
    if (ev.D2) h += `<tr><td>② 角度骰</td><td><b>${ev.D2}</b> ${ev.dc >= 0 ? '+' : '−'} 技巧差 ${Math.abs(ev.dc)}${P.aOff ? ` ${P.aOff > 0 ? '+' : '−'} ${Math.abs(P.aOff)}` : ''} = ${ev.A} → 偏離 ${ev.dev.toFixed(1)}°${ev.ov ? `，多出 ${ev.ov.toFixed(0)} 點加到力量骰` : ''}</td></tr>
      <tr><td>仰角</td><td>${ev.swing === 'sky' ? '強振' : '平揮'} ${ev.base}° ${ev.zone === 'IF' ? '−' : '+'} ${ev.dev.toFixed(1)}° = <b>${ev.th.toFixed(1)}°</b> → ${TYPE_N[ev.type]}</td></tr>
      <tr><td>③ 力量骰</td><td><b>${ev.D3}</b> ${ev.dp >= 0 ? '+' : '−'} 力量差 ${Math.abs(ev.dp)}${ev.ov ? ` + ${ev.ov.toFixed(0)}` : ''} = ${ev.W.toFixed(0)} → 初速 <b>${ev.kmh.toFixed(0)} km/h</b>（${(ev.kmh / 1.609).toFixed(0)} mph）${ev.dev > 0.5 && P.mishit ? `<br><span class="mute sm">偏離 ${ev.dev.toFixed(1)}° 切到球皮 −${(P.mishit * ev.dev).toFixed(0)}${ev.swing === 'sky' ? `，強振 +${P.pwEV}` : ''}</span>` : ev.swing === 'sky' ? `<br><span class="mute sm">強振 +${P.pwEV}</span>` : ''}</td></tr>
      <tr><td>方向</td><td>${ev.phiDeg.toFixed(0)}°（${ev.phiDeg < -8 ? '左邊' : ev.phiDeg > 8 ? '右邊' : '中間'}）</td></tr>`;
    return h + '</tbody></table>';
  }
  function simTable(S) {
    if (!S) return '';
    const n = S.PA, ab = n - S.BB - S.HBP, d2 = S['2B'] + S['2BX'], h = S['1B'] + d2 + S['3B'] + S.HR, tb = S['1B'] + 2 * d2 + 3 * S['3B'] + 4 * S.HR, bip = ab - S.K - S.HR, outs = ab - h + S['2BX'];
    const pc = x => (x * 100 / n).toFixed(1) + '%', f3 = x => x.toFixed(3).replace(/^0/, '');
    const rc = (h + S.BB + S.HBP + S.E) * (tb) / Math.max(1, ab + S.BB + S.HBP), r9 = rc / Math.max(1, outs) * 27;
    const bb = S.GB + S.LD + S.FB + S.PU;
    return `<table class="t"><tbody>
      <tr><td>打席</td><td>${n}</td><td>打擊率</td><td><b>${f3(h / ab)}</b></td><td>上壘率</td><td>${f3((h + S.BB + S.HBP) / n)}</td><td>長打率</td><td>${f3(tb / ab)}</td></tr>
      <tr><td>三振</td><td>${pc(S.K)}</td><td>四壞</td><td>${pc(S.BB)}</td><td>全壘打</td><td>${pc(S.HR)}</td><td>場內打擊率 BABIP</td><td>${f3((h - S.HR) / Math.max(1, bip))}</td></tr>
      <tr><td>一安／二安／三安</td><td colspan="3">${S['1B']}／${d2}／${S['3B']}（內野安打 ${S.IFH}；可以衝三壘 ${S.triCh} 次、衝了 ${S.triGo} 次、三壘出局 ${S['2BX']}）</td><td>失誤</td><td>${S.E}</td><td>平均初速</td><td>${(S.ev / Math.max(1, bb)).toFixed(0)} km/h</td></tr>
      <tr><td>滾地／平飛／高飛／內野飛</td><td colspan="5">${(S.GB * 100 / bb).toFixed(0)}%／${(S.LD * 100 / bb).toFixed(0)}%／${(S.FB * 100 / bb).toFixed(0)}%／${(S.PU * 100 / bb).toFixed(0)}%</td><td>估計每 9 局得分</td><td><b>${r9.toFixed(1)}</b></td></tr>
      ${S.tgCh ? `<tr><td>高飛犧牲打</td><td colspan="7">外野接殺可以回壘起跑 ${S.tgCh} 次（平均接殺點離目標壘 ${(S.tgD / S.tgCh).toFixed(0)} 公尺）・跑了 ${S.tgGo} 次（${(S.tgGo * 100 / S.tgCh).toFixed(0)}%）・成功 ${S.tgOK} 次（跑的成功率 ${S.tgGo ? (S.tgOK * 100 / S.tgGo).toFixed(0) : 0}%）</td></tr>` : ''}
    </tbody></table><p class="mute sm">參考（2024 大聯盟）：打擊率 .243、上壘率 .312、長打率 .399、三振 22.6%、四壞 8.2%、全壘打 2.9%、BABIP .291、滾地 43%／平飛 21%／高飛 26%／內野飛 10%、平均初速 143 km/h。現行野球司令每隊每場約 8 分（打擊環境比真實高）。</p>`;
  }
  function runSim(n) {
    const S = { PA: 0, K: 0, BB: 0, HBP: 0, '1B': 0, '2B': 0, '2BX': 0, '3B': 0, HR: 0, GO: 0, FO: 0, LO: 0, PO: 0, E: 0, IFH: 0, triCh: 0, triGo: 0, tgCh: 0, tgGo: 0, tgOK: 0, tgD: 0, GB: 0, LD: 0, FB: 0, PU: 0, ev: 0 };
    const teams = Object.keys(D.teams), defs = teams.map(defense), Fs = D.fielders.filter(f => f.pos[0] !== 'C' || true), Ps = D.pitchers;
    for (let i = 0; i < n; i++) {
      let b = st.bat, p = st.pit, d = st.def;
      if (st.simMode === 'lg') { b = Fs[Math.floor(rnd() * Fs.length)]; p = Ps[Math.floor(rnd() * Ps.length)]; d = defs[Math.floor(rnd() * defs.length)]; }
      const sw = st.simSw === 'mix' ? (rnd() < 0.5 ? 'sky' : 'flat') : st.simSw;
      let sit = st.sit; if (st.simMode === 'lg' && (sit.r3 || sit.r2)) { const rr = () => Fs[Math.floor(rnd() * Fs.length)]; sit = Object.assign({}, sit, { r3: sit.r3 && rr(), r2: sit.r2 && rr() }); }
      const e = pa(b, p, d, sw, sit); if (i >= n - 150) dotOf(e);
      if (e.tag) { S.tgCh++; S.tgD += e.tag.dT; if (st.tagPol === 'all' || (st.tagPol === 'ai' && e.tag.p >= P.tagAI)) { tagRun(e); S.tgGo++; if (e.tag.safe) S.tgOK++; } } if (e.tri && (st.triPol === 'all' || (st.triPol === 'ai' && e.tri.p >= P.triAI))) triRun(e); if (e.tri) { S.triCh++; if (e.tri.go) S.triGo++; }
      S.PA++; S[e.res]++; if (e.ifh) S.IFH++; if (e.type) { S[e.type]++; S.ev += e.kmh; }
    }
    return S;
  }
  function paramsHTML() {
    return PSPEC.map(([g, items]) => `<fieldset><legend>${g}</legend>${items.map(([k, l, lo, hi, stp]) => `<label class="prm"><span>${l}</span><input type="number" data-p="${k}" value="${P[k]}" min="${lo}" max="${hi}" step="${stp}"></label>`).join('')}</fieldset>`).join('');
  }
  function render() {
    st.def = defense(st.team);
    const sel = (id, arr, cur, lab) => `<select id="${id}">${arr.map(x => `<option value="${esc(x.id)}" ${x.id === cur.id ? 'selected' : ''}>${esc(lab(x))}</option>`).join('')}</select>`;
    const byTm = (a, b) => a.tm.localeCompare(b.tm) || a.n.localeCompare(b.n);
    const rsel = k => `<select id="${k}"><option value="">（無人）</option>${D.fielders.slice().sort(byTm).map(f => `<option value="${esc(f.id)}" ${st.sit[k] && st.sit[k].id === f.id ? 'selected' : ''}>${esc(`${f.tm} ${f.n}（速 ${f.sp}）`)}</option>`).join('')}</select>`;
    $('#app').innerHTML = `
    <h1>🧪 物理擊球實驗室 <span class="mute sm">測試版・還沒接進正式比賽</span></h1>
    <p class="mute">三顆骰子：① 投手骰（投球表只分三振／內野／外野／四壞，內野＝角度往下、外野＝角度往上）② 角度骰（100 沒有偏離、0 偏 30°，加技巧−控球）③ 力量骰（決定初速，加力量−球威）。方向隨機、中間多兩邊少。野手防守圓隨時間擴張，受守備範圍、跑速、肩膀、失誤值影響。可以設定出局數、外野前進／後退、三壘和二壘跑者，測試高飛犧牲打的跑壘對決（接殺點距離、接球姿勢都會修正擲骰）。</p>
    <div class="card"><div class="row">
      <label>打者 ${sel('bat', D.fielders.slice().sort(byTm), st.bat, f => `${f.tm} ${f.n}（技 ${f.sk} 力 ${f.pw} 速 ${f.sp}）`)}</label>
      <label>投手 ${sel('pit', D.pitchers.slice().sort(byTm), st.pit, p => `${p.tm} ${p.n}（控 ${p.ctl} 威 ${p.vel}）`)}</label>
      <label>守備球隊 <select id="team">${Object.keys(D.teams).map(t => `<option ${t === st.team ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    </div>
    <p class="mute sm">守備：${Object.entries(st.def).map(([k, f]) => `${POSZ[k]} ${esc(f.n)}（範圍 ${f.hi - f.lo}・速 ${f.sp}・肩 ${f.ar}）`).join('、')}</p>
    <div class="row"><b>這個打席：</b><button class="${st.swing === 'flat' ? 'go' : ''}" data-a="sw" data-v="flat">➖ 平揮（基準 ${P.baseFlat}°）</button><button class="${st.swing === 'sky' ? 'go' : ''}" data-a="sw" data-v="sky">💥 強振（基準 ${P.baseSky}°、初速 +${P.pwEV}；三振較多、較容易打偏）</button>
      <button class="go big" data-a="roll">🎲 擲骰</button></div>
    <div class="row" style="margin-top:6px"><b>出局數：</b>${[0, 1, 2].map(o => `<button class="${st.sit.outs === o ? 'go' : ''}" data-a="outs" data-v="${o}">${o}</button>`).join('')}
      <b style="margin-left:8px">外野守位：</b>${['in', 'norm', 'back'].map(k => `<button class="${st.sit.of === k ? 'go' : ''}" data-a="of" data-v="${k}">${OFPOS[k]}</button>`).join('')}</div>
    <div class="row" style="margin-top:6px"><label>三壘跑者 ${rsel('r3')}</label><label>二壘跑者 ${rsel('r2')}</label></div></div>
    <div class="grid2"><div>${field()}${side(st.last)}</div><div class="card">${detail(st.last)}</div></div>
    <div class="card"><h3>最近的打席</h3>${st.log.length ? `<table class="t"><tbody>${st.log.slice(0, 12).map(e => `<tr><td>${e.swing === 'sky' ? '💥' : '➖'}</td><td>${esc(e.bat)}</td><td>${RES_N[e.res]}</td><td class="mute">${e.kmh ? `${e.kmh.toFixed(0)} km/h・${e.th.toFixed(0)}°・${TYPE_N[e.type]}` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="mute">還沒有。</p>'}</div>
    <div class="card"><h3>📊 大量模擬</h3><div class="row">
      <label>對象 <select id="simMode"><option value="pick" ${st.simMode === 'pick' ? 'selected' : ''}>上面選的打者 vs 投手 vs 守備</option><option value="lg" ${st.simMode === 'lg' ? 'selected' : ''}>全聯盟隨機（平均水準）</option></select></label>
      <label>揮法 <select id="simSw"><option value="flat" ${st.simSw === 'flat' ? 'selected' : ''}>全部平揮</option><option value="sky" ${st.simSw === 'sky' ? 'selected' : ''}>全部強振</option><option value="mix" ${st.simSw === 'mix' ? 'selected' : ''}>各一半</option></select></label>
      <label>可以衝三壘時 <select id="triPol"><option value="ai" ${st.triPol === 'ai' ? 'selected' : ''}>電腦判斷（成功率 ${Math.round(P.triAI * 100)}% 以上才衝）</option><option value="all" ${st.triPol === 'all' ? 'selected' : ''}>一律衝</option><option value="none" ${st.triPol === 'none' ? 'selected' : ''}>一律不衝</option></select></label>
      <label>可以回壘起跑時 <select id="tagPol"><option value="ai" ${st.tagPol === 'ai' ? 'selected' : ''}>電腦判斷（${Math.round(P.tagAI * 100)}% 以上才跑）</option><option value="all" ${st.tagPol === 'all' ? 'selected' : ''}>一律跑</option><option value="none" ${st.tagPol === 'none' ? 'selected' : ''}>一律不跑</option></select></label><span class="mute sm">（大量模擬也用上面的出局數、外野守位、壘上跑者）</span><button class="go" data-a="sim" data-v="20000">跑 2 萬個打席</button></div>${simTable(st.sim)}</div>
    <div class="card"><h3>⚙️ 參數</h3><p class="mute sm">改了會馬上存起來，擲骰和模擬都用新的參數。</p><div class="params">${paramsHTML()}</div><button data-a="reset">恢復預設值</button></div>`;
    setTimeout(after, 0);
  }
  function after() { if (!document.getElementById) return; const cv = document.getElementById('fieldCv'); if (!cv) return; const ev = st.last; if (ev && !ev.shown) animate(ev); else drawField(cv, ev, ev ? tEnd(ev) : 0, true); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === 'sw') { st.swing = v; render(); }
    if (a === 'outs') { st.sit.outs = +v; render(); }
    if (a === 'of') { st.sit.of = v; ofMul = v === 'in' ? P.ofIn : v === 'back' ? P.ofBack : 1; render(); }
    if (a === 'tag' && st.last && st.last.tag && !st.last.tag.go) { if (v === '1') { tagRun(st.last); st.last.shown = false; } else { st.last.tag.go = true; st.last.tag.no = true; st.last.txt += '。跑者留在壘上。'; } render(); }
    if (a === 'roll') { const e2 = st.last; if (e2) dotOf(e2); st.last = pa(st.bat, st.pit, st.def, st.swing, st.sit); st.log.unshift(st.last); render(); }
    if (a === 'replay' && st.last) { st.last.shown = false; after(); }
    if (a === 'clrdots') { st.dots = []; after(); }
    if (a === 'tri' && st.last && st.last.tri && !st.last.tri.go) { if (v === '1') triRun(st.last); else { st.last.tri.go = true; st.last.txt += '。停在二壘。'; } render(); }
    if (a === 'sim') { b.disabled = true; b.textContent = '模擬中…'; setTimeout(() => { st.sim = runSim(+v); render(); }, 30); }
    if (a === 'reset') { P = Object.assign({}, PDEF); saveP(); render(); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'bat') st.bat = D.fielders.find(f => f.id === t.value);
    else if (t.id === 'pit') st.pit = D.pitchers.find(p => p.id === t.value);
    else if (t.id === 'team') st.team = t.value;
    else if (t.id === 'simMode') st.simMode = t.value;
    else if (t.id === 'simSw') st.simSw = t.value;
    else if (t.id === 'triPol') st.triPol = t.value;
    else if (t.id === 'tagPol') st.tagPol = t.value;
    else if (t.id === 'r3' || t.id === 'r2') st.sit[t.id] = D.fielders.find(f => f.id === t.value) || null;
    else if (t.dataset.p) { const v = parseFloat(t.value); if (isFinite(v)) { P[t.dataset.p] = v; saveP(); } return; }
    else return;
    render();
  });
  window.YQLAB = { pa, tagRun, st, runSim: (n, mode, sw, sit, tagPol) => { st.simMode = mode || 'lg'; st.simSw = sw || 'flat'; if (sit) st.sit = sit; if (tagPol) st.tagPol = tagPol; return runSim(n); }, P: () => P, setP: o => Object.assign(P, o), defense, D };
  render();
})();
