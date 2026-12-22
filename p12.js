/* ===== 世界 12 強模式（2026/12/15）=====
   資料：p12_data.js（tools/build_p12.py 從使用者的 2024 世界 12 強 336 人 Excel 產生）
   比賽：用 PVP 的 pvpSetup／pvpFinish／pvpMatch（季賽規則：體力、熱身、受傷、手感），每隊一個「Z 物件」記住體力和戰績
   官方規則（只用在這個模式）：5 局差 15 分、7 局差 10 分提前結束（獎牌戰沒有）、10 局起一二壘有人、三打席最低限制、同分照 WBSC 順序排名、受傷一律休一場
   賽程：預賽第 1、2、3、5、6 天（A、B 組各 6 隊單循環），第 7、8 天休兵，第 9–11 天超級循環賽（兩組前兩名，預賽成績不帶入），第 12 天季軍戰、冠軍戰
   app.js 只放掛勾：YQ_P12GAME 頁面啟動、畫面、按鈕、比賽打完的處理 */
(function () {
  const E = window.YQ, S = window.YQS, D = window.YQ_P12;
  if (!window.YQ_P12GAME || !D) return;
  const P12_AUTO = false;   // 2026/12/15 使用者要求：先隱藏「電腦幫我打這場」，玩家自己的比賽都要親自打（之後想加回來改成 true）
  const KEY = 'yq_p12t', GKEY = 'yq_p12_game';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } if (window.YQCLOUD) window.YQCLOUD.dirty(); };
  const A = () => window.YQAPP;
  const esc = s => A().esc(s);
  const TEAMS = Object.keys(D.teams), GRP = { A: TEAMS.filter(t => D.group[t] === 'A'), B: TEAMS.filter(t => D.group[t] === 'B') };
  const FLAG = { 中華隊: '🇹🇼', 日本: '🇯🇵', 韓國: '🇰🇷', 古巴: '🇨🇺', 多明尼加: '🇩🇴', 澳洲: '🇦🇺', 美國: '🇺🇸', 委內瑞拉: '🇻🇪', 墨西哥: '🇲🇽', 荷蘭: '🇳🇱', 巴拿馬: '🇵🇦', 波多黎各: '🇵🇷' };
  const tn = t => `${FLAG[t] || ''} ${esc(t)}`;
  const DIFF = [{ n: '一般', d: 0, sub: '電腦照一般方式調度' }, { n: '困難', d: 1, sub: '電腦會看對手調整打線、投手' }, { n: '地獄', d: 2, sub: '電腦全力調度，關鍵打席用戰術' }];
  const STAGE = { A: 'A 組預賽', B: 'B 組預賽', S: '超級循環賽', BR: '季軍戰', F: '冠軍戰' };
  let TPLJ = null, TPLL = null;
  const tplJ = () => TPLJ || (TPLJ = JSON.stringify(S.pvpTemplate(20241113, { full: true })));
  const tplL = () => TPLL || (TPLL = JSON.parse(tplJ()));
  let T = get(KEY);   // 這屆賽事
  const save = () => put(KEY, T);
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };

  /* ---------- 賽程 ---------- */
  function rr(list) {   // 單循環：輪轉法，回傳每一輪的對戰
    const a = list.slice(); if (a.length % 2) a.push(null);
    const n = a.length, out = [];
    for (let r = 0; r < n - 1; r++) {
      const g = []; for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; if (x && y) g.push(r % 2 ? [y, x] : [x, y]); }
      out.push(g); a.splice(1, 0, a.pop());
    }
    return out;
  }
  function addGames(day, st, pairs) { for (const [a, h] of pairs) T.games.push({ id: T.games.length + 1, day, st, a, h, done: false, seed: (hash(T.seed + ':' + T.games.length) % 2147483646) + 1 }); }
  function newT(team, diff) {
    T = { v: 1, team, diff, seed: (Math.random() * 2 ** 31) | 0, day: 1, games: [], Z: {}, news: [], champ: null };
    for (const t of TEAMS) T.Z[t] = { key: t, name: t, roster: D.teams[t].slice(), lu: null, rot: [], rotI: 0, tac: null, luMode: 'ai', tacMode: 'ai', sta: {}, rest: {}, form: {}, streak: {}, inj: {}, role: {}, stats: {}, cash: 0 };
    const days = [1, 2, 3, 5, 6];
    for (const g of ['A', 'B']) rr(GRP[g]).forEach((pairs, i) => addGames(days[i], g, pairs));
    save();
  }
  /* ---------- 戰績與同分排名（WBSC：對戰勝負 → TQB → 自責分 TQB → 團隊打擊率 → 抽籤） ---------- */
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
    const tqb = (t, er) => { const x = st[t], oi = Math.max(1, x.oo) / 3, di = Math.max(1, x.od) / 3; return er ? x.ers / oi - x.era / di : x.rs / oi - x.ra / di; };
    const key = t => [tqb(t, 0), tqb(t, 1), st[t].h / Math.max(1, st[t].ab), (hash(T.seed + t) % 1000) / 1000];
    const sorted = grp.slice().sort((a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 4; i++) if (Math.abs(x[i] - y[i]) > 1e-9) return y[i] - x[i]; return 0; });
    if (grp.length <= 2) return sorted;
    return [sorted[0], ...tieBreak(sorted.slice(1), sts)];   // 三隊以上：決出最佳的一隊後，剩下的回到第 1 步重新比
  }
  /* ---------- 比賽 ---------- */
  const gamesOf = d => T.games.filter(g => g.day === d);
  const myGame = d => gamesOf(d).find(g => g.a === T.team || g.h === T.team);
  const medal = g => g.st === 'BR' || g.st === 'F';
  function prep(R, g) {   // pvpSetup 之後：換成 12 強規則
    R.L.injFix = true;
    R.s.season.pvp = false; R.s.season.p12 = { mercy: !medal(g) };
    return R;
  }
  function record(g, r) {   // r：pvpFinish 的結果（0＝客隊 g.a、1＝主隊 g.h）
    const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);
    Object.assign(g, { done: true, sc: r.sc, inn: r.inn, line: r.line, w: r.w ? g.h : g.a, outs: [sum(r.box[0].p, 1), sum(r.box[1].p, 1)], er: [sum(r.box[0].p, 5), sum(r.box[1].p, 5)],
      hab: [[sum(r.box[0].b, 3), sum(r.box[0].b, 2)], [sum(r.box[1].b, 3), sum(r.box[1].b, 2)]], box: (g.a === T.team || g.h === T.team) ? r.box : null, head: r.head });
  }
  function simGame(g) { record(g, S.pvpMatch(tplJ(), T.Z[g.a], T.Z[g.h], g.seed, R => prep(R, g), T.diff)); }
  function restDay(t) {   // 這天沒比賽：投手照季賽恢復體力
    const Z = T.Z[t], P = tplL().pl; S.pvpStaFix(tplL(), Z); Z.use = Z.use || {}; const mL = { pl: P, rest: Z.rest, role: Z.role, form: Z.form, use: Z.use, own: {}, teams: [], rng: (hash(T.seed + t + T.day) % 2147483646) + 1 };
    for (const id of Z.roster) { const p = P[id]; if (!p || p.kind !== 'P') continue;
      Z.rest[id] = (Z.rest[id] || 0) + 1; Z.sta[id] = Math.min(p.mx, (Z.sta[id] == null ? p.mx : Z.sta[id]) + S.staRecover(mL, id)); }
  }
  function endDay() {   // 這天其他比賽模擬完、沒比賽的隊伍恢復體力、往下一天
    for (const g of gamesOf(T.day)) if (!g.done) simGame(g);
    const played = new Set(gamesOf(T.day).flatMap(g => [g.a, g.h]));
    for (const t of TEAMS) if (!played.has(t)) restDay(t);
    if (T.day === 6) { const q = ['A', 'B'].flatMap(k => table(GRP[k], [k]).slice(0, 2).map(r => r.t)); T.super = q; rr(q).forEach((pairs, i) => addGames(9 + i, 'S', pairs)); }
    if (T.day === 11) { const r = table(T.super, ['S']).map(x => x.t); T.final4 = r; addGames(12, 'BR', [[r[3], r[2]]]); addGames(12, 'F', [[r[1], r[0]]]); }
    if (T.day === 12) { const f = T.games.find(g => g.st === 'F'), b = T.games.find(g => g.st === 'BR'); T.champ = f.w; T.podium = [f.w, f.w === f.a ? f.h : f.a, b.w]; T.day = 13; save(); return; }
    T.day++; save();
    if (!gamesOf(T.day).length && T.day < 13) endDay();   // 休兵日直接過
  }
  const alive = () => T.day <= 12 && (T.day <= 6 || (T.super || []).includes(T.team));
  /* 玩家的比賽：開打（交給 app.js 的比賽畫面）；auto＝整場交給電腦 */
  function play(auto, pre) {
    const g = myGame(T.day); if (!g || g.done) return;
    if (auto) { simGame(g); save(); return A().render(); }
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
  const EMB = `<svg viewBox="0 0 120 120" width="64" height="64" aria-hidden="true" style="flex:none"><defs><linearGradient id="p12g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#c8901e"/></linearGradient></defs>
    <circle cx="60" cy="60" r="56" fill="#b3122e" stroke="url(#p12g)" stroke-width="6"/>${[0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + (i - 2) * 0.42; return `<text x="${60 + 40 * Math.cos(a)}" y="${60 + 40 * Math.sin(a) + 5}" font-size="13" text-anchor="middle" fill="#fff">★</text>`; }).join('')}
    <path d="M42 44h36v10c0 12-8 20-18 20s-18-8-18-20z" fill="url(#p12g)"/><path d="M42 48h-8c0 9 5 14 11 15M78 48h8c0 9-5 14-11 15" fill="none" stroke="url(#p12g)" stroke-width="4"/>
    <rect x="55" y="74" width="10" height="9" fill="url(#p12g)"/><rect x="46" y="83" width="28" height="7" rx="2" fill="url(#p12g)"/><text x="60" y="106" font-size="15" font-weight="900" text-anchor="middle" fill="#fff">12強</text></svg>`;
  const head = sub => `<div class="row" style="gap:14px;align-items:center;margin:8px 0 14px">${EMB}<div><h1 style="margin:0;font-size:clamp(24px,5vw,34px)">世界 12 強</h1><p class="mute" style="margin:2px 0 0">${sub}</p></div></div>`;
  function teamStr(t) { const P = tplL().pl, ids = D.teams[t], f = ids.map(i => P[i]).filter(p => p && p.kind === 'F'), p = ids.map(i => P[i]).filter(p => p && p.kind === 'P'), av = (a, k) => (a.reduce((s, x) => s + x[k], 0) / Math.max(1, a.length)).toFixed(1);
    return `技 ${av(f, 'sk')}・力 ${av(f, 'pw')}・控 ${av(p, 'ctl')}・威 ${av(p, 'vel')}`; }
  function hotList(t) { const P = tplL().pl, h = D.teams[t].map(i => P[i]).filter(p => p && p.hot && !/^(被打|保送)/.test(p.hot)); return h.length ? `<br><span class="sm">🔥 ${h.slice(0, 4).map(p => esc(p.n)).join('、')}${h.length > 4 ? ` 等 ${h.length} 人` : ''}</span>` : ''; }
  function vSetup() {
    const d = A().G.p12diff == null ? 1 : A().G.p12diff;
    const grp = k => `<div class="card"><h3>${k} 組</h3>${GRP[k].map(t => `<button class="card lv" style="display:block;width:100%;text-align:left;margin:6px 0" data-act="p12new" data-v="${esc(t)}"><b>${tn(t)}</b>${D.rankUp[t] ? ` <span class="tag">世界排名前段 +${D.rankUp[t]}</span>` : ''}<br><span class="mute sm">${teamStr(t)}</span>${hotList(t)}</button>`).join('')}</div>`;
    return `${A().top(true)}${head('重現 2024 中華隊奪冠之路！12 隊照真實分組，任選一隊挑戰金牌')}
      <div class="card"><h3>電腦強度</h3><div class="row">${DIFF.map((x, i) => `<button class="${d === i ? 'go' : ''}" data-act="p12diff" data-v="${i}">${x.n}<br><span class="sm mute">${x.sub}</span></button>`).join('')}</div></div>
      <p class="mute">選一支隊伍開始（球員數值參考 2024 世界 12 強，世界排名前段的隊伍整隊素質稍微提升；🔥＝當屆表現亮眼、個別加成的球員，點球員名字可以看當年成績）：</p><div class="grid2">${grp('A')}${grp('B')}</div>
      <div class="card"><h3>賽制</h3><p class="mute">預賽：A、B 兩組各 6 隊單循環（第 1–6 天，打 5 場），各組前 2 名晉級。休兵 2 天後，4 隊在超級循環賽重新單循環（預賽成績不帶入），第 1、2 名打冠軍戰、第 3、4 名打季軍戰。<br>
      官方規則：5 局差 15 分、7 局差 10 分提前結束（獎牌戰沒有）；第 10 局起無人出局一二壘有人；投手上場至少面對 3 位打者或投完那個半局才能換；同分依對戰勝負、TQB、自責分 TQB、團隊打擊率、抽籤排名；受傷一律休息一場；名單 28 人固定。</p></div>`;
  }
  function stTable(rows, cut, sts) {
    return `<div class="scroll"><table class="t"><thead><tr><th>#</th><th class="l">隊伍</th><th>勝</th><th>敗</th><th>得分</th><th>失分</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.t === T.team ? 'sel' : ''}"><td>${i + 1}${cut && i < cut ? ' ✅' : ''}</td><td class="l">${tn(r.t)}</td><td>${r.w}</td><td>${r.l}</td><td>${r.rs}</td><td>${r.ra}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function gLine(g) {
    const me = g.a === T.team || g.h === T.team;
    return `<tr class="${me ? 'sel' : ''}"><td class="mute">${STAGE[g.st]}</td><td class="l">${tn(g.a)}</td><td>${g.done ? `<b>${g.sc[0]} : ${g.sc[1]}</b>${g.inn && g.inn !== 9 ? ` <span class="mute sm">${g.inn} 局</span>` : ''}` : 'vs'}</td><td class="l">${tn(g.h)}</td></tr>`;
  }
  function vHub() {
    const d = T.day, g = myGame(d), done = T.day > 12;
    let next = '';
    if (done) { const [c, s2, b] = T.podium; next = `<div class="card notice"><h2>🏆 冠軍：${tn(c)}</h2><p>🥈 亞軍 ${tn(s2)}　🥉 季軍 ${tn(b)}</p><p>${T.podium.includes(T.team) ? `${tn(T.team)} 拿到${['金', '銀', '銅'][T.podium.indexOf(T.team)]}牌！` : `${tn(T.team)} 這屆沒有拿到獎牌。`}</p><div class="row"><button class="go" data-act="p12reset">再挑戰一次</button></div></div>`; }
    else if (g && !g.done) next = `<div class="card notice"><h2>第 ${d} 天・${STAGE[g.st]}</h2><p style="font-size:1.2em">${tn(g.a)} <span class="mute">（客）</span> vs ${tn(g.h)} <span class="mute">（主）</span></p>
      <div class="row"><button class="go" data-act="p12play">⚾ 排陣容、開打</button>${P12_AUTO ? '<button data-act="p12auto">🤖 電腦幫我打這場</button>' : ''}</div></div>`;
    else next = `<div class="card notice"><h2>第 ${d} 天${gamesOf(d).length ? `・${STAGE[gamesOf(d)[0].st]}` : ''}</h2><p>${g ? `今天的比賽打完了：${tn(g.a)} ${g.sc[0]} : ${g.sc[1]} ${tn(g.h)}` : alive() ? `${tn(T.team)} 今天沒有比賽，投手休息恢復體力。` : `${tn(T.team)} 已經被淘汰，可以繼續看其他隊伍的賽事。`}</p>
      <div class="row"><button class="go" data-act="p12next">▶ 模擬今天其他比賽，進入下一天</button>${alive() ? '' : '<button data-act="p12all">⏩ 模擬到賽事結束</button>'}</div></div>`;
    const tabs = `${T.final4 ? `<div class="card"><h3>超級循環賽</h3>${stTable(table(T.super, ['S']), 2)}</div>` : T.super ? `<div class="card"><h3>超級循環賽</h3>${stTable(table(T.super, ['S']), 2)}</div>` : ''}
      <div class="grid2"><div class="card"><h3>A 組預賽</h3>${stTable(table(GRP.A, ['A']), 2)}</div><div class="card"><h3>B 組預賽</h3>${stTable(table(GRP.B, ['B']), 2)}</div></div>`;
    const days = [...new Set(T.games.map(g => g.day))].sort((a, b) => b - a);
    const sched = `<div class="card"><h3>賽程與結果</h3>${days.map(dd => `<h4 style="margin:10px 0 4px">第 ${dd} 天${dd === d ? '（今天）' : ''}</h4><div class="scroll"><table class="t"><tbody>${gamesOf(dd).map(gLine).join('')}</tbody></table></div>`).join('')}</div>`;
    return `${A().top(true)}${head(`${tn(T.team)}・電腦強度 ${DIFF[T.diff].n}${done ? '・賽事結束' : `・第 ${Math.min(d, 12)} 天`}`)}${next}${tabs}${sched}
      <div class="row" style="margin:12px 0"><button class="sm" data-act="p12reset">重新開始（放棄這屆）</button></div>`;
  }
  /* ---------- 賽前陣容（2026/12/15）：跟季賽同一個陣容編輯器（拖曳／點選），再選今天的先發投手；看得到體力、休息天數和手感 ---------- */
  function preOpen(g, side) {
    const G = A().G, R = S.pvpSetup(tplJ(), T.Z[g.a], T.Z[g.h], g.seed, [side === 0, side === 1], T.diff); prep(R, g);
    R.L.human = side; G.L = R.L; G.p12pre = { gid: g.id, side, base: R.base, opp: R.s.teams[1 - side].pitcher }; G.p12sp = R.s.teams[side].pitcher; G.lsel = null; G.view = 'p12';
    A().render();
  }
  function vPre() {
    const G = A().G, P = G.p12pre, L = G.L, side = P.side, t = L.teams[side], g = T.games.find(x => x.id === P.gid), SX = A().SX;
    const lu = t.lu || { field: {}, order: [] }, ok = S.lineupOK(L, side), inj = id => L.inj && L.inj[id] > 0;
    const Ps = t.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => (L.pl[a].role === '先發' ? 0 : 1) - (L.pl[b].role === '先發' ? 0 : 1) || L.sta[b] / L.pl[b].mx - L.sta[a] / L.pl[a].mx);
    const lastRole = id => (L.role && L.role[id]) === 'S' ? '上場先發' : (L.role && L.role[id]) === 'R' ? '上場後援' : '還沒出賽';
    const row = id => { const p = L.pl[id], f = L.sta[id] / p.mx, cls = f < 0.5 ? 'tired' : f < 0.75 ? '' : 'up';
      return `<tr class="${G.p12sp === id ? 'sel' : ''}"><td><input type="radio" name="p12sp" data-act="p12sp" data-v="${id}" ${G.p12sp === id ? 'checked' : ''} ${inj(id) ? 'disabled' : ''} aria-label="選 ${esc(p.n)} 先發"></td>
      <td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b>${A().fIcM(id)}${inj(id) ? ' <span class="tired">傷</span>' : ''}<br><span class="mute sm">${esc(p.role)}・${esc(p.ty)}・控 ${p.ctl} 威 ${p.vel}</span></td>
      <td class="num"><span class="${cls}">${SX(L.sta[id])}</span><span class="mute"> / ${SX(p.mx)}</span><div class="bar ${f < 0.3 ? 'sred' : f < 0.5 ? 'syel' : ''}" style="min-width:70px"><u><i style="width:${Math.round(f * 100)}%"></i></u></div></td>
      <td class="num">${L.rest && L.rest[id] != null ? L.rest[id] + ' 天' : '—'}<br><span class="mute sm">${lastRole(id)}</span></td><td class="l sm">${A().fIcM(id, 1)}</td></tr>`; };
    const opp = L.pl[P.opp];
    return `${A().top(true)}${head(`賽前陣容・第 ${g.day} 天 ${STAGE[g.st]}：${tn(g.a)} vs ${tn(g.h)}`)}
      <div class="card notice"><div class="row" style="justify-content:space-between;align-items:center"><div>先發投手：<b>${esc(L.pl[G.p12sp].n)}</b>（體力 ${SX(L.sta[G.p12sp])} / ${SX(L.pl[G.p12sp].mx)}）${opp ? `<br><span class="mute">對手預定先發：${esc(opp.n)}（${esc(opp.ty)}・控 ${opp.ctl} 威 ${opp.vel}）</span>` : ''}</div>
      <div class="row"><button data-act="p12back">回賽程</button><button class="go" data-act="p12go" ${ok ? '' : 'disabled'}>⚾ 確定陣容，開打</button></div></div></div>
      ${A().luEditor(L, side, ok)}
      <div class="card"><h3>先發投手與投手群狀況</h3><p class="mute sm">點左邊選今天的先發。體力是畫面點數（目前 / 上限），低於一半是紅字；先發投完要休息幾天才回得來，後援每天恢復比較多。手感會影響今天的表現。</p>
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
    if (a === 'p12reset') { if (!window.confirm('放棄這屆賽事，重新選隊伍？')) return; T = null; put(KEY, null); put(GKEY, null); return A().render(); }
    if (a === 'p12play') return play(false);
    if (a === 'p12sp') { G.p12sp = v; return A().render(); }
    if (a === 'p12go') return preGo();
    if (a === 'p12back') { G.p12pre = null; G.L = null; G.lsel = null; return A().render(); }
    if (a === 'p12auto') return P12_AUTO ? play(true) : undefined;
    if (a === 'p12next') { endDay(); return A().render(); }
    if (a === 'p12all') { let k = 0; while (T.day <= 12 && k++ < 20) { if (myGame(T.day) && !myGame(T.day).done) simGame(myGame(T.day)); endDay(); } return A().render(); }
  }
  window.YQP12 = { view, act, finish, get T() { return T; }, game: id => T && T.games.find(g => g.id === id), GKEY, tplJ, prep: (R, g) => prep(R, g) };
})();
