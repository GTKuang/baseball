/* 野球司令 介面 */
{
const D = window.YQ_DATA, E = window.YQ;
E.init(D);
const PL = E.PLmap(), ZH = E.POS_ZH, LV = E.LEVELS;
const app = document.getElementById('app');
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stars = n => '★'.repeat(n);
const pct = p => p == null ? '' : Math.round(p * 100) + '%';
const ld = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

const G = {
  view: 'home', s: null, seen: 0, busy: false, cur: null, rolling: false,
  speed: ld('yqm_speed') || 'normal', filter: { kind: 'F', pos: 'all', star: 'all', sort: 'sc' },
  modal: null, sel: null, db: null, user: null, uid: null, admin: false, canWrite: true,
  bugs: null, bugUnsub: null, names: {}, adminData: null, recorded: false, lu: null, toast: '', saved: null
};
window.YQA.Snd.on = ld('yqm_snd') !== false;
const SLOTC = ['ta', 'th', 'tg'], SLOTHEX = ['#e04646', '#3477e0', '#2fbf71'], SLOTHEX2 = ['#b83232', '#2a5fb8', '#23925a'];
const slotOf = (s, t) => { const i = (s.order || [s.away, 1 - s.away]).indexOf(t); return i < 0 ? 0 : i; };
const tcls = (s, t) => SLOTC[slotOf(s, t)];
const slotLabel = (s, t) => s.n === 3 ? ['Top (red)', 'Mid (blue)', 'Bottom (green)'][slotOf(s, t)] : ['Visitors (red)', 'Home (blue)'][slotOf(s, t)];
const halfZh = s => E.halfName(s);
const $M = v => window.YQS.$M(v);
const ordN = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const prog = () => ld('yqm_prog') || { unlocked: 0, won: [] };
const fast = () => G.speed === 'fast';

/* ---------- 共用畫面元件 ---------- */
const FP = { C: [200, 338], '1B': [283, 228], '2B': [247, 168], '3B': [117, 228], SS: [153, 168], LF: [86, 100], CF: [200, 58], RF: [314, 100], P: [200, 238] };
const BASES = [[272, 250], [200, 178], [128, 250]];
const OFP = { LF: 1, CF: 1, RF: 1 };
const shortN = n => { const w = String(n).replace(/\s+(Jr\.|Sr\.|II|III|IV)$/, '').split(' '); return w.length > 1 ? w.slice(1).join(' ') : w[0]; };
/* 投手落點分布：三振、各守位、四壞各佔幾點 */
const ZCOL = { K: '#d9413f', C: '#7c4a2e', '1B': '#a65a32', '2B': '#bd7040', '3B': '#94502c', SS: '#c98250', LF: '#2b7f50', CF: '#38995f', RF: '#246f45', BB: '#3a78cf' };
const ZLAB = { K: 'K', C: 'C', '1B': '1B', '2B': '2B', '3B': '3B', SS: 'SS', LF: 'LF', CF: 'CF', RF: 'RF', BB: 'BB' };
const zW = (tb, k) => tb[k] ? tb[k][1] - tb[k][0] + 1 : 0;
const zInf = tb => ['C', '1B', '2B', '3B', 'SS'].reduce((a, k) => a + zW(tb, k), 0), zOf = tb => ['LF', 'CF', 'RF'].reduce((a, k) => a + zW(tb, k), 0);
function zoneStrip(tb) {
  return `<div class="zstrip" role="img" aria-label="Zone chart">${Object.keys(ZCOL).map(k => { const w = zW(tb, k); return w > 0 ? `<span style="flex:${w};background:${ZCOL[k]}" title="${ZLAB[k]} ${tb[k][0]}–${tb[k][1]}">${w >= 9 ? `${ZLAB[k]}<b>${w}</b>` : w >= 4 ? `<b>${w}</b>` : ''}</span>` : ''; }).join('')}</div>`;
}
function fieldSVG(o) {
  o = o || {};
  if (o.runners) o.runners = o.runners.map(n => n && shortN(n));
  if (o.fielders) o.fielders = Object.fromEntries(Object.entries(o.fielders).map(([k, v]) => [k, v && shortN(v)]));
  const runners = (o.runners || []).map((n, i) => n ? `<g><circle cx="${BASES[i][0]}" cy="${BASES[i][1] - 14}" r="9" fill="${o.runColor || '#ef5350'}" stroke="#fff" stroke-width="2"/><text x="${BASES[i][0]}" y="${BASES[i][1] - 30}" text-anchor="middle" font-size="15" font-weight="700" fill="#fffdf6">${esc(n)}</text></g>` : '').join('');
  const al = o.align || {}, dy = p => (OFP[p] ? (al.of === 'in' ? 24 : al.of === 'back' ? -16 : 0) : (al.inf && ['1B', '2B', '3B', 'SS'].includes(p) ? 12 : 0));
  const fl = o.fielders ? Object.entries(o.fielders).map(([p, n]) => `<g opacity=".95"><circle cx="${FP[p][0]}" cy="${FP[p][1] + dy(p)}" r="6" fill="${o.fieldColor || '#0b2a1b'}" stroke="#f3efe3" stroke-width="1.5"/><text x="${FP[p][0]}" y="${FP[p][1] + 18 + dy(p)}" text-anchor="middle" font-size="12" fill="#d9e6dc">${esc(n)}</text></g>`).join('') : '';
  let ball = o.ballSvg || '';
  if (!ball && o.ball && FP[o.ball.pos]) {
    const [x, y] = FP[o.ball.pos], c = o.ball.out ? '#ef5350' : '#f2d06b';
    ball = `<g><circle cx="${x}" cy="${y - 4}" r="18" fill="none" stroke="${c}" stroke-width="3" opacity=".9"/><circle cx="${x}" cy="${y - 4}" r="5" fill="#fff"/></g>`;
  }
  return `<svg viewBox="0 0 400 360" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Baseball field">
  <defs><radialGradient id="gr" cx="50%" cy="85%" r="85%"><stop offset="0" stop-color="#2a7a50"/><stop offset="1" stop-color="#14482f"/></radialGradient>
  <linearGradient id="cl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d27a4a"/><stop offset="1" stop-color="#b45b30"/></linearGradient></defs>
  <path d="M200 345 L-10 135 Q200 -70 410 135 Z" fill="url(#gr)"/>
  <path d="M200 345 L-10 135 Q200 -70 410 135 Z" fill="none" stroke="#0f3b26" stroke-width="6"/>
  ${[1, 2, 3, 4].map(i => `<path d="M${200 - i * 50} ${345 - i * 50} Q200 ${190 - i * 60} ${200 + i * 50} ${345 - i * 50}" fill="none" stroke="#ffffff" stroke-opacity=".05" stroke-width="22"/>`).join('')}
  <path d="M200 330 L290 240 Q200 120 110 240 Z" fill="url(#cl)"/>
  <path d="M200 310 L272 250 L200 178 L128 250 Z" fill="#2a7a50"/>
  <path d="M200 345 L-10 135 M200 345 L410 135" stroke="#fffdf6" stroke-width="2" opacity=".85"/>
  <circle cx="200" cy="244" r="13" fill="url(#cl)"/>
  ${BASES.map(([x, y]) => `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" transform="rotate(45 ${x} ${y})" fill="#fffdf6"/>`).join('')}
  <path d="M193 318 h14 v6 l-7 7 l-7 -7 z" fill="#fffdf6"/>
  ${fl}${ball}${runners}
  </svg>`;
}
function lineScore(s) {
  const n = Math.max(9, s.inning), cols = [...Array(n).keys()];
  const hits = t => Object.values(s.box.bat[t]).reduce((a, x) => a + x.h, 0);
  const row = t => {
    const bat = s.phase === 'play' && E.offT(s) === t;
    return `<tr class="${bat ? 'bat' : ''} ${tcls(s, t)}"><td>${esc(s.names[t])}</td>${cols.map(i => `<td>${s.line[t][i] == null ? '' : s.line[t][i]}</td>`).join('')}<td class="tot">${s.score[t]}</td><td>${hits(t)}</td></tr>`;
  };
  return `<div class="board"><table><thead><tr><th></th>${cols.map(i => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th></tr></thead><tbody>${s.order.map(row).join('')}</tbody></table></div>`;
}
function top(back, slim) {
  return `<div class="top${slim ? ' slim' : ''}"><div class="brand">Dice Skipper<small>2026 MLB Edition</small></div><div class="row"><button class="ghost" data-act="bug" aria-label="Report a problem">🐞 Report</button>${back ? `<button class="ghost" data-act="home">Home</button>` : ''}</div></div>`;
}
function playerStats(p) {
  if (p.kind === 'P') return `Stamina ${p.sta} · Control ${p.ctl} · Stuff ${p.vel}`;
  return `Contact ${p.sk} · Power ${p.pw} · Speed ${p.sp} · Arm ${p.ar}`;
}

/* 球員列：不用左右滑，窄螢幕自動換行 */
function statChips(p, sta) {
  const c = (k, v) => `<span><i>${k}</i>${v}</span>`;
  if (p.kind === 'P') return c('STA', sta != null ? sta : p.sta) + c('CTL', p.ctl) + c('STF', p.vel) + c('K', '1–' + p.tb.K[1]) + c('BB', p.tb.BB[0] + '–100') + c('IF', zInf(p.tb)) + c('OF', zOf(p.tb));
  return c('CON', p.sk) + c('POW', p.pw) + c('SPD', p.sp) + c('ARM', p.ar) + c('RNG', p.hi - p.lo);
}
/* 守備範圍：版面窄的地方只顯示「上限 − 下限」的大小，點球員名字看完整數據 */
function rngW(p, pos) { const [lo, hi] = E.fieldRange(p, pos); return hi - lo; }
function pFind(id) { return (G.L && G.L.pl && G.L.pl[id]) || PL[id]; }
function pinfoModal(m) {
  const p = pFind(m.id); if (!p) return '';
  const row = (k, v) => `<tr><td class="l">${k}</td><td class="num">${v}</td></tr>`;
  let body = '';
  if (p.kind === 'P') {
    const Z = ['K', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'BB'];
    body = `<table class="t">${row('Stamina', p.sta)}${row('Control', p.ctl)}${row('Stuff', p.vel)}</table>
    <h3>Contact zones</h3><table class="t"><thead><tr><th class="l">Zone</th><th>Points</th><th>Size</th></tr></thead><tbody>${Z.filter(k => p.tb[k]).map(k => { const [a, b] = p.tb[k]; return `<tr><td class="l">${k === 'K' ? 'Strikeout' : k === 'BB' ? 'Walk' : ZH[k]}</td><td class="num">${a}–${b}</td><td class="num">${Math.max(0, b - a + 1)}</td></tr>`; }).join('')}</tbody></table>`;
  } else {
    body = `<table class="t">${row('Contact', p.sk)}${row('Power', p.pw)}${row('Speed', p.sp)}${row('Arm', p.ar)}</table>
    <h3>Range at each position</h3><table class="t"><thead><tr><th class="l">Position</th><th>Lower–upper</th><th>Size</th></tr></thead><tbody>${E.POS.map(k => { const [lo, hi] = E.fieldRange(p, k), own = p.pos.includes(k); return `<tr class="${own ? '' : 'mute'}"><td class="l">${ZH[k]}${own ? '' : ' ' + '(unfamiliar)'}</td><td class="num">${lo}–${hi}</td><td class="num"><b>${hi - lo}</b></td></tr>`; }).join('')}</tbody></table>
    <p class="mute">Size = upper − lower; bigger is better. Grey rows are unfamiliar positions, already reduced.</p>`;
  }
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card pinfo"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(p.n)}</h2><button class="go" data-act="pclose">Close</button></div>
  <p class="mute">${esc(p.tm || '')}${p.kind === 'P' ? '' : '・' + p.pos.join('/')}</p>${body}</div></div>`;
}
function prow(p, o) {
  const meta = p.kind === 'P' ? `${esc(p.tm)} · ${p.th === 'L' ? 'LHP' : 'RHP'} · ${esc(p.role)} · ${esc(p.ty)}` : `${esc(p.tm)} · Bats ${p.b === 'L' ? 'L' : p.b === 'S' ? 'S' : 'R'} · ${p.pos.join('/')}`;
  return `<div class="prow${o.wide ? ' wide' : ''}"><div class="nm"><span class="stars">${stars(p.st)}</span> <b class="pn" data-act="pinfo" data-v="${p.id}">${esc(p.n)}</b> <span class="mute">${meta}${o.tag || ''}</span></div>
  <div class="st">${statChips(p, o.sta)}</div>${o.ex ? `<div class="ex">${o.ex}</div>` : ''}
  <div class="sd">${o.price ? `<span class="pr">${o.price}</span>` : ''}${o.btn ? `<span class="bt">${o.btn}</span>` : ''}</div></div>`;
}

/* ---------- 首頁、關卡、規則 ---------- */
function vHome() {
  const g = prog(), saved = G.saved;
  let moved = false; try { moved = !/github\.io$/.test(window.location.hostname); } catch (e) { }   // 舊網站（Claude 上）顯示搬家通知
  return `${top(false)}${moved ? `<div class="card movebox"><h2>📢 Dice Skipper has moved!</h2>
  <p>New address: <a href="https://gtkuang.github.io/baseball/mlb/" target="_blank" rel="noopener"><b>https://gtkuang.github.io/baseball/mlb/</b></a></p>
  <p>This page will <b>no longer be updated</b>; new features and fixes go to the new site only. The new site can be added to your home screen and works offline.</p>
  <p class="tired">Note: your progress doesn't move over automatically, so the new site starts fresh. To keep your season or progress, first use Back up saves → Copy save code here, then paste it under Back up saves on the new site.</p>
  <div class="row"><a class="btn go" href="https://gtkuang.github.io/baseball/mlb/" target="_blank" rel="noopener">Go to the new site</a><button data-act="backup">Back up my progress first</button></div></div>` : ''}<div class="hero"><div>
  <h1>Roll two dice,<br>play an MLB all-star game</h1>
  <p class="mute">Draft your team from 500 players of the 2026 MLB season. The first die decides where the ball goes; the second decides whether the fielder gets it.</p>
  <div class="menu">
    ${saved ? `<button class="go" data-act="resume">Resume last game<span>${esc(saved.names[0])} vs ${esc(saved.names[1])}</span></button>` : ''}
    <button class="${saved ? '' : 'go'}" data-act="levels">Challenge<span>Five rounds against the computer, unlocked through round ${Math.min(5, g.unlocked + 1)}</span></button>
    <button data-act="setup-pvp">Two players<span>Take turns on the same device</span></button>
    <button data-act="season">Season<span>${G.L ? `Continue: ${esc(G.L.teams[0].name)} · Season ${G.L.year}${G.L.phase === 'regular' ? `, day ${G.L.day + 1}` : ''}` : 'Six-team draft and a full season: payroll, gate revenue, training, playoffs'}</span></button>
    <button data-act="setup-three">Three-way<span>Three teams at once: one player vs two computers, or two players vs one</span></button>
    <button data-act="rules">Rules<span>How the dice, baserunning and draft work</span></button>
    <button data-act="backup">Back up saves<span>Export or import your progress to play on another computer</span></button>
    <button data-act="bug">Report a problem<span>Found a bug or have an idea? Email us</span></button>
    ${G.admin ? `<button data-act="admin">Admin<span>Game stats, visitors, messages</span></button>` : ''}
  </div></div>
  <div class="field">${fieldSVG({ runners: ['Witt Jr.', null, 'Carroll'], fielders: { C: 'Raleigh', '1B': 'Alonso', '2B': 'Turang', SS: 'De La Cruz', '3B': 'Caminero', LF: 'Soto', CF: 'Crow-Armstrong', RF: 'Tatis Jr.', P: 'Skenes' }, ball: { pos: 'RF', out: false } })}
  <div class="sit">Bot 7 · <span class="outs">Outs<i class="on"></i><i></i></span></div></div></div>
  ${updatesCard()}`;
}
const UPDATES = [
  ['2026/12/02', 'Draft money now carries over: whatever you don\'t spend is added to your next draft (opening draft leftovers too). Spend $6 before the 3rd and you have $10 + $4 = $14 before the 5th'],
  ['2026/12/01', 'When one of your fielders gets hurt on a diving play, you now pick his replacement from the bench (each option shows his range at that position and his hitting); computer teams still pick automatically'],
  ['2026/12/01', 'After a successful challenge the corrected call is shown right away instead of rolling the dice again, and the log marks it "overturned" so the original numbers don\'t look wrong'],
  ['2026/12/01', 'New season-mode batting option, Grind it out: Contact −10 and Power −10, but the pitcher burns 2 extra stamina. In the game it counts as 3 batters faced; season stamina drops 3 for a starter and 4 for a reliever. Not available against position players pitching. The computer uses it when your pitcher is running low'],
  ['2026/12/01', 'Pitcher cards now show a stamina bar with the batters he has left: yellow under 50%, red under 30%'],
  ['2026/12/01', 'Clearer wording: hit results and zones now spell out the fielder ("Single past the second baseman", "Hit to the shortstop") so a single past the 2B no longer reads like a double'],
  ['2026/12/01', 'Replay challenges are now only allowed when the duel was within 10 points: 80 vs 60 can\'t be challenged, 80 vs 75 can. The re-roll still ignores speed and arm, and the original winner adds his margin (+5 in that example)'],
  ['2026/12/01', 'Fielding range is easier to read: player lists, the mini field and lineup tables now show just the range size (upper − lower), bigger is better. Tap a player\'s name for full stats, including the lower and upper limits at every position'],
  ['2026/12/01', 'Fix: balls hit to the catcher zone are now singles at most (a second roll of 100+ used to make them doubles down the line)'],
  ['2026/12/01', 'Replay challenge buttons rearranged: "No challenge, play on" is now on the left where the bat button usually is, and the challenge buttons moved to the right so a quick double tap won\'t challenge by mistake'],
  ['2026/12/01', 'Season pitching decisions now follow the official scoring rules: the win goes to the pitcher of record when his team takes the lead for good (a starter needs 5 innings, otherwise the most-used reliever gets it), the loss to the pitcher who gave up the go-ahead lead; saves require entering in a save situation and finishing the game (lead of 3 or less and 1+ inning, tying run on base, at bat or on deck, or 3+ innings); holds are now tracked. New Saves and Holds leaderboards'],
  ['2026/12/01', 'Fix: when the third out comes on a close play, the replay challenge is offered before the inning changes (it used to ask after the switch)'],
  ['2026/12/01', 'Season diving plays: after an outfield diving catch the fielder is on the ground, so the runner on third scores on the sac fly without a duel'],
  ['2026/12/01', 'New in season mode: diving plays. When an infield ball goes up to 5 past the fielder\'s range, or an outfield ball lands up to 5 short of or past it, the defense can dive. Both sides roll; the hitter adds 10 for every point past the range and is safe with the higher roll. A missed outfield dive turns a double into a triple. The fielder then rolls for injury: 1–70 fine, 71–90 leaves the game, 91–95 also misses 1 game, 96–99 misses 2, 100 misses 3'],
  ['2026/12/01', 'Double plays: left-handed batters get +5 on the race to first, since they start a step closer (switch hitters count as lefties against right-handed pitchers)'],
  ['2026/12/01', 'Season draft: My roster now shows a 🔔 tip with your remaining payroll room divided by the minimum number of players you still need, so you can see the average you can spend per player'],
  ['2026/11/30', 'Double plays are now two duels: first the throw to second against the runner from first (+70 arm when the second baseman or shortstop fields it, +50 for the corners), then the relay to first against the batter (+20). Double plays happen about 65–70% of the time, and once in a while the throw to second is late for a fielder\'s choice'],
  ['2026/11/30', 'New: replay challenges. After any baserunning duel, the side that lost the call can challenge, twice per game, and a successful challenge isn\'t used up. Both teams re-roll one die with no speed or arm; the original winner adds his winning margin, and a higher roll by the challenger overturns the call'],
  ['2026/11/30', 'Ground balls with a runner on third: the offense now decides whether he breaks for home (with the bases loaded he must). If the defense throws home, the fielder loses 1 arm for each point die 2 is from 50 (slow rollers and balls to the side take longer)'],
  ['2026/11/30', 'Tagging from second to third now depends on fly depth too, with baselines of 60 in left, 50 in center and 40 in right: +2 arm per point of die 2 below the baseline, −2 per point above (replaces shallow-fly +30 and left field +10)'],
  ['2026/11/30', 'Sac flies now depend on how deep the fly is: each point die 2 is below 50 gives the outfielder +2 arm, each point above gives −2. Shallow flies rarely score, deep ones almost always do (replaces the old shallow-fly +30)'],
  ['2026/11/30', 'Intentional walks no longer cost the pitcher stamina, in the game or in season stamina (the walk still counts in his line)'],
  ['2026/11/30', 'Cleaner game screen: the batter and pitcher cards show just names and core ratings (no stars); the full lineup (current batter, on deck, today\'s line) and pitcher details moved below'],
  ['2026/11/30', 'Pitcher cards now show a zone chart: how many points go to strikeouts, each fielder and walks, plus infield and outfield totals; draft lists and the pitching-change list show infield and outfield points too'],
  ['2026/11/30', 'MLB Edition launched: 300 position players and 200 pitchers from the 2026 MLB season; Challenge mode, two-player, three-way and Season mode'],
];
function updatesCard() {
  const row = u => `<li><span class="mute num">${u[0]}</span> ${esc(u[1])}</li>`;
  return `<div class="card upd"><div class="row" style="justify-content:space-between"><h3 style="margin:0">What's new</h3><span class="mute">Last update: ${UPDATES[0][0]}</span></div>
  <ul>${UPDATES.slice(0, 3).map(row).join('')}</ul>
  <details><summary>See all ${UPDATES.length} updates</summary><ul>${UPDATES.slice(3).map(row).join('')}</ul></details></div>`;
}
function vLevels() {
  const g = prog();
  return `${top(true)}<h2>Challenge</h2><p class="mute">In each round the computer gets a different draft budget. Win to unlock the next round.</p>
  <div class="levels">${LV.map((l, i) => {
    const open = i <= g.unlocked, done = g.won && g.won[i];
    const diff = l.off < 0 ? `Computer gets $${-l.off} less` : l.off === 0 ? 'Equal budgets' : `Computer gets $${l.off} more`;
    return `<button class="card lv ${done ? 'done' : ''}" data-act="${open ? 'setup-cpu' : ''}" data-v="${i}" ${open ? '' : 'disabled'}><span class="mute">Round ${i + 1}</span><b>${l.name}</b><span>${diff}</span><span class="mute">${done ? 'Cleared' : open ? 'Open' : 'Locked'}</span></button>`;
  }).join('')}</div>`;
}
function vSetup() {
  if (G.setup.mode === 'three') {
    const two = G.setup.humans === 2;
    return `${top(true)}<div class="card" style="max-width:560px"><h2>Three-way</h2>
    <form id="setupForm"><div class="acts" style="margin-bottom:12px"><button type="button" class="${two ? '' : 'go'}" data-act="three-h" data-v="1">1 player vs 2 computers</button><button type="button" class="${two ? 'go' : ''}" data-act="three-h" data-v="2">2 players vs 1 computer</button></div>
    <p><label for="n0">Player 1 team</label><br><input id="n0" maxlength="14" value="${esc(ld('yqm_name') || 'My Team')}"></p>
    ${two ? `<p><label for="n1">Player 2 team</label><br><input id="n1" maxlength="14" value="Challengers"></p>` : ''}
    <p class="mute">Each team rolls a die; the highest roll picks its batting slot (Top, Mid, Bottom). The draft snakes: Top picks first at the opening draft, and the first pick rotates at each later draft. Every inning has three halves (Top, Mid, Bottom); each team bats once and fields once, facing the other two teams in turn. Highest score after 9 innings wins. All three teams get the same budget.</p>
    <button class="go" type="submit">Start</button></form></div>`;
  }
  const cpu = G.setup.mode === 'cpu';
  return `${top(true)}<div class="card" style="max-width:560px"><h2>${cpu ? `Round ${G.setup.level + 1}: ${LV[G.setup.level].name}` : 'Two players'}</h2>
  <form id="setupForm"><p><label for="n0">${cpu ? 'Your team name' : 'Player 1 team'}</label><br><input id="n0" maxlength="14" value="${esc(ld('yqm_name') || 'My Team')}"></p>
  ${cpu ? '' : `<p><label for="n1">Player 2 team</label><br><input id="n1" maxlength="14" value="Challengers"></p>`}
  <p class="mute">Each side rolls a die at the start; the higher roll chooses to bat first or last. The visiting team picks first in every draft.</p>
  <button class="go" type="submit">Start</button></form></div>`;
}
function vRules() {
  return `${top(true)}<div class="card"><h2>Rules</h2>
  <h3>Hitting: two 100-sided dice</h3>
  <p>Die 1 = roll − pitcher Control + batter Contact, read against the pitcher's chart: the strikeout zone (or ≤ 0) is a strikeout, the walk zone is a walk, anything else goes to a fielder's zone. Over 100 goes straight to the outfield (random left, center or right) and the excess is added to die 2.</p>
  <p>Die 2 = roll − pitcher Stuff + batter Power, read against that fielder's range: inside the range is an out (groundout or flyout); below the range is an infield single or bloop single; above the range is a single through the infield (to the catcher's zone: a single down the line the catcher can't reach) or a double over the outfielder's head; 100 or more is a double on the infield (still a single in the catcher zone) and a home run in the outfield; 0 or less is an overpowered foul out or popup.</p>
  <h3>Pitcher fatigue</h3><p>Past his stamina, the first batter costs 10 Control and 10 Stuff, the second 20, and so on, down to a floor of −10.</p>
  <h3>Baserunning duels</h3><p>Runner's roll + Speed against the fielder's roll + Arm; higher wins, ties go to the defense. Catcher +10 on steals of third; runner +20 when the bunt throw goes to a base without a force; on a sac fly the outfielder's arm adjusts to the depth of the fly: +2 for each point die 2 is below 50 and −2 for each point above (deeper flies are easier to score on); a tag from second to third also uses fly depth, with baselines of 60 in left, 50 in center and 40 in right: +2 arm per point below the baseline, −2 per point above, and no runner bonus; runner on second trying to score on a single +20 (+30 with two outs); other runners taking an extra base on a hit +10 with two outs; runner tagging from third on a sac fly +20.</p>
  <h3>Tactics</h3><p>Steal second, steal third, double steal with runners on first and third (the defense chooses to throw to second or home), sacrifice bunt, squeeze, drag bunt, sac fly, the lead runner taking an extra base on a hit; turn a double play on a grounder with a runner on first (first the throw to second against the runner, +70 arm for the second baseman or shortstop and +50 for the corners, a late throw meaning everyone is safe; then the relay to first against the batter, +20, with left-handed batters +5 because they start closer to first); with a runner on third, the offense chooses whether he breaks for home (forced with the bases loaded); if the defense throws home, the fielder loses 1 arm for each point die 2 is from 50.</p>
  <h3>Season mode</h3><p>Six teams snake-draft from the same pool of 300 position players and 200 pitchers. Each roster holds up to 15 position players and 10 pitchers, with a monthly payroll cap of $70M in season one, rising $5M per year. You start with $100M in cash and pay a quarter of the monthly payroll every 4 days; if cash goes negative, it's game over. Each game earns gate revenue from your own team's hits, extra-base hits, home runs, leadoff homers, runs, strikeouts, double plays, 1-2-3 innings, steals and quality starts (6+ innings, 3 or fewer runs), plus special bonuses: walk-off $0.5M, grand slam $0.4M, 3-hit game $0.1M per player, two-homer game $0.3M, complete game $0.4M, shutout $0.8M, save $0.2M, caught stealing $0.1M each, comeback from 4+ down $0.5M, extra-inning win $0.3M. Season awards pay the player's club: MVP and Cy Young $3M each, stat titles $1M each, All-League and Gold Gloves $0.5M each, Rookie of the Year $1M. Base gate is $1.7M at home and $1.2M on the road; winning or losing doesn't change revenue. A season is 120 games, all three-game series, split into two halves of 60. The two half-season winners plus the best remaining full-season record make the playoffs: the half winner with the better full-season record goes straight to the World Series (best of seven); the other two play a best-of-five playoff series, with the half winner starting up 1-0. If one team wins both halves, the second and third best full-season records play the playoff series. Pitcher stamina: starters lose 1 per batter faced and relievers 2; a day off restores 10. Once in-game stamina runs out, the fatigue rule applies (−10 per batter). When down by 6 or more, you can send a position player to pitch: Control and Stuff −8, unlimited stamina, no season stamina used. Grind it out: before an at-bat you can choose to grind, Contact −10 and Power −10 for that at-bat, but the pitcher uses 2 extra stamina (it counts as 3 batters faced in the game; season stamina drops 3 for a starter and 4 for a reliever). Diving plays: when an infield ball goes up to 5 past the fielder's range, or an outfield ball lands up to 5 short of or past it, the defense may dive. Both sides roll; the hitter adds 10 for every point past the range and is safe with the higher roll (ties go to the fielder). After an infield dive the throw to first is a duel against the batter's speed; an outfield diving catch lets the runner on third score without a duel, and a missed outfield dive turns a double into a triple. The fielder then rolls for injury: 1–70 fine, 71–90 leaves the game, 91–95 also misses the next game, 96–99 misses 2 games, 100 misses 3. Every week each player's training item is rolled and may go up or down. Offseason raises: players you don't raise won't improve next season, +5% is normal, +10% improves the odds of growth.</p>
  <h3>Replay challenges</h3><p>After any baserunning duel (steals, throws home, tag plays, the batter racing a double play and so on), if the two totals were within 10 points, the side that lost the call can challenge, twice per team per game; a successful challenge isn't used up. Both teams re-roll one die with no speed or arm, and the original winner adds his winning margin (50 vs 70 means +20 for the winner). If the challenger rolls higher, the call is overturned; a tie means the call stands.</p>
  <h3>Power swing</h3><p>Before the at-bat you can choose a power swing: Contact −15 and Power +10 for that at-bat. More strikeouts and fewer walks, but more extra-base hits when you make contact. A good gamble with two outs and nobody on, or when you're behind and need the long ball.</p>
  <h3>Bunting</h3><p>The ball goes at random to the first baseman, third baseman or catcher, and one die is rolled (no ratings apply). <b>Sacrifice / squeeze</b>: inside that fielder's range, the defense can take the out at first or throw to second, third or home to duel the lead runner (runner +20 without a force); outside the range the bunt works: the batter is out and every runner moves up. <b>Drag bunt</b> (bases empty): the batter's Speed duels the fielder's Arm for first, and winning is an infield hit; inside the range means the fielder got to it quickly, Arm +30.</p>
  <h3>Draft</h3><p>Opening draft: $15, 1–2 stars only, and you need 9 position players and 3 pitchers. Before the 3rd inning you get $10 and can take up to 4 stars; before the 5th, 7th, 9th... $10 with up to 5 stars. Money you don't spend carries over to the next draft (leftovers from the opening draft too), so you can save up for a big star later. Stars are the price, and money doesn't carry over. The draft snakes, with the visitors picking first.</p>
  <h3>Changing positions</h3><p>An outfielder moving to an unfamiliar outfield spot, or an infielder to an unfamiliar infield spot: low end +10, high end −10. Infield to outfield (or back), or catcher to any other spot (or back): both ends −20. A range always keeps at least 40 points.</p>
  <h3>Mercy rule</h3><p>Up by 10 after 4 innings, by 8 after 5, or by 6 after 7, and the game is over. If the home team reaches that margin in the bottom half, the game ends right away. (Season games always go nine.)</p>
  <h3>Three-way</h3><p>Each team rolls to pick a batting slot (Top, Mid, Bottom). The draft snakes and the first pick rotates: Top → Mid → Bottom at the opening draft, Mid → Bottom → Top before the 3rd, Bottom → Top → Mid before the 5th, and so on. Every inning has three halves. Odd innings: Top bats vs Mid, Mid bats vs Bottom, Bottom bats vs Top; even innings reverse it, so each team bats once and fields once per inning, facing the other two in turn. Highest score after 9 wins; if first place is tied, only the tied teams play extra innings. The mercy rule uses the lead of first place over second. All three teams get the same budget.</p>
  <h3>Extra innings</h3><p>From the 10th inning on, each half starts with the previous inning's last batter on second, until there's a winner.</p></div>`;
}

/* ---------- 擲骰決定先後攻 ---------- */
function vCoin() {
  const s = G.s, c = s.coin, P = s.pending, w = P ? P.team : c.winner, hum = s.human[w];
  const SL = s.n === 3 ? ['Top (bats first, picks first at the opening draft)', 'Mid', 'Bottom (bats last)'] : ['Visitors (pick first in the draft)', 'Home (last licks)'];
  const taken = (c.slots || []).map((t, i) => t == null ? '' : `<div>${SL[i].split(' (')[0]}: <b>${esc(s.names[t])}</b></div>`).join('');
  return `${top(true)}<div class="card" style="max-width:680px"><h2>Roll for ${s.n === 3 ? 'batting order' : 'home and away'}</h2>
  <div class="row" style="gap:24px;margin:10px 0 16px">${E.TEAMS(s).map(t => `<div><div class="mute">${esc(s.names[t])}</div><span class="die ${t === c.rank[0] ? '' : 'r'}">${c.rolls[t]}</span></div>`).join('')}</div>
  ${taken ? `<div style="margin-bottom:10px">${taken}</div>` : ''}
  <p><b>${esc(s.names[w])}</b> choose${s.n === 3 ? ' a batting slot' : ' to bat first or last'}. ${s.n === 3 ? 'The draft snakes: Top picks first at the opening draft, then the first pick rotates.' : 'The visitors pick first in every draft.'}</p>
  ${P && hum ? `<div class="acts">${P.free.map(i => `<button class="${i === 0 ? 'go' : ''}" data-act="coin" data-v="${i}">${SL[i]}</button>`).join('')}</div>` : `<p class="mute">The computer is deciding…</p>`}</div>`;
}

/* ---------- 選秀 ---------- */
function poolRows(s) {
  const d = s.draft, f = G.filter, t = s.pending && s.pending.type === 'draft' ? s.pending.team : 0;
  let ids = (d.offer || s.pool).filter(id => s.pool.includes(id) && PL[id].kind === f.kind && PL[id].st <= d.maxStar);
  if (f.pos !== 'all') ids = ids.filter(id => f.kind === 'F' ? PL[id].pos.includes(f.pos) : PL[id].ty === f.pos);
  if (f.star !== 'all') ids = ids.filter(id => PL[id].st === +f.star);
  const key = { sc: p => -p.sc, sk: p => -p.sk, pw: p => -p.pw, sp: p => -p.sp, ar: p => -p.ar, rng: p => -(p.hi - p.lo), st: p => -p.st, ctl: p => -p.ctl, vel: p => -p.vel, sta: p => -p.sta }[f.sort] || (p => -p.sc);
  ids.sort((a, b) => key(PL[a]) - key(PL[b]));
  const can = s.human[t] && s.pending && s.pending.type === 'draft';
  return `<div class="plist">${ids.map(id => { const p = PL[id], ok = can && E.validPick(s, t, id); return prow(p, { price: `$${p.st}`, btn: ok ? `<button class="go" data-act="pick" data-v="${id}">Pick</button>` : '' }); }).join('') || '<p class="mute" style="padding:10px">No players match</p>'}</div>`;
}
function midRoster(s, t) {   // 換局選秀：列出這隊所有還能上場的人
  const T = s.teams[t], fs = (k, v) => `<span><i>${k}</i>${v}</span>`;
  const line = (lab, id, stats) => { const p = PL[id]; return `<div class="mrow"><b class="ml">${lab}</b><span class="mn"><span class="stars">${stars(p.st)}</span> ${esc(p.n)} <span class="mute">${p.kind === 'P' ? esc(p.ty) : p.pos.join('/')}</span></span><span class="ms">${stats}</span></div>`; };
  const bat = id => fs('CON', PL[id].sk) + fs('POW', PL[id].pw) + fs('SPD', PL[id].sp);
  const pit = (id, left) => fs('STA', left) + fs('CTL', PL[id].ctl) + fs('STF', PL[id].vel);
  const field = E.SLOTS.filter(k => T.field[k]).map(k => line(ZH[k], T.field[k], bat(T.field[k]))).join('');
  const bench = T.bench.filter(id => PL[id].kind === 'F').map(id => line('Bench', id, bat(id))).join('');
  const cur = T.pitcher ? line('Pitching', T.pitcher, pit(T.pitcher, `${Math.max(0, PL[T.pitcher].sta - T.bf)}/${PL[T.pitcher].sta}`)) : '';
  const pen = T.pen.map(id => line('Bullpen', id, pit(id, PL[id].sta))).join('');
  const SP = { C: [50, 90], '1B': [76, 60], '2B': [63, 42], '3B': [24, 60], SS: [37, 42], LF: [18, 22], CF: [50, 10], RF: [82, 22] };
  const dia = `<div class="subfield mini">${fieldSVG({})}${E.POS.filter(k => T.field[k]).map(k => { const id = T.field[k], p = PL[id], [lo, hi] = E.fieldRange(p, k), warn = !p.pos.includes(k);
    return `<div class="chip f" style="left:${SP[k][0]}%;top:${SP[k][1]}%"><b>${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${hi - lo}</span></div>`; }).join('')}</div>`;
  return `${dia}<div class="mlist"><div class="mh">Position players</div>${field}${bench || ''}<div class="mh">Pitchers</div>${cur}${pen || '<div class="mute" style="padding:2px 0">Bullpen is empty</div>'}</div>`;
}
function rosterBox(s, t) {
  const T = s.teams[t], d = s.draft;
  const list = d.kind === 'open' ? T.picks : d.log.filter(x => x.t === t).map(x => x.id);
  return `<div class="card ${tcls(s, t)}"><div class="row" style="justify-content:space-between"><h3>${esc(s.names[t])}<span class="mute" style="font-size:13px;font-weight:500"> · ${slotLabel(s, t)}</span></h3><span class="money">$${T.money}</span></div>
  ${d.kind === 'open' ? budgetLine(s, t) : `<p class="mute">${d.done[t] ? 'Done drafting' : 'Drafting'}</p>`}
  ${d.kind === 'open' ? `<div>${list.length ? list.map(id => `<div><span class="stars">${stars(PL[id].st)}</span> ${esc(PL[id].n)} <span class="mute">${PL[id].kind === 'P' ? esc(PL[id].ty) : PL[id].pos.join('/')}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div>` : list.length ? `<p class="mute">Picked this round: ${list.map(id => esc(PL[id].n)).join(', ')}</p>` : ''}
  ${d.kind === 'open' ? coverage(s, t) : midRoster(s, t)}</div>`;
}
function budgetLine(s, t) {
  const d = s.draft, T = s.teams[t], left = d.needB[t] + d.needP[t];
  if (!left) return `<p class="mute">All 12 spots filled</p>`;
  const up = T.money - left;
  return `<p>Still need <b>${left}</b> (${d.needB[t]} position players, ${d.needP[t]} pitchers)<br><span class="${up <= 0 ? 'tired' : 'mute'}">${up <= 0 ? 'Only enough money left for 1-star players' : `Enough money left for up to ${up} 2-star players`}</span></p>`;
}
function scarcity(s) {
  const d = s.draft; if (!d.offer) return '';
  const left = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'F');
  const rows = E.POS.map(p => {
    const c = left.filter(id => PL[id].pos.includes(p));
    const cls = c.length === 0 ? 'tired' : c.length === 1 ? 'tired' : '';
    return `<div class="hbar" style="grid-template-columns:5.5em minmax(0,1fr)"><span class="${cls}">${ZH[p]} ${c.length}</span><span class="mute" style="font-size:13px">${c.length ? c.map(id => `${esc(PL[id].n)}${PL[id].st === 2 ? '★★' : ''}`).join(', ') : 'Nobody left; someone will have to play out of position (range penalty)'}</span></div>`;
  }).join('');
  const pl = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'P').length;
  return `<div class="card"><h3>Who's left at each position</h3><p class="mute" style="font-size:14px">Opening pool this game: ${(d.offerSize || E.OFFER).F2 + (d.offerSize || E.OFFER).F1} position players and ${(d.offerSize || E.OFFER).P2 + (d.offerSize || E.OFFER).P1} pitchers. Red means one or none left. ${pl} pitchers left.</p>${rows}</div>`;
}
function coverage(s, t) {
  const have = s.teams[t].bench.map(id => PL[id]);
  const miss = E.POS.filter(p => !have.some(x => x.pos.includes(p)));
  return miss.length ? `<p class="mute" style="margin-top:8px">Nobody yet at: ${miss.map(p => ZH[p]).join(', ')}</p>` : '';
}
function vDraft() {
  const s = G.s, d = s.draft, f = G.filter, P = s.pending;
  const turn = P && P.type === 'draft' ? P.team : null;
  const hum = turn != null && s.human[turn];
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all', 'K King', 'Power', 'Wild Fire', 'Control', 'Finesse', 'Sinkerball', 'Groundball', 'Flyball', 'Average'];
  const me = turn != null && hum ? turn : (s.human[0] ? 0 : 1), MT = s.teams[me];
  const dstat = `<div class="dstat ${turn == null ? '' : tcls(s, turn)}"><b>${turn == null ? '' : hum ? `${esc(s.names[turn])} on the clock` : `${esc(s.names[turn])} picking…`}</b><span>${esc(s.names[me])}: <b class="num">$${MT.money}</b> left${d.kind === 'open' ? ` · need ${d.needB[me]} hitters, ${d.needP[me]} pitchers${MT.money - d.needB[me] - d.needP[me] > 0 ? ` · can afford ${MT.money - d.needB[me] - d.needP[me]} 2-stars` : ' · 1-stars only'}` : ''}</span></div>`;
  return `${top(true, true)}${dstat}${s.phase === 'draft' && d.kind === 'mid' ? `<div class="midboard">${lineScore(s)}</div>` : ''}
  <div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${esc(d.label)}</h2><span class="mute">${d.kind === 'open' ? 'Only part of the pool is offered at the opening draft; once a player is taken he\'s gone' : `Up to ${d.maxStar} stars this round`} · snake draft · ${esc(s.names[d.first])} pick first</span></div>
  <div class="prompt dturn" style="font-size:20px">${turn == null ? '' : hum ? `<b>${esc(s.names[turn])}</b> on the clock` : `${esc(s.names[turn])} (computer) picking…`}</div></div>
  <div class="grid2"><div>
    <div class="row" style="margin-bottom:8px">
      <button class="${f.kind === 'F' ? 'go' : ''}" data-act="fk" data-v="F">Hitters</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="fk" data-v="P">Pitchers</button>
      <select id="fstar" aria-label="Stars">${['all', 5, 4, 3, 2, 1].filter(x => x === 'all' || x <= d.maxStar).map(o => `<option value="${o}" ${String(f.star) === String(o) ? 'selected' : ''}>${o === 'all' ? 'All stars' : o + ' star'}</option>`).join('')}</select>
      <select id="fsort" aria-label="Sort">${(f.kind === 'F' ? [['sc', 'overall'], ['sk', 'contact'], ['pw', 'power'], ['sp', 'speed'], ['ar', 'arm'], ['rng', 'range']] : [['sc', 'overall'], ['ctl', 'control'], ['vel', 'stuff'], ['sta', 'stamina']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>Sort by ${l}</option>`).join('')}</select>
    </div>
    ${hum && !(d.offer || s.pool).some(id => PL[id].kind === f.kind && E.validPick(s, turn, id)) && (d.offer || s.pool).some(id => E.validPick(s, turn, id)) ? `<p class="prompt">${f.kind === 'F' ? 'Hitters are full or out of budget. Pick from the Pitchers tab.' : 'Pitchers are full or out of budget. Pick from the Hitters tab.'} <button class="go" data-act="fk" data-v="${f.kind === 'F' ? 'P' : 'F'}">Switch</button></p>` : ''}
    <div class="fchips" role="group" aria-label="${f.kind === 'F' ? 'Position' : 'Type'} filter">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="fpos" data-v="${o}">${o === 'all' ? 'All' : f.kind === 'F' ? o : esc(o)}</button>`).join('')}</div>
    <div class="pool scroll">${poolRows(s)}</div>
    ${hum && d.kind === 'mid' ? `<p style="margin-top:10px"><button class="warn" data-act="pass">Done drafting</button> <span class="mute">New hitters go to the bench; bring them in with Subs.</span></p>` : ''}
  </div><div style="display:grid;gap:12px;align-content:start">${d.ord.map(t => rosterBox(s, t)).join('')}${scarcity(s)}</div></div>`;
}

/* ---------- 排打序 ---------- */
function luTeam(s) { return E.TEAMS(s).find(t => !s.ready[t]); }
function vLineup() {
  const s = G.s, t = luTeam(s), T = s.teams[t];
  if (!G.lu || G.lu.t !== t) G.lu = { t, order: T.order.slice(), field: Object.assign({}, T.field), sp: T.pitcher };
  const L = G.lu, posOf = id => Object.keys(L.field).find(k => L.field[k] === id);
  const rows = L.order.map((id, i) => {
    const p = PL[id], pos = posOf(id);
    const rng = pos === 'DH' ? '—' : rngW(p, pos);
    const warn = pos !== 'DH' && !p.pos.includes(pos);
    return `<tr><td class="num">${i + 1}</td><td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b> <span class="mute">${p.pos.join('/')}</span></td>
    <td class="l"><select data-lupos="${id}" aria-label="Position">${E.SLOTS.map(k => `<option value="${k}" ${k === pos ? 'selected' : ''}>${ZH[k]}</option>`).join('')}</select></td>
    <td class="num ${warn ? 'tired' : ''}">${rng}</td><td>${p.sk}/${p.pw}/${p.sp}</td>
    <td><button class="ghost" data-act="up" data-v="${i}" aria-label="Move up">↑</button><button class="ghost" data-act="down" data-v="${i}" aria-label="Move down">↓</button></td></tr>`;
  }).join('');
  const pitchers = [T.pitcher].concat(T.pen);
  return `${top(true)}<h2>${esc(s.names[t])}: set the lineup and positions</h2>
  <p class="mute">Changing a position swaps with whoever played there. Red numbers mean an unfamiliar position with a range penalty.</p>
  <div class="grid2"><div class="card scroll"><table class="t"><thead><tr><th>#</th><th class="l">Player</th><th class="l">Pos</th><th>Range</th><th>CON/POW/SPD</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="card"><h3>Starting pitcher</h3>${pitchers.map(id => `<label style="display:block;padding:6px 0"><input type="radio" name="sp" value="${id}" ${id === L.sp ? 'checked' : ''}> <b>${esc(PL[id].n)}</b> <span class="mute">${esc(PL[id].ty)} · ${playerStats(PL[id])}</span></label>`).join('')}
  <div class="row" style="margin-top:12px"><button data-act="luauto">Auto</button><button class="go" data-act="luok">Done, play ball</button></div></div></div>`;
}

/* ---------- 比賽 ---------- */
/* 投手體力條：剩餘人次 ÷ 體力，低於 50% 變黃、低於 30% 變紅 */
function staBar(label, rem, max) {
  const f = max > 0 ? Math.max(0, Math.min(1, rem / max)) : 0, cls = f < 0.3 ? 'sred' : f < 0.5 ? 'syel' : '';
  return `<div class="bar ${cls}"><span>${label}</span><u><i style="width:${Math.round(f * 100)}%"></i></u><span class="num">${Math.max(0, rem)}</span></div>`;
}
function bar(label, v) { return `<div class="bar"><span>${label}</span><u><i style="width:${Math.max(0, Math.min(100, v * 2))}%"></i></u><span class="num">${v}</span></div>`; }
const T = () => fast() ? 0.35 : 1;
function diceView() { return window.YQA.panel(G.cur, G.animNow, T()); }
function logText(e) {
  if (e.k === 'pa') return e.bunt ? `${e.batter} ${e.drag ? 'drag bunt' : e.squeeze ? 'squeeze' : 'sacrifice bunt'}` : `${e.batter}${e.power ? ' (power swing)' : e.grind ? ' (grinding)' : ''} vs ${e.pitcher}: ${e.text}`;
  if (e.k === 'duel') return `${e.what}: ${e.runner} ${e.win ? 'safe' : 'out'} (${e.ra + e.att} vs ${e.rd + e.dfn}${e.ovr ? ', overturned' : ''})`;
  if (e.k === 'bunt') return `Bunted to the ${ZH[e.pos]} (${e.x}, range ${e.lo}–${e.hi})`;
  return e.text || '';
}
function logCls(e) { return e.k === 'half' || e.k === 'end' || e.k === 'final' ? 'half' : e.k === 'run' ? 'run' : e.k === 'duel' ? (e.win ? 'good' : 'bad') : e.cls || ''; }
function reviewView(s) {
  const R = s.rev, safe = R.win, lab = `Call: ${esc(PL[R.runner].n)} ${safe ? 'safe' : 'out'} (${R.tot[0]} vs ${R.tot[1]}). Challenge the call?`;
  const btn = t => { const mine = t === R.loser, ok = mine && s.human[t] && s.revLeft[t] > 0;
    return `<button class="${ok ? 'go' : ''}" data-act="rev" data-v="${t}" ${ok ? '' : 'disabled'}>${esc(s.names[t])} challenge<small>${mine ? `${s.revLeft[t]} left` : 'call went their way'}</small></button>`; };
  return `<div class="prompt">${lab}</div><div class="acts">${s.human[R.loser] ? `<button data-act="revno">No challenge, play on</button>` : ''}${btn(R.off)}${btn(R.def)}</div>
  <p class="mute" style="margin:6px 0 0">On a challenge both teams re-roll one die with no speed or arm; the original winner adds his winning margin (${Math.abs(R.tot[0] - R.tot[1])}). If the challenger rolls higher, the call is overturned. Two per team per game, and a successful challenge isn't used up.${s.human[R.loser] ? '' : ' The computer is deciding whether to challenge…'}</p>`;
}
function actionsView() {
  const s = G.s, P = s.pending;
  if (s.rev && !G.busy && G.seen >= (s.rev.evn || s.evn)) return reviewView(s);
  if (s.phase === 'final' && !G.busy && G.seen >= s.evn) return `<div class="prompt">Final: ${esc(s.names[s.result.winner])} win</div><div class="acts"><button class="go" data-act="showfinal">See the box score</button></div>`;
  if (!P || G.busy) return `<p class="mute">${G.busy ? '…' : ''}</p>`;
  const who = esc(s.names[P.team]);
  if (P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady) {
    const d = E.defT(s);
    return `<div class="prompt">${esc(s.names[d])} in the field: now's the time for a pitching change or defensive moves. Pitch when ready.</div><div class="acts"><button class="go" data-act="pitchgo">Pitch to ${esc(PL[E.curBatter(s)].n)}</button><button data-act="ibb">Intentional walk<small>Put ${esc(PL[E.curBatter(s)].n)} on first</small></button></div>${alignCtl(s, d)}`;
  }
  if (!s.human[P.team]) return `<p class="mute">${who} (computer) thinking…</p>`;
  const lab = { offense: `${who} batting: choose your play`, dsteal_def: `${who} in the field: double steal, what's the play?`, bunt_def: `${who} in the field: the bunt is in range, where's the throw?`, go_def: `${who} in the field: ground ball, where's the throw?`, go_run: `${who} batting: ground ball! Send the runner on third?`, tag: `${who}: caught in the outfield, tag up?`, extra: `${who}: base hit! Send the lead runner for an extra base?`, batter3: `${who}: over the right fielder's head, send the batter to third?` , dive: `${who} fielding: hard-hit ball, dive for it?` , injsub: `${who}: ${P.inj} is hurt and out of the game. Pick a bench player to take over at ${P.pos}` }[P.type] || '';
  const btn = o => `<button class="${o.a === 'bat' || o.a === true || o.a === 'first' ? 'go' : ''}" data-act="do" data-v='${esc(JSON.stringify(o.a))}'>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.p != null ? `<small>${o.bunt && o.bunt !== 'bunthit' ? 'Out of range ' : 'Success '}~${pct(o.p)}</small>` : ''}</button>`;
  return `<div class="prompt">${lab}</div><div class="acts">${P.options.map(btn).join('')}</div>`;
}
function manageBtns() {
  const s = G.s; if (!E.canManage(s) || G.busy) return '';
  const out = [];
  const dT = E.defT(s), DT = s.teams[dT];
  if (s.human[dT] && DT.bf >= PL[DT.pitcher].sta) out.push(`<span class="tired">${s.mode === 'pvp' ? esc(s.names[dT]) + ': ' : ''}Pitcher is out of gas. ${DT.pen.length ? 'Time for a change.' : 'Bullpen is empty; add pitchers at the next draft.'}</span>`);
  for (const t of E.TEAMS(s)) {
    if (!s.human[t]) continue;
    const T = s.teams[t];
    if (t === E.defT(s) && s.pending && s.pending.type === 'offense' && s.human[s.pending.team]) out.push(`<button data-act="ibb">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}Intentional walk</button>`);
    if (E.posPitchOK(s, t) && !E.isPP(T.pitcher)) out.push(`<button data-act="mpp" data-v="${t}">Position player pitches<small>When down by 6+</small></button>`);
    if (t === E.defT(s) && T.pen.length) out.push(`<button data-act="mpitch" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}Pitching change (${T.pen.length})</button>`);
    if (T.bench.filter(id => PL[id].kind === 'F').length || t === E.defT(s)) out.push(`<button data-act="msub" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}Subs · positions</button>`);
  }
  return out.length ? `<div class="row" style="margin-top:8px">${out.join('')}</div>` : '';
}
function today(s, t, id, lab) {
  const x = s.box.bat[t] && s.box.bat[t][id];
  if (!x || !(x.ab || x.bb)) return `<div class="st td">${lab}: no at-bats yet</div>`;
  const ex = [x.hr ? `${x.hr} HR` : '', x.rbi ? `${x.rbi} RBI` : '', x.bb ? `${x.bb} BB` : '', x.k ? `${x.k} K` : ''].filter(Boolean).join(' · ');
  return `<div class="st td">${lab}: ${x.h}-for-${x.ab}${ex ? ' · ' + ex : ''}</div>`;
}
function onDeck(s, t, shift) {
  const T = s.teams[t];
  const row = (k, lab) => { const id = T.order[(T.li + k + (shift || 0) + 18) % 9], p = PL[id], x = s.box.bat[t] && s.box.bat[t][id];
    return `<div class="od"><span class="mute">${lab}</span><b>${esc(p.n)}<small class="mute"> ${p.b}</small></b><span class="odst"><span><i>CON</i>${p.sk}</span><span><i>POW</i>${p.pw}</span><span><i>SPD</i>${p.sp}</span><span class="mute">${x && (x.ab || x.bb) ? `${x.h}/${x.ab}` : '—'}</span></span></div>`; };
  return `<div class="ondeck">${row(1, 'On deck')}${row(2, 'In the hole')}</div>`;
}
function alignTag(s, d) {
  if (!E.alignOK(s)) return '';
  const A = E.align(s, d), t = [A.of === 'in' ? 'OF in' : A.of === 'back' ? 'OF deep' : '', A.inf ? 'IF in' : ''].filter(Boolean);
  return t.length ? `<span class="altag">${t.join(' · ')}</span>` : '';
}
function alignCtl(s, d) {
  if (!E.alignOK(s) || !s.human[d]) return '';
  const A = E.align(s, d), canIn = s.bases[2] && s.outs < 2;
  const b = (k, v, lab, on, tip) => `<button class="${on ? 'go' : ''}" data-act="align" data-v="${k}:${v}" title="${tip}">${lab}</button>`;
  return `<div class="alctl"><span class="mute">Outfield</span><span class="seg">${b('of', 'n', 'Normal', A.of === 'n', '')}${b('of', 'in', 'In', A.of === 'in', 'Range low −10, high −10; throws to the infield +30')}${b('of', 'back', 'Deep', A.of === 'back', 'Range low +15, high +10')}</span>
  ${canIn ? `<span class="mute">Infield</span><span class="seg">${b('inf', '0', 'Normal', !A.inf, '')}${b('inf', '1', 'In', A.inf, 'Range −5 at both ends; throw home on grounders +30')}</span>` : ''}
  <small class="mute">${A.of === 'in' ? 'Outfield in: low −10, high −10, throws to the infield +30' : A.of === 'back' ? 'Outfield deep: low +15, high +10' : ''}${A.inf ? `${A.of !== 'n' ? '; ' : ''}Infield in: range −5 at both ends, throw home +30` : ''}</small></div>`;
}
function lineupView(s, o, d, btId, pt, bfShow, tired) {
  const O = s.teams[o], cur = O.order.indexOf(btId);
  const posOf = id => { const k = Object.keys(O.field).find(k => O.field[k] === id); return k ? ZH[k] : ''; };
  const rows = O.order.map((id, i) => { const p = PL[id], x = s.box.bat[o] && s.box.bat[o][id], on = i === cur, nx = i === (cur + 1) % 9;
    const tdy = x && (x.ab || x.bb) ? `${x.h}-${x.ab}${x.hr ? ` · ${x.hr} HR` : ''}${x.bb ? ` · ${x.bb} BB` : ''}` : '—';
    return `<div class="lur ${on ? 'lon' : ''}"><span class="lno">${i + 1}</span><b class="lnm">${esc(p.n)}<small class="mute"> ${p.b} · ${posOf(id)}</small></b><span class="lst"><i>CON</i>${p.sk}<i>POW</i>${p.pw}<i>SPD</i>${p.sp}</span><span class="ltd">${on ? '<em class="lcur">At bat</em>' : nx ? '<em class="mute">On deck</em>' : ''} ${tdy}</span></div>`; }).join('');
  return `<div class="card lucard ${tcls(s, o)}"><h3>${esc(s.names[o])} lineup</h3><div class="lulist">${rows}</div></div>
  <div class="card lucard ${tcls(s, d)}"><h3>${esc(s.names[d])} pitcher: ${esc(pt.n)}</h3><p class="mute" style="margin:0">${esc(pt.ty)} · ${pt.role === 'POS' ? `${bfShow} batters faced · unlimited stamina` : `faced ${bfShow}/${pt.sta} batters`}${tired} · K 1–${pt.tb.K[1]} · BB ${pt.tb.BB[0]}–100 · infield ${zInf(pt.tb)} · outfield ${zOf(pt.tb)}</p>${zoneStrip(pt.tb)}</div>`;
}
function vPlay() {
  const s = G.s;
  /* 畫面還在播上一個半局的最後動作時，用那個半局結束當下的樣子顯示（引擎已經先換局了） */
  const pe = s.ev.find(e => e.n > G.seen && e.k === 'end' && e.snap), sn = pe && G.seen >= 0 ? pe.snap : null;
  const o = sn ? sn.off : E.offT(s), d = sn ? sn.def : E.defT(s), O = s.teams[o], Dt = s.teams[d];
  const btId = sn ? sn.bt : E.curBatter(s), bt = PL[btId], pt = PL[sn ? sn.p : Dt.pitcher];
  const [ctl, vel, over] = sn ? [Math.max(1, pt.ctl - 10 * Math.min(1, sn.over)), Math.max(1, pt.vel - 10 * Math.min(1, sn.over)), sn.over] : E.fatigue(s, d);
  const fieldIds = sn ? sn.field : Dt.field, bfShow = sn ? sn.bf : Dt.bf, outsN = sn ? sn.outs : s.outs, basesV = sn ? sn.bases : s.bases;
  const innLab = sn ? `${sn.hn} ${sn.inning}` : `${halfZh(s)} ${s.inning}`;
  const fielders = {}; for (const p of E.POS) fielders[p] = PL[fieldIds[p]].n; fielders.P = pt.n;
  const ballSvg = window.YQA.ballSVG(G.cur, G.animNow, T(), FP, G.cur ? G.cur.n : 0);
  const shown = s.ev.filter(e => e.n <= G.seen).slice(-80).reverse();
  const outs = `<span class="outs">${[0, 1, 2].map(k => `<i class="${k < outsN ? 'on' : ''}"></i>`).join('')}</span>`;
  const tired = over > 0 ? ` <span class="tired">Tired −${Math.min(10 * over, 99)}</span>` : '';
  const vo = sn ? sn.off : s._vo != null && s.order.includes(s._vo) ? s._vo : o, vc = SLOTHEX[slotOf(s, vo)];
  try { document.body.style.setProperty('--offc', vc); document.body.classList.add('offtint'); } catch (e) { }
  return `${top(true, true)}
  <div class="offband" style="--offc:${vc}"><span class="dot"></span><b>${esc(s.names[vo])}</b> batting<span class="mute"> · ${esc(s.names[vo === o ? d : E.defT(s)])} in the field</span></div>
  <div class="play">
  <div class="a-board">${lineScore(s)}</div>
  <div class="a-sb sbug">${s.order.map(t => `<span class="tchip ${tcls(s, t)} ${o === t ? 'off' : ''}">${esc(s.names[t])} <b class="num">${s.score[t]}</b></span>`).join('')}<span class="inn">${innLab.replace(' ', '')}</span>${outs}</div>
  <div class="a-field field">${fieldSVG({ align: E.alignOK(s) ? E.align(s, d) : null, runners: basesV.map(id => id ? PL[id].n : null), fielders, ballSvg, runColor: SLOTHEX[slotOf(s, o)], fieldColor: SLOTHEX2[slotOf(s, d)] })}
    <div class="sit">${innLab} · Outs ${outs}${alignTag(s, d)}</div></div>
  <div class="a-who who"><div class="pcard ${tcls(s, o)}"><div class="nm">${esc(bt.n)} <small class="mute">bats ${bt.b}</small></div>${bar('Contact', bt.sk)}${bar('Power', bt.pw)}${bar('Speed', bt.sp)}</div>
    <div class="pcard ${tcls(s, d)}"><div class="nm">${esc(pt.n)}</div>${bar('Control', ctl)}${bar('Stuff', vel)}${pt.role === 'POS' ? '' : staBar('Stamina', pt.sta - bfShow, pt.sta)}<div class="st">${pt.role === 'POS' ? `${bfShow} BF · unlimited` : `${bfShow}/${pt.sta} BF`}${tired}</div></div></div>
  <div class="a-dice offdice" style="--offc:${vc}"><span class="offtag">${esc(s.names[vo])} batting</span>${diceView()}</div>
  <div class="a-act card ${s.pending ? tcls(s, s.pending.team) : ''}">${actionsView()}${s.rev ? '' : manageBtns()}</div>
  <div class="a-lu">${lineupView(s, o, d, btId, pt, bfShow, tired)}</div>
  <div class="a-tools row"><span class="mute">${esc(s.names[o])} batting · ${esc(s.names[d])} in the field</span>
    <span class="row"><button class="ghost" data-act="snd">${window.YQA.Snd.on ? 'Sound: on' : 'Sound: off'}</button><button class="ghost" data-act="speed">${fast() ? 'Speed: fast' : 'Speed: normal'}</button></span></div>
  <div class="a-log log" aria-live="polite">${shown.map(e => `<div class="${logCls(e)}">${esc(logText(e))}</div>`).join('')}</div>
  </div>`;
}

/* ---------- 換人對話框 ---------- */
/* ---------- 回報問題（Email） ---------- */
const BUG_MAIL = 'cchengkuang@gmail.com';
function bugInfo() {
  const L = [], s = G.s;
  L.push(`Version: MLB ${UPDATES[0][0]}`, `Screen: ${G.view}`);
  try { L.push(`Device: ${navigator.userAgent}`, `Viewport: ${window.innerWidth}x${window.innerHeight}`); } catch (e) { }
  if (s) {
    L.push(`Mode: ${s.season ? 'season' : s.mode}${s.mode === 'cpu' && !s.season ? ` (${LV[s.level].name})` : ''} · phase ${s.phase} · ${E.halfName(s)} ${s.inning} · ${s.outs} out`);
    L.push(`Score: ${s.order.map(t => `${s.names[t]} ${s.score[t]}`).join(', ')}`);
    if (s.pending) L.push(`Waiting: ${s.pending.type} (${s.names[s.pending.team] || ''})`);
    const ev = s.ev.slice(-10).map(logText).filter(Boolean);
    if (ev.length) L.push('Recent events:', ...ev.map(x => '- ' + x));
  }
  if (G.L) { const Lg = G.L; L.push(`Season: year ${Lg.year} · ${Lg.phase} · day ${Lg.day + 1} · cash ${S.$M(Math.round(Lg.teams[0].cash))} · payroll ${S.$M(S.payroll(Lg, 0))}`); }
  if (G.lastErr) L.push(`Error: ${G.lastErr}`);
  return L.join('\n');
}
function bugMailto(info) {
  const body = `What happened? (please write here)\n\n\n\n---- Game info added automatically, please don't delete ----\n${info}`.slice(0, 1700);
  return `mailto:${BUG_MAIL}?subject=${encodeURIComponent('Dice Skipper MLB bug report')}&body=${encodeURIComponent(body)}`;
}
function bugModal() {
  const info = bugInfo();
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>🐞 Report a problem</h2>
  ${G.lastErr ? `<p class="tired">The game just hit an error; the message is attached below.</p>` : ''}
  <p>Send by email opens your mail app with the game info filled in. Just describe what happened and send.</p>
  <p class="mute">If your mail app doesn't open, tap Copy info and send it to <b>${BUG_MAIL}</b>.</p>
  <textarea readonly rows="7" style="width:100%;font-size:13px" aria-label="Game info">${esc(info)}</textarea>
  <div class="row" style="margin-top:12px"><a class="btn go" href="${esc(bugMailto(info))}" target="_blank" rel="noopener">Send by email</a><button data-act="bugcopy">Copy info</button><button data-act="close">Close</button></div></div></div>`;
}
/* ---------- 存檔備份：匯出／匯入（換電腦接著玩） ---------- */
const BK_APP = 'yq-mlb', BK_KEYS = ['yqm_season', 'yqm_save', 'yqm_prog', 'yqm_name', 'yqm_speed', 'yqm_snd'];
const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function bkMake() {
  const data = {}; for (const k of BK_KEYS) { const v = localStorage.getItem(k); if (v != null) data[k] = v; }
  const json = JSON.stringify({ app: BK_APP, at: new Date().toISOString(), data });
  try {
    if (window.CompressionStream) {
      const buf = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
      return 'YQZ:' + b64e(new Uint8Array(buf));
    }
  } catch (e) { }
  return 'YQJ:' + b64e(new TextEncoder().encode(json));
}
async function bkRead(code) {
  code = String(code || '').replace(/\s+/g, '');
  let json;
  if (code.startsWith('YQZ:')) json = await new Response(new Blob([b64d(code.slice(4))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  else if (code.startsWith('YQJ:')) json = new TextDecoder().decode(b64d(code.slice(4)));
  else throw new Error('Not a Dice Skipper save code');
  const o = JSON.parse(json);
  if (o.app !== BK_APP || !o.data) throw new Error('This save is from a different edition');
  return o;
}
async function bkImport(code) {
  try {
    const o = await bkRead(code);
    for (const k of BK_KEYS) { if (o.data[k] != null) localStorage.setItem(k, o.data[k]); else localStorage.removeItem(k); }
    G.L = loadL(); G.L0 = null; G.modal = null; G.view = 'home';
    toast(`Imported the save from ${new Date(o.at).toLocaleString()}`);
  } catch (e) { G.bk = Object.assign(G.bk || {}, { err: 'Import failed: ' + (e.message || e) }); render(); }
}
function bkModal() {
  const b = G.bk || {};
  const L = loadL(), sv0 = ld('yqm_save');
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>💾 Back up saves</h2>
  <p>Your progress is saved in this device's browser and does not sync between computers. To continue on another computer, export here and import under Back up saves on the other one.</p>
  <p class="mute">Current save: ${L ? `Season with ${esc(L.teams[L.human].name)}, year ${L.year}` : 'no season'}${sv0 ? `; game in progress ${esc(sv0.names[0])} vs ${esc(sv0.names[1])}` : ''}</p>
  <h3>Export</h3>
  <div class="row"><button class="go" data-act="bkdl" ${b.code ? '' : 'disabled'}>Download save file</button><button data-act="bkcopy" ${b.code ? '' : 'disabled'}>Copy save code</button></div>
  <textarea id="bkout" readonly rows="3" style="width:100%;font-size:12px;margin-top:8px" aria-label="Save code">${b.code ? esc(b.code) : 'Generating…'}</textarea>
  <p class="mute">If download or copy doesn't work, select the whole code above and email or message it to yourself.</p>
  <h3>Import</h3>
  <p class="tired">Importing replaces all progress on this device.</p>
  <div class="row"><label class="btn">Choose save file<input type="file" id="bkfile" accept=".txt,text/plain" style="display:none"></label></div>
  <textarea id="bkin" rows="3" style="width:100%;font-size:12px;margin-top:8px" placeholder="Or paste a save code here" aria-label="Paste save code"></textarea>
  ${b.err ? `<p class="tired">${esc(b.err)}</p>` : ''}
  <div class="row" style="margin-top:12px"><button class="go" data-act="bkimp">Import pasted code</button><button data-act="close">Close</button></div></div></div>`;
}
function modalView() {
  const m = G.modal; if (!m) return '';
  if (m.kind === 'pinfo') return pinfoModal(m);
  if (m.kind === 'bug') return bugModal();
  if (m.kind === 'backup') return bkModal();
  const s = G.s, T = s.teams[m.t];
  if (m.kind === 'pitch') {
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}: pitching change</h2>
    <p class="mute">${esc(PL[T.pitcher].n)} has faced ${T.bf}/${PL[T.pitcher].sta} batters. A pitcher who comes out can't return.</p>
    <div class="scroll"><table class="t"><thead><tr><th class="l">Pitcher</th><th class="l">Type</th><th>STA</th><th>CTL</th><th>STF</th><th>K zone</th><th>BB zone</th><th>IF</th><th>OF</th><th></th></tr></thead><tbody>
    ${T.pen.map(id => { const p = PL[id]; return `<tr><td class="l"><span class="stars">${stars(p.st)}</span> ${esc(p.n)}</td><td class="l">${esc(p.ty)}</td><td>${p.sta}</td><td>${p.ctl}</td><td>${p.vel}</td><td>1–${p.tb.K[1]}</td><td>${p.tb.BB[0]}–100</td><td>${zInf(p.tb)}</td><td>${zOf(p.tb)}</td><td><button class="go" data-act="dopitch" data-v="${id}">Bring in</button></td></tr>`; }).join('')}
    </tbody></table></div><p style="margin-top:12px"><button data-act="close">Cancel</button></p></div></div>`;
  }
  if (m.kind === 'pp') {
    const fs = T.bench.filter(id => PL[id].kind === 'F');
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}: position player pitches</h2>
    <p class="mute">Pick a position player from the bench to pitch. He has −8 Control and Stuff and unlimited stamina, and uses no season stamina. The pitcher he replaces can't return; you can still bring in a real pitcher from the bullpen later.</p>
    <div class="plist">${fs.map(id => prow(PL[id], { btn: `<button class="go" data-act="dopp" data-v="${id}">Take the mound</button>` })).join('') || '<p class="mute">No position players on the bench</p>'}</div>
    <p style="margin-top:12px"><button data-act="close">Cancel</button></p></div></div>`;
  }
  const posOf = id => Object.keys(T.field).find(k => T.field[k] === id);
  const bench = T.bench.filter(id => PL[id].kind === 'F');
  const SPOT = { C: [50, 91], '1B': [73, 62], '2B': [62, 45], '3B': [27, 62], SS: [38, 45], LF: [20, 27], CF: [50, 14], RF: [80, 27], DH: [14, 91] };
  const chip = (id, i) => {
    const p = PL[id], pos = posOf(id), on = s.bases.indexOf(id), [x, y] = SPOT[pos];
    const warn = pos !== 'DH' && !p.pos.includes(pos);
    return `<div class="chip f${G.sel === 'f' + i ? ' sel' : ''}" style="left:${x}%;top:${y}%" data-act="slot" data-v="${i}" data-drag="f${i}" data-drop="${i}">
      <b>${i + 1}. ${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${ZH[pos]}${pos !== 'DH' ? ' ' + rngW(p, pos) : ''}</span>
      <span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span>${on >= 0 && m.t === E.offT(s) ? `<i class="onb">on ${E.BASE_ZH[on]}</i>` : ''}</div>`;
  };
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card subcard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(s.names[m.t])}: subs and positions</h2><button class="go" data-act="close">Done</button></div>
  <p class="mute" style="margin:6px 0 10px;font-size:14px">Drag a bench player onto a player on the field to substitute (pinch hit, pinch run or defensive sub); drag two fielders onto each other to swap positions. On a phone, press and hold before dragging (a plain swipe scrolls), or tap one player and then the target. A player who comes out can't return. Numbers are CON/POW/SPD/ARM; red means an unfamiliar position.</p>
  <div class="subgrid"><div class="subfield">${fieldSVG({})}${T.order.map(chip).join('')}</div>
  <div class="bench"><h3>Bench</h3>${bench.length ? bench.map(id => { const p = PL[id]; return `<div class="chip b${G.sel === 'b' + id ? ' sel' : ''}" data-act="bsel" data-v="${id}" data-drag="b${id}"><b><span class="stars">${stars(p.st)}</span> ${esc(p.n)}</b><span>${p.pos.join('/')}</span><span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span></div>`; }).join('') : '<p class="mute">No position players on the bench. Hitters you draft show up here.</p>'}</div></div>
  </div></div>`;
}

/* ---------- 賽後 ---------- */
function boxTables(s, t) {
  const B = s.box.bat[t], P = s.box.pit[t];
  const posNow = id => { const k = Object.keys(s.teams[t].field).find(k => s.teams[t].field[k] === id); return k ? ZH[k] : 'Sub'; };
  const tot = { ab: 0, h: 0, d: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 };
  const rows = Object.entries(B).map(([id, x]) => { for (const k in tot) tot[k] += x[k]; return `<tr><td class="l">${esc(PL[id].n)} <span class="mute">${posNow(id)}</span></td><td>${x.ab}</td><td>${x.h}</td><td>${x.d}</td><td>${x.hr}</td><td>${x.rbi}</td><td>${x.r}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.sb}</td></tr>`; }).join('');
  const prow = Object.entries(P).filter(([, x]) => x.bf > 0).map(([id, x]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${E.ip(x.outs)}</td><td>${x.bf}</td><td>${x.h}</td><td>${x.r}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.hr}</td></tr>`).join('');
  return `<div class="card ${tcls(s, t)}"><h3>${esc(s.names[t])}</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Batter</th><th>AB</th><th>H</th><th>XBH</th><th>HR</th><th>RBI</th><th>R</th><th>BB</th><th>K</th><th>SB</th></tr></thead><tbody>${rows}
  <tr><td class="l"><b>Totals</b></td><td>${tot.ab}</td><td>${tot.h}</td><td>${tot.d}</td><td>${tot.hr}</td><td>${tot.rbi}</td><td>${tot.r}</td><td>${tot.bb}</td><td>${tot.k}</td><td>${tot.sb}</td></tr></tbody></table></div>
  <div class="scroll" style="margin-top:10px"><table class="t"><thead><tr><th class="l">Pitcher</th><th>IP</th><th>BF</th><th>H</th><th>R</th><th>BB</th><th>K</th><th>HR</th></tr></thead><tbody>${prow}</tbody></table></div></div>`;
}
function revCard(s, i) {
  if (i < 0) return '';
  const r = S.revenueOf(s, i), P = S.PAY, it = [];
  const add = (lab, n, per, v) => { if (v) it.push(`<span>${lab}${n != null ? ` ×${n}` : ''} <b class="num">${Math.round(v * 10) / 10}</b></span>`); };
  add(r.home ? 'Home gate' : 'Road gate', null, null, r.parts.base);
  add('Singles', r.single, P.single, r.parts.single); add('Extra-base hits', r.xbh, P.xbh, r.parts.xbh); add('Home runs', r.hr, P.hr, r.parts.hr);
  add('Leadoff homer', r.leadhr, P.leadhr, r.parts.leadhr); add('Runs', r.run, P.run, r.parts.run); add('Steals', r.sb, P.sb, r.parts.sb);
  add('Strikeouts', r.k, P.k, r.parts.k); add('Double plays', r.dp, P.dp, r.parts.dp); add('1-2-3 innings', r.p123, P.p123, r.parts.p123); add('Quality start', null, P.qs, r.parts.qs);
  add('Walk-off', null, 0, r.parts.walkoff); add('Grand slam', r.gslam, 0, r.parts.gslam); add('3-hit games', r.multi3, 0, r.parts.multi3); add('Two-homer games', r.multihr, 0, r.parts.multihr);
  add('Complete game', null, 0, r.parts.cg); add('Shutout', null, 0, r.parts.sho); add('Save', null, 0, r.parts.save); add('Caught stealing', r.cs, 0, r.parts.cs); add('Comeback', null, 0, r.parts.comeback); add('Extra-inning win', null, 0, r.parts.xwin);
  return `<div class="card revc"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Gate revenue</h3><b class="money">${$M(r.total)}</b></div><div class="revi">${it.join('')}</div></div>`;
}
function vSFinal() {
  const s = G.s, r = s.result, n = E.news(s), w = r.winner, me = s.human.indexOf(true), won = w === me;
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">Called after ${r.innings}</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${won ? 'Win!' : 'Loss'} ${esc(s.names[0])} ${r.score[0]} : ${r.score[1]} ${esc(s.names[1])}</h1>
  ${lineScore(s)}${revCard(s, me)}<div class="row" style="margin:14px 0"><button class="go" data-act="sback">Back to the season</button><span class="mute">The rest of today's games are settled when you go back.</span></div>
  <article class="news"><div class="by">Dice Skipper News</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}
function vFinal() {
  if (G.s.season) return vSFinal();
  const s = G.s, r = s.result, n = E.news(s), w = r.winner;
  const cpu = s.mode === 'cpu', won = cpu && w === 0, nextLv = s.level + 1, three = s.mode === 'three';
  const podium = three ? `<div class="podium">${r.rank.map((t, i) => `<div class="pd ${tcls(s, t)}"><span class="mute">#${i + 1}${s.human[t] ? ' · player' : ' · computer'}</span><b>${esc(s.names[t])}</b><span class="num">${r.score[t]} runs</span></div>`).join('')}</div>` : '';
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">Called after ${r.innings}</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${cpu ? (won ? `${LV[s.level].name} cleared!` : `Lost the ${LV[s.level].name}`) : three ? `Three-way champs: ${esc(s.names[w])}` : `${esc(s.names[w])} win`}</h1>
  ${podium}${lineScore(s)}
  <div class="row" style="margin:14px 0">${cpu && won && nextLv < 5 ? `<button class="go" data-act="setup-cpu" data-v="${nextLv}">Next round: ${LV[nextLv].name}</button>` : ''}
  ${cpu && won && nextLv >= 5 ? `<span class="money">All five rounds cleared. Champions of the galaxy!</span>` : ''}
  ${cpu ? `<button class="${won ? '' : 'go'}" data-act="setup-cpu" data-v="${s.level}">Replay the ${LV[s.level].name}</button>` : three ? `<button class="go" data-act="setup-three">Another three-way</button>` : `<button class="go" data-act="setup-pvp">Play again</button>`}
  <button data-act="home">Home</button></div>
  <article class="news"><div class="by">Dice Skipper News · ${new Date().toLocaleDateString('en-US')}</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}

/* ---------- 留言板 ---------- */
function vBoard() {
  const list = G.bugs;
  const can = G.db && G.uid && G.canWrite;
  return `${top(true)}<div class="grid2"><div class="card"><h2>Message board · bug reports</h2>
  ${can ? `<form id="bugForm"><label for="bugText">Problem or suggestion (which screen, what you did)</label><textarea id="bugText" maxlength="600"></textarea><p style="margin-top:8px"><button class="go" type="submit">Send</button></p></form>`
    : `<p class="mute">${G.db ? 'Your access lets you read messages but not post.' : 'The message board needs a Claude sign-in and posting access shared by the site owner.'}</p>`}
  </div><div class="card"><h3>Latest messages</h3>${list == null ? `<p class="mute">${G.db ? 'Loading…' : 'Can\'t reach the message board right now.'}</p>` : list.length ? list.map(m => `<div class="msg"><div class="meta">${esc(G.names[m.u] || 'Player')} · ${new Date(m.t).toLocaleString('en-US')}${G.admin ? ` <button class="ghost" data-act="delbug" data-u="${esc(m.u)}" data-t="${m.t}">Delete</button>` : ''}</div><div>${esc(m.text)}</div></div>`).join('') : '<p class="mute">No messages yet.</p>'}</div></div>`;
}

/* ---------- 後台 ---------- */
const avgT = (x, k) => x.team.reduce((a, t) => a + (t[k] || 0), 0) / x.team.length;
function vAdmin() {
  const A = G.adminData;
  if (!A) return `${top(true)}<h2>Admin</h2><p class="mute">Loading…</p>`;
  if (A.err) return `${top(true)}<h2>Admin</h2><p class="mute">${esc(A.err)}</p>`;
  const g = A.games, n = g.length;
  const per = (f, d = 2) => n ? (g.reduce((a, x) => a + f(x), 0) / n).toFixed(d) : '—';
  const lvRows = LV.map((l, i) => { const gs = g.filter(x => x.mode === 'cpu' && x.level === i); const w = gs.filter(x => x.humanWin).length; return `<tr><td class="l">${l.name}</td><td>${gs.length}</td><td>${gs.length ? Math.round(100 * w / gs.length) + '%' : '—'}</td><td>${gs.length ? (gs.reduce((a, x) => a + x.score[0], 0) / gs.length).toFixed(1) : '—'}</td><td>${gs.length ? (gs.reduce((a, x) => a + x.score[1], 0) / gs.length).toFixed(1) : '—'}</td></tr>`; }).join('');
  const pick = {}, bat = {}, pit = {};
  for (const x of g) {
    for (const t of (x.score || []).map((_, i) => i)) {
      for (const id of x.picks[t] || []) pick[id] = (pick[id] || 0) + 1;
      for (const [id, ab, h, hr, bb, k] of x.bat[t] || []) { const b = bat[id] || (bat[id] = { ab: 0, h: 0, hr: 0, bb: 0, k: 0 }); b.ab += ab; b.h += h; b.hr += hr; b.bb += bb; b.k += k; }
      for (const [id, outs, bf, h, r, bb, k, hr] of x.pit[t] || []) { const p = pit[id] || (pit[id] = { outs: 0, bf: 0, h: 0, r: 0, k: 0, bb: 0 }); p.outs += outs; p.bf += bf; p.h += h; p.r += r; p.k += k; p.bb += bb; }
    }
  }
  const topPick = Object.entries(pick).filter(([id]) => PL[id]).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const maxP = topPick.length ? topPick[0][1] : 1;
  const batRows = Object.entries(bat).filter(([id, b]) => PL[id] && b.ab >= 10).sort((a, b) => b[1].h / b[1].ab - a[1].h / a[1].ab).slice(0, 15);
  const pitRows = Object.entries(pit).filter(([id, p]) => PL[id] && p.bf >= 10).sort((a, b) => a[1].r / Math.max(1, a[1].outs) - b[1].r / Math.max(1, b[1].outs)).slice(0, 15);
  return `${top(true)}<div class="row" style="justify-content:space-between"><h2 style="margin:0">Admin</h2><button data-act="adminload">Refresh</button></div>
  <p class="mute">Only players with write access are counted (owner, editors and people given interact access).</p>
  <div class="kpis" style="margin:12px 0">
    <div class="kpi"><b>${A.visitors}</b>Visitors</div><div class="kpi"><b>${A.visits}</b>Total visits</div><div class="kpi"><b>${n}</b>Games finished</div>
    <div class="kpi"><b>${per(x => avgT(x, 'r'))}</b>Runs per team-game</div><div class="kpi"><b>${per(x => avgT(x, 'hr'))}</b>HR per team-game</div>
    <div class="kpi"><b>${per(x => avgT(x, 'k'))}</b>K per team-game</div><div class="kpi"><b>${per(x => avgT(x, 'bb'))}</b>BB per team-game</div>
    <div class="kpi"><b>${per(x => x.inn)}</b>Avg innings</div><div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.inn > 9).length / n) + '%' : '—'}</b>Extra-inning games</div>
    <div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.mercy).length / n) + '%' : '—'}</b>Mercy-rule games</div><div class="kpi"><b>${per(x => x.mins || 0, 0)}</b>Avg minutes</div>
  </div>
  <div class="grid2"><div class="card"><h3>Results by round (player win rate)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Round</th><th>Games</th><th>Player win %</th><th>Player runs</th><th>Computer runs</th></tr></thead><tbody>${lvRows}<tr><td class="l">Two players</td><td>${g.filter(x => x.mode === 'pvp').length}</td><td>—</td><td></td><td></td></tr><tr><td class="l">Three-way</td><td>${g.filter(x => x.mode === 'three').length}</td><td>${(() => { const t3 = g.filter(x => x.mode === 'three'); return t3.length ? Math.round(100 * t3.filter(x => x.humanWin).length / t3.length) + '%' : '—'; })()}</td><td></td><td></td></tr></tbody></table></div></div>
  <div class="card"><h3>Most drafted players</h3>${topPick.length ? topPick.map(([id, c]) => `<div class="hbar"><span>${esc(PL[id].n)}</span><i style="width:${100 * c / maxP}%"></i><span class="num">${c}</span></div>`).join('') : '<p class="mute">No data yet</p>'}</div>
  <div class="card"><h3>Hitters (10+ AB, by average)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Player</th><th>★</th><th>AB</th><th>AVG</th><th>HR</th><th>BB</th><th>K</th></tr></thead><tbody>${batRows.map(([id, b]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${b.ab}</td><td>${(b.h / b.ab).toFixed(3)}</td><td>${b.hr}</td><td>${b.bb}</td><td>${b.k}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><h3>Pitchers (10+ BF, by runs per 9)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Pitcher</th><th>★</th><th>IP</th><th>R/9</th><th>K</th><th>BB</th></tr></thead><tbody>${pitRows.map(([id, p]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${E.ip(p.outs)}</td><td>${(27 * p.r / Math.max(1, p.outs)).toFixed(2)}</td><td>${p.k}</td><td>${p.bb}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div class="card" style="margin-top:16px"><h3>Last 20 games</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Time</th><th class="l">Mode</th><th>Score</th><th>Inn</th><th>Result</th></tr></thead><tbody>${g.slice().sort((a, b) => b.t - a.t).slice(0, 20).map(x => `<tr><td class="l">${new Date(x.t).toLocaleString('en-US')}</td><td class="l">${x.mode === 'cpu' ? LV[x.level].name : x.mode === 'three' ? 'Three-way' : 'Two players'}</td><td class="num">${x.score.join(':')}</td><td>${x.inn}</td><td>${x.mode === 'cpu' || x.mode === 'three' ? (x.humanWin ? 'Player won' : 'Computer won') : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
}

/* ---------- 季賽模式 ---------- */
const S = window.YQS;
const TRAIN_OPT = k => k === 'F' ? S.TRAIN_F : S.TRAIN_P;
const money = x => $M(Math.round(x));
function saveL() { if (G.L) sv('yqm_season', G.L); }
function loadL() { const L = ld('yqm_season'); if (L && L.v === 1) { S.apply(L); if (S.fixSchedule(L)) sv('yqm_season', L); return L; } return null; }
function myT() { return G.L.teams[G.L.human]; }
const TN = t => esc(G.L.teams[t].name);
function dayLabel(L) {
  if (L.phase === 'regular') return `Season ${L.year} · week ${S.weekOf(L.day)} (${['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'][S.monthOf(L.day) - 3]}) · day ${L.day + 1} of ${S.DAYS}`;
  if (L.phase === 'tiebreak') return `Season ${L.year} · half-season tiebreaker`;
  if (L.phase === 'playoff') return `Season ${L.year} · playoffs`;
  if (L.phase === 'offseason') return `Season ${L.year} over · offseason`;
  if (L.phase === 'draft') return L.draft.kind === 'main' ? `Season ${L.year} · draft` : `Offseason · rookie draft`;
  return '';
}
function seasonTop() {
  const L = G.L, T = myT(), t = L.human, cap = S.capOf(L.year), pay = S.payroll(L, t), R = L.rec && L.rec.year[t];
  return `${top(true, true)}<div class="card sbar"><div><b style="font-size:18px">${TN(t)}</b> <span class="mute">${dayLabel(L)}</span></div>
  <div class="row"><span>Cash <b class="money ${T.cash < pay / 2 ? 'tired' : ''}">${money(T.cash)}</b></span><span>Payroll <b class="num ${pay > cap ? 'tired' : ''}">${$M(pay)}</b> / cap ${$M(cap)}</span><span class="mute">Weekly pay ${money(pay / 4)}</span>${R ? `<span>Record <b class="num">${R.w}-${R.l}</b></span>` : ''}</div></div>
  ${L.phase !== 'draft' && L.phase !== 'over' ? `<div class="row stabs">${[['hub', 'Overview'], ['roster', 'Roster & training'], ['market', 'Market'], ['stats', 'Standings & leaders']].map(([k, l]) => `<button class="${G.sv === k ? 'go' : ''}" data-act="sv" data-v="${k}">${l}</button>`).join('')}</div>` : ''}`;
}
function vSeason() {
  const L = G.L;
  if (!L) return vSeasonSetup();
  if (L.phase === 'draft') return vSDraft();
  if (L.phase === 'over') return `${seasonTop()}<div class="card" style="max-width:640px"><h2>Game over</h2><p>${TN(L.human)} ran out of money in season ${L.over.year} (${money(L.over.cash)}) and the league took over the club.</p>
    <p class="mute">History: ${L.hist.length ? L.hist.map(h => `Season ${h.year} ${h.rec[L.human][0]}-${h.rec[L.human][1]}${h.champ === L.human ? ' (champions)' : ''}`).join(', ') : 'none'}</p><button class="go" data-act="snew">Start a new season</button></div>`;
  const v = G.sv || 'hub';
  if (v === 'roster') return seasonTop() + vSRoster();
  if (v === 'market') return seasonTop() + vSMarket();
  if (v === 'stats') return seasonTop() + vSStats();
  if (L.phase === 'offseason') return seasonTop() + vSOff();
  return seasonTop() + vSHub();
}
function vSeasonSetup() {
  return `${top(true)}<div class="card" style="max-width:640px"><h2>Season mode</h2>
  <form id="seasonForm"><p><label for="sn0">Your team name</label><br><input id="sn0" maxlength="14" value="${esc(ld('yqm_name') || 'My Team')}"></p>
  <ul class="mute" style="line-height:1.8">
    <li>Six teams snake-draft from 300 position players and 200 pitchers of the 2026 MLB season. Each roster holds up to ${S.MAXF} position players and ${S.MAXP} pitchers, with a monthly payroll cap of $70M (+$5M per year).</li>
    <li>You start with ${$M(S.START_CASH)} and pay salaries every week (4 days). Each game earns gate revenue from hits, home runs, runs, strikeouts, double plays, steals and quality starts; home games earn more, and winning or losing doesn't matter. If cash goes negative, it's game over.</li>
    <li>A season is ${S.DAYS} games, all three-game series, split into two halves of ${S.HALF}. The two half-season winners plus the best other record make the playoffs, and the title is decided in a best-of-seven World Series.</li>
    <li>Manage each game yourself or sim it, or sim a week or a month at a time. Pitcher stamina: starters −1 per batter, relievers −2, +10 on a day off.</li>
    <li>Set a training item for each player; it's rolled every week and may go up or down. In the offseason you can give raises: players without a raise won't improve next season, and a 10% raise gives the best odds.</li>
  </ul>
  ${G.L0 ? `<p class="tired">You already have a season in progress. Starting a new one replaces it.</p>` : ''}
  <button class="go" type="submit">Start the draft</button></form></div>`;
}
/* 選秀 */
function sPoolTable(ids, act, can, extra) {
  const L = G.L;
  return `<div class="plist">${ids.map(id => { const p = L.pl[id]; return prow(p, { sta: p.kind === 'P' ? p.mx : null, tag: p.tag === 'Rookie' ? ' · Rookie' : '', price: `${$M(L.sal[id])}`, btn: can(id) ? `<button class="go" data-act="${act}" data-v="${id}">${extra}</button>` : '' }); }).join('') || '<p class="mute" style="padding:10px">No players match</p>'}</div>`;
}
function sFilter(list) {
  const L = G.L, f = G.sf;
  let ids = list.filter(id => L.pl[id].kind === f.kind);
  if (f.pos !== 'all') ids = ids.filter(id => f.kind === 'F' ? L.pl[id].pos.includes(f.pos) : L.pl[id].ty === f.pos);
  const key = { sc: p => -p.sc, sk: p => -p.sk, pw: p => -p.pw, sp: p => -p.sp, ar: p => -p.ar, rng: p => -(p.hi - p.lo), ctl: p => -p.ctl, vel: p => -p.vel, sta: p => -p.mx, sal: p => -G.L.sal[p.id], cheap: p => G.L.sal[p.id] }[f.sort] || (p => -p.sc);
  return ids.sort((a, b) => key(L.pl[a]) - key(L.pl[b]));
}
function sFilterBar() {
  const f = G.sf;
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all', 'K King', 'Power', 'Wild Fire', 'Control', 'Finesse', 'Sinkerball', 'Groundball', 'Flyball', 'Average'];
  return `<div class="row" style="margin-bottom:8px"><button class="${f.kind === 'F' ? 'go' : ''}" data-act="sfk" data-v="F">Hitters</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="sfk" data-v="P">Pitchers</button>
  <select id="ssort" aria-label="Sort">${(f.kind === 'F' ? [['sc', 'overall'], ['sk', 'contact'], ['pw', 'power'], ['sp', 'speed'], ['ar', 'arm'], ['rng', 'range'], ['sal', 'salary, high to low'], ['cheap', 'salary, low to high']] : [['sc', 'overall'], ['ctl', 'control'], ['vel', 'stuff'], ['sta', 'stamina'], ['sal', 'salary, high to low'], ['cheap', 'salary, low to high']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>Sort by ${l}</option>`).join('')}</select></div>
  <div class="fchips" role="group" aria-label="Filter">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="sfpos" data-v="${o}">${o === 'all' ? 'All' : esc(o)}</button>`).join('')}</div>`;
}
function myRosterCard(showRelease) {
  const L = G.L, t = L.human, T = L.teams[t];
  const ids = T.roster.slice().sort((a, b) => (L.pl[a].kind > L.pl[b].kind ? 1 : -1) || L.pl[b].sc - L.pl[a].sc);
  return `<div class="card"><h3>My roster <span class="mute" style="font-size:14px">Hitters ${S.cntK(L, t, 'F')}/${S.MAXF} · Pitchers ${S.cntK(L, t, 'P')}/${S.MAXP}</span></h3>
  <p class="mute">Payroll ${$M(S.payroll(L, t))} / ${$M(S.capOf(L.year))} · ${$M(S.capOf(L.year) - S.payroll(L, t))} of room</p>
  ${L.phase === 'draft' && L.draft.kind === 'main' ? (() => { const nf = Math.max(0, S.MINF - S.cntK(L, t, 'F')), np = Math.max(0, S.MINP - S.cntK(L, t, 'P')), n = nf + np, room = S.capOf(L.year) - S.payroll(L, t);
    return `<p class="avgpay">🔔 ${n ? `At least ${n} more to pick (${nf} hitter${nf === 1 ? '' : 's'}, ${np} pitcher${np === 1 ? '' : 's'}) · about <b>${$M(Math.floor(room / n))}</b> per player` : `Minimum roster reached · ${$M(room)} left to add depth`}</p>`; })() : ''}
  ${(() => { const fs = T.roster.filter(id => L.pl[id].kind === 'F'), ps = T.roster.filter(id => L.pl[id].kind === 'P');
    const cnt = E.POS.map(q => [q, fs.filter(id => L.pl[id].pos.includes(q)).length]), miss = cnt.filter(([, c]) => !c).map(([q]) => ZH[q]);
    const sp = ps.filter(id => L.pl[id].role === 'SP').length;
    return `<div class="poscov">${cnt.map(([q, c]) => `<span class="${c ? (c === 1 ? 'one' : '') : 'none'}">${ZH[q]} ${c}</span>`).join('')}</div>
    <p class="${miss.length ? 'tired' : 'mute'}" style="margin:4px 0">${miss.length ? `Nobody yet at: ${miss.join(', ')}` : 'Every position is covered'}</p>
    <p class="mute" style="margin:0 0 6px">Pitchers: ${sp} starters · ${ps.length - sp} relievers</p>`; })()}
  ${ids.length ? ids.map(id => `<div class="row" style="justify-content:space-between;padding:2px 0"><span><span class="stars">${stars(L.pl[id].st)}</span> ${esc(L.pl[id].n)} <span class="mute">${L.pl[id].kind === 'P' ? esc(L.pl[id].ty) : L.pl[id].pos.join('/')}</span></span><span class="num mute">${$M(L.sal[id])}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div>`;
}
function vSDraft() {
  const L = G.L, d = L.draft, me = L.human, myTurn = d.turn === me && !d.done[me];
  const ids = sFilter(d.pool);
  const can = id => myTurn && S.validDraft(L, me, id);
  const recent = d.log.slice(-12).reverse();
  const rookie = d.kind === 'rookie';
  return `${seasonTop()}<div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${rookie ? 'Rookie draft' : 'Season draft'}</h2>
  <span class="mute">${rookie ? 'Worst record picks first, up to 3 per team, and you can pass. ' : 'Snake draft in a random order, until your roster is full or the money runs out. '}Order: ${d.ord.map(TN).join(' → ')}</span></div>
  <div class="prompt dturn" style="font-size:20px">${d.done[me] ? 'You\'re done drafting' : myTurn ? 'You\'re on the clock' : `${TN(d.turn)} picking…`}</div></div>
  <div class="grid2"><div>${sFilterBar()}
  ${myTurn && !ids.some(can) && d.pool.some(can) ? `<p class="prompt">Nobody on this tab you can pick. Try the other tab.</p>` : ''}
  <div class="pool scroll">${sPoolTable(ids, 'sdpick', can, 'Pick')}</div>
  <div class="row" style="margin-top:10px">${myTurn ? `<button data-act="sdauto1">Pick one for me</button><button data-act="sdautoall">Auto-draft the rest</button><button class="warn" data-act="sdpass">${rookie ? 'Pass' : 'Done drafting'}</button>` : ''}</div>
  </div><div style="display:grid;gap:12px;align-content:start">${myRosterCard()}
  <div class="card"><h3>Recent picks</h3>${recent.length ? recent.map(x => `<div><span class="mute">${TN(x.t)}</span> ${esc(L.pl[x.id].n)} <span class="stars">${stars(L.pl[x.id].st)}</span> <span class="mute num">${$M(L.sal[x.id])}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div></div></div>`;
}
function runCpuDraft() {
  const L = G.L; let k = 0;
  while (L.phase === 'draft' && (L.draft.turn !== L.human || L.draft.done[L.human]) && k++ < 2000) S.cpuDraftStep(L);
  if (L.phase !== 'draft') { G.sv = 'hub'; toast(L.phase === 'regular' ? 'Draft complete! Season one begins' : 'Rookie draft complete'); }
  saveL(); render();
}
/* 總覽 */
function standTable(key, title) {
  const L = G.L, R = L.rec[key], ord = S.standingsOrder(L, key), top1 = R[ord[0]];
  return `<div class="card"><h3>${title}</h3><table class="t"><thead><tr><th class="l">Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>RS</th><th>RA</th></tr></thead><tbody>${ord.map(t => {
    const r = R[t], gb = ((top1.w - r.w) + (r.l - top1.l)) / 2;
    return `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}${L.champ[key === 'h1' ? 'h1' : key === 'h2' ? 'h2' : 'year'] === t ? ' 🏆' : ''}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb ? gb : '—'}</td><td>${r.rs}</td><td>${r.ra}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function gameLine(it) {
  const L = G.L, me = L.human, mine = it.a === me || it.h === me, my = it.a === me ? 0 : 1;
  const kind = it.kind === 'po' ? 'Playoffs' : it.kind === 'tb' ? 'Tiebreaker' : `Week ${S.weekOf(it.d)}`;
  return `<div class="gl ${mine ? (it.w === me ? 'good' : 'bad') : ''}"><span class="mute">${kind}</span> ${TN(it.a)} <b class="num">${it.sc[0]}</b> : <b class="num">${it.sc[1]}</b> ${TN(it.h)}${it.inn !== 9 ? `<span class="mute"> (${it.inn} inn)</span>` : ''}${mine ? ` <span class="mute">revenue ${$M(it.rev[my])}</span>` : ''}</div>`;
}
function vSHub() {
  const L = G.L, me = L.human, g = S.humanGame(L), busy = G.simming;
  let next = '';
  if (L.manual) next = `<div class="card nextg"><h3>Game in progress</h3><p>${esc(L.manual.names[0])} vs ${esc(L.manual.names[1])}</p><button class="go" data-act="sresume">Resume game</button></div>`;
  else if (g) {
    const opp = g.a === me ? g.h : g.a, home = g.h === me, sp = S.nextStarter(L, me), osp = S.nextStarter(L, opp);
    const kind = g.kind === 'po' ? (L.playoff.ts ? 'World Series' : 'Playoff series') : g.kind === 'tb' ? 'Half-season tiebreaker' : `Game ${L.day % 3 + 1} of the series`;
    next = `<div class="card nextg"><h3>Today: ${kind}</h3><p style="font-size:18px">${home ? `Home vs <b>${TN(opp)}</b> (you bat last)` : `At <b>${TN(opp)}</b> (you bat first)`}</p>
    <p class="mute">Our starter: ${esc(L.pl[sp].n)} (stamina ${L.sta[sp]}/${L.pl[sp].mx}) · Their starter: ${esc(L.pl[osp].n)} (stamina ${L.sta[osp]}/${L.pl[osp].mx})</p>
    <div class="row"><button class="go" data-act="splay" ${busy ? 'disabled' : ''}>Manage it</button><button data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>Sim today</button>
    ${L.phase === 'regular' ? `<button data-act="ssim" data-v="week" ${busy ? 'disabled' : ''}>Sim to end of week</button><button data-act="ssim" data-v="month" ${busy ? 'disabled' : ''}>Sim a month (16 days)</button><button data-act="ssim" data-v="half" ${busy ? 'disabled' : ''}>Sim to end of ${L.day < S.HALF ? 'first half' : 'season'}</button>` : `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>Sim the playoffs</button>`}</div>
    ${busy ? `<p class="prompt">Simulating…</p>` : ''}</div>`;
  } else if (L.phase === 'playoff' || L.phase === 'tiebreak') {
    next = `<div class="card nextg"><h3>${L.phase === 'tiebreak' ? 'Half-season tiebreaker' : 'Playoffs underway'}</h3><p class="mute">Your team is off today.</p><div class="row"><button class="go" data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>See the next result</button>${L.phase === 'playoff' ? `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>Sim the playoffs</button>` : ''}</div></div>`;
  }
  const P = L.playoff;
  const po = P ? `<div class="card"><h3>Playoffs</h3>
    <p>Playoff series (best of 5): ${TN(P.cs.hi)} <b class="num">${P.cs.w[0]}</b> : <b class="num">${P.cs.w[1]}</b> ${TN(P.cs.lo)} <span class="mute">${TN(P.cs.hi)} start up 1-0</span></p>
    <p>World Series (best of 7): ${P.ts ? `${TN(P.ts.hi)} <b class="num">${P.ts.w[0]}</b> : <b class="num">${P.ts.w[1]}</b> ${TN(P.ts.lo)}` : `${TN(P.seed1)} awaiting an opponent`}</p>${P.done ? `<p class="money">🏆 Champions: ${TN(P.champ)}</p>` : ''}</div>` : '';
  const key = L.day < S.HALF ? 'h1' : 'h2';
  const mine = L.log.filter(it => it.a === me || it.h === me).slice(0, 10);
  return `<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${next}${po}
  ${L.rec ? standTable(L.phase === 'regular' ? key : 'year', L.phase === 'regular' ? (key === 'h1' ? 'First half' : 'Second half') : 'Full season') : ''}
  </div><div style="display:grid;gap:12px;align-content:start">
  <div class="card"><h3>My recent games</h3>${mine.length ? mine.map(gameLine).join('') : '<span class="mute">No games yet</span>'}</div>
  <div class="card"><h3>League news</h3><div class="news-feed">${L.news.slice(0, 14).map(n => `<div class="${n.cls}">${esc(n.text)}</div>`).join('')}</div></div></div></div>`;
}
/* 陣容與訓練 */
function injTag(id) { const L = G.L; return L.inj && L.inj[id] > 0 ? `<span class="tired">Injured · out ${L.inj[id]}</span>` : ''; }
function vSRoster() {
  const L = G.L, t = L.human, T = myT(), lu = T.lu || { field: {}, order: [] };
  const F = T.roster.filter(id => L.pl[id].kind === 'F'), Ps = T.roster.filter(id => L.pl[id].kind === 'P');
  const posOf = id => Object.keys(lu.field).find(k => lu.field[k] === id);
  const st = id => L.stats[id];
  const avg = id => st(id) && st(id).ab ? (st(id).h / st(id).ab).toFixed(3).replace(/^0/, '') : '—';
  const tr = (id, k) => `<select data-strain="${id}" aria-label="Training">${Object.entries(TRAIN_OPT(k)).map(([v, l]) => `<option value="${v}" ${T.train[id] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const tierTxt = id => L.year === 1 ? '' : ({ 0: '<span class="tired">No raise · no training</span>', 5: '', 10: '<span class="up">+10% raise</span>' })[T.tier[id] != null ? T.tier[id] : 5];
  const grow = p => p.grow ? `<span class="${p.grow > 0 ? 'up' : 'tired'}">${p.grow > 0 ? '+' : ''}${p.grow}</span>` : '';
  const orderRows = lu.order.map((id, i) => {
    const p = L.pl[id], pos = posOf(id), warn = pos !== 'DH' && pos && !p.pos.includes(pos);
    return `<tr><td class="num">${i + 1}</td><td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b> <span class="mute">${p.pos.join('/')}</span> ${injTag(id)}</td>
    <td class="l"><select data-slpos="${id}" aria-label="Position">${E.SLOTS.map(k => `<option value="${k}" ${k === pos ? 'selected' : ''}>${ZH[k]}</option>`).join('')}</select></td>
    <td class="num ${warn ? 'tired' : ''}">${pos === 'DH' ? '—' : rngW(p, pos)}</td><td class="num">${avg(id)}</td>
    <td><button class="ghost" data-act="slup" data-v="${i}" aria-label="Move up">↑</button><button class="ghost" data-act="sldown" data-v="${i}" aria-label="Move down">↓</button><button class="ghost" data-act="slout" data-v="${i}" aria-label="Remove from lineup">✕</button></td></tr>`;
  }).join('');
  const benchF = F.filter(id => !lu.order.includes(id));
  const fRows = F.sort((a, b) => L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id);
    return prow(p, { wide: true, tag: ' ' + tierTxt(id) + ' ' + injTag(id), price: $M(L.sal[id]),
      ex: `<span>This season ${s0 ? `${avg(id)} · ${s0.hr} HR` : '—'}</span><span>Growth ${grow(p) || '0'}</span><label>Train ${tr(id, 'F')}</label>`,
      btn: `${lu.order.includes(id) ? '' : `<button class="ghost" data-act="slin" data-v="${id}">Start</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Confirm release?' : 'Release'}</button>` });
  }).join('');
  const rot = T.rot;
  const pRows = Ps.sort((a, b) => (rot.includes(b) - rot.includes(a)) || rot.indexOf(a) - rot.indexOf(b) || L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id), ri = rot.indexOf(id), era = s0 && s0.outs ? (s0.r * 27 / s0.outs).toFixed(2) : '—', staP = Math.round(100 * L.sta[id] / p.mx);
    return prow(p, { wide: true, sta: `${L.sta[id]}/${p.mx}`, tag: ' ' + tierTxt(id), price: $M(L.sal[id]),
      ex: `<span class="stam"><i style="width:${staP}%" class="${staP < 50 ? 'low' : ''}"></i></span>${ri >= 0 ? `<span class="tag">SP${ri + 1}</span>` : '<span class="mute">Bullpen</span>'}<span>${s0 ? `${s0.w || 0}-${s0.l || 0}${s0.sv ? ` · ${s0.sv} SV` : ''}${s0.hd ? ` · ${s0.hd} HLD` : ''} · ${era} ERA` : '—'}</span><span>Growth ${grow(p) || '0'}</span><label>Train ${tr(id, 'P')}</label>`,
      btn: `${ri >= 0 ? `<button class="ghost" data-act="srotup" data-v="${id}" aria-label="Move up in rotation">↑</button><button class="ghost" data-act="srotout" data-v="${id}">To bullpen</button>` : `<button class="ghost" data-act="srotin" data-v="${id}">To rotation</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Confirm release?' : 'Release'}</button>` });
  }).join('');
  const ok = S.lineupOK(L, t);
  return `<div class="grid2"><div class="card scroll"><h3>Lineup and positions</h3>${ok ? '' : '<p class="tired">The starting nine is incomplete. Add players or press Auto.</p>'}
  <table class="t"><thead><tr><th>#</th><th class="l">Player</th><th class="l">Pos</th><th>Range</th><th>AVG</th><th></th></tr></thead><tbody>${orderRows}</tbody></table>
  <p class="mute">Bench: ${benchF.map(id => esc(L.pl[id].n)).join(', ') || 'none'}</p><div class="row"><button data-act="slauto">Auto</button></div></div>
  <div class="card"><h3>Training</h3><p class="mute">Each week every player rolls once for his training item: +1, no change or −1, and the higher the rating the harder it is to improve. Range training moves the low end −1 or the high end +1 (never below 4 or above 95). Pitcher stamina training raises his stamina cap. Players without an offseason raise get no training effect next season; a 10% raise gives the best odds.</p>
  <p class="mute">The rotation goes in order; a starter without enough stamina (below 20, or 3+ below his cap) is skipped. Pitchers outside the rotation work in relief and use 2 stamina per batter. A day off restores 10.</p></div></div>
  <h3 style="margin-top:16px">Position players (${F.length}/${S.MAXF})</h3><div class="plist">${fRows}</div>
  <h3 style="margin-top:16px">Pitchers (${Ps.length}/${S.MAXP})</h3><div class="plist">${pRows}</div>`;
}
/* 球員市場 */
function vSMarket() {
  const L = G.L, t = L.human;
  const ids = sFilter(L.free);
  const can = id => S.canSign(L, t, id) && !(L.relWeek && L.relWeek[id] === S.weekOf(L.day) && L.phase === 'regular');
  return `<div class="grid2"><div><p class="mute">Any undrafted player can be signed at any time at the listed salary, within your roster limits and payroll cap. Players you just released can't be re-signed that week.${L.phase === 'offseason' ? ' Rookies not taken in the rookie draft are here too.' : ''}</p>${sFilterBar()}
  <div class="pool scroll">${sPoolTable(ids, 'ssign', can, 'Sign')}</div></div>
  <div style="display:grid;gap:12px;align-content:start">${myRosterCard()}</div></div>`;
}
/* 戰績與排行 */
function vSStats() {
  const L = G.L;
  if (!L.rec) return '<p class="mute">The season hasn\'t started yet.</p>';
  const S0 = Object.entries(L.stats), name = id => `${esc(L.pl[id].n)} <span class="mute">${L.own[id] != null ? TN(L.own[id]) : 'Free agent'}</span>`;
  const games = Math.max(1, L.rec.year[0].w + L.rec.year[0].l);
  const bat = S0.filter(([id, x]) => L.pl[id].kind === 'F' && x.ab >= games * 2.5);
  const pit = S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.outs >= games * 3);
  const list = (arr, f, fmt, title, asc) => `<div class="card"><h3>${title}</h3>${arr.slice().sort((a, b) => asc ? f(a[1]) - f(b[1]) : f(b[1]) - f(a[1])).slice(0, 5).map(([id, x], i) => `<div class="row" style="justify-content:space-between"><span>${i + 1}. ${name(id)}</span><b class="num">${fmt(x)}</b></div>`).join('') || '<span class="mute">Nobody qualifies yet</span>'}</div>`;
  const hist = L.hist.length ? `<div class="card"><h3>Past champions</h3>${L.hist.map(h => `<div>Season ${h.year}: 🏆 ${TN(h.champ)} · runner-up ${TN(h.runner)} · best record ${TN(h.best)}</div>`).join('')}</div>` : '';
  return `<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${standTable('year', 'Full season')}${standTable('h1', 'First half')}${L.day >= S.HALF ? standTable('h2', 'Second half') : ''}${hist}</div>
  <div class="grid2" style="align-content:start">${list(bat, x => x.h / x.ab, x => (x.h / x.ab).toFixed(3).replace(/^0/, ''), 'Batting average')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.hr, x => x.hr, 'Home runs')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.rbi, x => x.rbi, 'RBI')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.sb, x => x.sb, 'Stolen bases')}
  ${list(pit, x => x.r * 27 / x.outs, x => (x.r * 27 / x.outs).toFixed(2), 'ERA', true)}${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.w || 0, x => x.w || 0, 'Wins')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.k || 0, x => x.k || 0, 'Strikeouts')}${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.sv), x => x.sv, x => x.sv, 'Saves')}
  ${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.hd), x => x.hd, x => x.hd, 'Holds')}</div></div>`;
}
/* 休賽季 */
function vSOff() {
  const L = G.L, t = L.human, T = myT(), step = L.off.step;
  const P = L.playoff, h = L.hist[L.hist.length - 1];
  const head = h ? `<div class="card"><h2>Season ${h.year} champions: ${TN(h.champ)}</h2><p class="mute">Runner-up ${TN(h.runner)} · first half ${TN(h.h1)} · second half ${TN(h.h2)} · best record ${TN(h.best)}</p><p>Your record ${h.rec[t][0]}-${h.rec[t][1]} · gate revenue ${money(T.earn || 0)} · salaries paid ${money(T.spent || 0)}</p></div>` : '';
  const aw = h && L.awards && L.awards[h.year];
  const awCard = aw && aw.length ? (() => { const mine = aw.filter(a => a.t === t).reduce((x, a) => x + a.amt, 0);
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Season ${h.year} awards</h2>${mine ? `<b class="money">Your club's award money ${$M(mine)}</b>` : ''}</div>
    <div class="plist">${aw.map(a => `<div class="mrow ${a.t === t ? 'mine' : ''}"><b class="ml">${esc(a.label)}</b><span class="mn">${esc(a.n)} <span class="mute">${a.t == null ? 'Free agent' : esc(TN(a.t))}</span></span><span class="ms">${esc(a.val)} · <b class="num">${$M(a.amt)}</b></span></div>`).join('')}</div>
    <p class="mute" style="margin-top:6px">Award money goes to the player's club. Gold Gloves go by success rate at the position: (outs made + throwing duels won) ÷ (chances + throwing duels).</p></div>`; })() : '';
  if (step === 'raise') {
    const cap = S.capOf(L.year + 1), after = S.payrollAfterRaise(L, t);
    const rows = T.roster.slice().sort((a, b) => L.pl[b].sc - L.pl[a].sc).map(id => {
      const p = L.pl[id], r = T.raise[id] || 0, st0 = L.stats[id];
      const perf = p.kind === 'F' ? (st0 && st0.ab ? `${(st0.h / st0.ab).toFixed(3).replace(/^0/, '')} · ${st0.hr} HR` : '—') : (st0 && st0.outs ? `${st0.w || 0}-${st0.l || 0} · ${(st0.r * 27 / st0.outs).toFixed(2)} ERA` : '—');
      return prow(p, { wide: true, sta: p.kind === 'P' ? p.mx : null, price: `${$M(L.sal[id])} → ${$M(S.raisedSal(L, t, id))}`,
        ex: `<span>This season ${perf}</span><span>Growth ${p.grow ? (p.grow > 0 ? '+' : '') + p.grow : '0'}</span>`,
        btn: `<span class="seg">${[0, 5, 10].map(v => `<button class="${r === v ? 'go' : ''}" data-act="sraise" data-v="${id}:${v}">${v ? '+' + v + '%' : 'None'}</button>`).join('')}</span><button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Confirm release?' : 'Release'}</button>` });
    }).join('');
    return `${head}${awCard}<div class="card"><h2>Raises</h2><p class="mute">No raise: no training effect next season. +5%: normal training. +10%: better odds of improving and lower odds of slipping. Next season's payroll cap is <b>${$M(cap)}</b>; if raises put you over, release players before the season starts.</p>
    <p>Payroll after raises: <b class="num ${after > cap ? 'tired' : ''}">${$M(after)}</b> / ${$M(cap)} <button data-act="sraiseall" data-v="5">All +5%</button><button data-act="sraiseall" data-v="0">No raises</button></p>
    <div class="plist">${rows}</div>
    <div class="row" style="margin-top:12px"><button class="go" data-act="sraiseok">Confirm raises, go to the rookie draft</button></div></div>`;
  }
  const msg = S.canStartNext(L);
  return `${head}${awCard}<div class="card"><h2>Getting ready for season ${L.year}</h2><p>Payroll cap ${$M(S.capOf(L.year))}, current payroll ${$M(S.payroll(L, t))}, cash ${money(T.cash)}.</p>
  ${msg ? `<p class="tired">${esc(msg)}</p>` : '<p class="mute">Use Market to add players and Roster & training to set the lineup and training.</p>'}
  <button class="go" data-act="snext" ${msg ? 'disabled' : ''}>Start season ${L.year}</button></div>`;
}
/* 模擬 */
function simUntil(mode) {
  const L = G.L;
  if (L.manual) return toast('Finish the game in progress first');
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('Your roster or lineup is incomplete. Fix it first.'); }
  const startDay = L.day, startPhase = L.phase, half0 = L.day < S.HALF;
  const done = () => {
    if (L.phase === 'over' || L.phase === 'offseason') return true;
    if (mode === '1') return true;
    if (mode === 'po') return L.phase !== 'playoff' && L.phase !== 'tiebreak';
    if (L.phase !== startPhase) return true;
    if (mode === 'week') return L.day % S.WEEK === 0;
    if (mode === 'month') return L.day - startDay >= 16;
    if (mode === 'half') return half0 ? L.day >= S.HALF : false;
    return true;
  };
  G.simming = true; render();
  const step = () => {
    for (let i = 0; i < 4; i++) { S.playDay(L); if (done()) break; }
    if (done()) { G.simming = false; saveL(); G.sv = 'hub'; render(); if (L.phase === 'over') toast('Out of money. Game over.'); return; }
    render(); setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
function seasonPlay() {
  const L = G.L, g = S.humanGame(L);
  if (!g) return;
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('Your roster or lineup is incomplete. Fix it first.'); }
  const humanSlots = [g.a === L.human, g.h === L.human];
  const s = S.buildGame(L, g, humanSlots);
  L.manual = s; saveL();
  G.s = s; G.seen = 0; G.cur = null; G.recorded = true; G.modal = null; G.paused = false; G.view = 'play';
  render(); pump();
}
function seasonResume() {
  const L = G.L, s = L.manual; if (!s) return;
  S.applyGameSta(s);
  G.s = s; G.seen = s.evn; G.cur = null; G.recorded = true; G.modal = null; G.paused = false; G.view = s.phase === 'final' ? 'final' : 'play';
  render(); pump();
}
function seasonBack() {
  const L = G.L, s = L.manual;
  if (s && s.phase === 'final') { S.playDay(L, s); L.manual = null; }
  G.s = null; G.view = 'season'; G.sv = 'hub'; saveL(); render();
}
function seasonClick(a, v) {
  const L = G.L, t = L && L.human, T = L && L.teams[t];
  switch (a) {
    case 'season': G.L = G.L || loadL(); G.L0 = G.L; G.view = 'season'; G.sv = 'hub'; if (G.L && G.L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snew': G.L0 = G.L; G.L = null; G.view = 'season'; render(); return true;
    case 'sv': G.sv = v; render(); return true;
    case 'sfk': G.sf = { kind: v, pos: 'all', sort: 'sc' }; render(); return true;
    case 'sfpos': G.sf.pos = v; render(); return true;
    case 'sdpick': if (S.draftPick(L, t, v)) runCpuDraft(); return true;
    case 'sdauto1': { const id = S.cpuDraftChoice(L, t); if (id) S.draftPick(L, t, id); runCpuDraft(); return true; }
    case 'sdautoall': { let k = 0; while (L.phase === 'draft' && k++ < 3000) S.cpuDraftStep(L); runCpuDraft(); return true; }
    case 'sdpass': if (S.draftPass(L, t)) runCpuDraft(); else toast(`You need at least ${S.MINF} position players (including a catcher) and ${S.MINP} pitchers to finish`); return true;
    case 'ssim': simUntil(v); return true;
    case 'splay': seasonPlay(); return true;
    case 'sresume': seasonResume(); return true;
    case 'sback': seasonBack(); return true;
    case 'ssign': if (S.signFree(L, t, v)) { saveL(); toast(`Signed ${L.pl[v].n}`); } return true;
    case 'srel': if (G.relPending !== v) { G.relPending = v; toast(`Press Confirm release? again to release ${L.pl[v].n}`); render(); } else { G.relPending = null; S.release(L, t, v); toast(`Released ${L.pl[v].n}`); saveL(); render(); } return true;
    case 'slup': case 'sldown': { const o = T.lu.order, i = +v, j = a === 'slup' ? i - 1 : i + 1; if (j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; saveL(); render(); } return true; }
    case 'slout': { const id = T.lu.order[+v]; G.slotOut = id; toast(`Press Start on a bench player to replace ${L.pl[id].n}`); render(); return true; }
    case 'slin': {
      const out = G.slotOut && T.lu.order.includes(G.slotOut) ? G.slotOut : null;
      if (!out) { toast('First press ✕ in the lineup to pick who comes out'); return true; }
      const i = T.lu.order.indexOf(out); T.lu.order[i] = v;
      const k = Object.keys(T.lu.field).find(x => T.lu.field[x] === out); T.lu.field[k] = v; G.slotOut = null; saveL(); render(); return true;
    }
    case 'slauto': S.autoLineup(L, t); saveL(); render(); return true;
    case 'srotin': if (T.rot.length < 7) { T.rot.push(v); saveL(); render(); } else toast('The rotation can have at most 7'); return true;
    case 'srotout': if (T.rot.length <= 3) toast('The rotation needs at least 3'); else { T.rot.splice(T.rot.indexOf(v), 1); T.rotI = T.rotI % T.rot.length; saveL(); render(); } return true;
    case 'srotup': { const i = T.rot.indexOf(v); if (i > 0) { [T.rot[i - 1], T.rot[i]] = [T.rot[i], T.rot[i - 1]]; saveL(); render(); } return true; }
    case 'sraise': { const [id, r] = v.split(':'); S.setRaise(L, t, id, +r); render(); return true; }
    case 'sraiseall': for (const id of T.roster) S.setRaise(L, t, id, +v); render(); return true;
    case 'sraiseok': S.confirmRaises(L); saveL(); if (L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snext': if (S.startNext(L)) { G.sv = 'hub'; saveL(); toast(`Season ${L.year} is underway!`); } else toast(S.canStartNext(L)); render(); return true;
  }
  return false;
}

/* ---------- 主繪製 ---------- */
function render() {
  if (G.view !== 'play') try { document.body.classList.remove('offtint'); } catch (e) { }
  let html = '';
  const s = G.s;
  const v = G.view;
  if (['coin', 'draft', 'lineup', 'play', 'final'].includes(v) && s) {
    html = (s.phase === 'final' && G.finalShown !== s ? vPlay : { coin: vCoin, draft: vDraft, lineup: vLineup, play: vPlay, final: vFinal }[s.phase])();
  } else html = ({ home: vHome, levels: vLevels, setup: vSetup, rules: vRules, board: vBoard, admin: vAdmin, season: vSeason }[v] || vHome)();
  app.innerHTML = html + modalView() + (G.toast ? `<div class="toast" role="status">${esc(G.toast)}</div>` : '');
}
function toast(t) { G.toast = t; render(); setTimeout(() => { G.toast = ''; render(); }, 2200); }

/* ---------- 事件播放與電腦回合 ---------- */
function delay(e) {
  const f = fast();
  if (e.k === 'duel' && e.ovr) return f ? 900 : 1800;   // 挑戰推翻後的改判：直接顯示結果，不再擲一次骰子
  if (e.k === 'pa' || e.k === 'duel' || e.k === 'bunt') return window.YQA.play(e, T());
  if (e.k === 'hl' && e.what === 'dp') { window.YQA.play(e, T()); return f ? 1200 : 2300; }
  if (e.k === 'run' && G.cur && G.cur.k === 'pa' && G.cur.res === 'HR') return f ? 60 : 150;   // 全壘打只播全壘打動畫，不另播得分
  if (e.k === 'run' || e.k === 'hl') { window.YQA.play(e, T()); return f ? 250 : 900; }
  if (e.k === 'half' && e.off != null && G.s) {
    G.s._vo = e.off; render();
    window.YQA.halfBanner(`${e.hn || ''} ${e.inning}`, `${G.s.names[e.off]} batting`, SLOTHEX[slotOf(G.s, e.off)], f ? 0.7 : 1.6);
    return f ? 700 : 1700;
  }
  if (e.k === 'half' || e.k === 'end') return f ? 150 : 700;
  if (e.k === 'run') return f ? 120 : 500;
  return f ? 60 : 250;
}
function pump() {
  const s = G.s; if (!s || G.busy || G.paused) return;
  const stop = s.rev && s.rev.evn ? s.rev.evn : Infinity;   // 等挑戰判決時，畫面停在那次對決，之後的換局等事件先不播
  const e = s.ev.find(x => x.n > G.seen && x.n <= stop);
  if (e && s.phase !== 'coin') {
    G.busy = true; G.seen = e.n;
    if (e.k === 'pa' || e.k === 'duel' || e.k === 'bunt') { G.cur = e; G.animNow = !e.ovr; render(); G.animNow = false; }
    else render();
    setTimeout(() => { G.busy = false; pump(); }, delay(e));
    return;
  }
  if (e) G.seen = s.evn;
  G.view = s.phase === 'final' ? 'final' : s.phase === 'play' ? 'play' : s.phase;
  render(); save();
  if (s.rev) {   // 挑戰判決視窗：電腦是被判輸的一方就自己決定，玩家則等按鈕
    if (!s.human[s.rev.loser]) { G.busy = true; setTimeout(() => { G.busy = false; if (G.paused || G.s !== s) return; const r = E.cpuReview(s); if (r && r.flip) G.seen = r.from; pump(); }, fast() ? 300 : 900); }
    return;
  }
  if (s.phase === 'final') { if (!G.recorded && s.notes.some(n => n.k === 'walkoff')) window.YQA.cheer('Walk-off!', 3); record(); return; }
  const P = s.pending;
  const waitPitch = P && P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady;
  if (P && !s.human[P.team] && !waitPitch) {
    if (P.type === 'offense') G.pitchReady = false;
    G.busy = true;
    setTimeout(() => { G.busy = false; if (G.paused || G.s !== s) return; E.cpuStep(s); pump(); }, P.type === 'draft' ? (fast() ? 120 : 450) : P.type === 'coin' ? 1200 : (fast() ? 200 : 700));
  }
}
function save() { if (G.s && G.s.season) { if (G.L) { G.L.manual = G.s; saveL(); } return; } if (G.s && G.s.phase !== 'final') sv('yqm_save', G.s); else sv('yqm_save', null); }

/* ---------- 開始比賽 ---------- */
/* 流量統計（自架網站用 GoatCounter；在 Claude 上沒有載入就不做事） */
function track(name) { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'event/' + name, title: name, event: true }); } catch (e) { } }
function startGame(mode, level, names, humans) {
  track(`start-${mode}${mode === 'cpu' ? '-' + (level + 1) : ''}`);
  G.s = E.newGame({ mode, level, names, humans, seed: (Math.random() * 2 ** 31) | 0 });
  G.seen = 0; G.cur = null; G.recorded = false; G.lu = null; G.modal = null; G.paused = false;
  E.coinRoll(G.s); G.view = 'coin'; render(); pump();
}

/* ---------- 紀錄 ---------- */
async function record() {
  if (G.recorded) return; G.recorded = true;
  const s = G.s;
  track(`finish-${s.season ? 'season' : s.mode}`);
  if (s.mode === 'cpu' && s.result.winner === 0) {
    const g = prog(); g.unlocked = Math.max(g.unlocked, Math.min(4, s.level + 1)); g.won = g.won || []; g.won[s.level] = true; sv('yqm_prog', g);
  }
  sv('yqm_save', null); G.saved = null;
  if (!G.db || !G.uid || !G.canWrite) return;
  try {
    const ref = G.db.doc('plays/' + G.uid), snap = await ref.get(), sum = E.summary(s);
    if (snap.exists) { const d = snap.data(); await ref.update({ games: (d.games || []).concat([sum]).slice(-40), last: Date.now() }); }
    else await ref.set({ visits: 1, first: Date.now(), last: Date.now(), games: [sum] });
  } catch (e) { G.canWrite = false; }
}
async function visit() {
  try {
    const ref = G.db.doc('plays/' + G.uid), snap = await ref.get(), now = Date.now();
    if (snap.exists) await ref.update({ visits: (snap.data().visits || 0) + 1, last: now });
    else await ref.set({ visits: 1, first: now, last: now, games: [] });
  } catch (e) { G.canWrite = false; }
}
function subBugs() {
  if (!G.db || G.bugUnsub) return;
  const timer = setTimeout(() => { if (G.bugs == null) { G.bugs = []; if (G.view === 'board') render(); } }, 10000);
  try {
    G.bugUnsub = G.db.collection('bugs').onSnapshot(async snap => {
      clearTimeout(timer);
      const all = [];
      for (const d of snap.docs) for (const m of ((d.data() || {}).msgs || [])) if (m && typeof m.text === 'string') all.push({ u: d.id, t: +m.t || 0, text: m.text });
      all.sort((a, b) => b.t - a.t); G.bugs = all;
      if (G.user && G.user.profiles) {
        try { const ps = await G.user.profiles([...new Set(all.map(m => m.u))]); for (const id in ps) G.names[id] = (ps[id] && ps[id].name) || 'Player'; } catch (e) { }
      }
      if (G.view === 'board') render();
    }, () => { clearTimeout(timer); G.bugs = G.bugs || []; if (G.view === 'board') render(); });
  } catch (e) { G.bugs = []; }
}
async function postBug(text) {
  if (!text.trim()) return;
  try {
    const ref = G.db.doc('bugs/' + G.uid), snap = await ref.get();
    const msgs = (snap.exists ? (snap.data().msgs || []) : []).concat([{ t: Date.now(), text: text.slice(0, 600) }]).slice(-30);
    await ref.set({ msgs }); toast('Sent. Thanks for the report!');
  } catch (e) { G.canWrite = false; toast('Couldn\'t send; you may not have posting access'); }
}
async function delBug(u, t) {
  try { const ref = G.db.doc('bugs/' + u), snap = await ref.get(); if (!snap.exists) return; await ref.set({ msgs: (snap.data().msgs || []).filter(m => +m.t !== +t) }); } catch (e) { toast('Delete failed'); }
}
async function adminLoad() {
  G.adminData = null; render();
  if (!G.db) { G.adminData = { err: 'Can\'t reach the database right now.' }; render(); return; }
  try {
    const snap = await G.db.collection('plays').get();
    let visits = 0; const games = [];
    for (const d of snap.docs) { const x = d.data() || {}; visits += +x.visits || 0; for (const g of x.games || []) if (g && g.score && g.team) games.push(g); }
    G.adminData = { visitors: snap.size, visits, games };
  } catch (e) { G.adminData = { err: 'Load failed.' }; }
  render();
}

/* ---------- 換人的拖拉 ---------- */
let drag = null, skipClick = false;
function dropAt(src, x, y) {
  const el = document.elementFromPoint(x, y), tgt = el && el.closest('[data-drop]');
  if (!tgt || !G.modal) return;
  const s = G.s, t = G.modal.t, slot = +tgt.dataset.drop;
  if (src[0] === 'b') E.substitute(s, t, slot, src.slice(1));
  else { const i = +src.slice(1); if (i !== slot) E.swapPositions(s, t, i, slot); }
  G.sel = null; G.seen = s.evn; render(); save();
}
app.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-drag]'); if (!c || !G.modal || G.modal.kind !== 'sub') return;
  drag = { src: c.dataset.drag, x: e.clientX, y: e.clientY, el: c, ghost: null, touch: e.pointerType === 'touch', ready: e.pointerType !== 'touch' };
  if (drag.touch) { const d = drag; d.timer = setTimeout(() => { if (drag === d) { d.ready = true; d.el.classList.add('lift'); try { navigator.vibrate && navigator.vibrate(15); } catch (x) { } } }, 220); }
});
/* 手機：按住約 0.2 秒才開始拖曳，直接滑動就是捲動畫面 */
window.addEventListener('touchmove', e => { if (drag && drag.ready) e.preventDefault(); }, { passive: false });
window.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.ready) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 8) { clearTimeout(drag.timer); drag = null; } return; }
  if (!drag.ghost) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.className = 'chip ghost'; drag.ghost.removeAttribute('style');
    document.body.appendChild(drag.ghost); drag.el.classList.add('lift');
  }
  e.preventDefault();
  drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
  document.querySelectorAll('.chip.over').forEach(x => x.classList.remove('over'));
  const el = document.elementFromPoint(e.clientX, e.clientY), tgt = el && el.closest('[data-drop]');
  if (tgt && tgt !== drag.el) tgt.classList.add('over');
}, { passive: false });
window.addEventListener('pointerup', e => {
  if (!drag) return;
  const d = drag; drag = null; clearTimeout(d.timer); if (!d.ghost) d.el.classList.remove('lift');
  if (d.ghost) { d.ghost.remove(); skipClick = true; setTimeout(() => { skipClick = false; }, 0); dropAt(d.src, e.clientX, e.clientY); }
});
window.addEventListener('pointercancel', () => { if (!drag) return; clearTimeout(drag.timer); const had = !!drag.ghost; if (had) drag.ghost.remove(); drag.el.classList.remove('lift'); drag = null; if (had) render(); });

/* ---------- 點擊與輸入 ---------- */
app.addEventListener('click', ev => {
  window.YQA.Snd.unlock();
  if (skipClick) { skipClick = false; return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v, s = G.s;
  if (seasonClick(a, v)) return;
  switch (a) {
    case 'home': window.YQA.stop(); G.paused = true; if (G.s && G.s.season) { G.s = null; G.view = G.L ? 'season' : 'home'; G.sv = 'hub'; G.modal = null; render(); break; } if (G.s && G.s.phase !== 'final') G.saved = G.s; G.view = 'home'; G.modal = null; render(); break;
    case 'resume': G.paused = false; G.s = G.saved; G.seen = G.s.evn; G.cur = null; G.recorded = false; G.view = G.s.phase; render(); pump(); break;
    case 'levels': G.view = 'levels'; render(); break;
    case 'rules': G.view = 'rules'; render(); break;
    case 'board': G.view = 'board'; subBugs(); render(); break;
    case 'admin': G.view = 'admin'; adminLoad(); break;
    case 'adminload': adminLoad(); break;
    case 'setup-cpu': G.setup = { mode: 'cpu', level: +v }; G.view = 'setup'; render(); break;
    case 'setup-pvp': G.setup = { mode: 'pvp', level: 0 }; G.view = 'setup'; render(); break;
    case 'setup-three': G.setup = { mode: 'three', level: 0, humans: G.setup && G.setup.humans || 1 }; G.view = 'setup'; render(); break;
    case 'three-h': G.setup.humans = +v; render(); break;
    case 'coin': if (s.pending && s.pending.type === 'coin') { E.act(s, v); G.view = 'draft'; pump(); } break;
    case 'fpos': G.filter.pos = v; render(); break;
    case 'fk': G.filter = { kind: v, pos: 'all', star: 'all', sort: 'sc' }; render(); break;
    case 'pick': if (s.pending && s.pending.type === 'draft') { E.draftPick(s, s.pending.team, v); G.lu = null; pump(); } break;
    case 'pass': if (s.pending && s.pending.type === 'draft') { E.draftPass(s, s.pending.team); pump(); } break;
    case 'up': case 'down': {
      const i = +v, j = a === 'up' ? i - 1 : i + 1, o = G.lu.order; if (j < 0 || j > 8) break;
      [o[i], o[j]] = [o[j], o[i]]; render(); break;
    }
    case 'luauto': { const t = G.lu.t, T = s.teams[t]; G.lu.order = E.battingOrder(G.lu.order); render(); break; }
    case 'luok': {
      const t = G.lu.t, sp = (app.querySelector('input[name=sp]:checked') || {}).value;
      E.setLineup(s, t, G.lu.order, G.lu.field); if (sp && sp !== s.teams[t].pitcher) E.setStarter(s, t, sp);
      G.lu = null; E.lineupReady(s, t); pump(); break;
    }
    case 'rev': if (s.rev && !G.busy) { const r = E.review(s, +v); if (r && r.flip) G.seen = r.from; pump(); } break;
    case 'revno': if (s.rev && !G.busy) { E.noReview(s); pump(); } break;
    case 'do': if (s.pending && !G.busy) { E.act(s, JSON.parse(v)); pump(); } break;
    case 'align': if (s && !G.busy) { const [ak, av] = String(v).split(':'); E.setAlign(s, E.defT(s), ak, ak === 'inf' ? av === '1' : av); G.seen = Math.max(G.seen, s.evn); render(); } break;
    case 'ibb': if (s && s.pending && s.pending.type === 'offense' && !G.busy) { G.pitchReady = false; E.ibb(s); pump(); } break;
    case 'pitchgo': if (s && s.pending && !G.busy) { G.pitchReady = true; pump(); } break;
    case 'snd': window.YQA.Snd.on = !window.YQA.Snd.on; sv('yqm_snd', window.YQA.Snd.on); if (window.YQA.Snd.on) window.YQA.Snd.unlock(); render(); break;
    case 'speed': G.speed = fast() ? 'normal' : 'fast'; sv('yqm_speed', G.speed); render(); break;
    case 'showfinal': G.finalShown = s; render(); try { window.scrollTo(0, 0); } catch (e) { } break;
    case 'mpp': G.modal = { kind: 'pp', t: +v }; render(); break;
    case 'dopp': E.posPitch(s, G.modal.t, v); G.seen = s.evn; G.modal = null; render(); save(); break;
    case 'mpitch': G.modal = { kind: 'pitch', t: +v }; render(); break;
    case 'msub': G.modal = { kind: 'sub', t: +v }; G.sel = null; render(); break;
    case 'pinfo': G.modal = { kind: 'pinfo', id: v, back: G.modal }; render(); break;
    case 'pclose': G.modal = G.modal && G.modal.back || null; render(); break;
    case 'close': G.modal = null; G.sel = null; G.lastErr = null; render(); break;
    case 'bug': G.modal = { kind: 'bug' }; render(); break;
    case 'backup': G.modal = { kind: 'backup' }; G.bk = {}; render(); bkMake().then(c => { if (G.modal && G.modal.kind === 'backup') { G.bk.code = c; render(); } }); break;
    case 'bkdl': { try { const a = document.createElement('a'), d = new Date(); a.href = URL.createObjectURL(new Blob([G.bk.code], { type: 'text/plain' }));
      a.download = `DiceSkipperMLB_save_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`; document.body.appendChild(a); a.click(); a.remove(); toast('Save file downloaded'); } catch (e) { toast('Download failed; copy the code instead'); } break; }
    case 'bkcopy': { try { navigator.clipboard.writeText(G.bk.code).then(() => toast('Save code copied'), () => toast('Couldn\'t copy; select the code by hand')); } catch (e) { toast('Couldn\'t copy; select the code by hand'); } break; }
    case 'bkimp': { const t = (document.getElementById('bkin') || {}).value; if (!t || !t.trim()) { G.bk.err = 'Paste a save code first'; render(); break; } bkImport(t); break; }
    case 'bugcopy': { const t = bugInfo(); try { navigator.clipboard.writeText(`Send to ${BUG_MAIL}\n\n${t}`).then(() => toast('Copied'), () => toast('Couldn\'t copy; select the text by hand')); } catch (e) { toast('Couldn\'t copy; select the text by hand'); } break; }
    case 'dopitch': E.changePitcher(s, G.modal.t, v); G.seen = s.evn; G.modal = null; render(); save(); break;
    case 'bsel': G.sel = 'b' + v; render(); break;
    case 'slot': {
      const t = G.modal.t, i = +v;
      if (G.sel && G.sel[0] === 'b') { E.substitute(s, t, i, G.sel.slice(1)); G.sel = null; G.seen = s.evn; }
      else if (G.sel && G.sel[0] === 'f') { const j = +G.sel.slice(1); if (j !== i) { E.swapPositions(s, t, i, j); G.seen = s.evn; } G.sel = null; }
      else G.sel = 'f' + i;
      render(); save(); break;
    }
    case 'delbug': delBug(b.dataset.u, b.dataset.t); break;
  }
});
app.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'bkfile' && el.files && el.files[0]) { el.files[0].text().then(t => bkImport(t)); return; }
  if (el.id === 'fpos') { G.filter.pos = el.value; render(); }
  else if (el.id === 'ssort') { G.sf.sort = el.value; render(); }
  else if (el.dataset.strain) { myT().train[el.dataset.strain] = el.value; saveL(); }
  else if (el.dataset.slpos) {
    const id = el.dataset.slpos, to = el.value, F = myT().lu.field;
    const from = Object.keys(F).find(k => F[k] === id), other = F[to];
    F[to] = id; F[from] = other; saveL(); render();
  }
  else if (el.id === 'fstar') { G.filter.star = el.value; render(); }
  else if (el.id === 'fsort') { G.filter.sort = el.value; render(); }
  else if (el.dataset.lupos) {
    const id = el.dataset.lupos, to = el.value, F = G.lu.field;
    const from = Object.keys(F).find(k => F[k] === id), other = F[to];
    F[to] = id; F[from] = other; render();
  }
});
app.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ev.target.id === 'seasonForm') {
    const n0 = (document.getElementById('sn0').value || 'My Team').trim().slice(0, 14) || 'My Team';
    sv('yqm_name', n0);
    const names = [n0].concat(S.TEAM_NAMES.slice(1)); if (names.slice(1).includes(n0)) names[0] = n0 + ' Club';
    track('season-new');
    G.L = S.newLeague({ seed: (Math.random() * 2 ** 31) | 0, names }); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub'; G.view = 'season';
    runCpuDraft(); return;
  }
  if (ev.target.id === 'setupForm') {
    const n0 = (document.getElementById('n0').value || 'My Team').trim().slice(0, 14) || 'My Team';
    sv('yqm_name', n0);
    if (G.setup.mode === 'three') {
      const two = G.setup.humans === 2, n1 = two ? ((document.getElementById('n1').value || 'Challengers').trim().slice(0, 14) || 'Challengers') : null;
      const names = two ? [n0, n1, 'Wolves'] : [n0, 'Wolves', 'Bears'];
      if (names.slice(1).includes(n0)) names[0] = n0 + ' Club';
      startGame('three', 0, names, two ? [true, true, false] : [true, false, false]);
    }
    else if (G.setup.mode === 'cpu') startGame('cpu', G.setup.level, [n0, `${LV[G.setup.level].name} All-Stars`]);
    else startGame('pvp', 0, [n0, (document.getElementById('n1').value || 'Challengers').trim().slice(0, 14) || 'Challengers']);
  } else if (ev.target.id === 'bugForm') {
    const ta = document.getElementById('bugText'); postBug(ta.value); ta.value = '';
  }
});

/* ---------- 出錯時提示回報 ---------- */
window.addEventListener('error', e => { G.lastErr = String((e && (e.message || e.error)) || 'Unknown error').slice(0, 300) + (e && e.filename ? ` @${String(e.filename).split('/').pop()}:${e.lineno}` : ''); if (!G.modal) { G.modal = { kind: 'bug' }; try { render(); } catch (x) { } } });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && /db|permission|network/i.test(String(r))) return; });

/* ---------- 啟動 ---------- */
function start(data) {
  G.L = loadL(); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub';
  if (data && data.s && data.s.season && G.L) S.applyGameSta(data.s);
  if (data && data.s) { G.s = data.s; G.view = data.view || data.s.phase; G.seen = G.s.evn; }
  else { const saved = ld('yqm_save'); if (saved && saved.phase && saved.phase !== 'final' && saved.v === 3) G.saved = saved; }
  render(); if (G.s) pump();
}
try { window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ s: G.s, view: G.view })); } catch (e) { }
const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

(async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const user = await window.claude.use('user'); G.user = user;
    if (user) { try { G.admin = !!(await user.canEdit()); } catch (e) { } try { G.uid = await user.id(); } catch (e) { } }
    const db = await window.claude.use('db'); G.db = db;
    if (db && G.uid) {
      try { const c = user && user.can ? await user.can('data.write') : null; if (c === false) G.canWrite = false; } catch (e) { }
      if (G.canWrite) visit();
    }
    if (G.view === 'home' || G.view === 'board') render();
  } catch (e) { }
})();
}
