/* 野球司令 季賽模式：聯盟狀態（純 JSON）與經營邏輯。比賽本身交給 YQ 引擎。 */
(function (root) {
'use strict';
const E = root.YQ || (typeof require !== 'undefined' ? require('./engine.js') : null);
const SD = root.YQ_SEASON;
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const INF = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1 };
const POS_ZH = E.POS_ZH;
const TEAM_NAMES = ['Thunderbolts', 'Blaze', 'Gales', 'Ironhawks', 'Dragons', 'Tide'];
const $M = v => `${v < 0 ? '-' : ''}$${(Math.abs(v) / 10).toFixed(Math.abs(v) % 10 ? 1 : 0)}M`;
const DAYS = 120, HALF = 60, WEEK = 4;
const MAXF = 15, MAXP = 10, MINF = 10, MINP = 7;
const START_CASH = 1000;
const capOf = year => 700 + 50 * (year - 1);
/* 門票收入（萬）：每場依自己球隊的表現計算 */
const PAY = { xwin: 3, home: 17, away: 12, single: 0.7, xbh: 1.2, hr: 2.5, run: 0.8, k: 0.8, dp: 1.5, sb: 1.5, qs: 4, leadhr: 3, p123: 1, walkoff: 5, gslam: 4, multi3: 1, multihr: 3, cg: 4, sho: 8, save: 2, cs: 1, comeback: 5 };
const BONUS = { half: 50, year: 100, champ: 200, runner: 80 };
const TRAIN_F = { sk: 'Contact', pw: 'Power', sp: 'Speed', ar: 'Arm', rng: 'Range' };
const TRAIN_P = { ctl: 'Control', vel: 'Stuff', ssta: 'Stamina' };
const TIER = { 0: null, 5: [0.25, 0.15], 10: [0.35, 0.08] };   // [進步, 退步]

/* ---------- 亂數 ---------- */
function rnd(L) {
  L.rng = (L.rng + 0x6D2B79F5) | 0; let t = L.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (L, n) => Math.floor(rnd(L) * n);
function shuffle(L, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(L, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function gauss(L, m, sd) { let u = 0; for (let i = 0; i < 6; i++) u += rnd(L); return m + (u - 3) * sd * 0.7071 * 1.414; }

/* ---------- 分數、星級、薪水 ---------- */
const isF = p => p.kind === 'F';
function dvOf(p) { return ((p.hi - p.lo) - (INF[p.pos[0]] ? 64 : 59)) / 6; }
function fScore(p) { return Math.round(((p.sk + p.pw) + p.sp * 0.4 + p.ar * 0.2 + dvOf(p) * 4 + 0.8 * Math.max(p.sk, p.pw, p.sp)) * 10) / 10; }
function pScore(p) {
  if (p.base) return Math.round((p.base.sc + (p.ctl - p.base.ctl) * p.dctl + (p.vel - p.base.vel) * p.dvel + (p.ssta - p.base.ssta) * 0.44) * 10) / 10;
  const m = SD.pmodel, c = m.coef, ti = m.types.indexOf(p.ty);
  return Math.round((c[0] + c[1] * p.ctl + c[2] * p.vel + c[3] * p.sta + (ti > 0 ? c[3 + ti] : 0)) * 10) / 10;
}
function scoreOf(p) { return isF(p) ? fScore(p) : pScore(p); }
function starOf(p, sc) {
  const th = isF(p) ? SD.fth : SD.pth; let s = 1;
  for (let k = 2; k <= 5; k++) if (sc >= th[k]) s = k;
  return s;
}
function salOf(p, sc) {   // 依分數查月薪對照表
  const t = isF(p) ? SD.fpay : SD.ppay;
  if (sc <= t[0][0]) return 10;
  if (sc >= t[t.length - 1][0]) return 100;
  for (let i = 1; i < t.length; i++) if (sc <= t[i][0]) {
    const [a, x] = t[i - 1], [b, y] = t[i]; return Math.max(10, Math.min(100, Math.round(x + (y - x) * (sc - a) / Math.max(0.01, b - a))));
  }
  return 10;
}

/* ---------- 建立聯盟 ---------- */
function newLeague(opt) {
  const L = {
    v: 1, rng: opt.seed || 12345, year: 1, phase: 'draft', day: 0, names: opt.names, human: 0,
    pl: {}, own: {}, sal: {}, sta: {}, free: [], teams: [], sched: [], log: [], news: [], hist: [],
    stats: {}, rec: null, playoff: null, draft: null, champ: {}, over: null, rookieNo: 0
  };
  for (const f of SD.fielders) L.pl[f.id] = Object.assign({ kind: 'F' }, JSON.parse(JSON.stringify(f)));
  for (const p of SD.pitchers) {
    const q = Object.assign({ kind: 'P' }, JSON.parse(JSON.stringify(p)));
    q.base = { sc: p.sc, ctl: p.ctl, vel: p.vel, ssta: p.ssta }; q.mx = p.ssta; L.pl[q.id] = q;
  }
  for (const id in L.pl) { L.sal[id] = L.pl[id].sal; L.free.push(id); }
  for (let t = 0; t < 6; t++) L.teams.push({ name: opt.names[t], human: t === 0, cash: START_CASH, roster: [], lu: null, rot: [], rotI: 0, train: {}, raise: {}, tier: {} });
  apply(L);
  startDraft(L, 'main');
  return L;
}
/* 把聯盟裡的球員數值寫進比賽引擎的球員表（同一個物件，介面也看得到） */
function apply(L) {
  const PL = E.PLmap();
  for (const id in L.pl) PL[id] = Object.assign(PL[id] || {}, L.pl[id]);
}
const P = (L, id) => L.pl[id];
const payroll = (L, t) => L.teams[t].roster.reduce((a, id) => a + L.sal[id], 0);
const cntK = (L, t, k) => L.teams[t].roster.filter(id => L.pl[id].kind === k).length;
const hasC = (L, t) => L.teams[t].roster.some(id => L.pl[id].kind === 'F' && L.pl[id].pos.includes('C'));

/* ---------- 選秀（S 型），開季與季末新秀 ---------- */
function startDraft(L, kind) {
  let ord;
  if (kind === 'main') ord = shuffle(L, [0, 1, 2, 3, 4, 5]);
  else ord = standingsOrder(L, 'year').slice().reverse();     // 新秀：戰績最差先選
  const pool = kind === 'main' ? L.free.slice() : L.free.filter(id => L.pl[id].rookie === L.year - 1);
  L.draft = { kind, ord, k: 0, pool, done: [false, false, false, false, false, false], log: [], rounds: kind === 'main' ? 99 : 3, picks: [0, 0, 0, 0, 0, 0] };
  L.phase = 'draft';
  advanceDraft(L, true);
}
function draftTeam(d) { const n = 6, r = Math.floor(d.k / n), i = d.k % n; return d.ord[r % 2 ? n - 1 - i : i]; }
function minCost(L, t, extraF, extraP, without) {   // 補到最低人數最少要多少錢
  const needF = Math.max(0, MINF - cntK(L, t, 'F') - extraF), needP = Math.max(0, MINP - cntK(L, t, 'P') - extraP);
  const cheap = k => L.free.filter(id => id !== without && L.pl[id].kind === k).map(id => L.sal[id]).sort((a, b) => a - b);
  const a = cheap('F').slice(0, needF), b = cheap('P').slice(0, needP);
  return a.reduce((x, y) => x + y, 0) + b.reduce((x, y) => x + y, 0);
}
function canSign(L, t, id) {
  const p = L.pl[id]; if (!p || !L.free.includes(id)) return false;
  if (p.kind === 'F' ? cntK(L, t, 'F') >= MAXF : cntK(L, t, 'P') >= MAXP) return false;
  const left = capOf(L.year) - payroll(L, t) - L.sal[id];
  if (left < 0) return false;
  if (L.phase === 'draft' && L.draft.kind === 'main') return left >= minCost(L, t, p.kind === 'F' ? 1 : 0, p.kind === 'P' ? 1 : 0, id);
  return true;
}
function validDraft(L, t, id) { return L.draft.pool.includes(id) && canSign(L, t, id); }
function advanceDraft(L, initial) {
  const d = L.draft;
  for (let t = 0; t < 6; t++) {
    if (d.done[t]) continue;
    if (d.picks[t] >= d.rounds || !d.pool.some(id => validDraft(L, t, id))) d.done[t] = true;
  }
  if (d.done.every(Boolean)) return finishDraft(L);
  if (!initial) d.k++;
  for (let i = 0; i < 12; i++) { const t = draftTeam(d); if (!d.done[t]) { d.turn = t; return; } d.k++; }
  d.turn = d.ord.find(t => !d.done[t]);
}
function sign(L, t, id) {
  L.free.splice(L.free.indexOf(id), 1); L.teams[t].roster.push(id); L.own[id] = t;
  const p = L.pl[id];
  if (p.kind === 'P') L.sta[id] = L.sta[id] == null ? p.mx : L.sta[id];
  if (!L.teams[t].train[id]) L.teams[t].train[id] = p.kind === 'F' ? bestTrain(p) : 'ctl';
}
function draftPick(L, t, id) {
  const d = L.draft;
  if (L.phase !== 'draft' || d.turn !== t || !validDraft(L, t, id)) return false;
  sign(L, t, id); d.pool.splice(d.pool.indexOf(id), 1); d.picks[t]++;
  d.log.push({ t, id, k: d.k });
  advanceDraft(L);
  return true;
}
function draftPass(L, t) {
  const d = L.draft; if (L.phase !== 'draft' || d.turn !== t) return false;
  if (d.kind === 'main' && (cntK(L, t, 'F') < MINF || cntK(L, t, 'P') < MINP || !hasC(L, t))) return false;
  d.done[t] = true; advanceDraft(L); return true;
}
/* 電腦選人：照位置需求與預算，挑「能力/薪水」划算的人 */
function cpuDraftChoice(L, t) {
  const d = L.draft, T = L.teams[t];
  const ids = d.pool.filter(id => validDraft(L, t, id));
  if (!ids.length) return null;
  const nf = cntK(L, t, 'F'), np = cntK(L, t, 'P');
  const slots = (MAXF - nf) + (MAXP - np), budget = capOf(L.year) - payroll(L, t);
  const per = budget / Math.max(1, slots);
  const posCnt = p => T.roster.filter(id => L.pl[id].kind === 'F' && L.pl[id].pos.includes(p)).length;
  let best = null, bv = -1e9;
  for (const id of ids) {
    const p = L.pl[id], sal = L.sal[id];
    let v = p.sc - Math.max(0, sal - per * 1.6) * 1.2 + rnd(L) * 8;
    if (p.kind === 'F') {
      if (nf >= MAXF - 1 && !hasC(L, t) && !p.pos.includes('C')) v -= 200;
      if (!hasC(L, t) && p.pos.includes('C')) v += 15;
      const need = p.pos.reduce((m, q) => Math.min(m, posCnt(q)), 9); if (need === 0) v += 10;
      if (np < MINP && nf >= 13) v -= 50;
    } else {
      const sps = T.roster.filter(id => L.pl[id].kind === 'P' && L.pl[id].mx >= 21).length, rps = np - sps;
      if (p.mx >= 21) v += sps < 5 ? 25 - sps * 3 : -10;
      else v += sps < 4 && MAXP - np <= 5 - sps ? -80 : rps >= 6 ? -15 : 0;
      if (nf < MINF && np >= 9) v -= 50;
    }
    if (d.kind === 'rookie' && sal > per * 3) v -= 30;
    if (v > bv) { bv = v; best = id; }
  }
  return best;
}
function cpuDraftStep(L) {
  const d = L.draft, t = d.turn;
  const id = cpuDraftChoice(L, t);
  if (!id || (d.kind === 'main' && cntK(L, t, 'F') >= MINF + 3 && cntK(L, t, 'P') >= MINP + 2 && capOf(L.year) - payroll(L, t) < 20 && rnd(L) < 0.5)) {
    if (!draftPass(L, t)) { if (id) draftPick(L, t, id); else { d.done[t] = true; advanceDraft(L); } }
  } else draftPick(L, t, id);
}
function finishDraft(L) {
  const kind = L.draft.kind;
  L.draft.finished = true;
  for (let t = 0; t < 6; t++) { autoLineup(L, t); autoRotation(L, t); }
  if (kind === 'main') startSeason(L);
  else { L.phase = 'offseason'; L.off.step = 'ready'; }
}

/* ---------- 陣容 ---------- */
function bestTrain(p) { const o = { sk: p.sk, pw: p.pw }; return o.sk >= o.pw ? 'sk' : 'pw'; }
function batVal(p) { return p.sk * 1.2 + p.pw + p.sp * 0.3; }
function autoLineup(L, t) {
  const T = L.teams[t], bats = T.roster.filter(id => L.pl[id].kind === 'F');
  const field = {}, used = new Set();
  const val = (id, pos) => { const p = L.pl[id], [lo, hi] = E.fieldRange(p, pos); return batVal(p) + (hi - lo) * 0.45 - (p.pos.includes(pos) ? 0 : 6); };
  for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B']) {
    let c = bats.filter(id => !used.has(id) && (pos !== 'C' || L.pl[id].pos.includes('C')));
    if (!c.length) c = bats.filter(id => !used.has(id));
    c.sort((a, b) => val(b, pos) - val(a, pos));
    if (c[0]) { field[pos] = c[0]; used.add(c[0]); }
  }
  const rest = bats.filter(id => !used.has(id)).sort((a, b) => batVal(L.pl[b]) - batVal(L.pl[a]));
  field.DH = rest[0];
  T.lu = { field, order: E.battingOrder(E.SLOTS.map(k => field[k]).filter(Boolean)) };
}
function autoRotation(L, t) {
  const T = L.teams[t], ps = T.roster.filter(id => L.pl[id].kind === 'P');
  ps.sort((a, b) => (L.pl[b].mx >= 21) - (L.pl[a].mx >= 21) || L.pl[b].sc - L.pl[a].sc);
  T.rot = ps.slice(0, Math.min(5, Math.max(4, ps.filter(id => L.pl[id].mx >= 21).length)));
  T.rotI = 0;
}
function lineupOK(L, t) {
  const T = L.teams[t]; if (!T.lu) return false;
  const ids = E.SLOTS.map(k => T.lu.field[k]);
  return ids.every(id => id && T.roster.includes(id)) && new Set(ids).size === 9 && T.lu.order.length === 9 && T.lu.order.every(id => ids.includes(id));
}
function fixRoster(L, t) {   // 名單變動後，打序、輪值裡不在隊上的人自動補位
  const T = L.teams[t];
  if (!lineupOK(L, t)) autoLineup(L, t);
  T.rot = T.rot.filter(id => T.roster.includes(id));
  if (T.rot.length < 3) autoRotation(L, t);
  for (const id in T.train) if (!T.roster.includes(id)) delete T.train[id];
}
function release(L, t, id) {
  const T = L.teams[t]; if (!T.roster.includes(id)) return false;
  T.roster.splice(T.roster.indexOf(id), 1); delete L.own[id]; L.free.push(id);
  (L.relWeek = L.relWeek || {})[id] = weekOf(L.day);
  fixRoster(L, t); return true;
}
function signFree(L, t, id) {
  if (L.phase === 'draft' || !canSign(L, t, id)) return false;
  if (L.relWeek && L.relWeek[id] === weekOf(L.day) && L.phase === 'regular') return false;
  sign(L, t, id); fixRoster(L, t); return true;
}
function rosterReady(L, t) { return cntK(L, t, 'F') >= MINF && cntK(L, t, 'P') >= MINP && hasC(L, t) && lineupOK(L, t); }

/* ---------- 賽程：每半季 20 組三連戰，每隊和每個對手 4 組 ---------- */
function makeSchedule(L) {
  const fix = t => [0, 1, 2, 3, 4, 5];
  const rounds = [];   // 圓桌排法：5 輪，每輪 3 組
  const a = [0, 1, 2, 3, 4, 5];
  for (let r = 0; r < 5; r++) {
    const m = []; for (let i = 0; i < 3; i++) m.push([a[i], a[5 - i]]);
    rounds.push(m); a.splice(1, 0, a.pop());
  }
  // 先排出 40 輪對戰組合，再決定主客：每組對手主客各半，並盡量讓每隊主、客場交替，不會連續好幾輪都在客場
  const seq = [];
  for (let c = 0; c < 8; c++) for (const i of shuffle(L, rounds.map((_, k) => k))) seq.push(rounds[i]);
  L.sched = orient(L, seq, 0); L.schedV = 2;
}
/* 決定主客：前 from 輪照舊，之後的輪次依累計主客與連續客場數重新安排 */
function orient(L, seq, from) {
  const pairH = {}, home = [0, 0, 0, 0, 0, 0], streak = [0, 0, 0, 0, 0, 0];   // streak > 0 連續主場、< 0 連續客場
  const key = (x, y) => x < y ? x + '-' + y : y + '-' + x;
  const mark = (h, a2) => { const ph = pairH[key(h, a2)] || (pairH[key(h, a2)] = {}); ph[h] = (ph[h] || 0) + 1; home[h]++;
    streak[h] = streak[h] > 0 ? streak[h] + 1 : 1; streak[a2] = streak[a2] < 0 ? streak[a2] - 1 : -1; };
  return seq.map((r, ri) => r.map(([x, y]) => {
    if (ri < from) { mark(y, x); return [x, y]; }
    const k = key(x, y), ph = pairH[k] || (pairH[k] = {}), hx = ph[x] || 0, hy = ph[y] || 0;
    let h;
    if (hx >= 4) h = y; else if (hy >= 4) h = x;
    else h = (streak[x] - streak[y]) || (home[x] - home[y]) ? ((streak[x] - streak[y]) || (home[x] - home[y])) < 0 ? x : y : (rnd(L) < 0.5 ? x : y);
    const a2 = h === x ? y : x;
    mark(h, a2);
    return [a2, h];   // [客, 主]
  }));
}
/* 舊存檔：剩下還沒開打的系列重新安排主客 */
function fixSchedule(L) {
  if (L.schedV === 2 || !L.sched || L.phase !== 'regular') return false;
  L.sched = orient(L, L.sched, Math.ceil(L.day / 3)); L.schedV = 2; return true;
}
const weekOf = day => Math.floor(day / WEEK) + 1;
function monthOf(day) { return 3 + Math.min(6, Math.floor(day / (DAYS / 7))); }
function emptyRec() { return Array.from({ length: 6 }, () => ({ w: 0, l: 0, rs: 0, ra: 0, h2h: [0, 0, 0, 0, 0, 0] })); }
function startSeason(L) {
  L.phase = 'regular'; L.day = 0; makeSchedule(L);
  L.rec = { h1: emptyRec(), h2: emptyRec(), year: emptyRec() };
  L.stats = {}; L.log = []; L.playoff = null; L.champ = {}; L.relWeek = {}; L.inj = {};
  for (const id in L.pl) if (L.pl[id].kind === 'P') L.sta[id] = L.pl[id].mx;
  for (const T of L.teams) { T.rotI = 0; T.earn = 0; T.spent = 0; }
  if (!L.started) { L.started = true; addNews(L, `Season ${L.year} is underway! Payroll cap ${$M(capOf(L.year))}`); }
  else addNews(L, `Season ${L.year} is underway! Payroll cap ${$M(capOf(L.year))}`);
}
function addNews(L, text, cls) { L.news.unshift({ y: L.year, d: L.day, text, cls: cls || '' }); if (L.news.length > 60) L.news.length = 60; }

/* ---------- 一場比賽 ---------- */
function todaysGames(L) {
  if (L.phase === 'regular') return L.sched[Math.floor(L.day / 3)].map(([a, h]) => ({ a, h, kind: 'reg' }));
  if (L.phase === 'playoff') { const g = playoffGame(L); return g ? [g] : []; }
  if (L.phase === 'tiebreak') return [tiebreakGame(L)];
  return [];
}
function nextStarter(L, t) {
  const T = L.teams[t], n = T.rot.length;
  for (let i = 0; i < n; i++) { const id = T.rot[(T.rotI + i) % n]; if (L.sta[id] >= Math.min(20, L.pl[id].mx - 3)) return id; }
  return T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sta[b] - L.sta[a])[0];
}
function pickStarter(L, t) {
  const T = L.teams[t]; const n = T.rot.length;
  for (let i = 0; i < n; i++) {
    const id = T.rot[(T.rotI + i) % n];
    if (L.sta[id] >= Math.min(20, L.pl[id].mx - 3)) { T.rotI = (T.rotI + i) % n; return id; }
  }
  const all = T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sta[b] - L.sta[a]);
  return all[0];
}
/* 建立一場比賽（引擎狀態）。slot0＝客隊（先攻），slot1＝主隊 */
function buildGame(L, g, humanSlots) {
  const teams = [g.a, g.h];
  for (const t of teams) fixRoster(L, t);
  const s = E.newGame({ mode: 'cpu', names: teams.map(t => L.teams[t].name), seed: (rnd(L) * 2 ** 31) | 0 });
  s.season = { day: L.day, kind: g.kind, teams, year: L.year, sta: {} };
  s.human = humanSlots || [false, false];
  const PL = E.PLmap();
  teams.forEach((t, i) => {
    const T = L.teams[t], sp = pickStarter(L, t);
    const lu = gameLineup(L, t), nine = E.SLOTS.map(k => lu.field[k]);
    const ps = T.roster.filter(id => L.pl[id].kind === 'P' && id !== sp);
    let pen = ps.filter(id => !T.rot.includes(id) && L.sta[id] >= 4);
    if (!pen.length) pen = ps.filter(id => !T.rot.includes(id) && L.sta[id] >= 2);
    s.teams[i] = { money: 0, order: lu.order.slice(), field: Object.assign({}, lu.field), bench: T.roster.filter(id => L.pl[id].kind === 'F' && !nine.includes(id) && !injured(L, id)),
      pen, usedP: [sp], pitcher: sp, bf: 0, li: 0, removed: [], picks: [] };
    s.season.sta[sp] = L.sta[sp];
    for (const id of pen) s.season.sta[id] = Math.floor(L.sta[id] / 2);
  });
  applyGameSta(s);
  s.ready = [false, false]; s.phase = 'lineup';
  E.lineupReady(s, 0); E.lineupReady(s, 1);
  return s;
}
/* 受傷：休息中的球員不能上場，先發九人裡受傷的由板凳最適合的人暫代（不改玩家排好的打序） */
function injured(L, id) { return !!(L.inj && L.inj[id] > 0); }
function gameLineup(L, t) {
  const T = L.teams[t], lu = T.lu;
  if (!L.inj || !E.SLOTS.some(k => injured(L, lu.field[k]))) return lu;
  const field = Object.assign({}, lu.field), order = lu.order.slice();
  const val = (id, pos) => { const p = L.pl[id]; if (pos === 'DH') return batVal(p); const [lo, hi] = E.fieldRange(p, pos); return batVal(p) + (hi - lo) * 0.45 - (p.pos.includes(pos) ? 0 : 6) - (pos === 'C' && !p.pos.includes('C') ? 200 : 0); };
  for (const k of E.SLOTS) {
    const id = field[k]; if (!injured(L, id)) continue;
    const used = new Set(Object.values(field));
    const c = T.roster.filter(x => L.pl[x].kind === 'F' && !used.has(x) && !injured(L, x)).sort((a, b) => val(b, k) - val(a, k))[0];
    if (!c) continue;
    field[k] = c; order[order.indexOf(id)] = c;
  }
  return { field, order };
}
function applyGameSta(s) { const PL = E.PLmap(); for (const id in s.season.sta) PL[id].sta = s.season.sta[id]; }
function simGame(s) {
  let guard = 0;
  while (s.phase !== 'final') { if (!E.cpuStep(s)) throw new Error('season sim stuck'); if (++guard > 30000) throw new Error('loop'); }
  return s;
}
function revenueOf(s, i) {
  let single = 0, xbh = 0, hr = 0;
  for (const x of Object.values(s.box.bat[i])) { hr += x.hr; xbh += x.d; single += x.h - x.d - x.hr; }
  let k = 0, sb = 0; for (const x of Object.values(s.box.pit[i])) k += x.k;
  for (const x of Object.values(s.box.bat[i])) sb += x.sb;
  const sp = s.box.pit[i][s.teams[i].usedP[0]], qs = sp && sp.outs >= 18 && sp.r <= 3 ? 1 : 0;
  const dp = s.notes.filter(n => n.k === 'dp' && n.t === i).length, run = s.score[i];
  const leadhr = s.notes.filter(n => n.k === 'leadhr' && n.t === i).length, p123 = s.notes.filter(n => n.k === 'p123' && n.t === i).length;
  const opp = 1 - i, win = s.result.winner === i, nn = k => s.notes.filter(n => n.k === k && n.t === i).length;
  const walkoff = nn('walkoff'), gslam = nn('gslam');
  const bats = Object.values(s.box.bat[i]), multi3 = bats.filter(x => x.h >= 3).length, multihr = bats.filter(x => x.hr >= 2).length;
  const T = s.teams[i], cg = T.usedP.length === 1 ? 1 : 0, sho = cg && s.score[opp] === 0 ? 1 : 0;
  const dec = E.decisions(s), save = win && dec && dec.sv ? 1 : 0;   // 救援成功照職棒記錄規則
  let cs = 0; for (const x of Object.values(s.box.bat[opp])) cs += x.cs || 0;
  const comeback = win && s.maxDef && s.maxDef[i] >= 4 ? 1 : 0, xwin = win && s.result.innings > 9 ? 1 : 0;
  const parts = { base: i === 1 ? PAY.home : PAY.away, single: single * PAY.single, xbh: xbh * PAY.xbh, hr: hr * PAY.hr, run: run * PAY.run, k: k * PAY.k, dp: dp * PAY.dp, sb: sb * PAY.sb, qs: qs * PAY.qs, leadhr: leadhr * PAY.leadhr, p123: p123 * PAY.p123, walkoff: walkoff * PAY.walkoff, gslam: gslam * PAY.gslam, multi3: multi3 * PAY.multi3, multihr: multihr * PAY.multihr, cg: (cg && !sho) * PAY.cg, sho: sho * PAY.sho, save: save * PAY.save, cs: cs * PAY.cs, comeback: comeback * PAY.comeback, xwin: xwin * PAY.xwin };
  const total = Math.round(Object.values(parts).reduce((a, b) => a + b, 0) * 10) / 10;
  return { total, single, xbh, hr, run, k, dp, sb, qs, leadhr, p123, walkoff, gslam, multi3, multihr, cg, sho, save, cs, comeback, xwin, home: i === 1, parts };
}
/* 比賽結束：記錄戰績、收入、體力、個人成績 */
function recordGame(L, s) {
  const g = s.season, [a, h] = g.teams, sc = s.score, w = s.result.winner, win = g.teams[w], lose = g.teams[1 - w];
  const rev = [revenueOf(s, 0), revenueOf(s, 1)];
  g.teams.forEach((t, i) => { L.teams[t].cash = Math.round((L.teams[t].cash + rev[i].total) * 10) / 10; L.teams[t].earn = (L.teams[t].earn || 0) + rev[i].total; });
  if (g.kind === 'reg') {
    const recs = [L.rec.year, L.day < HALF ? L.rec.h1 : L.rec.h2];
    for (const R of recs) {
      R[win].w++; R[lose].l++; R[win].h2h[lose]++;
      R[a].rs += sc[0]; R[a].ra += sc[1]; R[h].rs += sc[1]; R[h].ra += sc[0];
    }
    const T0 = L.teams[a], T1 = L.teams[h];
    T0.rotI = (T0.rotI + 1) % Math.max(1, T0.rot.length); T1.rotI = (T1.rotI + 1) % Math.max(1, T1.rot.length);
  } else if (g.kind === 'po') playoffResult(L, s, w);
  else if (g.kind === 'tb') tiebreakResult(L, s, w);
  // 投手體力：先發每位打者 1 點、後援 3 點
  g.used = g.used || [];
  g.teams.forEach((t, i) => {
    const st = s.teams[i];
    st.usedP.forEach((pid, j) => {
      if (E.isPP(pid)) return;
      const bx = s.box.pit[i][pid] || { bf: 0 }, bf = bx.bf - (bx.ibb || 0);   // 故意四壞不扣季賽體力
      L.sta[pid] = Math.max(0, L.sta[pid] - bf * (j === 0 ? 1 : 2) - 2 * (bx.grind || 0));   // 干擾投手：每次多扣 2 點
      g.used.push(pid);
    });
  });
  // 個人成績（只算例行賽）
  if (g.kind === 'reg') g.teams.forEach((t, i) => {
    for (const [id, x] of Object.entries(s.box.bat[i])) {
      const S = L.stats[id] || (L.stats[id] = { g: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, sb: 0, r: 0 });
      S.g++; S.ab += x.ab; S.h += x.h; S.hr += x.hr; S.rbi += x.rbi; S.bb += x.bb; S.k += x.k; S.sb += x.sb; S.r += x.r; S.d = (S.d || 0) + (x.d || 0);
    }
    for (const [id, X] of Object.entries((s.box.fld || [])[i] || {})) {
      const S = L.stats[id] || (L.stats[id] = { g: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, sb: 0, r: 0 }), F = S.fld || (S.fld = {});
      for (const [pos, v] of Object.entries(X)) { const a = F[pos] || (F[pos] = [0, 0, 0, 0]); v.forEach((n, j) => { a[j] += n; }); }
    }
    for (const [id, x] of Object.entries(s.box.pit[i])) {
      if (E.isPP(id)) continue;
      const S = L.stats[id] || (L.stats[id] = { g: 0, outs: 0, r: 0, k: 0, bb: 0, h: 0, w: 0, l: 0 });
      S.g = (S.g || 0) + 1; S.outs = (S.outs || 0) + x.outs; S.r = (S.r || 0) + x.r; S.k = (S.k || 0) + x.k; S.bb = (S.bb || 0) + x.bb; S.h = (S.h || 0) + x.h;
    }
    // 勝投、敗投、救援、中繼、救援失敗：照職棒記錄規則（E.decisions）
    const dec = E.decisions(s), mine = id => s.teams[i].usedP.includes(id) && L.stats[id];
    if (dec) {
      if (mine(dec.w)) L.stats[dec.w].w = (L.stats[dec.w].w || 0) + 1;
      if (mine(dec.l)) L.stats[dec.l].l = (L.stats[dec.l].l || 0) + 1;
      if (dec.sv && mine(dec.sv)) L.stats[dec.sv].sv = (L.stats[dec.sv].sv || 0) + 1;
      for (const id of dec.hd) if (mine(id)) L.stats[id].hd = (L.stats[id].hd || 0) + 1;
      for (const id of dec.bs) if (mine(id)) L.stats[id].bs = (L.stats[id].bs || 0) + 1;
    }
  });
  // 受傷：這場有出賽的球隊，休息中的球員少休一場；再加上這場新受傷的人
  L.inj = L.inj || {};
  for (const t of g.teams) for (const id of L.teams[t].roster) if (L.inj[id] > 0) { L.inj[id]--; if (!L.inj[id]) delete L.inj[id]; }
  for (const x of s.inj || []) if (x.games > 0) {
    L.inj[x.id] = Math.max(L.inj[x.id] || 0, x.games);
    addNews(L, `${L.teams[g.teams[x.t]].name}: ${L.pl[x.id].n} was hurt on a diving play and will miss ${x.games} game${x.games > 1 ? 's' : ''}`, 'bad');
  }
  const item = { y: L.year, d: L.day, kind: g.kind, a, h, sc: sc.slice(), w: win, inn: s.result.innings, rev: [rev[0].total, rev[1].total], head: E.news(s).head };
  L.log.unshift(item); if (L.log.length > 300) L.log.length = 300;
  return item;
}

/* ---------- 一天 ---------- */
/* manual：玩家要親自指揮的那場比賽（由介面打完後再交回 finishDay） */
function dayGames(L) { return todaysGames(L); }
function humanGame(L) { return todaysGames(L).find(g => g.a === L.human || g.h === L.human); }
function playDay(L, manualState) {
  const ph = L.phase;
  if (ph !== 'regular' && ph !== 'playoff' && ph !== 'tiebreak') return null;
  const games = todaysGames(L);
  if (!games.length) return [];
  const used = [];
  const out = [];
  for (const g of games) {
    const isHuman = g.a === L.human || g.h === L.human;
    if (isHuman && manualState) { out.push(recordGame(L, manualState)); used.push(...manualState.season.used); continue; }
    if (!rosterReady(L, g.a)) autoFix(L, g.a);
    if (!rosterReady(L, g.h)) autoFix(L, g.h);
    const s = simGame(buildGame(L, g));
    out.push(recordGame(L, s)); used.push(...s.season.used);
  }
  // 沒上場的投手恢復 10 點
  for (const id in L.sta) if (L.own[id] != null && !used.includes(id)) L.sta[id] = Math.min(L.pl[id].mx, L.sta[id] + 10);
  return endDay(L, out, ph);
}
function autoFix(L, t) {   // 電腦（或玩家名單不足時）自動補人
  let guard = 0;
  while ((cntK(L, t, 'F') < MINF || !hasC(L, t)) && guard++ < 20) {
    const c = L.free.filter(id => L.pl[id].kind === 'F' && (hasC(L, t) || L.pl[id].pos.includes('C'))).sort((a, b) => L.sal[a] - L.sal[b])[0];
    if (!c) break; sign(L, t, c);
  }
  guard = 0;
  while (cntK(L, t, 'P') < MINP && guard++ < 20) {
    const c = L.free.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sal[a] - L.sal[b])[0];
    if (!c) break; sign(L, t, c);
  }
  fixRoster(L, t);
}
function endDay(L, out, ph) {
  if (ph === 'regular') {
    L.day++;
    if (L.day % WEEK === 0 || L.day === DAYS) weekEnd(L);
    if (L.over) return out;
    if (L.day === HALF) halfEnd(L, 'h1');
    if (L.day === DAYS) { halfEnd(L, 'h2'); if (L.phase === 'regular') startPlayoff(L); }
  } else if (ph === 'playoff') { L.day++; if (L.day % WEEK === 0 && L.phase === 'playoff') weekEnd(L); }
  return out;
}
/* 每週：扣薪水、訓練、電腦球隊經營 */
function weekEnd(L) {
  for (let t = 0; t < 6; t++) {
    const T = L.teams[t], pay = Math.round(payroll(L, t) / 4 * 10) / 10;
    T.cash = Math.round((T.cash - pay) * 10) / 10; T.spent = (T.spent || 0) + pay;
    if (t === L.human && T.cash < 0) { L.over = { year: L.year, day: L.day, cash: T.cash }; L.phase = 'over'; addNews(L, 'The club ran out of money. Game over.', 'bad'); return; }
    train(L, t);
    if (t !== L.human) cpuManage(L, t);
  }
  addNews(L, `Week ${weekOf(L.day - 1)} done: paid ${$M(Math.round(payroll(L, L.human) / 4))} in salaries, cash ${$M(Math.round(L.teams[L.human].cash))}`);
}
function train(L, t) {
  const T = L.teams[t];
  for (const id of T.roster) {
    const p = L.pl[id], tierK = L.year === 1 ? 5 : (T.tier[id] != null ? T.tier[id] : 5), tier = TIER[tierK];
    if (!tier) continue;
    const a = T.train[id] || (p.kind === 'F' ? 'sk' : 'ctl');
    let cur = a === 'rng' ? (p.hi - p.lo) / 2 : a === 'ssta' ? p.mx : p[a];
    const up = Math.max(0.05, tier[0] - 0.03 * Math.floor(Math.max(0, cur) / 10)), down = tier[1];
    const r = rnd(L); let d = r < up ? 1 : r < up + down ? -1 : 0;
    if (!d) continue;
    if (a === 'rng') {
      if (rnd(L) < 0.5) p.lo = Math.max(4, Math.min(p.hi - 40, p.lo - d)); else p.hi = Math.min(95, Math.max(p.lo + 40, p.hi + d));
    } else if (a === 'ssta') { p.mx = Math.max(6, p.mx + d); L.sta[id] = Math.min(p.mx, L.sta[id] + Math.max(0, d)); }
    else p[a] = Math.max(0, p[a] + d);
    p.grow = (p.grow || 0) + d;
  }
  apply(L);
}
function cpuManage(L, t) {
  const T = L.teams[t];
  // 資金不夠：放掉最貴的人，換便宜的
  if (T.cash < payroll(L, t) / 4 * 2) {
    const rich = T.roster.slice().sort((a, b) => L.sal[b] - L.sal[a])[0];
    if (rich && L.sal[rich] > 30) { release(L, t, rich); autoFix(L, t); }
  }
  // 名單有空位且預算夠：補一個划算的人
  const room = capOf(L.year) - payroll(L, t);
  if (room > 15 && rnd(L) < 0.3) {
    const k = cntK(L, t, 'P') < MAXP && (cntK(L, t, 'F') >= MAXF || rnd(L) < 0.5) ? 'P' : 'F';
    if (cntK(L, t, k) < (k === 'F' ? MAXF : MAXP)) {
      const c = L.free.filter(id => L.pl[id].kind === k && L.sal[id] <= room && T.cash > L.sal[id] * 3).sort((a, b) => L.pl[b].sc - L.pl[a].sc)[0];
      if (c) { sign(L, t, c); fixRoster(L, t); }
    }
  }
  // 名單不足時補齊
  if (!rosterReady(L, t)) autoFix(L, t);
  autoLineup(L, t);
}

/* ---------- 戰績與排名 ---------- */
const pct = r => r.w + r.l ? r.w / (r.w + r.l) : 0;
function standingsOrder(L, key) {
  const R = L.rec[key];
  return [0, 1, 2, 3, 4, 5].sort((a, b) => pct(R[b]) - pct(R[a]) || (R[b].h2h[a] - R[a].h2h[b]) || ((R[b].rs - R[b].ra) - (R[a].rs - R[a].ra)) || (a - b));
}
function halfEnd(L, key) {
  const R = L.rec[key], ord = standingsOrder(L, key), top = pct(R[ord[0]]);
  const tied = ord.filter(t => pct(R[t]) === top);
  if (tied.length >= 2) {   // 同勝率：加賽一場（取前兩隊）
    L.tb = { key, a: tied[1], h: tied[0], after: L.phase };
    L.phase = 'tiebreak';
    addNews(L, `${key === 'h1' ? 'First' : 'Second'}-half tie! ${L.teams[tied[0]].name} and ${L.teams[tied[1]].name} play a tiebreaker`, 'half');
    return;
  }
  setHalfChamp(L, key, ord[0]);
}
function setHalfChamp(L, key, t) {
  L.champ[key] = t; L.teams[t].cash += BONUS.half;
  addNews(L, `${L.teams[t].name} win the ${key === 'h1' ? 'first' : 'second'} half! Bonus ${$M(BONUS.half)}`, 'good');
}
function tiebreakResult(L, s, w) {
  const tb = L.tb, t = s.season.teams[w];
  setHalfChamp(L, tb.key, t);
  L.tb = null; L.phase = 'regular';
  if (tb.key === 'h2') startPlayoff(L);
}
function tiebreakGame(L) { return L.tb ? { a: L.tb.a, h: L.tb.h, kind: 'tb' } : null; }

/* ---------- 季後賽 ---------- */
/* 上、下半季冠軍＋全年勝率最佳的其他球隊。同一隊包辦兩個半季冠軍：直接進台灣大賽，全年第 2、3 名打挑戰賽。
   兩個半季冠軍不同：全年勝率較高的半季冠軍直接進台灣大賽，另一位半季冠軍（帶 1 勝）對第三隊。 */
function startPlayoff(L) {
  const yr = standingsOrder(L, 'year'), h1 = L.champ.h1, h2 = L.champ.h2;
  L.champ.year = yr[0]; L.teams[yr[0]].cash += BONUS.year;
  addNews(L, `${L.teams[yr[0]].name} finish with the best record! Bonus ${$M(BONUS.year)}`, 'good');
  let seed1, hi, lo;
  if (h1 === h2) { seed1 = h1; const rest = yr.filter(t => t !== h1); hi = rest[0]; lo = rest[1]; }
  else {
    const [x, y] = yr.indexOf(h1) < yr.indexOf(h2) ? [h1, h2] : [h2, h1];
    seed1 = x; hi = y; lo = yr.find(t => t !== h1 && t !== h2);
  }
  L.phase = 'playoff';
  L.playoff = { seed1, cs: { hi, lo, w: [1, 0], need: 3, games: [] }, ts: null, done: false };
  addNews(L, `Playoff series: ${L.teams[hi].name} (up 1-0) vs ${L.teams[lo].name}, best of five; ${L.teams[seed1].name} await in the World Series`, 'half');
}
function playoffGame(L) {
  const P = L.playoff; if (!P || P.done) return null;
  const S = P.ts || P.cs;
  return { a: S.lo, h: S.hi, kind: 'po' };    // 高種子當主隊（後攻）
}
function playoffResult(L, s, w) {
  const P = L.playoff, S = P.ts || P.cs, t = s.season.teams[w];
  S.w[t === S.hi ? 0 : 1]++; S.games.push(s.score.slice());
  if (S.w[0] >= S.need || S.w[1] >= S.need) {
    const win = S.w[0] >= S.need ? S.hi : S.lo, lose = win === S.hi ? S.lo : S.hi;
    if (!P.ts) {
      addNews(L, `${L.teams[win].name} take the playoff series ${S.w[win === S.hi ? 0 : 1]}-${S.w[win === S.hi ? 1 : 0]} and advance to the World Series!`, 'good');
      P.ts = { hi: P.seed1, lo: win, w: [0, 0], need: 4, games: [] };
    } else {
      P.done = true; P.champ = win; P.runner = lose;
      L.teams[win].cash += BONUS.champ; L.teams[lose].cash += BONUS.runner;
      addNews(L, `🏆 ${L.teams[win].name} win the Season ${L.year} World Series!`, 'good');
      L.hist.push({ year: L.year, champ: win, runner: lose, h1: L.champ.h1, h2: L.champ.h2, best: L.champ.year, rec: L.rec.year.map(r => [r.w, r.l]) });
      startOffseason(L);
    }
  }
}

/* ---------- 季末個人獎項（例行賽成績） ---------- */
const AWARD = { mvp: 30, cy: 30, title: 10, nine: 5, glove: 5, roy: 10 };
function seasonAwards(L) {
  const G = Math.max(1, ...L.rec.year.map(r => r.w + r.l)), out = [];
  const St = Object.entries(L.stats).filter(([id]) => L.pl[id]);
  const bat = St.filter(([id, x]) => L.pl[id].kind === 'F' && x.ab != null);
  const pit = St.filter(([id, x]) => L.pl[id].kind === 'P' && x.outs);
  const pa = x => x.ab + x.bb, avg = x => x.ab ? x.h / x.ab : 0, era = x => x.r * 27 / x.outs;
  // 打擊價值：簡化 wOBA × 打席，與聯盟平均比較
  const wob = x => { const d = x.d || 0, one = x.h - d - x.hr; return pa(x) ? (0.7 * x.bb + 0.9 * one + 1.25 * d + 2 * x.hr) / pa(x) : 0; };
  const tPA = bat.reduce((a, [, x]) => a + pa(x), 0) || 1, lgw = bat.reduce((a, [, x]) => a + wob(x) * pa(x), 0) / tPA;
  const bval = x => (wob(x) - lgw) * pa(x) / 1.2 + (x.sb || 0) * 0.2;
  const tOut = pit.reduce((a, [, x]) => a + x.outs, 0) || 1, lgra = pit.reduce((a, [, x]) => a + x.r, 0) * 27 / tOut;
  const pval = x => lgra * x.outs / 27 - x.r + (x.k || 0) * 0.05;
  const give = (k, label, id, val, amt) => { if (!id) return; const t = L.own[id]; out.push({ k, label, id, n: L.pl[id].n, t: t == null ? null : t, val, amt }); if (t != null) L.teams[t].cash = Math.round((L.teams[t].cash + amt) * 10) / 10; };
  const best = (arr, f, ok) => { let b = null; for (const e of arr) if (!ok || ok(e[1])) { const v = f(e[1]); if (b === null || v > b[1]) b = [e[0], v]; } return b; };
  const fmt3 = v => v.toFixed(3).replace(/^0/, '');
  const qB = x => pa(x) >= 2.5 * G, qP = x => x.outs >= 3 * G;
  let b;
  if ((b = best(bat, bval, x => pa(x) >= 2 * G))) give('mvp', 'MVP', b[0], `${fmt3(avg(L.stats[b[0]]))} · ${L.stats[b[0]].hr} HR · ${L.stats[b[0]].rbi} RBI`, AWARD.mvp);
  if ((b = best(pit, pval, x => x.outs >= 1.5 * G))) { const x = L.stats[b[0]]; give('cy', 'Cy Young', b[0], `${x.w || 0} W · ${era(x).toFixed(2)} ERA · ${x.k} K`, AWARD.cy); }
  if ((b = best(bat, avg, qB))) give('avg', 'Batting title', b[0], fmt3(b[1]), AWARD.title);
  if ((b = best(bat, x => x.hr + avg(x) / 10))) give('hr', 'Home run leader', b[0], `${L.stats[b[0]].hr} HR`, AWARD.title);
  if ((b = best(bat, x => x.rbi + avg(x) / 10))) give('rbi', 'RBI leader', b[0], `${L.stats[b[0]].rbi} RBI`, AWARD.title);
  if ((b = best(bat, x => (x.sb || 0) + avg(x) / 10)) && L.stats[b[0]].sb) give('sb', 'Stolen base leader', b[0], `${L.stats[b[0]].sb} SB`, AWARD.title);
  if ((b = best(pit, x => (x.w || 0) - era(x) / 100))) give('w', 'Wins leader', b[0], `${L.stats[b[0]].w || 0} W`, AWARD.title);
  if ((b = best(pit, x => (x.k || 0) - era(x) / 100))) give('k', 'Strikeout leader', b[0], `${L.stats[b[0]].k} K`, AWARD.title);
  if ((b = best(pit, x => -era(x), qP))) give('era', 'ERA title', b[0], era(L.stats[b[0]]).toFixed(2), AWARD.title);
  if ((b = best(pit, x => (x.sv || 0) - era(x) / 100)) && L.stats[b[0]].sv) give('sv', 'Saves leader', b[0], `${L.stats[b[0]].sv} SV`, AWARD.title);
  // 最佳九人：依主守位，指定打擊從剩下的打者中選
  const taken = new Set();
  for (const pos of POS) {
    if ((b = best(bat.filter(([id]) => L.pl[id].pos[0] === pos), bval, x => pa(x) >= 2 * G))) { taken.add(b[0]); const x = L.stats[b[0]]; give('nine', `All-League ${POS_ZH[pos]}`, b[0], `${fmt3(avg(x))} · ${x.hr} HR`, AWARD.nine); }
  }
  if ((b = best(bat.filter(([id]) => !taken.has(id)), bval, x => pa(x) >= 2 * G))) { const x = L.stats[b[0]]; give('nine', 'All-League DH', b[0], `${fmt3(avg(x))} · ${x.hr} HR`, AWARD.nine); }
  // 金手套：該守位的守備成功率（接殺＋對決勝）÷（機會＋對決），機會至少要該守位最多者的四成
  for (const pos of POS) {
    const c = bat.map(([id, x]) => [id, x.fld && x.fld[pos]]).filter(e => e[1]);
    const mx = Math.max(0, ...c.map(e => e[1][0] + e[1][3])); if (!mx) continue;
    const g = c.filter(e => e[1][0] + e[1][3] >= Math.max(5, 0.4 * mx)).map(([id, f]) => [id, (f[1] + f[2]) / (f[0] + f[3]) + f[2] * 0.002]);
    if (!g.length) continue; g.sort((a, b2) => b2[1] - a[1]);
    const f = L.stats[g[0][0]].fld[pos];
    give('glove', `Gold Glove ${POS_ZH[pos]}`, g[0][0], `Success rate ${fmt3((f[1] + f[2]) / (f[0] + f[3]))} · ${f[0] + f[3]} chances · ${f[2]} assists`, AWARD.glove);
  }
  // 新人王：去年季末選進來的新秀
  const roo = St.filter(([id]) => L.pl[id].rookie === L.year - 1);
  const rv = x => x.outs ? pval(x) : bval(x);
  if ((b = best(roo, rv, x => (x.outs ? x.outs >= 0.5 * G : pa(x) >= G)))) give('roy', 'Rookie of the Year', b[0], L.pl[b[0]].kind === 'P' ? `${era(L.stats[b[0]]).toFixed(2)} ERA` : `${fmt3(avg(L.stats[b[0]]))} · ${L.stats[b[0]].hr} HR`, AWARD.roy);
  (L.awards = L.awards || {})[L.year] = out;
  const mine = out.filter(a => a.t === L.human).reduce((a, x) => a + x.amt, 0);
  addNews(L, `Season ${L.year} awards: MVP ${(out.find(a => a.k === 'mvp') || {}).n || '—'}, Cy Young ${(out.find(a => a.k === 'cy') || {}).n || '—'}${mine ? `; your club earned ${$M(mine)} in award bonuses` : ''}`, 'good');
  return out;
}
/* ---------- 季末：調薪、新秀 ---------- */
function startOffseason(L) {
  L.phase = 'offseason';
  seasonAwards(L);
  // 重新評分（星級、身價）
  for (const id in L.pl) { const p = L.pl[id]; p.sc = scoreOf(p); p.st = starOf(p, p.sc); p.val = salOf(p, p.sc); }
  for (const id of L.free) L.sal[id] = L.pl[id].val;        // 自由球員依新身價
  makeRookies(L);
  L.off = { step: 'raise' };
  for (let t = 0; t < 6; t++) { const T = L.teams[t]; T.raise = {}; for (const id of T.roster) T.raise[id] = 5; }
  apply(L);
}
const SUR = 'Smith Johnson Williams Brown Jones Garcia Miller Davis Rodriguez Martinez Hernandez Lopez Gonzalez Wilson Anderson Thomas Taylor Moore Jackson Martin Lee Perez Thompson White Harris Sanchez Clark Ramirez Lewis Robinson Walker Young Allen King Wright Scott Torres Nguyen Hill Flores Green Adams Nelson Baker Hall Rivera Campbell Mitchell Carter Roberts Tanaka Kim Park Suzuki'.split(' ');
const GIV = 'Jake Tyler Luis Carlos Ryan Mason Cole Ethan Diego Jose Marcus Owen Logan Caleb Noah Liam Andres Miguel Hunter Brady Colton Wyatt Jalen Trey Dylan Gavin Kenji Hyun Shota Rafael Eli Max Nolan Chase Reid Blake Ty Jordan Carter Miles'.split(' ');
function rookieName(L) { const used = new Set(Object.values(L.pl).map(p => p.n)); for (;;) { const n = GIV[ri(L, GIV.length)] + ' ' + SUR[ri(L, SUR.length)]; if (!used.has(n)) return n; } }
function makeTable(L, ty) {
  const [k, bb, inf] = SD.arch[ty], mid = (bb - 1) - k;
  const w = { C: 0.5, '1B': 1, '2B': 1, '3B': 1, SS: 1, LF: 1, CF: 1, RF: 1 };
  for (const p in w) w[p] *= 0.85 + rnd(L) * 0.3;
  const infw = ['C', '1B', '2B', '3B', 'SS'].reduce((a, p) => a + w[p], 0), ofw = w.LF + w.CF + w.RF;
  const raw = {}; for (const p of POS) raw[p] = (INF[p] ? w[p] / infw * inf : w[p] / ofw * (1 - inf)) * mid;
  const cnt = {}; for (const p of POS) cnt[p] = Math.max(1, Math.floor(raw[p]));
  let sum = () => POS.reduce((a, p) => a + cnt[p], 0);
  while (sum() < mid) { const p = POS.slice().sort((a, b) => (raw[b] - cnt[b]) - (raw[a] - cnt[a]))[0]; cnt[p]++; }
  while (sum() > mid) { const p = POS.slice().sort((a, b) => (cnt[b] - raw[b]) - (cnt[a] - raw[a]))[0]; cnt[p]--; }
  const t = { K: [1, k] }; let cur = k + 1;
  for (const p of POS) { t[p] = [cur, cur + cnt[p] - 1]; cur += cnt[p]; }
  t.BB = [bb, 100]; return t;
}
function makeRookies(L) {
  const yr = L.year;
  const clip = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)));
  for (let i = 0; i < 18; i++) {
    const pos0 = POS[ri(L, 8)], extra = POS.filter(p => p !== pos0 && (INF[p] ? INF[pos0] : !INF[pos0]) && p !== 'C');
    const pos = [pos0].concat(pos0 === 'C' ? [] : shuffle(L, extra).slice(0, ri(L, 3)));
    const dv = clip(gauss(L, 0.3, 1), -2, 3), talent = rnd(L) < 0.15 ? 8 : 0;
    const p = { kind: 'F', id: `SR${yr}F${i + 1}`, n: rookieName(L), tm: 'Rookie', pos, sk: clip(gauss(L, 11 + talent, 6), 2, 40), pw: clip(gauss(L, 10 + talent, 7), 2, 40),
      sp: clip(gauss(L, 18, 9), 2, 46), ar: clip(gauss(L, 20, 6), 6, 36), b: rnd(L) < 0.4 ? 'L' : 'R', rookie: yr, tag: 'Rookie' };
    const inf = INF[pos0];
    p.lo = Math.max(4, (inf ? 6 : 10) - 2 * dv + 3); p.hi = Math.min(94, (inf ? 76 : 75) + 4 * dv - 3); p.dv = dv;
    p.sc = fScore(p); p.st = starOf(p, p.sc); p.sal = salOf(p, p.sc); p.val = p.sal;
    L.pl[p.id] = p; L.sal[p.id] = p.sal; L.free.push(p.id);
  }
  const TY = ['Average', 'Average', 'Power', 'Groundball', 'Flyball', 'Control', 'Finesse', 'Wild Fire', 'K King', 'Sinkerball'];
  for (let i = 0; i < 12; i++) {
    const ty = TY[ri(L, TY.length)], A = SD.arch[ty], start = rnd(L) < 0.45;
    const p = { kind: 'P', id: `SR${yr}P${i + 1}`, n: rookieName(L), tm: 'Rookie', role: start ? 'SP' : 'RP', ty, sta: start ? 5 + ri(L, 2) : 3,
      ctl: Math.max(1, Math.round(clip(gauss(L, 16, 6), 4, 34) * 0.6) + A[3]), vel: Math.max(1, Math.round(clip(gauss(L, 22, 6), 8, 40) * 0.5) + A[4]),
      th: rnd(L) < 0.3 ? 'L' : 'R', rookie: yr, tag: 'Rookie' };
    p.tb = makeTable(L, ty); p.mx = p.ssta = start ? 22 + ri(L, 8) : 11 + ri(L, 5);
    p.sc = pScore(p); p.base = { sc: p.sc, ctl: p.ctl, vel: p.vel, ssta: p.ssta }; p.dctl = 1.07; p.dvel = 2.67;
    p.st = starOf(p, p.sc); p.sal = salOf(p, p.sc); p.val = p.sal;
    L.pl[p.id] = p; L.sal[p.id] = p.sal; L.free.push(p.id);
  }
}
function setRaise(L, t, id, v) { if (L.phase === 'offseason' && L.off.step === 'raise' && L.teams[t].roster.includes(id)) L.teams[t].raise[id] = v; }
const raisedSal = (L, t, id) => { const r = L.teams[t].raise[id] || 0; return r ? Math.max(L.sal[id] + 1, Math.round(L.sal[id] * (1 + r / 100))) : L.sal[id]; };
function payrollAfterRaise(L, t) { return L.teams[t].roster.reduce((a, id) => a + raisedSal(L, t, id), 0); }
function confirmRaises(L) {
  for (let t = 0; t < 6; t++) {
    const T = L.teams[t];
    if (t !== L.human) cpuRaises(L, t);
    for (const id of T.roster) { L.sal[id] = raisedSal(L, t, id); T.tier[id] = T.raise[id] || 0; }
  }
  L.year++;
  addNews(L, `Season ${L.year} payroll cap raised to ${$M(capOf(L.year))}`);
  for (let t = 0; t < 6; t++) if (t !== L.human) { while (payroll(L, t) > capOf(L.year)) { const x = L.teams[t].roster.slice().sort((a, b) => L.sal[b] - L.sal[a])[0]; release(L, t, x); } }
  L.off.step = 'rookie';
  startDraft(L, 'rookie');
}
function cpuRaises(L, t) {
  const T = L.teams[t], cap = capOf(L.year + 1);
  const ids = T.roster.slice().sort((a, b) => L.pl[b].sc - L.pl[a].sc);
  for (const id of ids) T.raise[id] = 0;
  for (const id of ids) {
    for (const r of [10, 5]) { T.raise[id] = r; if (payrollAfterRaise(L, t) <= cap - 20) break; T.raise[id] = 0; }
  }
}
function canStartNext(L) {
  const t = L.human;
  if (payroll(L, t) > capOf(L.year)) return 'Monthly payroll is over the cap. Release players first.';
  if (!rosterReady(L, t)) return `Roster too small: need at least ${MINF} position players (including a catcher) and ${MINP} pitchers`;
  return '';
}
function startNext(L) {
  if (canStartNext(L)) return false;
  for (let t = 0; t < 6; t++) { if (t !== L.human && !rosterReady(L, t)) autoFix(L, t); fixRoster(L, t); }
  L.off = null; L.draft = null;
  startSeason(L);
  return true;
}

const api = {
  injured, newLeague, apply, payroll, capOf, cntK, hasC, canSign, validDraft, draftPick, draftPass, cpuDraftStep, cpuDraftChoice, draftTeam,
  autoLineup, autoRotation, lineupOK, fixRoster, release, signFree, rosterReady, buildGame, simGame, recordGame, playDay, humanGame, todaysGames,
  standingsOrder, pct, weekOf, monthOf, applyGameSta, setRaise, raisedSal, payrollAfterRaise, confirmRaises, canStartNext, startNext,
  tiebreakGame, nextStarter, revenueOf, scoreOf, starOf, salOf, autoFix, seasonAwards, AWARD, fixSchedule,
  DAYS, HALF, WEEK, MAXF, MAXP, MINF, MINP, PAY, BONUS, TRAIN_F, TRAIN_P, TEAM_NAMES, START_CASH, $M
};
if (typeof module !== 'undefined') module.exports = api; else root.YQS = api;
})(typeof window !== 'undefined' ? window : globalThis);
