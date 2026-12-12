/* 野球司令 比賽引擎：純邏輯，狀態全為 JSON（球員以 id 表示） */
(function (root) {
'use strict';
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SLOTS = POS.concat(['DH']);
const INF = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1 };
const OFp = { LF: 1, CF: 1, RF: 1 };
const MID = { '2B': 1, SS: 1, CF: 1 };
const HIT_DIR = { '1B': 'RF', '2B': 'CF', SS: 'CF', '3B': 'LF' };
const POS_ZH = { C: 'C', '1B': '1B', '2B': '2B', '3B': '3B', SS: 'SS', LF: 'LF', CF: 'CF', RF: 'RF', DH: 'DH' };
const DIR_ZH = { C: 'in front of the plate', '1B': 'to first', '2B': 'to second', '3B': 'to third', SS: 'to short', LF: 'to left', CF: 'to center', RF: 'to right' };
const LEVELS = [
  { name: 'Wild Card', off: -2 }, { name: 'Division Series', off: 0 }, { name: 'LCS', off: 1 },
  { name: 'World Series', off: 2 }, { name: 'Galaxy Series', off: 3 }];
const BASE_ZH = ['first', 'second', 'third', 'home'];
const DIR_EN = { C: 'in front of the plate', '1B': 'to first', '2B': 'to second', '3B': 'to third', SS: 'to short', LF: 'to left', CF: 'to center', RF: 'to right' };

let PL = {};
/* 野手投球：虛擬投手 'PP' + 野手 id（體力無限，平均型落點）。2026/12/11 起野手投球時是「平骰」：打者技巧、力量和投手控球、球威都不算（見 bat()） */
const PP_TB = {"K":[1,6],"C":[7,11],"1B":[12,23],"2B":[24,34],"3B":[35,44],"SS":[45,55],"LF":[56,67],"CF":[68,80],"RF":[81,94],"BB":[95,100]};
const PP_CV = -8, PP_GAP = 6, PP_BAT = 5;   // PP_BAT：野手投球時打者兩顆骰子各 +5
function mkPP(f, id) { return { id, kind: 'P', pp: f.id, n: f.n, tm: f.tm, st: 1, role: 'Hitters', ty: 'Position player pitching', sta: 9999, ctl: PP_CV, vel: PP_CV, tb: PP_TB, th: 'R', sc: 0 }; }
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
  for (const p of data.pitchers) PL[p.id] = Object.assign({ kind: 'P' }, p);
  // 額外球員庫：全部先載入（存檔裡的球員才找得到），每場比賽再依玩家勾選決定球池
  for (const [k, L] of Object.entries(libs || {})) {
    for (const f of L.fielders) PL[f.id] = k === 'sg' ? Object.assign({ kind: 'F' }, f) : starCap(Object.assign({ kind: 'F' }, f));   // 三國球池本來就要打擊戰，不壓
    for (const p of L.pitchers) PL[p.id] = Object.assign({ kind: 'P' }, p);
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
  say(s, 'Quick game: both lineups are set, play ball!', 'half');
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
    kind, maxStar, label: open ? 'Opening draft' : `Inning ${s.inning} draft`,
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
function halfName(s, h, len) { len = len || halves(s).length; h = h == null ? s.half : h; return len === 2 ? ['Top', 'Bot'][h] : ['Top', 'Mid', 'Bot'][h]; }
const offT = s => s.cur.off;
const defT = s => s.cur.def;
function startHalf(s) {
  s.outs = 0; s.bases = [null, null, null]; s.halfRuns = 0; s.stole = false; s.eo = 0; s.ue = {}; s.resp = {};
  const H = halves(s); s.cur = { off: H[s.half][0], def: H[s.half][1] }; s.top = s.half === 0;
  const o = offT(s);
  if (s.line[o][s.inning - 1] == null) s.line[o][s.inning - 1] = 0;
  s.hs = { pa: s.pa, onb: onBase(s, o) };
  s.teams[defT(s)].align = { of: 'n', inf: false };
  emit(s, { k: 'half', inning: s.inning, top: s.top, off: o, def: defT(s), hn: halfName(s), text: `${halfName(s)} ${s.inning}: ${s.names[o]} batting, ${s.names[defT(s)]} in the field` });
  if (s.inning >= 10 && !(s.season && s.season.noGhost)) {   // MLB 季後賽沒有突破僵局
    const T = s.teams[o]; const r = T.order[(T.li + 8) % 9];
    s.bases[1] = r; say(s, `Extra-inning rule: ${PL[r].n} starts on second`);
  }
  prePA(s);
}
function ibb(s) {   // 故意四壞
  const P = s.pending; if (!P || P.type !== 'offense' || s.result) return false;
  s.pending = null; s.stole = false;
  const d = defT(s), o = offT(s), D = s.teams[d], O = s.teams[o], bt = curBatter(s); O.li++; s.lastPA = { t: o, li: O.li, bt };
  warmTick(s); const px = boxP(s, d, D.pitcher); px.bf++; px.bb++; px.ibb = (px.ibb || 0) + 1; boxB(s, o, bt).bb++; s.pa++;   // 故意四壞不算體力
  say(s, `${PL[D.pitcher].n} intentional walk to ${PL[bt].n}`);
  forceAdvance(s, bt, bt);
  after(s); return true;
}
function cpuAlign(s, d) {
  const A = align(s, d), b = s.bases, o = offT(s), late = s.inning >= 7, diff = s.score[d] - s.score[o];
  const close = Math.abs(diff) <= 2, before = A.of + A.inf;
  A.inf = !!(late && close && b[2] && s.outs < 2);
  A.of = late && close && (b[1] || b[2]) ? 'in' : s.inning >= 9 && diff >= 1 && diff <= 3 && !b[1] && !b[2] ? 'back' : 'n';
  if (A.of + A.inf !== before) emit(s, { k: 'info', text: `${s.names[d]} defense: outfield ${{ n: 'normal', in: 'in', back: 'back' }[A.of]}${A.inf ? ', infield in' : ''}`, cls: '' });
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
      else { const f = T.bench.filter(id => PL[id].kind === 'F').sort((a, b) => PL[a].sc - PL[b].sc)[0]; if (!(f && posPitch(s, x.t, f, true))) { /* 牛棚沒人：緊急讓野手上去投（不受落後 6 分限制） */ markHurt(s, x.id); say(s, `Bullpen is empty, ${PL[x.id].n} has to keep pitching hurt (Control, Stuff −${HURT_P})`, 'bad'); } } }
    s.pInj = wait;
  }
  const d = defT(s), o = offT(s), D = s.teams[d];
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
  const b = s.bases, ops = [{ a: 'bat', label: 'Swing' }, { a: 'power', label: 'Power swing', sub: `Contact −${POW_SK}, Power +${POW_PW} · walks count as strikeouts` }], c = arm(s, 'C');
  if (s.season && !isPP(s.teams[defT(s)].pitcher)) ops.push({ a: 'grind', label: 'Grind', sub: 'Contact −10, Power −10 · the pitcher spends 6 stamina on this batter (15 in relief) and pacing does not work' });   // 季賽：干擾投手體力
  if (!s.stole) {
    if (b[0] && !b[1]) ops.push({ a: 'steal2', label: 'Steal second', p: pWin(spd(s, b[0]), c) });
    if (b[0] && !b[1] && b[2]) ops.push({ a: 'dsteal', label: 'Double steal', p: null });
    if (b[1] && !b[2]) ops.push({ a: 'steal3', label: 'Steal third', p: pWin(spd(s, b[1]), c + 10) });
    if (b[0] && !b[1]) ops.push({ a: 'hitrun', label: 'Hit and run', sub: `Contact −${HNR_SK}, Power −${HNR_PW} · no double play, runners take an extra base on a hit · runners at risk on a strikeout or fly out` });
  }
  const dirs = (a, lab, pf) => {   // 觸擊、強迫取分、偷點：自動點向成功率最高的方向（同分時依一壘、捕手前、三壘的順序）
    const all = BUNT_DIR.map(([pos, dl]) => { const f = fielder(s, pos), [lo, hi] = rangeAt(s, f, pos), pin = (hi - lo + 1) / 100; return { pos, dl, f, lo, hi, p: pf(pin, f) }; });
    const B = all.reduce((x, y) => (y.p > x.p + 1e-9 ? y : x));
    ops.push({ a: a + ':' + B.pos, label: lab, sub: `Bunts ${B.dl}・${POS_ZH[B.pos]} ${B.f.n} (range ${B.lo}–${B.hi})`, p: B.p, bunt: a });
  };
  if ((b[0] || b[1]) && !b[2] && s.outs < 2) dirs('bunt', 'Sacrifice bunt', pin => 1 - pin);
  if (b[2] && s.outs < 2) dirs('squeeze', 'Squeeze', pin => 1 - pin);
  if (!b[0] && !b[1] && !b[2]) { const sp = spd(s, curBatter(s)); dirs('bunthit', 'Bunt for a hit', (pin, f) => pin * pWin(sp, armOf(s, f) + 30) + (1 - pin) * pWin(sp, armOf(s, f))); }
  return ops;
}
const BUNT_DIR = [['1B', 'to first'], ['C', 'in front of the plate'], ['3B', 'to third']];
function align(s, t) { const T = s.teams[t == null ? defT(s) : t]; return T.align || (T.align = { of: 'n', inf: false }); }
function alignOK(s) { return s.n === 2 && (s.mode === 'cpu' || !!s.season); }
function ofBonus(s, pos) { return OFp[pos] && align(s).of === 'in' ? 30 : 0; }
function arm(s, pos) { const f = PL[s.teams[defT(s)].field[pos]]; return armOf(s, f) + ofBonus(s, pos); }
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
  emit(s, { k: 'info', text: `${s.names[t]} defense: outfield ${{ n: 'normal', in: 'in', back: 'back' }[A.of]}${A.inf ? ', infield in' : ''}`, cls: '' });
  return true;
}
function fielder(s, pos) { return PL[s.teams[defT(s)].field[pos]]; }
function curBatter(s) { const T = s.teams[offT(s)]; return T.order[T.li % 9]; }

/* 不會守捕手的人蹲捕：投手控球 −5 */
const BAD_C = 5;
function badCatcher(s, t) { const c = PL[s.teams[t].field.C]; return !!c && !(c.pos || []).includes('C'); }
function fatigue(s, t) {
  const T = s.teams[t], p = PL[T.pitcher], over = Math.ceil(T.bf + 1 - p.sta - (p.fsta || 0) - 1e-9), bc = badCatcher(s, t) ? BAD_C : 0, cp = coldPen(s, T.pitcher), hc = hurtCut(s, T.pitcher, p.ctl, HURT_P) + cp, hv = hurtCut(s, T.pitcher, p.vel, HURT_P) + cp;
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
  if (rbiId) boxB(s, o, rbiId).rbi++;
  const px = boxP(s, d0, rp); px.r++;
  if (!(s.ue && s.ue[rid]) && s.outs + (s.eo || 0) < 3) px.er = (px.er || 0) + 1;   // 自責分：失誤上壘的跑者、或本來三出局之後才得的分都不算
  s.maxDef = s.maxDef || {};
  for (const t of TEAMS(s)) { const best = Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u])); s.maxDef[t] = Math.max(s.maxDef[t] || 0, best - s.score[t]); }
  emit(s, { k: 'run', text: `${PL[rid].n} scores!`, score: s.score.slice() });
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
  if (runId && what !== 'Dive') {   // 盜壘、本壘攻防：跑者和接球的守備員都可能受傷
    const st = /steal/i.test(what), hm = /home/i.test(what);
    if (st || hm) {
      const p = st ? INJ_STEAL : INJ_HOME, why = st ? 'on a steal' : 'in a play at the plate', D = s.teams[defT(s)];
      const dpos = hm ? 'C' : /third/i.test(what) ? '3B' : 'SS';
      injRoll(s, offT(s), runId, p, why);
      injRoll(s, defT(s), D.field[dpos], p, why + ' making the tag');
    }
  }
  if (runId && isHurt(s, runId)) { const hc = hurtCut(s, runId, PL[runId].sp, HURT_F); att -= hc; extra = [extra, `hurt −${hc}`].filter(Boolean).join(', '); }   // 帶傷的跑者跑不快
  let win = ra + att > rd + dfn;
  if (s._dl) {   // 挑戰判決：記下這次對決；重播時依挑戰結果改判
    const k = s._dl.length;
    if (s.force && s.force.k === k) { win = s.force.win; extra = [extra, 'Overturned on replay'].filter(Boolean).join(', '); }
    s._dl.push({ k, win, tot: [ra + att, rd + dfn], what, runner: runId, off: offT(s), def: defT(s) });
  }
  { const d = defT(s), pos = POS.slice().sort((a, b) => POS_ZH[b].length - POS_ZH[a].length).find(q => String(dfnName).startsWith(POS_ZH[q]));
    const fid = pos && s.teams[d].field[pos]; if (fid) { const F = boxF(s, d, fid, pos); F[3]++; if (!win) F[2]++; } }
  if (runId && !win && s.notes) {   // 防守成功：本壘觸殺、壘間傳殺、撲接成功（盜壘有阻殺、雙殺另外算，不重複）
    const t = defT(s), st = /steal/i.test(what);
    if (what === 'Dive' || what === 'Dive, then throw to first') s.notes.push({ k: 'dive', t });
    else if (!st && /home/i.test(what)) s.notes.push({ k: 'hout', t });
    else if (!st && !/^Double play|^Bunt for a hit|^Hit and run/.test(what)) s.notes.push({ k: 'tout', t });
  }
  const ovr = !!(s.force && s._dl && s.force.k === s._dl.length - 1);   // 挑戰推翻後的重播：不再擲骰動畫
  emit(s, { k: 'duel', what, runner: PL[runId].n, att, ra, dfnName, dfn, rd, win, extra: extra || '', labs, ovr });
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
  const ev = { k: 'duel', review: true, what: `Replay challenge: ${R.what}`, runner: PL[R.runner].n, att: R.win ? margin : 0, ra: R.win ? wr : cr,
    dfnName: s.names[R.def], dfn: R.win ? 0 : margin, rd: R.win ? cr : wr, win: runSafe, extra: `${s.names[team]}challenge · no speed/arm bonus, original winner +${margin}・${flip ? 'Call overturned!' : 'Call stands'}` };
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
  }
}
function offense(s, a) {
  const b = s.bases, c = arm(s, 'C'), C = fielder(s, 'C').n, o = offT(s);
  if (a === 'steal2') {
    s.stole = true; const r = b[0]; b[0] = null;
    if (duel(s, 'Steal second', r, PL[r].sp, `Catcher ${C}`, c)) { b[1] = r; boxB(s, o, r).sb++; say(s, `${PL[r].n} steals the base!`, 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, `${PL[r].n} is caught stealing`, 'bad'); }
    return after(s);
  }
  if (a === 'steal3') {
    s.stole = true; const r = b[1]; b[1] = null;
    if (b[0]) { b[1] = b[0]; b[0] = null; }
    if (duel(s, 'Steal third', r, PL[r].sp, `Catcher ${C}`, c + 10, 'Catcher +10')) { b[2] = r; boxB(s, o, r).sb++; say(s, `${PL[r].n} steals third!`, 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, `${PL[r].n} is caught stealing third`, 'bad'); }
    return after(s);
  }
  if (a === 'dsteal') {
    s.stole = true; say(s, 'Double steal from first and third!');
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
    { a: 'tag2', label: 'Tag at second', p: 1 - pWin(spd(s, b[0]), arm(s, 'C')) },
    { a: 'home', label: `Throw home (${POS_ZH[rp]} cuts it off and throws)`, p: 1 - pWin(spd(s, b[2]), arm(s, rp)) },
    { a: 'none', label: 'No throw', sub: 'Let the runner take second; runner on third holds', p: null }];
}
function dstealResolve(s, ch) {
  const b = s.bases, o = offT(s);
  if (ch === 'none') {   // 守方不處理：一壘跑者上二壘（無防守行為，不記盜壘），三壘跑者留在三壘
    const r = b[0]; b[0] = null; b[1] = r;
    say(s, `No throw from the defense, ${PL[r].n} takes second (no stolen base); runner on third holds`);
    return after(s);
  }
  if (ch === 'tag2') {
    const r = b[0]; b[0] = null;
    if (duel(s, 'Double steal: second', r, PL[r].sp, `Catcher ${fielder(s, 'C').n}`, arm(s, 'C'))) { b[1] = r; boxB(s, o, r).sb++; say(s, 'Safe at second', 'good'); }
    else { addOut(s); boxB(s, o, r).cs++; say(s, 'Runner tagged out at second', 'bad'); }
  } else {
    const r1 = b[0], r3 = b[2], rp = relayPos(s); b[0] = null; b[1] = r1; b[2] = null; boxB(s, o, r1).sb++;
    say(s, 'The defense ignores second and throws home!');
    if (duel(s, 'Double steal: home', r3, PL[r3].sp, `${POS_ZH[rp]} ${fielder(s, rp).n}`, arm(s, rp))) { boxB(s, o, r3).sb++; scoreRun(s, r3, null); }
    else { addOut(s); boxB(s, o, r3).cs++; say(s, `${PL[r3].n} is tagged out at the plate`, 'bad'); }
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
  warmTick(s); if (s.season) staUse(s, defT(s), 1 + (rispP(s) ? RISP_U : 0)); else T.bf++; boxP(s, defT(s), T.pitcher).bf++; s.pa++;
  emit(s, { k: 'pa', batter: PL[bt].n, pitcher: PL[T.pitcher].n, bunt: true, squeeze: !!sq });
  const r = buntField(s, sq ? 'sq' : 'sac', dir), b = s.bases;
  const lead = b[2] ? 2 : b[1] ? 1 : 0, runner = b[lead];
  const forced = lead === 0 || (lead === 1 ? !!b[0] : !!(b[0] && b[1]));
  s.ctx = { bt, pos: r.pos, lead, forced, runner };
  if (!r.inside) { say(s, sq ? 'Ball placed out of range, squeeze is on!' : 'Ball placed out of range, sacrifice bunt succeeds', 'good'); return buntResolve(s, 'first'); }
  const att = PL[runner].sp + (forced ? 0 : 20);
  s.pending = { type: 'bunt_def', team: defT(s), options: [
    { a: 'first', label: sq ? 'Take the sure out at first (run scores)' : 'Take the sure out at first' },
    { a: 'lead', label: `Throw to ${BASE_ZH[lead + 1]} for the lead runner${forced ? '' : ' (runner +20)'}`, p: 1 - pWin(att, armOf(s, r.f)) }] };
}
function buntResolve(s, ch) {
  const c = s.ctx, b = s.bases, o = offT(s);
  if (ch === 'first') {
    addOut(s); boxB(s, o, c.bt).sh++; advanceAll(s, 1, c.bt);
  } else {
    const f = fielder(s, c.pos), att = PL[c.runner].sp + (c.forced ? 0 : 20);
    b[c.lead] = null;
    for (let i = c.lead - 1; i >= 0; i--) if (b[i]) { b[i + 1] = b[i]; b[i] = null; }
    const safe = duel(s, `Bunt, throw to ${BASE_ZH[c.lead + 1]}`, c.runner, att, `${POS_ZH[c.pos]} ${f.n}`, armOf(s, f), c.forced ? '' : 'not a force, runner +20');
    boxB(s, o, c.bt).ab++;
    if (safe) {
      if (c.lead === 2) scoreRun(s, c.runner, null); else b[c.lead + 1] = c.runner;
      say(s, 'Fielder\'s choice fails, everyone safe', 'good');
    } else { addOut(s); say(s, `${PL[c.runner].n} out, batter reaches first`, 'bad'); }
    b[0] = c.bt;
  }
  return after(s);
}
function buntHit(s, dir) {
  s.stole = false;
  const D = defT(s), T = s.teams[D], bt = curBatter(s), o = offT(s); s.teams[o].li++; s.lastPA = { t: o, li: s.teams[o].li, bt };
  warmTick(s); if (s.season) staUse(s, D, 1 + (rispP(s) ? RISP_U : 0)); else T.bf++; const px = boxP(s, D, T.pitcher); px.bf++; s.pa++;
  emit(s, { k: 'pa', batter: PL[bt].n, pitcher: PL[T.pitcher].n, bunt: true, drag: true });
  const r = buntField(s, 'drag', dir), bx = boxB(s, o, bt);
  bx.ab++;
  if (r.inside) say(s, `${POS_ZH[r.pos]} fields it quickly, arm +30`);
  if (duel(s, 'Bunt for a hit: first', bt, PL[bt].sp, `${POS_ZH[r.pos]} ${r.f.n}`, armOf(s, r.f) + (r.inside ? 30 : 0), r.inside ? 'fields it quickly, fielder +30' : '')) {
    bx.h++; px.h++; s.bases[0] = bt; say(s, `${PL[bt].n} beats out the bunt, infield single!`, 'good');
  } else { addOut(s); say(s, `${PL[bt].n} is thrown out at first`, 'bad'); }
  return after(s);
}

/* 情蒐小組（季賽）：投手情蒐讓自家打者技巧 +INTEL，打者情蒐讓對方打者技巧 −INTEL */
const INTEL = 1;
/* 帶傷上場：沒人可換只好硬上，野手技巧、力量 −5，投手控球、球威 −3（季賽另外多休一場） */
const isHurt = (s, id) => !!(s.hurt && s.hurt[id]);
const HURT_F = 5, HURT_P = 3;
/* 帶傷上場的懲罰：季賽野手 −5、投手 −3；PVP（2026/12/12，逼玩家準備板凳深度）所有數據打 53 折（力量 30 → 16、守備範圍變窄、肩膀變弱），失誤值加倍（2 → 4） */
const HURT_K = 0.53;
const pvpHurt = s => !!(s.season && s.season.pvp);
const hurtCut = (s, id, v, flat) => !isHurt(s, id) ? 0 : pvpHurt(s) ? Math.max(0, v - Math.round(v * HURT_K)) : flat;
const armOf = (s, f) => f.ar - hurtCut(s, f.id, f.ar, 0);
/* 投手體力區：以體力點數算，剩 6 點以下黃色、3 點以下紅色（先發每人 1 點＝剩 6／3 人次；後援每人 3 點＝剩 2／1 人次）、透支 3 */
const STA_Y = 6, STA_R = 3;
function pCost(s, t, id) { return (s.season && s.season.cost && s.season.cost[id]) || (s.teams[t].usedP[0] === id ? 1 : 3); }
function staZone(s, t) { const T = s.teams[t], id = T.pitcher; if (isPP(id)) return 0; const rem = PL[id].sta - T.bf; if (rem < 0) return 3; const pts = rem * pCost(s, t, id); return pts <= STA_R ? 2 : pts <= STA_Y ? 1 : 0; }
/* ---------- 牛棚熱身（季賽） ----------
   下令熱身扣 1 點，再經過 2 個打席才熱好；熱好可以維持 5 個打席，第 6 個打席自動再扣 1 點繼續待命，直到上場或叫他坐下。
   只算自己防守時的打席。沒熱好就上場：差幾個打席就罰幾位打者（冷的投手罰 2 位），控球、球威各 −5。
   局首換投、投手受傷被迫換人不罰。同時最多 2 人在熱身。 */
const WARM_NEED = 2, WARM_KEEP = 5, WARM_MAX = 2, COLD_PEN = 5;
const warmOK = s => !!s.season;
function warmOf(s, t) { s.warm = s.warm || {}; return s.warm[t] || (s.warm[t] = {}); }
function warmPts(s, t) { s.wpts = s.wpts || {}; return s.wpts[t] || (s.wpts[t] = {}); }
function warmState(s, t, id) { const w = s.warm && s.warm[t] && s.warm[t][id]; return !w ? { st: 'cold' } : w.need > 0 ? { st: 'warming', need: w.need } : { st: 'ready', left: WARM_KEEP - w.ready }; }
function warmUp(s, t, id) {
  const T = s.teams[t], W = warmOf(s, t);
  if (!warmOK(s) || !T.pen.includes(id) || W[id] || Object.keys(W).length >= WARM_MAX) return false;
  W[id] = { need: WARM_NEED, ready: 0 }; const P = warmPts(s, t); P[id] = (P[id] || 0) + 1;
  say(s, `${s.names[t]} bullpen: ${PL[id].n} starts warming up`); return true;
}
function sitDown(s, t, id) { const W = warmOf(s, t); if (!W[id]) return false; delete W[id]; say(s, `${s.names[t]} bullpen: ${PL[id].n} sits down`); return true; }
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
   對方纏鬥：先發 6 點、後援 15 點（省力投球被纏鬥抵消）。PA 用掉的人次記在投手紀錄的 su，賽後乘上每人次的點數扣體力 */
const FOCUS_U = 2 / 3, ECO_U = 2 / 3, ECO_CTL = 2, ECO_VEL = 6, RISP_U = 1 / 3;
const costOf = (s, pid) => (s.season && s.season.cost && s.season.cost[pid]) || 1;
const grindU = (s, pid) => costOf(s, pid) >= 3 ? 5 / 3 : 2;   // 纏鬥：先發 6 點＝2 人次；後援 15 點＝5/3 人次
function staUse(s, d, u) { const D = s.teams[d]; D.bf += u; const px = boxP(s, d, D.pitcher); px.su = (px.su || 0) + u; }
const rispP = s => !!(s.season && (s.bases[1] || s.bases[2]));   // 得點圈壓力（只在季賽／PVP）
function focusOK(s, t) { return !!(s.season && !isPP(s.teams[t].pitcher)); }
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
  if (focus) { ctl += FOCUS_UP; vel += FOCUS_UP; say(s, `${P.n} bears down!`); }
  const eco = !focus && !grind && s.ecoArm === d && focusOK(s, d); s.ecoArm = null;   // 對方纏鬥時省力投球沒有用
  if (eco) { ctl -= ECO_CTL; vel -= ECO_VEL; say(s, `${P.n} paces himself`); }
  warmTick(s);
  if (s.season) staUse(s, d, (grind ? grindU(s, D.pitcher) : eco ? ECO_U : 1) + (focus ? FOCUS_U : 0) + (rispP(s) ? RISP_U : 0));
  else D.bf += grind ? 3 : 1;
  const px0 = boxP(s, d, D.pitcher); px0.bf++; if (grind) px0.grind = (px0.grind || 0) + 1; if (focus) px0.focus = (px0.focus || 0) + 1; s.pa++;   // 干擾：比賽中算 3 人次
  const hurt = isHurt(s, bt) ? 1 : 0, hSk = hurtCut(s, bt, B.sk, HURT_F), hPw = hurtCut(s, bt, B.pw, HURT_F);
  const SK = flat ? PP_BAT : B.sk - hSk + intelSk(s, o, d) - (power ? POW_SK : grind ? 10 : hnr ? HNR_SK : 0), PW = flat ? PP_BAT : B.pw - hPw + (power ? POW_PW : grind ? -10 : hnr ? -HNR_PW : 0);
  if (hnr) say(s, `Hit and run! ${PL[s.bases[0]].n} breaks with the pitch`);
  const r1 = d100(s), d1 = r1 - ctl + SK;
  const e = { k: 'pa', batter: B.n, bh: B.b, pitcher: P.n, r1, ctl, sk: SK, d1, tired: over, tb, power: !!power, grind, hnr, focus, eco, hurt: !!hurt && !flat, phurt: isHurt(s, D.pitcher) && !flat, cold: ctlCold && !flat, flat };
  let res, pos = null, d2 = null, extra = 0;
  if (d1 <= 0 || d1 <= tb.K[1]) res = 'K';
  else if (d1 > 100) { pos = pick(s, ['LF', 'CF', 'RF']); extra = d1 - 100; }
  else if (d1 >= tb.BB[0]) res = power ? 'K' : 'BB';   // 強振見球就揮：四壞球區也算三振（2026/12/11）
  else pos = POS.find(q => tb[q][0] <= d1 && d1 <= tb[q][1]);
  e.zone = res || pos; e.over100 = extra;
  if (!res) {
    const r2 = d100(s); d2 = r2 - vel + PW + extra;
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
  e.res = res; e.text = er ? er.text : resText(res, pos, d2);
  const dv = s.season && pos ? diveChance(res, pos, d2, e.lo, e.hi) : null;
  if (dv) { const f = fielder(s, pos); e.dive = dv.diff; e.text = `Hard-hit ball ${DIR_EN[pos] || ''} — ${f.n} has a chance to dive!`; }
  else if (pos && res !== 'HR') { const F = boxF(s, d, D.field[pos], pos); F[0]++; if (res === 'GO' || res === 'FLY' || res === 'POP') F[1]++; if (e.err) F[4] = (F[4] || 0) + 1; }
  emit(s, e);
  s.ctx = { bt, pos, d2, res, hnr: hnr ? s.bases[0] : null, scoop: !!(er && er.kind === 'S') };
  if (dv) {
    s.ctx.dive = dv;
    s.pending = { type: 'dive', team: d, options: [{ a: true, label: 'Dive', sub: `batter +${dv.diff * 10} (beyond range by ${dv.diff} × 10) · injury roll either way`, p: 1 - pWin(dv.diff * 10, 0) }, { a: false, label: 'Don\'t dive', sub: resText(res, pos, d2) }] };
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
  const dz = DIR_EN[pos], o = { v, roll, fname: f.n, pos };
  if (res === 'FLY' && OFp[pos]) return Object.assign(o, { kind: 'O', res: 'E_O', text: `${d2 <= 0 ? 'Shallow fly' : 'Fly ball'} ${dz}, ${f.n} drops it for an error!` });
  if (res !== 'GO') return Object.assign(o, { kind: 'C', res: 'E_C', text: `Bloop ${dz}, ${f.n} drops it for an error!` });
  const thr = pos === '1B' ? false : pos === 'C' ? rnd(s) < 0.7 : rnd(s) < 0.5;
  if (!thr) return Object.assign(o, { kind: 'C', res: 'E_C', text: `Ground ball ${dz}, ${f.n} boots it for an error!` });
  const f1 = fielder(s, '1B'), [lo, hi] = rangeAt(s, f1, '1B'), r = d100(s);
  o.scoop = { roll: r, lo, hi, name: f1.n, ok: r >= lo && r <= hi };
  if (o.scoop.ok) return Object.assign(o, { kind: 'S', res: 'GO', text: `Ground ball ${dz}, ${f.n} throws it wide, but first baseman ${f1.n} digs it out!` });
  return Object.assign(o, { kind: 'T', res: 'E_T', text: `Ground ball ${dz}, ${f.n} throws it away and the ball rolls into foul territory!` });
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
  say(s, `${PL[id].n} ${why} injured${games > 0 ? `, out for ${games} games` : ', must leave the game'}`, 'bad');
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
  const safe = duel(s, 'Dive', c.bt, dv.diff * 10, `${POS_ZH[c.pos]} ${f.n}`, 0, `beyond range by ${dv.diff} × 10`, ['Let it go', 'Dive']);
  const F = boxF(s, d, f.id, c.pos); F[0]++;
  if (!safe) { F[1]++; c.res = inf ? 'GO' : 'FLY'; c.dove = true; }
  else if (c.res === '2B_OF') { c.res = '3B_OF'; say(s, 'The ball skips past the glove for a triple!', 'good'); }
  // 受傷骰：1–85 沒事、86–95 退場、96–98 退場並休息 1 場、99 休息 2 場、100 休息 3 場
  const r = d100(s), games = r <= 85 ? -1 : r <= 95 ? 0 : r <= 98 ? 1 : r <= 99 ? 2 : 3;   // 2026/12/12 調降：受傷 30% → 15%
  if (games < 0) say(s, `Injury roll ${r}: ${f.n} is fine`);
  else {
    say(s, `Injury roll ${r}: ${f.n} ${games === 0 ? ' injured, must leave the game' : ` injured and leaves the game, out for ${games} games`}`, 'bad');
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
  say(s, `${s.names[x.t]}: ${PL[x.id].n} leaves with an injury, ${PL[nid].n} takes over at ${POS_ZH[pos]}`, 'bad');
}
/* 受傷退場：電腦隊伍自動換最適合的人；玩家的球隊跳出選單自己選。回傳 true 代表在等玩家選人 */
function injurySubs(s) {
  while (s.injOut && s.injOut.length) {
    const x = s.injOut[0], T = s.teams[x.t];
    if (T.order.indexOf(x.id) < 0) { s.injOut.shift(); continue; }
    const { pos, cand } = injCands(s, x);
    if (!pos) { s.injOut.shift(); continue; }
    if (!cand.length) { s.injOut.shift(); markHurt(s, x.id); say(s, `No position players left on the bench, ${PL[x.id].n} has to keep playing hurt (${pvpHurt(s) ? 'every rating cut to 53%, error value doubled' : `Contact, Power −${HURT_F}`})`, 'bad'); continue; }
    if (s.human[x.t]) {
      s.pending = { type: 'injsub', team: x.t, inj: PL[x.id].n, pos: POS_ZH[pos], options: cand.map(id => { const q = PL[id], [lo, hi] = pos === 'DH' ? [0, 0] : fieldRange(q, pos), rw = hi - lo; return { a: id, label: q.n, sub: `${POS_ZH[pos]}range ${rw} · Con ${q.sk} Pow ${q.pw} Spd ${q.sp}` }; }) };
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
    if (z === 3) injRoll(s, d, D.pitcher, 0.01, 'from overwork');
    else if (z === 2) injRoll(s, d, D.pitcher, 0.002, 'from fatigue'); }
  switch (res) {
    case 'K': bx.k++; px.k++; addOut(s); if (c.hnr) hnrK(s); return after(s);
    case 'BB': {
      bx.bb++; px.bb++;
      if (rnd(s) < 0.1) { bx.hbp = (bx.hbp || 0) + 1; px.hbp = (px.hbp || 0) + 1; say(s, `Hit by pitch! ${PL[bt].n} takes first`, 'bad'); forceAdvance(s, bt, bt); injRoll(s, o, bt, INJ_HBP, 'hit by a pitch'); return after(s); }
      forceAdvance(s, bt, bt); return after(s); }
    case 'POP': addOut(s); return after(s);
    case 'FLY': addOut(s); if (c.hnr && OFp[pos]) hnrBack(s); return flyAfter(s);
    case 'GO': return groundOut(s);
    case 'E_C': case 'E_T': case 'E_O': {   // 失誤上壘：算打數，不算安打
      bx.roe = (bx.roe || 0) + 1;
      errorAdvance(s, res === 'E_C' ? 'C' : res === 'E_T' ? 'T' : 'O', bt);
      say(s, res === 'E_C' ? `${B.n} reaches first on the error` : res === 'E_T' ? `${B.n} takes second on the throwing error, every runner moves up two bases` : `${B.n} reaches first on the error, every runner moves up one base`, 'good');
      return after(s); }
    case '1B_IF': {   // 內野安打：被迫進壘的跑者推進；右半邊（一壘、二壘方向）的滾地球，二壘跑者沒被迫也會推進到三壘（跟滾地球出局一樣）
      bx.h++; px.h++;
      const r2 = !b[0] && b[1] && !b[2] && (pos === '1B' || pos === '2B') ? b[1] : null;
      forceAdvance(s, bt, bt);
      if (r2) { s.bases[2] = r2; s.bases[1] = null; say(s, `${PL[r2].n} moves up to third on the ground ball to the right side`); }
      return after(s); }
    case '1B_OF': case '1B_OVER': {
      bx.h++; px.h++; advanceAll(s, 1, bt);
      s.ctx.of = OFp[pos] ? pos : (HIT_DIR[pos] || pick(s, ['LF', 'CF', 'RF'])); s.ctx.hit = 1;
      if (c.hnr && s.bases[1] === c.hnr && !s.bases[2]) { s.bases[2] = c.hnr; s.bases[1] = null; say(s, `Hit and run works, ${PL[c.hnr].n} goes first to third!`, 'good'); return placeBatter(s); }
      return extraOffer(s);
    }
    case '2B_IF': case '2B_OF': {
      bx.h++; bx.d++; px.h++; advanceAll(s, 2, bt);
      s.ctx.of = OFp[pos] ? pos : (HIT_DIR[pos] || pick(s, ['LF', 'CF', 'RF'])); s.ctx.hit = 2;
      if (c.hnr && s.bases[2] === c.hnr) { s.bases[2] = null; scoreRun(s, c.hnr, bt); say(s, `Hit and run works, ${PL[c.hnr].n} scores all the way from first!`, 'good'); return placeBatter(s); }
      return extraOffer(s);
    }
    case '3B_OF': {
      bx.h++; bx.d++; bx.t = (bx.t || 0) + 1; px.h++; advanceAll(s, 3, bt); s.bases[2] = bt;
      return after(s);
    }
    case 'HR': {
      bx.h++; bx.hr++; px.h++; px.hr++;
      if (b[0] && b[1] && b[2]) { s.notes.push({ k: 'gslam', t: o, id: bt }); say(s, `${B.n} grand slam!`, 'good'); }
      for (let i = 2; i >= 0; i--) if (b[i]) scoreRun(s, b[i], bt);
      s.bases = [null, null, null]; scoreRun(s, bt, bt);
      s.notes.push({ k: 'hr', t: o, id: bt, inn: s.inning });
      if (O.li === 1) { s.notes.push({ k: 'leadhr', t: o, id: bt }); say(s, `${B.n} homers in his first at-bat!`, 'good'); }
      return after(s);
    }
  }
}
function resText(res, pos, d2) {
  const dz = pos ? DIR_EN[pos] : '', fz = pos ? POS_ZH[pos] : '';
  switch (res) {
    case 'K': return 'Strikeout';
    case 'BB': return 'Walk';
    case 'POP': return MID[pos] ? `Bloop caught ${dz}` : `Foul out ${dz}`;
    case 'FLY': return d2 <= 0 ? (pos === 'CF' ? 'Shallow fly caught in center' : `Foul out ${dz}`) : `Fly out ${dz}`;
    case 'GO': return `Ground ball ${dz}`;
    case 'E_C': return `Error ${dz} (fielding)`;
    case 'E_T': return `Error ${dz} (throw)`;
    case 'E_O': return `Dropped fly ${dz}`;
    case '1B_IF': return `Infield single ${dz}`;
    case '1B_OF': return `Bloop single ${dz}`;
    case '1B_OVER': return pos === 'C' ? 'Single dribbled down the line, the catcher can\'t get to it' : `Single over the ${fz}`;
    case '2B_IF': return pos === 'C' ? 'Double ripped down the line' : `Double ripped ${dz}`;
    case '3B_OF': return `Triple past the ${fz}`;
    case '2B_OF': return `Double over the ${fz}'s head`;
    case 'HR': return `Home run ${dz}!`;
  }
}

/* 打帶跑失敗：三振時跑者已經在半路，捕手直接傳二壘；外野飛球接殺時跑者要趕回一壘 */
function hnrK(s) {
  const c = s.ctx, b = s.bases, o = offT(s), r = c.hnr;
  if (s.outs >= 3 || b[0] !== r) return;
  b[0] = null;
  if (duel(s, 'Hit and run: steal after the strikeout', r, PL[r].sp, `Catcher ${fielder(s, 'C').n}`, arm(s, 'C'))) { b[1] = r; boxB(s, o, r).sb++; say(s, `Batter strikes out, but ${PL[r].n} steals the base`, 'good'); }
  else { addOut(s); boxB(s, o, r).cs++; say(s, `Strike 'em out, throw 'em out: ${PL[r].n} is out at second, double play!`, 'bad'); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
}
function hnrBack(s) {
  const c = s.ctx, b = s.bases, r = c.hnr, f = fielder(s, c.pos);
  if (s.outs >= 3 || b[0] !== r) return;
  if (duel(s, 'Hit and run: back to first', r, PL[r].sp - HNR_BACK, `${POS_ZH[c.pos]} ${f.n}`, arm(s, c.pos), `runner already going −${HNR_BACK}`)) say(s, `${PL[r].n} gets back to first in time`);
  else { b[0] = null; addOut(s); say(s, `${PL[r].n} can't get back, double play!`, 'bad'); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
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
    say(s, `The outfielder is down on the ground, ${PL[r].n} trots home!`, 'good');
    return after(s);
  }
  if (b[2]) {
    const dep = (50 - c.d2) * 2, a3 = arm(s, c.pos) + dep;   // 飛球深度：第二顆骰子比 50 每少 1 點肩膀 +2、每多 1 點 −2
    const dn = `Fly depth ${c.d2}: arm ${dep >= 0 ? '+' : '−'}${Math.abs(dep)}`;
    c.tag = { from: 2, arm: a3, note: [dn, ofBonus(s, c.pos) ? 'Outfield in +30' : ''].filter(Boolean).join(', ') };
    s.pending = { type: 'tag', team: offT(s), options: [{ a: true, label: `Runner on third tags for home`, sub: `runner +${SF_BONUS}・${dn}`, p: pWin(spd(s, b[2]) + SF_BONUS, a3) }, { a: false, label: 'Hold' }] };
    return;
  }
  if (b[1]) {
    const base = { LF: 60, CF: 50, RF: 40 }[c.pos], dep2 = (base - c.d2) * 2, a2 = arm(s, c.pos) + dep2;   // 衝三壘：左 60、中 50、右 40 為基準，每點 ±2
    const dn2 = `Fly depth ${c.d2} (${POS_ZH[c.pos]} base ${base}): arm ${dep2 >= 0 ? '+' : '−'}${Math.abs(dep2)}`;
    c.tag = { from: 1, arm: a2, note: [dn2, ofBonus(s, c.pos) ? 'Outfield in +30' : ''].filter(Boolean).join(', ') };
    s.pending = { type: 'tag', team: offT(s), options: [{ a: true, label: 'Runner on second goes to third', sub: dn2, p: pWin(spd(s, b[1]), a2) }, { a: false, label: 'Hold' }] };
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
      if (duel(s, 'Sac fly: tag up and go home', r, PL[r].sp + SF_BONUS, `${POS_ZH[c.pos]} ${f.n}`, c.tag.arm, [`runner +${SF_BONUS}`, c.tag.note].filter(Boolean).join(', '))) {
        scoreRun(s, r, c.bt); const bx = boxB(s, o, c.bt); bx.ab--; bx.sf++;
      } else { addOut(s); say(s, `${PL[r].n} is tagged out at home, double play!`, 'bad'); }
    } else {
      const r = b[1]; b[1] = null;
      if (duel(s, 'Tag up: go to third', r, PL[r].sp, `${POS_ZH[c.pos]} ${f.n}`, c.tag.arm, c.tag.note)) b[2] = r;
      else { addOut(s); say(s, `${PL[r].n} is tagged out at third`, 'bad'); }
    }
  }
  return after(s);
}

/* 內野滾地球 */
/* 內野滾地球傳本壘：第二顆骰子離 50 每差 1 點，守備員處理時間變長，肩膀 −1 */
function homeArm(s, c) { return arm(s, c.pos) + (align(s).inf ? 30 : 0) - Math.abs((c.d2 || 50) - 50); }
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
    s.pending = { type: 'go_run', team: offT(s), options: [{ a: true, label: 'Runner on third breaks for home', sub: `Throw home: ${POS_ZH[c0.pos]} arm −${off} (ball is ${off})${align(s).inf ? ', infield in +30' : ''}`, p: pWin(spd(s, b[2]), homeArm(s, c0)) }, { a: false, label: 'Stay at third' }] };
    return;
  }
  if (b[2] && b[0] && b[1]) c0.go3 = true;
  if (c0.go3 === false && !b[0]) return groundResolve(s, 'first');
  const c = s.ctx, left = c.pos === '3B' || c.pos === 'SS', pivot = left ? '2B' : 'SS';
  c.pivot = pivot;
  const ops = [{ a: 'first', label: 'Take the sure out at first', sub: b[0] && c.hnr ? 'Hit and run on, the runner from first is already going, no chance for two' : undefined }];
  if (b[0] && !c.hnr) ops.push({ a: 'dp', label: `Turn two (${POS_ZH[pivot]} relays to first)`, sub: `throw to second, arm +${dpB2(c.pos)}, relay to first +20${dpLefty(s, c.bt) ? `, lefty batter +${LEFT_DP}` : ''}`, p: (1 - pWin(spd(s, b[0]), arm(s, c.pos) + dpB2(c.pos))) * (1 - pWin(dpRunAtt(s, c.bt), arm(s, pivot) + 20)) });
  if (b[2] && c.go3 !== false) ops.push({ a: 'home', label: `Throw home to get the runner from third${align(s).inf ? ' (infield in +30)' : ''}`, sub: `ball is ${Math.abs((c.d2 || 50) - 50)}: arm −${Math.abs((c.d2 || 50) - 50)}`, p: 1 - pWin(spd(s, b[2]), homeArm(s, c)) });
  s.pending = { type: 'go_def', team: defT(s), options: ops };
}
function groundResolve(s, ch) {
  const c = s.ctx, b = s.bases, o = offT(s), r1 = b[0], r2 = b[1], r3 = b[2];
  const right = c.pos === '1B' || c.pos === '2B';
  if (ch === 'first' && c.dove) {
    c.dove = false;
    const f1 = fielder(s, c.pos);
    if (duel(s, 'Dive, then throw to first', c.bt, PL[c.bt].sp, `${POS_ZH[c.pos]} ${f1.n}`, arm(s, c.pos), 'Gets up and throws after the dive')) {
      const d0 = defT(s), F = boxF(s, d0, f1.id, c.pos); F[1]--;
      boxB(s, o, c.bt).h++; boxP(s, d0, s.teams[d0].pitcher).h++;
      const nb = [c.bt, null, null], hold = r3 && c.go3 === false;
      if (r3 && !hold) scoreRun(s, r3, c.bt);
      if (hold) nb[2] = r3;
      if (r1) { nb[1] = r1; if (r2) nb[2] = r2; }
      else if (r2) { if (right && !hold) nb[2] = r2; else nb[1] = r2; }
      s.bases = nb; say(s, 'Too late after the dive, infield single!', 'good');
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
    if (duel(s, 'Double play: throw to second', r1, PL[r1].sp, `${POS_ZH[c.pos]} ${f2.n}`, arm(s, c.pos) + b2, `${POS_ZH[c.pos]}throw to second +${b2}`)) {
      // 二壘失手：野手選擇，全員安全
      const nb0 = [c.bt, r1, null], hold = r3 && c.go3 === false;
      if (r2) nb0[2] = r2; else if (hold) nb0[2] = r3;
      s.bases = nb0; say(s, 'Too late at second, fielder\'s choice, everyone safe', 'good');
      if (r3 && !hold) scoreRun(s, r3, c.bt);
      return after(s);
    }
    addOut(s); say(s, `${PL[r1].n} is forced out at second`);
    const nb = [null, null, null];
    if (r2) nb[2] = r2;
    const f = fielder(s, c.pivot);
    let safe = false;
    if (duel(s, 'Double play: batter to first', c.bt, dpRunAtt(s, c.bt), `${POS_ZH[c.pivot]} ${f.n}`, arm(s, c.pivot) + 20, ['relay to first +20', dpLefty(s, c.bt) ? `lefty batter +${LEFT_DP}` : ''].filter(Boolean).join(', '))) { safe = true; nb[0] = c.bt; say(s, 'Batter beats it out, no double play'); }
    else { addOut(s); say(s, 'Double play!', 'bad'); emit(s, { k: 'hl', what: 'dp', text: 'Double play!', pivot: f.n, runner: PL[r1].n, chain: [c.pos, c.pivot, '1B'].map(q => ({ C: 2, '1B': 3, '2B': 4, '3B': 5, SS: 6, LF: 7, CF: 8, RF: 9 })[q]).join('-') }); s.notes.push({ k: 'dp', t: defT(s), inn: s.inning }); }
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
  if (duel(s, 'Throw home', r3, PL[r3].sp, `${POS_ZH[c.pos]} ${f.n}`, homeArm(s, c), [`ball is ${Math.abs((c.d2 || 50) - 50)}: arm −${Math.abs((c.d2 || 50) - 50)}`, align(s).inf ? 'Infield in +30' : ''].filter(Boolean).join(', '))) scoreRun(s, r3, c.bt);
  else { addOut(s); say(s, `${PL[r3].n} is tagged out at home`, 'bad'); }
  return after(s);
}

/* 安打後搶壘 */
/* 安打後多搶壘的跑者加成：二壘跑者遇一壘安打衝本壘 +20（兩出局 +30）；兩出局時其他多搶壘（一壘跑者衝三壘、二壘安打一壘跑者衝本壘）+10 */
function homeBonus(s, c) { return c.hit === 1 ? (s.outs === 2 ? 30 : 20) : (s.outs === 2 ? 10 : 0); }
function thirdBonus(s) { return s.outs === 2 ? 10 : 0; }
const SF_BONUS = 20;   // 高飛犧牲打：三壘跑者回本壘 +20
function extraOffer(s) {
  const c = s.ctx, b = s.bases, a = arm(s, c.of);
  if (s.outs < 3) {
    if (b[2] && (c.hit === 2 ? true : true)) {
      // 單打：三壘上的是原二壘跑者；二壘打：三壘上的是原一壘跑者
      c.lead = 2;
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[2]].n} races home`, sub: homeBonus(s, c) ? `runner going +${homeBonus(s, c)}` : '', p: pWin(spd(s, b[2]) + homeBonus(s, c), a) }, { a: false, label: 'Hold at third' }] };
      return;
    }
    if (c.hit === 1 && b[1] && !b[2]) {
      c.lead = 1;
      s.pending = { type: 'extra', team: offT(s), options: [{ a: true, label: `${PL[b[1]].n} goes for third`, sub: thirdBonus(s) ? 'two outs, running on contact +10' : '', p: pWin(spd(s, b[1]) + thirdBonus(s), a) }, { a: false, label: 'Hold at second' }] };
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
      const hb = homeBonus(s, c);
      if (duel(s, 'Race home', r, PL[r].sp + hb, `${POS_ZH[c.of]} ${f.n}`, arm(s, c.of), [hb ? `runner going +${hb}` : '', ofBonus(s, c.of) ? 'Outfield in +30' : ''].filter(Boolean).join(', '))) scoreRun(s, r, c.bt);
      else { addOut(s); say(s, `${PL[r].n} is gunned down at home by ${f.n}!`, 'bad'); }
    } else {
      const r = b[1]; b[1] = null;
      if (b[0]) { b[1] = b[0]; b[0] = null; }
      const tb3 = thirdBonus(s);
      if (duel(s, 'Take the extra base', r, PL[r].sp + tb3, `${POS_ZH[c.of]} ${f.n}`, arm(s, c.of), [tb3 ? `two outs, running on contact +${tb3}` : '', ofBonus(s, c.of) ? 'Outfield in +30' : ''].filter(Boolean).join(', '))) b[2] = r;
      else { addOut(s); say(s, `${PL[r].n} is tagged out at third`, 'bad'); }
    }
  }
  return placeBatter(s);
}
function placeBatter(s) {
  const c = s.ctx, b = s.bases;
  if (c.hit === 1) { b[0] = c.bt; return after(s); }
  b[1] = c.bt;
  if (c.res === '2B_OF' && c.pos === 'RF' && !b[2] && s.outs < 3) {
    s.pending = { type: 'batter3', team: offT(s), options: [{ a: true, label: `${PL[c.bt].n} goes for third`, p: pWin(spd(s, c.bt), arm(s, 'RF')) }, { a: false, label: 'Hold at second' }] };
    return;
  }
  return after(s);
}
function batter3Resolve(s, go) {
  const c = s.ctx, b = s.bases, f = fielder(s, 'RF');
  if (go) {
    b[1] = null;
    if (duel(s, 'Batter tries for third', c.bt, PL[c.bt].sp, `Right fielder ${f.n}`, arm(s, 'RF'), ofBonus(s, 'RF') ? 'Outfield in +30' : '')) { b[2] = c.bt; say(s, 'Triple!', 'good'); }
    else { addOut(s); say(s, `${PL[c.bt].n} is tagged out at third`, 'bad'); }
  }
  return after(s);
}

/* ---------- 每個動作結束後 ---------- */
// 提前結束（call game）：打完 4 局領先 10 分、5 局 8 分、7 局 6 分（領先＝第一名領先第二名）
function mercy(inn, s) {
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
  if (kind === 'mercy') { s.notes.push({ k: 'mercy', inn: s.inning, diff: st.lead }); say(s, `Game called (mercy rule: up ${mercy(s.inning, s)}+ after ${s.inning})`, 'half'); }
  if (kind === 'walkoff') s.notes.push({ k: 'walkoff', t: st.leader, inn: s.inning });
  return endGame(s);
}
function after(s) {
  s.ctx = null;
  const H = halves(s), last = s.half === H.length - 1, st = standing(s);
  if (last && st.leader === offT(s) && st.lead >= need(s.inning, s)) return finish(s, s.inning < 9 && st.lead >= mercy(s.inning, s) ? 'mercy' : 'walkoff');
  if (s.outs >= 3) return endHalf(s);
  prePA(s);
}
function scoreText(s) { return s.order.map(t => `${s.names[t]} ${s.score[t]}`).join(': '); }
function onBase(s, t) { let n = 0; for (const x of Object.values(s.box.bat[t] || {})) n += x.h + x.bb; return n; }
function endHalf(s) {
  if (s.hs && s.outs >= 3 && s.pa - s.hs.pa === 3 && onBase(s, offT(s)) === s.hs.onb) {
    s.notes.push({ k: 'p123', t: defT(s), inn: s.inning }); say(s, `${s.names[defT(s)]} 1-2-3 inning!`, 'good');
  }
  { const o = offT(s), d = defT(s), O = s.teams[o], D = s.teams[d], lp = s.lastPA, fromPA = lp && lp.t === o && lp.li === O.li;
    const over = Math.max(0, D.bf - PL[D.pitcher].sta);
    var snap = { off: o, def: d, bt: fromPA ? lp.bt : curBatter(s), shift: fromPA ? -1 : 0, p: D.pitcher, bf: D.bf, over, field: Object.assign({}, D.field), bases: s.bases.slice(), outs: s.outs, inning: s.inning, hn: halfName(s) }; }
  emit(s, { k: 'end', snap, text: `End of the ${({ Top: 'top', Bot: 'bottom', Mid: 'middle' })[halfName(s)]} of the ${s.inning}${['th','st','nd','rd'][s.inning % 10 < 4 && (s.inning < 11 || s.inning > 13) ? s.inning % 10 : 0]}, ${scoreText(s)}` });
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
    if (tied.length < s.active.length) { s.active = tied; say(s, `Extra innings: ${tied.map(t => s.names[t]).join(', ')} tied, play continues`, 'half'); }
  }
  s.inning++; s.half = 0;
  if (!s.season && !s.quick && s.inning >= 3 && s.inning % 2 === 1) { startDraft(s, 'mid'); return; }   // 季賽、快速比賽沒有局間選秀
  startHalf(s);
}
function endGame(s) {
  s.pending = null; s.phase = 'final';
  const st = standing(s), w = st.leader;
  s.result = { winner: w, rank: st.rank, score: s.score.slice(), innings: s.inning, endedTop: s.top, mercy: !!s.notes.find(n => n.k === 'mercy') };
  emit(s, { k: 'final', text: `Game over! ${s.names[w]} win` });
}

/* ---------- 換人 ---------- */
function canManage(s, t) { return s.phase === 'play' && s.pending && s.pending.type === 'offense'; }
function changePitcher(s, t, pid, forced) {
  const T = s.teams[t];
  if (!T.pen.includes(pid) || t !== defT(s)) return false;
  let pen = 0, note = '';
  if (warmOK(s)) {   // 熱身：局首換投自動熱好（沒熱過的扣 1 點）；受傷被迫換人不罰；其他差幾個打席罰幾位
    const W = warmOf(s, t), w = W[pid], P = warmPts(s, t), top = !s.hs || s.pa === s.hs.pa;
    if (forced) note = ' (emergency entry, had time to warm up)';
    else if (top) { if (!w) P[pid] = (P[pid] || 0) + 1; }
    else { pen = w ? w.need : WARM_NEED; if (pen) note = ` (not warm, first ${pen} batters Control, Stuff −${COLD_PEN})`; }
    delete W[pid];
  }
  pinResp(s, t); T.pen.splice(T.pen.indexOf(pid), 1); T.pitcher = pid; T.usedP.push(pid); boxP(s, t, pid);
  const wp = (s.wpts && s.wpts[t] && s.wpts[t][pid]) || 0, cst = (s.season && s.season.cost && s.season.cost[pid]) || 1;
  T.bf = wp / cst;   // 熱身花掉的體力（換算成人次）
  if (pen) (s.cold = s.cold || {})[pid] = pen;
  (s.relief = s.relief || {})[t] = { id: pid, lead: s.score[t] - Math.max(...TEAMS(s).filter(u => u !== t).map(u => s.score[u])) };
  addApp(s, t, pid);
  say(s, `${s.names[t]} pitching change: ${PL[pid].n} enters${note}`, pen ? 'bad' : undefined);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function posPitchOK(s, t) {
  if (!s.season || s.n !== 2 || s.result || t !== defT(s)) return false;
  return s.score[1 - t] - s.score[t] >= PP_GAP && s.teams[t].bench.some(id => PL[id].kind === 'F');
}
function posPitch(s, t, fid, emergency) {
  const T = s.teams[t];
  if (!((emergency && s.season && t === defT(s)) || posPitchOK(s, t)) || !T.bench.includes(fid) || PL[fid].kind !== 'F') return false;
  const pid = 'PP' + fid; PL[pid]; pinResp(s, t);
  T.bench.splice(T.bench.indexOf(fid), 1); T.pitcher = pid; T.usedP.push(pid); T.bf = 0; boxP(s, t, pid); addApp(s, t, pid);
  say(s, `${s.names[t]} pitching change: position player ${PL[fid].n} takes the mound (flat dice: no ratings count for either side, the batter gets +5 on both dice)`);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function substitute(s, t, slot, newId) {
  const T = s.teams[t];
  if (!T.bench.includes(newId)) return false;
  const old = T.order[slot], pos = Object.keys(T.field).find(k => T.field[k] === old);
  T.order[slot] = newId; T.field[pos] = newId; T.bench.splice(T.bench.indexOf(newId), 1); T.removed.push(old);
  const bi = s.bases.indexOf(old);
  let kind = 'Defensive sub';
  if (bi >= 0 && t === offT(s)) { s.bases[bi] = newId; kind = 'Pinch runner'; if (s.resp && s.resp[old] != null) s.resp[newId] = s.resp[old]; if (s.ue && s.ue[old]) s.ue[newId] = 1; }   // 代跑繼承責任投手、非自責
  else if (t === offT(s) && curBatter(s) === newId) kind = 'Pinch hitter';
  boxB(s, t, newId);
  say(s, `${s.names[t]} ${kind}: ${PL[newId].n} replaces ${PL[old].n} (${POS_ZH[pos]})`);
  if (s.pending && s.pending.type === 'offense') s.pending.options = offenseOptions(s);
  return true;
}
function swapPositions(s, t, a, b) {
  const T = s.teams[t], A = T.order[a], B = T.order[b];
  const pa = Object.keys(T.field).find(k => T.field[k] === A), pb = Object.keys(T.field).find(k => T.field[k] === B);
  T.field[pa] = B; T.field[pb] = A;
  say(s, `${s.names[t]} defensive switch: ${PL[A].n} to ${POS_ZH[pb]}, ${PL[B].n} to ${POS_ZH[pa]}`);
  return true;
}

/* ---------- 電腦 AI ---------- */
function closeGame(s) { const o = offT(s), best = Math.max(...s.active.filter(t => t !== o).map(t => s.score[t])); return Math.abs(s.score[o] - best) <= 1; }
const RV = { K: -0.29, O: -0.26, BB: 0.31, S: 0.46, D: 0.77, H: 1.40 };
function paEV(b, p, rng) {
  const tb = p.tb; let ev = 0;
  for (let r1 = 1; r1 <= 100; r1++) {
    const d1 = r1 - p.ctl + b.sk;
    if (d1 <= 0 || d1 <= tb.K[1]) { ev += RV.K; continue; }
    let poss, extra = 0;
    if (d1 > 100) { poss = ['LF', 'CF', 'RF']; extra = d1 - 100; }
    else if (d1 >= tb.BB[0]) { ev += RV.BB; continue; }
    else { const q = POS.find(z => tb[z][0] <= d1 && d1 <= tb[z][1]); if (!q) { ev += RV.O; continue; } poss = [q]; }
    let sub = 0;
    for (const pos of poss) {
      const [lo, hi] = rng[pos] || [10, 60], inf = pos === 'C' || pos === '1B' || pos === '2B' || pos === '3B' || pos === 'SS';
      for (let r2 = 1; r2 <= 100; r2++) {
        const d2 = r2 - p.vel + b.pw + extra;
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
const tac = (s, t, k) => (s.tac && s.tac[t] && s.tac[t][k]) || 0;
function cpuPitching(s, t) {
  const T = s.teams[t];
  if (isPP(T.pitcher)) return;
  if (T.bf >= PL[T.pitcher].sta && posPitchOK(s, t) && !(s.season && s.season.pvp) && (s.score[1 - t] - s.score[t] >= 8 || T.pen.length <= 2)) {   // PVP 不派野手投球（落後太多就靠提前結束規則）
    const f = T.bench.filter(id => PL[id].kind === 'F').sort((a, b) => PL[a].sc - PL[b].sc)[0];
    if (f && posPitch(s, t, f)) return;
  }
  const hook = PL[T.pitcher].sta + (T.usedP.length === 1 ? [2, 0, -3][tac(s, t, 'pc') + 1] : 0);   // 先發：投久多 2 人次、早換少 3 人次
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
    if (Object.keys(W).length) return;
    const sp = (s.season && s.season.spPen) || [], rp = T.pen.filter(id => !sp.includes(id)), pool = rp.length ? rp : T.pen;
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
      const bestDir = k => { const os = P.options.filter(o => o.bunt === k); if (!os.length) return null; return os.reduce((x, y) => (y.p > x.p ? y : x)).a; };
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
    case 'injsub': return P.options[0].a;
    case 'dsteal_def': { const h = find('home'), t2 = find('tag2'); if (h.p >= 0.45) return 'home'; if (t2.p < 0.3 && h.p < 0.3) return 'none'; return 'tag2'; }
    case 'bunt_def': { const l = find('lead'); return l.p >= 0.6 ? 'lead' : 'first'; }
    case 'go_run': { const t = P.options[0], late = s.inning >= 7 && s.score[defT(s)] - s.score[offT(s)] >= 0, rn = RUNADJ[tac(s, P.team, 'rn') + 1]; return t.p >= (late ? 0.42 : 0.5) + rn; }
    case 'go_def': { const h = find('home'); if (h && h.p >= 0.5) return 'home'; if (find('dp')) return 'dp'; return 'first'; }
    case 'tag': { const t = P.options[0]; return t.p >= (s.ctx.tag.from === 2 ? 0.5 : 0.7) + RUNADJ[tac(s, P.team, 'rn') + 1]; }
    case 'extra': { const t = P.options[0]; return t.p >= (s.ctx.lead === 2 ? 0.55 : 0.7) + RUNADJ[tac(s, P.team, 'rn') + 1]; }
    case 'batter3': return P.options[0].p >= 0.65 + RUNADJ[tac(s, P.team, 'rn') + 1];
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
        out.push({ k: perfect ? 'perfect' : 'nohit', t: i, ids: who, solo, txt: `${solo ? PL[who[0]].n : who.map(id => PL[id].n).join(', ') + ' (combined)'}${perfect ? ' threw a perfect game' : ' threw a no-hitter'}` });
      } }
    for (const [id, x] of pit) if (!isPP(id) && x.k >= 10) out.push({ k: 'k10', t: i, ids: [id], txt: `${PL[id].n} had ${x.k} K` });
    for (const [id, x] of Object.entries(s.box.bat[i] || {})) {
      const t3 = x.t || 0, d2 = x.d - t3, s1 = x.h - x.d - x.hr;
      if (s1 > 0 && d2 > 0 && t3 > 0 && x.hr > 0) out.push({ k: 'cycle', t: i, ids: [id], txt: `${PL[id].n} hit for the cycle` });
      if (x.hr >= 3) out.push({ k: 'hr3', t: i, ids: [id], txt: `${PL[id].n} had ${x.hr} HR` });
      else if (x.hr === 2) out.push({ k: 'hr2', t: i, ids: [id], txt: `${PL[id].n} had a two-homer game` });
      if (x.h >= 3) out.push({ k: 'hit3', t: i, ids: [id], txt: `${PL[id].n} had ${x.h} hits` });
    }
  }
  return out;
}
function batLine(x) {
  const parts = [`${x.h}-for-${x.ab}`];
  if (x.hr) parts.push(`${x.hr} HR`); if (x.rbi) parts.push(`${x.rbi} RBI`); if (x.sb) parts.push(`${x.sb} SB`);
  return parts.join(', ');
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
  const where = s.mode === 'cpu' ? `${LEVELS[s.level].name}` : s.mode === 'three' ? 'Three-Way Battle' : 'Exhibition';
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  let head;
  const mer = s.notes.find(n => n.k === 'mercy');
  if (mer) head = v([`${N[w]} end it early, ${ws}-${ls} after ${r.innings}`, `${N[w]} bats explode, ${N[l]} routed in ${r.innings} innings`]);
  else if (walk) head = v([`Walk-off! ${N[w]} beat ${N[l]} ${ws}-${ls} in the ${ord(r.innings)}`, `Walk-off! ${N[w]} stun ${N[l]} with the last swing`]);
  else if (diff >= 8) head = v([`${N[w]} rout ${N[l]} ${ws}-${ls}`, `${N[w]} bats erupt in a ${diff}-run win`]);
  else if (total >= 18) head = v([`Slugfest: ${N[w]} outlast ${N[l]} ${ws}-${ls}`, `${total} runs scored, ${N[w]} have the last laugh`]);
  else if (diff === 1) head = v([`Nail-biter: ${N[w]} edge ${N[l]} ${ws}-${ls}`, `${N[w]} hold on to a one-run lead over ${N[l]}`]);
  else if (ls === 0) head = v([`${N[w]} pitchers blank ${N[l]}, ${ws}-0`, `Shutout! ${N[w]} blank ${N[l]} ${ws}-0`]);
  else head = `${N[w]} beat ${N[l]} ${ws}-${ls}`;
  const p = [];
  const xtra = r.innings > 9 ? ` in ${r.innings} innings` : '';
  if (s.n === 3) p.push(`[${where}] In a three-way battle between ${N[r.rank[0]]}, ${N[r.rank[1]]} and ${N[r.rank[2]]}, ${N[w]} took first with ${ws} runs, ${N[l]} were second with ${ls} and ${N[r.rank[2]]} third with ${r.score[r.rank[2]]}${xtra}${mer ? `; the leader was up by ${diff} after ${r.innings} and the game was called` : ''}.`);
  else p.push(`[${where}] ${N[w]} beat ${N[l]} ${ws}-${ls}${xtra}${mer ? `; up by ${diff} after ${r.innings}, the game was called under the mercy rule` : ''}.`);
  if (big) p.push(`The turning point came in the ${({ Top: 'top', Bot: 'bottom', Mid: 'middle' })[big.hn] || ''} of the ${ord(big.inn)}, when ${N[big.t]} strung together a ${big.runs}-run inning${big.t === w ? ' to pull away' : ', but it wasn\'t enough'}.`);
  if (tb) { const pid = tb[1]; p.push(`${PL[pid].n} of the ${N[w]} was the standout bat, going ${batLine(tb[2])}${tb[2].hr ? ' and doing damage with the long ball' : ' and keeping the offense moving'}.`); }
  if (hrs.length) {
    const names = hrs.map(h => `${PL[h.id].n} (${ord(h.inn)})`);
    p.push(`${hrs.length} home run${hrs.length > 1 ? 's were' : ' was'} hit: ${names.slice(0, 5).join(', ')}${hrs.length > 5 ? ' and others' : ''}.`);
  } else p.push('No home runs today; every run came from stringing hits together and running the bases.');
  if (tp) { const x = tp[2]; p.push(`On the mound, ${PL[tp[1]].n} went ${ip(x.outs)} innings${x.r ? `, allowing ${x.r} run${x.r > 1 ? 's' : ''}` : ' without allowing a run'}${x.k ? ` with ${x.k} strikeout${x.k > 1 ? 's' : ''}` : ''}, the steadiest arm for the ${N[w]}.`); }
  if (lb && lb[2].h >= 2) p.push(`For the ${N[l]}, ${PL[lb[1]].n} went ${batLine(lb[2])} in a losing effort.`);
  if (walk) p.push(`The walk-off in the ${ord(r.innings)} sent the crowd into a frenzy as the ${N[w]} poured out of the dugout.`);
  const dps = s.notes.filter(n => n.k === 'dp').length;
  if (dps >= 2) p.push(`The defense turned ${dps} double plays to get out of trouble.`);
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

const api = { TEST, setEco, ECO_CTL, ECO_VEL, erOf, errVal, ern, ER_BASE, idNoise, staZone, warmOK, warmState, warmUp, sitDown, WARM_NEED, WARM_KEEP, WARM_MAX, COLD_PEN, HURT_F, HURT_P, markHurt, isHurt, FOCUS_UP, FOCUS_STA, focusOK, setFocus, init, libOf, OFFER, offerSize, halves, halfName, standing, TEAMS, pl, newGame, coinRoll, coinChoose, draftPick, draftPass, validPick, setLineup, setStarter, lineupReady,
  act, review, noReview, diveChance, decisions, feats, starCap, CAP_T, badCatcher, BAD_C, cpuReview, cpuDecide, ibb, posPitch, posPitchOK, isPP, setAlign, align, alignOK, rangeAt, cpuStep, changePitcher, substitute, swapPositions, canManage, fieldRange, paEV, centerPool, pWin, fatigue, curBatter, offT, defT,
  news, summary, ip, POS, SLOTS, POS_ZH, LEVELS, BASE_ZH, battingOrder, useGame, PLmap: () => PL };
if (typeof module !== 'undefined') module.exports = api; else root.YQ = api;
})(typeof window !== 'undefined' ? window : globalThis);
