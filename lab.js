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
    ofDeep: 0.95, reach: 1.2, react: 0.88, vrun: 7, rmaxIF: 18.4, rmaxOF: 42, rmaxC: 9.5, rmaxP: 5, jump: 2.45,
    triPhi: 8, lineDeg: 32, triAI: 0.62, tTrans: 0.58, ofTrans: 0.65, chaseK: 0.78, thrLo: 24, thrHi: 42, runFast: 3.85, runSlow: 4.75, bsLo: 6.4, bsHi: 7.85, margin: 0.25, errK: 0.01,
    ofIn: 0.88, ofBack: 1.07, tagBase: 65, tagK: 2, tagCome: 10, tagStretch: 8, tagAI: 0.7,
    infIn: 0.85, adv2H: 45, adv13: 45, adv1H: 60, advK: 2, advTwo: 12, leadOff: 3.5, dpPivot: 0.55, skyAI: 5,
    mvFree: 3, mvK: 0.025, revK: 0.5, skillCut: 1, mvErr: 0.05,
    buntEV: 40, buntIdeal: -15, dragIdeal: -10, buntDev: 0.4, buntSk: 2, buntDir: 22, buntSd: 7, cornIn: 0.7, dragReact: 0.25, dragRun: 0.25, sqHead: 1.3, pScale: 0.85, buntK: 0.4, sacHead: 0.6, buntCharge: 0.4, buntPivot: 0.3
  };
  const PSPEC = [
    ['角度骰（第 2 顆）', [['baseFlat', '平揮基準角', 0, 30, 0.1], ['baseSky', '強振基準角', 10, 45, 0.1], ['devMax', '角度骰 0 的偏離°', 10, 60, 1], ['aOff', '角度骰另外加減', -30, 30, 1], ['ovK', '超過 100 的點數→力量骰倍率', 0, 2, 0.1]]],
    ['力量骰（第 3 顆）', [['evLo', '力量骰 0 的初速 km/h', 30, 120, 1], ['evHi', '力量骰 100 的初速 km/h', 140, 220, 1], ['evCap', '初速軟上限', 160, 210, 1], ['mishit', '每偏 1° 初速 −（切到球皮）', 0, 2, 0.05], ['pwEV', '強振初速 + km/h', -20, 30, 1]]],
    ['💥 強振的代價', [['pwK', '三振增加（投手骰往三振平移）', 0, 15, 1], ['pwDev', '角度骰 −（比較容易打偏）', 0, 40, 1]]],
    ['方向', [['sprSd', '左右分布寬度（標準差°）', 8, 40, 1], ['pull', '往拉打方向偏°', 0, 15, 1]]],
    ['飛行與滾動', [['drag', '空氣阻力（飛距倍率）', 0.5, 1, 0.01], ['wallL', '兩翼全壘打牆 m', 85, 115, 1], ['wallC', '中外野全壘打牆 m', 100, 135, 1], ['hang', '滯空時間倍率', 0.7, 1.3, 0.01], ['gbFac', '滾地球速度倍率', 0.5, 1, 0.01], ['gbDec', '滾地球減速 m/s²', 0, 8, 0.1], ['rollK', '落地後滾動倍率', 0.2, 0.8, 0.01], ['rollDec', '落地後減速 m/s²', 1, 12, 0.5]]],
    ['守備', [['ofDeep', '外野站位深度倍率', 0.8, 1.25, 0.01], ['reach', '靜態撲接半徑 m', 0.5, 4, 0.05], ['react', '反應時間 s', 0.1, 1.2, 0.01], ['vrun', '野手跑速 m/s', 4, 9, 0.1], ['rmaxIF', '內野最大半徑', 6, 25, 0.5], ['rmaxOF', '外野最大半徑', 10, 50, 0.5], ['rmaxC', '捕手最大半徑', 3, 15, 0.5], ['rmaxP', '投手最大半徑', 1, 8, 0.2], ['jump', '跳接高度 m', 1.5, 3.5, 0.05], ['errK', '每點失誤值的失誤率（正式比賽＝1%）', 0, 0.03, 0.001]]],
    ['傳球與跑壘', [['tTrans', '內野撿球到出手 s', 0.2, 1.2, 0.02], ['ofTrans', '外野追到球到傳出 s', 0.3, 2, 0.05], ['chaseK', '落地後追球速度倍率', 0.5, 1.2, 0.01], ['thrLo', '傳球速度（肩膀最差）m/s', 18, 35, 0.5], ['thrHi', '傳球速度（肩膀最好）m/s', 28, 45, 0.5], ['runFast', '最快跑到一壘 s', 3.4, 4.3, 0.05], ['runSlow', '最慢跑到一壘 s', 4.2, 5.3, 0.05], ['bsLo', '壘間跑速（跑速 20）m/s', 5, 8, 0.05], ['bsHi', '壘間跑速（跑速 80）m/s', 6, 9.5, 0.05], ['margin', '跑二壘要提前 s', 0, 1, 0.05]]],
    ['外野守位與高飛犧牲打', [['ofIn', '外野前進：站位倍率', 0.75, 1, 0.01], ['ofBack', '外野後退：站位倍率', 1, 1.2, 0.01], ['tagBase', '接殺點離目標壘幾公尺＝不加減', 50, 100, 1], ['tagK', '每多（少）1 公尺跑者 +（−）', 0, 2, 0.05], ['tagCome', '往前衝著接、順勢傳球最多 +', 0, 25, 1], ['tagStretch', '勉強接到（用掉 85% 以上範圍）傳球 −', 0, 25, 1], ['tagAI', '電腦成功率多少以上才跑', 0, 1, 0.01]]],
    ['安打進壘、雙殺、內野前進', [['adv2H', '二壘跑者回本壘（一安）：撿球點離本壘幾公尺＝不加減', 20, 80, 1], ['adv13', '一壘跑者衝三壘（一安）：撿球點離三壘幾公尺＝不加減', 20, 80, 1], ['adv1H', '一壘跑者回本壘（二安）：撿球點離本壘幾公尺＝不加減', 30, 100, 1], ['advK', '每多（少）1 公尺跑者 +（−）', 0, 4, 0.1], ['advTwo', '兩出局（擊球就起跑）跑者 +', 0, 30, 1], ['leadOff', '壘上跑者離壘 m', 0, 6, 0.1], ['dpPivot', '雙殺轉傳 s', 0.2, 1.2, 0.05], ['infIn', '內野前進：站位倍率', 0.7, 1, 0.01], ['skyAI', '電腦強振：力量比技巧高幾點以上', -20, 30, 1]]],
    ['內野移動後傳球', [['mvFree', '移動幾公尺內不影響', 0, 10, 0.5], ['mvK', '每多移動 1 公尺，出手慢幾秒', 0, 0.1, 0.005], ['revK', '逆向傳球（往左移動後往右傳）最多慢幾秒', 0, 1, 0.02], ['skillCut', '守備範圍 85 可以減免的比例（範圍 55 不減免）', 0, 1, 0.05], ['mvErr', '每慢 1 秒，傳球失誤率增加', 0, 0.3, 0.01]]],
    ['觸擊（犧牲觸擊／強迫取分／偷點）', [['buntEV', '觸擊初速 km/h（固定）', 20, 70, 1], ['buntIdeal', '犧牲觸擊、強迫取分理想角度°', -30, 0, 1], ['dragIdeal', '偷點理想角度°', -30, 0, 1], ['buntDev', '觸擊骰每差 1 點偏幾度', 0.1, 1, 0.05], ['buntSk', '（技巧−球威）乘多少加到觸擊骰', 0, 3, 0.05], ['buntK', '投手骰三振區的幾成算觸擊失敗', 0, 1, 0.05], ['sacHead', '犧牲觸擊時壘上跑者提早起跑 s', 0, 1, 0.05], ['buntCharge', '犧牲觸擊／強迫取分時投手、一三壘手提早反應 s', 0, 1, 0.05], ['buntPivot', '觸擊雙殺轉傳多慢 s', 0, 1, 0.05], ['buntDir', '一壘側／三壘側中心方向°', 5, 40, 1], ['buntSd', '方向分布寬度°', 0, 20, 1], ['cornIn', '犧牲觸擊時一、三壘手衝前（站位倍率）', 0.4, 1, 0.01], ['dragReact', '偷點時守備慢幾秒反應（沒料到）', 0, 1, 0.05], ['dragRun', '偷點時打者提早起跑 s', 0, 0.6, 0.05], ['sqHead', '強迫取分三壘跑者投球就起跑，提早幾秒', 0, 2, 0.05], ['pScale', '投手守備範圍倍率（全部投手相同）', 0.3, 1.2, 0.05]]],
    ['三壘安打（玩家選擇＋跑壘骰）', [['triPhi', '飛球偏右幾度以上可以衝', -45, 45, 1], ['lineDeg', '一壘邊線滾地球（幾度以上）', 20, 44, 1], ['triAI', '電腦成功率多少以上才衝', 0, 1, 0.01]]]
  ];
  let P = Object.assign({}, PDEF); try { Object.assign(P, JSON.parse(localStorage.getItem('yq_lab_params4')) || {}); } catch (e) { }
  const saveP = () => { try { localStorage.setItem('yq_lab_params4', JSON.stringify(P)); } catch (e) { } };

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

  /* ---------- 一個打席 ---------- */
  const zIF = p => zw(p, 'C') + zw(p, '1B') + zw(p, '2B') + zw(p, '3B') + zw(p, 'SS'), zOF = p => zw(p, 'LF') + zw(p, 'CF') + zw(p, 'RF');
  function gauss() { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
  function pa(bat, pit, def, swing, sit) {
    sit = sit || {}; ofMul = sit.of === 'in' ? P.ofIn : sit.of === 'back' ? P.ofBack : 1; infMul = sit.inf === 'in' ? P.infIn : 1;
    const ev = sit.bunt ? buntCore(bat, pit, def, sit.bunt) : paCore(bat, pit, def, swing); ev.sit = sit; ev.batObj = bat; runChk(ev, sit); if (!ev.tag && !ev.tri) settle(ev); return ev;
  }
  /* ---------- 壘上跑者：高飛犧牲打、安打多跑一個壘（玩家選＋跑壘骰）；滾地雙殺、內野前進（用時間算） ---------- */
  const BN = ['本壘', '一壘', '二壘', '三壘', '本壘'], BK = [null, '1B', '2B', '3B', 'H'], LEG = 27.43;
  function runOpt(ev, kind, fi, ti, rn, sit) {
    const fd = ev.pick.fd, pt = ev.pick.pt, tgt = BASES[BK[ti]], dT = dist(pt, tgt);
    const base = kind === 'tag' ? P.tagBase : fi === 2 ? P.adv2H : ti === 3 ? P.adv13 : P.adv1H;
    const dm = Math.round((dT - base) * (kind === 'tag' ? P.tagK : P.advK));
    // 接球姿勢：野手移動方向 vs 傳球方向（往前衝著接＝順勢）；用掉 85% 以上範圍＝勉強接到
    const mv = [pt[0] - fd.at[0], pt[1] - fd.at[1]], m = Math.hypot(...mv), ut = [(tgt[0] - pt[0]) / dT, (tgt[1] - pt[1]) / dT];
    const cosv = m > 0.5 ? (mv[0] * ut[0] + mv[1] * ut[1]) / m : 0, pm = Math.round(cosv * Math.min(1, m / 15) * P.tagCome);
    const stretch = kind === 'tag' && m / Math.max(0.1, R(fd, ev.pick.t)) > 0.85 ? -P.tagStretch : 0, two = kind === 'adv' && (sit.outs || 0) === 2 ? P.advTwo : 0;
    const sp = rn.sp || 50, ar = fd.f ? fd.f.ar : 50, a = sp + dm + two, d = ar + pm + stretch;
    return { kind, fi, ti, from: BK[fi], to: BK[ti], rn: rn.n, sp, dT, dm, two, pm, stretch, ar, fdn: fd.n, fdp: fd.pos, cosv, a, d, p: pWin(a, d) };
  }
  function runChk(ev, sit) {
    const o = sit.outs || 0;
    if (['FO', 'LO'].includes(ev.res) && ev.pick && OF.includes(ev.pick.fd.pos) && o < 2 && (sit.r3 || sit.r2)) { ev.tag = runOpt(ev, 'tag', sit.r3 ? 3 : 2, sit.r3 ? 4 : 3, sit.r3 || sit.r2, sit); ev.tag.tr = !!(sit.r3 && sit.r2); return; }
    if (!ev.pick || ev.ifh || !OF.includes(ev.pick.fd.pos)) return;
    if (ev.res === '1B' && (sit.r2 || sit.r1)) { ev.tag = runOpt(ev, 'adv', sit.r2 ? 2 : 1, sit.r2 ? 4 : 3, sit.r2 || sit.r1, sit); ev.tag.tr = !!(sit.r2 && sit.r1); }
    else if (ev.res === '2B' && sit.r1) { ev.tag = runOpt(ev, 'adv', 1, 4, sit.r1, sit); delete ev.tri; }
  }
  function tagRun(ev) {
    const g = ev.tag, x = d100(), y = d100(); g.roll = [x, y]; g.go = true; g.safe = x + g.a > y + g.d;
    const nm = BN[g.ti];
    ev.txt += `。${BN[g.fi]}跑者 ${g.rn} ${g.kind === 'tag' ? '回壘起跑' : ''}衝${nm}！跑壘骰 ${x}＋${g.a}＝${x + g.a} 對 ${y}＋${g.d}＝${y + g.d} → ${g.safe ? (g.ti === 4 ? '回到本壘得分！' : '安全上三壘') : `被${POSZ[g.fdp]}傳殺在${nm}`}`;
    const tc = g.kind === 'tag' ? ev.pick.t : 0.15, t0 = ev.pick.t + P.ofTrans * (g.kind === 'tag' ? 0.8 : 1);
    const vr = bs({ sp: g.sp }); let rArr = tc + (g.ti - g.fi) * LEG / vr - (g.kind === 'adv' ? P.leadOff / vr : 0), bArr = t0 + g.dT / ev.pick.fd.thr;
    if (g.safe && bArr <= rArr) bArr = rArr + 0.35; if (!g.safe && bArr >= rArr - 0.2) rArr = bArr + 0.35;
    g.an = { tc, rArr, t0, bArr }; ev.thrs = [{ from: ev.pick.pt, to: g.to, t0, t1: bArr }];
    settle(ev);
  }
  function tagHold(ev) { ev.tag.go = true; ev.tag.no = true; ev.txt += '。跑者不冒險，停在壘上。'; settle(ev); }
  const baseStr = b => { const o = [1, 2, 3].filter(i => b[i]); return !o.length ? '壘上無人' : o.length === 3 ? '滿壘' : o.map(i => BN[i].slice(0, 1)).join('、') + '壘有人'; };
  function settle(ev) {   // 依結果（和玩家的跑壘選擇）推進壘上跑者，算得分與出局
    const sit = ev.sit || {}, o0 = sit.outs || 0, B = [ev.batObj, sit.r1 || null, sit.r2 || null, sit.r3 || null], nb = [null, null, null, null], mv = [], notes = [];
    let outs = o0, runs = 0, dp = false;
    const trB = ev.pick && ev.pick.trun || runT(ev.batObj);
    const go = (i, to, o) => {
      o = o || {}; const r = B[i]; if (!r) return;
      const t0 = i === 0 ? 0 : o.t0 != null ? o.t0 : 0.15, t1 = o.t1 != null ? o.t1 : i === 0 ? trB + Math.max(0, to - 1) * LEG / bs(r) : t0 + (to - i) * LEG / bs(r);
      mv.push({ from: i, to, out: !!o.out, t0, t1, stop: o.stop }); B[i] = null;
      if (o.out) outs++; else if (to >= 4) runs++; else nb[to] = r;
    };
    const stay = i => { if (B[i]) { nb[i] = B[i]; B[i] = null; } };
    const force = () => { if (B[1]) { if (B[2]) { if (B[3]) go(3, 4); go(2, 3); } go(1, 2); } stay(2); stay(3); go(0, 1); };
    const res = ev.res, g = ev.tag, sent = g && g.go && !g.no, gr = o => g.safe ? { t0: g.an.tc, t1: g.an.rArr } : { out: true, t0: g.an.tc, t1: g.an.rArr };
    const sq = ev.bunt && ev.bunt.kind === 'sq';
    if (res === 'K' || res === 'BF') outs++;
    else if (res === 'BB' || res === 'HBP') force();
    else if (res === 'HR') { go(3, 4); go(2, 4); go(1, 4); go(0, 4); }
    else if (res === '3B') { go(3, 4); go(2, 4); go(1, 4); go(0, 3); }
    else if (res === 'E') { go(3, 4); go(2, 3); go(1, 2); go(0, 1); }
    else if (res === '1B' && ev.ifh) { if (sq && B[3] && !(B[1] && B[2])) go(3, 4); force(); }
    else if (res === '1B') {
      go(3, 4);
      if (sent && g.fi === 2) { go(2, 4, gr()); go(1, 3); go(0, 2); }
      else if (sent && g.fi === 1) { go(1, 3, gr()); go(0, 2); }
      else { go(2, 3); go(1, 2); go(0, 1); }
    }
    else if (res === '2B') { go(3, 4); go(2, 4); if (sent) { go(1, 4, gr()); go(0, 3); } else { go(1, 3); go(0, 2); } }
    else if (res === '2BX') { go(3, 4); go(2, 4); go(0, 3, { out: true }); }
    else if (['FO', 'LO', 'PO'].includes(res)) {
      go(0, 1, { out: true, stop: ev.pick ? ev.pick.t : 1 });
      if (sq && B[3] && outs < 3) { go(3, 3, { out: true, t0: 0, t1: (ev.pick ? ev.pick.t : 1) + 0.8 }); notes.push('強迫取分點成小飛球，三壘跑者已經起跑回不去，雙殺'); }
      if (outs < 3 && sent) { if (g.fi === 3) { go(3, 4, gr()); if (g.tr && outs < 3) go(2, 3, { t0: g.an.tc }); } else go(2, 3, gr()); }
      stay(1); stay(2); stay(3);
    }
    else if (res === 'GO') {
      const pk = ev.pick, fd = pk.fd, aT = (P.thrLo + P.thrHi) / 2, rTo = r => 0.15 + (LEG - P.leadOff) / bs(r) - (ev.bunt && ev.bunt.kind === 'sac' ? P.sacHead : 0), rT1 = rTo(B[1]), rT3h = rTo(B[3]);
      const tx = to => { const d = dist(pk.pt, BASES[to]); if ((to === '2B' && ['2B', 'SS'].includes(fd.pos) && d < 6) || (to === '3B' && fd.pos === '3B' && d < 6) || (to === '1B' && fd.pos === '1B')) return pk.t + d / fd.vrun; return pk.t + P.tTrans + thrPen(fd, pk.pt, to).pen + d / fd.thr; };
      const dpTo1 = (tA, from) => { const t1 = tA + P.dpPivot + (ev.bunt ? P.buntPivot : 0) + LEG / aT; if (outs < 3 && t1 < trB) { ev.thrs.push({ from, to: '1B', t0: tA + P.dpPivot, t1 }); go(0, 1, { out: true }); dp = true; return true; } go(0, 1); return false; };
      const std = () => {
        if (B[1]) {
          const t2 = tx('2B'), rT = rT1;
          if (t2 < rT) {
            ev.thrs = [{ from: pk.pt, to: '2B', t0: pk.t + P.tTrans, t1: t2 }]; go(1, 2, { out: true, t1: t2 });
            if (dpTo1(t2, BASES['2B'])) notes.push(`雙殺！二壘封殺（${t2.toFixed(2)} 秒，跑者要 ${rT.toFixed(2)} 秒）再轉傳一壘`); else notes.push('二壘封殺，打者跑太快沒有雙殺，上一壘（野手選擇）');
          } else { go(1, 2); go(0, 1, { out: true }); notes.push(`一壘跑者先到二壘（傳二壘要 ${t2.toFixed(2)} 秒），只刺殺打者`); }
          if (B[2]) go(2, 3); if (B[3]) go(3, 4);
        } else {
          go(0, 1, { out: true }); if (B[3]) go(3, 4);
          if (B[2]) { if (ev.phiDeg > 0 || !nb[3]) go(2, 3); else stay(2); }
        }
      };
      if (o0 >= 2) { go(0, 1, { out: true }); stay(1); stay(2); stay(3); }
      else if ((sit.inf === 'in' || sq) && B[3]) {
        const tH = tx('H'), forced = B[1] && B[2], rT3 = sq ? rT3h - P.sqHead : rT3h;
        if (tH < rT3) {
          ev.thrs = [{ from: pk.pt, to: 'H', t0: pk.t + P.tTrans, t1: tH }]; go(3, 4, { out: true, t1: tH });
          if (B[1]) { if (B[2]) go(2, 3); go(1, 2); } stay(2);
          const w = sq ? '強迫取分' : '內野前進'; if (dpTo1(tH + (forced ? 0 : 0.4), [0, 0])) notes.push(`${w}：傳本壘刺殺三壘跑者，捕手再傳一壘雙殺！`); else notes.push(`${w}：傳本壘（${tH.toFixed(2)} 秒）比三壘跑者（${rT3.toFixed(2)} 秒）快，刺殺在本壘，打者上一壘${forced ? '' : '（野手選擇）'}`);
        } else { go(3, 4); notes.push(sq ? `強迫取分成功！三壘跑者 ${rT3.toFixed(2)} 秒回到本壘，傳本壘要 ${tH.toFixed(2)} 秒` : `內野前進，但三壘跑者先回本壘（傳本壘要 ${tH.toFixed(2)} 秒）`); std(); }
      } else std();
      if (ev.bunt && ev.bunt.kind === 'sac' && !mv.some(m => m.from > 0 && m.out) && mv.some(m => m.from === 0 && m.out) && mv.some(m => m.from > 0)) notes.push('犧牲觸擊成功，跑者推進');
      if (ev.why && notes.some(Boolean)) ev.txt = (ev.thrs ? ev.why + '。' : ev.txt + '。') + notes.filter(Boolean).join('；');
      if (outs >= 3) runs = 0;   // 第三個出局是封殺或打者一壘出局：分數不算
    }
    stay(1); stay(2); stay(3);
    if (outs >= 3) { outs = 3; nb[1] = nb[2] = nb[3] = null; }
    ev.after = { outs, runs, b: nb, mv, notes, dp };
    ev.after.txt = `${runs ? `得 ${runs} 分・` : ''}${outs >= 3 ? '三出局，攻守交換' : `${outs} 出局・${baseStr(nb)}`}`;
    return ev;
  }
  function decide(ev) {   // 電腦（模擬）幫忙做跑壘選擇
    if (ev.tri && !ev.tri.go) { if (st.triPol === 'all' || (st.triPol === 'ai' && ev.tri.p >= P.triAI)) triRun(ev); else { ev.tri.go = true; settle(ev); } }
    if (ev.tag && !ev.tag.go) { if (st.tagPol === 'all' || (st.tagPol === 'ai' && ev.tag.p >= P.tagAI)) tagRun(ev); else tagHold(ev); }
    if (!ev.after) settle(ev);
    return ev;
  }
  const aiSwing = b => b.pw - b.sk >= P.skyAI ? 'sky' : 'flat';
  /* ---------- 觸擊：初速固定，觸擊骰決定角度（技巧−球威修正；單數往上偏、偶數往下偏），方向在選的那一側隨機 ---------- */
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
    return ev.res === 'HR' ? Math.min(T, (ev.tair || 4) + 2.5) : Math.min(T, 14);
  }
  function along(dir, s) { return [dir[0] * s, dir[1] * s]; }
  /* 內野手移動後傳球：移動越遠出手越慢；移動方向和傳球方向相反（例如游擊往三壘方向撲、再回身傳一壘）更慢；守備範圍大的可以減免 */
  function thrPen(fd, pt, to) {
    const tg = BASES[to] || [0, 0], mv = [pt[0] - fd.at[0], pt[1] - fd.at[1]], m = Math.hypot(...mv), tv = [tg[0] - pt[0], tg[1] - pt[1]], tl = Math.hypot(...tv) || 1;
    const cosv = m > 0.5 ? (mv[0] * tv[0] + mv[1] * tv[1]) / (m * tl) : 0, rng = fd.f && fd.f.hi != null ? fd.f.hi - fd.f.lo : 60;
    const cut = Math.max(0, Math.min(1, (rng - 55) / 30)) * P.skillCut, raw = Math.max(0, m - P.mvFree) * P.mvK + Math.max(0, -cosv) * Math.min(1, m / 8) * P.revK;
    const pen = raw * (1 - cut);
    return { pen, raw, m, cosv, cut, txt: pen >= 0.03 || raw >= 0.03 ? `移動 ${m.toFixed(1)} 公尺${cosv < -0.3 ? '後逆向傳球' : ''}，出手慢 ${pen.toFixed(2)} 秒${cut > 0.05 && raw > 0.02 ? `（守備範圍 ${rng} 減免 ${Math.round(cut * 100)}%）` : ''}` : '' };
  }
  function fieldAndThrow(ev, bat, fd, pt, t, why) {   // 野手在 t 秒、pt 位置拿到球 → 傳一壘 vs 打者
    if (rnd() < fd.err * P.errK) { ev.res = 'E'; ev.txt = `${POSZ[fd.pos]} ${fd.n} 失誤（失誤值 ${fd.err}）！打者上一壘`; ev.pick = { fd, pt, t }; return ev; }
    ev.why = `${why}，${POSZ[fd.pos]} ${fd.n} 在 ${t.toFixed(2)} 秒拿到球`;
    const tp = fd.pos === '1B' ? null : thrPen(fd, pt, '1B'); ev.tpen = tp;
    if (tp && rnd() < tp.pen * P.mvErr) { ev.res = 'E'; ev.txt = `${why}，${POSZ[fd.pos]} ${fd.n} ${tp.txt}，傳一壘暴傳 → 失誤`; ev.pick = { fd, pt, t }; return ev; }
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
    ev.vg = vg; let best = null;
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
    Object.assign(ev, { tair, rl, vh, wall: wall(phi) });
    if (ev.type === 'PU' && rl > 55) ev.type = 'FB';   // 仰角很高但飛到外野：算高飛球，不是內野飛球
    ev.tline = { kind: 'air', vh, tair, dir, rl }; ev.hAt = t => t <= tair ? Math.max(0, hAt(t)) : 0;
    ev.anim = { pos: t => along(dir, vh * Math.min(t, tair)) };
    if (rl >= wall(phi) && th >= 14) { ev.res = 'HR'; ev.txt = `飛行 ${rl.toFixed(0)} 公尺，超過全壘打牆（${wall(phi).toFixed(0)} 公尺）→ 全壘打！`; return ev; }
    // 平飛球被內野手半空攔下
    if (th < 25) for (const fd of F) {
      if (OF.includes(fd.pos) || fd.pos === 'C') continue;
      const s = fd.at[0] * dir[0] + fd.at[1] * dir[1], perp = Math.abs(fd.at[0] * dir[1] - fd.at[1] * dir[0]);
      if (s <= 0 || s >= rl) continue; const t = s / vh, h = hAt(t);
      if (h > 0 && h <= P.jump && perp <= R(fd, t)) { if (rnd() < fd.err * P.errK) { ev.res = 'E'; ev.txt = `平飛球通過 ${POSZ[fd.pos]}，${fd.n} 漏接 → 失誤（失誤值 ${fd.err}）`; ev.pick = { fd, pt: along(dir, s), t }; return ev; } ev.res = 'LO'; ev.txt = `平飛球通過 ${POSZ[fd.pos]} 時高 ${h.toFixed(1)} 公尺，${fd.n} 跳接 → 平飛接殺`; ev.pick = { fd, pt: along(dir, s), t }; return ev; }
    }
    const land = along(dir, Math.min(rl, wall(phi) - 0.5));
    if (rl < wall(phi)) {
      let best = null; for (const fd of F) { const d = dist(fd.at, land); if (d <= R(fd, tair) && (!best || d / R(fd, tair) < best.k)) best = { fd, k: d / R(fd, tair) }; }
      if (best && rnd() < Math.max(0, best.fd.err - (ev.type === 'PU' || rl < 40 ? 1 : 0)) * P.errK) { ev.res = 'E'; ev.txt = `${ev.type === 'PU' ? '內野飛球' : ev.type === 'LD' ? '平飛球' : '高飛球'}落點在 ${POSZ[best.fd.pos]} ${best.fd.n} 範圍內，但漏接 → 失誤（失誤值 ${best.fd.err}）`; ev.pick = { fd: best.fd, pt: land, t: tair }; return ev; }
      if (best) { const ifc = IF.includes(best.fd.pos); if (ev.type === 'PU' && !ifc) ev.type = 'FB'; ev.res = ifc && ev.type !== 'LD' ? 'PO' : ev.type === 'LD' ? 'LO' : 'FO'; ev.txt = `${ev.res === 'PO' ? '內野飛球' : ev.type === 'LD' ? '平飛球' : '高飛球'}滯空 ${tair.toFixed(1)} 秒，落點離 ${POSZ[best.fd.pos]} ${best.fd.n} ${dist(best.fd.at, land).toFixed(1)} 公尺（他的範圍 ${R(best.fd, tair).toFixed(1)}）→ 接殺`; ev.pick = { fd: best.fd, pt: land, t: tair }; return ev; }
    }
    const vr = v * Math.cos(th * DEG) * P.rollK, a = P.rollDec, s0 = Math.min(rl, wall(phi) - 0.5);
    const roll = dt => dt < vr / a ? vr * dt - a * dt * dt / 2 : vr * vr / (2 * a);
    if (s0 < 50) {   // 小飛球、平飛球落在內野或內外野交界沒人接：內野手比外野手先撿到，就撿起來傳壘
      let pk = null, of = Infinity;
      for (const fd of F) { const isOF = OF.includes(fd.pos); for (let u = tair; u < tair + 4; u += 0.05) { const q = along(dir, s0 + roll(u - tair)); if (dist(fd.at, q) <= R(fd, u, true)) { if (isOF) of = Math.min(of, u); else if (!pk || u < pk.t) pk = { fd, t: Math.max(u, P.react + (fd.ra || 0)), pt: q }; break; } } }
      if (pk && (s0 < 30 || pk.t <= of)) { ev.type = ev.type === 'PU' ? 'PU' : ev.type; ev.anim = { pos: t => along(dir, t <= tair ? s0 * t / tair : s0 + roll(t - tair)) }; ev.tline.kind = 'air'; return fieldAndThrow(ev, bat, pk.fd, pk.pt, pk.t, `小飛球落地（${s0.toFixed(0)} 公尺）沒人接到`); }
    }
    return chase(ev, bat, F, dir, t => t <= tair ? s0 * t / tair : Math.min(wall(phi) - 0.5, s0 + roll(t - tair)), tair, rl >= wall(phi) ? '打到全壘打牆彈回來' : `${ev.type === 'LD' ? '平飛球' : ev.type === 'PU' ? '小飛球' : '高飛球'}落地（${s0.toFixed(0)} 公尺）沒人接到`);
  }
  const PW = {}; function pWin(a, d) { const k = a + ',' + d; if (PW[k] == null) { let w = 0; for (let i = 1; i <= 100; i++) for (let j = 1; j <= 100; j++) if (i + a > j + d) w++; PW[k] = w / 1e4; } return PW[k]; }   // 跑壘擲骰：d100＋跑速 > d100＋肩膀（平手算守方）
  function triRun(ev) {   // 玩家選擇衝三壘：擲跑壘骰
    const x = d100(), y = d100(); ev.tri.roll = [x, y]; ev.tri.go = true;
    if (x + ev.tri.a > y + ev.tri.d) { ev.res = '3B'; ev.txt += `。衝三壘！跑壘骰 ${x}＋跑速 ${ev.tri.a}＝${x + ev.tri.a} 對 ${y}＋肩膀 ${ev.tri.d}＝${y + ev.tri.d} → 安全上壘，三壘安打！`; }
    else { ev.res = '2BX'; ev.txt += `。衝三壘！跑壘骰 ${x}＋跑速 ${ev.tri.a}＝${x + ev.tri.a} 對 ${y}＋肩膀 ${ev.tri.d}＝${y + ev.tri.d} → 被${ev.tri.rf}傳殺在三壘（記二壘安打＋出局）`; }
    settle(ev); return ev;
  }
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
  const st = { inn: null, infPol: 'none', sit: { outs: 0, r1: null, r3: null, r2: null, of: 'norm', inf: 'norm' }, tagPol: 'ai', dots: [], anim: 0, triPol: 'ai', team: '中信兄弟', bat: null, pit: null, swing: 'flat', last: null, log: [], sim: null, simSw: 'flat', simMode: 'pick', anim: 0 };
  st.bat = D.fielders.find(f => f.n === '陳傑憲') || D.fielders[0]; st.pit = D.pitchers.find(p => p.n === '徐若熙') || D.pitchers[0];
  const RES_N = { BF: '觸擊失敗', K: '三振', BB: '四壞', HBP: '觸身', '1B': '一壘安打', '2B': '二壘安打', '3B': '三壘安打', HR: '全壘打', GO: '滾地出局', FO: '高飛接殺', LO: '平飛接殺', PO: '內野飛球接殺', E: '失誤上壘', '2BX': '二壘安打（衝三壘出局）' };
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
    const TH = ev.thrs || (ev.thr ? [ev.thr] : []), act = TH.filter(h => t >= h.t0);
    if (!act.length) {
      const h = air && ev.hAt ? ev.hAt(tp) : 0;
      c.beginPath(); c.arc(gx, gy, 3.5, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill();
      drawBall(c, gx, gy - h * sc * 0.55, 4.5 + Math.min(13, h * 0.24), ev, tp);
    } else for (let k = 0; k < act.length; k++) {   // 傳球（雙殺會有兩段）
      const h = act[k], u = Math.min(1, (t - h.t0) / Math.max(0.05, h.t1 - h.t0)), [fx0, fy0] = P2(...h.from), [tx, ty] = P2(...(BASES[h.to] || [0, 0])), x = fx0 + (tx - fx0) * u, y = fy0 + (ty - fy0) * u;
      c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(x, y); c.strokeStyle = h.run ? '#38bdf8' : '#fb923c'; c.lineWidth = 2.6; c.stroke();
      if (k === act.length - 1) { c.beginPath(); c.arc(x, y, 4.2, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill(); }
    }
    // 跑者（打者＋壘上跑者）
    const path = [[0, 0], BASES['1B'], BASES['2B'], BASES['3B'], [0, 0]], posOf = leg => { const i = Math.min(3, Math.max(0, Math.floor(leg))), u = leg - i; return [path[i][0] + (path[i + 1][0] - path[i][0]) * u, path[i][1] + (path[i + 1][1] - path[i][1]) * u]; };
    const dot = (pp, col) => { const q = P2(...pp); c.beginPath(); c.arc(q[0], q[1], 5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.strokeStyle = '#063'; c.lineWidth = 1.2; c.stroke(); };
    if (ev.after) {
      for (const m of ev.after.mv) {
        const tt = m.stop != null ? Math.min(t, m.stop) : t, u = Math.max(0, Math.min(1, (tt - m.t0) / Math.max(0.05, m.t1 - m.t0))), leg = m.from + (m.to - m.from) * u;
        const isOutNow = m.out && (t >= m.t1 || (m.stop != null && t >= m.stop));
        if (m.to >= 4 && u >= 1 && !m.out) continue;   // 回到本壘得分就消失
        dot(posOf(leg), isOutNow ? '#fb7185' : m.from === 0 ? '#34d399' : '#a7f3d0');
      }
      for (const i of [1, 2, 3]) { const r = ev.sit && ev.sit['r' + i]; if (r && !ev.after.mv.some(m => m.from === i)) dot(path[i], '#a7f3d0'); }
    } else if (ev.sit) { for (const i of [1, 2, 3]) if (ev.sit['r' + i]) dot(path[i], '#a7f3d0'); }
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 13px system-ui'; c.textAlign = 'left'; c.fillText(`${t.toFixed(1)} 秒`, 10, 20);
    if (done) { c.font = '800 16px system-ui'; c.fillStyle = HIT_RES.includes(ev.res) && ev.res !== '2BX' ? '#fbbf24' : '#fb7185'; c.fillText(ev.after && ev.after.dp ? '雙殺打' : RES_N[ev.res], 10, 42); if (ev.after) { c.font = '700 13px system-ui'; c.fillStyle = ev.after.runs ? '#34d399' : '#e2e8f0'; c.fillText(ev.after.txt, 10, 62); } }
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
    const g = ev.tag, sg = x => (x >= 0 ? '+' : '−') + Math.abs(x), nm = g ? BN[g.ti] : '';
    const tagBox = g && !g.go ? `<div style="border:1px solid #6ee7b7;border-radius:10px;padding:8px;margin:8px 0"><b>🏃 ${BN[g.fi]}跑者 ${esc(g.rn)} 要${g.kind === 'tag' ? '回壘起跑' : '多跑一個壘'}衝${nm}嗎？</b>${g.tr ? '<span class="mute sm">（後面的跑者會跟著多跑一個壘）</span>' : ''}<br>
      <span class="sm">跑者：d100＋跑速 ${g.sp} ${sg(g.dm)}（${g.kind === 'tag' ? '接殺點' : '撿球點'}離${nm} ${g.dT.toFixed(0)} 公尺）${g.two ? ` ${sg(g.two)}（兩出局，擊球就起跑）` : ''}＝ d100${sg(g.a)}<br>守備：d100＋${POSZ[g.fdp]} ${esc(g.fdn)} 肩膀 ${g.ar} ${sg(g.pm)}（${g.cosv > 0.3 ? '往前衝，順勢傳' : g.cosv < -0.3 ? '退後撿球，要轉身' : '橫向移動'}）${g.stretch ? ` ${sg(g.stretch)}（勉強接到）` : ''} ＝ d100${sg(g.d)}<br>平手算出局，成功率 <b>${Math.round(g.p * 100)}%</b></span>
      <div class="row" style="margin-top:6px"><button class="go" data-a="tag" data-v="1">跑！</button><button data-a="tag" data-v="0">不跑</button></div></div>` : '';
    const aftBox = ev.after ? `<div style="border:1px solid #475569;border-radius:10px;padding:8px;margin:8px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="color:${ev.after.runs ? '#34d399' : 'inherit'}">結果：${esc(ev.after.txt)}</b>${ev.after.notes.filter(Boolean).map(n => `<span class="mute sm">${esc(n)}</span>`).join('')}<button class="sm" data-a="next" style="margin-left:auto">▶ 帶入下一個打席</button></div>` : '';
    const tag = ['1B', '2B', '3B', 'HR', 'BB', 'HBP', 'E'].includes(ev.res) ? 'ok' : 'bad';
    const ZN = { K: '三振', IF: '內野（角度往下）', OF: '外野（角度往上）', BB: '四壞', HBP: '觸身' };
    let h = `<h2 class="${tag}">${ev.after && ev.after.dp ? '雙殺打' : RES_N[ev.res]}</h2><p>${esc(ev.txt)}</p>${triBox}${tagBox}${aftBox}<table class="t"><tbody>
      <tr><td>① 投手骰</td><td><b>${ev.R0}</b>${ev.sh ? `（技巧−控球平移 ${ev.sh > 0 ? '+' : ''}${ev.sh}）` : ''} → ${ZN[ev.zone]}<br><span class="mute sm">投球表：三振 ${ev.tb4[0]}・內野 ${ev.tb4[1]}・外野 ${ev.tb4[2]}・四壞 ${ev.tb4[3]}</span></td></tr>`;
    if (ev.bunt && ev.D2) h += `<tr><td>② 觸擊骰</td><td><b>${ev.D2}</b>（${ev.up ? '單數→往上偏' : '偶數→往下偏'}）${ev.q >= 0 ? '+' : '−'} 技巧−球威修正 ${Math.abs(ev.q)} = ${ev.Q} → 偏 ${ev.dev.toFixed(1)}°</td></tr>
      <tr><td>仰角</td><td>${BUNT_N[ev.bunt.kind]}理想 ${ev.base}° ${ev.up ? '+' : '−'} ${ev.dev.toFixed(1)}° = <b>${ev.th.toFixed(1)}°</b> → ${ev.th > 10 ? '小飛球' : ev.th < -35 ? '砸地，停在捕手前' : ev.th > -5 ? '點太平，滾太快' : '好觸擊'}</td></tr>
      <tr><td>初速</td><td>${ev.kmh} km/h（固定）</td></tr><tr><td>方向</td><td>${ev.bunt.side === '1B' ? '一壘側' : '三壘側'} ${ev.phiDeg.toFixed(0)}°</td></tr>`;
    else if (ev.D2) h += `<tr><td>② 角度骰</td><td><b>${ev.D2}</b> ${ev.dc >= 0 ? '+' : '−'} 技巧差 ${Math.abs(ev.dc)}${P.aOff ? ` ${P.aOff > 0 ? '+' : '−'} ${Math.abs(P.aOff)}` : ''} = ${ev.A} → 偏離 ${ev.dev.toFixed(1)}°${ev.ov ? `，多出 ${ev.ov.toFixed(0)} 點加到力量骰` : ''}</td></tr>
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
      const e = pa(b, p, d, sw === 'ai' ? aiSwing(b) : sw, sit); if (i >= n - 150) dotOf(e); const tri0 = e.tri; if (tri0) S.triCh++;
      const tg = e.tag; decide(e);
      if (tg && tg.kind === 'tag') { S.tgCh++; S.tgD += tg.dT; if (!tg.no) { S.tgGo++; if (tg.safe) S.tgOK++; } }
      if (tri0 && tri0.roll) S.triGo++;
      S.PA++; S[e.res]++; if (e.ifh) S.IFH++; if (e.type) { S[e.type]++; S.ev += e.kmh; }
    }
    return S;
  }
  function runInn(n) {   // 完整半局：壘上跑者、出局數都照規則推進，電腦做所有選擇
    const S = { inn: 0, runs: 0, PA: 0, H: 0, HR: 0, BB: 0, K: 0, AB: 0, TB: 0, DP: 0, SF: 0, advT: 0, advOK: 0, advCh: 0, LOB: 0, sky: 0, dist: {} };
    const teams = Object.keys(D.teams), defs = teams.map(defense), Fs = D.fielders, Ps = D.pitchers;
    let lineup = [], li = 0;
    for (let k = 0; k < n; k++) {
      if (k % 9 === 0) { lineup = st.simMode === 'lg' ? Array.from({ length: 9 }, () => Fs[Math.floor(rnd() * Fs.length)]) : Array(9).fill(st.bat); li = 0; }
      const p = st.simMode === 'lg' ? Ps[Math.floor(rnd() * Ps.length)] : st.pit, d = st.simMode === 'lg' ? defs[Math.floor(rnd() * defs.length)] : st.def;
      let sit = { outs: 0, r1: null, r2: null, r3: null, of: 'norm', inf: 'norm' }, r = 0, guard = 0;
      while (sit.outs < 3 && guard++ < 40) {
        const b = lineup[li++ % 9]; sit.inf = st.infPol === 'ai' && sit.r3 && sit.outs < 2 ? 'in' : 'norm';
        const sw = st.simSw === 'ai' ? aiSwing(b) : st.simSw === 'mix' ? (rnd() < 0.5 ? 'sky' : 'flat') : st.simSw; if (sw === 'sky') S.sky++;
        const g0 = { r1: sit.r1, r2: sit.r2, r3: sit.r3 }, e = pa(b, p, d, sw, sit), tg = e.tag; decide(e);
        if (tg && tg.kind === 'adv') { S.advCh++; if (!tg.no) { S.advT++; if (tg.safe) S.advOK++; } }
        if (tg && tg.kind === 'tag' && tg.safe && tg.ti === 4) S.SF++;
        if (e.after.dp) S.DP++;
        S.PA++; if (['1B', '2B', '3B', 'HR', '2BX'].includes(e.res)) { S.H++; S.TB += { '1B': 1, '2B': 2, '2BX': 2, '3B': 3, HR: 4 }[e.res]; } if (e.res === 'HR') S.HR++; if (e.res === 'BB' || e.res === 'HBP') S.BB++; else S.AB++; if (e.res === 'K') S.K++;
        if (tg && tg.kind === 'tag' && tg.safe && tg.ti === 4) S.AB--;
        r += e.after.runs; const a = e.after; sit = { outs: a.outs, r1: a.b[1], r2: a.b[2], r3: a.b[3], of: 'norm', inf: 'norm' };
        if (sit.outs >= 3) S.LOB += [g0.r1, g0.r2, g0.r3].filter(Boolean).length && 0;
      }
      S.inn++; S.runs += r; S.dist[r] = (S.dist[r] || 0) + 1;
    }
    return S;
  }
  function innTable(S) {
    if (!S) return '';
    const g = S.inn / 9, f3 = x => x.toFixed(3).replace(/^0/, '');
    return `<table class="t"><tbody><tr><td>半局</td><td>${S.inn}</td><td>每隊每場（9 局）得分</td><td><b style="font-size:1.2em">${(S.runs / g).toFixed(2)}</b></td><td>打擊率</td><td>${f3(S.H / Math.max(1, S.AB))}</td><td>長打率</td><td>${f3(S.TB / Math.max(1, S.AB))}</td></tr>
      <tr><td>每場全壘打</td><td>${(S.HR / g).toFixed(2)}</td><td>每場雙殺</td><td>${(S.DP / g).toFixed(2)}</td><td>每場高飛犧牲打</td><td>${(S.SF / g).toFixed(2)}</td><td>每場打席</td><td>${(S.PA / g).toFixed(1)}</td></tr>
      <tr><td>安打多跑一個壘</td><td colspan="3">機會 ${S.advCh}・跑了 ${S.advT}（${S.advCh ? Math.round(S.advT * 100 / S.advCh) : 0}%）・成功 ${S.advOK}（${S.advT ? Math.round(S.advOK * 100 / S.advT) : 0}%）</td><td>強振比例</td><td>${Math.round(S.sky * 100 / S.PA)}%</td><td>半局 0 分</td><td>${Math.round((S.dist[0] || 0) * 100 / S.inn)}%</td></tr></tbody></table>
      <p class="mute sm">目標：維持熱鬧的打擊環境，每隊每場約 6～8 分。（2024 大聯盟約 4.4 分、雙殺 0.8、高飛犧牲打 0.25）</p>`;
  }
  function paramsHTML() {
    return PSPEC.map(([g, items]) => `<fieldset><legend>${g}</legend>${items.map(([k, l, lo, hi, stp]) => `<label class="prm"><span>${l}</span><input type="number" data-p="${k}" value="${P[k]}" min="${lo}" max="${hi}" step="${stp}"></label>`).join('')}</fieldset>`).join('');
  }
  function buntOpts() {
    const s = st.sit, o = [], any = s.r1 || s.r2 || s.r3;
    if ((s.outs || 0) < 2 && (s.r1 || s.r2) && !s.r3) o.push(['sac', '犧牲觸擊']);
    if ((s.outs || 0) < 2 && s.r3) o.push(['sq', '強迫取分']);
    if (!any) o.push(['drag', '偷點']);
    return o;
  }
  function buntCls(e) {
    if (e.res === 'BF') return '觸擊失敗（界外飛球）';
    if (e.res === 'BB' || e.res === 'HBP') return '保送／觸身';
    if (['PO', 'LO', 'FO'].includes(e.res)) return '點成小飛球被接殺';
    if (e.res === '1B' || e.res === 'E') return '安打／失誤上壘';
    if (e.after.dp) return '雙殺';
    if (e.after.mv.some(m => m.from > 0 && m.out)) return '前位跑者出局';
    return e.bunt.kind === 'drag' ? '打者出局' : '打者出局、跑者推進（成功）';
  }
  function buntSim(n) {
    const out = [];
    for (const [k, lab] of buntOpts()) for (const side of ['3B', '1B']) {
      const c = {}; let runs = 0;
      for (let i = 0; i < n; i++) { const e = decide(pa(st.bat, st.pit, st.def, 'flat', Object.assign({}, st.sit, { bunt: { kind: k, side } }))); const x = buntCls(e); c[x] = (c[x] || 0) + 1; runs += e.after.runs; }
      out.push({ lab: `${lab}・${side === '1B' ? '一壘側' : '三壘側'}`, c, n, runs });
    }
    return out;
  }
  function buntSimHTML() {
    if (!st.bsim) return '';
    return `<table class="t sm" style="margin-top:6px"><tbody>${st.bsim.map(r => `<tr><td><b>${r.lab}</b></td><td>${Object.entries(r.c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v * 100 / r.n)}%`).join('・')}${r.runs ? `・平均得分 ${(r.runs / r.n).toFixed(2)}` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  function render() {
    st.def = defense(st.team);
    const sel = (id, arr, cur, lab) => `<select id="${id}">${arr.map(x => `<option value="${esc(x.id)}" ${x.id === cur.id ? 'selected' : ''}>${esc(lab(x))}</option>`).join('')}</select>`;
    const byTm = (a, b) => a.tm.localeCompare(b.tm) || a.n.localeCompare(b.n);
    const rsel = k => `<select id="${k}"><option value="">（無人）</option>${D.fielders.slice().sort(byTm).map(f => `<option value="${esc(f.id)}" ${st.sit[k] && st.sit[k].id === f.id ? 'selected' : ''}>${esc(`${f.tm} ${f.n}（速 ${f.sp}）`)}</option>`).join('')}</select>`;
    $('#app').innerHTML = `
    <h1>🧪 物理擊球實驗室 <span class="mute sm">測試版・還沒接進正式比賽</span></h1>
    <p class="mute">三顆骰子：① 投手骰（投球表只分三振／內野／外野／四壞，內野＝角度往下、外野＝角度往上）② 角度骰（100 沒有偏離、0 偏 30°，加技巧−控球）③ 力量骰（決定初速，加力量−球威）。方向隨機、中間多兩邊少。野手防守圓隨時間擴張，受守備範圍、跑速、肩膀、失誤值影響。可以設定出局數、內野／外野守位、壘上跑者：高飛犧牲打和安打多跑一個壘由玩家選擇、擲跑壘骰（距離和接球姿勢修正）；滾地球雙殺、內野前進傳本壘用時間計算。按「帶入下一個打席」可以一直打下去。</p>
    <div class="card"><div class="row">
      <label>打者 ${sel('bat', D.fielders.slice().sort(byTm), st.bat, f => `${f.tm} ${f.n}（技 ${f.sk} 力 ${f.pw} 速 ${f.sp}）`)}</label>
      <label>投手 ${sel('pit', D.pitchers.slice().sort(byTm), st.pit, p => `${p.tm} ${p.n}（控 ${p.ctl} 威 ${p.vel}）`)}</label>
      <label>守備球隊 <select id="team">${Object.keys(D.teams).map(t => `<option ${t === st.team ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    </div>
    <p class="mute sm">守備：${Object.entries(st.def).map(([k, f]) => `${POSZ[k]} ${esc(f.n)}（範圍 ${f.hi - f.lo}・速 ${f.sp}・肩 ${f.ar}・失誤 ${errOf(f)}）`).join('、')}</p>
    <div class="row"><b>這個打席：</b><button class="${st.swing === 'flat' ? 'go' : ''}" data-a="sw" data-v="flat">➖ 平揮（基準 ${P.baseFlat}°）</button><button class="${st.swing === 'sky' ? 'go' : ''}" data-a="sw" data-v="sky">💥 強振（基準 ${P.baseSky}°、初速 +${P.pwEV}；三振較多、較容易打偏）</button>
      <button class="go big" data-a="roll">🎲 擲骰</button></div>
    <div class="row" style="margin-top:6px"><b>🏏 觸擊：</b>${buntOpts().map(([k, lab]) => `<button data-a="bunt" data-v="${k}:3B">${lab}・三壘側</button><button data-a="bunt" data-v="${k}:1B">${lab}・一壘側</button>`).join('') || '<span class="mute sm">兩出局不觸擊</span>'}<button class="sm" data-a="buntsim">📊 觸擊模擬（每種 2000 次）</button></div>${buntSimHTML()}
    <div class="row" style="margin-top:6px"><b>出局數：</b>${[0, 1, 2].map(o => `<button class="${st.sit.outs === o ? 'go' : ''}" data-a="outs" data-v="${o}">${o}</button>`).join('')}
      <b style="margin-left:8px">內野守位：</b>${['norm', 'in'].map(k => `<button class="${st.sit.inf === k ? 'go' : ''}" data-a="inf" data-v="${k}">${OFPOS[k]}</button>`).join('')}
      <b style="margin-left:8px">外野守位：</b>${['in', 'norm', 'back'].map(k => `<button class="${st.sit.of === k ? 'go' : ''}" data-a="of" data-v="${k}">${OFPOS[k]}</button>`).join('')}</div>
    <div class="row" style="margin-top:6px"><label>三壘 ${rsel('r3')}</label><label>二壘 ${rsel('r2')}</label><label>一壘 ${rsel('r1')}</label><button class="sm" data-a="clrb">清空壘包</button></div></div>
    <div class="grid2"><div>${field()}${side(st.last)}</div><div class="card">${detail(st.last)}</div></div>
    <div class="card"><h3>最近的打席</h3>${st.log.length ? `<table class="t"><tbody>${st.log.slice(0, 12).map(e => `<tr><td>${e.bunt ? '🏏' : e.swing === 'sky' ? '💥' : '➖'}</td><td>${esc(e.bat)}</td><td>${RES_N[e.res]}</td><td class="mute">${e.kmh ? `${e.kmh.toFixed(0)} km/h・${e.th.toFixed(0)}°・${TYPE_N[e.type]}` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="mute">還沒有。</p>'}</div>
    <div class="card"><h3>📊 大量模擬</h3><div class="row">
      <label>對象 <select id="simMode"><option value="pick" ${st.simMode === 'pick' ? 'selected' : ''}>上面選的打者 vs 投手 vs 守備</option><option value="lg" ${st.simMode === 'lg' ? 'selected' : ''}>全聯盟隨機（平均水準）</option></select></label>
      <label>揮法 <select id="simSw"><option value="flat" ${st.simSw === 'flat' ? 'selected' : ''}>全部平揮</option><option value="sky" ${st.simSw === 'sky' ? 'selected' : ''}>全部強振</option><option value="mix" ${st.simSw === 'mix' ? 'selected' : ''}>各一半</option><option value="ai" ${st.simSw === 'ai' ? 'selected' : ''}>電腦判斷（力量比技巧高 ${P.skyAI} 以上才強振）</option></select></label>
      <label>可以衝三壘時 <select id="triPol"><option value="ai" ${st.triPol === 'ai' ? 'selected' : ''}>電腦判斷（成功率 ${Math.round(P.triAI * 100)}% 以上才衝）</option><option value="all" ${st.triPol === 'all' ? 'selected' : ''}>一律衝</option><option value="none" ${st.triPol === 'none' ? 'selected' : ''}>一律不衝</option></select></label>
      <label>可以回壘起跑時 <select id="tagPol"><option value="ai" ${st.tagPol === 'ai' ? 'selected' : ''}>電腦判斷（${Math.round(P.tagAI * 100)}% 以上才跑）</option><option value="all" ${st.tagPol === 'all' ? 'selected' : ''}>一律跑</option><option value="none" ${st.tagPol === 'none' ? 'selected' : ''}>一律不跑</option></select></label><span class="mute sm">（打席模擬會用上面的出局數、守位、壘上跑者）</span></div>${simTable(st.sim)}
    <h3 style="margin-top:14px">⚾ 完整半局模擬（看每場得分）</h3><div class="row"><label>內野前進 <select id="infPol"><option value="none" ${st.infPol === 'none' ? 'selected' : ''}>不用</option><option value="ai" ${st.infPol === 'ai' ? 'selected' : ''}>三壘有人、未滿兩出局就前進</option></select></label><span class="mute sm">打者、揮法、跑壘選擇照上面的設定</span><button class="go" data-a="inn" data-v="3000">跑 3000 個半局</button></div>${innTable(st.inn)}<div><button class="go" data-a="sim" data-v="20000">跑 2 萬個打席</button></div></div>
    <div class="card"><h3>⚙️ 參數</h3><p class="mute sm">改了會馬上存起來，擲骰和模擬都用新的參數。</p><div class="params">${paramsHTML()}</div><button data-a="reset">恢復預設值</button></div>`;
    setTimeout(after, 0);
  }
  function after() { if (!document.getElementById) return; const cv = document.getElementById('fieldCv'); if (!cv) return; const ev = st.last; if (ev && !ev.shown) animate(ev); else drawField(cv, ev, ev ? tEnd(ev) : 0, true); }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v;
    if (a === 'sw') { st.swing = v; render(); }
    if (a === 'outs') { st.sit.outs = +v; render(); }
    if (a === 'inf') { st.sit.inf = v; render(); }
    if (a === 'bunt') { const [k, side] = v.split(':'), e2 = st.last; if (e2) dotOf(e2); st.last = pa(st.bat, st.pit, st.def, 'flat', Object.assign({}, st.sit, { bunt: { kind: k, side } })); st.log.unshift(st.last); render(); }
    if (a === 'buntsim') { b.disabled = true; b.textContent = '模擬中…'; setTimeout(() => { st.bsim = buntSim(2000); render(); }, 30); }
    if (a === 'clrb') { st.sit.r1 = st.sit.r2 = st.sit.r3 = null; st.bsim = null; render(); }
    if (a === 'next' && st.last && st.last.after) { const f = st.last.after; if (f.outs >= 3) Object.assign(st.sit, { outs: 0, r1: null, r2: null, r3: null }); else Object.assign(st.sit, { outs: f.outs, r1: f.b[1], r2: f.b[2], r3: f.b[3] }); render(); }
    if (a === 'inn') { b.disabled = true; b.textContent = '模擬中…'; setTimeout(() => { st.inn = runInn(+v); render(); }, 30); }
    if (a === 'of') { st.sit.of = v; ofMul = v === 'in' ? P.ofIn : v === 'back' ? P.ofBack : 1; render(); }
    if (a === 'tag' && st.last && st.last.tag && !st.last.tag.go) { if (v === '1') { tagRun(st.last); st.last.shown = false; } else { tagHold(st.last); st.last.shown = false; } render(); }
    if (a === 'roll') { const e2 = st.last; if (e2) dotOf(e2); st.last = pa(st.bat, st.pit, st.def, st.swing, st.sit); st.log.unshift(st.last); render(); }
    if (a === 'replay' && st.last) { st.last.shown = false; after(); }
    if (a === 'clrdots') { st.dots = []; after(); }
    if (a === 'tri' && st.last && st.last.tri && !st.last.tri.go) { if (v === '1') triRun(st.last); else { st.last.tri.go = true; st.last.txt += '。停在二壘。'; settle(st.last); } st.last.shown = false; render(); }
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
    else if (t.id === 'infPol') st.infPol = t.value;
    else if (t.id === 'r3' || t.id === 'r2' || t.id === 'r1') st.sit[t.id] = D.fielders.find(f => f.id === t.value) || null;
    else if (t.dataset.p) { const v = parseFloat(t.value); if (isFinite(v)) { P[t.dataset.p] = v; saveP(); } return; }
    else return;
    render();
  });
  window.YQLAB = { pa, tagRun, settle, decide, runInn: (n, mode, sw, infPol) => { st.simMode = mode || 'lg'; st.simSw = sw || 'flat'; st.infPol = infPol || 'none'; st.tagPol = 'ai'; st.triPol = 'ai'; return runInn(n); }, st, runSim: (n, mode, sw, sit, tagPol) => { st.simMode = mode || 'lg'; st.simSw = sw || 'flat'; if (sit) st.sit = sit; if (tagPol) st.tagPol = tagPol; return runSim(n); }, P: () => P, setP: o => Object.assign(P, o), defense, D };
  render();
})();
