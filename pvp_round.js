/* PVP 主動挑戰制（後台用；Node 測試與 Google Apps Script 共用）
   state：{ teams: { key: 隊伍 }, house: 電腦隊, rounds, day: { id, rec }, week: { id, rec }, champs: [], news: [] }
   隊伍：{ key, name, pw, cash, roster, lu, rot, rotI, tac, alive, g, w, l, rs, ra, sta, rest, form, streak, inj, role, stats, log, joined, seen } */
(function (root) {
const PVP = {
  START_CASH: 500,          // 開場現金（季賽的一半）
  REV_K: 0.756,              // 2026/12/12：收入 ×1.2（原本 0.7）
  REV_K0: 0.7,               // 比賽收入打七折（不讓玩家太有錢：平均每場小賺，輸多了會慢慢虧）
  PAY_DIV: 16,              // 每場薪水＝月薪 ÷ 16（一個月 4 週、每週 4 場）；豪華稅同比例
  DAY_MIN: 50, WEEK_MIN: 100, // 勝率冠軍最低場數（只算主動挑戰的場次；2026/12/13 起日 20 → 50）
  DAY_PRIZE: [400, 200, 100], WEEK_PRIZE: [800, 400, 200],   // 日、週排行前三名獎金（積分、勝率各一份）
  PTS: { full: [40, -15], half: [20, -10], def: [10, -5] },   // 積分：自己從頭打到尾／中途交給電腦或自動挑戰／被挑戰（電腦代管）［贏, 輸］
  OPP_K: 1.5, OPP_MAX: 0.3,  // 對手強弱：修正勝率每比 .500 高 1 成，贏球積分 +15%、輸球扣分 −15%，最多 ±30%（2026/12/13）
  BAYES_C: 30, BAYES_M: 0.5,  // 勝率冠軍用貝氏平均：(勝 + C×m) ÷ (場數 + C)
  IDLE_DAYS: 2,             // 兩天沒上線就不會被抽到
  ONLINE_MIN: 5,            // 網頁開著（5 分鐘內有回報）就算在線上，不會被挑戰
  HB_MIN: 15,               // 比賽中 15 分鐘沒有回報＝棄權
  FORFEIT: 50,              // 棄權罰金
  LOG_N: 30,
  LOG_BOX: 10,               // 最近 10 場保留完整比賽紀錄（box score）
  MIN_P: 9,                 // 投手至少 9 人（2026/12/12：11 → 9）
  MIN_F: 14,                // 野手至少 14 人（2026/12/12：PVP 要有板凳深度，帶傷上場懲罰很重）
  CAP_K: 1.08,               // 稅線、硬上限、選秀預算、整頓線都 ×1.2（2026/12/12）
  DEBT_PAY: 972,           // 900 ×1.2            // 現金變負＝整頓中：月薪總額要在這條線以下才能出賽（2026/12/12：取代淘汰）
  VER: 15,                   // 規則版本（3：球員池擴充；4：體力改版、省力投球；5：體力差異；6：資金負數改成停賽整頓；7：撲接受傷調降；8：名單下限、收入、上限調整，帶傷懲罰；9：積分冠軍、貝氏勝率、攻方主場；10：積分看對手強弱；11：先發體力 ×0.9、上限收入 ×0.9；12：打席核心規則（能力差封頂、平移、保底、觸身；15：投手體力統一 60–90、後援每人 3 點、恢復與連投）、帶傷打五折、戰術全模式；13：一壘、右外野方向二壘安打打者可衝三壘；14：賭場）：網頁和後台不一致時請玩家重新整理
  API: 'https://script.google.com/macros/s/AKfycbx4aikW5BECoyo9dvGVeNmxsWjGNCmh0ZZ8oqYhPRxoqnNK8BoVyHRTa0BcdOo9v-oU/exec'   // 後台網址（部署新版本時網址不變）
};
const r1 = v => Math.round(v * 10) / 10;
function mulberry(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const tpDate = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);   // 台灣日期
const tpWeek = ms => { const d = new Date(ms + 8 * 3600e3); const day = (d.getUTCDay() + 6) % 7; return new Date(d.getTime() - day * 86400e3).toISOString().slice(0, 10); };   // 週一
const dayId = ms => tpDate(ms + 3600e3), weekId = ms => tpWeek(ms + 3600e3);   // 台灣時間晚上 11 點結算：當天 23:00 以後算下一天；星期日 23:00 以後算下一週
const pct = r => (r.w + r.l ? r.w / (r.w + r.l) : 0);
/* 冠軍排序（2026/12/13 起）：積分冠軍＝積分高 → 勝場多 → 平均得失分差；勝率冠軍＝貝氏勝率高 → 場數多 → 平均得失分差 */
const bayes = r => (r.w + PVP.BAYES_C * PVP.BAYES_M) / (r.w + r.l + PVP.BAYES_C);
function betterPct(a, b) {
  if (bayes(a) !== bayes(b)) return bayes(a) > bayes(b);
  if (a.w + a.l !== b.w + b.l) return a.w + a.l > b.w + b.l;
  return (a.rs - a.ra) / Math.max(1, a.w + a.l) > (b.rs - b.ra) / Math.max(1, b.w + b.l);   // 平均每場得失分差
}
function betterPts(a, b) {
  if ((a.pts || 0) !== (b.pts || 0)) return (a.pts || 0) > (b.pts || 0);
  if (a.w !== b.w) return a.w > b.w;
  return (a.rs - a.ra) / Math.max(1, a.w + a.l) > (b.rs - b.ra) / Math.max(1, b.w + b.l);
}
function betterWins(a, b) {
  if (a.w !== b.w) return a.w > b.w;
  if (pct(a) !== pct(b)) return pct(a) > pct(b);
  return (a.rs - a.ra) / Math.max(1, a.w + a.l) > (b.rs - b.ra) / Math.max(1, b.w + b.l);
}
function rankOf(rec, min, teams, better) {   // 排名（整頓中的隊不列入）
  return Object.keys(rec).filter(k => { const r = rec[k], T = teams[k]; return T && T.cash >= 0 && r.w + r.l >= min && !(better === betterWins && !r.w) && !(better === betterPts && !((r.pts || 0) > 0)); })
    .map(k => ({ k, r: rec[k] })).sort((a, b) => better(a.r, b.r) ? -1 : better(b.r, a.r) ? 1 : 0);
}
function champOf(rec, min, teams, better) { return rankOf(rec, min, teams, better || betterPct)[0] || null; }
function closePeriod(state, kind, now) {   // 日／週結算：積分、勝率各發獎（日：前三名；週：冠軍）
  const P = state[kind], min = kind === 'day' ? PVP.DAY_MIN : PVP.WEEK_MIN, prize = kind === 'day' ? PVP.DAY_PRIZE : PVP.WEEK_PRIZE;
  const lab = kind === 'day' ? '日' : '週', place = ['冠軍', '亞軍', '季軍'];
  for (const [cat, better, m, ic] of [['pts', betterPts, 0, kind === 'day' ? '🥇' : '👑'], ['pct', betterPct, min, kind === 'day' ? '🏅' : '🏆']]) {
    rankOf(P.rec, m, state.teams, better).slice(0, prize.length).forEach((c, i) => {
      const T = state.teams[c.k], bonus = prize[i]; if (T.alive) T.cash = r1(T.cash + bonus);
      state.champs.unshift({ kind, cat, place: i + 1, id: P.id, key: c.k, name: T.name, w: c.r.w, l: c.r.l, pts: c.r.pts || 0, adj: Math.round(bayes(c.r) * 1000) / 10, bonus, at: now });
      addNews(state, `${i ? ['', '🥈', '🥉'][i] : ic} ${lab}${cat === 'pts' ? '積分' : '勝率'}${place[i]}（${P.id}）：${T.name} ${cat === 'pts' ? `${c.r.pts || 0} 分` : `修正勝率 ${(bayes(c.r) * 100).toFixed(1)}%`}（${c.r.w} 勝 ${c.r.l} 敗），獎金 ${bonus} 萬`, now);
    });
  }
  if (state.champs.length > 200) state.champs.length = 200;
}
/* 對手強度倍率：對手 PVP 總戰績（挑戰＋被挑戰）的修正勝率；電腦隊算 .500 */
const oppAdj = T => (T.house ? PVP.BAYES_M : ((T.w || 0) + PVP.BAYES_C * PVP.BAYES_M) / ((T.w || 0) + (T.l || 0) + PVP.BAYES_C));
const rnd0 = v => Math.sign(v) * Math.round(Math.abs(v));   // 四捨五入（負數也是 .5 進位：−19.5 → −20）
const oppMul = (p, win) => { const d = Math.max(-PVP.OPP_MAX, Math.min(PVP.OPP_MAX, (p - 0.5) * PVP.OPP_K)); return win ? 1 + d : 1 - d; };
function addNews(state, t, now) { state.news.unshift({ t, at: now }); if (state.news.length > 100) state.news.length = 100; }
function addRec(P, k, rs, ra, win, pts) { const r = P.rec[k] || (P.rec[k] = { w: 0, l: 0, rs: 0, ra: 0 }); if (win) r.w++; else r.l++; r.rs += rs; r.ra += ra; r.pts = (r.pts || 0) + (pts || 0); }
function addDef(P, k, win, pts) { const r = P.rec[k] || (P.rec[k] = { w: 0, l: 0, rs: 0, ra: 0 }); if (win) r.dw = (r.dw || 0) + 1; else r.dl = (r.dl || 0) + 1; r.pts = (r.pts || 0) + pts; }   // 被挑戰：只算積分（勝率、場數只算主動挑戰）
/* 日、週換期：每次有動作時檢查（後台每小時也會檢查一次，冠軍準時結算） */
function settle(state, now, onDay) {
  state.champs = state.champs || []; state.news = state.news || []; state.teams = state.teams || {}; state.matches = state.matches || {};
  for (const T of Object.values(state.teams)) if (T.alive === false && !T.house) {   // 2026/12/12：以前資金用盡被淘汰的隊伍救回來，改成整頓中
    T.alive = true; delete T.out; T.debt = T.debt || now; addNews(state, `🔄 ${T.name} 回來了：改為「整頓中」，月薪總額降到 ${PVP.DEBT_PAY} 萬以下就能出賽，現金回到正數後恢復正常`, now); }
  const dId = dayId(now), wId = weekId(now);
  if (state.day && state.day.id !== dId) {
    closePeriod(state, 'day', now);
    if (onDay) for (const T of Object.values(state.teams)) if (T.alive && !T.house && T.roster && T.roster.length) {   // 每天結算後全隊訓練一次
      try { const r = onDay(T); T.trained = { day: state.day.id, at: now, list: r || [] }; } catch (e) { }
    }
  }
  if (state.week && state.week.id !== wId) closePeriod(state, 'week', now);
  if (!state.day || state.day.id !== dId) state.day = { id: dId, rec: {} };
  if (!state.week || state.week.id !== wId) state.week = { id: wId, rec: {} };
}
/* 人數不足的隊伍：開打前系統自動補最便宜的球員（之後玩家可以自己換掉） */
function autoFill(state, S, tpl, T, now) {
  if (!T || T.house || !T.alive || !T.roster) return;
  const cnt = f => T.roster.filter(id => tpl.pl[id] && f(tpl.pl[id])).length, got = [];
  const fill = (f, n) => { const add = Object.keys(tpl.pl).filter(id => f(tpl.pl[id]) && !T.roster.includes(id)).sort((a, b) => tpl.sal[a] - tpl.sal[b] || tpl.pl[b].sc - tpl.pl[a].sc);
    while (cnt(f) < n && add.length) { const id = add.shift(); T.roster.push(id); got.push(tpl.pl[id].n); } };
  fill(p => p.kind === 'F' && p.pos.includes('C'), 1);
  fill(p => p.kind === 'F', PVP.MIN_F);
  fill(p => p.kind === 'P', PVP.MIN_P);
  if (got.length) addNews(state, `🧢 ${T.name} 人數不足，系統自動補進最低薪的球員：${got.join('、')}`, now);
}
/* ---------- 主動挑戰制（2026/12/11） ----------
   玩家按「挑戰」：後台隨機抽一支「不在線上、沒在比賽、兩天內上線過」的隊伍，兩隊都鎖住，發一個種子。
   玩家在自己的網頁上打（對手由地獄電腦代管），打完把操作紀錄傳回來，後台用同一個種子重播核對，再照季賽規則結算。
   比賽中網頁每隔一陣子回報一次；超過 15 分鐘沒回報＝棄權：比賽作廢，攻方記一敗、罰 50 萬，守方不計，雙方薪水、體力都不算。 */
function eligible(state, T, now, online, stop) {
  return T && T.alive && !T.house && !T.lock && !(stop && stop(T)) && T.roster && T.roster.length && now - (T.seen || 0) < PVP.IDLE_DAYS * 86400e3 && !(online && online(T.key));
}
function startChallenge(state, S, tpl, A, now, rnd, online) {
  settle(state, now);
  if (!A.alive) return { err: '球隊已經淘汰' };
  if (A.lock) return { err: A.lock.role === 'att' ? '你還有一場比賽沒打完' : '你的球隊正在被挑戰，比賽結束後才能出賽' };
  autoFill(state, S, tpl, A, now);
  const stop = T => stopped(S, tpl, T);
  if (stop(A)) return { err: `停賽整頓中：月薪總額 ${S.pvpPayroll(tpl, A)} 萬，要降到 ${PVP.DEBT_PAY} 萬以下才能出賽` };
  const pool = Object.values(state.teams).filter(T => T.key !== A.key && eligible(state, T, now, online, stop));
  let B = pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
  if (B) autoFill(state, S, tpl, B, now);
  if (!B) { if (!state.house) return { err: '現在沒有可以挑戰的隊伍' }; B = state.house; }
  const id = 'm' + now.toString(36) + Math.floor(rnd() * 1e6).toString(36), side = rnd() < 0.5 ? 1 : 1;   // side：攻方是主隊（1）——2026/12/13 起挑戰別人＝自己主場、被挑戰＝去客場（rnd 照樣呼叫，亂數順序不變）
  const M = { id, a: A.key, b: B.key, side, seed: (rnd() * 2 ** 31) | 0 || 7, at: now };
  state.matches[id] = M;
  A.lock = { id, role: 'att', at: now };
  if (!B.house) B.lock = { id, role: 'def', at: now, by: A.name };
  return { match: M, opp: B };
}
function teamOf(state, key) { return key === 'house' ? state.house : state.teams[key]; }
function unlock(state, M) {
  for (const k of [M.a, M.b]) { const T = teamOf(state, k); if (T && T.lock && T.lock.id === M.id) delete T.lock; }
  delete state.matches[M.id];
}
/* 棄權：hbOf(id)＝最後一次回報的時間（沒有就用開打時間） */
function expire(state, now, hbOf) {
  for (const M of Object.values(state.matches || {})) {
    const last = Math.max(M.at, (hbOf && hbOf(M.id)) || 0);
    if (now - last <= PVP.HB_MIN * 60e3) continue;
    forfeit(state, M, now);
  }
}
function forfeit(state, M, now) {
  settle(state, now);
  const A = state.teams[M.a], B = teamOf(state, M.b);
  unlock(state, M);
  if (!A) return;
  A.l = (A.l || 0) + 1; A.cash = r1(A.cash - PVP.FORFEIT);
  addRec(state.day, A.key, 0, 0, false, PVP.PTS.full[1]); addRec(state.week, A.key, 0, 0, false, PVP.PTS.full[1]);   // 棄權照自己打輸扣分
  (A.log = A.log || []).unshift({ at: now, opp: B ? B.name : '？', forfeit: true, win: false, att: true, pay: PVP.FORFEIT });
  if (A.log.length > PVP.LOG_N) A.log.length = PVP.LOG_N;
  addNews(state, `🏳️ ${A.name} 挑戰 ${B ? B.name : ''} 中途離開，判棄權（罰 ${PVP.FORFEIT} 萬）`, now);
  bust(state, A, now);
}
/* 資金：負數＝整頓中（不淘汰）。月薪總額超過 DEBT_PAY 時停賽（不能挑戰、不會被抽到）；整頓中打的比賽不算每日／每週排行、不能簽人；現金回到 0 以上恢復正常 */
function bust(state, Z, now) {
  if (Z.house) return;
  if (Z.cash < 0 && !Z.debt) { Z.debt = now; addNews(state, `💸 ${Z.name} 資金變成負數，進入整頓：月薪總額降到 ${PVP.DEBT_PAY} 萬以下才能出賽，現金回到正數前不列入排行`, now); }
  else if (Z.cash >= 0 && Z.debt) { delete Z.debt; addNews(state, `✅ ${Z.name} 現金回到正數，結束整頓`, now); }
}
function stopped(S, tpl, T) { return !T.house && T.cash < 0 && S.pvpPayroll(tpl, T) > PVP.DEBT_PAY; }
/* 一場打完（玩家親自打的或電腦代打的）：兩隊各自結算 收入 → 每場薪水 → 破產檢查；戰績只算攻方的日／週紀錄 */
function bookGame(state, S, tpl, X, Y, g, now, attSide, mode) {   // mode：'full' 自己從頭打到尾、其他＝中途交給電腦或自動挑戰
  const neg = [X, Y].map(Z => { const c = Z.cash0 != null ? Z.cash0 : Z.cash; delete Z.cash0; return !Z.house && c < 0; });   // 開打前現金是負的＝整頓中，這場不算排行
  const adj = [oppAdj(X), oppAdj(Y)];   // 開打前的戰績
  [X, Y].forEach((Z, me) => {
    const win = g.w === me, att = me === attSide, oa = adj[1 - me];
    Z.w = (Z.w || 0) + (win ? 1 : 0); Z.l = (Z.l || 0) + (win ? 0 : 1);
    Z.rs = (Z.rs || 0) + g.sc[me]; Z.ra = (Z.ra || 0) + g.sc[1 - me];
    if (Z.house) return;
    Z.g = (Z.g || 0) + 1;
    const inc = r1(g.rev[me] * PVP.REV_K); Z.cash = r1(Z.cash - (g.rev[me] - inc));   // pvpFinish 已經把全額收入加進去，這裡扣回三成
    const mp = S.pvpPayroll(tpl, Z), pay = r1(mp / PVP.PAY_DIV + S.luxTaxLine(capLine(S), mp) / PVP.PAY_DIV);
    Z.cash = r1(Z.cash - pay);
    const pt = neg[me] ? null : rnd0((att ? PVP.PTS[mode === 'full' ? 'full' : 'half'] : PVP.PTS.def)[win ? 0 : 1] * oppMul(oa, win));
    if (pt != null) {
      if (att) { addRec(state.day, Z.key, g.sc[me], g.sc[1 - me], win, pt); addRec(state.week, Z.key, g.sc[me], g.sc[1 - me], win, pt); }
      else { addDef(state.day, Z.key, win, pt); addDef(state.week, Z.key, win, pt); } }
    (Z.log = Z.log || []).unshift({ at: now, opp: (me ? X : Y).name, att, home: !!me, sc: [g.sc[me], g.sc[1 - me]], win, pts: pt, oa: Math.round(oa * 1000) / 1000, inn: g.inn, rev: inc, pay, head: g.head, body: g.body, line: g.line, sp: g.sp, box: g.box, feats: g.feats.filter(f => f.t === me).map(f => f.txt) });
    if (Z.log.length > PVP.LOG_N) Z.log.length = PVP.LOG_N;
    for (let i = PVP.LOG_BOX; i < Z.log.length; i++) delete Z.log[i].box;   // 比賽紀錄只留最近幾場，雲端存檔才不會太大
    bust(state, Z, now);
  });
  for (const f of g.feats) if (['perfect', 'nohit', 'cycle'].includes(f.k)) addNews(state, `${f.k === 'perfect' ? '🏆 完全比賽' : f.k === 'nohit' ? '🚫 無安打比賽' : '🔄 完全打擊'}！${[X, Y][f.t].name}的${f.txt}`, now);
}
/* 玩家上傳打完的比賽：重播核對，結算，解鎖 */
function finishChallenge(state, S, tplJSON, A, mid, log, now) {
  settle(state, now);
  const M = state.matches[mid];
  if (!M || M.a !== A.key) return { err: '找不到這場比賽（可能已經超過 15 分鐘沒回報，被判棄權）' };
  const B = teamOf(state, M.b); if (!B) { unlock(state, M); return { err: '對手已經不存在，比賽取消' }; }
  const X = M.side === 0 ? A : B, Y = M.side === 0 ? B : A;
  const R = S.pvpReplay(tplJSON, X, Y, M.seed, M.side, log);
  if (R.err) return { err: R.err };
  const g = S.pvpFinish(R.L, R.s, X, Y, R.base);
  const full = Array.isArray(log) && !log.some(o => o && o[0] === 'auto');   // 中途按「模擬剩下的比賽」或自動挑戰＝一半積分
  bookGame(state, S, JSON.parse(tplJSON), X, Y, g, now, M.side, full ? 'full' : 'half');
  unlock(state, M);
  addNews(state, `⚔️ ${A.name} ${g.w === M.side ? '擊敗' : '敗給'} ${B.name} ${g.sc[M.side]}:${g.sc[1 - M.side]}`, now);
  return { ok: true, g, side: M.side };
}
/* 舊版每小時一輪（保留給測試；正式後台只做結算、棄權檢查） */
function runRound(state, S, tplJSON, now) {
  const tpl = JSON.parse(tplJSON), rnd = mulberry((now / 3600e3) | 0);
  settle(state, now);
  state.rounds = (state.rounds || 0) + 1;
  for (const T of Object.values(state.teams)) autoFill(state, S, tpl, T, now);
  const act = Object.values(state.teams).filter(T => eligible(state, T, now));
  for (let i = act.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [act[i], act[j]] = [act[j], act[i]]; }
  if (act.length % 2 && state.house) act.push(state.house);
  const out = [];
  for (let i = 0; i + 1 < act.length; i += 2) {
    const [X, Y] = rnd() < 0.5 ? [act[i], act[i + 1]] : [act[i + 1], act[i]];
    const g = S.pvpMatch(tplJSON, X, Y, (rnd() * 2 ** 31) | 0);
    bookGame(state, S, tpl, X, Y, g, now, 0);
    out.push({ a: X.name, h: Y.name, sc: g.sc });
  }
  state.last = now;
  return out;
}
/* 檢查玩家送來的隊伍（防作弊：網頁上的資料玩家改得到，所以後台全部重新檢查）
   old＝後台現在的隊伍（新註冊時為 null）。回傳 { err } 或 { team }（只留合法欄位） */
const SLOTS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
function capLine(S) { return Math.round(S.capOf(1) * PVP.CAP_K); }
function budget(S) { return Math.round((S.capOf(1) - S.DRAFT_ROOM) * PVP.CAP_K); }   // 選秀預算
function validateTeam(S, tpl, old, nu, state) {
  if (!nu || !Array.isArray(nu.roster)) return { err: '沒有名單' };
  const ids = nu.roster.map(String), set = new Set(ids);
  if (set.size !== ids.length) return { err: '名單有重複的球員' };
  for (const id of ids) if (!tpl.pl[id]) return { err: `找不到球員 ${id}` };
  const F = ids.filter(id => tpl.pl[id].kind === 'F'), Pp = ids.filter(id => tpl.pl[id].kind === 'P');
  if (old && old.lock) return { err: '比賽進行中，不能調整名單（等比賽結束再改）' };
  if (!old && (F.length < PVP.MIN_F || Pp.length < PVP.MIN_P)) return { err: `名單不足：野手至少 ${PVP.MIN_F} 人、投手至少 ${PVP.MIN_P} 人（投手太少會累垮）` };
  if (F.length > S.MAXF || Pp.length > S.MAXP || ids.length > S.MAXT) return { err: `名單太多：最多 ${S.MAXT} 人` };
  if (!old && !F.some(id => tpl.pl[id].pos.includes('C'))) return { err: '名單裡至少要有一位捕手' };   // 報名時檢查；之後少了捕手由系統自動補
  const pay = r1(ids.reduce((a, id) => a + (tpl.sal[id] || 0), 0));
  const added = old ? ids.filter(id => !old.roster.includes(id)) : ids;
  if (!old) { const b = budget(S); if (pay > b) return { err: `選秀月薪 ${pay} 萬超過預算 ${b} 萬` }; }
  else if (added.length) {
    if (added.length > 1) return { err: '一次最多補進 1 位球員' };
    if (old.acqG != null && old.acqG === (old.g || 0)) return { err: '已經補過人了，打完下一場比賽後才能再補' };
    if (old.cash < 0) return { err: '現金是負的，不能簽人' };
    if (pay > Math.round(capLine(S) * 1.5)) return { err: `月薪 ${pay} 萬超過硬上限 ${Math.round(capLine(S) * 1.5)} 萬` };
    const rel = old.relG || {}; if (added.some(id => rel[id] != null && (old.g || 0) - rel[id] < S.WEEK)) return { err: '剛釋出的球員要等球隊再打 ' + S.WEEK + ' 場後才能簽回來' };
  }
  const team = { roster: ids, rot: [], lu: null, tac: null, luMode: nu.luMode === 'ai' ? 'ai' : 'mine', tacMode: nu.tacMode === 'mine' ? 'mine' : 'ai', ph: [], pr: [], ds: [], cl: null, train: {} };
  const rot = Array.isArray(nu.rot) ? nu.rot.map(String).filter(id => Pp.includes(id)) : [];
  team.rot = [...new Set(rot)].slice(0, 6);
  // 電腦代管時的指定名單：代打順位、代跑、防守組（野手、最多 5 位）、終結者（投手、不能是先發組）
  const fl = k => Array.isArray(nu[k]) ? [...new Set(nu[k].map(String).filter(id => F.includes(id)))].slice(0, 5) : [];
  team.ph = fl('ph'); team.pr = fl('pr'); team.ds = fl('ds');
  if (nu.cl && Pp.includes(String(nu.cl)) && !team.rot.includes(String(nu.cl))) team.cl = String(nu.cl);
  // 訓練項目：野手 sk/pw/sp/ar/rng/er、投手 ctl/vel/k/ssta
  const TF = { sk: 1, pw: 1, sp: 1, ar: 1, rng: 1, er: 1 }, TP = { ctl: 1, vel: 1, k: 1, ssta: 1 };
  if (nu.train && typeof nu.train === 'object') for (const id of ids) { const a = nu.train[id]; if (typeof a === 'string' && (tpl.pl[id].kind === 'F' ? TF : TP)[a]) team.train[id] = a; }
  if (nu.lu && nu.lu.field && Array.isArray(nu.lu.order)) {
    const fld = {}; let ok = true;
    for (const k of SLOTS) { const id = String(nu.lu.field[k] || ''); if (!F.includes(id)) ok = false; fld[k] = id; }
    const ord = nu.lu.order.map(String), vals = new Set(Object.values(fld));
    if (vals.size !== 9 || ord.length !== 9 || new Set(ord).size !== 9 || ord.some(id => !vals.has(id))) ok = false;
    if (ok) team.lu = { field: fld, order: ord };
  }
  if (nu.tac && typeof nu.tac === 'object') { team.tac = {}; for (const k of ['st', 'rn', 'bt', 'gr', 'pc', 'rest', 'dv']) if (nu.tac[k] === -1 || nu.tac[k] === 0 || nu.tac[k] === 1) team.tac[k] = nu.tac[k]; }
  return { team, added, pay };
}
/* 套用合法的變動到後台的隊伍 */
function applyTeam(state, T, v) {
  const rel = T.relG = T.relG || {};
  for (const id of T.roster || []) if (!v.team.roster.includes(id)) rel[id] = T.g || 0;
  if (v.added.length && T.roster) T.acqG = T.g || 0;
  Object.assign(T, v.team);
}
/* ---------- 賭場（2026/12/15）：每打一場比賽可以下一注；後台隨機抽兩支其他隊伍打一場純模擬賽（不影響兩隊任何東西）。
   開盤：先模擬 BET_SIMS 次算賠率（莊家抽 6%），盤口 30 分鐘內有效；下注：用開盤時的種子打真正那一場，馬上結算 */
const BET_SIMS = 60, BET_TTL = 30 * 60e3;
function betCheck(T) {
  if (!T.alive) return '球隊已經淘汰';
  if (T.lock) return '比賽進行中，打完再來';
  if (T.cash < 0) return '現金是負數，整頓期間不能下注';
  if ((T.betN || 0) >= (T.g || 0) + 1) return `每打一場比賽可以下一注（已打 ${T.g || 0} 場、已下 ${T.betN || 0} 注），先去打一場吧`;
  return null;
}
function betOffer(state, S, tplJSON, T, now, rnd) {
  const e = betCheck(T); if (e) return { err: e };
  if (T.betOff && T.betOff.exp > now && teamOf(state, T.betOff.a) && teamOf(state, T.betOff.b)) return { off: T.betOff };
  const pool = Object.values(state.teams).filter(X => X.key !== T.key && X.alive && X.roster && X.roster.length);
  if (pool.length < 2 && state.house) pool.push(state.house);
  if (pool.length < 2) return { err: '其他隊伍不夠，還不能開盤' };
  /* 2026/12/15：隨機抽幾組，先快速模擬估勝率，挑最接近五五波的那組（避免一面倒太好猜） */
  const pairs = [];
  for (let k = 0; k < Math.min(4, pool.length * (pool.length - 1) / 2); k++) { const i = Math.floor(rnd() * pool.length); let j = Math.floor(rnd() * (pool.length - 1)); if (j >= i) j++; pairs.push([pool[i], pool[j]]); }
  let best = pairs[0];
  if (pairs.length > 1) best = pairs.map(([A, B]) => { const q = S.betSimPvp(tplJSON, A, B, (rnd() * 2 ** 31) | 0 || 7, 12).mk[0].opts; return { A, B, d: Math.abs(q[0].odds - q[1].odds) }; }).sort((a, b) => a.d - b.d).map(x => [x.A, x.B])[0];
  const X = best[0], Y = best[1], seed = (rnd() * 2 ** 31) | 0 || 7, r = S.betSimPvp(tplJSON, X, Y, seed, BET_SIMS);
  const rec = Z => Z.house ? '電腦隊' : `${Z.w || 0} 勝 ${Z.l || 0} 敗`;
  T.betOff = { a: X.house ? 'house' : X.key, b: Y.house ? 'house' : Y.key, names: [X.name, Y.name], rec: [rec(X), rec(Y)], seed, mk: r.mk, prev: r.prev, exp: now + BET_TTL };
  return { off: T.betOff };
}
function betPlace(state, S, tplJSON, T, mi, pick, amt, now) {
  const e = betCheck(T); if (e) return { err: e };
  const O = T.betOff; if (!O || O.exp <= now) return { err: '盤口過期了，請重新開盤' };
  const X = teamOf(state, O.a), Y = teamOf(state, O.b); if (!X || !Y) { delete T.betOff; return { err: '這場的隊伍已經不在了，請重新開盤' }; }
  const m = O.mk[mi], op = m && m.opts[pick]; if (!op) return { err: '沒有這個賭法' };
  amt = +amt; if (!S.BET_AMT.includes(amt)) return { err: '金額不對' }; if (T.cash < amt) return { err: '現金不夠' };
  const r = S.betPlayPvp(tplJSON, X, Y, O.seed), win = S.betWin(m, pick, r), pay = win ? Math.round(amt * op.odds * 10) / 10 : 0;
  T.cash = Math.round((T.cash - amt + pay) * 10) / 10; T.betN = (T.betN || 0) + 1; delete T.betOff;
  const b = { at: now, names: O.names, m: { k: m.k, fav: m.fav, line: m.line, name: m.name }, pick, lab: op.lab, odds: op.odds, amt, done: { sc: r.sc, inn: r.inn, win, pay }, line: r.line, head: r.news };
  (T.bets = T.bets || []).unshift(b); if (T.bets.length > 20) T.bets.length = 20;
  return { bet: b };
}
/* ---------- 台灣霸主挑戰（2026/12/15）：季賽球隊每天報名一次（最多 HB.MAX 隊），每晚 23:00 截止後後台單循環、每組打 HB.PER 場，
   依勝率 → 得失分差 → 對戰成績 → 得分排名；參加就有 HB.JOIN 萬，前三名再加 HB.PRIZE。獎金在玩家打開季賽時入帳（存檔在玩家手機上） */
const HB = { MAX: 20, PER: 3, JOIN: 20, PRIZE: [300, 150, 80], KEEP: 14 };
const hbNum = (v, lo, hi, d) => { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : (d == null ? lo : d); };
const HB_ZONES = ['K', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'BB'];
function hbClean(t) {   // 檢查、整理玩家上傳的球隊快照（能力不能超過訓練的硬上限）
  if (!t || !Array.isArray(t.pl)) return { err: '球隊資料不完整' };
  if (JSON.stringify(t).length > 120000) return { err: '球隊資料太大' };
  if (t.pl.length < 14 || t.pl.length > 40) return { err: '名單人數不對（14～40 人）' };
  const pl = [], ids = new Set();
  for (const p0 of t.pl) {
    if (!p0 || typeof p0 !== 'object') return { err: '球員資料不對' };
    const p = JSON.parse(JSON.stringify(p0)), id = String(p.id || '').slice(0, 24);
    if (!id || ids.has(id)) return { err: '球員資料重複' }; ids.add(id); p.id = id; p.n = String(p.n || '?').slice(0, 24);
    if (p.kind === 'P') {
      Object.assign(p, { ctl: hbNum(p.ctl, 1, 40), vel: hbNum(p.vel, 1, 40), mx: hbNum(p.mx, 3, 60, 20), ssta: hbNum(p.ssta, 3, 60, 20) });
      const tb = p.tb || {}; let a = 1;
      for (const z of HB_ZONES) { const r = tb[z]; if (!r) continue; if (!Array.isArray(r) || r[0] !== a || r[1] < r[0]) return { err: `${p.n} 的投球表不對` }; a = r[1] + 1; }
      if (a !== 101) return { err: `${p.n} 的投球表不對` };
    } else {
      p.kind = 'F'; Object.assign(p, { sk: hbNum(p.sk, 1, 40), pw: hbNum(p.pw, 1, 45), sp: hbNum(p.sp, 1, 90), ar: hbNum(p.ar, 1, 100, 50), lo: hbNum(p.lo, 1, 99, 10), hi: hbNum(p.hi, 1, 99, 60), er: hbNum(p.er, 0, 20, 2) });
      if (!Array.isArray(p.pos) || !p.pos.length) p.pos = ['DH'];
      if (p.hi - p.lo > 85) p.hi = p.lo + 85;
    }
    pl.push(p);
  }
  const F = pl.filter(p => p.kind === 'F'), P = pl.filter(p => p.kind === 'P');
  if (F.length < 9 || P.length < 5) return { err: '至少要 9 個野手、5 個投手' };
  const ok = id => ids.has(id);
  const lu = t.lu && t.lu.field && Array.isArray(t.lu.order) && t.lu.order.length === 9 && t.lu.order.every(ok) && Object.values(t.lu.field).every(ok) ? { field: t.lu.field, order: t.lu.order } : null;
  const sus = hbSus({ pl, lg: String(t.lg || ''), y: t.y }); if (sus) return { err: `陣容數值異常，不能報名：${sus}。如果你覺得是誤判，請用回報功能告訴我們` };
  return { name: String(t.name || '無名隊').slice(0, 16), lg: String(t.lg || '').slice(0, 16), y: hbNum(t.y, 1, 999, 1), hbId: String(t.hbId || '').slice(0, 24), pl, lu, rot: (Array.isArray(t.rot) ? t.rot : []).filter(ok).slice(0, 8) };
}
/* 防作弊（2026/12/26）：跟開局原始能力比，成長超過合理範圍就不能報名。原始表在後台的 HB_REF（pvp/hb_ref.js，tools/gen_hbref.js 產生）
   合理成長：技巧／力量／跑速／守備／控球／球威 第 1 季最多 +15，之後每季再 +10；肩力 +5、每季 +2（遊戲裡肩力幾乎不會成長）。
   季數用「年齡比開局大幾歲」來核對（只改季數不改年齡沒用）；新秀、洋將沒有原始資料，用該聯盟最強的原始值當基準。
   另外：3 個以上野手技巧、力量、跑速全部頂到上限，或 3 個以上投手控球、球威都 40，一律視為異常（正常玩 4 季模擬一個都沒有） */
const HB_MAXY = 5;   // 2026/12/27 修正：「整隊頂滿」只查第 5 季以內（老存檔可能真的練滿）；也拿掉年齡上限（遊戲沒有強制退休）
const HB_GROW = { sk: [15, 10], pw: [15, 10], sp: [15, 10], rng: [15, 10], ctl: [15, 10], vel: [15, 10], ar: [5, 2] };
const HB_KN = { 中: '能力', sk: '技巧', pw: '力量', sp: '跑速', ar: '肩力', rng: '守備範圍', ctl: '控球', vel: '球威' };
function hbSus(t) {   // 回傳異常說明（正常回傳 ''）
  const REF = typeof HB_REF !== 'undefined' ? HB_REF : null, pl = t.pl || [];
  const F = pl.filter(p => p.kind !== 'P'), P = pl.filter(p => p.kind === 'P');
  if (!REF) return '';
  const lgs = Object.values(REF), mine = lgs.find(r => r.title === t.lg) || REF.tw, refOf = id => (mine.p[id] ? mine.p : (lgs.find(r => r.p[id]) || {}).p || {})[id];
  const gaps = pl.map(p => { const r = refOf(p.id); return r ? (+p.age || 0) - r[0] : null; }).filter(v => v != null).sort((a, b) => a - b);
  const ageY = gaps.length ? gaps[gaps.length >> 1] + 2 : 1;   // 年齡差的中位數 +1 季，再多給 1 季寬限
  const y = Math.max(1, Math.min(+t.y || 1, ageY));
  if (y <= HB_MAXY && (F.filter(p => p.sk >= 40 && p.pw >= 45 && p.sp >= 90).length >= 3 || P.filter(p => p.ctl >= 40 && p.vel >= 40).length >= 3)) return '太多球員所有能力都頂到上限';   // 玩很多季的老存檔真的可能練滿，只查前 5 季
  for (const p of pl) {
    const r = refOf(p.id), ks = p.kind === 'P' ? ['ctl', 'vel'] : ['sk', 'pw', 'sp', 'ar', 'rng'];
    ks.forEach((k, i) => { if (t.bad) return; const v = k === 'rng' ? p.hi - p.lo : p[k], b = r ? r[i + 1] : mine.max[k], g = HB_GROW[k], lim = b + g[0] + g[1] * (y - 1);
      if (v > lim) t.bad = `${p.n} 的${HB_KN[k]} ${v}（第 ${y} 季最多 ${lim}）`; });
    if (t.bad) break;
  }
  const bad = t.bad || ''; delete t.bad; return bad;
}
// 已經公布的結果：用存下來的陣容（簡化格式 ['F', 名字, 守位, 技巧, 力量, 跑速, 肩力, 守備, 年齡]／['P', 名字, 控球, 球威, 體力, 年齡, 角色]）找出整隊頂滿的
function hbSusRow(t) {
  const pl = (t && t.pl) || [], F = pl.filter(r => r[0] === 'F'), P = pl.filter(r => r[0] === 'P');
  if (!(+t.y > 0 && +t.y <= HB_MAXY)) return false;
  return F.filter(r => r[3] >= 40 && r[4] >= 45 && r[5] >= 90).length >= 3 || P.filter(r => r[2] >= 40 && r[3] >= 40).length >= 3;
}
// 撤銷系統自動的取消資格（管理員手動取消的保留），照勝率、得失分差、得分重新排名次
function hbUnDQ(R) {
  let ch = false; for (const r of R.rows) if (r.dq && r.dq !== '管理員取消資格') { delete r.dq; ch = true; }
  if (!ch) return false;
  const pc = r => r.w / Math.max(1, r.w + r.l), ok = R.rows.filter(r => !r.dq), bad = R.rows.filter(r => r.dq);
  ok.sort((x, y) => pc(y) - pc(x) || (y.rs - y.ra) - (x.rs - x.ra) || y.rs - x.rs);
  ok.forEach((r, k) => { r.rank = k + 1; r.prize = HB.JOIN + (R.n >= 2 && k < 3 ? HB.PRIZE[k] : 0); });
  R.rows = ok.concat(bad); return true;
}
// 取消資格：那隊排到最後、沒有名次和獎金，其他隊照原本順序往前補，獎金重算（2026/12/27）
function hbDQ(R, keys, why) {
  let ch = false; for (const r of R.rows) if (keys.includes(r.key) && !r.dq) { r.dq = why || '陣容數值異常，取消資格'; ch = true; }
  if (!ch) return false;
  const ok = R.rows.filter(r => !r.dq), bad = R.rows.filter(r => r.dq);
  ok.forEach((r, k) => { r.rank = k + 1; r.prize = HB.JOIN + (R.n >= 2 && k < 3 ? HB.PRIZE[k] : 0); });
  bad.forEach(r => { r.rank = 0; r.prize = 0; });
  R.rows = ok.concat(bad); return true;
}
function hbSched(n) { const g = []; for (let k = 0; k < HB.PER; k++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) g.push((k + i + j) % 2 ? [i, j] : [j, i]); return g; }   // [客, 主]
function hbHash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h % 2147483646 + 1; }
/* 跑某一天的賽事：可以分好幾次跑（deadline 到了先存進度，下次接著跑）。跑完回傳 true，結果放進 H.results */
/* 霸主挑戰當天的投打排行榜前 10 名：[名字, 球隊, 數值, 說明]。規定打席／局數照每隊場數算 */
function hbLeaders(st, L0, Z, n) {
  const gp = HB.PER * Math.max(1, n - 1), rows = Object.entries(st).map(([id, x]) => Object.assign({ n: (L0.pl[id] || {}).n || '?', tm: (Z[x.t] || {}).name || '' }, x));
  const f3 = v => v.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const top = (arr, key, desc, fmt, ex) => arr.filter(r => key(r) != null).sort((a, b) => desc ? key(b) - key(a) : key(a) - key(b)).slice(0, 10).map(r => [r.n, r.tm, fmt(key(r)), ex ? ex(r) : '']);
  const B = rows.filter(r => r.pa), Bq = B.filter(r => r.pa >= gp * 2.5), Pp = rows.filter(r => r.po), Pq = Pp.filter(r => r.po >= gp * 3);
  return {
    gp, avg: top(Bq, r => r.h / Math.max(1, r.ab), true, f3, r => `${r.h}/${r.ab}`), hr: top(B.filter(r => r.hr), r => r.hr, true, String), rbi: top(B.filter(r => r.rbi), r => r.rbi, true, String), h: top(B.filter(r => r.h), r => r.h, true, String), sb: top(B.filter(r => r.sb), r => r.sb, true, String),
    era: top(Pq, r => r.per * 27 / r.po, false, v => v.toFixed(2), r => `${ip(r.po)} 局`), k: top(Pp.filter(r => r.pk), r => r.pk, true, String), w: top(Pp.filter(r => r.w), r => r.w, true, String), sv: top(Pp.filter(r => r.sv), r => r.sv, true, String)
  };
}
function hbRun(S, baseTplJSON, H, day, deadline, now) {
  const E = H.entries[day] || {}, keys = Object.keys(E).filter(k => !hbSus(E[k])).sort(), n = keys.length;   // 已經報名但數值異常的（防作弊上線前報的）不排賽
  const L0 = JSON.parse(baseTplJSON); L0.pl = {}; L0.sal = {}; L0.free = []; L0.own = {};
  const Z = keys.map((k, i) => { const e = E[k], m = id => i + '.' + id;
    for (const p of e.pl) { L0.pl[m(p.id)] = Object.assign({}, p, { id: m(p.id) }); L0.sal[m(p.id)] = 0; }
    return { key: k, name: e.name, roster: e.pl.map(p => m(p.id)), lu: e.lu ? { field: Object.fromEntries(Object.entries(e.lu.field).map(([q, id]) => [q, m(id)])), order: e.lu.order.map(m) } : null, rot: (e.rot || []).map(m), luMode: 'mine', tacMode: 'ai' }; });
  const js = JSON.stringify(L0), sch = n >= 2 ? hbSched(n) : [];
  const prog = H.prog && H.prog.day === day ? H.prog : (H.prog = { day, g: [] });
  for (let k = prog.g.length; k < sch.length; k++) {
    if (Date.now() > deadline) return false;
    const [a, h] = sch[k]; let r;
    for (const t of [a, h]) { const R5 = Z[t].rot.slice(0, 5), gp = prog.g.filter(g => g[0] === t || g[1] === t).length; Z[t].todaySP = R5.length ? R5[gp % R5.length] : null; }   // 先發輪值照順序輪（不然王牌每場都投）
    try { r = S.betPlayPvp(js, Z[a], Z[h], hbHash(day + ':' + k), true); } catch (x) { r = { sc: [0, 0], inn: 0 }; }
    prog.g.push([a, h, r.sc[0], r.sc[1], r.inn]);
    if (r.box) { const st = prog.st = prog.st || {};   // 累計個人投打紀錄（中斷後下次接著跑也不會漏）
      r.box.forEach((bx, side) => { const ti = side ? h : a;
        for (const [id, ab, hh, hr, rbi, bb, kk, rr, sb] of bx.b) { const x = st[id] = st[id] || { t: ti }; x.pa = (x.pa || 0) + ab + bb; x.ab = (x.ab || 0) + ab; x.h = (x.h || 0) + hh; x.hr = (x.hr || 0) + hr; x.rbi = (x.rbi || 0) + rbi; x.bb = (x.bb || 0) + bb; x.r = (x.r || 0) + rr; x.sb = (x.sb || 0) + sb; }
        for (const [id, outs, hh, rr, er, bb, kk, w, sv] of bx.p) { const x = st[id] = st[id] || { t: ti }; x.po = (x.po || 0) + outs; x.per = (x.per || 0) + er; x.pk = (x.pk || 0) + kk; x.pbb = (x.pbb || 0) + bb; x.ph = (x.ph || 0) + hh; x.w = (x.w || 0) + w; x.sv = (x.sv || 0) + sv; }
      }); }
  }
  const R = keys.map((k, i) => ({ i, key: k, acct: E[k].acct, name: E[k].name, lg: E[k].lg, y: E[k].y, hbId: E[k].hbId, w: 0, l: 0, rs: 0, ra: 0 }));
  for (const [a, h, sa, sh, inn] of prog.g) { if (!inn) continue; const wa = sa > sh; R[a].w += wa; R[a].l += !wa; R[h].w += !wa; R[h].l += wa; R[a].rs += sa; R[a].ra += sh; R[h].rs += sh; R[h].ra += sa; }
  const h2h = (x, y) => { let v = 0; for (const [a, h, sa, sh] of prog.g) { if (a === x.i && h === y.i) v += sa > sh ? 1 : -1; if (a === y.i && h === x.i) v += sh > sa ? 1 : -1; } return v; };
  const pc = r => r.w / Math.max(1, r.w + r.l);
  R.sort((x, y) => pc(y) - pc(x) || (y.rs - y.ra) - (x.rs - x.ra) || h2h(y, x) || y.rs - x.rs);
  R.forEach((r, k) => { r.rank = k + 1; r.prize = HB.JOIN + (n >= 2 && k < 3 ? HB.PRIZE[k] : 0); });
  const big = prog.g.slice().sort((x, y) => (y[2] + y[3]) - (x[2] + x[3]))[0];
  const lead = hbLeaders(prog.st || {}, L0, Z, n);
  // 各隊陣容（球員能力）：另外存一個小檔案，點球隊名稱時才下載（server.js 的 hbTick_ 負責寫檔）
  const nm = id => { const p = E0p[id]; return p ? p.n : '?'; }, E0p = {};
  (H.rost = H.rost || {})[day] = Object.fromEntries(keys.map(k => { const e = E[k], by = {}; for (const p of e.pl) { by[p.id] = p; E0p[p.id] = p; }
    return [k, { name: e.name, acct: e.acct, lg: e.lg, y: e.y,
      order: e.lu ? e.lu.order.map(id => [by[id] ? by[id].n : '?', Object.entries(e.lu.field).find(([, v]) => v === id)?.[0] || '']) : [], rot: (e.rot || []).slice(0, 5).map(id => by[id] ? by[id].n : '?'),
      pl: e.pl.map(p => p.kind === 'P' ? ['P', p.n, p.ctl, p.vel, p.mx, p.age || '', (p.role || '')] : ['F', p.n, (p.pos || []).join('/'), p.sk, p.pw, p.sp, p.ar, p.hi - p.lo, p.age || '']) }]; }));
  (H.results = H.results || []).unshift({ day, n, games: prog.g.length, at: now, lead, rows: R.map(r => { const c = Object.assign({}, r); delete c.i; return c; }), big: big ? { a: E[keys[big[0]]].name, h: E[keys[big[1]]].name, sc: [big[2], big[3]] } : null });
  if (H.results.length > HB.KEEP) H.results.length = HB.KEEP;
  delete H.entries[day]; delete H.prog;
  return true;
}
root.YQPVP = { PVP, HB, hbClean, hbSus, hbSusRow, hbDQ, hbUnDQ, hbRun, hbSched, betOffer, betPlace, betCheck, runRound, tpDate, tpWeek, dayId, weekId, champOf, rankOf, bayes, oppAdj, oppMul, betterPts, betterPct, betterWins, validateTeam, applyTeam, capLine, budget, stopped, settle, startChallenge, finishChallenge, expire, forfeit, bookGame, autoFill, mulberry, teamOf, eligible };
if (typeof module !== 'undefined') module.exports = root.YQPVP;
})(typeof window !== 'undefined' ? window : globalThis);
