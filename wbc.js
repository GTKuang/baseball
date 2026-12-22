/* ===== WBC 2026 模式（2026/12/18）=====
   從世界 12 強（p12.js）改出來：資料 wbc_data.js（tools/build_wbc.py 從使用者的 2026 WBC 630 人 Excel 產生）
   賽制照 2026 真實：4 組各 5 隊單循環（真實日期：3/5–3/11 = 第 1–7 天），前 2 名進八強（3/13–14），四強（3/15–16），冠軍戰（3/17）；沒有季軍戰
   官方規則：預賽 5 局差 15 分、7 局差 10 分提前結束；延長賽無人出局二壘有人；三打席最低限制；同勝率比直接對戰 → 同分球隊之間「失分 ÷ 守備出局數」→ 自責分 ÷ 守備出局數 → 打擊率 → 抽籤
   用球數換成人次：每場上限預賽 16、八強 20、四強和冠軍戰 24 人次（投完正在對決的打者）；13 人次以上休 4 天、8 人次以上休 1 天、不能連投 3 天
   中華隊可以選真實名單，或從中華隊＋台灣遺珠 60 人自選 30 人（投手至少 14、捕手至少 2）
   擲骰：玩家的比賽可以選經典或實況擲骰；其他比賽一律經典
   跟 app.js 共用世界 12 強的掛勾（window.YQP12），所以 app.js 不用另外寫 */
(function () {
  const E = window.YQ, S = window.YQS, D = window.YQ_WBC;
  if (!window.YQ_WBCGAME || !D) return;
  const P12_AUTO = false;   // 2026/12/15 使用者要求：先隱藏「電腦幫我打這場」，玩家自己的比賽都要親自打（之後想加回來改成 true）
  const KEY = 'yq_wbct', GKEY = 'yq_wbc_game';
  if (window.YQSCI) window.YQSCI.setP({ evHi: 171 });   // 實況擲骰校準到跟經典差不多的得分（WBC 球員刻度：經典約 6.3、科學原本約 7.0）
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } if (window.YQCLOUD) window.YQCLOUD.dirty(); };
  const A = () => window.YQAPP;
  const esc = s => A().esc(s);
  const POOL = ['A', 'B', 'C', 'D'], TEAMS = Object.keys(D.teams).filter(t => POOL.includes(D.group[t])), GRP = Object.fromEntries(POOL.map(k => [k, TEAMS.filter(t => D.group[t] === k)]));
  const SNUB = '台灣遺珠', TW = '中華隊';
  const FLAG = { 中華隊: '🇹🇼', 日本: '🇯🇵', 韓國: '🇰🇷', 澳洲: '🇦🇺', 捷克: '🇨🇿', 古巴: '🇨🇺', 多明尼加: '🇩🇴', 美國: '🇺🇸', 委內瑞拉: '🇻🇪', 墨西哥: '🇲🇽', 荷蘭: '🇳🇱', 巴拿馬: '🇵🇦', 波多黎各: '🇵🇷', 加拿大: '🇨🇦', 哥倫比亞: '🇨🇴', 義大利: '🇮🇹', 英國: '🇬🇧', 巴西: '🇧🇷', 以色列: '🇮🇱', 尼加拉瓜: '🇳🇮', 台灣遺珠: '💎' };
  const CITY = { A: '聖胡安', B: '休士頓', C: '東京巨蛋', D: '邁阿密' };
  const DATE = d => `3/${4 + d}`;   // 第 1 天＝3/5
  const BF_MAX = { A: 16, B: 16, C: 16, D: 16, Q: 20, S: 24, F: 24 };   // 用球數 65／80／95 球換成人次（每位打者約 4 球）
  const tn = t => `${FLAG[t] || ''} ${esc(t)}`;
  const DIFF = [{ n: '一般', d: 0, sub: '電腦照一般方式調度' }, { n: '困難', d: 1, sub: '電腦會看對手調整打線、投手' }, { n: '地獄', d: 2, sub: '電腦全力調度，關鍵打席用戰術' }];
  const STAGE = { A: 'A 組預賽', B: 'B 組預賽', C: 'C 組預賽', D: 'D 組預賽', Q: '八強賽', S: '四強賽', F: '冠軍戰' };
  let TPLJ = null, TPLL = null;
  const tplJ = () => TPLJ || (TPLJ = JSON.stringify(S.pvpTemplate(20260305, { full: true })));
  const tplL = () => TPLL || (TPLL = JSON.parse(tplJ()));
  let T = get(KEY);   // 這屆賽事
  const save = () => put(KEY, T);
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

  /* ---------- 賽程 ---------- */
  // 2026 真實預賽賽程（客隊, 主隊, 第幾天；第 1 天＝3/5）
  const SCHED = {
    C: [['中華隊', '澳洲', 1], ['捷克', '韓國', 1], ['澳洲', '捷克', 2], ['日本', '中華隊', 2], ['中華隊', '捷克', 3], ['韓國', '日本', 3], ['中華隊', '韓國', 4], ['澳洲', '日本', 4], ['韓國', '澳洲', 5], ['捷克', '日本', 6]],
    A: [['古巴', '巴拿馬', 2], ['波多黎各', '哥倫比亞', 2], ['哥倫比亞', '加拿大', 3], ['巴拿馬', '波多黎各', 3], ['哥倫比亞', '古巴', 4], ['巴拿馬', '加拿大', 4], ['哥倫比亞', '巴拿馬', 5], ['古巴', '波多黎各', 5], ['加拿大', '波多黎各', 6], ['加拿大', '古巴', 7]],
    B: [['墨西哥', '英國', 2], ['美國', '巴西', 2], ['巴西', '義大利', 3], ['英國', '美國', 3], ['英國', '義大利', 4], ['巴西', '墨西哥', 4], ['巴西', '英國', 5], ['墨西哥', '美國', 5], ['義大利', '美國', 6], ['義大利', '墨西哥', 7]],
    D: [['荷蘭', '委內瑞拉', 2], ['尼加拉瓜', '多明尼加', 2], ['尼加拉瓜', '荷蘭', 3], ['以色列', '委內瑞拉', 3], ['荷蘭', '多明尼加', 4], ['尼加拉瓜', '以色列', 4], ['多明尼加', '以色列', 5], ['委內瑞拉', '尼加拉瓜', 5], ['以色列', '荷蘭', 6], ['多明尼加', '委內瑞拉', 7]] };
  function addGames(day, st, pairs) { for (const [a, h] of pairs) T.games.push({ id: T.games.length + 1, day, st, a, h, done: false, seed: (hash(T.seed + ':' + T.games.length) % 2147483646) + 1 }); }
  function newT(team, diff, roster) {
    T = { v: 1, wbc: 1, team, diff, sci: !!(A().G.wbcSci), seed: (Math.random() * 2 ** 31) | 0, day: 1, games: [], Z: {}, news: [], champ: null, use: {} };
    for (const t of TEAMS) T.Z[t] = { key: t, name: t, roster: (t === team && roster ? roster : D.teams[t]).slice(), fullPen: 1, lu: null, rot: [], rotI: 0, tac: null, luMode: 'ai', tacMode: 'ai', sta: {}, rest: {}, form: {}, streak: {}, inj: {}, role: {}, stats: {}, cash: 0 };
    if (roster && team === TW) T.custom = 1;
    for (const k of POOL) for (const [a, h, d] of SCHED[k]) addGames(d, k, [[a, h]]);
    T.games.sort((x, y) => x.day - y.day || x.id - y.id);
    save();
  }
  /* ---------- 用球數（人次）休息規定 ---------- */
  function offList(t, day) {   // 今天不能上場的投手：13 人次以上休 4 天、8 人次以上休 1 天、不能連投 3 天
    const U = T.use[t] || {}, out = [];
    for (const id in U) {
      const apps = U[id].filter(x => x[0] < day); if (!apps.length) continue;
      const last = apps[apps.length - 1], gap = day - last[0];
      if ((last[1] >= 13 && gap <= 4) || (last[1] >= 8 && gap <= 1) || (apps.some(x => x[0] === day - 1) && apps.some(x => x[0] === day - 2))) out.push(id);
    }
    return out;
  }
  function restWhy(t, id, day) {
    const U = (T.use[t] || {})[id]; if (!U) return '';
    const apps = U.filter(x => x[0] < day); if (!apps.length) return '';
    const last = apps[apps.length - 1], gap = day - last[0];
    if (last[1] >= 13 && gap <= 4) return `${DATE(last[0])} 投 ${last[1]} 人次，要休 4 天（${DATE(last[0] + 5)} 才能投）`;
    if (last[1] >= 8 && gap <= 1) return `${DATE(last[0])} 投 ${last[1]} 人次，要休 1 天`;
    if (apps.some(x => x[0] === day - 1) && apps.some(x => x[0] === day - 2)) return '已經連投 2 天，今天不能投';
    return '';
  }
  function setOff(g) { for (const t of [g.a, g.h]) T.Z[t].off = offList(t, g.day); }
  /* ---------- 戰績與同分排名（WBC：對戰勝負 → 失分÷守備出局數 → 自責分÷守備出局數 → 團隊打擊率 → 抽籤） ---------- */
  function table(teams, sts) {
    const R = {}; for (const t of teams) R[t] = { t, w: 0, l: 0, rs: 0, ra: 0 };
    for (const g of T.games) if (g.done && sts.includes(g.st) && R[g.a] && R[g.h]) {
      const wa = g.sc[0] > g.sc[1];
      R[g.a].w += wa; R[g.a].l += !wa; R[g.h].w += !wa; R[g.h].l += wa;
      R[g.a].rs += g.sc[0]; R[g.a].ra += g.sc[1]; R[g.h].rs += g.sc[1]; R[g.h].ra += g.sc[0];
    }
    const pct = r => r.w / Math.max(1, r.w + r.l);
    const rows = Object.values(R).sort((x, y) => pct(y) - pct(x) || y.w - x.w);
    const out = []; let i = 0;
    while (i < rows.length) { let j = i; while (j + 1 < rows.length && pct(rows[j + 1]) === pct(rows[i]) && rows[j + 1].w === rows[i].w) j++;
      const grp = rows.slice(i, j + 1).map(r => r.t); out.push(...(grp.length > 1 ? tieBreak(grp, sts) : grp)); i = j + 1; }
    return out.map(t => R[t]);
  }
  function among(grp, sts) { return T.games.filter(g => g.done && sts.includes(g.st) && grp.includes(g.a) && grp.includes(g.h)); }
  function tieBreak(grp, sts) {
    if (grp.length === 1) return grp;
    const G0 = among(grp, sts), hw = {}; for (const t of grp) hw[t] = 0;
    for (const g of G0) hw[g.sc[0] > g.sc[1] ? g.a : g.h]++;
    const vals = [...new Set(Object.values(hw))];
    if (vals.length > 1) {   // 對戰勝負分得出來：依勝場分層，同層再比
      const out = []; for (const v of vals.sort((a, b) => b - a)) out.push(...tieBreak(grp.filter(t => hw[t] === v), sts)); return out;
    }
    const st = {}; for (const t of grp) st[t] = { rs: 0, ra: 0, ers: 0, era: 0, oo: 0, od: 0, h: 0, ab: 0 };
    for (const g of G0) [[g.a, 0], [g.h, 1]].forEach(([t, k]) => { const o = 1 - k, x = st[t];
      x.rs += g.sc[k]; x.ra += g.sc[o]; x.ers += g.er[o]; x.era += g.er[k]; x.od += g.outs[k]; x.oo += g.outs[o]; x.h += g.hab[k][0]; x.ab += g.hab[k][1]; });
    const q = (t, er) => { const x = st[t]; return -(er ? x.era : x.ra) / Math.max(1, x.od); };   // WBC：同分球隊之間「失分（自責分）÷ 守備出局數」越低越好
    const key = t => [q(t, 0), q(t, 1), st[t].h / Math.max(1, st[t].ab), (hash(T.seed + t) % 1000) / 1000];
    const sorted = grp.slice().sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 4; i++) if (Math.abs(x[i] - y[i]) > 1e-9) return y[i] - x[i]; return 0; });
    if (grp.length <= 2) return sorted;
    return [sorted[0], ...tieBreak(sorted.slice(1), sts)];   // 三隊以上：決出最佳的一隊後，剩下的回到第 1 步重新比
  }
  /* ---------- 比賽 ---------- */
  const gamesOf = d => T.games.filter(g => g.day === d);
  const myGame = d => gamesOf(d).find(g => g.a === T.team || g.h === T.team);
  const pool = g => POOL.includes(g.st);
  function prep(R, g) {   // pvpSetup 之後：換成 WBC 規則
    R.L.injFix = true;
    R.s.season.pvp = false; R.s.season.p12 = { mercy: pool(g), ghost1: true, bfMax: BF_MAX[g.st], wbc: 1 };
    R.s.sci = !!(T.sci && R.s.human.some(Boolean) && window.YQSCI);   // 玩家的比賽才用實況擲骰（選了的話）
    return R;
  }
  function record(g, r) {   // r：pvpFinish 的結果（0＝客隊 g.a、1＝主隊 g.h）
    const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);
    Object.assign(g, { done: true, sc: r.sc, inn: r.inn, line: r.line, w: r.w ? g.h : g.a, outs: [sum(r.box[0].p, 1), sum(r.box[1].p, 1)], er: [sum(r.box[0].p, 5), sum(r.box[1].p, 5)],
      hab: [[sum(r.box[0].b, 3), sum(r.box[0].b, 2)], [sum(r.box[1].b, 3), sum(r.box[1].b, 2)]], box: (g.a === T.team || g.h === T.team) ? r.box : null, head: r.head });
    [g.a, g.h].forEach((t, k) => { const U = T.use[t] = T.use[t] || {}; for (const p of r.box[k].p) if (p[2] > 0) (U[p[0]] = U[p[0]] || []).push([g.day, p[2]]); });   // 記每位投手哪天投幾人次（休息規定）
  }
  function simGame(g) { setOff(g); record(g, S.pvpMatch(tplJ(), T.Z[g.a], T.Z[g.h], g.seed, R => prep(R, g), T.diff)); }
  function restDay(t) {   // 這天沒比賽：投手照季賽恢復體力
    const Z = T.Z[t], P = tplL().pl; S.pvpStaFix(tplL(), Z); Z.use = Z.use || {}; const mL = { pl: P, rest: Z.rest, role: Z.role, form: Z.form, use: Z.use, own: {}, teams: [], rng: (hash(T.seed + t + T.day) % 2147483646) + 1 };
    for (const id of Z.roster) { const p = P[id]; if (!p || p.kind !== 'P') continue;
      Z.rest[id] = (Z.rest[id] || 0) + 1; Z.sta[id] = Math.min(p.mx, (Z.sta[id] == null ? p.mx : Z.sta[id]) + S.staRecover(mL, id)); }
  }
  function endDay() {   // 這天其他比賽模擬完、沒比賽的隊伍恢復體力、往下一天
    for (const g of gamesOf(T.day)) if (!g.done) simGame(g);
    const played = new Set(gamesOf(T.day).flatMap(g => [g.a, g.h]));
    for (const t of TEAMS) if (!played.has(t)) restDay(t);
    if (T.day === 7) {   // 預賽結束：八強（休士頓：A、B 組；邁阿密：C、D 組；分組第 1 名當主隊）
      const R = Object.fromEntries(POOL.map(k => [k, table(GRP[k], [k]).map(x => x.t)])); T.adv = R;
      T.qf = [[R.B[1], R.A[0], 9], [R.D[1], R.C[0], 9], [R.A[1], R.B[0], 10], [R.C[1], R.D[0], 10]];
      for (const [a, h, d] of T.qf) addGames(d, 'Q', [[a, h]]);
    }
    if (T.day === 10) { const w = st => T.games.filter(g => g.st === 'Q').map(g => g.w); const W = w(); T.sf = [[W[2], W[0], 11], [W[3], W[1], 12]]; for (const [a, h, d] of T.sf) addGames(d, 'S', [[a, h]]); }
    if (T.day === 12) { const W = T.games.filter(g => g.st === 'S').map(g => g.w); addGames(13, 'F', [[W[1], W[0]]]); }
    if (T.day === 13) { const f = T.games.find(g => g.st === 'F'); T.champ = f.w; T.podium = [f.w, f.w === f.a ? f.h : f.a, ...T.games.filter(g => g.st === 'S').map(g => g.w === g.a ? g.h : g.a)]; T.day = 14; save(); return; }
    T.day++; save();
    if (!gamesOf(T.day).length && T.day < 14) endDay();   // 休兵日直接過
  }
  const alive = () => T.day <= 13 && (T.day <= 7 || T.games.some(g => !POOL.includes(g.st) && (g.a === T.team || g.h === T.team) && (!g.done || g.w === T.team)));
  /* 玩家的比賽：開打（交給 app.js 的比賽畫面）；auto＝整場交給電腦 */
  function play(auto, pre) {
    const g = myGame(T.day); if (!g || g.done) return;
    if (auto) { simGame(g); save(); return A().render(); }
    setOff(g); save();
    const side = g.h === T.team ? 1 : 0;
    if (!pre) return preOpen(g, side);   // 2026/12/15：先到賽前陣容頁排打線、選先發
    A().startP12({ g, side, tpl: tplJ(), X: T.Z[g.a], Y: T.Z[g.h], diff: T.diff, prep: R => prep(R, g) });
  }
  function finish(R, side, g) {   // app.js：玩家那場打完
    const me = T.Z[T.team], L = R.L, k = side;
    const r = S.pvpFinish(L, R.s, T.Z[g.a], T.Z[g.h], R.base); record(g, r); delete me.todaySP;
    const TT = L.teams[k]; if (TT.lu) { const b = id => R.base[id] || id; me.lu = { field: Object.fromEntries(Object.entries(TT.lu.field).map(([p, id]) => [p, b(id)])), order: TT.lu.order.map(b) }; me.luMode = 'mine'; }   // 記住玩家排的打線
    save();
  }
  /* ---------- 畫面 ---------- */
  const EMB = `<svg viewBox="0 0 120 120" width="64" height="64" aria-hidden="true" style="flex:none"><defs><linearGradient id="wbcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#c8901e"/></linearGradient></defs>
    <circle cx="60" cy="60" r="56" fill="#123a8c" stroke="url(#wbcg)" stroke-width="6"/>${[0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + (i - 2) * 0.42; return `<text x="${60 + 40 * Math.cos(a)}" y="${60 + 40 * Math.sin(a) + 5}" font-size="13" text-anchor="middle" fill="#fff">★</text>`; }).join('')}
    <path d="M42 44h36v10c0 12-8 20-18 20s-18-8-18-20z" fill="url(#wbcg)"/><path d="M42 48h-8c0 9 5 14 11 15M78 48h8c0 9-5 14-11 15" fill="none" stroke="url(#wbcg)" stroke-width="4"/>
    <rect x="55" y="74" width="10" height="9" fill="url(#wbcg)"/><rect x="46" y="83" width="28" height="7" rx="2" fill="url(#wbcg)"/><text x="60" y="106" font-size="15" font-weight="900" text-anchor="middle" fill="#fff">WBC</text></svg>`;
  const head = sub => `<div class="row" style="gap:14px;align-items:center;margin:8px 0 14px">${EMB}<div><h1 style="margin:0;font-size:clamp(24px,5vw,34px)">世界棒球經典賽 WBC</h1><p class="mute" style="margin:2px 0 0">${sub}</p></div></div>`;
  function vSetup() {
    const G = A().G, d = G.p12diff == null ? 1 : G.p12diff;
    if (G.wbcPick) return vPick();
    const grp = k => `<div class="card"><h3>${k} 組・${CITY[k]}</h3>${GRP[k].map(t => `<button class="card lv" style="display:block;width:100%;text-align:left;margin:6px 0" data-act="${t === TW ? 'wbctw' : 'p12new'}" data-v="${esc(t)}"><b>${tn(t)}</b>${t === TW ? ' <span class="tag">可選真實或自選名單</span>' : ''}<br><span class="mute sm">${teamStr(t)}</span></button>`).join('')}</div>`;
    return `${A().top(true)}${head('2026 WBC 20 隊照真實名單、分組與賽程，任選一隊挑戰世界冠軍')}
      <div class="card"><h3>電腦強度</h3><div class="row">${DIFF.map((x, i) => `<button class="${d === i ? 'go' : ''}" data-act="p12diff" data-v="${i}">${x.n}<br><span class="sm mute">${x.sub}</span></button>`).join('')}</div>
      <h3 style="margin-top:12px">我的比賽用哪一種擲骰</h3><div class="row"><button class="${G.wbcSci ? '' : 'go'}" data-act="wbcsci" data-v="0">🎲 經典擲骰<br><span class="sm mute">兩顆骰子查投球表和守備範圍</span></button><button class="${G.wbcSci ? 'go' : ''}" data-act="wbcsci" data-v="1">🎥 實況擲骰<br><span class="sm mute">三顆骰子決定仰角、初速、方向，看球飛出去才知道結果</span></button></div><p class="mute sm">其他隊伍之間的比賽一律用經典擲骰模擬。開始後也可以在賽程頁切換。</p></div>
      <p class="mute">選一支隊伍開始（球員數值參考 2026 WBC 名單；中華隊可以從「中華隊＋台灣遺珠」60 人自選 30 人）：</p><div class="grid2">${POOL.map(grp).join('')}</div>
      <div class="card"><h3>賽制（照 2026 真實）</h3><p class="mute">預賽：4 組各 5 隊單循環（3/5–3/11，照真實日期和休息日），各組前 2 名進八強（3/13–14），再打四強（3/15–16）和冠軍戰（3/17），單場淘汰。<br>
      官方規則：預賽 5 局差 15 分、7 局差 10 分提前結束；延長賽無人出局二壘有人；投手上場至少面對 3 位打者或投完那個半局；同勝率先比直接對戰，再比同分球隊之間「失分 ÷ 守備出局數」、自責分 ÷ 守備出局數、打擊率、抽籤。<br>
      <b>用球數換成人次</b>：每場上限預賽 16 人次、八強 20、四強和冠軍戰 24（投完正在對決的打者就要換）；投 13 人次以上要休 4 天、8 人次以上要休 1 天、不能連投 3 天。受傷一律休息一場；名單 30 人固定。</p></div>`;
  }
  /* 中華隊：選真實名單或自選（中華隊＋台灣遺珠 60 人選 30 人，投手至少 14、捕手至少 2） */
  function pickPool() { return D.teams[TW].concat(D.teams[SNUB]); }
  function pickCheck(ids) {
    const P = tplL().pl, ps = ids.filter(i => P[i] && P[i].kind === 'P').length, cs = ids.filter(i => P[i] && P[i].kind === 'F' && (P[i].pos || []).includes('C')).length;
    const err = ids.length !== 30 ? `要剛好 30 人（現在 ${ids.length} 人）` : ps < 14 ? `投手至少 14 人（現在 ${ps} 人）` : cs < 2 ? `捕手至少 2 人（現在 ${cs} 人）` : '';
    return { ps, cs, fs: ids.length - ps, err };
  }
  function vPick() {
    const G = A().G, P = tplL().pl, sel = G.wbcSel, ck = pickCheck(sel), ids = pickPool();
    const row = id => { const p = P[id], on = sel.includes(id), snub = D.teams[SNUB].includes(id);
      const st = p.kind === 'P' ? `${esc(p.role)}${p.cp ? '・終結' : ''}・${esc(p.ty || '')}・控 ${p.ctl}・威 ${p.vel}` : `${esc((p.pos || []).join('/'))}・技 ${p.sk}・力 ${p.pw}・速 ${p.sp}・肩 ${p.ar}・守 ${p.hi - p.lo}`;
      return `<tr class="${on ? 'sel' : ''}"><td style="width:36px"><input type="checkbox" data-act="wbcsel" data-v="${id}" ${on ? 'checked' : ''} aria-label="選 ${esc(p.n)}"></td><td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b>${snub ? ' <span class="tag">💎 遺珠</span>' : ''}<br><span class="sm">${st}</span><br><span class="mute sm">${esc(p.lg || '')}</span></td></tr>`; };
    const sec = (title, k) => `<div class="card"><h3>${title}</h3><div class="scroll"><table class="t"><tbody>${ids.filter(i => P[i] && P[i].kind === k).map(row).join('')}</tbody></table></div></div>`;
    return `${A().top(true)}${head('中華隊自選名單：從 2026 中華隊＋台灣遺珠 60 人選 30 人')}
      <div class="card notice"><p>已選 <b>${sel.length}</b> / 30 人：野手 ${ck.fs}、投手 ${ck.ps}（至少 14）、捕手 ${ck.cs}（至少 2）</p>${ck.err ? `<p class="tired">${esc(ck.err)}</p>` : '<p class="up">名單符合規定 ✅</p>'}
        <div class="row"><button data-act="wbcpickreal">還原真實名單</button><button data-act="wbcpickback">回上一頁</button><button class="go" data-act="wbcpickgo" ${ck.err ? 'disabled' : ''}>⚾ 用這份名單開始</button></div></div>
      ${sec('野手', 'F')}${sec('投手', 'P')}`;
  }
  function teamStr(t) { const P = tplL().pl, ids = D.teams[t], f = ids.map(i => P[i]).filter(p => p && p.kind === 'F'), p = ids.map(i => P[i]).filter(p => p && p.kind === 'P'), av = (a, k) => (a.reduce((s, x) => s + x[k], 0) / Math.max(1, a.length)).toFixed(1);
    return `技 ${av(f, 'sk')}・力 ${av(f, 'pw')}・控 ${av(p, 'ctl')}・威 ${av(p, 'vel')}`; }
  function stTable(rows, cut, sts) {
    return `<div class="scroll"><table class="t"><thead><tr><th>#</th><th class="l">隊伍</th><th>勝</th><th>敗</th><th>得分</th><th>失分</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.t === T.team ? 'sel' : ''}"><td>${i + 1}${cut && i < cut ? ' ✅' : ''}</td><td class="l">${tn(r.t)}</td><td>${r.w}</td><td>${r.l}</td><td>${r.rs}</td><td>${r.ra}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function gLine(g) {
    const me = g.a === T.team || g.h === T.team;
    return `<tr class="${me ? 'sel' : ''}"><td class="mute">${STAGE[g.st]}</td><td class="l">${tn(g.a)}</td><td>${g.done ? `<b>${g.sc[0]} : ${g.sc[1]}</b>${g.inn && g.inn !== 9 ? ` <span class="mute sm">${g.inn} 局</span>` : ''}` : 'vs'}</td><td class="l">${tn(g.h)}</td></tr>`;
  }
  function vHub() {
    const d = T.day, g = myGame(d), done = T.day > 13;
    let next = '';
    if (done) { const [c, s2, ...sf] = T.podium, k = T.podium.indexOf(T.team); next = `<div class="card notice"><h2>🏆 世界冠軍：${tn(c)}</h2><p>🥈 亞軍 ${tn(s2)}　四強：${sf.map(tn).join('、')}</p><p>${k === 0 ? `${tn(T.team)} 拿下 WBC 世界冠軍！` : k === 1 ? `${tn(T.team)} 拿下亞軍！` : k > 1 ? `${tn(T.team)} 打進四強！` : `${tn(T.team)} 這屆沒有打進四強。`}</p><div class="row"><button class="go" data-act="p12reset">再挑戰一次</button></div></div>`; }
    else if (g && !g.done) next = `<div class="card notice"><h2>${DATE(d)}（第 ${d} 天）・${STAGE[g.st]}${POOL.includes(g.st) ? `・${CITY[g.st]}` : ''}</h2><p class="mute sm">這場用球數上限：${BF_MAX[g.st]} 人次・我的擲骰：${T.sci ? '🎥 實況' : '🎲 經典'} <button class="sm" data-act="wbcsci2" style="min-height:28px;padding:2px 10px">切換</button></p><p style="font-size:1.2em">${tn(g.a)} <span class="mute">（客）</span> vs ${tn(g.h)} <span class="mute">（主）</span></p>
      <div class="row"><button class="go" data-act="p12play">⚾ 排陣容、開打</button>${P12_AUTO ? '<button data-act="p12auto">🤖 電腦幫我打這場</button>' : ''}</div></div>`;
    else next = `<div class="card notice"><h2>${DATE(d)}（第 ${d} 天）${gamesOf(d).length ? `・${STAGE[gamesOf(d)[0].st]}` : '・休兵日'}</h2><p>${g ? `今天的比賽打完了：${tn(g.a)} ${g.sc[0]} : ${g.sc[1]} ${tn(g.h)}` : alive() ? `${tn(T.team)} 今天沒有比賽，投手休息恢復體力。` : `${tn(T.team)} 已經被淘汰，可以繼續看其他隊伍的賽事。`}</p>
      <div class="row"><button class="go" data-act="p12next">▶ 模擬今天其他比賽，進入下一天</button>${alive() ? '' : '<button data-act="p12all">⏩ 模擬到賽事結束</button>'}</div></div>`;
    const ko = T.games.filter(x => !POOL.includes(x.st));
    const tabs = `${ko.length ? `<div class="card"><h3>淘汰賽</h3><div class="scroll"><table class="t"><tbody>${ko.map(x => gLine(x).replace('<td class="mute">', `<td class="mute">${DATE(x.day)} `)).join('')}</tbody></table></div></div>` : ''}
      <div class="grid2">${POOL.map(k => `<div class="card"><h3>${k} 組預賽・${CITY[k]}</h3>${stTable(table(GRP[k], [k]), 2)}</div>`).join('')}</div>${pitchUse()}`;
    const days = [...new Set(T.games.map(g => g.day))].sort((a, b) => b - a);
    const sched = `<div class="card"><h3>賽程與結果</h3>${days.map(dd => `<h4 style="margin:10px 0 4px">${DATE(dd)}（第 ${dd} 天）${dd === d ? '・今天' : ''}</h4><div class="scroll"><table class="t"><tbody>${gamesOf(dd).map(gLine).join('')}</tbody></table></div>`).join('')}</div>`;
    return `${A().top(true)}${head(`${tn(T.team)}${T.custom ? '（自選名單）' : ''}・電腦強度 ${DIFF[T.diff].n}${done ? '・賽事結束' : `・${DATE(Math.min(d, 13))}`}`)}${next}${tabs}${sched}
      <div class="row" style="margin:12px 0"><button class="sm" data-act="p12reset">重新開始（放棄這屆）</button></div>`;
  }
  function pitchUse() {
    const P = tplL().pl, me = T.Z[T.team], day = Math.min(T.day, 13), U = T.use[T.team] || {};
    const ps = me.roster.filter(id => P[id] && P[id].kind === 'P');
    const rows = ps.map(id => { const w = restWhy(T.team, id, day), apps = (U[id] || []).map(x => `${DATE(x[0])} ${x[1]} 人次`).join('、'); return `<tr><td class="l">${esc(P[id].n)}<br><span class="mute sm">${esc(P[id].role)}</span></td><td class="l sm">${apps || '<span class="mute">還沒出賽</span>'}</td><td class="l sm">${w ? `<span class="tired">🛌 ${esc(w)}</span>` : '<span class="up">可以上場</span>'}</td></tr>`; }).join('');
    return `<details class="card"><summary><b>🧢 ${tn(T.team)} 投手用球數（人次）與休息</b></summary><div class="scroll"><table class="t"><thead><tr><th class="l">投手</th><th class="l">出賽紀錄</th><th class="l">${DATE(day)} 狀態</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }
  /* ---------- 賽前陣容（2026/12/15）：跟季賽同一個陣容編輯器（拖曳／點選），再選今天的先發投手；看得到體力、休息天數和手感 ---------- */
  function preOpen(g, side) {
    const G = A().G; setOff(g); save(); const R = S.pvpSetup(tplJ(), T.Z[g.a], T.Z[g.h], g.seed, [side === 0, side === 1], T.diff); prep(R, g);
    R.L.human = side; G.L = R.L; G.p12pre = { gid: g.id, side, base: R.base, opp: R.s.teams[1 - side].pitcher }; G.p12sp = R.s.teams[side].pitcher; G.lsel = null; G.view = 'p12';
    A().render();
  }
  function vPre() {
    const G = A().G, P = G.p12pre, L = G.L, side = P.side, t = L.teams[side], g = T.games.find(x => x.id === P.gid), SX = A().SX;
    const lu = t.lu || { field: {}, order: [] }, ok = S.lineupOK(L, side), off = id => L.off && L.off[id], inj = id => (L.inj && L.inj[id] > 0) || off(id);
    const Ps = t.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => (L.pl[a].role === '先發' ? 0 : 1) - (L.pl[b].role === '先發' ? 0 : 1) || L.sta[b] / L.pl[b].mx - L.sta[a] / L.pl[a].mx);
    const lastRole = id => (L.role && L.role[id]) === 'S' ? '上場先發' : (L.role && L.role[id]) === 'R' ? '上場後援' : '還沒出賽';
    const row = id => { const p = L.pl[id], f = L.sta[id] / p.mx, cls = f < 0.5 ? 'tired' : f < 0.75 ? '' : 'up';
      return `<tr class="${G.p12sp === id ? 'sel' : ''}"><td><input type="radio" name="p12sp" data-act="p12sp" data-v="${id}" ${G.p12sp === id ? 'checked' : ''} ${inj(id) ? 'disabled' : ''} aria-label="選 ${esc(p.n)} 先發"></td>
      <td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b>${A().fIcM(id)}${off(id) ? ' <span class="tired">休</span>' : inj(id) ? ' <span class="tired">傷</span>' : ''}<br><span class="mute sm">${esc(p.role)}・${esc(p.ty)}・控 ${p.ctl} 威 ${p.vel}${off(id) ? `<br><span class="tired">🛌 ${esc(restWhy(T.team, P.base[id] || id, g.day))}</span>` : ''}</span></td>
      <td class="num"><span class="${cls}">${SX(L.sta[id])}</span><span class="mute"> / ${SX(p.mx)}</span><div class="bar ${f < 0.3 ? 'sred' : f < 0.5 ? 'syel' : ''}" style="min-width:70px"><u><i style="width:${Math.round(f * 100)}%"></i></u></div></td>
      <td class="num">${L.rest && L.rest[id] != null ? L.rest[id] + ' 天' : '—'}<br><span class="mute sm">${lastRole(id)}</span></td><td class="l sm">${A().fIcM(id, 1)}</td></tr>`; };
    const opp = L.pl[P.opp];
    return `${A().top(true)}${head(`賽前陣容・${DATE(g.day)} ${STAGE[g.st]}（上限 ${BF_MAX[g.st]} 人次）：${tn(g.a)} vs ${tn(g.h)}`)}
      <div class="card notice"><div class="row" style="justify-content:space-between;align-items:center"><div>先發投手：<b>${esc(L.pl[G.p12sp].n)}</b>（體力 ${SX(L.sta[G.p12sp])} / ${SX(L.pl[G.p12sp].mx)}）${opp ? `<br><span class="mute">對手預定先發：${esc(opp.n)}（${esc(opp.ty)}・控 ${opp.ctl} 威 ${opp.vel}）</span>` : ''}</div>
      <div class="row"><button data-act="p12back">回賽程</button><button class="go" data-act="p12go" ${ok ? '' : 'disabled'}>⚾ 確定陣容，開打</button></div></div></div>
      ${A().luEditor(L, side, ok)}
      <div class="card"><h3>先發投手與投手群狀況</h3><p class="mute sm">點左邊選今天的先發（標「休」的投手照用球數規定今天不能上場）。這場上限 ${BF_MAX[g.st]} 人次。體力是畫面點數（目前 / 上限），低於一半是紅字；先發投完要休息幾天才回得來，後援每天恢復比較多。手感會影響今天的表現。</p>
      <div class="scroll"><table class="t"><thead><tr><th></th><th class="l">投手</th><th>體力</th><th>休息</th><th class="l">手感</th></tr></thead><tbody>${Ps.map(row).join('')}</tbody></table></div></div>
      <div class="row" style="margin:12px 0"><button data-act="p12back">回賽程</button><button class="go" data-act="p12go" ${ok ? '' : 'disabled'}>⚾ 確定陣容，開打</button></div>`;
  }
  function preGo() {
    const G = A().G, P = G.p12pre, L = G.L, t = L.teams[P.side], b = id => P.base[id] || id;
    if (!S.lineupOK(L, P.side)) return A().toast('先發九人還不完整');
    const hurt = t.lu.order.filter(id => L.inj && L.inj[id] > 0); if (hurt.length) return A().toast(`${L.pl[hurt[0]].n} 受傷要休息，請換人`);
    const Z = T.Z[T.team]; Z.lu = { field: Object.fromEntries(Object.entries(t.lu.field).map(([k, id]) => [k, b(id)])), order: t.lu.order.map(b) }; Z.luMode = 'mine'; Z.todaySP = b(G.p12sp);
    save(); const g = T.games.find(x => x.id === P.gid); G.p12pre = null; G.L = null; play(false, true);
  }
  function view() { const G = A().G; return !T ? vSetup() : G.p12pre && G.L ? vPre() : vHub(); }
  function act(a, v) {
    const G = A().G;
    if (a === 'p12diff') { G.p12diff = +v; return A().render(); }
    if (a === 'p12new') { newT(v, G.p12diff == null ? 1 : G.p12diff); return A().render(); }
    if (a === 'wbcsci') { G.wbcSci = v === '1'; return A().render(); }
    if (a === 'wbcsci2') { T.sci = !T.sci; save(); return A().render(); }
    if (a === 'wbctw') { if (window.confirm('中華隊要用 2026 真實名單嗎？\n按「確定」＝真實名單；按「取消」＝從中華隊＋台灣遺珠 60 人自選 30 人')) { newT(TW, G.p12diff == null ? 1 : G.p12diff); } else { G.wbcPick = true; G.wbcSel = D.teams[TW].slice(); } return A().render(); }
    if (a === 'wbcsel') { const i = G.wbcSel.indexOf(v); if (i >= 0) G.wbcSel.splice(i, 1); else G.wbcSel.push(v); return A().render(); }
    if (a === 'wbcpickreal') { G.wbcSel = D.teams[TW].slice(); return A().render(); }
    if (a === 'wbcpickback') { G.wbcPick = false; return A().render(); }
    if (a === 'wbcpickgo') { if (pickCheck(G.wbcSel).err) return; newT(TW, G.p12diff == null ? 1 : G.p12diff, G.wbcSel.slice()); G.wbcPick = false; return A().render(); }
    if (a === 'p12reset') { if (!window.confirm('放棄這屆賽事，重新選隊伍？')) return; T = null; put(KEY, null); put(GKEY, null); return A().render(); }
    if (a === 'p12play') return play(false);
    if (a === 'p12sp') { G.p12sp = v; return A().render(); }
    if (a === 'p12go') return preGo();
    if (a === 'p12back') { G.p12pre = null; G.L = null; G.lsel = null; return A().render(); }
    if (a === 'p12auto') return P12_AUTO ? play(true) : undefined;
    if (a === 'p12next') { endDay(); return A().render(); }
    if (a === 'p12all') { let k = 0; while (T.day <= 13 && k++ < 20) { if (myGame(T.day) && !myGame(T.day).done) simGame(myGame(T.day)); endDay(); } return A().render(); }
  }
  window.YQP12 = { view, act, finish, get T() { return T; }, game: id => T && T.games.find(g => g.id === id), GKEY, NAME: 'WBC', tplJ, prep: (R, g) => prep(R, g), _t: { table, offList, endDay, simGame, newT, myGame, gamesOf, setOff } };
})();
