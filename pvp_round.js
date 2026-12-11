/* PVP 每小時一輪（後台用；Node 測試與 Google Apps Script 共用）
   state：{ teams: { key: 隊伍 }, house: 電腦隊, rounds, day: { id, rec }, week: { id, rec }, champs: [], news: [] }
   隊伍：{ key, name, pw, cash, roster, lu, rot, rotI, tac, alive, g, w, l, rs, ra, sta, rest, form, streak, inj, role, stats, log, joined, seen } */
(function (root) {
const PVP = {
  START_CASH: 500,          // 開場現金（季賽的一半）
  REV_K: 0.7,               // 比賽收入打七折（不讓玩家太有錢：平均每場小賺，輸多了會慢慢虧）
  DAY_MIN: 15, WEEK_MIN: 60, // 日冠軍、週冠軍最低場數
  DAY_BONUS: 150, WEEK_BONUS: 600,
  IDLE_DAYS: 2,             // 幾天沒上線就暫停出賽（登入「我的球隊」、上傳、暫停／恢復都算上線）
  LOG_N: 30,
  MIN_P: 11                 // PVP 投手至少 11 人：一小時一場，投手太少會全部累垮，只能派野手上去投
};
const r1 = v => Math.round(v * 10) / 10;
function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const tpDate = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);   // 台灣日期
const tpWeek = ms => { const d = new Date(ms + 8 * 3600e3); const day = (d.getUTCDay() + 6) % 7; return new Date(d.getTime() - day * 86400e3).toISOString().slice(0, 10); };   // 週一
const pct = r => (r.w + r.l ? r.w / (r.w + r.l) : 0);
/* 冠軍排序：勝率高 → 出賽數多 → 得失分差大 */
function better(a, b) {
  if (pct(a) !== pct(b)) return pct(a) > pct(b);
  if (a.w + a.l !== b.w + b.l) return a.w + a.l > b.w + b.l;
  return a.rs - a.ra > b.rs - b.ra;
}
function champOf(rec, min, teams) {
  let best = null;
  for (const k in rec) { const r = rec[k], T = teams[k]; if (!T || r.w + r.l < min) continue;
    if (!best || better(r, best.r)) best = { k, r }; }
  return best;
}
function closePeriod(state, kind, now) {   // 日冠軍／週冠軍結算
  const P = state[kind], min = kind === 'day' ? PVP.DAY_MIN : PVP.WEEK_MIN, bonus = kind === 'day' ? PVP.DAY_BONUS : PVP.WEEK_BONUS;
  const c = champOf(P.rec, min, state.teams);
  if (c) { const T = state.teams[c.k]; if (T.alive) T.cash = r1(T.cash + bonus);
    state.champs.unshift({ kind, id: P.id, key: c.k, name: T.name, w: c.r.w, l: c.r.l, bonus, at: now });
    addNews(state, `${kind === 'day' ? '🏅 日冠軍' : '🏆 週冠軍'}（${P.id}）：${T.name} ${c.r.w} 勝 ${c.r.l} 敗，獎金 ${bonus} 萬`, now); }
  if (state.champs.length > 200) state.champs.length = 200;
}
function addNews(state, t, now) { state.news.unshift({ t, at: now }); if (state.news.length > 100) state.news.length = 100; }
function addRec(P, k, sc, me) { const r = P.rec[k] || (P.rec[k] = { w: 0, l: 0, rs: 0, ra: 0 }); if (sc[me] > sc[1 - me]) r.w++; else r.l++; r.rs += sc[me]; r.ra += sc[1 - me]; }
/* 跑一輪：S＝季賽模組（YQS），tplJSON＝空殼聯盟，now＝這一輪的時間（毫秒） */
function runRound(state, S, tplJSON, now) {
  const tpl = JSON.parse(tplJSON), rnd = mulberry((now / 3600e3) | 0);
  state.rounds = (state.rounds || 0) + 1; state.champs = state.champs || []; state.news = state.news || [];
  const dId = tpDate(now), wId = tpWeek(now);
  if (state.day && state.day.id !== dId) closePeriod(state, 'day', now);
  if (state.week && state.week.id !== wId) closePeriod(state, 'week', now);
  if (!state.day || state.day.id !== dId) state.day = { id: dId, rec: {} };
  if (!state.week || state.week.id !== wId) state.week = { id: wId, rec: {} };
  // 人數不足的隊伍（投手少於 MIN_P、野手少於 MINF、沒有捕手）：開打前系統自動補最便宜的球員，之後玩家可以自己換掉
  for (const T of Object.values(state.teams)) if (T.alive && T.roster && !T.house) {
    const cnt = f => T.roster.filter(id => tpl.pl[id] && f(tpl.pl[id])).length, got = [];
    const fill = (f, n) => { const add = Object.keys(tpl.pl).filter(id => f(tpl.pl[id]) && !T.roster.includes(id)).sort((a, b) => tpl.sal[a] - tpl.sal[b] || tpl.pl[b].sc - tpl.pl[a].sc);
      while (cnt(f) < n && add.length) { const id = add.shift(); T.roster.push(id); got.push(tpl.pl[id].n); } };
    fill(p => p.kind === 'F' && p.pos.includes('C'), 1);
    fill(p => p.kind === 'F', S.MINF);
    fill(p => p.kind === 'P', PVP.MIN_P);
    if (got.length) addNews(state, `🧢 ${T.name} 人數不足，系統自動補進最低薪的球員：${got.join('、')}`, now);
  }
  for (const T of Object.values(state.teams)) if (T.alive && !T.house) {   // 閒置：超過 IDLE_DAYS 天沒上線就不排比賽；狀態改變時發聯盟消息
    const idle = now - (T.seen || 0) >= PVP.IDLE_DAYS * 86400e3;
    if (idle && !T.idle) addNews(state, `💤 ${T.name} 超過 ${PVP.IDLE_DAYS} 天沒上線，暫停出賽（登入「我的球隊」就會恢復）`, now);
    if (!idle && T.idle) addNews(state, `👋 ${T.name} 回來了，恢復出賽`, now);
    T.idle = idle;
  }
  const act = Object.values(state.teams).filter(T => T.alive && !T.paused && !T.idle && T.roster && T.roster.length);
  for (let i = act.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [act[i], act[j]] = [act[j], act[i]]; }
  if (act.length % 2 && state.house) act.push(state.house);
  const out = [];
  for (let i = 0; i + 1 < act.length; i += 2) {
    const [X, Y] = rnd() < 0.5 ? [act[i], act[i + 1]] : [act[i + 1], act[i]];   // Y 是主隊
    const g = S.pvpMatch(tplJSON, X, Y, (rnd() * 2 ** 31) | 0);
    [X, Y].forEach((Z, me) => {
      Z.g = (Z.g || 0) + 1; if (g.w === me) Z.w = (Z.w || 0) + 1; else Z.l = (Z.l || 0) + 1;
      const inc = r1(g.rev[me] * PVP.REV_K); Z.cash = r1(Z.cash - (g.rev[me] - inc));
      Z.rs = (Z.rs || 0) + g.sc[me]; Z.ra = (Z.ra || 0) + g.sc[1 - me];
      if (!Z.house) { addRec(state.day, Z.key, g.sc, me); addRec(state.week, Z.key, g.sc, me); }
      (Z.log = Z.log || []).unshift({ at: now, opp: (me ? X : Y).name, home: !!me, sc: [g.sc[me], g.sc[1 - me]], win: g.w === me, inn: g.inn, rev: inc, head: g.head, body: g.body, line: g.line, sp: g.sp, feats: g.feats.filter(f => f.t === me).map(f => f.txt) });
      if (Z.log.length > PVP.LOG_N) Z.log.length = PVP.LOG_N;
      { const mp = S.pvpPayroll(tpl, Z), pay = r1((mp + S.luxTaxLine(S.capOf(1), mp)) / (4 * S.WEEK)); Z.cash = r1(Z.cash - pay); Z.log[0].pay = pay; }   // 12/11：改成每場都發日薪（月薪＋豪華稅 ÷ 一個月的場數），總額跟週薪一樣，但不會一次被扣一大筆
      if (Z.house) Z.cash = Math.max(Z.cash, 1000);   // 電腦隊不會破產
      else if (Z.cash < 0 && Z.alive) { Z.alive = false; Z.out = now; addNews(state, `💸 ${Z.name} 資金用盡，淘汰出局（${Z.w} 勝 ${Z.l} 敗）`, now); }
    });
    for (const f of g.feats) if (['perfect', 'nohit', 'cycle'].includes(f.k)) addNews(state, `${f.k === 'perfect' ? '🏆 完全比賽' : f.k === 'nohit' ? '🚫 無安打比賽' : '🔄 完全打擊'}！${[X, Y][f.t].name}的${f.txt}`, now);
    out.push({ a: X.name, h: Y.name, sc: g.sc });
  }
  state.last = now;
  return out;
}
/* 檢查玩家送來的隊伍（防作弊：網頁上的資料玩家改得到，所以後台全部重新檢查）
   old＝後台現在的隊伍（新註冊時為 null）。回傳 { err } 或 { team }（只留合法欄位） */
const SLOTS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
function capLine(S) { return S.capOf(1); }
function validateTeam(S, tpl, old, nu, state) {
  if (!nu || !Array.isArray(nu.roster)) return { err: '沒有名單' };
  const ids = nu.roster.map(String), set = new Set(ids);
  if (set.size !== ids.length) return { err: '名單有重複的球員' };
  for (const id of ids) if (!tpl.pl[id]) return { err: `找不到球員 ${id}` };
  const F = ids.filter(id => tpl.pl[id].kind === 'F'), Pp = ids.filter(id => tpl.pl[id].kind === 'P');
  if (!old && (F.length < S.MINF || Pp.length < PVP.MIN_P)) return { err: `名單不足：野手至少 ${S.MINF} 人、投手至少 ${PVP.MIN_P} 人（每小時一場，投手太少會累垮）` };
  if (F.length > S.MAXF || Pp.length > S.MAXP || ids.length > S.MAXT) return { err: `名單太多：最多 ${S.MAXT} 人` };
  if (!old && !F.some(id => tpl.pl[id].pos.includes('C'))) return { err: '名單裡至少要有一位捕手' };   // 報名時檢查；之後少了捕手由系統自動補
  const pay = r1(ids.reduce((a, id) => a + (tpl.sal[id] || 0), 0));
  const added = old ? ids.filter(id => !old.roster.includes(id)) : ids;
  if (!old) { const b = capLine(S) - S.DRAFT_ROOM; if (pay > b) return { err: `選秀月薪 ${pay} 萬超過預算 ${b} 萬` }; }
  else if (added.length) {
    if (added.length > 1) return { err: '每小時最多補進 1 位球員' };
    if (old.acqR === state.rounds) return { err: '這一小時已經補過人了，下一輪比賽後再來' };
    if (old.cash < 0) return { err: '現金是負的，不能簽人' };
    if (pay > Math.round(capLine(S) * 1.5)) return { err: `月薪 ${pay} 萬超過硬上限 ${Math.round(capLine(S) * 1.5)} 萬` };
    const rel = old.relR || {}; if (added.some(id => rel[id] != null && state.rounds - rel[id] < S.WEEK)) return { err: '剛釋出的球員要等 ' + S.WEEK + ' 輪後才能再簽回來' };
  }
  const team = { roster: ids, rot: [], lu: null, tac: null };
  const rot = Array.isArray(nu.rot) ? nu.rot.map(String).filter(id => Pp.includes(id)) : [];
  team.rot = [...new Set(rot)].slice(0, 6);
  if (nu.lu && nu.lu.field && Array.isArray(nu.lu.order)) {
    const fld = {}; let ok = true;
    for (const k of SLOTS) { const id = String(nu.lu.field[k] || ''); if (!F.includes(id)) ok = false; fld[k] = id; }
    const ord = nu.lu.order.map(String), vals = new Set(Object.values(fld));
    if (vals.size !== 9 || ord.length !== 9 || new Set(ord).size !== 9 || ord.some(id => !vals.has(id))) ok = false;
    if (ok) team.lu = { field: fld, order: ord };
  }
  if (nu.tac && typeof nu.tac === 'object') { team.tac = {}; for (const k in nu.tac) if (/^[a-z]{1,8}$/i.test(k) && typeof nu.tac[k] === 'number' && Math.abs(nu.tac[k]) <= 2) team.tac[k] = nu.tac[k]; }
  return { team, added, pay };
}
/* 套用合法的變動到後台的隊伍 */
function applyTeam(state, T, v) {
  const rel = T.relR = T.relR || {};
  for (const id of T.roster || []) if (!v.team.roster.includes(id)) rel[id] = state.rounds || 0;
  if (v.added.length && T.roster) T.acqR = state.rounds || 0;
  Object.assign(T, v.team);
}
root.YQPVP = { PVP, runRound, tpDate, tpWeek, champOf, validateTeam, applyTeam, capLine };
if (typeof module !== 'undefined') module.exports = root.YQPVP;
})(typeof window !== 'undefined' ? window : globalThis);
