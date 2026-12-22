/* 野球司令 比賽引擎：純邏輯，狀態全為 JSON（球員以 id 表示） */
(function (root) {
'use strict';
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SLOTS = POS.concat(['DH']);
const INF = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1, P: 1 };   // P：科學擲骰時投手也會處理球
const OFp = { LF: 1, CF: 1, RF: 1 };
const MID = { '2B': 1, SS: 1, CF: 1 };
const HIT_DIR = { '1B': 'RF', '2B': 'CF', SS: 'CF', '3B': 'LF' };
const POS_ZH = { P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', '3B': '三壘手', SS: '游擊手', LF: '左外野手', CF: '中外野手', RF: '右外野手', DH: '指定打擊' };
const DIR_ZH = { P: '投手前', C: '捕手前', '1B': '一壘方向', '2B': '二壘方向', '3B': '三壘方向', SS: '游擊方向', LF: '左外野', CF: '中外野', RF: '右外野' };
const LEVELS = [
  { name: '台灣大賽', off: -2 }, { name: '日本一', off: 0 }, { name: '世界大賽', off: 1 },
  { name: 'WBC', off: 2 }, { name: '宇宙大賽', off: 3 }];
const BASE_ZH = ['一壘', '二壘', '三壘', '本壘'];

let PL = {};
/* 野手投球：虛擬投手 'PP' + 野手 id（體力無限，平均型落點）。2026/12/11 起野手投球時是「平骰」：打者技巧、力量和投手控球、球威都不算（見 bat()） */
const PP_TB = {"K":[1,6],"C":[7,11],"1B":[12,23],"2B":[24,34],"3B":[35,44],"SS":[45,55],"LF":[56,67],"CF":[68,80],"RF":[81,94],"BB":[95,100]};
const PP_CV = -8, PP_GAP = 6, PP_BAT = 5;   // PP_BAT：野手投球時打者兩顆骰子各 +5
function mkPP(f, id) { return { id, kind: 'P', pp: f.id, n: f.n, tm: f.tm, st: 1, role: '野手', ty: '野手投球', sta: 9999, ctl: PP_CV, vel: PP_CV, tb: PP_TB, th: 'R', sc: 0 }; }
const isPP = id => typeof id === 'string' && id.startsWith('PP');
/* 頂級打者壓縮：技巧＋力量超過門檻的部分只保留一部分（只影響最上面的明星，一般球員不變） */
const CAP_PW = 28, CAP_SK = 34, CAP_T = CAP_PW;   // 力量超過 28、技巧超過 34 的部分打折
function starCap(f) {
  if (f.cap) return f; f.cap = 1;   // 只壓一次
  if (f.pw > CAP_PW) f.pw = Math.round(CAP_PW + (f.pw - CAP_PW) * 0.3);
  if (f.sk > CAP_SK) f.sk = Math.round(CAP_SK + (f.sk - CAP_SK) * 0.5);
  return f;
}
/* 2026/12/09 中線的球比較多：游擊、二壘的區塊約是一壘、三壘的 1.5 倍，中外野約是左右外野的 1.5 倍，捕手區很小（平均約 1 格）。
   每位投手的內野總格數、外野總格數不變（滾地／飛球型照舊），個人偏向也保留（比球員庫平均大的區塊換算後仍然比較大）。
   每個投手物件只換算一次（_ctr 做記號，存檔也會帶著） */
const CTR_IF = { C: 0, '1B': 1, '2B': 1.5, '3B': 1, SS: 1.5 }, CTR_OF = { LF: 1, CF: 1.5, RF: 1 };
function centerPool(list) {
  const ps = (list || []).filter(p => p && p.tb && p.tb.SS && !p._ctr); if (!ps.length) return;
  const sz = (p, z) => p.tb[z][1] - p.tb[z][0] + 1, avg = {};
  for (const z of POS) avg[z] = Math.max(0.5, ps.reduce((a, p) => a + sz(p, z), 0) / ps.length);
  const ifT = ['C', '1B', '2B', '3B', 'SS'].reduce((a, z) => a + avg[z], 0), ofT = avg.LF + avg.CF + avg.RF;
  const tgt = { C: 1 };   // 每個區塊的目標平均格數
  for (const z of ['1B', '2B', '3B', 'SS']) tgt[z] = (ifT - 1) * CTR_IF[z] / 5;
  for (const z of ['LF', 'CF', 'RF']) tgt[z] = ofT * CTR_OF[z] / 3.5;
  for (const p of ps) {
    const cnt = {};
    for (const grp of [['C', '1B', '2B', '3B', 'SS'], ['LF', 'CF', 'RF']]) {
      const tot = grp.reduce((a, z) => a + sz(p, z), 0), raw = {};
      for (const z of grp) raw[z] = sz(p, z) / avg[z] * tgt[z];
      const rs = grp.reduce((a, z) => a + raw[z], 0) || 1;
      for (const z of grp) { raw[z] = raw[z] / rs * tot; cnt[z] = Math.max(1, Math.floor(raw[z])); }
      const sum = () => grp.reduce((a, z) => a + cnt[z], 0);
      while (sum() < tot) { const z = grp.slice().sort((a, b) => (raw[b] - cnt[b]) - (raw[a] - cnt[a]))[0]; cnt[z]++; }
      while (sum() > tot) { const z = grp.filter(z => cnt[z] > 1).sort((a, b) => (cnt[b] - raw[b]) - (cnt[a] - raw[a]))[0]; cnt[z]--; }
    }
    let at = p.tb.C[0]; const nt = { K: p.tb.K.slice() };
    for (const z of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) { nt[z] = [at, at + cnt[z] - 1]; at += cnt[z]; }
    nt.BB = p.tb.BB.slice();
    p.tb = nt; p._ctr = 1;
  }
}
function init(data, libs) {
  centerPool(data.pitchers); for (const L of Object.values(libs || {})) centerPool(L.pitchers);
  PL = new Proxy({}, { get(t, k) { if (isPP(k) && !t[k] && t[k.slice(2)]) t[k] = mkPP(t[k.slice(2)], k); return t[k]; } });
  for (const f of data.fielders) PL[f.id] = starCap(Object.assign({ kind: 'F' }, f));
  for (const p of data.pitchers) PL[p.id] = padj(Object.assign({ kind: 'P' }, p));
  // 額外球員庫：全部先載入（存檔裡的球員才找得到），每場比賽再依玩家勾選決定球池
  for (const [k, L] of Object.entries(libs || {})) {
    for (const f of L.fielders) PL[f.id] = k === 'sg' ? Object.assign({ kind: 'F' }, f) : starCap(Object.assign({ kind: 'F' }, f));   // 三國球池本來就要打擊戰，不壓
    for (const p of L.pitchers) PL[p.id] = k === 'sg' ? Object.assign({ kind: 'P' }, p) : padj(Object.assign({ kind: 'P' }, p));
  }
}
/* 球員屬於哪個球員庫：看編號開頭。F/P＝2026 中職、H＝台灣名人堂、J＝日職明星、X＝MLB 明星、G＝三國武將 */
const LIBOF = { F: 'cpbl', P: 'cpbl', H: 'tw', J: 'jp', X: 'mlb', G: 'sg' };
const libOf = id => LIBOF[String(id)[0]] || 'cpbl';
const pl = id => PL[id];

/* ---------- 亂數（存在狀態裡，可重現） ---------- */
function rnd(s) {
  s.rng = (s.rng + 0x6D2B79F5) | 0; let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const d100 = s => 1 + Math.floor(rnd(s) * 100);
const pick = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];

const PW = {};
function pWin(att, dfn) {           // d100+att > d100+dfn（平手算守方）
  const k = dfn - att;
  if (PW[k] === undefined) {
    let c = 0;
    for (let x = 1; x <= 100; x++) { const need = x - k - 1; c += Math.max(0, Math.min(100, need)); }
    PW[k] = c / 10000;
  }
  return PW[k];
}

/* ---------- 守備 ---------- */
function fieldRange(f, pos) {
  let lo = f.lo, hi = f.hi;
  if (f.pos.includes(pos)) return [lo, hi];
  const hasIn = f.pos.some(p => INF[p] && p !== 'C'), hasOut = f.pos.some(p => OFp[p]);
  let d;
  if (pos === 'C' || f.pos.includes('C')) d = 20;
  else if ((OFp[pos] && hasOut) || (INF[pos] && hasIn)) d = 10;
  else d = 20;
  let lo2 = lo + d, hi2 = hi - d;
  if (hi2 - lo2 + 1 < 40) { const m = (lo + hi) / 2; lo2 = Math.round(m - 19.5); hi2 = Math.round(m + 19.5); }
  return [lo2, hi2];
}

/* ---------- 失誤（2026/12/11） ----------
   失誤值 1–6＝本來會出局的球，處理失敗（失誤）的百分比。守備範圍＝跑不跑得到球；失誤＝跑到了能不能處理乾淨。
   球員庫沒有寫失誤值的球員，依主守位給基準（三壘 4.5、游擊 4、二壘 3、一壘 1.5、外野 2、捕手 2），守備範圍大的少一點、小的多一點，
   再依球員編號固定加一點起伏（同一位球員每次算出來都一樣），四捨五入到 1–6。季賽訓練、老化會直接寫進 p.er。 */
const ER_BASE = { C: 2, '1B': 1.5, '2B': 3, '3B': 4.5, SS: 4, LF: 2, CF: 2, RF: 2 };
function idNoise(id) { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000 - 0.5; }   // −0.5～+0.5，固定
function erOf(p) {
  if (!p || p.kind === 'P') return null;
  if (p.er != null) return p.er;
  const pos0 = (p.pos && p.pos[0]) || 'LF', base = ER_BASE[pos0] != null ? ER_BASE[pos0] : 3;
  const dv = ((p.hi - p.lo) - (INF[pos0] && pos0 !== 'C' ? 64 : 59)) / 6;   // 守備範圍比一般大幾級（同季賽評價的算法）
  const v = base - Math.max(-1, Math.min(1, (dv || 0) * 0.4)) + idNoise(p.id) * 1.2;
  return Math.max(1, Math.min(6, Math.round(v)));
}
/* 比賽中的失誤值：不熟的守位 +1、帶傷 +1（季賽手感已經改在 p.er 上）；界外飛球、內野小飛球比較好接 −1（可以到 0） */
function errVal(s, f, pos, easy) {
  let v = erOf(f) + (f.pos.includes(pos) ? 0 : 1) + (!isHurt(s, f.id) ? 0 : pvpHurt(s) ? erOf(f) : 1);   // PVP 帶傷失誤值加倍
  v = Math.min(8, v);
  return easy ? Math.max(0, v - 1) : Math.max(1, v);
}
const ern = x => (x && x.er != null ? x.er : (x && x.r) || 0);   // 自責分：舊紀錄沒有自責分就當全部自責

/* ---------- 建立比賽 ---------- */
function newGame(opt) {
  const n = opt.mode === 'three' ? 3 : 2;
  const human = opt.mode === 'cpu' ? [true, false] : opt.mode === 'three' ? (opt.humans || [true, false, false]) : [true, true];
  const arr = f => Array.from({ length: n }, f);
  SPK = opt.spk || 1;
  const s = {
    v: 3, n, mode: opt.mode, level: opt.level || 0, rng: opt.seed || (Date.now() | 0), spk: opt.spk || 1,
    names: opt.names, human,
    phase: 'coin', coin: null, away: 0, order: arr((_, i) => i), active: arr((_, i) => i), half: 0, cur: { off: 0, def: 1 },
    libs: opt.libs && opt.libs.length ? opt.libs : ['cpbl'],
    pool: Object.keys(PL).filter(id => id[0] !== 'S' && !isPP(id) && (opt.libs && opt.libs.length ? opt.libs : ['cpbl']).includes(libOf(id))), teams: arr(() => mkTeam()), draft: null,
    inning: 1, top: true, outs: 0, bases: [null, null, null], score: arr(() => 0), line: arr(() => []),
    pending: null, ctx: null, ev: [], evn: 0, stole: false, halfRuns: 0,
    box: { bat: arr(() => ({})), pit: arr(() => ({})), fld: arr(() => ({})) }, notes: [], result: null, started: Date.now(), pa: 0, revLeft: arr(() => 2)
  };
  if (opt.quick) s.quick = opt.quick.map(q => Object.assign({ f: q.f.filter(id => PL[id]), p: q.p.filter(id => PL[id]) }, q.lu ? { lu: q.lu } : {}));   // 快速比賽：兩隊名單已經組好，不選秀
  return s;
}
const TEAMS = s => Array.from({ length: s.n }, (_, i) => i);
function mkTeam() { return { money: 0, order: [], field: {}, bench: [], pen: [], usedP: [], pitcher: null, bf: 0, li: 0, removed: [], picks: [] }; }

function emit(s, e) { e.n = ++s.evn; s.ev.push(e); if (s.ev.length > 400) s.ev.splice(0, s.ev.length - 400); }
function say(s, text, cls) { emit(s, { k: 'info', text, cls: cls || '' }); }

/* ---------- 開場擲骰 ---------- */
/* 各隊擲骰，點數大的先挑打擊順序（0＝上／先攻、1＝中、最後＝下／後攻） */
function coinRoll(s) {
  let rolls;
  do { rolls = TEAMS(s).map(() => d100(s)); } while (new Set(rolls).size !== s.n);
  const rank = TEAMS(s).sort((a, b) => rolls[b] - rolls[a]);
  s.coin = { rolls, rank, winner: rank[0], slots: Array(s.n).fill(null), k: 0 };
  s.pending = { type: 'coin', team: rank[0], free: TEAMS(s) };
  return s.coin;
}
function coinChoose(s, choice) {
  const c = s.coin;
  let slot = choice === 'top' ? 0 : choice === 'bottom' ? s.n - 1 : +choice;
  if (c.slots[slot] != null) slot = c.slots.findIndex(x => x == null);
  c.slots[slot] = c.rank[c.k]; c.k++;
  const free = c.slots.map((x, i) => x == null ? i : null).filter(x => x != null);
  if (free.length > 1) { s.pending = { type: 'coin', team: c.rank[c.k], free }; return; }
  if (free.length === 1) c.slots[free[0]] = c.rank[c.k];
  s.order = c.slots.slice(); s.away = s.order[0]; s.active = s.order.slice();
  s.pending = null;
  if (s.quick) return quickStart(s);
  startDraft(s, 'open');
}
/* 快速比賽：照組好的名單自動排先發九人和先發投手，其餘野手坐板凳、投手進牛棚，直接開打 */
function quickStart(s) {
  for (const t of TEAMS(s)) {
    const T = s.teams[t], q = s.quick[t];
    if (q.lu) {   // 已經排好的先發九人、打序、先發投手（快速比賽用新球員庫時由季賽程式依綜合評價排好）
      T.field = Object.assign({}, q.lu.field); T.order = q.lu.order.slice(); T.pitcher = q.lu.sp; T.usedP = [q.lu.sp]; T.bf = 0;
      T.pen = q.p.filter(id => id !== q.lu.sp);
    } else { T.bench = q.f.slice(); T.pen = q.p.slice(); autoLineup(s, t); }
    const on = new Set(SLOTS.map(k => T.field[k])); T.bench = q.f.filter(id => !on.has(id));
  }
  say(s, '快速比賽：兩隊名單已經排好，直接開打！', 'half');
  s.ready = s.human.map(() => true); startPlay(s);
}

/* ---------- 選秀 ---------- */
/* 選秀順序：兩隊照打擊順序（先攻先選）。三人對戰每次選秀換下一隊先選：開場上→中→下，第 3 局前中→下→上，第 5 局前下→上→中…… */
function draftOrder(s) {
  const A = s.order.filter(t => s.active.includes(t));
  if (s.n !== 3) return A;
  const k = (s.draftNo || 0) % A.length;
  return A.slice(k).concat(A.slice(0, k));
}
function moneyFor(s, t, base) {
  if (s.mode === 'cpu' && t === 1) return base + LEVELS[s.level].off;
  return base;
}
function startDraft(s, kind) {
  const open = kind === 'open';
  const maxStar = open ? 2 : (s.inning === 3 ? 4 : 6);   // 第 5 局起全星級開放（額外球員庫有 6 星）
  const base = open ? 15 : 10;
  s.draft = {
    kind, maxStar, label: open ? '開場選秀' : `第 ${s.inning} 局前選秀`,
    money: TEAMS(s).map(t => moneyFor(s, t, base) + (open ? 0 : Math.max(0, s.teams[t].money || 0))), ord: draftOrder(s), slot: 0,   // 上次沒用完的錢累積到這次
    done: TEAMS(s).map(t => !s.active.includes(t)), needB: TEAMS(s).map(() => open ? 9 : 0), needP: TEAMS(s).map(() => open ? 3 : 0), log: []
  };
  s.draft.first = s.draft.ord[0]; s.draftNo = (s.draftNo || 0) + 1;
  for (const t of TEAMS(s)) s.teams[t].money = s.draft.money[t];
  if (open) { s.draft.offerSize = offerSize(s.n); s.draft.offer = openOffer(s); }
  s.phase = 'draft';
  advanceDraftTurn(s, true);
}
/* 開場名單：野手 24 人（2 星 6、1 星 18）、投手 9 人（2 星 3、1 星 6）。
   1 星野手 18 人＝兩隊野手需求、1 星投手 6 人＝兩隊投手需求，所以不管怎麼選，錢都夠補齊。
   每場隨機讓 1–3 個守位只有一個人會守（搶走就沒了），但每個守位至少有一人。 */
const OFFER = { F2: 6, F1: 18, P2: 3, P1: 6 };
// 三隊：野手 36（2 星 9、1 星 27）、投手 13（2 星 4、1 星 9）；1 星人數＝三隊總需求
const offerSize = n => n === 3 ? { F2: 9, F1: 27, P2: 4, P1: 9 } : OFFER;
function sample(s, arr, n) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
function openOffer(s) {
  const OFFER = offerSize(s.n);
  const by = (k, st) => s.pool.filter(id => PL[id].kind === k && PL[id].st === st);
  const target = 1 + Math.floor(rnd(s) * 3);
  let best = null;
  for (let tries = 0; tries < 600; tries++) {
    const F = sample(s, by('F', 2), OFFER.F2).concat(sample(s, by('F', 1), OFFER.F1));
    const cnt = POS.map(p => F.filter(id => PL[id].pos.includes(p)).length);
    if (cnt.some(c => c === 0)) continue;
    const ones = cnt.filter(c => c === 1).length, gap = Math.abs(ones - target);
    if (!best || gap < best[0]) best = [gap, F];
    if (gap === 0) break;
  }
  const P = sample(s, by('P', 2), OFFER.P2).concat(sample(s, by('P', 1), OFFER.P1));
  return best[1].concat(P);
}
function snakeTeam(d, k) { const n = d.ord.length, r = Math.floor(k / n), i = k % n; return d.ord[r % 2 ? n - 1 - i : i]; }
function canAffordAny(s, t) {
  const d = s.draft;
  return s.pool.some(id => validPick(s, t, id));
}
function validPick(s, t, id) {
  const d = s.draft, p = PL[id];
  if (!s.pool.includes(id) || p.st > d.maxStar) return false;
  if (d.offer && !d.offer.includes(id)) return false;
  const m = s.teams[t].money;
  if (d.kind === 'open') {
    const left = d.needB[t] + d.needP[t];
    if (p.kind === 'P' && d.needP[t] <= 0) return false;
    if (p.kind === 'F' && d.needB[t] <= 0) return false;
    return p.st <= m - (left - 1);
  }
  return p.st <= m;
}
function advanceDraftTurn(s, initial) {
  const d = s.draft;
  for (const t of TEAMS(s)) {
    if (!s.active.includes(t)) { d.done[t] = true; continue; }
    if (d.kind === 'open') d.done[t] = d.needB[t] + d.needP[t] === 0;
    else if (!d.done[t] && !canAffordAny(s, t)) d.done[t] = true;
  }
  if (d.done.every(Boolean)) { finishDraft(s); return; }
  if (!initial) d.slot++;
  for (let i = 0; i < 12; i++) {
    const t = snakeTeam(d, d.slot);
    if (!d.done[t]) { s.pending = { type: 'draft', team: t }; return; }
    d.slot++;
  }
}
function draftPick(s, t, id) {
  const d = s.draft;
  if (!s.pending || s.pending.type !== 'draft' || s.pending.team !== t || !validPick(s, t, id)) return false;
  const p = PL[id], T = s.teams[t];
  s.pool.splice(s.pool.indexOf(id), 1);
  T.money -= p.st; T.picks.push(id); d.log.push({ t, id });
  if (d.kind === 'open') {
    if (p.kind === 'P') { d.needP[t]--; T.pen.push(id); } else { d.needB[t]--; T.bench.push(id); }
  } else {
    if (p.kind === 'P') T.pen.push(id); else T.bench.push(id);
    if (!s.human[t] && p.kind === 'F') cpuPlaceNewBatter(s, t, id);
  }
  advanceDraftTurn(s);
  return true;
}
function draftPass(s, t) {
  const d = s.draft;
  if (d.kind === 'open' || !s.pending || s.pending.team !== t) return false;
  d.done[t] = true; advanceDraftTurn(s); return true;
}
function finishDraft(s) {
  const d = s.draft; s.pending = null;
  if (d.kind === 'open') {
    for (const t of TEAMS(s)) autoLineup(s, t);
    s.phase = 'lineup'; s.ready = s.human.map(h => !h);
    if (s.ready.every(Boolean)) startPlay(s);
  } else {
    s.phase = 'play'; startHalf(s);
  }
}

/* 依守位自動排陣（開場用） */
function autoLineup(s, t) {
  const T = s.teams[t];
  const bats = T.bench.slice(); T.bench = [];
  const field = {}; const used = new Set();
  const order = ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B'];
  for (const pos of order) {
    const cand = bats.filter(id => !used.has(id) && PL[id].pos.includes(pos));
    if (cand.length) {
      cand.sort((a, b) => (PL[b].hi - PL[b].lo) - (PL[a].hi - PL[a].lo) + (PL[b].pos.length === 1) - (PL[a].pos.length === 1));
      field[pos] = cand[0]; used.add(cand[0]);
    }
  }
  for (const pos of order) {
    if (field[pos]) continue;
    const cand = bats.filter(id => !used.has(id));
    cand.sort((a, b) => (fieldRange(PL[b], pos)[1] - fieldRange(PL[b], pos)[0]) - (fieldRange(PL[a], pos)[1] - fieldRange(PL[a], pos)[0]));
    field[pos] = cand[0]; used.add(cand[0]);
  }
  field.DH = bats.find(id => !used.has(id));
  T.field = field;
  T.order = battingOrder(SLOTS.map(k => field[k]));
  T.pen.sort((a, b) => PL[b].sc - PL[a].sc);
  // 先發：體力最高的人
  const sp = T.pen.slice().sort((a, b) => PL[b].sta - PL[a].sta || PL[b].sc - PL[a].sc)[0];
  T.pen.splice(T.pen.indexOf(sp), 1); T.pitcher = sp; T.usedP = [sp]; T.bf = 0;
}
/* 跑速刻度：新球員庫（中職 2026 Excel、夢幻聯盟）的跑速比舊資料大好幾倍，電腦判斷時先換算回來。
   每場比賽記在 s.spk（新開、讀檔時用 useGame 套用）；舊資料 = 1 */
let SPK = 1;
function useGame(s) { SPK = (s && s.spk) || 1; }
function batVal(p) { return p.sk * 1.2 + p.pw + p.sp / SPK * 0.3; }
function battingOrder(ids) {
  const s = ids.slice().sort((a, b) => batVal(PL[b]) - batVal(PL[a]));
  const lead = s.slice(0, 5).sort((a, b) => (PL[b].sp + PL[b].sk) - (PL[a].sp + PL[a].sk))[0];
  const rest = s.filter(x => x !== lead);
  return [lead, rest[1], rest[0], rest[2], rest[3], rest[4], rest[5], rest[6], rest[7]];
}
function setLineup(s, t, order, field) {   // 玩家調整後送出
  const ids = new Set(SLOTS.map(k => field[k]));
  if (ids.size !== 9 || order.length !== 9 || !order.every(id => ids.has(id))) return false;
  s.teams[t].order = order.slice(); s.teams[t].field = Object.assign({}, field);
  return true;
}
function setStarter(s, t, pid) {
  const T = s.teams[t];
  if (!T.pen.includes(pid)) return false;
  T.pen.push(T.pitcher); T.pen.splice(T.pen.indexOf(pid), 1); T.pitcher = pid; T.usedP = [pid];
  return true;
}
function lineupReady(s, t) { s.ready[t] = true; if (s.ready.every(Boolean)) startPlay(s); }
function startPlay(s) {
  s.phase = 'play'; s.inning = 1; s.half = 0;
  for (const t of TEAMS(s)) { const T = s.teams[t]; T.order.forEach(id => boxB(s, t, id)); boxP(s, t, T.pitcher); }
  startHalf(s);
}

/* ---------- 計分表 ---------- */
function boxB(s, t, id) { return s.box.bat[t][id] || (s.box.bat[t][id] = { ab: 0, h: 0, d: 0, hr: 0, bb: 0, k: 0, r: 0, rbi: 0, sb: 0, cs: 0, sh: 0, sf: 0 }); }
/* 守備紀錄：每位守備員在各守位的 [機會, 接殺／刺殺, 對決勝（助殺／阻殺）, 對決次數] */
function boxF(s, t, id, pos) {
  const B = s.box.fld || (s.box.fld = s.teams.map(() => ({}))), X = B[t][id] || (B[t][id] = {});
  return X[pos] || (X[pos] = [0, 0, 0, 0]);
}
function boxP(s, t, id) { return s.box.pit[t][id] || (s.box.pit[t][id] = { outs: 0, bf: 0, h: 0, r: 0, er: 0, bb: 0, k: 0, hr: 0 }); }
/* 責任投手：換投時，壘上還沒記錄的跑者都算剛下場投手的責任（之後回來得分記在他身上） */
function pinResp(s, t) { if (t !== defT(s)) return; const R = s.resp || (s.resp = {}), cur = s.teams[t].pitcher; for (const r of s.bases) if (r && R[r] == null) R[r] = cur; }

/* ---------- 半局 ---------- */
/* 每局的半局表：[進攻, 防守]。兩隊：上、下。三隊：上、中、下，奇數局 A→B→C→A 守，偶數局反過來，
   所以每隊每局守一次，進攻時輪流遇到另外兩隊。延長賽只剩同分的隊伍。 */
function halves(s) {
  const A = s.order.filter(t => s.active.includes(t));
  if (A.length === 2) return [[A[0], A[1]], [A[1], A[0]]];
  return s.inning % 2 ? [[A[0], A[1]], [A[1], A[2]], [A[2], A[0]]] : [[A[0], A[2]], [A[1], A[0]], [A[2], A[1]]];
}
function halfName(s, h, len) { len = len || halves(s).length; h = h == null ? s.half : h; return len === 2 ? ['上', '下'][h] : ['上', '中', '下'][h]; }
const offT = s => s.cur.off;
const defT = s => s.cur.def;
function startHalf(s) {
  s.outs = 0; s.bases = [null, null, null]; s.halfRuns = 0; s.stole = false; s.eo = 0; s.ue = {}; s.resp = {};
  const H = halves(s); s.cur = { off: H[s.half][0], def: H[s.half][1] }; s.top = s.half === 0;
  const o = offT(s);
  if (s.line[o][s.inning - 1] == null) s.line[o][s.inning - 1] = 0;
  s.hs = { pa: s.pa, onb: onBase(s, o) };
  s.teams[defT(s)].align = { of: 'n', inf: false };
  emit(s, { k: 'half', inning: s.inning, top: s.top, off: o, def: defT(s), hn: halfName(s), text: `${s.inning} 局${halfName(s)}，${s.names[o]}進攻、${s.names[defT(s)]}防守` });
  if (s.inning >= 10 && !(s.season && s.season.noGhost)) {   // MLB 季後賽沒有突破僵局
    const T = s.teams[o]; const r = T.order[(T.li + 8) % 9];
    if (s.season && s.season.p12 && !s.season.p12.ghost1) { const r1 = T.order[(T.li + 7) % 9]; s.bases[0] = r1; s.bases[1] = r; say(s, `突破僵局：${PL[r1].n} 站上一壘、${PL[r].n} 站上二壘`); }   // 世界 12 強：一二壘有人
    else { s.bases[1] = r; say(s, `突破僵局：${PL[r].n} 站上二壘`); }
  }
  prePA(s);
}
function ibb(s) {   // 故意四壞
  const P = s.pending; if (!P || P.type !== 'offense' || s.result) return false;
  s.pending = null; s.stole = false;
  const d = defT(s), o = offT(s), D = s.teams[d], O = s.teams[o], bt = curBatter(s); O.li++; s.lastPA = { t: o, li: O.li, bt };
  warmTick(s); const px = boxP(s, d, D.pitcher); px.bf++; px.bb++; px.ibb = (px.ibb || 0) + 1; boxB(s, o, bt).bb++; s.pa++;   // 故意四壞不算體力
  say(s, `${PL[D.pitcher].n} 故意四壞，保送 ${PL[bt].n}`);
  forceAdvance(s, bt, bt);
  after(s); return true;
}
function cpuAlign(s, d) {
  const A = align(s, d), b = s.bases, o = offT(s), late = s.inning >= 7, diff = s.score[d] - s.score[o];
  const close = Math.abs(diff) <= 2, before = A.of + A.inf;
  A.inf = !!(late && close && b[2] && s.outs < 2);
  A.of = late && close && (b[1] || b[2]) ? 'in' : s.inning >= 9 && diff >= 1 && diff <= 3 && !b[1] && !b[2] ? 'back' : 'n';
  if (A.of + A.inf !== before) emit(s, { k: 'info', text: `${s.names[d]} 守備站位：外野${{ n: '正常', in: '趨前', back: '後退' }[A.of]}${A.inf ? '、內野趨前' : ''}`, cls: '' });
}
function cpuIBB(s) {
  const b = s.bases, d = defT(s), o = offT(s);
  if (b[0] || !(b[1] || b[2]) || s.inning < 7 || !closeGame(s)) return false;
  const T = s.teams[o], bt = PL[curBatter(s)], nx = PL[T.order[(T.li + 1) % 9]];
  return bt.sk + bt.pw >= 60 && nx.sk + nx.pw <= bt.sk + bt.pw - 20;
}
function prePA(s) {
  if (s.result) return;
  if (s.injOut && s.injOut.length && injurySubs(s)) return;   // 玩家要自己選替補，先停在這裡
  if (s.pInj && s.pInj.length) {   // 受傷的投手立刻換下（雙方都自動換牛棚最好的人）
    const wait = [];
    for (const x of s.pInj.splice(0)) { const T = s.teams[x.t]; if (T.pitcher !== x.id) continue; if (x.t !== defT(s)) { wait.push(x); continue; }
      if (T.pen.length) { const sp = (s.season && s.season.spPen) || [], rp = T.pen.filter(id => !sp.includes(id)); changePitcher(s, x.t, (rp.length ? rp : T.pen).slice().sort((a, b) => PL[b].sc - PL[a].sc)[0], true); }
      else { const f = T.bench.filter(id => PL[id].kind === 'F').sort((a, b) => PL[a].sc - PL[b].sc)[0]; if (!(f && posPitch(s, x.t, f, true))) { /* 牛棚沒人：緊急讓野手上去投（不受落後 6 分限制） */ markHurt(s, x.id); say(s, `牛棚沒人了，${PL[x.id].n} 只好帶傷繼續投（控球、球威 −${HURT_P}）`, 'bad'); } } }
    s.pInj = wait;
  }
  const d = defT(s), o = offT(s), D = s.teams[d];
  const bfMax = s.season && s.season.p12 && s.season.p12.bfMax, bx = bfMax && s.box.pit[d][D.pitcher];
  if (bx && bx.bf >= bfMax && D.pen.length && !isPP(D.pitcher)) {   // WBC 用球數上限（換算成人次）：投完正在對決的打者後一定要換投
    const sp = (s.season && s.season.spPen) || [], rp = D.pen.filter(id => !sp.includes(id)), cand = (rp.length ? rp : D.pen).slice().sort((a, b) => PL[b].sc - PL[a].sc).concat(D.pen.filter(id => !rp.includes(id) && rp.length));
    say(s, `${PL[D.pitcher].n} 面對 ${bx.bf} 人次，達到用球數上限（${bfMax} 人次），一定要換投`);
    if (s.human[d]) {   // 玩家的球隊：自己選要換誰（2026/12/19）
      s.pending = { type: 'bfsub', team: d, out: PL[D.pitcher].n, lim: bfMax, options: cand.map((id, i) => { const q = PL[id]; return { a: id, label: q.n + (i === 0 ? '（建議）' : ''), sub: `${sp.includes(id) ? '先發・' : ''}控球 ${q.ctl} 球威 ${q.vel} 體力 ${q.sta}` }; }) };
      return;
    }
    changePitcher(s, d, cand[0], true);
  }
  if (!s.human[d] && hellOn(s, d, 'ds')) hellDefSub(s, d);
  if (!s.human[d]) cpuCloser(s, d);
  if (!s.human[d]) cpuPitching(s, d);
  if (alignOK(s)) { const A = align(s, d); if (A.inf && !(s.bases[2] && s.outs < 2)) A.inf = false; if (!s.human[d]) cpuAlign(s, d); }
  if (!s.human[d] && cpuIBB(s)) { s.pending = { type: 'offense', team: o, options: [] }; ibb(s); return; }
  s.focusArm = !s.human[d] && cpuFocus(s, d) ? d : null;   // 專注投球只對這一位打者
  s.ecoArm = !s.human[d] && !s.focusArm && cpuEco(s, d) ? d : null;   // 省力投球也只對這一位打者
  if (!s.human[d]) cpuBullpen(s, d);
  if (!s.human[o]) cpuPinchRun(s, o);
  if (!s.human[o] && hellOn(s, o, 'ph')) hellPinchHit(s, o);
  s.pending = { type: 'offense', team: o, options: offenseOptions(s) };
}
function offenseOptions(s) {
  const b = s.bases, ops = [{ a: 'bat', label: '打擊' }, { a: 'power', label: '強振', sub: `技巧 −${POW_SK}、力量 +${POW_PW}・四壞球算三振` }], c = arm(s, 'C');
  if (!isPP(s.teams[defT(s)].pitcher)) ops.push({ a: 'grind', label: '干擾投手', sub: '技巧 −10、力量 −10・投手這位打者扣 6 點體力、省力投球無效' });   // 季賽：干擾投手體力
  if (!s.stole) {
    if (b[0] && !b[1]) ops.push({ a: 'steal2', label: '盜二壘', p: pWin(spd(s, b[0]), c) });
    if (b[0] && !b[1] && b[2]) ops.push({ a: 'dsteal', label: '雙盜壘', p: null });
    if (b[1] && !b[2]) ops.push({ a: 'steal3', label: '盜三壘', p: pWin(spd(s, b[1]), c + 10) });
    if (b[0] && !b[1]) ops.push({ a: 'hitrun', label: '打帶跑', sub: `技巧 −${HNR_SK}、力量 −${HNR_PW}・不會被雙殺、安打時跑者多跑一個壘包・三振或外野接殺時跑者有風險` });
  }
  const dirs = (a, lab, pf) => {   // 觸擊、強迫取分、偷點：自動點向成功率最高的方向（同分時依一壘、捕手前、三壘的順序）
    if (s.sci) {   // 科學擲骰：選一壘側或三壘側，觸擊骰決定角度（技巧−球威修正）
      const B0 = PL[curBatter(s)], P0 = PL[s.teams[defT(s)].pitcher], q = Math.round((B0.sk - P0.vel) * ((sciGet() && sciGet().P.buntSk) || 2));
      for (const [side, sl] of [['3B', '三壘側'], ['1B', '一壘側']]) ops.push({ a: a + ':' + side, label: `${lab}・${sl}`, sub: `觸擊骰 ${q >= 0 ? '+' : '−'}${Math.abs(q)}（技巧 ${B0.sk} − 球威 ${P0.vel}）`, pai: 0.5 + Math.max(-0.3, Math.min(0.3, q / 100)) + (side === '1B' ? 0.01 : 0), bunt: a });   // pai：只給電腦挑方向用，畫面不顯示
      return;
    }
    const all = BUNT_DIR.map(([pos, dl]) => { const f = fielder(s, pos), [lo, hi] = rangeAt(s, f, pos), pin = (hi - lo + 1) / 100; return { pos, dl, f, lo, hi, p: pf(pin, f) }; });
    const B = all.reduce((x, y) => (y.p > x.p + 1e-9 ? y : x));
    ops.push({ a: a + ':' + B.pos, label: lab, sub: `點向${B.dl}・${POS_ZH[B.pos]} ${B.f.n}（範圍 ${B.lo}–${B.hi}）`, p: B.p, bunt: a });
  };
  if ((b[0] || b[1]) && !b[2] && s.outs < 2) dirs('bunt', '犧牲觸擊', pin => 1 - pin);
  if (b[2] && s.outs < 2) dirs('squeeze', '強迫取分', pin => 1 - pin);
  if (!b[0] && !b[1] && !b[2]) { const sp = spd(s, curBatter(s)); dirs('bunthit', '偷點', (pin, f) => pin * pWin(sp, armOf(s, f) + 30) + (1 - pin) * pWin(sp, armOf(s, f))); }
  return ops;
}
const BUNT_DIR = [['1B', '一壘方向'], ['C', '捕手前'], ['3B', '三壘方向']];
function align(s, t) { const T = s.teams[t == null ? defT(s) : t]; return T.align || (T.align = { of: 'n', inf: false }); }
function alignOK(s) { return s.n === 2; }   // 2026/12/15：所有兩隊對戰的模式都有守備佈陣
function ofBonus(s, pos) { return OFp[pos] && align(s).of === 'in' ? 30 : 0; }
function arm(s, pos) { const f = fielder(s, pos); return armOf(s, f) + (s.sci ? 0 : ofBonus(s, pos)); }   // 科學擲骰：外野趨前已經真的往前站，不另加肩膀
/* 守備站位：外野趨前（下限 −10、上限 −10）、後退（下限 +15、上限 +10）；內野趨前（上下限各 −5） */
function adjRange(s, pos, lo, hi) {
  const A = align(s);
  if (OFp[pos]) { if (A.of === 'in') { lo -= 10; hi -= 10; } else if (A.of === 'back') { lo += 15; hi += 10; } }
  else if (pos !== 'C' && A.inf) { lo -= 5; hi -= 5; }
  lo = Math.max(1, Math.min(99, lo)); hi = Math.max(lo, Math.min(99, hi));
  return [lo, hi];
}
function rangeAt(s, f, pos) { let [lo, hi] = fieldRange(f, pos); if (isHurt(s, f.id) && pvpHurt(s)) { const c = (lo + hi) / 2, w = (hi - lo) * HURT_K / 2; lo = Math.round(c - w); hi = Math.round(c + w); } return adjRange(s, pos, lo, hi); }   // PVP 帶傷：守備範圍縮成 53%
function setAlign(s, t, kind, val) {
  if (!alignOK(s) || t !== defT(s) || s.result) return false;
  const A = align(s, t);
  if (kind === 'of' && ['n', 'in', 'back'].includes(val)) A.of = val;
  else if (kind === 'inf') { if (val && !(s.bases[2] && s.outs < 2)) return false; A.inf = !!val; }
  else return false;
  emit(s, { k: 'info', text: `${s.names[t]} 守備站位：外野${{ n: '正常', in: '趨前', back: '後退' }[A.of]}${A.inf ? '、內野趨前' : ''}`, cls: '' });
  return true;
}
function fielder(s, pos) { return pos === 'P' ? PL[s.teams[defT(s)].pitcher] : PL[s.teams[defT(s)].field[pos]]; }
function curBatter(s) { const T = s.teams[offT(s)]; return T.order[T.li % 9]; }

/* 不會守捕手的人蹲捕：投手控球 −5 */
const BAD_C = 5;
function badCatcher(s, t) { const c = PL[s.teams[t].field.C]; return !!c && !(c.pos || []).includes('C'); }
function fatigue(s, t) {
  const T = s.teams[t], p = PL[T.pitcher], over = Math.ceil(T.bf + 1 - p.sta - (p.fsta || 0) - 1e-9), bc = badCatcher(s, t) ? BAD_C : 0, cp = coldPen(s, T.pitcher) + (c3On(s, T.pitcher) ? C3_PEN : 0), hc = hurtCut(s, T.pitcher, p.ctl, HURT_P) + cp, hv = hurtCut(s, T.pitcher, p.vel, HURT_P) + cp;
  if (over <= 0) return [p.ctl - bc - hc, p.vel - hv, 0];
  return [Math.max(-10, p.ctl - bc - hc - 10 * over), Math.max(-10, p.vel - hv - 10 * over), over];
}

/* ---------- 出局與得分 ---------- */
function addOut(s) { s.outs++; boxP(s, defT(s), s.teams[defT(s)].pitcher).outs++; }
function scoreRun(s, rid, rbiId) {
  const o = offT(s);
  const d0 = defT(s), before = s.score[o] - s.score[d0];
  s.score[o]++; s.halfRuns++; s.line[o][s.inning - 1] = (s.line[o][s.inning - 1] || 0) + 1;
  const rp = (s.resp && s.resp[rid] != null) ? s.resp[rid] : s.teams[d0].pitcher;   // 責任投手
  if (s.n === 2) leadChange(s, o, d0, before, rp);
  boxB(s, o, rid).r++;
  if (s.scx) s.scx.sc.push(rid);
  if (rbiId) boxB(s, o, rbiId).rbi++;
  const px = boxP(s, d0, rp); px.r++;
  if (!(s.ue && s.ue[rid]) && s.outs + (s.eo || 0) < 3) px.er = (px.er || 0) + 1;   // 自責分：失誤上壘的跑者、或本來三出局之後才得的分都不算
  s.maxDef = s.maxDef || {};
  for (const t of TEAMS(s)) { const best = Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u])); s.maxDef[t] = Math.max(s.maxDef[t] || 0, best - s.score[t]); }
  emit(s, { k: 'run', text: `${PL[rid].n} 跑回本壘得分！`, score: s.score.slice() });
}
/* ---------- 勝投、敗投、救援、中繼（照職棒記錄規則，只在兩隊比賽計算） ---------- */
/* 後援投手上場時記下領先分數和壘上人數；之後只要領先被追平或超前，就算他守不住 */
function addApp(s, t, pid) {
  if (s.n !== 2) return;
  const lead = s.score[t] - s.score[1 - t], on = s.bases.filter(Boolean).length;
  (s.apps || (s.apps = [])).push({ t, id: pid, lead, on, blew: false });
}
function leadChange(s, o, d, before, rp) {
  const after = s.score[o] - s.score[d];
  if (before <= 0 && after > 0) (s.goAh || (s.goAh = {}))[o] = { pw: s.teams[o].pitcher, pl: rp != null ? rp : s.teams[d].pitcher };   // 敗投記在超前分跑者的責任投手   // 取得領先：當下兩隊場上的投手
  if (before < 0 && after >= 0) for (const a of s.apps || []) if (a.t === d && a.id === s.teams[d].pitcher) a.blew = true;   // 守方的領先沒了
}
/* 救援機會：上場時領先，且領先 3 分以內，或追平分已在壘上、打擊區或準備區 */
const saveSit = a => a.lead >= 1 && (a.lead <= 3 || a.lead <= a.on + 2);
function decisions(s) {
  if (s.n !== 2 || !s.result || s.result.winner == null) return null;
  const w = s.result.winner, l = 1 - w, T = s.teams[w], outs = (t, id) => (s.box.pit[t][id] || { outs: 0 }).outs;
  const g = (s.goAh || {})[w]; if (!g) return null;
  let W = g.pw;
  const sp = T.usedP[0];
  if (W === sp && outs(w, sp) < 15) {   // 先發未滿 5 局不能拿勝投：給投最多局的後援
    const rel = T.usedP.slice(1).sort((a, b) => outs(w, b) - outs(w, a));
    if (rel.length) W = rel[0];
  }
  const res = { w: W, l: g.pl, sv: null, hd: [], bs: [] };
  const fin = T.pitcher, app = (t, id) => (s.apps || []).filter(a => a.t === t && a.id === id).pop();
  if (fin !== sp && fin !== W) {
    const a = app(w, fin), o = outs(w, fin);
    if (a && !a.blew && a.lead >= 1 && o >= 1 && ((a.lead <= 3 && o >= 3) || a.lead <= a.on + 2 || o >= 9)) res.sv = fin;
  }
  for (const a of s.apps || []) {
    if (!saveSit(a)) continue;
    if (a.blew) { res.bs.push(a.id); continue; }
    if (a.id !== s.teams[a.t].pitcher && a.id !== W && outs(a.t, a.id) >= 1) res.hd.push(a.id);
  }
  return res;
}
function forceAdvance(s, batter, rbiId) {
  const b = s.bases;
  if (b[0]) {
    if (b[1]) { if (b[2]) scoreRun(s, b[2], rbiId); b[2] = b[1]; }
    b[1] = b[0];
  }
  b[0] = batter;
}
function advanceAll(s, n, rbiId) {
  const b = s.bases, nb = [null, null, null];
  for (let i = 2; i >= 0; i--) if (b[i]) { const j = i + n; if (j >= 3) scoreRun(s, b[i], rbiId); else nb[j] = b[i]; }
  s.bases = nb;
}
function duel(s, what, runId, att, dfnName, dfn, extra, labs) {
  const ra = d100(s), rd = d100(s);
  if (runId && what !== '撲接') {   // 盜壘、本壘攻防：跑者和接球的守備員都可能受傷
    const st = /盜/.test(what), hm = /本壘/.test(what);
    if (st || hm) {
      const p = st ? INJ_STEAL : INJ_HOME, why = st ? '盜壘時' : '本壘攻防時', D = s.teams[defT(s)];
      const dpos = hm ? 'C' : /三壘/.test(what) ? '3B' : 'SS';
      injRoll(s, offT(s), runId, p, why);
      injRoll(s, defT(s), D.field[dpos], p, why + '（觸殺）');
    }
  }
  if (runId && isHurt(s, runId)) { const hc = hurtCut(s, runId, PL[runId].sp, HURT_F); att -= hc; extra = [extra, `帶傷 −${hc}`].filter(Boolean).join('、'); }   // 帶傷的跑者跑不快
  let win = ra + att > rd + dfn;
  if (s._dl) {   // 挑戰判決：記下這次對決；重播時依挑戰結果改判
    const k = s._dl.length;
    if (s.force && s.force.k === k) { win = s.force.win; extra = [extra, '重播挑戰後改判'].filter(Boolean).join('、'); }
    s._dl.push({ k, win, tot: [ra + att, rd + dfn], what, runner: runId, off: offT(s), def: defT(s) });
  }
  { const d = defT(s), pos = POS.slice().sort((a, b) => POS_ZH[b].length - POS_ZH[a].length).find(q => String(dfnName).startsWith(POS_ZH[q]));
    const fid = pos && s.teams[d].field[pos]; if (fid) { const F = boxF(s, d, fid, pos); F[3]++; if (!win) F[2]++; } }
  if (runId && !win && s.notes) {   // 防守成功：本壘觸殺、壘間傳殺、撲接成功（盜壘有阻殺、雙殺另外算，不重複）
    const t = defT(s), st = /盜/.test(what);
    if (what === '撲接' || what === '撲接後傳一壘') s.notes.push({ k: 'dive', t });
    else if (!st && /本壘/.test(what)) s.notes.push({ k: 'hout', t });
    else if (!st && !/^雙殺|^偷點|^打帶跑/.test(what)) s.notes.push({ k: 'tout', t });
  }
  const ovr = !!(s.force && s._dl && s.force.k === s._dl.length - 1);   // 挑戰推翻後的重播：不再擲骰動畫
  emit(s, { k: 'duel', what, runner: PL[runId].n, att, ra, dfnName, dfn, rd, win, extra: extra || '', labs, ovr });
  if (s.scx && runId) s.scx.dl.push({ what, rid: runId, win, n: s.evn });   // 科學擲骰動畫：記下這球的跑壘對決
  if (s._dl && s._dl.length) s._dl[s._dl.length - 1].evn = s.evn;   // 挑戰判決：記下這次對決的事件編號，畫面先停在這裡
  return win;
}

/* ---------- 進攻動作 ---------- */
/* ---------- 挑戰判決（電視輔助）：跑壘對決結束後，被判輸的一方可以挑戰，每隊每場 2 次，成功不扣 ---------- */
const REV_MAX = 10;
function act(s, choice) {
  const P = s.pending; if (!P || s.rev) return;
  const can = !s._noRev && s.human.some(Boolean) && P.type !== 'coin';
  const snap = can ? JSON.stringify(s) : null;
  s._dl = [];
  actCore(s, choice);
  const dl = s._dl; delete s._dl;
  if (!snap || !dl.length) return;
  const L = dl[dl.length - 1], loser = L.win ? L.def : L.off, winner = L.win ? L.off : L.def;
  if (!s.revLeft) s.revLeft = s.teams.map(() => 2);
  if (Math.abs(L.tot[0] - L.tot[1]) > REV_MAX) return;   // 差距超過 10 點的對決不能挑戰
  if (s.revLeft[loser] > 0) s.rev = { snap, choice, k: L.k, evn: L.evn, win: L.win, tot: L.tot, what: L.what, runner: L.runner, off: L.off, def: L.def, loser, winner };
}
function review(s, team) {
  const R = s.rev; if (!R || team !== R.loser || !(s.revLeft[team] > 0)) return null;
  const margin = Math.abs(R.tot[0] - R.tot[1]), cr = d100(s), wr = d100(s), flip = cr > wr + margin;
  const runSafe = R.win ? !flip : flip;
  const ev = { k: 'duel', review: true, what: `挑戰判決：${R.what}`, runner: PL[R.runner].n, att: R.win ? margin : 0, ra: R.win ? wr : cr,
    dfnName: s.names[R.def], dfn: R.win ? 0 : margin, rd: R.win ? cr : wr, win: runSafe, extra: `${s.names[team]}提出挑戰・不加跑速肩膀，原判勝方 +${margin}・${flip ? '判決推翻！' : '維持原判'}` };
  if (!flip) { s.revLeft[team]--; s.rev = null; emit(s, ev); return { flip: false }; }
  const from = JSON.parse(R.snap), left = s.revLeft.slice();
  for (const k of Object.keys(s)) delete s[k];
  Object.assign(s, from); s.revLeft = left; s.rev = null;
  emit(s, ev);
  s.force = { k: R.k, win: !R.win }; s._noRev = true;
  act(s, R.choice);
  delete s.force; delete s._noRev;
  return { flip: true, from: from.evn };
}
function noReview(s) { s.rev = null; }
function cpuReview(s) {
  const R = s.rev; if (!R) return null;
  if (Math.abs(R.tot[0] - R.tot[1]) <= REV_MAX) return review(s, R.loser);
  noReview(s); return { flip: false, none: true };
}
function actCore(s, choice) {
  const P = s.pending; if (!P) return;
  s.pending = null;
  switch (P.type) {
    case 'coin': coinChoose(s, choice); return;
    case 'offense': return offense(s, choice);
    case 'dsteal_def': return dstealResolve(s, choice);
    case 'bunt_def': return buntResolve(s, choice);
    case 'go_def': return groundResolve(s, choice);
    case 'go_run': s.ctx.go3 = !!choice; return groundOut(s);
    case 'tag': return tagResolve(s, choice);
    case 'extra': return extraResolve(s, choice);
    case 'batter3': return batter3Resolve(s, choice);
    case 'dive': return diveResolve(s, choice);
    case 'injsub': return injSubResolve(s, choice);
    case 'bfsub': { const d = defT(s), T = s.teams[d]; changePitcher(s, d, T.pen.includes(choice) ? choice : P.options[0].a, true); return prePA(s); }
  }
}
function offense(s, a) {
  const b = s.bases, c = arm(s, 'C'), C = fielder(s, 'C').n, o = offT(s);
  if (a === 'steal2') {
    s.stole = true; const r = b[0]; b[0] = null;
    if (duel(s, '盜二壘', r, PL[r].sp, `捕手 ${C}`, c)) { b[1] = r; boxB(s, o, r).sb++; say(s, `${PL[r].n} 盜壘成功！`, 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, `${PL[r].n} 盜壘失敗，被觸殺出局`, 'bad'); }
    return after(s);
  }
  if (a === 'steal3') {
    s.stole = true; const r = b[1]; b[1] = null;
    if (b[0]) { b[1] = b[0]; b[0] = null; }
    if (duel(s, '盜三壘', r, PL[r].sp, `捕手 ${C}`, c + 10, '捕手 +10')) { b[2] = r; boxB(s, o, r).sb++; say(s, `${PL[r].n} 盜上三壘！`, 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, `${PL[r].n} 盜三壘失敗`, 'bad'); }
    return after(s);
  }
  if (a === 'dsteal') {
    s.stole = true; say(s, '一三壘雙盜壘發動！');
    s.pending = { type: 'dsteal_def', team: defT(s), options: dstealOptions(s) };
    return;
  }
  const [a0, dir] = String(a).split(':');
  if (a0 === 'bunt') return bunt(s, false, dir);
  if (a0 === 'squeeze') return bunt(s, true, dir);
  if (a0 === 'bunthit') return buntHit(s, dir);
  return bat(s, a === 'power' || a === 'grind' || a === 'hitrun' ? a : null);
}
/* 打帶跑：一壘跑者投球就起跑，打者一定要出棒 */
const HNR_SK = 2, HNR_PW = 4, HNR_BACK = 20;
function relayPos(s) { return PL[curBatter(s)].b === 'R' ? '2B' : 'SS'; }
function dstealOptions(s) {
  const b = s.bases, rp = relayPos(s);
  return [
    { a: 'tag2', label: '觸殺二壘', p: 1 - pWin(spd(s, b[0]), arm(s, 'C')) },
    { a: 'home', label: `傳本壘（${POS_ZH[rp]}接球回傳）`, p: 1 - pWin(spd(s, b[2]), arm(s, rp)) },
    { a: 'none', label: '不傳球', sub: '放一壘跑者上二壘，三壘跑者不動', p: null }];
}
function dstealResolve(s, ch) {
  const b = s.bases, o = offT(s);
  if (ch === 'none') {   // 守方不處理：一壘跑者上二壘（無防守行為，不記盜壘），三壘跑者留在三壘
    const r = b[0]; b[0] = null; b[1] = r;
    say(s, `守方不傳球，${PL[r].n} 上到二壘（不記盜壘），三壘跑者留在三壘`);
    return after(s);
  }
  if (ch === 'tag2') {
    const r = b[0]; b[0] = null;
    if (duel(s, '雙盜壘：二壘', r, PL[r].sp, `捕手 ${fielder(s, 'C').n}`, arm(s, 'C'))) { b[1] = r; boxB(s, o, r).sb++; say(s, '二壘安全上壘', 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, '二壘跑者被觸殺', 'bad'); }
  } else {
    const r1 = b[0], r3 = b[2], rp = relayPos(s); b[0] = null; b[1] = r1; b[2] = null; boxB(s, o, r1).sb++;
    say(s, '守方不管二壘，接球直接傳本壘！');
    if (duel(s, '雙盜壘：本壘', r3, PL[r3].sp, `${POS_ZH[rp]} ${fielder(s, rp).n}`, arm(s, rp))) { boxB(s, o, r3).sb++; scoreRun(s, r3, null); }
    else { addOut(s); boxB(s, o, r3).cs++; say(s, `${PL[r3].n} 在本壘前被觸殺`, 'bad'); }
  }
  return after(s);
}

/* ---------- 點球 ---------- */
function buntField(s, kind, dir) {
  const pos = ['1B', '3B', 'C'].includes(dir) ? dir : pick(s, ['1B', '3B', 'C']), f = fielder(s, pos), [lo, hi] = rangeAt(s, f, pos), x = d100(s);
  emit(s, { k: 'bunt', kind: kind || 'sac', pos, fname: f.n, x, lo, hi, inside: x >= lo && x <= hi });
  return { pos, f, inside: x >= lo && x <= hi };
}
function bunt(s, sq, dir) {
  s.stole = false;
  const T = s.teams[defT(s)], bt = curBatter(s); s.teams[offT(s)].li++; s.lastPA = { t: offT(s), li: s.teams[offT(s)].li, bt };
  warmTick(s); if (s.season) staUse(s, defT(s), 1 + (rispP(s) ? RISP_U : 0)); else T.bf += 1 + (rispP(s) ? RISP_U : 0); boxP(s, defT(s), T.pitcher).bf++; s.pa++;
  if (s.sci && sciGet()) return sciBunt(s, sq ? 'sq' : 'sac', dir, bt);
  emit(s, { k: 'pa', batter: PL[bt].n, pitcher: PL[T.pitcher].n, bunt: true, squeeze: !!sq });
  const r = buntField(s, sq ? 'sq' : 'sac', dir), b = s.bases;
  const lead = b[2] ? 2 : b[1] ? 1 : 0, runner = b[lead];
  const forced = lead === 0 || (lead === 1 ? !!b[0] : !!(b[0] && b[1]));
  s.ctx = { bt, pos: r.pos, lead, forced, runner };
  if (!r.inside) { say(s, sq ? '球點在守備範圍外，強迫取分成功' : '球點在守備範圍外，犧牲觸擊成功', 'good'); return buntResolve(s, 'first'); }
  const att = PL[runner].sp + (forced ? 0 : 20);
  s.pending = { type: 'bunt_def', team: defT(s), options: [
    { a: 'first', label: sq ? '穩穩傳一壘（讓分）' : '穩穩傳一壘' },
    { a: 'lead', label: `傳${BASE_ZH[lead + 1]}抓跑者${forced ? '' : '（跑者 +20）'}`, p: 1 - pWin(att, armOf(s, r.f)) }] };
}
/* 科學擲骰的觸擊（2026/12/17）：觸擊骰決定角度（技巧−球威修正，單數往上、偶數往下），初速固定，用物理判斷誰撿到球、傳一壘來不來得及。
   撿到球後守方照舊可以選「穩穩傳一壘」或「傳前位壘包抓跑者」：抓跑者的擲骰用傳球時間 vs 跑者時間換算加減。 */
function sciBunt(s, kind, dir, bt) {
  const Z = sciGet(); Z.setRng(() => rnd(s));
  const d = defT(s), o = offT(s), D = s.teams[d], B = PL[bt], P = PL[D.pitcher], b = s.bases;
  const def = {}; for (const k of ['C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF']) def[k] = PL[D.field[k]];
  const side = dir === '1B' || dir === '3B' ? dir : rnd(s) < 0.5 ? '1B' : '3B', al = alignOK(s) ? align(s) : { of: 'n', inf: false };
  const [ctl, vel] = fatigue(s, d), ev = Z.batted(Object.assign({}, B), Object.assign({}, P, { ctl, vel }), def, 'flat', { bunt: { kind, side }, of: al.of === 'in' ? 'in' : al.of === 'back' ? 'back' : 'norm', inf: al.inf ? 'in' : 'norm' });
  const pk = ev.pick ? sciPk(ev.pick) : null, pos = pk ? pk.pos : side, fn = pk ? (fielder(s, pos) || {}).n || '' : '', KN = { sac: '犧牲觸擊', sq: '強迫取分', drag: '偷點' }[kind];
  const res = ev.res, bx = boxB(s, o, bt), px = boxP(s, d, D.pitcher);
  const short = res === 'BF' ? `${KN}失敗：點成界外飛球被接殺` : res === 'BB' || res === 'HBP' ? (res === 'HBP' ? '觸身球' : '四壞球保送') : ['PO', 'LO', 'FO'].includes(res) ? `點成小飛球，被${POS_ZH[pos] || ''} ${fn} 接殺` : res === 'GO' ? `${POS_ZH[pos] || ''} ${fn} 撿到球` : res === 'E' ? `${POS_ZH[pos] || ''} ${fn} 失誤` : `${KN}成功，內野安打！`;
  emit(s, { k: 'pa', sci: true, bunt: true, squeeze: kind === 'sq', drag: kind === 'drag', batter: B.n, pitcher: P.n, res: { BF: 'POP', HBP: 'BB', PO: 'POP', LO: 'POP', FO: 'FLY', E: 'E_C', '1B': '1B_IF' }[res] || res, pos, fname: fn,
    text: ev.th != null ? `${KN}・${side === '1B' ? '一壘側' : '三壘側'} ${Math.round(ev.th)}° → ${short}` : short,
    sd: { R0: ev.R0, sh: ev.sh, zone: ev.zone, tb4: ev.tb4, D2: ev.D2, q: ev.q, Q: ev.Q, up: ev.up, dev: ev.dev != null ? Math.round(ev.dev * 10) / 10 : null, base: ev.base, th: ev.th != null ? Math.round(ev.th * 10) / 10 : null, kmh: ev.kmh, phi: ev.phiDeg != null ? Math.round(ev.phiDeg) : null, txt: ev.txt, bk: kind }, A: ev.AN });
  sciStart(s, s.ev[s.ev.length - 1], bt, pk);
  if (pos && pk) { const F = boxF(s, d, D.field[pos] || D.pitcher, pos); F[0]++; }
  const lead = b[2] ? 2 : b[1] ? 1 : 0, runner = b[lead], forced = lead === 0 || (lead === 1 ? !!b[0] : !!(b[0] && b[1]));
  if (res === 'BF') { addOut(s); bx.ab++; return after(s); }   // 觸擊失敗：界外飛球被接殺
  if (res === 'BB' || res === 'HBP') { bx.bb++; px.bb++; forceAdvance(s, bt, bt); return after(s); }
  if (['PO', 'LO', 'FO'].includes(res)) {
    addOut(s); bx.ab++;
    if (kind === 'sq' && b[2] && s.outs < 3) { const r = b[2]; b[2] = null; addOut(s); say(s, `${PL[r].n} 已經起跑回不去，雙殺！`, 'bad'); s.notes.push({ k: 'dp', t: d }); }
    return after(s);
  }
  if (res === 'E') { bx.ab++; bx.roe = (bx.roe || 0) + 1; errorAdvance(s, 'C', bt); return after(s); }
  if (res !== 'GO') {   // 觸擊安打：被迫的跑者推進，強迫取分的三壘跑者回來
    bx.ab++; bx.h++; px.h++;
    if (kind === 'sq' && b[2] && !(b[0] && b[1])) { const r = b[2]; b[2] = null; scoreRun(s, r, bt); }
    forceAdvance(s, bt, bt); say(s, `${B.n} ${kind === 'drag' ? '偷點成功' : '觸擊'}，內野安打！`, 'good'); return after(s);
  }
  if (kind === 'drag' || !runner) { addOut(s); bx.ab++; say(s, `${B.n} 在一壘前被刺殺`, 'bad'); return after(s); }
  // 撿到球：守方選擇傳一壘或抓前位跑者（時間換算加減）
  const to = ['2B', '3B', 'H'][lead], head = kind === 'sq' ? Z.P.sqHead : Z.P.sacHead, tL = Z.thrT(pk, to), rL = Z.runnerT(PL[runner], 1, head);
  const f = fielder(s, pos), dfn = armOf(s, f) + Math.round((rL - tL) * SCI_TK);
  s.ctx = { bt, pos, lead, forced, runner, sciB: { dfn, note: sciNote(tL, rL) } };
  s.pending = { type: 'bunt_def', team: d, options: [
    { a: 'first', label: kind === 'sq' ? '穩穩傳一壘（讓分）' : '穩穩傳一壘' },
    { a: 'lead', label: `傳${BASE_ZH[lead + 1]}抓跑者`, sub: `傳${BASE_ZH[lead + 1]}：${sciNote(tL, rL)}`, p: 1 - pWin(PL[runner].sp, dfn) }] };
}
function buntResolve(s, ch) {
  const c = s.ctx, b = s.bases, o = offT(s);
  if (ch === 'first') {
    addOut(s); boxB(s, o, c.bt).sh++; advanceAll(s, 1, c.bt);
  } else {
    const f = fielder(s, c.pos), att = PL[c.runner].sp + (c.forced || c.sciB ? 0 : 20);
    b[c.lead] = null;
    for (let i = c.lead - 1; i >= 0; i--) if (b[i]) { b[i + 1] = b[i]; b[i] = null; }
    const safe = duel(s, `觸擊後傳${BASE_ZH[c.lead + 1]}`, c.runner, att, `${POS_ZH[c.pos]} ${f.n}`, c.sciB ? c.sciB.dfn : armOf(s, f), c.sciB ? c.sciB.note : c.forced ? '' : '非封殺 跑者 +20');
    boxB(s, o, c.bt).ab++;
    if (safe) {
      if (c.lead === 2) scoreRun(s, c.runner, null); else b[c.lead + 1] = c.runner;
      say(s, '野手選擇失敗，全員安全上壘', 'good');
    } else { addOut(s); say(s, `${PL[c.runner].n} 出局，打者上一壘`, 'bad'); }
    b[0] = c.bt;
  }
  return after(s);
}
function buntHit(s, dir) {
  s.stole = false;
  const D = defT(s), T = s.teams[D], bt = curBatter(s), o = offT(s); s.teams[o].li++; s.lastPA = { t: o, li: s.teams[o].li, bt };
  warmTick(s); if (s.season) staUse(s, D, 1 + (rispP(s) ? RISP_U : 0)); else T.bf += 1 + (rispP(s) ? RISP_U : 0); const px = boxP(s, D, T.pitcher); px.bf++; s.pa++;
  if (s.sci && sciGet()) return sciBunt(s, 'drag', dir, bt);
  emit(s, { k: 'pa', batter: PL[bt].n, pitcher: PL[T.pitcher].n, bunt: true, drag: true });
  const r = buntField(s, 'drag', dir), bx = boxB(s, o, bt);
  bx.ab++;
  if (r.inside) say(s, `${POS_ZH[r.pos]} 很快接到球，肩膀 +30`);
  if (duel(s, '偷點：一壘', bt, PL[bt].sp, `${POS_ZH[r.pos]} ${r.f.n}`, armOf(s, r.f) + (r.inside ? 30 : 0), r.inside ? '很快接到球 守備員 +30' : '')) {
    bx.h++; px.h++; s.bases[0] = bt; say(s, `${PL[bt].n} 偷點成功，內野安打！`, 'good');
  } else { addOut(s); say(s, `${PL[bt].n} 在一壘前被刺殺`, 'bad'); }
  return after(s);
}

/* 情蒐小組（季賽）：投手情蒐讓自家打者技巧 +INTEL，打者情蒐讓對方打者技巧 −INTEL */
const INTEL = 1;
/* 帶傷上場：沒人可換只好硬上，野手技巧、力量 −5，投手控球、球威 −3（季賽另外多休一場） */
/* 對電腦、雙人、三人、快速比賽的球員庫（2026 中職、名人堂、日職、MLB 明星）投手校正：2026/12/15 打席核心改版後得分從每隊每場 7.6 升到 9.4，使用者要約 8 分 */
const OLD_PADJ = [2, 2];   // 控球、球威各 +2（模擬：7.6 → 改版 9.4 → 校正後約 8.2）
const padj = p => { p.ctl += OLD_PADJ[0]; p.vel += OLD_PADJ[1]; return p; };
const DIFF_CAP = 25, SHIFT_MAX = 10, FLOOR_K = 3, FLOOR_BB = 2;   // 打席核心（2026/12/15）：能力差封頂、平移上限、保底（原始點數 1–3 三振、98–99 四壞、100 觸身）
/* 落點表平移：sh > 0（打者技巧比較好）三振區縮小 sh 格、守備區往左 sh 格、四壞區往左擴大 sh 格；sh < 0 反過來（三振區至少到 1、四壞區至少剩 1 格） */
function shiftTb(tb, sh) {
  if (!sh) return tb;
  const o = {}, k1 = Math.max(1, Math.min(97, tb.K[1] - sh)), b0 = Math.max(k1 + 2, Math.min(100, tb.BB[0] - sh));
  o.K = [1, k1]; o.BB = [b0, 100];
  for (const q of POS) if (tb[q]) { const a = Math.max(k1 + 1, tb[q][0] - sh), b = Math.min(b0 - 1, tb[q][1] - sh); if (a <= b) o[q] = [a, b]; }
  return o;
}
const isHurt = (s, id) => !!(s.hurt && s.hurt[id]);
const HURT_F = 5, HURT_P = 3;
/* 帶傷上場的懲罰：季賽野手 −5、投手 −3；PVP（2026/12/12，逼玩家準備板凳深度）所有數據打 53 折（力量 30 → 16、守備範圍變窄、肩膀變弱），失誤值加倍（2 → 4） */
const HURT_K = 0.5;   // 2026/12/15：所有模式統一打五折（原本 PVP 打 53 折、季賽 −5／−3）
const pvpHurt = s => true;
const hurtCut = (s, id, v, flat) => !isHurt(s, id) ? 0 : pvpHurt(s) ? Math.max(0, v - Math.round(v * HURT_K)) : flat;
const armOf = (s, f) => { const a = f.ar != null ? f.ar : 40 + (f.vel || 0); return a - hurtCut(s, f.id, a, 0); };   // 投手（科學擲骰會處理球）沒有肩膀值：用 40＋球威
/* 投手體力區：以體力點數算，剩 6 點以下黃色、3 點以下紅色（先發每人 1 點＝剩 6／3 人次；後援每人 3 點＝剩 2／1 人次）、透支 3 */
const STA_Y = 6, STA_R = 3;
function pCost(s, t, id) { return (s.season && s.season.cost && s.season.cost[id]) || (s.teams[t].usedP[0] === id ? 1 : 3); }
function staZone(s, t) { const T = s.teams[t], id = T.pitcher; if (isPP(id)) return 0; const rem = PL[id].sta - T.bf; if (rem < 0) return 3; const pts = rem * pCost(s, t, id); return pts <= STA_R ? 2 : pts <= STA_Y ? 1 : 0; }
/* ---------- 牛棚熱身（季賽） ----------
   下令熱身扣 1 點，再經過 2 個打席才熱好；熱好可以維持 5 個打席，第 6 個打席自動再扣 1 點繼續待命，直到上場或叫他坐下。
   只算自己防守時的打席。沒熱好就上場：差幾個打席就罰幾位打者（冷的投手罰 2 位），控球、球威各 −5。
   局首換投、投手受傷被迫換人不罰。同時最多 2 人在熱身。 */
const WARM_NEED = 2, WARM_KEEP = 5, WARM_MAX = 2, COLD_PEN = 5;
const warmOK = s => true;   // 2026/12/15：熱身所有模式都有
function warmOf(s, t) { s.warm = s.warm || {}; return s.warm[t] || (s.warm[t] = {}); }
function warmPts(s, t) { s.wpts = s.wpts || {}; return s.wpts[t] || (s.wpts[t] = {}); }
function warmState(s, t, id) { const w = s.warm && s.warm[t] && s.warm[t][id]; return !w ? { st: 'cold' } : w.need > 0 ? { st: 'warming', need: w.need } : { st: 'ready', left: WARM_KEEP - w.ready }; }
function warmUp(s, t, id) {
  const T = s.teams[t], W = warmOf(s, t);
  if (!warmOK(s) || !T.pen.includes(id) || W[id] || Object.keys(W).length >= WARM_MAX) return false;
  W[id] = { need: WARM_NEED, ready: 0 }; const P = warmPts(s, t); P[id] = (P[id] || 0) + 1;
  say(s, `${s.names[t]}牛棚：${PL[id].n} 開始熱身`); return true;
}
function sitDown(s, t, id) { const W = warmOf(s, t); if (!W[id]) return false; delete W[id]; say(s, `${s.names[t]}牛棚：${PL[id].n} 坐下休息`); return true; }
function warmTick(s) {   // 每個打席開始時呼叫：防守方的牛棚往前推一個打席；正在投的人如果還沒熱開，用掉一位懲罰打者
  const d = defT(s), D = s.teams[d];
  if (s.cold && s.cold[D.pitcher] > 0) s.cold[D.pitcher]--;
  if (!s.warm || !s.warm[d]) return;
  const W = s.warm[d], P = warmPts(s, d);
  for (const id in W) {
    const w = W[id];
    if (!D.pen.includes(id)) { delete W[id]; continue; }
    if (w.need > 0) { w.need--; continue; }
    if (++w.ready > WARM_KEEP) { w.ready = 1; P[id] = (P[id] || 0) + 1; }   // 待命超過 5 個打席：自動續熱，再扣 1 點
  }
}
const coldPen = (s, id) => s.cold && s.cold[id] > 0 ? COLD_PEN : 0;
const spd = (s, id) => PL[id].sp - hurtCut(s, id, PL[id].sp, HURT_F);
function markHurt(s, id) { (s.hurt || (s.hurt = {}))[id] = 1; }
/* 專注投球（季賽）：這個打席控球、球威 +2，體力每位打者多 3 點 */
const FOCUS_UP = 2, FOCUS_STA = 3;
/* 體力（2026/12/11，季賽／PVP）：畫面上的體力點數是內部的 3 倍（王牌 35 → 105）；一位打者正常扣 3 點（後援 9 點）＝內部 1 人次。
   專注投球 5 點（+2/3 人次）、省力投球 2 點（2/3 人次，控球 −2、球威 −6）、得點圈有人每位打者再 +1 點（+1/3 人次）；
   對方纏鬥：6 點（省力投球被纏鬥抵消）。2026/12/22 起後援也是一位打者 3 點（STA_RP＝1）。PA 用掉的人次記在投手紀錄的 su，賽後乘上每人次的點數扣體力 */
const FOCUS_U = 2 / 3, ECO_U = 2 / 3, ECO_CTL = 2, ECO_VEL = 6, RISP_U = 1 / 3;
const costOf = (s, pid) => (s.season && s.season.cost && s.season.cost[pid]) || 1;
const grindU = (s, pid) => costOf(s, pid) >= 3 ? 5 / 3 : 2;   // 纏鬥：先發 6 點＝2 人次；後援 15 點＝5/3 人次
const C3_U = 2 / 3, C3_PEN = 2;   // 2026/12/22：連續第 3 天上場，每位打者多扣 2 點、控球球威 −2
const c3On = (s, id) => !!(s.season && s.season.c3 && s.season.c3[id]);
function staUse(s, d, u) { const D = s.teams[d]; if (c3On(s, D.pitcher)) u += C3_U; D.bf += u; const px = boxP(s, d, D.pitcher); px.su = (px.su || 0) + u; }
const rispP = s => !!(s.season && (s.bases[1] || s.bases[2]));   // 得點圈壓力（只在季賽／PVP；非季賽模式投手只有 3–7 人次，加了會太快累垮）
function focusOK(s, t) { return !isPP(s.teams[t].pitcher); }   // 專注、省力投球所有模式都有（2026/12/15）
function setFocus(s, on) { const d = defT(s); if (on && !focusOK(s, d)) return false; s.focusArm = on ? d : null; if (on) s.ecoArm = null; return true; }
function setEco(s, on) { const d = defT(s); if (on && !focusOK(s, d)) return false; s.ecoArm = on ? d : null; if (on) s.focusArm = null; return true; }   // 省力投球（只對這一位打者）
function cpuEco(s, d) {   // 電腦：壘上沒人、比分不是一分差、打者比對方打線平均弱，就省力投球
  if (!focusOK(s, d) || s.bases.some(Boolean)) return false;
  const lead = Math.abs(leadOf(s, d)); if (lead <= 1 && s.inning >= 7) return false;
  const O = s.teams[offT(s)], v = id => PL[id] ? PL[id].sk + PL[id].pw * 1.75 : 0, avg = O.order.reduce((a, id) => a + v(id), 0) / Math.max(1, O.order.length);
  return v(curBatter(s)) <= avg - 6;
}
function cpuFocus(s, d) {   // 電腦：關鍵時刻（得點圈有人或後段比分接近）對強打、而且體力還夠才用
  const T = s.teams[d], P = PL[T.pitcher], B = PL[curBatter(s)], left = P.sta - T.bf;
  if (!focusOK(s, d) || left < 4) return false;
  const key = (s.bases[1] || s.bases[2]) || (s.inning >= 7 && closeGame(s));
  return key && B.sk + B.pw * 1.75 >= 70 && rnd(s) < 0.7;
}
function intelSk(s, o, d) { const v = s.intel; if (!v) return 0; return (v[o] && v[o].p ? INTEL : 0) - (v[d] && v[d].b ? INTEL : 0); }

/* ---------- 打擊 ---------- */
const POW_SK = 15, POW_PW = 12;   // 強振：技巧 −15、力量 +12，四壞球算三振（2026/12/11 模擬：打擊率降、長打率升，強打者划算、弱打者吃虧）
/* ===== 科學擲骰（2026/12/17）：三顆骰子 → 仰角、初速、方向 → 物理飛行與防守圓（sci.js）。
   擊球結果換成經典的結果代碼（GO、FLY、POP、1B_IF、1B_OF、2B_OF、HR、E_C…），之後的跑壘、記錄、新聞照經典流程；
   跑壘對決照舊擲骰，只是把「第二顆骰子深度」換成真實距離、接球姿勢、傳球時間的修正（runMod、thrT）。 */
let SCI;
function sciGet() { if (SCI === undefined) { SCI = (typeof root !== 'undefined' && root.YQSCI) || null; if (!SCI && typeof require === 'function') { try { SCI = require('./sci.js'); } catch (x) { SCI = null; } } } return SCI; }
const SCI_TK = 40;   // 傳球比跑者快 1 秒＝守方 +40（滾地球的雙殺、傳本壘）
const OF3 = ['LF', 'CF', 'RF'];
function sciPk(pk) { const fd = pk.fd; return { pos: fd.pos, at: fd.at, pt: pk.pt, t: pk.t, thr: fd.thr, vrun: fd.vrun, rng: fd.f && fd.f.hi != null ? fd.f.hi - fd.f.lo : 60, scale: fd.scale, rmax: fd.rmax, ra: fd.ra || 0, trun: pk.trun }; }
/* ===== 科學擲骰的跑壘動畫（2026/12/18）：一球打完（含所有跑壘對決）後，把跑者、傳球、轉傳、補位、SAFE／OUT 排成時間軸，存進動畫資料 A.af。
   安全或出局照擲骰結果；物理時間跟擲骰結果相反時，把兩邊時間往中間拉成「差一點」的近距離判決。 */
function sciStart(s, e, bt, pk) {
  s.scx = null; if (!e || !e.A) return;
  e.A.sit = s.bases.map(x => x ? 1 : 0);
  {   // 實況擲骰：結果公布前，畫面用打擊前的樣子（比分、出局、壘上、記分板）
    const o = offT(s), d = defT(s), D = s.teams[d], H = t => Object.values(s.box.bat[t] || {}).reduce((a, x) => a + x.h, 0);
    const Er = t => Object.values(((s.box.fld || [])[t]) || {}).reduce((a, X) => a + Object.values(X).reduce((b, v) => b + (v[4] || 0), 0), 0);
    e.pre = { off: o, def: d, bt, shift: 0, p: D.pitcher, bf: Math.max(0, D.bf - 1), over: Math.max(0, D.bf - 1 - PL[D.pitcher].sta), field: Object.assign({}, D.field), bases: s.bases.slice(), outs: s.outs, inning: s.inning, hn: halfName(s),
      score: s.score.slice(), line: s.line.map(r => r.slice()), bx: (() => { const x = s.box.bat[o] && s.box.bat[o][bt]; return x ? { h: x.h, ab: x.ab, hr: x.hr, bb: x.bb } : null; })(), H: s.score.map((_, t) => H(t)), E: s.score.map((_, t) => Er(t)) };
  }
  s.scx = { n: e.n, b0: s.bases.slice(), bt, pk: pk ? { pos: pk.pos, pt: pk.pt, t: pk.t, thr: pk.thr, vrun: pk.vrun, at: pk.at, rng: pk.rng, trun: pk.trun } : null, sc: [], dl: [] };
}
const r2c = v => Math.round(v * 100) / 100;
function sciChoreo(s) {
  const X = s.scx; s.scx = null;
  const Z = sciGet(), e = X && s.ev.find(v => v.n === X.n); if (!Z || !e || !e.A) return;
  const A = e.A, pk = X.pk, P0 = Z.P, BK = [null, '1B', '2B', '3B', 'H'], BP = k => k >= 4 ? [0, 0] : Z.BASES[BK[k]];
  const catchOut = ['FO', 'LO', 'PO', 'BF'].includes(A.res), hr = A.res === 'HR', tC = pk ? pk.t : 0.8, tair = A.a ? A.a[0] : 1;
  const ids = [X.bt].concat(X.b0), endOf = id => { const i = s.bases.indexOf(id); return i >= 0 ? i + 1 : X.sc.includes(id) ? 4 : -1; };
  const dTo = (w, from) => /本壘/.test(w) ? 4 : /多搶|三壘/.test(w) ? 3 : /二壘/.test(w) ? 2 : /一壘/.test(w) ? 1 : from + 1;
  const legT = (id, from, legs) => from === 0 ? (pk && pk.trun != null && legs === 1 ? pk.trun : Z.runT(PL[id]) + Math.max(0, legs - 1) * Z.LEG / Z.bs(PL[id])) : Z.runnerT(PL[id], legs);
  // 傳球（照對決順序）
  const th = [], dz = [], cov = [], c = s.ctx || {};
  let prev = null;
  for (const d of X.dl) {
    const from = ids.indexOf(d.rid); if (from < 0) continue;
    const to = dTo(d.what, from), base = BK[to]; if (to === from) continue;
    let h = null;
    if (/^雙殺：打者跑一壘/.test(d.what) && prev) {
      const pv = c.pivot || 'SS', pthr = Z.fielderOf(pv, PL[s.teams[defT(s)].field[pv]]).thr, t0 = prev.t1 + P0.dpPivot;
      h = { from: Z.BASES['2B'], to: '1B', t0, t1: t0 + Z.LEG / pthr };
    } else if (pk) {
      if (OF3.includes(pk.pos)) { const t0 = pk.t + P0.ofTrans; h = { from: pk.pt, to: base, t0, t1: t0 + Z.dist(pk.pt, BP(to)) / pk.thr }; }
      else { const t1 = Z.thrT(pk, base), fl = Z.dist(pk.pt, BP(to)) / pk.thr; h = { from: pk.pt, to: base, t0: Math.max(pk.t, t1 - fl), t1 }; if (t1 - pk.t > 0.05 && Z.dist(pk.pt, BP(to)) / pk.vrun + pk.t <= t1 + 0.01) h.run = 1; }
    }
    if (!h) continue;
    // 跑者時間
    const tag = /高飛犧牲打|觸壘起跑/.test(d.what), t0r = tag ? tC : 0;
    let tR = t0r + legT(d.rid, from, to - from);
    const gap = Math.abs(tR - h.t1);   // 物理時間差：小的是「差一點」，大的照擲骰結果說成傳球偏了／起步慢了
    if (d.win && h.t1 <= tR + 0.03) { const m = (tR + h.t1) / 2; tR = m - 0.06; const sh = m + 0.06 - h.t1; h.t0 += sh; h.t1 += sh; d.close = gap < 0.45 ? 1 : 2; }
    else if (!d.win && tR <= h.t1 + 0.03) { const m = (tR + h.t1) / 2, nt = m - 0.06; h.t1 = Math.max(h.t0 + 0.25, nt); tR = Math.max(m + 0.06, h.t1 + 0.08); d.close = gap < 0.45 ? 1 : 2; }
    else if (Math.abs(tR - h.t1) < 0.2) d.close = 1;
    d.tR = tR; d.t0r = t0r; d.to = to; th.push(h); prev = h;
    dz.push([to, d.win ? 1 : 0, r2c(Math.max(tR, h.t1)), d.close || 0]);
    const cv = { 1: '1B', 2: pk && (pk.pos === '2B' || pk.pos === '1B') ? 'SS' : '2B', 3: '3B', 4: 'C' }[to];
    if (cv && (!pk || cv !== pk.pos || /^雙殺：打者跑一壘/.test(d.what))) cov.push([cv, BK[to], r2c(Math.max(0.3, h.t1 - 0.15))]);
  }
  // 跑者
  const mv = [];
  for (let from = 0; from < 4; from++) {
    const id = ids[from]; if (!id) continue;
    const d = X.dl.filter(q => q.rid === id && q.to != null).pop(), end = endOf(id);
    if (hr) { mv.push([from, 4, 0, r2c(tair + 0.6 + from * 0.35), 0]); continue; }
    if (d) { mv.push([from, d.to, r2c(d.t0r), r2c(d.tR), d.win ? 0 : 1, d.win && end > d.to ? 1 : 0]); if (d.win && end > d.to) { const t1 = d.tR + legT(id, d.to, end - d.to) - 0.15; mv.push([d.to, end, r2c(d.tR), r2c(t1), 0]); } continue; }
    if (end === from) continue;
    if (end === -1) {   // 出局（沒有對決）：打者被接殺／刺殺，跑者被雙殺
      if (from === 0) { const t1 = catchOut ? tC : pk && pk.trun != null ? Math.max(pk.trun, (A.th && A.th.length ? A.th[A.th.length - 1][4] : 0) + 0.08) : legT(id, 0, 1); mv.push([0, catchOut ? Math.min(0.6, t1 / 5) : 1, 0, r2c(t1), 1]); }
      else mv.push([from, from + 0.3, 0, r2c(Math.max(0.8, tC)), 1]);
      continue;
    }
    const t0 = catchOut ? tC : 0;
    mv.push([from, end, r2c(t0), r2c(t0 + legT(id, from, end - from) + (from > 0 && end - from >= 2 ? 0.2 : 0)), 0]);
  }
  if (!mv.length && !th.length) return;
  const af = { mv, dz, cov, runs: X.sc.length, dp: X.dl.some(q => /^雙殺：打者跑一壘/.test(q.what) && !q.win) ? 1 : 0 };
  if (th.length) af.th = th.map(h => [r2c(h.from[0]), r2c(h.from[1]), h.to, r2c(h.t0), r2c(h.t1), h.run ? 1 : 0]);
  const cl = X.dl.filter(q => q.close === 1).length, bw = X.dl.filter(q => q.close === 2 && q.win).length, sl = X.dl.filter(q => q.close === 2 && !q.win).length;
  af.txt = [X.sc.length ? `得 ${X.sc.length} 分` : '', cl ? '近距離判決！' : '', bw ? '傳球偏了一點' : '', sl ? '跑者起步慢了' : ''].filter(Boolean).join('・');
  A.af = af;
  const last = X.dl.filter(q => q.to != null).pop();
  if (last) { const de = s.ev.find(v => v.n === last.n); if (de) de.A = A; }
}
function batSci(s, x) {
  const Z = sciGet(); Z.setRng(() => rnd(s));
  const { B, P, SK, PW, ctl, vel, flat, power, d, D, bt } = x;
  const bat = Object.assign({}, B, { sk: SK, pw: PW }), pit = Object.assign({}, P, { ctl: flat ? SK : ctl, vel: flat ? PW : vel });
  const def = {}; for (const k of ['C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF']) def[k] = PL[D.field[k]];
  const al = alignOK(s) ? align(s) : { of: 'n', inf: false };
  const ev = Z.batted(bat, pit, def, power ? 'sky' : 'flat', { of: al.of === 'in' ? 'in' : al.of === 'back' ? 'back' : 'norm', inf: al.inf ? 'in' : 'norm' });
  const pk = ev.pick ? sciPk(ev.pick) : null;
  let pos = pk ? pk.pos : null, res;
  if (ev.res === 'HR') pos = ev.phiDeg < -15 ? 'LF' : ev.phiDeg > 15 ? 'RF' : 'CF';
  switch (ev.res) {
    case 'K': res = 'K'; break;
    case 'BB': case 'HBP': res = 'BB'; break;
    case 'GO': res = 'GO'; break;
    case 'FO': res = 'FLY'; break;
    case 'LO': res = OF3.includes(pos) ? 'FLY' : 'POP'; break;
    case 'PO': res = 'POP'; break;
    case '1B': res = ev.ifh ? '1B_IF' : OF3.includes(pos) ? '1B_OF' : '1B_OVER'; break;
    case '2B': res = '2B_OF'; if (!OF3.includes(pos)) pos = ev.phiDeg < -15 ? 'LF' : ev.phiDeg > 15 ? 'RF' : 'CF'; break;
    case '3B': res = '3B_OF'; break;
    case 'HR': res = 'HR'; break;
    case 'E': res = ev.ek === 'T' ? 'E_T' : ev.ek === 'O' ? 'E_O' : 'E_C'; break;
    default: res = 'K';
  }
  const TY = { GB: '滾地球', LD: '平飛球', FB: '高飛球', PU: '內野飛球' }, dz = pos ? DIR_ZH[pos] : '', fn = pk ? (fielder(s, pos) || {}).n || '' : '';
  const hd = ev.kmh != null ? `${TY[ev.type] || ''} ${Math.round(ev.kmh)} km/h・${Math.round(ev.th)}°` : '';
  const short = { K: '三振出局', BB: ev.res === 'HBP' ? '觸身球' : '四壞球保送', GO: ev.type && ev.type !== 'GB' ? `${TY[ev.type]}落地沒人接到，${fn} 撿起來傳一壘出局` : `${dz}滾地球，${fn} 處理出局`, FLY: `${ev.res === 'LO' ? '平飛球' : '高飛球'}被${POS_ZH[pos] || ''} ${fn} 接殺`, POP: `${ev.res === 'LO' ? '平飛球' : '內野飛球'}被${POS_ZH[pos] || ''} ${fn} 接殺`,
    '1B_IF': `${dz}內野安打`, '1B_OF': `${dz}一壘安打`, '1B_OVER': `${dz}一壘安打`, '2B_OF': `${DIR_ZH[pos] || ''}二壘安打`, '3B_OF': `${DIR_ZH[pos] || ''}三壘安打`, HR: `${DIR_ZH[pos] || ''}全壘打！飛行 ${Math.round(ev.rl || 0)} 公尺`,
    E_C: `${POS_ZH[pos] || ''} ${fn} 接球失誤`, E_T: `${POS_ZH[pos] || ''} ${fn} 傳球失誤`, E_O: `${POS_ZH[pos] || ''} ${fn} 掉球失誤` }[res];
  const e = { k: 'pa', sci: true, batter: B.n, bh: B.b, pitcher: P.n, ctl: pit.ctl, sk: SK, vel: pit.vel, pw: PW, tired: x.over, power: !!power, grind: x.grind, hnr: x.hnr, focus: x.focus, eco: x.eco, hurt: !!x.hurt && !flat, phurt: isHurt(s, D.pitcher) && !flat, cold: x.ctlCold && !flat, flat,
    res, pos, fname: fn, text: hd ? `${hd} → ${short}` : short, hbp: ev.res === 'HBP',
    sd: { R0: ev.R0, sh: ev.sh, zone: ev.zone, tb4: ev.tb4, D2: ev.D2, A: ev.A, dev: ev.dev != null ? Math.round(ev.dev * 10) / 10 : null, base: ev.base, D3: ev.D3, W: ev.W, dc: ev.dc, dp: ev.dp, th: ev.th != null ? Math.round(ev.th * 10) / 10 : null, kmh: ev.kmh != null ? Math.round(ev.kmh) : null, phi: ev.phiDeg != null ? Math.round(ev.phiDeg) : null, type: ev.type, rl: ev.rl != null ? Math.round(ev.rl) : null, txt: ev.txt }, A: ev.AN };
  if (res.startsWith('E_')) e.err = res === 'E_T' ? 'T' : res === 'E_O' ? 'O' : 'C';
  for (let i = s.ev.length - 1, n = 0; i >= 0; i--) if (s.ev[i].A && ++n >= 3) { delete s.ev[i].A; delete s.ev[i].pre; }   // 動畫資料只留最近幾球（存檔不要太大）
  if (pos && res !== 'HR') { const F = boxF(s, d, D.field[pos] || D.pitcher, pos); F[0]++; if (res === 'GO' || res === 'FLY' || res === 'POP') F[1]++; if (e.err) F[4] = (F[4] || 0) + 1; }
  emit(s, e); sciStart(s, e, bt, pk);
  s.ctx = { bt, pos, d2: null, res, hnr: x.hnr ? s.bases[0] : null, scoop: false, sci: pk };
  return finishPA(s);
}
function bat(s, mode) {
  const flat = isPP(s.teams[defT(s)].pitcher);   // 野手投球：平骰＋打者兩顆骰 +PP_BAT（2026/12/11）——打者技巧、力量、戰術加減，投手控球、球威、疲勞都不算。純平骰時野手投手比真投手還難打（夢幻池每打席失分 0.125 vs 0.156），+5 約 1.3 倍
  if (flat && (mode === 'power' || mode === 'grind')) mode = 'bat';
  const power = mode === 'power', grind = mode === 'grind', hnr = mode === 'hitrun' && s.bases[0] && !s.bases[1];
  s.stole = false;
  const d = defT(s), o = offT(s), D = s.teams[d], O = s.teams[o];
  const bt = curBatter(s); O.li++; s.lastPA = { t: o, li: O.li, bt };
  const B = PL[bt], P = PL[D.pitcher], tb = P.tb;
  let [ctl, vel, over] = fatigue(s, d); const ctlCold = coldPen(s, D.pitcher) > 0;
  if (flat) { ctl = 0; vel = 0; over = 0; }
  const focus = s.focusArm === d && focusOK(s, d); s.focusArm = null;   // 專注投球：控球、球威 +2，多耗體力
  if (focus) { ctl += FOCUS_UP; vel += FOCUS_UP; say(s, `${P.n} 專注投球！`); }
  const eco = !focus && !grind && s.ecoArm === d && focusOK(s, d); s.ecoArm = null;   // 對方纏鬥時省力投球沒有用
  if (eco) { ctl -= ECO_CTL; vel -= ECO_VEL; say(s, `${P.n} 省力投球`); }
  warmTick(s);
  if (s.season) staUse(s, d, (grind ? grindU(s, D.pitcher) : eco ? ECO_U : 1) + (focus ? FOCUS_U : 0) + (rispP(s) ? RISP_U : 0));
  else D.bf += (grind ? 2 : eco ? ECO_U : 1) + (focus ? FOCUS_U : 0) + (rispP(s) ? RISP_U : 0);   // 非季賽模式（可投人次）：同一套耗損，畫面 ×3 顯示
  const px0 = boxP(s, d, D.pitcher); px0.bf++; if (grind) px0.grind = (px0.grind || 0) + 1; if (focus) px0.focus = (px0.focus || 0) + 1; s.pa++;   // 干擾：比賽中算 3 人次
  const hurt = isHurt(s, bt) ? 1 : 0, hSk = hurtCut(s, bt, B.sk, HURT_F), hPw = hurtCut(s, bt, B.pw, HURT_F);
  const SK = flat ? PP_BAT : B.sk - hSk + intelSk(s, o, d) - (power ? POW_SK : grind ? 10 : hnr ? HNR_SK : 0), PW = flat ? PP_BAT : B.pw - hPw + (power ? POW_PW : grind ? -10 : hnr ? -HNR_PW : 0);
  if (hnr) say(s, `打帶跑！${PL[s.bases[0]].n} 投手一出手就起跑`);
  /* 2026/12/15 打席核心（所有模式同一套）：
     ① 投打能力差封頂：技巧 − 控球、力量 − 球威各最多 ±25（三國武將球池不封頂）；情境加減（強振、專注、省力、疲勞、帶傷、干擾、熱身不足……）在封頂之外另算
     ② 技巧差平移落點表：差值的一半（最多 ±10 格）——打者強：三振區變小、四壞區變大、守備區往左移；投手強反過來
     ③ 保底：第一顆骰原始點數 1–3 一定三振、98–99 一定四壞、100 一定觸身球（取代原本「四壞有 10% 是觸身」） */
  const sgP = !!(s.libs && s.libs.includes('sg'));
  const b1 = flat ? 0 : B.sk - P.ctl, b2 = flat ? 0 : B.pw - P.vel;
  const c1 = sgP ? b1 : Math.max(-DIFF_CAP, Math.min(DIFF_CAP, b1)), c2 = sgP ? b2 : Math.max(-DIFF_CAP, Math.min(DIFF_CAP, b2));
  const sh = flat ? 0 : Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, Math.trunc(c1 / 2)));
  const tbS = shiftTb(tb, sh);
  if (s.sci && sciGet()) return batSci(s, { B, P, SK: SK + (power ? POW_SK : 0), PW: PW - (power ? POW_PW : 0), ctl, vel, over, flat, power, grind, hnr, focus, eco, hurt, ctlCold, d, o, D, O, bt });   // 科學擲骰（2026/12/17）
  const r1 = d100(s), d1 = r1 - ctl + SK - (b1 - c1);
  const e = { k: 'pa', batter: B.n, bh: B.b, pitcher: P.n, r1, ctl, sk: SK, d1, tired: over, tb: tbS, tb0: tb, sh, cap1: b1 - c1, cap2: b2 - c2, power: !!power, grind, hnr, focus, eco, hurt: !!hurt && !flat, phurt: isHurt(s, D.pitcher) && !flat, cold: ctlCold && !flat, flat };
  let res, pos = null, d2 = null, extra = 0;
  if (r1 <= FLOOR_K) { res = 'K'; e.floor = 'K'; }
  else if (r1 === 100) { res = 'BB'; e.hbp = true; e.floor = 'HBP'; }
  else if (r1 >= 100 - FLOOR_BB) { res = power ? 'K' : 'BB'; e.floor = 'BB'; }
  else if (d1 <= 0 || d1 <= tbS.K[1]) res = 'K';
  else if (d1 > 100) { pos = pick(s, ['LF', 'CF', 'RF']); extra = d1 - 100; }
  else if (d1 >= tbS.BB[0]) res = power ? 'K' : 'BB';   // 強振見球就揮：四壞球區也算三振（2026/12/11）
  else pos = POS.find(q => tbS[q] && tbS[q][0] <= d1 && d1 <= tbS[q][1]) || (d1 < (tbS.BB[0] + tbS.K[1]) / 2 ? 'C' : 'RF');
  e.zone = res || pos; e.over100 = extra;
  if (!res) {
    const r2 = d100(s); d2 = r2 - vel + PW + extra - (b2 - c2);
    const nat = r2 === 100;   // 第二顆骰到 100（2026/12/08）：不扣球威，內野直接二壘安打、外野直接全壘打，給弱棒一條生路（捕手區照舊最多一壘安打）
    if (nat) d2 = Math.max(d2, 100);
    const f = fielder(s, pos), [lo, hi] = rangeAt(s, f, pos), inf = !!INF[pos];
    Object.assign(e, { r2, vel, pw: PW, extra, d2, lo, hi, fname: f.n, pos, nat, al: alignOK(s) ? align(s).of + (align(s).inf ? 'I' : '') : '' });
    if (nat) res = pos === 'C' ? '1B_OVER' : inf ? '2B_IF' : 'HR';
    else if (d2 <= 0) res = inf ? 'POP' : 'FLY';
    else if (d2 >= 100) res = pos === 'C' ? '1B_OVER' : inf ? '2B_IF' : 'HR';   // 捕手區最多一壘安打
    else if (d2 >= lo && d2 <= hi) res = inf ? 'GO' : 'FLY';
    else if (d2 < lo) res = inf ? '1B_IF' : '1B_OF';
    else res = inf ? '1B_OVER' : '2B_OF';
  }
  const er = (res === 'GO' || res === 'FLY' || res === 'POP') ? errCheck(s, pos, res, d2) : null;   // 本來會出局的球：擲失誤骰
  if (er) { e.base = res; res = er.res; Object.assign(e, { ev: er.v, er1: er.roll, efn: er.fname }); if (er.kind !== 'S') e.err = er.kind; if (er.scoop) e.scoop = er.scoop; }
  e.res = res; e.text = er ? er.text : e.hbp ? '觸身球' : resText(res, pos, d2);
  const dv = s.season && pos ? diveChance(res, pos, d2, e.lo, e.hi) : null;
  if (dv) { const f = fielder(s, pos); e.dive = dv.diff; e.text = `${DIR_ZH[pos] || ''}的強勁擊球，${f.n} 有機會撲接！`; }
  else if (pos && res !== 'HR') { const F = boxF(s, d, D.field[pos], pos); F[0]++; if (res === 'GO' || res === 'FLY' || res === 'POP') F[1]++; if (e.err) F[4] = (F[4] || 0) + 1; }
  emit(s, e);
  s.ctx = { bt, pos, d2, res, hnr: hnr ? s.bases[0] : null, scoop: !!(er && er.kind === 'S') };
  if (dv) {
    s.ctx.dive = dv;
    s.pending = { type: 'dive', team: d, options: [{ a: true, label: '撲接', sub: `擊球方 +${dv.diff * 10}（超出守備範圍 ${dv.diff} 點 ×10）・不管接沒接到都要擲受傷骰`, p: 1 - pWin(dv.diff * 10, 0) }, { a: false, label: '不撲接', sub: resText(res, pos, d2) }] };
    return;
  }
  return finishPA(s);
}
/* 失誤檢定（2026/12/11）：本來會出局的球擲百分骰，≤ 失誤值就是失誤。界外飛球不檢定（掉了也只是好球）。
   外野飛球掉球（E_O）。內野：一壘手一律接球失誤；捕手區傳球失誤 7 成；其他內野手接球、傳球各 5 成。
   傳球失誤先由一壘手用他的守備範圍擲骰救球：範圍內＝救起來（打者照樣出局，kind 'S'），範圍外＝傳球失誤成立（E_T）。 */
function errCheck(s, pos, res, d2) {
  const fair = res === 'GO' || (res === 'FLY' && (d2 > 0 || pos === 'CF')) || (res === 'POP' && MID[pos]);
  if (!fair) return null;
  const f = fielder(s, pos), easy = res === 'POP' || d2 <= 0;
  const v = errVal(s, f, pos, easy), roll = d100(s);
  if (roll > v) return null;
  const dz = DIR_ZH[pos], o = { v, roll, fname: f.n, pos };
  if (res === 'FLY' && OFp[pos]) return Object.assign(o, { kind: 'O', res: 'E_O', text: `${dz}${d2 <= 0 ? '小飛球' : '飛球'}，${f.n} 掉球失誤！` });
  if (res !== 'GO') return Object.assign(o, { kind: 'C', res: 'E_C', text: `${dz}小飛球，${f.n} 漏接失誤！` });
  const thr = pos === '1B' ? false : pos === 'C' ? rnd(s) < 0.7 : rnd(s) < 0.5;
  if (!thr) return Object.assign(o, { kind: 'C', res: 'E_C', text: `${dz}滾地球，${f.n} 接球失誤！` });
  const f1 = fielder(s, '1B'), [lo, hi] = rangeAt(s, f1, '1B'), r = d100(s);
  o.scoop = { roll: r, lo, hi, name: f1.n, ok: r >= lo && r <= hi };
  if (o.scoop.ok) return Object.assign(o, { kind: 'S', res: 'GO', text: `${dz}滾地球，${f.n} 傳球偏了，一壘手 ${f1.n} 把球救起來！` });
  return Object.assign(o, { kind: 'T', res: 'E_T', text: `${dz}滾地球，${f.n} 傳球失誤，球滾到界外區！` });
}
/* 失誤送壘：接球失誤＝打者一壘、被迫進壘的跑者推進一個壘；傳球失誤＝打者二壘、跑者全部推進兩個壘；外野掉球＝打者一壘、跑者全部推進一個壘。
   打點：只有三壘跑者在兩出局前回來才算（本來滾地球、高飛犧牲打也回得來）。自責分：這個失誤本來是出局（s.eo +1），打者是非自責跑者 */
function errorAdvance(s, kind, bt) {
  const b = s.bases, rbi3 = s.outs < 2 ? bt : null;
  s.eo = (s.eo || 0) + 1; (s.ue || (s.ue = {}))[bt] = 1;
  if (kind === 'C') {
    const loaded = b[0] && b[1] && b[2];
    forceAdvance(s, bt, loaded ? rbi3 : null);
    return;
  }
  const n = kind === 'T' ? 2 : 1, nb = [null, null, null];
  for (let i = 2; i >= 0; i--) if (b[i]) { const j = i + n; if (j >= 3) scoreRun(s, b[i], i === 2 ? rbi3 : null); else nb[j] = b[i]; }
  nb[n - 1] = bt; s.bases = nb;
}
/* 撲接（季賽）：內野球超過守備範圍上限 5 點以內；外野球低於下限或超過上限 5 點以內 */
function diveChance(res, pos, d2, lo, hi) {
  if (res === '1B_OVER' && pos !== 'C' && d2 - hi <= 5) return { diff: d2 - hi };
  if (res === '1B_OF' && lo - d2 <= 5) return { diff: lo - d2 };
  if (res === '2B_OF' && d2 - hi <= 5) return { diff: d2 - hi };
  return null;
}
/* 受傷：table＝[[機率, 休息場數], ...]；休息 0 場＝當場退場而已 */
function hurt(s, t, id, games, why) {
  say(s, `${PL[id].n} ${why}受傷${games > 0 ? `，之後要休息 ${games} 場` : '，必須退場'}`, 'bad');
  emit(s, { k: 'amb', t, id });   // 救護車動畫
  if (PL[id].kind === 'P' && s.teams[t].pitcher === id) (s.pInj || (s.pInj = [])).push({ t, id });
  else (s.injOut || (s.injOut = [])).push({ t, id });
  (s.inj || (s.inj = [])).push({ t, id, games, why });
}
/* 先擲「會不會受傷」，受傷了再擲要休息幾天：1～6 天，越多天機率越低 */
const REST_W = [35, 25, 17, 11, 7, 5];   // 休息 1、2、3、4、5、6 天的機率（%）
function restDays(s) { let r = rnd(s) * 100; for (let i = 0; i < REST_W.length; i++) { r -= REST_W[i]; if (r < 0) return i + 1; } return 6; }
function injRoll(s, t, id, p, why) {
  if (!id || (s.inj || []).some(x => x.id === id)) return false;
  if (rnd(s) >= p) return false;
  hurt(s, t, id, restDays(s), why); return true;
}
const INJ_STEAL = 0.01, INJ_HOME = 0.015, INJ_HBP = 0.1;   // 盜壘 1%、本壘攻防 1.5%（跑者和守備員各自擲）、觸身球 10%
function diveResolve(s, go) {
  const c = s.ctx, dv = c.dive, d = defT(s), f = fielder(s, c.pos), inf = !!INF[c.pos];
  if (!go) { const F = boxF(s, d, f.id, c.pos); F[0]++; return finishPA(s); }
  const safe = duel(s, '撲接', c.bt, dv.diff * 10, `${POS_ZH[c.pos]} ${f.n}`, 0, `超出守備範圍 ${dv.diff} 點 ×10`, ['擊球', '撲接']);
  const F = boxF(s, d, f.id, c.pos); F[0]++;
  if (!safe) { F[1]++; c.res = inf ? 'GO' : 'FLY'; c.dove = true; }
  else if (c.res === '2B_OF') { c.res = '3B_OF'; say(s, '球從手套旁邊溜過，變成三壘安打！', 'good'); }
  // 受傷骰：1–85 沒事、86–95 退場、96–98 退場並休息 1 場、99 休息 2 場、100 休息 3 場
  const r = d100(s), games = r <= 85 ? -1 : r <= 95 ? 0 : r <= 98 ? 1 : r <= 99 ? 2 : 3;   // 2026/12/12 調降：受傷 30% → 15%
  if (games < 0) say(s, `受傷骰 ${r}：${f.n} 沒事`);
  else {
    say(s, `受傷骰 ${r}：${f.n} ${games === 0 ? '受傷，必須退場' : `受傷退場，之後要休息 ${games} 場`}`, 'bad');
    emit(s, { k: 'amb', t: d, id: f.id });   // 救護車動畫
    (s.injOut || (s.injOut = [])).push({ t: d, id: f.id });
    (s.inj || (s.inj = [])).push({ t: d, id: f.id, games });
  }
  return finishPA(s);
}
/* 受傷退場：下一個打席前自動由板凳最適合的野手接替 */
function injCands(s, x) {
  const T = s.teams[x.t], pos = Object.keys(T.field).find(k => T.field[k] === x.id);
  return { pos, cand: T.bench.filter(id => PL[id].kind === 'F').sort((a, b) => pos === 'DH' ? batVal(PL[b]) - batVal(PL[a]) : fitVal(PL[b], pos) - fitVal(PL[a], pos)) };
}
function injSubIn(s, x, pos, nid) {
  const T = s.teams[x.t], slot = T.order.indexOf(x.id);
  T.order[slot] = nid; T.field[pos] = nid; T.bench.splice(T.bench.indexOf(nid), 1); T.removed.push(x.id); boxB(s, x.t, nid);
  s.bases = s.bases.map(r => r === x.id ? nid : r);   // 受傷的人在壘上：換上的人接著跑
  say(s, `${s.names[x.t]}：${PL[x.id].n} 因傷退場，由 ${PL[nid].n} 接替${POS_ZH[pos]}`, 'bad');
}
/* 受傷退場：電腦隊伍自動換最適合的人；玩家的球隊跳出選單自己選。回傳 true 代表在等玩家選人 */
function injurySubs(s) {
  while (s.injOut && s.injOut.length) {
    const x = s.injOut[0], T = s.teams[x.t];
    if (T.order.indexOf(x.id) < 0) { s.injOut.shift(); continue; }
    const { pos, cand } = injCands(s, x);
    if (!pos) { s.injOut.shift(); continue; }
    if (!cand.length) { s.injOut.shift(); markHurt(s, x.id); say(s, `板凳沒有野手，${PL[x.id].n} 只好帶傷繼續上場（所有數據打五折、失誤值加倍）`, 'bad'); continue; }
    if (s.human[x.t]) {
      s.pending = { type: 'injsub', team: x.t, inj: PL[x.id].n, pos: POS_ZH[pos], options: cand.map(id => { const q = PL[id], [lo, hi] = pos === 'DH' ? [0, 0] : fieldRange(q, pos), rw = hi - lo; return { a: id, label: q.n, sub: `${POS_ZH[pos]}範圍 ${rw} ・技 ${q.sk} 力 ${q.pw} 速 ${q.sp}` }; }) };
      return true;
    }
    s.injOut.shift(); injSubIn(s, x, pos, cand[0]);
  }
  return false;
}
function injSubResolve(s, nid) {
  const x = s.injOut.shift(), { pos } = injCands(s, x);
  injSubIn(s, x, pos, nid);
  return prePA(s);
}
function fitVal(p, pos) { const [lo, hi] = fieldRange(p, pos); return (p.pos.includes(pos) ? 100 : 0) + (pos === 'C' && !p.pos.includes('C') ? -200 : 0) + (hi - lo) + batVal(p) * 0.2; }
function finishPA(s) {
  const c = s.ctx, res = c.res, pos = c.pos, bt = c.bt, d = defT(s), o = offT(s), D = s.teams[d], O = s.teams[o], B = PL[bt];
  const bx = boxB(s, o, bt), px = boxP(s, d, D.pitcher), b = s.bases;
  if (res !== 'BB') bx.ab++;
  // 投手疲勞受傷：剩下的體力低於 20% 每位打者 0.2%，透支（低於 0）每位打者 1%；受傷的投手立刻換下
  if (!isPP(D.pitcher)) { const z = staZone(s, d);
    if (z === 3) injRoll(s, d, D.pitcher, 0.01, '體力透支');
    else if (z === 2) injRoll(s, d, D.pitcher, 0.002, '疲勞投球'); }
  switch (res) {
    case 'K': bx.k++; px.k++; addOut(s); if (c.hnr) hnrK(s); return after(s);
    case 'BB': {
      bx.bb++; px.bb++;
      if (c.hbp) { bx.hbp = (bx.hbp || 0) + 1; px.hbp = (px.hbp || 0) + 1; say(s, `觸身球！${PL[bt].n} 保送上一壘`, 'bad'); forceAdvance(s, bt, bt); injRoll(s, o, bt, INJ_HBP, '被觸身球打中'); return after(s); }
      forceAdvance(s, bt, bt); return after(s); }
    case 'POP': addOut(s); return after(s);
    case 'FLY': addOut(s); if (c.hnr && OFp[pos]) hnrBack(s); return flyAfter(s);
    case 'GO': return groundOut(s);
    case 'E_C': case 'E_T': case 'E_O': {   // 失誤上壘：算打數，不算安打
      bx.roe = (bx.roe || 0) + 1;
      errorAdvance(s, res === 'E_C' ? 'C' : res === 'E_T' ? 'T' : 'O', bt);
      say(s, res === 'E_C' ? `${B.n} 因失誤上一壘` : res === 'E_T' ? `${B.n} 趁傳球失誤跑上二壘，跑者各推進兩個壘` : `${B.n} 因失誤上一壘，跑者各推進一個壘`, 'good');
      return after(s); }
    case '1B_IF': {   // 內野安打：被迫進壘的跑者推進；右半邊（一壘、二壘方向）的滾地球，二壘跑者沒被迫也會推進到三壘（跟滾地球出局一樣）
      bx.h++; px.h++;
      const r2 = !b[0] && b[1] && !b[2] && (pos === '1B' || pos === '2B') ? b[1] : null;
      forceAdvance(s, bt, bt);
      if (r2) { s.bases[2] = r2; s.bases[1] = null; say(s, `${PL[r2].n} 趁右半邊滾地球推進到三壘`); }
      return after(s); }
    case '1B_OF': case '1B_OVER': {
      bx.h++; px.h++; advanceAll(s, 1, bt);
      s.ctx.of = OFp[pos] ? pos : (HIT_DIR[pos] || pick(s, ['LF', 'CF', 'RF'])); s.ctx.hit = 1;
      if (c.hnr && s.bases[1] === c.hnr && !s.bases[2]) { s.bases[2] = c.hnr; s.bases[1] = null; say(s, `打帶跑成功，${PL[c.hnr].n} 一口氣跑上三壘！`, 'good'); return placeBatter(s); }
      return extraOffer(s);
    }
    case '2B_IF': case '2B_OF': {
      bx.h++; bx.d++; px.h++; advanceAll(s, 2, bt);
      s.ctx.of = OFp[pos] ? pos : (HIT_DIR[pos] || pick(s, ['LF', 'CF', 'RF'])); s.ctx.hit = 2;
      if (c.hnr && s.bases[2] === c.hnr) { s.bases[2] = null; scoreRun(s, c.hnr, bt); say(s, `打帶跑成功，${PL[c.hnr].n} 從一壘一路跑回本壘！`, 'good'); return placeBatter(s); }
      return extraOffer(s);
    }
    case '3B_OF': {
      bx.h++; bx.d++; bx.t = (bx.t || 0) + 1; px.h++; advanceAll(s, 3, bt); s.bases[2] = bt;
      return after(s);
    }
    case 'HR': {
      bx.h++; bx.hr++; px.h++; px.hr++;
      if (b[0] && b[1] && b[2]) { s.notes.push({ k: 'gslam', t: o, id: bt }); say(s, `${B.n} 滿貫全壘打！`, 'good'); }
      for (let i = 2; i >= 0; i--) if (b[i]) scoreRun(s, b[i], bt);
      s.bases = [null, null, null]; scoreRun(s, bt, bt);
      s.notes.push({ k: 'hr', t: o, id: bt, inn: s.inning });
      if (O.li === 1) { s.notes.push({ k: 'leadhr', t: o, id: bt }); say(s, `${B.n} 首打席就開轟！`, 'good'); }
      return after(s);
    }
  }
}
function resText(res, pos, d2) {
  const dz = pos ? DIR_ZH[pos] : '';
  switch (res) {
    case 'K': return '三振出局';
    case 'BB': return '四壞球保送';
    case 'POP': return MID[pos] ? `${dz}鳥飛接殺` : `${dz}界外接殺`;
    case 'FLY': return d2 <= 0 ? (pos === 'CF' ? '中外野鳥飛接殺' : `${dz}界外接殺`) : `${dz}飛球接殺`;
    case 'GO': return `${dz}滾地球`;
    case 'E_C': return `${dz}失誤（接球）`;
    case 'E_T': return `${dz}失誤（傳球）`;
    case 'E_O': return `${dz}掉球失誤`;
    case '1B_IF': return `${dz}內野安打`;
    case '1B_OF': return `${dz}鳥飛安打`;
    case '1B_OVER': return pos === 'C' ? '沿著邊線滾出去的安打，捕手來不及處理' : `飛越${POS_ZH[pos]}的一壘安打`;

    case '2B_IF': return pos === 'C' ? '沿著邊線強勁滾出的二壘安打' : `${dz}強勁穿越的二壘安打`;
    case '3B_OF': return `${POS_ZH[pos]}旁邊溜過的三壘安打`;
    case '2B_OF': return `飛過${POS_ZH[pos]}頭頂的二壘安打`;
    case 'HR': return `${dz}全壘打！`;
  }
}

/* 打帶跑失敗：三振時跑者已經在半路，捕手直接傳二壘；外野飛球接殺時跑者要趕回一壘 */
function hnrK(s) {
  const c = s.ctx, b = s.bases, o = offT(s), r = c.hnr;
  if (s.outs >= 3 || b[0] !== r) return;
  b[0] = null;
  if (duel(s, '打帶跑：三振後盜二壘', r, PL[r].sp, `捕手 ${fielder(s, 'C').n}`, arm(s, 'C'))) { b[1] = r; boxB(s, o, r).sb++; say(s, `打者三振，但 ${PL[r].n} 盜壘成功`, 'good'); }
  else { addOut(s); boxB(s, o, r).cs++; say(s, `三振加阻殺，${PL[r].n} 在二壘出局，雙殺！`, 'bad'); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
}
function hnrBack(s) {
  const c = s.ctx, b = s.bases, r = c.hnr, f = fielder(s, c.pos);
  if (s.outs >= 3 || b[0] !== r) return;
  if (duel(s, '打帶跑：趕回一壘', r, PL[r].sp - HNR_BACK, `${POS_ZH[c.pos]} ${f.n}`, arm(s, c.pos), `跑者已經衝出去 −${HNR_BACK}`)) say(s, `${PL[r].n} 及時趕回一壘`);
  else { b[0] = null; addOut(s); say(s, `${PL[r].n} 來不及回壘，雙殺！`, 'bad'); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
}

/* 外野接殺後觸壘起跑 */
function flyAfter(s) {
  const c = s.ctx, b = s.bases;
  if (s.outs >= 3 || !OFp[c.pos]) return after(s);
  const shallow = c.d2 <= 49, a0 = arm(s, c.pos) + (shallow ? 30 : 0);
  if (b[2] && c.dove) {   // 撲接接殺：外野手倒地，三壘跑者不用對決直接回本壘
    const r = b[2]; b[2] = null;
    if (b[1]) { b[2] = b[1]; b[1] = null; }
    scoreRun(s, r, c.bt); const bx = boxB(s, offT(s), c.bt); bx.ab--; bx.sf++;
    say(s, `外野手撲倒在地，${PL[r].n} 輕鬆跑回本壘！`, 'good');
    return after(s);
  }
  if (c.sci && (b[2] || b[1])) {   // 科學擲骰：接殺點離本壘（三壘）的距離、接球姿勢
    const Z = sciGet(), to = b[2] ? 'H' : '3B', r = b[2] || b[1], m = Z.runMod('tag', c.sci, to, s.outs), a = arm(s, c.pos) + m.armAdd;
    c.tag = { from: b[2] ? 2 : 1, arm: a, run: m.runAdd, note: m.note };
    s.pending = { type: 'tag', team: offT(s), options: [{ a: true, label: b[2] ? '三壘跑者回本壘' : '二壘跑者衝三壘', sub: m.note, p: pWin(spd(s, r) + m.runAdd, a) }, { a: false, label: '不跑' }] };
    return;
  }
  if (b[2]) {
    const dep = (50 - c.d2) * 2, a3 = arm(s, c.pos) + dep;   // 飛球深度：第二顆骰子比 50 每少 1 點肩膀 +2、每多 1 點 −2
    const dn = `飛球深度 ${c.d2}：肩膀 ${dep >= 0 ? '+' : '−'}${Math.abs(dep)}`;
    c.tag = { from: 2, arm: a3, note: [dn, ofBonus(s, c.pos) ? '外野趨前 +30' : ''].filter(Boolean).join('、') };
    s.pending = { type: 'tag', team: offT(s), options: [{ a: true, label: `三壘跑者回本壘`, sub: `跑者 +${SF_BONUS}・${dn}`, p: pWin(spd(s, b[2]) + SF_BONUS, a3) }, { a: false, label: '不跑' }] };
    return;
  }
  if (b[1]) {
    const base = { LF: 60, CF: 50, RF: 40 }[c.pos], dep2 = (base - c.d2) * 2, a2 = arm(s, c.pos) + dep2;   // 衝三壘：左 60、中 50、右 40 為基準，每點 ±2
    const dn2 = `飛球深度 ${c.d2}（${POS_ZH[c.pos]}基準 ${base}）：肩膀 ${dep2 >= 0 ? '+' : '−'}${Math.abs(dep2)}`;
    c.tag = { from: 1, arm: a2, note: [dn2, ofBonus(s, c.pos) ? '外野趨前 +30' : ''].filter(Boolean).join('、') };
    s.pending = { type: 'tag', team: offT(s), options: [{ a: true, label: '二壘跑者衝三壘', sub: dn2, p: pWin(spd(s, b[1]), a2) }, { a: false, label: '不跑' }] };
    return;
  }
  return after(s);
}
function tagResolve(s, go) {
  const c = s.ctx, b = s.bases, o = offT(s);
  if (go) {
    const f = fielder(s, c.pos);
    if (c.tag.from === 2) {
      const r = b[2]; b[2] = null;
      if (b[1]) { b[2] = b[1]; b[1] = null; }
      const sfb = c.tag.run != null ? c.tag.run : SF_BONUS;
      if (duel(s, '高飛犧牲打：回本壘', r, PL[r].sp + sfb, `${POS_ZH[c.pos]} ${f.n}`, c.tag.arm, (c.tag.run != null ? [c.tag.note] : [`跑者 +${SF_BONUS}`, c.tag.note]).filter(Boolean).join('、'))) {
        scoreRun(s, r, c.bt); const bx = boxB(s, o, c.bt); bx.ab--; bx.sf++;
      } else { addOut(s); say(s, `${PL[r].n} 在本壘被觸殺，雙殺！`, 'bad'); }
    } else {
      const r = b[1]; b[1] = null;
      if (duel(s, '觸壘起跑：衝三壘', r, PL[r].sp + (c.tag.run || 0), `${POS_ZH[c.pos]} ${f.n}`, c.tag.arm, c.tag.note)) b[2] = r;
      else { addOut(s); say(s, `${PL[r].n} 在三壘被觸殺`, 'bad'); }
    }
  }
  return after(s);
}

/* 內野滾地球 */
/* 內野滾地球傳本壘：第二顆骰子離 50 每差 1 點，守備員處理時間變長，肩膀 −1 */
function homeArm(s, c) {
  if (c.sci) { const g = sciG(s, c); return arm(s, c.pos) + Math.round((g.r3 - g.tH) * SCI_TK); }
  return arm(s, c.pos) + (align(s).inf ? 30 : 0) - Math.abs((c.d2 || 50) - 50);
}
function sciG(s, c) {   // 科學擲骰的滾地球時間：傳本壘、傳二壘、轉傳一壘 vs 跑者
  if (c.sg) return c.sg;
  const Z = sciGet(), b = s.bases, k = c.sci, P0 = Z.P;
  const tH = Z.thrT(k, 'H'), t2 = Z.thrT(k, '2B'), pv = c.pos === '3B' || c.pos === 'SS' ? '2B' : 'SS', pf = fielder(s, pv), pthr = Z.fielderOf(pv, pf).thr;
  const t1 = t2 + P0.dpPivot + Z.LEG / pthr, trB = k.trun != null ? k.trun : Z.runT(PL[c.bt]);
  const r3 = b[2] ? Z.runnerT(PL[b[2]], 1) : 9, r1 = b[0] ? Z.runnerT(PL[b[0]], 1, c.hnr ? 1.2 : 0) : 9;
  return (c.sg = { tH, t2, t1, trB, r3, r1, pv });
}
const sciNote = (a, b) => `傳球 ${a.toFixed(2)} 秒 vs 跑者 ${b.toFixed(2)} 秒（守方 ${b - a >= 0 ? '+' : '−'}${Math.abs(Math.round((b - a) * SCI_TK))}）`;
const dpB2 = pos => pos === '2B' || pos === 'SS' ? 70 : 50;   // 雙殺傳二壘：二遊 +70、一三壘手 +50
/* 雙殺跑一壘：左打者離一壘較近，跑者 +5（左右開弓的打者面對右投時站左打席） */
const LEFT_DP = 5;
function dpLefty(s, bt) { const b = PL[bt].b; return b === 'L' || (b === 'S' && PL[s.teams[defT(s)].pitcher].th !== 'L'); }
function dpRunAtt(s, bt) { return PL[bt].sp + (dpLefty(s, bt) ? LEFT_DP : 0); }
function groundOut(s) {
  const b = s.bases, c0 = s.ctx;
  if (c0.scoop) { if (b[2] && !(b[0] && b[1])) c0.go3 = false; return groundResolve(s, 'first'); }   // 一壘手救起暴傳：就是傳一壘的出局，三壘跑者沒被迫就留在三壘
  if (s.outs === 2 || (!b[0] && !b[2])) return groundResolve(s, 'first');
  // 三壘有人、沒被迫進壘：先問進攻方三壘跑者要不要衝本壘
  if (b[2] && !(b[0] && b[1]) && c0.go3 == null) {
    const off = Math.abs((c0.d2 || 50) - 50);
    if (c0.sci) { const g = sciG(s, c0); s.pending = { type: 'go_run', team: offT(s), options: [{ a: true, label: '三壘跑者衝本壘', sub: `傳本壘：${sciNote(g.tH, g.r3)}`, p: pWin(spd(s, b[2]), homeArm(s, c0)) }, { a: false, label: '留在三壘' }] }; return; }
    s.pending = { type: 'go_run', team: offT(s), options: [{ a: true, label: '三壘跑者衝本壘', sub: `傳本壘時：${POS_ZH[c0.pos]}肩膀 −${off}（球離 50 差 ${off}）${align(s).inf ? '、內野趨前 +30' : ''}`, p: pWin(spd(s, b[2]), homeArm(s, c0)) }, { a: false, label: '留在三壘' }] };
    return;
  }
  if (b[2] && b[0] && b[1]) c0.go3 = true;
  if (c0.go3 === false && !b[0]) return groundResolve(s, 'first');
  const c = s.ctx, left = c.pos === '3B' || c.pos === 'SS', pivot = left ? '2B' : 'SS';
  c.pivot = pivot;
  const ops = [{ a: 'first', label: '穩穩傳一壘', sub: b[0] && c.hnr ? '對方打帶跑，一壘跑者已經起跑，來不及抓雙殺' : undefined }];
  if (b[0] && !c.hnr) ops.push({ a: 'dp', label: `抓雙殺（${POS_ZH[pivot]}轉傳一壘）`, sub: `傳二壘肩膀 +${dpB2(c.pos)}、轉傳一壘 +20${dpLefty(s, c.bt) ? `、左打跑者 +${LEFT_DP}` : ''}`, p: (1 - pWin(spd(s, b[0]), arm(s, c.pos) + dpB2(c.pos))) * (1 - pWin(dpRunAtt(s, c.bt), arm(s, pivot) + 20)) });
  if (b[2] && c.go3 !== false) ops.push({ a: 'home', label: `傳本壘抓三壘跑者${align(s).inf ? '（內野趨前 +30）' : ''}`, sub: `球離 50 差 ${Math.abs((c.d2 || 50) - 50)}：肩膀 −${Math.abs((c.d2 || 50) - 50)}`, p: 1 - pWin(spd(s, b[2]), homeArm(s, c)) });
  if (c.sci) {   // 科學擲骰：用傳球時間 vs 跑者時間換算肩膀加減
    const g = sciG(s, c);
    for (const o of ops) {
      if (o.a === 'dp') { o.sub = `傳二壘：${sciNote(g.t2, g.r1)}；轉傳一壘：${sciNote(g.t1, g.trB)}`; o.p = (1 - pWin(spd(s, b[0]), sciDp(s, c, 1))) * (1 - pWin(PL[c.bt].sp, sciDp(s, c, 2))); }
      if (o.a === 'home') { o.label = '傳本壘抓三壘跑者'; o.sub = `傳本壘：${sciNote(g.tH, g.r3)}`; }
    }
  }
  s.pending = { type: 'go_def', team: defT(s), options: ops };
}
function sciDp(s, c, step) { const g = sciG(s, c); return step === 1 ? arm(s, c.pos) + Math.round((g.r1 - g.t2) * SCI_TK) : arm(s, c.pivot) + Math.round((g.trB - g.t1) * SCI_TK); }
function groundResolve(s, ch) {
  const c = s.ctx, b = s.bases, o = offT(s), r1 = b[0], r2 = b[1], r3 = b[2];
  const right = c.pos === '1B' || c.pos === '2B';
  if (ch === 'first' && c.dove) {
    c.dove = false;
    const f1 = fielder(s, c.pos);
    if (duel(s, '撲接後傳一壘', c.bt, PL[c.bt].sp, `${POS_ZH[c.pos]} ${f1.n}`, arm(s, c.pos), '撲接後起身傳球')) {
      const d0 = defT(s), F = boxF(s, d0, f1.id, c.pos); F[1]--;
      boxB(s, o, c.bt).h++; boxP(s, d0, s.teams[d0].pitcher).h++;
      const nb = [c.bt, null, null], hold = r3 && c.go3 === false;
      if (r3 && !hold) scoreRun(s, r3, c.bt);
      if (hold) nb[2] = r3;
      if (r1) { nb[1] = r1; if (r2) nb[2] = r2; }
      else if (r2) { if (right && !hold) nb[2] = r2; else nb[1] = r2; }
      s.bases = nb; say(s, '撲接後傳一壘慢了一步，內野安打！', 'good');
      return after(s);
    }
  }
  if (ch === 'first') {
    addOut(s);
    if (s.outs >= 3) return after(s);
    const nb = [null, null, null], hold = r3 && c.go3 === false;
    if (r3 && !hold) scoreRun(s, r3, c.bt);
    if (hold) nb[2] = r3;
    if (r1) { nb[1] = r1; if (r2 && !hold) nb[2] = r2; else if (r2) nb[1] = r2; }
    else if (r2) { if (right && !hold) nb[2] = r2; else nb[1] = r2; }
    s.bases = nb;
    return after(s);
  }
  if (ch === 'dp') {
    const f2 = fielder(s, c.pos), b2 = dpB2(c.pos);
    if (duel(s, '雙殺：傳二壘', r1, PL[r1].sp, `${POS_ZH[c.pos]} ${f2.n}`, c.sci ? sciDp(s, c, 1) : arm(s, c.pos) + b2, c.sci ? sciNote(sciG(s, c).t2, sciG(s, c).r1) : `${POS_ZH[c.pos]}傳二壘 +${b2}`)) {
      // 二壘失手：野手選擇，全員安全
      const nb0 = [c.bt, r1, null], hold = r3 && c.go3 === false;
      if (r2) nb0[2] = r2; else if (hold) nb0[2] = r3;
      s.bases = nb0; say(s, '傳二壘慢了一步，野手選擇，全員安全上壘', 'good');
      if (r3 && !hold) scoreRun(s, r3, c.bt);
      return after(s);
    }
    addOut(s); say(s, `${PL[r1].n} 在二壘被封殺`);
    const nb = [null, null, null];
    if (r2) nb[2] = r2;
    const f = fielder(s, c.pivot);
    let safe = false;
    if (duel(s, '雙殺：打者跑一壘', c.bt, c.sci ? PL[c.bt].sp : dpRunAtt(s, c.bt), `${POS_ZH[c.pivot]} ${f.n}`, c.sci ? sciDp(s, c, 2) : arm(s, c.pivot) + 20, c.sci ? sciNote(sciG(s, c).t1, sciG(s, c).trB) : ['轉傳一壘 +20', dpLefty(s, c.bt) ? `左打跑者 +${LEFT_DP}` : ''].filter(Boolean).join('、'))) { safe = true; nb[0] = c.bt; say(s, '打者安全上壘，雙殺失敗'); }
    else { addOut(s); say(s, '雙殺完成！', 'bad'); emit(s, { k: 'hl', what: 'dp', text: '雙殺！', pivot: f.n, runner: PL[r1].n, chain: [c.pos, c.pivot, '1B'].map(q => ({ C: 2, '1B': 3, '2B': 4, '3B': 5, SS: 6, LF: 7, CF: 8, RF: 9 })[q]).join('-') }); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
    s.bases = nb;
    if (r3 && c.go3 === false) { if (!nb[2]) nb[2] = r3; }
    else if (r3 && s.outs < 3) scoreRun(s, r3, safe ? c.bt : null);   // 三壘跑者趁雙殺跑回來（雙殺成功不算打點）
    return after(s);
  }
  // home：抓三壘跑者
  const f = fielder(s, c.pos);
  const nb = [c.bt, null, null];
  if (r1) { nb[1] = r1; if (r2) nb[2] = r2; } else if (r2) nb[1] = r2;
  s.bases = nb;
  if (duel(s, '傳本壘', r3, PL[r3].sp, `${POS_ZH[c.pos]} ${f.n}`, homeArm(s, c), c.sci ? sciNote(sciG(s, c).tH, sciG(s, c).r3) : [`球離 50 差 ${Math.abs((c.d2 || 50) - 50)}：肩膀 −${Math.abs((c.d2 || 50) - 50)}`, align(s).inf ? '內野趨前 +30' : ''].filter(Boolean).join('、'))) scoreRun(s, r3, c.bt);
  else { addOut(s); say(s, `${PL[r3].n} 在本壘被觸殺`, 'bad'); }
  return after(s);
}

/* 安打後搶壘 */
/* 安打後多搶壘的跑者加成：二壘跑者遇一壘安打衝本壘 +20（兩出局 +30）；兩出局時其他多搶壘（一壘跑者衝三壘、二壘安打一壘跑者衝本壘）+10 */
function homeBonus(s, c) { return c.hit === 1 ? (s.outs === 2 ? 30 : 20) : (s.outs === 2 ? 10 : 0); }
function thirdBonus(s) { return s.outs === 2 ? 10 : 0; }
const SF_BONUS = 20;   // 高飛犧牲打：三壘跑者回本壘 +20
function sciX(s, c, kind, to) {   // 科學擲骰：安打後多搶壘的修正（撿球點距離、接球姿勢、兩出局起跑）
  if (!c.sci || !OF3.includes(c.sci.pos)) return null;
  const m = sciGet().runMod(kind, c.sci, to, s.outs); return { run: m.runAdd, arm: m.armAdd, note: m.note };
}
function extraOffer(s) {
  const c = s.ctx, b = s.bases, a = arm(s, c.of);
  if (s.outs < 3 && c.sci && OF3.includes(c.sci.pos)) {
    if (b[2]) { c.lead = 2; const m = c.xm = sciX(s, c, c.hit === 1 ? '2H' : '1H', 'H');
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[2]].n} 搶回本壘`, sub: m.note, p: pWin(spd(s, b[2]) + m.run, a + m.arm) }, { a: false, label: '安全停在三壘' }] }; return; }
    if (c.hit === 1 && b[1] && !b[2]) { c.lead = 1; const m = c.xm = sciX(s, c, '13', '3B');
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[1]].n} 衝三壘`, sub: m.note, p: pWin(spd(s, b[1]) + m.run, a + m.arm) }, { a: false, label: '停在二壘' }] }; return; }
    return placeBatter(s);
  }
  if (s.outs < 3) {
    if (b[2] && (c.hit === 2 ? true : true)) {
      // 單打：三壘上的是原二壘跑者；二壘打：三壘上的是原一壘跑者
      c.lead = 2;
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[2]].n} 搶回本壘`, sub: homeBonus(s, c) ? `跑者起跑 +${homeBonus(s, c)}` : '', p: pWin(spd(s, b[2]) + homeBonus(s, c), a) }, { a: false, label: '安全停在三壘' }] };
      return;
    }
    if (c.hit === 1 && b[1] && !b[2]) {
      c.lead = 1;
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[1]].n} 衝三壘`, sub: thirdBonus(s) ? '兩出局全速起跑 +10' : '', p: pWin(spd(s, b[1]) + thirdBonus(s), a) }, { a: false, label: '停在二壘' }] };
      return;
    }
  }
  return placeBatter(s);
}
function extraResolve(s, go) {
  const c = s.ctx, b = s.bases, f = fielder(s, c.of);
  if (go) {
    if (c.lead === 2) {
      const r = b[2]; b[2] = null;
      if (b[1]) { b[2] = b[1]; b[1] = null; }
      if (b[0]) { b[1] = b[0]; b[0] = null; }
      const hb = c.xm ? c.xm.run : homeBonus(s, c);
      if (duel(s, '搶本壘', r, PL[r].sp + hb, `${POS_ZH[c.of]} ${f.n}`, arm(s, c.of) + (c.xm ? c.xm.arm : 0), c.xm ? c.xm.note : [hb ? `跑者起跑 +${hb}` : '', ofBonus(s, c.of) ? '外野趨前 +30' : ''].filter(Boolean).join('、'))) scoreRun(s, r, c.bt);
      else { addOut(s); say(s, `${PL[r].n} 在本壘被${f.n}長傳觸殺！`, 'bad'); }
      if (bat3OK(s)) c.follow = true;   // 2026/12/15：一壘、右外野方向的二壘安打，前位跑者回本壘時打者跟著跑，趁傳本壘上三壘
    } else {
      const r = b[1]; b[1] = null;
      if (b[0]) { b[1] = b[0]; b[0] = null; }
      const tb3 = c.xm ? c.xm.run : thirdBonus(s);
      if (duel(s, '多搶一個壘', r, PL[r].sp + tb3, `${POS_ZH[c.of]} ${f.n}`, arm(s, c.of) + (c.xm ? c.xm.arm : 0), c.xm ? c.xm.note : [tb3 ? `兩出局全速起跑 +${tb3}` : '', ofBonus(s, c.of) ? '外野趨前 +30' : ''].filter(Boolean).join('、'))) b[2] = r;
      else { addOut(s); say(s, `${PL[r].n} 在三壘被觸殺`, 'bad'); }
    }
  }
  return placeBatter(s);
}
/* 打者衝三壘（2026/12/15 改）：打到一壘或右外野區域的二壘安打，三壘沒人就可以衝；打者跑速 vs 右外野手肩膀，雙方不加成（外野趨前照算），成功記三壘安打。
   三壘有前位跑者時只問一次（前位跑者回不回本壘）：回本壘的話打者自動跟著跑，趁傳本壘安全上三壘（也記三壘安打） */
const bat3OK = s => s.ctx.hit === 2 && (s.ctx.pos === '1B' || s.ctx.pos === 'RF');
function triple(s) { const c = s.ctx, bx = boxB(s, offT(s), c.bt); bx.t = (bx.t || 0) + 1; }
function placeBatter(s) {
  const c = s.ctx, b = s.bases;
  if (c.hit === 1) { b[0] = c.bt; return after(s); }
  b[1] = c.bt;
  if (c.follow && s.outs < 3 && !b[2]) { b[1] = null; b[2] = c.bt; triple(s); say(s, `${PL[c.bt].n} 趁傳本壘跟著跑上三壘，三壘安打！`, 'good'); return after(s); }
  if (bat3OK(s) && !b[2] && s.outs < 3) {
    s.pending = { type: 'batter3', team: offT(s), options: [{ a: true, label: `${PL[c.bt].n} 衝三壘`, sub: '成功記三壘安打', p: pWin(spd(s, c.bt), arm(s, 'RF')) }, { a: false, label: '停在二壘' }] };
    return;
  }
  return after(s);
}
function batter3Resolve(s, go) {
  const c = s.ctx, b = s.bases, f = fielder(s, 'RF');
  if (go) {
    b[1] = null;
    if (duel(s, '打者衝三壘', c.bt, PL[c.bt].sp, `右外野手 ${f.n}`, arm(s, 'RF'), ofBonus(s, 'RF') ? '外野趨前 +30' : '')) { b[2] = c.bt; triple(s); say(s, '三壘安打！', 'good'); }
    else { addOut(s); say(s, `${PL[c.bt].n} 在三壘被觸殺`, 'bad'); }
  }
  return after(s);
}

/* ---------- 每個動作結束後 ---------- */
// 提前結束（call game）：打完 4 局領先 10 分、5 局 8 分、7 局 6 分（領先＝第一名領先第二名）
function mercy(inn, s) {
  if (s && s.season && s.season.p12) return s.season.p12.mercy ? (inn >= 7 ? 10 : inn >= 5 ? 15 : Infinity) : Infinity;   // 世界 12 強：5 局差 15 分、7 局差 10 分；冠軍戰、季軍戰沒有
  if (s && s.season && s.season.pvp) return inn >= 8 ? 9 : inn >= 7 ? 10 : Infinity;   // PVP：七局領先 10 分、八局領先 9 分提前結束
  if (s && s.season) return Infinity;   // 季賽不提前結束（會影響門票收入）
  return inn >= 7 ? 6 : inn >= 5 ? 8 : inn >= 4 ? 10 : Infinity; }
function need(inn, s) { return Math.min(mercy(inn, s), inn >= 9 ? 1 : Infinity); }
function standing(s) {
  const r = TEAMS(s).sort((a, b) => s.score[b] - s.score[a]);
  return { leader: r[0], lead: s.score[r[0]] - s.score[r[1]], rank: r };
}
function finish(s, kind) {
  const st = standing(s);
  if (kind === 'mercy') { s.notes.push({ k: 'mercy', inn: s.inning, diff: st.lead }); say(s, `比賽提前結束（${s.inning} 局領先 ${mercy(s.inning, s)} 分以上）`, 'half'); }
  if (kind === 'walkoff') s.notes.push({ k: 'walkoff', t: st.leader, inn: s.inning });
  return endGame(s);
}
function after(s) {
  if (s.scx) sciChoreo(s);
  s.ctx = null;
  const H = halves(s), last = s.half === H.length - 1, st = standing(s);
  if (last && st.leader === offT(s) && st.lead >= need(s.inning, s)) return finish(s, s.inning < 9 && st.lead >= mercy(s.inning, s) ? 'mercy' : 'walkoff');
  if (s.outs >= 3) return endHalf(s);
  prePA(s);
}
function scoreText(s) { return s.order.map(t => `${s.names[t]} ${s.score[t]}`).join('：'); }
function onBase(s, t) { let n = 0; for (const x of Object.values(s.box.bat[t] || {})) n += x.h + x.bb; return n; }
function endHalf(s) {
  if (s.hs && s.outs >= 3 && s.pa - s.hs.pa === 3 && onBase(s, offT(s)) === s.hs.onb) {
    s.notes.push({ k: 'p123', t: defT(s), inn: s.inning }); say(s, `${s.names[defT(s)]} 三上三下！`, 'good');
  }
  { const o = offT(s), d = defT(s), O = s.teams[o], D = s.teams[d], lp = s.lastPA, fromPA = lp && lp.t === o && lp.li === O.li;
    const over = Math.max(0, D.bf - PL[D.pitcher].sta);
    var snap = { off: o, def: d, bt: fromPA ? lp.bt : curBatter(s), shift: fromPA ? -1 : 0, p: D.pitcher, bf: D.bf, over, field: Object.assign({}, D.field), bases: s.bases.slice(), outs: s.outs, inning: s.inning, hn: halfName(s) }; }
  emit(s, { k: 'end', snap, text: `${s.inning} 局${halfName(s)}結束，${scoreText(s)}` });
  { const W = s.warm && s.warm[defT(s)]; if (W) for (const id in W) if (W[id].need > 0) { W[id].need = 0; W[id].ready = 0; } }   // 半局結束：牛棚還在熱身的人，換場時間就熱好了
  if (s.halfRuns >= 4) s.notes.push({ k: 'big', t: offT(s), inn: s.inning, hn: halfName(s), runs: s.halfRuns });
  const H = halves(s), st = standing(s);
  if (s.half < H.length - 1) {
    const rest = H.slice(s.half + 1).map(x => x[0]);
    // 後面還沒打的只剩領先者自己 → 不用再打
    if (st.lead >= need(s.inning, s) && rest.every(t => t === st.leader)) return finish(s, s.inning < 9 ? 'mercy' : 'end');
    s.half++; return startHalf(s);
  }
  if (st.lead >= need(s.inning, s)) return finish(s, s.inning < 9 ? 'mercy' : 'end');
  if (s.inning >= 9) {           // 第一名同分：只有同分的隊伍延長
    const top = Math.max(...s.score), tied = s.order.filter(t => s.score[t] === top);
    if (tied.length < s.active.length) { s.active = tied; say(s, `延長賽：${tied.map(t => s.names[t]).join('、')} 同分，繼續比賽`, 'half'); }
  }
  s.inning++; s.half = 0;
  if (!s.season && !s.quick && s.inning >= 3 && s.inning % 2 === 1) { startDraft(s, 'mid'); return; }   // 季賽、快速比賽沒有局間選秀
  startHalf(s);
}
function endGame(s) {
  s.pending = null; s.phase = 'final';
  const st = standing(s), w = st.leader;
  s.result = { winner: w, rank: st.rank, score: s.score.slice(), innings: s.inning, endedTop: s.top, mercy: !!s.notes.find(n => n.k === 'mercy') };
  emit(s, { k: 'final', text: `比賽結束！${s.names[w]}獲勝` });
}

/* ---------- 換人 ---------- */
function canManage(s, t) { return s.phase === 'play' && s.pending && s.pending.type === 'offense'; }
/* 世界 12 強：三打席最低限制——投手上場後要面對 3 位打者，或投完那個半局，才能換（受傷除外） */
function p3ok(s, t) { if (!(s.season && s.season.p12)) return true; const T = s.teams[t], top = !s.hs || s.pa === s.hs.pa, x = s.box.pit[t][T.pitcher]; return top || !x || x.bf >= 3; }
function changePitcher(s, t, pid, forced) {
  const T = s.teams[t];
  if (!T.pen.includes(pid) || t !== defT(s)) return false;
  if (!forced && !p3ok(s, t)) { if (s.human[t]) say(s, `${PL[T.pitcher].n} 還沒面對滿 3 位打者，不能換投（12 強三打席最低限制）`); return false; }
  let pen = 0, note = '';
  if (warmOK(s)) {   // 熱身：局首換投自動熱好（沒熱過的扣 1 點）；受傷被迫換人不罰；其他差幾個打席罰幾位
    const W = warmOf(s, t), w = W[pid], P = warmPts(s, t), top = !s.hs || s.pa === s.hs.pa;
    if (forced) note = '（緊急上場，有時間熱身）';
    else if (top) { if (!w) P[pid] = (P[pid] || 0) + 1; }
    else { pen = w ? w.need : WARM_NEED; if (pen) note = `（還沒熱開，前 ${pen} 位打者控球、球威 −${COLD_PEN}）`; }
    delete W[pid];
  }
  pinResp(s, t); T.pen.splice(T.pen.indexOf(pid), 1); T.pitcher = pid; T.usedP.push(pid); boxP(s, t, pid);
  const wp = (s.wpts && s.wpts[t] && s.wpts[t][pid]) || 0, cst = (s.season && s.season.cost && s.season.cost[pid]) || 1;
  T.bf = s.season ? wp / cst : wp / 3;   // 熱身花掉的體力（換算成人次；非季賽模式 1 點＝1/3 人次，畫面上就是體力 −1）
  if (pen) (s.cold = s.cold || {})[pid] = pen;
  (s.relief = s.relief || {})[t] = { id: pid, lead: s.score[t] - Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u])) };
  addApp(s, t, pid);
  say(s, `${s.names[t]}換投：${PL[pid].n} 上場${note}`, pen ? 'bad' : undefined);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function posPitchOK(s, t) {
  if (!s.season || s.n !== 2 || s.result || t !== defT(s)) return false;
  if (s.season.p12) return false;   // 世界 12 強：國際賽不派野手投球（同分比 TQB，失分很重要）；只有牛棚真的沒人時才緊急派
  return s.score[1 - t] - s.score[t] >= PP_GAP && s.teams[t].bench.some(id => PL[id].kind === 'F');
}
function posPitch(s, t, fid, emergency) {
  const T = s.teams[t];
  if (!((emergency && s.season && t === defT(s)) || posPitchOK(s, t)) || !T.bench.includes(fid) || PL[fid].kind !== 'F') return false;
  const pid = 'PP' + fid; PL[pid]; pinResp(s, t);
  T.bench.splice(T.bench.indexOf(fid), 1); T.pitcher = pid; T.usedP.push(pid); T.bf = 0; boxP(s, t, pid); addApp(s, t, pid);
  say(s, `${s.names[t]}換投：野手 ${PL[fid].n} 上去投球（平骰：雙方能力都不算，打者兩顆骰子各 +5）`);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function substitute(s, t, slot, newId) {
  const T = s.teams[t];
  if (!T.bench.includes(newId)) return false;
  const old = T.order[slot], pos = Object.keys(T.field).find(k => T.field[k] === old);
  T.order[slot] = newId; T.field[pos] = newId; T.bench.splice(T.bench.indexOf(newId), 1); T.removed.push(old);
  const bi = s.bases.indexOf(old);
  let kind = '代守';
  if (bi >= 0 && t === offT(s)) { s.bases[bi] = newId; kind = '代跑'; if (s.resp && s.resp[old] != null) s.resp[newId] = s.resp[old]; if (s.ue && s.ue[old]) s.ue[newId] = 1; }   // 代跑繼承責任投手、非自責
  else if (t === offT(s) && curBatter(s) === newId) kind = '代打';
  boxB(s, t, newId);
  say(s, `${s.names[t]}${kind}：${PL[newId].n} 換下 ${PL[old].n}（${POS_ZH[pos]}）`);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function swapPositions(s, t, a, b) {
  const T = s.teams[t], A = T.order[a], B = T.order[b];
  const pa = Object.keys(T.field).find(k => T.field[k] === A), pb = Object.keys(T.field).find(k => T.field[k] === B);
  T.field[pa] = B; T.field[pb] = A;
  say(s, `${s.names[t]}守位調整：${PL[A].n} 改守${POS_ZH[pb]}、${PL[B].n} 改守${POS_ZH[pa]}`);
  return true;
}

/* ---------- 電腦 AI ---------- */
function closeGame(s) { const o = offT(s), best = Math.max(...s.active.filter(t => t !== o).map(t => s.score[t])); return Math.abs(s.score[o] - best) <= 1; }
const RV = { K: -0.29, O: -0.26, BB: 0.31, S: 0.46, D: 0.77, H: 1.40 };
function paEV(b, p, rng) {
  const c1 = Math.max(-DIFF_CAP, Math.min(DIFF_CAP, b.sk - p.ctl)), c2 = Math.max(-DIFF_CAP, Math.min(DIFF_CAP, b.pw - p.vel));   // 跟 bat() 同一套：封頂、平移、保底
  const tb = shiftTb(p.tb, Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, Math.trunc(c1 / 2)))); let ev = 0;
  for (let r1 = 1; r1 <= 100; r1++) {
    if (r1 <= FLOOR_K) { ev += RV.K; continue; } if (r1 >= 100 - FLOOR_BB) { ev += RV.BB; continue; }
    const d1 = r1 + c1;
    if (d1 <= 0 || d1 <= tb.K[1]) { ev += RV.K; continue; }
    let poss, extra = 0;
    if (d1 > 100) { poss = ['LF', 'CF', 'RF']; extra = d1 - 100; }
    else if (d1 >= tb.BB[0]) { ev += RV.BB; continue; }
    else { const q = POS.find(z => tb[z] && tb[z][0] <= d1 && d1 <= tb[z][1]); if (!q) { ev += RV.O; continue; } poss = [q]; }
    let sub = 0;
    for (const pos of poss) {
      const [lo, hi] = rng[pos] || [10, 60], inf = pos === 'C' || pos === '1B' || pos === '2B' || pos === '3B' || pos === 'SS';
      for (let r2 = 1; r2 <= 100; r2++) {
        const d2 = r2 + c2 + extra;
        if (r2 === 100 || d2 >= 100) sub += pos === 'C' ? RV.S : inf ? RV.D : RV.H;
        else if (d2 <= 0 || (d2 >= lo && d2 <= hi)) sub += RV.O;
        else if (d2 < lo) sub += RV.S;
        else sub += inf ? RV.S : RV.D;
      }
    }
    ev += sub / 100 / poss.length;
  }
  return ev / 100;
}
const POS_SHARE = { C: 0.04, '1B': 0.09, '2B': 0.11, '3B': 0.09, SS: 0.11, LF: 0.12, CF: 0.13, RF: 0.12 };   // 大約多少比例的打席會打到這個守位
const hellOn = (s, t, f) => !!(s.season && s.season.hell && s.season.hell[t]) && !(f && s.season.hOff && s.season.hOff.includes(f));
function defRng(s, d) { const F = s.teams[d].field, r = {}; for (const pos of POS) { const f = F[pos] && PL[F[pos]]; r[pos] = f ? fieldRange(f, pos) : [10, 60]; } return r; }
const wid = (id, pos) => { if (pos === 'DH') return 0; const [lo, hi] = fieldRange(PL[id], pos); return hi - lo; };
const leadOf = (s, t) => s.score[t] - Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u]));
function hiLev(s, t) {   // 高槓桿：七局以後比分差 2 分以內，或六局以後得點圈有人、差 1 分以內
  const l = Math.abs(leadOf(s, t));
  return (s.inning >= 7 && l <= 2) || (s.inning >= 6 && l <= 1 && (s.bases[1] || s.bases[2]));
}
function hellRP(s, t, pool) {   // 地獄電腦：最強的後援留給高槓桿，差距大的時候用較弱的
  const P = pool.slice().sort((a, b) => PL[b].sc - PL[a].sc);
  if (P.length <= 1 || hiLev(s, t)) return P[0];
  const l = leadOf(s, t);
  if (l >= 4 || l <= -3) return P[P.length - 1];
  return P[Math.min(1, P.length - 1)];   // 中等：第二好的
}
function hellPinchHit(s, o) {   // 地獄電腦：關鍵打席派代打（比較這一個打席的期望值，扣掉之後守備變差的代價）
  if (s.inning < 7) return;
  const lead = leadOf(s, o); if (lead > 1 || lead < -3) return;
  const T = s.teams[o], d = defT(s), cur = curBatter(s), pos = Object.keys(T.field).find(k => T.field[k] === cur);
  if (!pos || isPP(cur) || PL[cur].kind !== 'F') return;
  const risp = s.bases[1] || s.bases[2], P = PL[s.teams[d].pitcher]; if (!P || !P.tb) return;
  const rng = defRng(s, d), ev0 = paEV(PL[cur], P, rng), w = (risp ? 1.6 : 1) * (s.inning >= 9 ? 1.3 : 1);   // 得點圈、九局：這個打席更重要
  const left = Math.max(0.5, 10 - s.inning) / 9;   // 剩下的比賽比例
  let best = null, gain = 0.035;
  const gOf = id => { const c = PL[id]; if (!c || c.kind !== 'F' || (pos === 'C' && !c.pos.includes('C'))) return -9; return (paEV(c, P, rng) - ev0) * w - (pos === 'DH' ? 0 : (wid(cur, pos) - wid(id, pos)) * 0.028 * POS_SHARE[pos] * 10 * left); };
  const phL = subsOf(s, o, 'ph');
  if (phL) { for (const id of phL) if (T.bench.includes(id) && gOf(id) > gain) { best = id; break; } }   // 玩家排的代打順位：照順序，第一位比原打者有利的就上
  else for (const id of T.bench) { const g = gOf(id); if (g > gain) { gain = g; best = id; } }
  if (best) substitute(s, o, T.order.indexOf(cur), best);
}
function hellDefSub(s, d) {   // 地獄電腦：後段領先，換上守備好的板凳
  if (s.inning < 8 || s.outs || s.bases.some(Boolean)) return;
  const lead = leadOf(s, d); if (lead < 1 || lead > 3) return;
  const T = s.teams[d], dsL = subsOf(s, d, 'ds');
  for (const pos of ['SS', 'CF', '2B', '3B', 'LF', 'RF', '1B']) {
    const cur = T.field[pos]; if (!cur || isPP(cur)) continue;
    const c = (dsL ? dsL.filter(id => T.bench.includes(id)) : T.bench).filter(id => PL[id] && PL[id].kind === 'F' && wid(id, pos) >= wid(cur, pos) + (dsL ? 5 : 10)).sort((a, b) => wid(b, pos) - wid(a, pos))[0];   // 玩家指定的防守組：守備範圍大 5 點就換
    if (!c) continue;
    const dg = (wid(c, pos) - wid(cur, pos)) * 0.028 * POS_SHARE[pos] * 10 * (10 - s.inning) / 9, ol = Math.max(0, (PL[cur].sk + PL[cur].pw * 1.75) - (PL[c].sk + PL[c].pw * 1.75)) * 0.003;
    if (dg > ol + 0.01) substitute(s, d, T.order.indexOf(cur), c);
  }
}
/* 指定終結者（PVP）：九局以後領先 1～3 分、局首，終結者還在牛棚就換他上來 */
function cpuCloser(s, d) {
  const cl = subsOf(s, d, 'cl'), T = s.teams[d];
  if (!cl || s.inning < 9 || s.outs || s.bases.some(Boolean) || T.pitcher === cl || !T.pen.includes(cl)) return;
  const lead = leadOf(s, d); if (lead < 1 || lead > 3) return;
  changePitcher(s, d, cl);
}
/* 季賽戰術（模擬時電腦照玩家設定）：1 積極、0 平衡、-1 保守 */
const TEST = {};
const RELIEF_SHORT = 5, RELIEF_LONG = 10;
const tac = (s, t, k) => (s.tac && s.tac[t] && s.tac[t][k]) || 0;
function cpuPitching(s, t) {
  const T = s.teams[t];
  if (isPP(T.pitcher)) return;
  if (T.bf >= PL[T.pitcher].sta && posPitchOK(s, t) && !(s.season && s.season.pvp) && (s.score[1 - t] - s.score[t] >= 8 || T.pen.length <= 2)) {   // PVP 不派野手投球（落後太多就靠提前結束規則）
    const f = T.bench.filter(id => PL[id].kind === 'F').sort((a, b) => PL[a].sc - PL[b].sc)[0];
    if (f && posPitch(s, t, f)) return;
  }
  let hook = PL[T.pitcher].sta + (T.usedP.length === 1 ? [2, 0, -3][tac(s, t, 'pc') + 1] : 0);   // 先發：投久多 2 人次、早換少 3 人次
  if (s.season && T.usedP.length > 1) {   // 2026/12/22：後援不再三倍扣體力，電腦照局數控制用量：前段長中繼、後段一局左右，盡量在局首換（換上的人自動熱好）
    const rh = s.inning <= 5 ? RELIEF_LONG : RELIEF_SHORT, top = s.outs === 0 && !s.bases.some(Boolean);
    hook = Math.min(hook, T.bf >= rh - 2 && top ? rh - 2 : rh + 3);
  }
  if (T.bf >= hook && T.pen.length) {
    const sp = (s.season && s.season.spPen) || [], cl = subsOf(s, t, 'cl'), save = s.inning >= 9 && leadOf(s, t) >= 1 && leadOf(s, t) <= 3;
    let rp = T.pen.filter(id => !sp.includes(id)); if (cl && !save && rp.some(id => id !== cl)) rp = rp.filter(id => id !== cl);   // 指定終結者留到救援局面
    const pool = rp.length ? rp : T.pen;   // 輪值投手最後才拿來後援
    const W = (s.warm && s.warm[t]) || {}, hot = pool.filter(id => W[id] && !W[id].need);
    const best = hellOn(s, t, 'rp') && !hot.length ? hellRP(s, t, pool) : (hot.length ? hot : pool).slice().sort((a, b) => PL[b].sc - PL[a].sc)[0];
    changePitcher(s, t, best);
  }
}
/* 電腦的牛棚：先發體力變黃、得點圈有人比分接近、或後段小幅領先時，先讓最可能上場的人熱身；不需要時叫他坐下 */
function cpuBullpen(s, t) {
  if (!warmOK(s)) return;
  const T = s.teams[t], W = warmOf(s, t);
  if (isPP(T.pitcher) || !T.pen.length) return;
  const lead = s.score[t] - Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u]));
  const need = staZone(s, t) >= 1 || ((s.bases[1] || s.bases[2]) && closeGame(s) && s.inning >= 6) || (s.inning >= 8 && lead >= 1 && lead <= 3);
  if (need) {
    if (Object.keys(W).length >= (s.season ? 1 : WARM_MAX)) return;   // 非季賽模式投手只投 3–7 人次，換投很頻繁：牛棚同時熱兩位
    const sp = (s.season && s.season.spPen) || [], rp = T.pen.filter(id => !sp.includes(id) && !W[id]), pool = rp.length ? rp : T.pen.filter(id => !W[id]);
    if (!pool.length) return;
    warmUp(s, t, hellOn(s, t, 'rp') ? hellRP(s, t, pool) : pool.slice().sort((a, b) => PL[b].sc - PL[a].sc)[0]);
  } else for (const id in W) if (W[id].ready >= WARM_KEEP) sitDown(s, t, id);   // 快要再扣體力了，而且暫時用不到
}
/* PVP 指定名單（玩家設定，電腦代管時用）：s.season.subs[t] = { ph: 代打順位, pr: 代跑, ds: 防守組, cl: 終結者 }；沒指定就照電腦原本的判斷 */
const subsOf = (s, t, k) => { const x = s.season && s.season.subs && s.season.subs[t]; return x && x[k] && (Array.isArray(x[k]) ? x[k].length : true) ? x[k] : null; };
function cpuPinchRun(s, t) {
  if (s.inning < 7 || !closeGame(s)) return;
  const T = s.teams[t], prL = subsOf(s, t, 'pr');
  for (const i of [2, 1, 0]) {
    if (i === 0 && !prL) continue;   // 一壘跑者：只有玩家指定了代跑才換
    const r = s.bases[i]; if (!r) continue;
    const pool = prL ? prL.filter(x => T.bench.includes(x)) : T.bench;
    const fast = pool.filter(x => PL[x].kind === 'F' && PL[x].sp >= PL[r].sp + (prL ? 10 : 15) * SPK);
    if (T.order.indexOf(r) < 0) continue;   // 不在打序上的跑者（保險）
    if (fast.length) { fast.sort((a, b) => PL[b].sp - PL[a].sp); substitute(s, t, T.order.indexOf(r), fast[0]); }
  }
}
function cpuPlaceNewBatter(s, t, id) {
  const T = s.teams[t], p = PL[id];
  let best = null;
  for (const pos of SLOTS) {
    if (pos !== 'DH' && !p.pos.includes(pos)) continue;
    const cur = PL[T.field[pos]], gain = p.sc - cur.sc;
    if (gain > 0 && (!best || gain > best[0])) best = [gain, T.order.indexOf(cur.id)];
  }
  if (best) {
    const old = T.order[best[1]], pos = Object.keys(T.field).find(k => T.field[k] === old);
    T.order[best[1]] = id; T.field[pos] = id; T.bench.splice(T.bench.indexOf(id), 1); T.removed.push(old); boxB(s, t, id);
  }
}
function cpuDraftChoice(s, t) {
  const d = s.draft, T = s.teams[t];
  const aff = s.pool.filter(id => validPick(s, t, id));
  if (!aff.length) return null;
  if (d.kind === 'open') {
    const need = {}; const have = T.bench.map(id => PL[id]);
    for (const pos of POS) need[pos] = !have.some(p => p.pos.includes(pos));
    const left = id => d.offer.filter(x => s.pool.includes(x) && x !== id);
    let best = null;
    for (const id of aff) {
      const p = PL[id];
      let v = p.sc;
      if (p.kind === 'F') {
        const fills = p.pos.filter(x => need[x]);
        v += fills.length ? 25 : (d.needB[t] > POS.filter(x => need[x]).length ? 0 : -60);
        // 卡位：這個守位只剩他一個人會守，加分搶走
        for (const x of fills) if (!left(id).some(o => PL[o].kind === 'F' && PL[o].pos.includes(x))) v += 15;
      }
      else v += 8;
      if (!best || v > best[0]) best = [v, id];
    }
    return best[1];
  }
  const ps = aff.filter(id => PL[id].kind === 'P');
  const bestP = () => ps.slice().sort((a, b) => PL[b].sc / Math.sqrt(PL[b].st) - PL[a].sc / Math.sqrt(PL[a].st))[0];
  if (T.pen.length < 3 && ps.length) return bestP();
  let best = null;
  for (const id of aff) {
    const p = PL[id]; if (p.kind !== 'F') continue;
    for (const pos of SLOTS) {
      if (pos !== 'DH' && !p.pos.includes(pos)) continue;
      const g = (p.sc - PL[T.field[pos]].sc) / Math.sqrt(p.st);
      if (g > 6 && (!best || g > best[0])) best = [g, id];
    }
  }
  if (best) return best[1];
  if (ps.length && T.pen.length < 6) return bestP();
  return null;
}
function cpuStep(s) {           // 回傳是否做了動作
  if (s.rev) { if (!s.human[s.rev.loser]) { cpuReview(s); return true; } return false; }
  const P = s.pending; if (!P || s.human[P.team]) return false;
  if (P.type === 'coin') { coinChoose(s, Math.max(...P.free)); return true; }
  if (P.type === 'draft') { const id = cpuDraftChoice(s, P.team); if (id) draftPick(s, P.team, id); else draftPass(s, P.team); return true; }
  act(s, cpuDecide(s));
  return true;
}
const RUNADJ = [0.08, 0, -0.05];   // 跑壘：保守門檻 +8%、積極 −5%
function cpuDecide(s) {
  const P = s.pending, b = s.bases;
  const close = closeGame(s);
  const find = a => P.options.find(o => o.a === a);
  switch (P.type) {
    case 'offense': {
      const o = P.team, bt = PL[curBatter(s)], weak = bt.sk + bt.pw;
      const st = tac(s, o, 'st'), ba = tac(s, o, 'bt'), gr = tac(s, o, 'gr');
      if (TEST.off) { const v = TEST.off(s, P, bt); if (v) return v; }
      const ds = find('dsteal'); if (ds && st >= 0) {
        const rp = relayPos(s), need = st > 0 ? 0.42 : 0.5;
        if (pWin(spd(s, b[2]), arm(s, rp)) >= need && pWin(spd(s, b[0]), arm(s, 'C')) >= need) return 'dsteal';
      }
      const s2 = find('steal2'); if (s2 && s2.p >= [0.82, 0.7, 0.6][st + 1]) return 'steal2';
      const s3 = find('steal3'); if (s3 && s3.p >= [0.85, 0.72, 0.62][st + 1]) return 'steal3';
      if (find('hitrun') && !TEST.off) {   // 打帶跑：跑者夠快、打者不是強打者時使用；小球打法用得最多
        const rs = PL[b[0]].sp;
        if (rs >= 22 * SPK && bt.pw <= 25 && rnd(s) < [0.4, 0.22, 0.08][ba + 1] + (rs >= 30 * SPK ? 0.1 : 0)) return 'hitrun';   // 跑速依球員庫刻度換算
      }
      const bv = o => o.p != null ? o.p : (o.pai || 0), bestDir = k => { const os = P.options.filter(o => o.bunt === k); if (!os.length) return null; return os.reduce((x, y) => (bv(y) > bv(x) ? y : x)).a; };
      const behind = s.score[defT(s)] - s.score[offT(s)];
      if (ba < 0) {   // 小球：比分接近就推進、觸擊
        const near = behind <= 2 && behind >= -1;
        if (near && bestDir('squeeze') && weak <= 34 && s.inning >= 5) return bestDir('squeeze');
        if (near && bestDir('bunt') && s.outs === 0 && weak <= 34) return bestDir('bunt');
        if (bestDir('bunthit') && bt.sp >= 24 * SPK && weak <= 36 && rnd(s) < 0.45) return bestDir('bunthit');
      } else if (ba === 0) {
        if (s.inning >= 6 && close) {
          if (bestDir('squeeze') && weak <= 26) return bestDir('squeeze');
          if (bestDir('bunt') && s.outs === 0 && weak <= 24) return bestDir('bunt');
        }
        if (bestDir('bunthit') && bt.sp >= 30 * SPK && weak <= 30 && rnd(s) < 0.3) return bestDir('bunthit');
      }
      if (ba > 0) {   // 強攻：力量夠就常強振，不觸擊
        if (bt.pw >= 26 && !(b[2] && s.outs < 2) && rnd(s) < 0.55) return 'power';
      } else if (bt.pw >= 24 && ((s.outs === 2 && !b[0] && !b[1] && !b[2]) || (s.inning >= 7 && behind >= 1 && behind <= 3 && !b[1] && !b[2])) && rnd(s) < (ba < 0 ? 0.25 : 0.5)) return 'power';
      if (find('grind') && gr >= 0) {   // 對方投手快累了、壘上沒有得點機會時，打者纏鬥消耗體力
        const D0 = s.teams[defT(s)], left = PL[D0.pitcher].sta - D0.bf;
        if (gr > 0 ? (D0.usedP.length === 1 && left >= 1 && left <= 8 && !b[2] && bt.pw + bt.sk <= 60 && rnd(s) < 0.55)
          : (D0.usedP.length === 1 && left >= 2 && left <= 5 && !b[1] && !b[2] && bt.pw + bt.sk <= 50 && rnd(s) < 0.25)) return 'grind';   // 只對先發
      }
      return 'bat';
    }
    case 'injsub': case 'bfsub': return P.options[0].a;
    case 'dsteal_def': { const h = find('home'), t2 = find('tag2'); if (h.p >= 0.45) return 'home'; if (t2.p < 0.3 && h.p < 0.3) return 'none'; return 'tag2'; }
    case 'bunt_def': { const l = find('lead'); return l.p >= 0.6 ? 'lead' : 'first'; }
    case 'go_run': { const t = P.options[0], late = s.inning >= 7 && s.score[defT(s)] - s.score[offT(s)] >= 0, rn = RUNADJ[tac(s, P.team, 'rn') + 1]; return t.p >= (late ? 0.42 : 0.5) + rn; }
    case 'go_def': { const h = find('home'); if (h && h.p >= 0.5) return 'home'; if (find('dp')) return 'dp'; return 'first'; }
    case 'tag': { const t = P.options[0]; return t.p >= (s.ctx.tag.from === 2 ? 0.5 : 0.7) + RUNADJ[tac(s, P.team, 'rn') + 1]; }
    case 'extra': { const t = P.options[0]; return t.p >= (s.ctx.lead === 2 ? 0.55 : 0.7) + RUNADJ[tac(s, P.team, 'rn') + 1]; }
    case 'batter3': return P.options[0].p >= [0.72, 0.62, 0.75][s.outs] + RUNADJ[tac(s, P.team, 'rn') + 1];   // 別在三壘出局：0 出局、2 出局要求比較高
    case 'dive': { const p = P.options[0].p, late = s.inning >= 7 && Math.abs(s.score[0] - s.score[1]) <= 2, x = s.ctx && s.ctx.res === '2B_OF' ? 0.05 : 0, dv = tac(s, P.team, 'dv'); return p >= (late ? 0.2 : 0.3) + x + [0.2, 0, -0.1][dv + 1]; }
  }
  return P.options ? P.options[0].a : null;
}

/* ---------- 賽後：新聞稿與摘要 ---------- */
function topBatter(s, t) {
  let best = null;
  for (const [id, x] of Object.entries(s.box.bat[t])) {
    const v = x.h * 2 + x.hr * 4 + x.rbi * 2 + x.r + x.bb + x.sb;
    if (!best || v > best[0]) best = [v, id, x];
  }
  return best;
}
function topPitcher(s, t) {
  let best = null;
  for (const [id, x] of Object.entries(s.box.pit[t])) {
    const v = x.outs * 1.0 - x.r * 3 + x.k;
    if (!best || v > best[0]) best = [v, id, x];
  }
  return best;
}
const ip = outs => `${Math.floor(outs / 3)}${outs % 3 ? '.' + (outs % 3) : ''}`;
/* 單場特殊紀錄：無安打、完全比賽、完全打擊、三響砲、雙響砲、猛打賞、單場雙位數三振（兩隊對戰才算投手紀錄） */
function feats(s) {
  const out = [], T = TEAMS(s);
  for (const i of T) {
    const pit = Object.entries(s.box.pit[i] || {}), outs = pit.reduce((a, [, x]) => a + x.outs, 0), bf = pit.reduce((a, [, x]) => a + (x.bf || 0), 0);
    if (s.n === 2) { const o = 1 - i, oh = Object.values(s.box.bat[o] || {}).reduce((a, x) => a + x.h, 0);
      if (oh === 0 && outs >= 27) {   // 至少投滿 9 局、對手零安打；沒讓任何人上壘（面對打者數＝出局數）就是完全比賽
        const perfect = bf === outs, who = pit.filter(([id]) => !isPP(id)).map(([id]) => id), solo = pit.length === 1;
        out.push({ k: perfect ? 'perfect' : 'nohit', t: i, ids: who, solo, txt: `${solo ? PL[who[0]].n : who.map(id => PL[id].n).join('、') + '聯手'}${perfect ? '投出完全比賽' : '投出無安打比賽'}` });
      } }
    for (const [id, x] of pit) if (!isPP(id) && x.k >= 10) out.push({ k: 'k10', t: i, ids: [id], txt: `${PL[id].n}單場 ${x.k} 次三振` });
    for (const [id, x] of Object.entries(s.box.bat[i] || {})) {
      const t3 = x.t || 0, d2 = x.d - t3, s1 = x.h - x.d - x.hr;
      if (s1 > 0 && d2 > 0 && t3 > 0 && x.hr > 0) out.push({ k: 'cycle', t: i, ids: [id], txt: `${PL[id].n}完成完全打擊（一安、二安、三安、全壘打）` });
      if (x.hr >= 3) out.push({ k: 'hr3', t: i, ids: [id], txt: `${PL[id].n}單場 ${x.hr} 轟` });
      else if (x.hr === 2) out.push({ k: 'hr2', t: i, ids: [id], txt: `${PL[id].n}單場雙響砲` });
      if (x.h >= 3) out.push({ k: 'hit3', t: i, ids: [id], txt: `${PL[id].n}單場 ${x.h} 安猛打賞` });
    }
  }
  return out;
}
function batLine(x) {
  const parts = [`${x.ab} 打數 ${x.h} 安打`];
  if (x.hr) parts.push(`${x.hr} 轟`); if (x.rbi) parts.push(`${x.rbi} 分打點`); if (x.sb) parts.push(`${x.sb} 盜`);
  return parts.join('、');
}
function news(s) {
  const r = s.result, w = r.winner, l = r.rank[1], N = s.names, ws = r.score[w], ls = r.score[l];
  const rr = (s.rng >>> 0) % 997;
  const v = arr => arr[rr % arr.length];
  const diff = ws - ls, total = ws + ls;
  const walk = s.notes.find(n => n.k === 'walkoff');
  const hrs = s.notes.filter(n => n.k === 'hr');
  const big = s.notes.filter(n => n.k === 'big').sort((a, b) => b.runs - a.runs)[0];
  const tb = topBatter(s, w), tp = topPitcher(s, w), lb = topBatter(s, l);
  const where = s.mode === 'cpu' ? `${LEVELS[s.level].name}` : s.mode === 'three' ? '三國大戰' : '友誼賽';
  let head;
  const mer = s.notes.find(n => n.k === 'mercy');
  const F = feats(s), fp = F.find(f => f.k === 'perfect'), fn = F.find(f => f.k === 'nohit'), fc = F.find(f => f.k === 'cycle'), f3 = F.find(f => f.k === 'hr3');
  if (fp) head = v([`完全比賽！${fp.solo ? PL[fp.ids[0]].n : N[fp.t] + '投手群'}讓${N[1 - fp.t]}27人上27人下`, `${N[fp.t]}寫下完全比賽，${r.score[fp.t]}比0封鎖${N[1 - fp.t]}`]);
  else if (fn) head = v([`無安打比賽！${fn.solo ? PL[fn.ids[0]].n : N[fn.t] + '投手群'}讓${N[1 - fn.t]}整場打不出安打`, `${N[fn.t]}演出無安打比賽，${N[1 - fn.t]}全場掛零安打`]);
  else if (fc) head = v([`${PL[fc.ids[0]].n}完全打擊！${N[fc.t]}${r.score[fc.t]}比${r.score[1 - fc.t]}${fc.t === w ? '勝出' : '雖敗猶榮'}`, `一場打齊一二三安和全壘打，${PL[fc.ids[0]].n}完成完全打擊`]);
  else if (f3) head = v([`${PL[f3.ids[0]].n}單場${s.box.bat[f3.t][f3.ids[0]].hr}轟，${N[f3.t]}砲火猛烈`, `${PL[f3.ids[0]].n}一個人炸裂，單場${s.box.bat[f3.t][f3.ids[0]].hr}支全壘打`]);
  else if (mer) head = v([`${N[w]}${r.innings}局就以${ws}比${ls}提前結束比賽`, `${N[w]}打線狂轟，${r.innings}局扣倒${N[l]}`]);
  else if (walk) head = v([`${N[w]}${r.innings}局演出再見好戲，${ws}比${ls}擊敗${N[l]}`, `再見！${N[w]}最後一擊逆轉${N[l]}`]);
  else if (diff >= 8) head = v([`${N[w]}火力全開，${ws}比${ls}大勝${N[l]}`, `${N[w]}打線炸裂，${diff}分差狂勝`]);
  else if (total >= 18) head = v([`砲聲隆隆的打擊戰，${N[w]}${ws}比${ls}勝出`, `雙方合計${total}分，${N[w]}笑到最後`]);
  else if (diff === 1) head = v([`一分差驚險戰，${N[w]}${ws}比${ls}險勝${N[l]}`, `${N[w]}守住一分領先，力退${N[l]}`]);
  else if (ls === 0) head = v([`${N[w]}投手群完封${N[l]}，${ws}比0收下勝利`, `零封！${N[w]}${ws}比0擊敗${N[l]}`]);
  else head = `${N[w]}${ws}比${ls}擊敗${N[l]}`;
  const p = [];
  if (s.n === 3) p.push(`【${where}】${N[r.rank[0]]}、${N[r.rank[1]]}、${N[r.rank[2]]}三隊混戰，最終${N[w]}以${ws}分奪下第一，${N[l]}${ls}分居次，${N[r.rank[2]]}${r.score[r.rank[2]]}分排第三${r.innings > 9 ? `，比賽一路打到延長第${r.innings}局` : ''}${mer ? `，${r.innings}局打完第一名已領先${diff}分，比賽依規則提前結束` : ''}。`);
  else p.push(`【${where}】${N[w]}與${N[l]}今天交手${r.innings > 9 ? `，雙方纏鬥到延長第${r.innings}局` : ''}，最終${N[w]}以${ws}比${ls}拿下勝利${mer ? `，${r.innings}局打完已領先${diff}分，比賽依規則提前結束` : ''}。`);
  if (fp || fn) { const f = fp || fn, x = f.ids.reduce((a, id) => a + s.box.pit[f.t][id].k, 0);
    p.push(`${f.txt}！${N[1 - f.t]}打者全場${fp ? '沒有任何人站上一壘' : '一支安打都沒有'}${x ? `，投手群送出${x}次三振` : ''}，${fp ? '這是棒球場上最難得的紀錄' : '寫下難得的紀錄'}。`); }
  const fo = F.filter(f => !['perfect', 'nohit'].includes(f.k));
  if (fo.length) p.push(`今天的特殊表現：${fo.slice(0, 6).map(f => f.txt).join('、')}${fo.length > 6 ? '等' : ''}。`);
  if (big) p.push(`比賽轉折出現在${big.inn}局${big.hn || ''}，${N[big.t]}打線串連，單局灌進${big.runs}分${big.t === w ? '，一舉拉開比分' : '，但仍無法改變最終結果'}。`);
  if (tb) { const pid = tb[1]; p.push(`${N[w]}的${PL[pid].n}是今天最亮眼的打者，${batLine(tb[2])}${tb[2].hr ? '，長打火力讓對手吃足苦頭' : '，穩定串連攻勢'}。`); }
  if (hrs.length) {
    const names = hrs.map(h => `${PL[h.id].n}（${h.inn}局）`);
    p.push(`全場共出現${hrs.length}支全壘打，開轟的有${names.slice(0, 5).join('、')}${hrs.length > 5 ? '等人' : ''}。`);
  } else p.push('全場沒有全壘打，得分全靠安打串連與跑壘。');
  if (tp) { const x = tp[2]; p.push(`投手方面，${PL[tp[1]].n}主投${ip(x.outs)}局${x.r ? `失${x.r}分` : '無失分'}${x.k ? `、送出${x.k}次三振` : ''}，是${N[w]}最穩定的一環。`); }
  if (lb && lb[2].h >= 2) p.push(`${N[l]}方面，${PL[lb[1]].n}${batLine(lb[2])}，雖敗猶榮。`);
  if (walk) p.push(`${r.innings}局最後一擊讓全場沸騰，${N[w]}隊友衝出休息區慶祝。`);
  const dps = s.notes.filter(n => n.k === 'dp').length;
  if (dps >= 2) p.push(`守備端全場出現${dps}次雙殺，多次化解危機。`);
  return { head, body: p };
}
function summary(s) {      // 給後台的精簡紀錄
  const r = s.result, teamStat = t => {
    let ab = 0, h = 0, hr = 0, bb = 0, k = 0, sb = 0, cs = 0;
    for (const x of Object.values(s.box.bat[t])) { ab += x.ab; h += x.h; hr += x.hr; bb += x.bb; k += x.k; sb += x.sb; cs += x.cs; }
    return { r: s.score[t], ab, h, hr, bb, k, sb, cs };
  };
  const lines = t => Object.entries(s.box.bat[t]).map(([id, x]) => [id, x.ab, x.h, x.hr, x.bb, x.k, x.rbi]);
  const plines = t => Object.entries(s.box.pit[t]).map(([id, x]) => [id, x.outs, x.bf, x.h, x.r, x.bb, x.k, x.hr]);
  return {
    t: Date.now(), mode: s.mode, n: s.n, level: s.level, inn: r.innings, win: r.winner, humanWin: s.mode === 'cpu' ? r.winner === 0 : s.mode === 'three' ? !!s.human[r.winner] : null,
    human: s.human, away: s.away, order: s.order, score: r.score, team: TEAMS(s).map(teamStat), pa: s.pa,
    picks: s.teams.map(T => T.picks), bat: TEAMS(s).map(lines), pit: TEAMS(s).map(plines),
    walkoff: !!s.notes.find(n => n.k === 'walkoff'), mercy: !!s.notes.find(n => n.k === 'mercy'), mins: Math.round((Date.now() - s.started) / 60000)
  };
}

const api = { TEST, p3ok, shiftTb, setEco, ECO_CTL, ECO_VEL, erOf, errVal, ern, ER_BASE, idNoise, staZone, warmOK, warmState, warmUp, sitDown, WARM_NEED, WARM_KEEP, WARM_MAX, COLD_PEN, HURT_F, HURT_P, markHurt, isHurt, FOCUS_UP, FOCUS_STA, focusOK, setFocus, init, libOf, OFFER, offerSize, halves, halfName, standing, TEAMS, pl, newGame, coinRoll, coinChoose, draftPick, draftPass, validPick, setLineup, setStarter, lineupReady,
  act, review, noReview, diveChance, decisions, feats, starCap, CAP_T, badCatcher, BAD_C, cpuReview, cpuDecide, ibb, posPitch, posPitchOK, isPP, setAlign, align, alignOK, rangeAt, cpuStep, changePitcher, substitute, swapPositions, canManage, fieldRange, paEV, centerPool, pWin, fatigue, curBatter, offT, defT,
  news, summary, ip, POS, SLOTS, POS_ZH, LEVELS, BASE_ZH, battingOrder, useGame, PLmap: () => PL };
if (typeof module !== 'undefined') module.exports = api; else root.YQ = api;
})(typeof window !== 'undefined' ? window : globalThis);
