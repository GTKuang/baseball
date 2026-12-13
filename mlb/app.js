/* 野球司令 介面 */
{
const D = window.YQ_DATA, E = window.YQ;
E.init(D, window.YQ_LIBS);
const PL = E.PLmap(), ZH = E.POS_ZH, LV = E.LEVELS;
const app = document.getElementById('app');
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stars = n => '★'.repeat(n);
const pct = p => p == null ? '' : Math.round(p * 100) + '%';
const KMAP = (window.YQ_LEAGUE && window.YQ_LEAGUE.keys) || {}, km = k => KMAP[k] || k;   // 夢幻聯盟的季賽存檔用另一組名稱
const ld = k => { try { return JSON.parse(localStorage.getItem(km(k))); } catch (e) { return null; } };
const sv = (k, v) => { try { localStorage.setItem(km(k), JSON.stringify(v)); } catch (e) { } };
const LGID = window.YQ_LGID || '', LGS = window.YQ_LGS || [];

const G = {
  view: 'home', s: null, seen: 0, busy: false, cur: null, rolling: false,
  speed: ld('yqm_speed') || 'normal', filter: { kind: 'F', pos: 'all', star: 'all', sort: 'sc' },
  modal: null, sel: null, db: null, user: null, uid: null, admin: false, canWrite: true,
  bugs: null, bugUnsub: null, names: {}, adminData: null, recorded: false, lu: null, toast: '', saved: null
};
window.YQA.Snd.on = ld('yqm_snd') !== false; window.YQA.Snd.bgOn = ld('yqm_bg') !== false;
const SLOTC = ['ta', 'th', 'tg'], SLOTHEX = ['#e04646', '#3477e0', '#2fbf71'], SLOTHEX2 = ['#b83232', '#2a5fb8', '#23925a'];
const SX = v => Math.round((+v || 0) * 3);   // 季賽體力：畫面上的點數是內部的 3 倍（2026/12/11）
const slotOf = (s, t) => { const i = (s.order || [s.away, 1 - s.away]).indexOf(t); return i < 0 ? 0 : i; };
const tcls = (s, t) => SLOTC[slotOf(s, t)];
const slotLabel = (s, t) => s.n === 3 ? ['Top (red)', 'Middle (blue)', 'Bottom (green)'][slotOf(s, t)] : ['Away (red)', 'Home (blue)'][slotOf(s, t)];
const halfZh = s => E.halfName(s);
/* 三國武將球池有自己的戰役關卡和進度 */
const SG_LV = [{ name: '黃巾之亂', foe: '黃巾軍' }, { name: '虎牢關之戰', foe: '董卓軍' }, { name: '官渡之戰', foe: '袁紹軍' }, { name: '赤壁之戰', foe: '曹操大軍' }, { name: '五丈原之戰', foe: '司馬懿軍' }];
const isSG = s => !!(s && s.libs && s.libs.includes('sg'));
const lvName = (i, sg) => sg ? SG_LV[i].name : LV[i].name;
const progKey = sg => sg ? 'yqm_prog_sg' : 'yqm_prog';
const prog = sg => ld(progKey(sg === undefined ? (ld('yqm_libs') || {}).sg : sg)) || { unlocked: 0, won: [] };
const fast = () => G.speed === 'fast';

/* ---------- 共用畫面元件 ---------- */
const FP = { C: [200, 338], '1B': [283, 228], '2B': [247, 168], '3B': [117, 228], SS: [153, 168], LF: [86, 100], CF: [200, 58], RF: [314, 100], P: [200, 238] };
const BASES = [[272, 250], [200, 178], [128, 250]];
const OFP = { LF: 1, CF: 1, RF: 1 };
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
  const runners = (o.runners || []).map((n, i) => n ? `<g><circle cx="${BASES[i][0]}" cy="${BASES[i][1] - 14}" r="9" fill="${o.runColor || '#ef5350'}" stroke="#fff" stroke-width="2"/><text x="${BASES[i][0]}" y="${BASES[i][1] - 30}" text-anchor="middle" font-size="15" font-weight="700" fill="#fffdf6">${esc(n)}</text></g>` : '').join('');
  const al = o.align || {}, dy = p => (OFP[p] ? (al.of === 'in' ? 24 : al.of === 'back' ? -16 : 0) : (al.inf && ['1B', '2B', '3B', 'SS'].includes(p) ? 12 : 0));
  const fl = o.fielders ? Object.entries(o.fielders).map(([p, n]) => `<g opacity=".95"><circle cx="${FP[p][0]}" cy="${FP[p][1] + dy(p)}" r="6" fill="${o.fieldColor || '#0b2a1b'}" stroke="#f3efe3" stroke-width="1.5"/><text x="${FP[p][0]}" y="${FP[p][1] + 18 + dy(p)}" text-anchor="middle" font-size="12" fill="#d9e6dc">${esc(n)}</text></g>`).join('') : '';
  let ball = o.ballSvg || '';
  if (!ball && o.ball && FP[o.ball.pos]) {
    const [x, y] = FP[o.ball.pos], c = o.ball.out ? '#ef5350' : '#f2d06b';
    ball = `<g><circle cx="${x}" cy="${y - 4}" r="18" fill="none" stroke="${c}" stroke-width="3" opacity=".9"/><circle cx="${x}" cy="${y - 4}" r="5" fill="#fff"/></g>`;
  }
  return `<svg viewBox="0 0 400 360" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Ballpark">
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
  const errs = t => Object.values(((s.box.fld || [])[t]) || {}).reduce((a, X) => a + Object.values(X).reduce((b, v) => b + (v[4] || 0), 0), 0);   // 這隊守備的失誤
  const row = t => {
    const bat = s.phase === 'play' && E.offT(s) === t;
    return `<tr class="${bat ? 'bat' : ''} ${tcls(s, t)}"><td>${esc(s.names[t])}</td>${cols.map(i => `<td>${s.line[t][i] == null ? '' : s.line[t][i]}</td>`).join('')}<td class="tot">${s.score[t]}</td><td>${hits(t)}</td><td>${errs(t)}</td></tr>`;
  };
  return `<div class="board"><table><thead><tr><th></th>${cols.map(i => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>${s.order.map(row).join('')}</tbody></table></div>`;
}
function top(back, slim) {
  return `<div class="top${slim ? ' slim' : ''}"><div class="brand">Dice Skipper<small>2026 MLB edition</small></div><div class="row"><button class="ghost" data-act="bug" aria-label="Report a problem">🐞 Report</button>${back ? `<button class="ghost" data-act="home">Home</button>` : ''}</div></div>`;
}
function playerStats(p) {
  if (p.kind === 'P') return `Stamina ${p.sta} · Control ${p.ctl} · Stuff ${p.vel}`;
  return `Contact ${p.sk} · Power ${p.pw} · Speed ${p.sp} · Arm ${p.ar}`;
}

/* 球員列：不用左右滑，窄螢幕自動換行 */
function statChips(p, sta) {
  const c = (k, v) => `<span><i>${k}</i>${v}</span>`;
  if (p.kind === 'P') return c('Sta', sta != null ? sta : p.sta) + c('Ctl', p.ctl) + c('Stf', p.vel) + c('K', '1–' + p.tb.K[1]) + c('BB', p.tb.BB[0] + '–100') + c('IF', zInf(p.tb)) + c('OF', zOf(p.tb));
  return c('Con', p.sk) + c('Pow', p.pw) + c('Spd', p.sp) + c('Arm', p.ar) + c('Rng', p.hi - p.lo) + c('Err', E.erOf(p));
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
    <h3>Zone chart</h3><table class="t"><thead><tr><th class="l">Zone</th><th>Rolls</th><th>Size</th></tr></thead><tbody>${Z.filter(k => p.tb[k]).map(k => { const [a, b] = p.tb[k]; return `<tr><td class="l">${k === 'K' ? 'K' : k === 'BB' ? 'BB' : ZH[k]}</td><td class="num">${a}–${b}</td><td class="num">${Math.max(0, b - a + 1)}</td></tr>`; }).join('')}</tbody></table>`;
  } else {
    body = `<table class="t">${row('Contact', p.sk)}${row('Power', p.pw)}${row('Speed', p.sp)}${row('Arm', p.ar)}${row('Error', E.erOf(p))}</table>
    <p class="mute">Error 1–6: the chance (%) that he mishandles a ball he gets to. Lower is safer. +1 at an unfamiliar position, +1 when hurt.</p>
    <h3>Range by position</h3><table class="t"><thead><tr><th class="l">Position</th><th>Low–High</th><th>Size</th></tr></thead><tbody>${E.POS.map(k => { const [lo, hi] = E.fieldRange(p, k), own = p.pos.includes(k); return `<tr class="${own ? '' : 'mute'}"><td class="l">${ZH[k]}${own ? '' : ' ' + '(unfamiliar)'}</td><td class="num">${lo}–${hi}</td><td class="num"><b>${hi - lo}</b></td></tr>`; }).join('')}</tbody></table>
    <p class="mute">Size = high − low; bigger is better. Gray rows are unfamiliar positions with the range already reduced.</p>`;
  }
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card pinfo"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(p.n)}</h2><button class="go" data-act="pclose">Close</button></div>
  <p class="mute">${p.age != null && G.view === 'season' ? `${p.age} yrs · ${p.age <= 24 ? 'young: won\'t decline' : p.age <= 30 ? 'prime: improves more than declines' : p.age <= 35 ? 'veteran: declines more than improves' : 'aging: only declines'}・` : ''}${esc(tmTag(p))}${p.kind === 'P' ? (tmTag(p) ? '・' : '') + esc(p.ty || '') + (p.nick ? ' · nickname "' + esc(p.nick) + '"' : '') : (tmTag(p) ? '・' : '') + p.pos.join('/')}</p>${body}</div></div>`;
}
function prow(p, o) {
  const ag = p.age != null && (G.view === 'season' || p.rookie != null) ? `${p.age} yrs · ` : '';
  const tg = tmTag(p) ? esc(tmTag(p)) + '・' : '';
  const meta = ag + (p.kind === 'P' ? `${tg}${p.th === 'L' ? 'LHP' : 'RHP'}・${esc(p.ty)}` : `${tg}${p.b === 'L' ? 'Bats L' : p.b === 'S' ? 'Bats S' : 'Bats R'}・${p.pos.join('/')}`);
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
  <div class="row"><a class="btn go" href="https://gtkuang.github.io/baseball/mlb/" target="_blank" rel="noopener">Go to the new site</a><button data-act="backup">Back up my progress first</button></div></div>` : ''}<div class="home">
  <h1 class="htitle">Roll two dice, play an MLB all-star game</h1>
  <p class="mute hsub">The first die decides where the ball goes; the second decides whether the fielder gets it. Pick a way to play!</p>
  ${saved ? `<button class="hresume" data-act="resume"><span class="hico">▶</span><span><b>Resume last game</b><small>${esc(saved.names[0])} vs ${esc(saved.names[1])}</small></span></button>` : ''}
  <div class="modes${PVP_ON ? '' : ' three'}">
    <button class="mode m1" data-act="${QUICK.length ? 'solo' : 'levels'}">${QUICK.length ? '<span class="mbadge">Start here</span>' : ''}<span class="mico">🎯</span><b>Solo challenge</b><small>${QUICK.length ? 'Quick game (start here) or the stage challenge, just you against the computer' : `Five rounds against the computer, drafting as you play · unlocked through Stage ${Math.min(5, g.unlocked + 1)}`}</small></button>
    <button class="mode m3" data-act="local"><span class="mico">👥</span><b>Play together</b><small>Two players or a three-way game, taking turns on the same device</small></button>
    <button class="mode m4" data-act="season"><span class="mico">📅</span><b>Season</b><small>${LGID === 'tw' ? 'Dream Taiwan League · ' : ''}${G.L ? `Continue: ${esc(G.L.teams[G.L.human].name)}・Season ${G.L.year}${G.L.phase === 'regular' ? `・${S.dayText(G.L.day)}` : ''}` : LGID === 'tw' ? 'Run one of 12 teams in four divisions for a full season: payroll, gate revenue, training, playoffs' : LGS.length ? 'CPBL 2026 with real rosters or a draft, plus the Dream Taiwan League: run a club for a full season' : 'Draft and run a club for a whole season: 12 teams, payroll, gate, training, playoffs'}</small></button>
    ${PVP_ON ? '' : ''}
  </div>
  ${PVP_NEWS_HOME()}
  <div class="hlinks"><button data-act="rules">📖 Rules</button><button data-act="backup">💾 Back up saves</button><button data-act="bug">🐞 Report a problem</button>${G.admin ? '<button data-act="admin">Admin</button>' : ''}</div>
  </div>
  ${updatesCard()}`;
}
/* 球員原本的中職球隊名稱不顯示；洋將、新秀還是標出來 */
const LIM = k => (k === 'F' ? S.MAXF : S.MAXP) >= 99 ? ` (min ${k === 'F' ? S.MINF : S.MINP})` : `/${k === 'F' ? S.MAXF : S.MAXP}`;   // 野手、投手只有下限
const TOT = (L, t) => { const n = L.teams[t].roster.length; return `・<span class="${n >= S.MAXT ? 'tired' : ''}">total ${n}/${S.MAXT}</span>`; };   // 總人數上限
const tmTag = p => ((p.tm === 'Intl' && !S.LG.intl) || p.tm === 'Rookie') ? p.tm : '';   // MLB 版的國際球員不標國籍
const FR = p => !!(p && p.fr && !S.LG.intl);
const UPDATES = [
  ['2026/12/13', 'Fixed phone drag-and-drop for substitutions and position swaps: dragging no longer gets cut off when your finger moves slightly or the browser starts scrolling'],
  ['2026/12/12', 'Diving injuries cut in half: the injury roll is now 1–85 fine, 86–95 leaves the game, 96–98 leaves and misses 1 game, 99 misses 2 games, 100 misses 3 games (was 30% injured, now 15%)'],
  ['2026/12/12', 'When you scroll a wide player table sideways, the name column now stays pinned on the left, and rows are striped so they are easier to follow'],
  ['2026/12/12', 'Pitcher stamina now varies and is no longer always a multiple of 3: Season stamina is adjusted by pitcher type (efficient ground-ball, control and soft-tossing pitchers +1, extreme ground-ball +2; strikeout pitchers -1, strikeout kings and wild flamethrowers -2), plus a fixed -1 to +1 per pitcher; rookies too. Stamina training now gains 1-3 points at a time and aging takes away 1-3 (it was always 3). Seasons already in progress keep their numbers; new seasons use the new stamina'],
  ['2026/12/11', 'Pitcher stamina rework (Season mode): every stamina number is now x3 (an ace goes from 35 to 105); a starter loses 3 per batter and a reliever 9. New: Pace yourself, Control -2 and Stuff -6 for one batter at only 2 stamina (6 in relief). Bear down now costs 5 (15 in relief) instead of 9 extra. With runners in scoring position the pressure costs 1 more per batter (3 in relief). Grinding costs the pitcher 6 (15 in relief) and cancels pacing. Recovery: after a start +24, +30, +36 on the first three days off, after relief +42 a day, plus a random -2 to +2 (relief -6 to +6) and form: on fire +4, hot +2, cold -2, ice cold -4 (relief x3). Form is set first each day, then recovery. The computer paces itself with the bases empty against weaker hitters'],
  ['2026/12/11', 'All-League team now uses what each player hit while playing that position: a full-time DH only competes at DH and no longer takes the first base spot, and each player wins at most one position'],
  ['2026/12/11', 'Position players pitching now use flat dice: batter Contact and Power (including power swing and grinding) and the pitcher Control, Stuff and fatigue are all ignored, and the batter just gets +5 on both dice, so blowouts no longer turn into basketball scores (before, position players pitched at Control and Stuff -8 and gave up about 4 times as many runs as real pitchers; now about 1.3 times)'],
  ['2026/12/11', 'New: Errors. Every fielder now has an Error rating (1-6, lower is safer). Range decides whether he gets to the ball; Error decides whether he handles it cleanly. A ball that would be an out gets one more percentile roll, and a roll at or below the Error rating is an error. Outfield drop: batter to first, every runner up one base. Infield fielding error: batter to first, forced runners advance. Infield throwing error: the first baseman first tries to dig it out with his own range roll; if he cannot, the batter reaches second and every runner moves up two bases. Ratings start from a position baseline (more at third and short, fewer at first, outfield and catcher) adjusted by range, for every player pool. In Season mode you can train Error (slower than other skills), it creeps up with age, hot and cold form move it by 1, and it counts toward player value. The line score now has an E column and the box score lists who made errors'],
  ['2026/12/11', 'ERA now uses earned runs: a run scored by a runner who reached on an error, or any run after the inning should have ended, is unearned. Runners left on base when a pitcher leaves are charged to him (the losing pitcher is the one responsible for the go-ahead runner). Box scores add an ER column; older stats without earned runs count as all earned'],
  ['2026/12/11', 'Fixed: the game could freeze when the third out came on a close play at a base and the computer had to decide whether to challenge it'],
  ['2026/12/11', 'Power swing rework: the batter now swings at everything, so a first die in the walk zone is a strikeout. Power bonus raised from +10 to +12 (contact still -15). Simulations: batting average drops and slugging rises; it pays off for power hitters and hurts weak hitters. The computer only uses it often with real power hitters'],
  ['2026/12/10', 'Fixed: in Season mode, if you picked any team other than the first one, trades between computer teams could take your players without asking. Computer teams now only trade among themselves, and any trade with you is always offered for your approval first'],
  ['2026/12/09', 'Batted ball direction update: more balls now go up the middle. Shortstop and second base get about 1.5 times as many as first and third, center field about 1.5 times as many as left and right, and very few go to the catcher. Every player pool was updated, each pitcher keeps his own ground ball or fly ball and directional tendencies, and old saves convert automatically when loaded'],
  ['2026/12/09', 'Hell difficulty computer teams are smarter now: they adjust the lineup and batting order for each opposing starter and player form, use pinch hitters and defensive replacements late in close games, save the best reliever for high-leverage spots, upgrade their weakest position with free agents every week, and invest in coaches and equipment when they have cash to spare ; the Hell money bonus (20 percent more revenue per game and better training odds) is gone, so the difficulty now comes from the computer brains alone (in simulations they still win about 10 percent more often than Hard computer teams)'],
  ['2026/12/09', 'When you manage a season game yourself, the bullpen is no longer restricted: rotation starters and tired pitchers can all come in from the pen (low stamina means a short outing, your call)'],
  ['2026/12/09', 'The pitching change window now has two buttons: Back to field closes it and keeps any warm-ups you ordered; Cancel undoes the warm-ups and sit-downs you did in the window'],
  ['2026/12/09', 'Season games now show real stamina points for pitchers: a reliever shows his actual stamina (e.g. 26/26) and loses 3 per batter, instead of being converted into batters he can face'],
  ['2026/12/09', 'Animation fix: a ground single through the infield now stops in front of the outfielder instead of rolling to the wall; only a ground double through the infield reaches the wall'],
  ['2026/12/09', 'Gate revenue rebalanced: new Run prevention item (each run allowed under 8 in a game pays, a shutout the most) so a run saved is worth about as much as a run scored; pitching and defense clubs are no longer behind; all other items are scaled by 0.87 so league income stays the same'],
  ['2026/12/09', 'Standings now show Playoff seeding: current division leaders ranked by record, with who gets the bye and who plays the wild card series'],
  ['2026/12/09', 'League finances in the Financials report now sit at the top with more columns (cash, payroll, revenue, expenses, net, payroll share of revenue, payroll per win); tap a team name to open that team full financial report'],
  ['2026/12/09', 'Roster and Training is now split into two tabs: Lineup and defense (lineup, hitters, training notes) and Pitching staff (pitchers, rotation, start today, stamina notes), so you no longer scroll far down for pitchers; Change next to Our starter opens the pitching tab'],
  ['2026/12/09', 'New season bonuses for special games: no-hitter, perfect game (extra on top), hitting for the cycle, three homers in a game and 10 strikeouts in a game; no-hitters, perfect games, cycles and four-homer games also make the league news'],
  ['2026/12/09', 'Fix: on an infield single to the right side (first or second base), a runner on second now moves up to third even when not forced, the same as on a right-side groundout'],
  ['2026/12/08', 'Roster and Training lineup card now shows how to use it at the top: on a phone, tap a player, then tap the target (swap positions, substitute, change batting order); once selected it shows who is picked'],
  ['2026/12/08', 'Fix: the season draft and market player lists no longer jump back to the top after a warning or a pick; they stay where you were'],
  ['2026/12/08', 'New Team comparison tab under Standings: runs scored and allowed, AVG, OBP, SLG, home runs, steals, ERA, opponent AVG, strikeouts, walks and fielding for every team side by side, best numbers in gold, plus style tags (Power, Speed, Pitching, Defense and more) based on league rank'],
  ['2026/12/08', 'You can now pick the starting pitcher for your next season game: press Start today on the pitcher list in Roster and Training. Any pitcher can start (a bullpen arm makes a spot start and the rotation order is kept); the pick applies to the next game only. The Change button next to Our starter on the overview takes you there'],
  ['2026/12/08', 'Season Roster and Training page now shows player form (🔥😊😐😟🥶) to help set the lineup and rotation; form stays hidden on the trade and market pages, and ratings always show base values'],
  ['2026/12/08', 'Fix: when the computer decides whether to call a hit and run, runner speed is now scaled to the player pool'],
  ['2026/12/08', 'New rule for every mode: when the second die itself shows 100, the pitcher Stuff is ignored and the ball is a double in the infield (still a single in the catcher zone) or a home run in the outfield, so even weak hitters get a shot at extra bases'],
  ['2026/12/08', 'New home screen: the main ways to play are now big cards (Solo challenge, Play together and Season); Two players and Three-way game are together under Play together; Rules, Back up saves and Report a problem moved below'],
  ['2026/12/08', 'New training and aging rules for season mode: training can only raise a rating or leave it unchanged, and the higher a rating ranks in the league the harder it is to raise (20% a week in the bottom quarter, only 1.5% in the top 10%); chances are halved from 31 to 35 and there are no gains from 36 on. Declines now come from monthly aging: players 25 and under never decline; from 26 to 35 each rating has a 4% chance to drop by 1 every month, 5% at 36, 6% at 37 and 1% more for every year after that. Players in the Chrono Freeze Pod do not age. Pitchers are no longer labeled starters or relievers'],
  ['2026/12/08', 'New season stamina rule: pitchers are no longer fixed starters or relievers. Starting costs 1 stamina per batter and relieving 3; recovery follows his last appearance: after a start +8 on the first day off, +10 on the second, +12 on the third and so on, after a relief outing +14 a day. The rotation can be changed at any time, and the roster page shows each pitcher with his last role and how much he will recover'],
  ['2026/12/08', 'New pitching change window: one line per pitcher with stamina, control, stuff, zones and warm-up status wrapped to fit, so everything and every button is visible without side scrolling on computers and phones'],
  ['2026/12/08', 'Simpler buttons: sacrifice bunt, squeeze and bunt for a hit now have one button each and automatically bunt toward the side with the best odds; the button shows where the ball goes and who fields it'],
  ['2026/12/08', 'When a player gets hurt, an ambulance drives onto the field with its lights flashing and siren wailing'],
  ['2026/12/08', 'Season mode adds player form: every player has five levels, 🥶 Ice cold, 😟 Cold, 😐 Normal, 😊 Hot and 🔥 On fire. Everyone starts the season at Normal and trending up. After every game each player rolls once: 50% no change, 30% one step in his current direction, 20% the trend turns around; players at Ice cold or On fire head back toward the middle. A slumping player who sits out a game is more likely to turn it around. Form changes ratings in games only (an On fire hitter gets Contact +6 and Power +4; an Ice cold pitcher loses 6 Control and 2 squares of his strikeout zone) and shows only on the game screens'],
  ['2026/12/08', 'New equipment, the Chrono Freeze Pod: $25M each and $0.6M a week while assigned. The assigned player keeps his ratings exactly where they are, with no decline and no improvement at any age, so a veteran star can stay at his peak. Rich computer clubs buy one for their best veteran too'],
  ['2026/12/08', 'Fix: when a draft follows the end of an inning, the game no longer jumps straight to the draft; you see the last out, then tap Go to the draft'],
  ['2026/12/08', 'Season mode pitchers can now train K: each success adds one square to the strikeout zone (up to 35)'],
  ['2026/12/05', 'Season mode is here: 12 teams in two leagues (AL and NL), each with an East and West division of three teams. 132 games, five per week, all three-game series. Two division winners and one wild card per league make the playoffs: the better division winner gets a bye, the other hosts the wild card in a best-of-3, then a best-of-5 LCS and a best-of-7 World Series'],
  ['2026/12/05', 'Season mode rosters are limited to 26 players, with at least 13 position players and 9 pitchers (the rest is up to you), under a hard payroll cap ($90M to start, +$10M per year). The opening draft shows how much you need to fill the minimum roster and warns you before a pick that would leave you short'],
  ['2026/12/05', 'Season mode includes a 5-man rotation, bullpen warm-ups, pitcher stamina, injuries, free agents, international signings (scouting reports you open like a mystery box), a midseason rookie draft, trades with a player browser, coaches, facilities, scouting teams, revenue sharing and league aid for the three worst teams'],
  ['2026/12/05', 'New in games: hit and run (no double play, runners take an extra base on a hit), bear down (Control and Stuff +2 for one batter at a stamina cost), replay challenges, diving catches and the ghost runner in extra innings (regular season only)'],
  ['2026/12/05', 'Defense pays too: scoreless innings, runners thrown out at home or on the bases, diving catches, strikeouts, double plays and quality starts all earn gate revenue, about as much as offense. Game revenue grows every season along with the average league payroll'],
  ['2026/12/05', 'Pick the club you want to run when you start a season, keep its name or give it your own; you can rename it later under Front office → Difficulty & tactics'],
  ['2026/12/05', 'The ballpark now has organ music and crowd claps']];
/* 首頁的 PVP 改動公告（2026/12/12）：從 UPDATES 抽出有 PVP 的項目，看過幾項記在 pvp_news_seen（PVP 頁面按「知道了」才算看過） */
const PVP_NEWS_HOME = () => '';
function updatesCard() {
  const row = u => `<li><span class="mute num">${u[0]}</span> ${esc(u[1])}</li>`;
  return `<div class="card upd"><div class="row" style="justify-content:space-between"><h3 style="margin:0">What's new</h3><span class="mute">Latest update: ${UPDATES[0][0]}</span></div>
  <ul>${UPDATES.slice(0, 3).map(row).join('')}</ul>
  <details><summary>See all ${UPDATES.length} updates</summary><ul>${UPDATES.slice(3).map(row).join('')}</ul></details></div>`;
}
function vLevels() {
  const sg = libSel().sg, g = prog(sg);
  return `${top(true)}<h2>${sg ? '三國戰役' : 'Solo challenge'}</h2><p class="mute">The computer gets a different budget in each draft. Win to unlock the next round.${sg ? '目前選的是三國武將球池，關卡和進度跟一般挑戰模式分開。' : ''}</p>
  <div class="acts" style="margin:8px 0 12px"><button class="${sg ? '' : 'go'}" data-act="pool-lv" data-v="0">2026 中職挑戰</button><button class="${sg ? 'go' : ''}" data-act="pool-lv" data-v="1">三國戰役</button></div>
  <div class="levels">${LV.map((l, i) => {
    const open = i <= g.unlocked, done = g.won && g.won[i];
    const diff = l.off < 0 ? `Computer gets $${-l.off} less` : l.off === 0 ? 'Same budget for both' : `Computer gets $${l.off} less`;
    return `<button class="card lv ${done ? 'done' : ''}" data-act="${open ? 'setup-cpu' : ''}" data-v="${i}" ${open ? '' : 'disabled'}><span class="mute">Stage ${i + 1}</span><b>${lvName(i, sg)}</b>${sg ? `<span class="mute">Opponent: ${SG_LV[i].foe}</span>` : ''}<span>${diff}</span><span class="mute">${done ? 'Cleared' : open ? 'Open' : 'Locked'}</span></button>`;
  }).join('')}</div>`;
}
/* 球員庫選擇：2026 中職是基本球池，可加選台灣名人堂、日職明星、MLB 明星；三國武將是獨立球池 */
const LIBS = window.YQ_LIBS || {};
function libSel() { const v = ld('yqm_libs'); return v && typeof v === 'object' ? { sg: !!v.sg, add: (v.add || []).filter(k => LIBS[k] && k !== 'sg') } : { sg: false, add: [] }; }
function libList() { const L = libSel(); return L.sg ? ['sg'] : ['cpbl'].concat(L.add); }
function poolPicker() { return ''; }
function poolPickerZH() {
  const L = libSel(), cnt = k => LIBS[k] ? `${LIBS[k].fielders.length} 野手・${LIBS[k].pitchers.length} 投手` : '';
  return `<div class="poolpick"><b>球員庫</b>
  <div class="acts" style="margin:8px 0"><button type="button" class="${L.sg ? '' : 'go'}" data-act="pool-sg" data-v="0">2026 中職<span>基本球池・100 野手・50 投手</span></button><button type="button" class="${L.sg ? 'go' : ''}" data-act="pool-sg" data-v="1">三國武將（獨立球池）<span>${cnt('sg')}・數值爆走實驗版</span></button></div>
  ${L.sg ? `<p class="mute" style="margin:0">只用三國人物：武將當野手（智力＝技巧、武力＝力量、統率＝守備、速度＝跑速），文官當投手（智力＝控球、政治口才＝球威）。數值誇張，三振區最大到 50。</p>`
    : `<div class="mute">加選（明星球員，多為 3–6 星，主要在第 3、5 局後的選秀登場）：</div><div class="acts" style="margin-top:6px">${['tw', 'jp', 'mlb'].filter(k => LIBS[k]).map(k => `<button type="button" class="${L.add.includes(k) ? 'on' : ''}" data-act="pool-add" data-v="${k}">${L.add.includes(k) ? '✓ ' : ''}${esc(LIBS[k].title)}<span>${cnt(k)}</span></button>`).join('')}</div>`}</div>`;
}
/* 多人同樂：雙人同機、三人對戰放在同一個選項，進來再選 */
const PVP_ON = false;   // PVP 只有中職版（MLB 版的翻譯會把這裡改成 false）
function vSolo() {   // 單人遊戲：快速對戰、闖關挑戰
  const g = prog();
  return `${top(true)}<div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><h2>Solo games</h2><p class="mute">Just you against the computer. New players should start with a quick game.</p>
  <div class="modes">
    <button class="mode m1" data-act="quick"><span class="mbadge">Start here</span><span class="mico">⚡</span><b>Quick game</b><small>Pick two teams and play right away, no draft, with tips along the way</small></button>
    <button class="mode m2" data-act="levels"><span class="mico">🏆</span><b>Stage challenge</b><small>Five rounds against the computer, drafting as you play · unlocked through Stage ${Math.min(5, g.unlocked + 1)}</small></button>
  </div></div></div>`;
}
function vLocal() {
  return `${top(true)}<div class="hero" style="grid-template-columns:minmax(0,1fr)"><div><h2>Play together</h2><p class="mute">Take turns on the same device, with drafts between innings to add players.</p>
  <div class="menu"><button class="go" data-act="setup-pvp">Two players<span>Two people play each other, taking turns</span></button>
  <button data-act="setup-three">Three-way game<span>Three teams at once: one player vs two computers, or two players vs one computer</span></button></div></div></div>`;
}
function vSetup() {
  if (G.setup.mode === 'three') {
    const two = G.setup.humans === 2;
    return `${top(true)}<div class="card" style="max-width:560px"><h2>Three-way game</h2>
    <form id="setupForm"><div class="acts" style="margin-bottom:12px"><button type="button" class="${two ? '' : 'go'}" data-act="three-h" data-v="1">1 player vs 2 computers</button><button type="button" class="${two ? 'go' : ''}" data-act="three-h" data-v="2">2 players vs 1 computer</button></div>
    <p><label for="n0">Player 1's team</label><br><input id="n0" maxlength="16" value="${esc(ld('yqm_name') || 'My Team')}"></p>
    ${two ? `<p><label for="n1">Player 2's team</label><br><input id="n1" maxlength="16" value="Challengers"></p>` : ''}
    <p class="mute">Each team rolls a die; the highest roll picks its spot in the batting order (top, middle, bottom). The draft snakes, with the top team picking first in the opening draft and the next team leading off each later draft. Every inning has three halves (top, middle, bottom): each team bats once and fields once, facing the other two teams in turn. Highest score after 9 innings wins. All three teams get the same budget.</p>
    ${poolPicker()}<button class="go" type="submit">Start</button></form></div>`;
  }
  const cpu = G.setup.mode === 'cpu';
  return `${top(true)}<div class="card" style="max-width:560px"><h2>${cpu ? `Stage ${G.setup.level + 1}: ${lvName(G.setup.level, libSel().sg)}` : 'Two players'}</h2>
  <form id="setupForm"><p><label for="n0">${cpu ? 'Your team name' : 'Player 1\'s team'}</label><br><input id="n0" maxlength="10" value="${esc(ld('yqm_name') || 'My Team')}"></p>
  ${cpu ? '' : `<p><label for="n1">Player 2's team</label><br><input id="n1" maxlength="16" value="Challengers"></p>`}
  <p class="mute">Each side rolls a die before the game; the higher roll chooses to bat first or last. The team batting first picks first in every draft.</p>
  ${poolPicker()}<button class="go" type="submit">Start</button></form></div>`;
}
/* ---------- 快速比賽（新手用）：從 2026 中職六隊挑自己和對手，名單照真實陣容（各隊最強的 26 人），對電腦打一場，不選秀，有教學提示 ---------- */
const QUICK = window.YQ_QUICK || [];
const qid = id => 'SQ' + id.slice(2);   // 快速比賽用的球員編號（跟季賽的同一位球員分開，季賽練出來的數值不會混進來）
let QREG = null;
function quickReg() {   // 把快速比賽的球員登記到比賽引擎（讀回存檔時也要先登記）
  if (QREG) return QREG;
  const Q = S.poolPlayers ? S.poolPlayers() : { pl: {}, teams: {}, spk: 1 };
  for (const id in Q.pl) PL[qid(id)] = Object.assign({}, Q.pl[id], { id: qid(id) });
  return (QREG = Q);
}
function quickTeam(q) {
  const Q = quickReg(), t = Q.teams[q.name]; if (!t) return { f: [], p: [] };
  const ids = t.ids.map(qid), lu = { field: {}, order: t.lu.order.map(qid), sp: qid(t.lu.sp) };
  for (const k in t.lu.field) lu.field[k] = qid(t.lu.field[k]);
  return { f: ids.filter(id => PL[id].kind === 'F'), p: ids.filter(id => PL[id].kind === 'P'), lu };
}
function vQuick() {
  const mine = G.qa;
  const cards = QUICK.map((q, i) => { if (i === mine) return ''; const r = quickTeam(q), all = r.f.concat(r.p), pay = all.reduce((a, id) => a + PL[id].sal, 0), top3 = all.sort((a, b) => PL[b].sc - PL[a].sc).slice(0, 3);
    return `<button class="card lv" data-act="${mine == null ? 'qpick' : 'qstart'}" data-v="${i}"><b>${esc(q.name)}</b><span class="mute">${r.f.length} position players · ${r.p.length} players</span><span class="mute sm">Starting pitcher: ${esc(PL[r.lu.sp].n)}</span><span class="mute sm">Key players: ${top3.map(id => `${esc(PL[id].n)} ${stars(PL[id].st)}`).join(', ')}</span></button>`; }).join('');
  return `${top(true)}<h2>Quick game</h2>${mine == null ? `<p class="mute">New here? Start with this! Pick two of the six 2026 teams: first your team, then your opponent. Lineups follow the real rosters (each team's best 26 players), with no draft and no salaries to worry about. Tips during the game explain what each button does.</p><h3>Pick your team</h3>`
    : `<p>Your team: <b>${esc(QUICK[mine].name)}</b> <button class="sm" data-act="qback">Change</button></p><h3>Pick your opponent</h3>`}
  <div class="levels">${cards}</div>
  <p class="mute sm" style="margin-top:12px">Once you know how it works, try Solo challenge for the full draft, or Season mode to run a club for a whole season.</p>`;
}
function startQuick(i, j) {
  track('start-quick'); const Q = quickReg(); G.qa = null;
  G.s = E.newGame({ mode: 'cpu', level: 0, names: [QUICK[i].name, QUICK[j].name], seed: (Math.random() * 2 ** 31) | 0, spk: Q.spk, quick: [quickTeam(QUICK[i]), quickTeam(QUICK[j])] });
  G.seen = 0; G.cur = null; G.recorded = false; G.lu = null; G.modal = null; G.paused = false; G.tips = ld('yqm_tips') !== false;
  E.coinRoll(G.s); G.view = 'coin'; render(); pump();
}
/* 教學提示：依目前要做的決定說明規則（快速比賽才顯示，可以關掉） */
function quickTip(s, P) {
  if (!s.quick || (G.tips == null ? ld('yqm_tips') === false : G.tips === false)) return '';
  let t = '';
  if (!P) return '';
  const opts = (P.options || []).map(o => o.a);
  if (P.type === 'offense' && s.human[P.team]) {
    t = '<b>Batting</b>: press "Swing" to roll two dice. <b>The first die</b> (+ batter contact, − pitcher control) decides where the ball goes: a strikeout, a walk, or toward one of the fielders. <b>The second die</b> (+ batter power, − pitcher stuff) is compared with that fielder\'s range: inside the range is an out; below it is an infield hit or a bloop single; above it is a hit, and 100 or more to the outfield is a home run; if the die itself shows 100, Stuff is ignored and the ball is a double in the infield (still a single in the catcher\'s zone) or a home run in the outfield.';
    if (s.bases.some(Boolean)) t += '<br>With runners on base you can call plays: steal, bunt, hit and run… check the success rate under each button. Every baserunning play is a duel: runner\'s die + speed vs fielder\'s die + arm, and a tie goes to the fielder.';
    else if (opts.includes('power')) t += '<br>"Swing hard": contact −15, power +12, and a roll in the walk zone counts as a strikeout. More strikeouts, but balls in play are more likely to go for extra bases.';
  } else if (P.type === 'offense') t = '<b>Defense</b>: the computer is batting now. Your pitcher uses stamina for every batter he faces; once it runs out his control and stuff keep dropping, so use "Change pitcher" to bring in a reliever. Press "Pitch to the next batter" when you are ready.';
  else if (['go_def', 'bunt_def', 'dsteal_def'].includes(P.type)) t = '<b>Throwing</b>: wherever you throw, the runner there duels the fielder: runner\'s die + speed vs fielder\'s die + arm, and a tie goes to the fielder. Throwing to first is the safest; going after the lead runner is riskier.';
  else if (['go_run', 'tag', 'extra', 'batter3'].includes(P.type)) t = '<b>Baserunning</b>: taking an extra base means a duel with the fielder (runner\'s die + speed vs fielder\'s die + arm). Win and he is safe, lose and he is out. The buttons show the rough odds.';
  else if (P.type === 'dive') t = '<b>Diving</b>: the ball is just past the fielder\'s range. A dive is a dice duel with the batter: catch it and it is an out, miss and a single may become extra bases, and the fielder then rolls for injury.';
  else if (P.type === 'injsub') t = '<b>Injury sub</b>: pick a position player from the bench to replace him. Players who list this position defend it best.';
  if (!t) return '';
  return `<div class="qtip">💡 ${t}<button class="sm" data-act="tipsoff">Hide tips</button></div>`;
}

function vRules() {
  return `${top(true)}<div class="card"><h2>Rules</h2>
  <h3>Hitting: two 100-sided dice</h3>
  <p>First die = roll − pitcher Control + batter Contact, read against the pitcher's zone chart: a strikeout zone (or ≤ 0) is a strikeout, a walk zone is a walk, and anything else goes to one of the fielders' zones. Over 100 goes straight to the outfield (left, center or right at random) and the extra points carry over to the second die.</p>
  <p>Second die = roll − pitcher Stuff + batter Power, read against that fielder's range: inside the range is an out (force out in the infield, catch in the outfield). Below the range is an infield single or a bloop single; above the range is a single over the infielder (in the catcher's zone, a dribbler down the line the catcher can't get to) or a double over the outfielder's head. 100 or more is a double in the infield (still a single in the catcher's zone) and a home run in the outfield; 0 or less is a weak foul out or pop-up. <b>If the die itself shows 100</b>, the pitcher's Stuff is ignored: a double in the infield (still a single in the catcher's zone) and a home run in the outfield, so even the weakest hitter has a shot at extra bases.</p>
  <h3>Pitcher fatigue</h3><p>Once a pitcher passes his stamina, the next batter costs him 10 Control and 10 Stuff, the one after that 20, and so on, down to a minimum of −10.</p>
  <h3>Baserunning duels</h3><p>Runner's roll + Speed against the fielder's roll + Arm; higher wins and a tie is an out. Catcher +10 on steals of third; runner +20 when a bunt is thrown to a base without a force. On a sac fly the outfielder's Arm changes with the depth of the fly: +2 for every point the second die is under 50, −2 for every point over (deeper flies are easier to score on). A runner tagging from second to third also uses fly depth, but the baseline is 60 in left, 50 in center and 40 in right, ±2 per point, with no runner bonus. On a single, a runner from second trying to score gets +20 (+30 with two outs); with two outs, runners taking an extra base on other hits get +10; a runner scoring from third on a sac fly gets +20.</p>
  <h3>Tactics</h3><p>Steal second, steal third, double steal with runners on first and third (the defense chooses to tag at second, throw home or not throw; with no throw the runner from first takes second without a stolen base), sacrifice bunt, squeeze, bunt for a hit, sac fly, and sending the lead runner for an extra base after a hit. A ground ball with a runner on first can be turned into a double play: first the throw to second against the runner (Arm +70 for the second baseman or shortstop, +50 for the first or third baseman; a miss means a fielder's choice with everyone safe), then the relay to first against the batter (Arm +20, runner +5 for a left-handed batter who is closer to first). With a runner on third, the offense first decides whether he breaks for home (forced with the bases loaded); if he goes, the defense can throw home, and the fielder loses 1 Arm for every point the second die is away from 50.</p>
  <h3>Catcher</h3><p>If the catcher isn't a natural catcher, the pitcher loses 5 Control.</p>
  <h3>Injuries</h3><p>A diving fielder rolls an injury die (see Diving below). Also: about one walk in ten is a hit by pitch, with a 10% injury chance for the batter; steals carry a 1% injury chance and plays at the plate 1.5%, for the runner and for the tagging fielder (shortstop on steals of second, third baseman on steals of third, catcher at the plate); a pitcher in the red (9 or fewer season stamina points left: 3 batters for a starter, 1 for a reliever) has a 0.2% injury chance per batter, and an overworked pitcher 1% per batter, and is removed right away. A player who has to keep playing hurt (no one to replace him) loses 5 Contact, Power and Speed as a hitter, or 3 Control and Stuff as a pitcher. Injured players miss 1–6 games (1 game 35%, 2 games 25%, 3 games 17%, 4 games 11%, 5 games 7%, 6 games 5%), and injured pitchers don't recover stamina. In season mode a position player who starts more than 10 straight games gets +1% injury chance for each extra game (up to 8%); auto-rest can handle this for you, and a sports medicine team cuts one game off every injury.</p>
  <h3>Season mode</h3><p>12 teams in two leagues, the American League and the National League, each with an East and a West division of three teams. Teams build their rosters in a snake draft from about 700 real 2026 MLB players (400 position players and 300 pitchers). Rosters are limited to 26 players, with at least 13 position players (including a catcher) and 9 pitchers; the rest of the spots are up to you. The hard payroll cap is $80M during the opening draft, $90M once the season starts, and goes up $10M every year. Clubs start with $100M in cash and pay a quarter of the monthly payroll every week (5 games); a club whose cash goes negative is out of business. Every game earns gate revenue from your team's play, and defense counts as much as offense. Offense: hits, extra-base hits, home runs, a home run in a player's first at-bat, runs and steals. Defense: scoreless innings, strikeouts, double plays, 1-2-3 innings, quality starts (6+ innings, 3 or fewer runs), runners thrown out at home $0.3M, runners thrown out on the bases $0.15M and diving catches $0.1M. Special bonuses: walk-off $0.5M, grand slam $0.4M, 3-hit game $0.07M per player, multi-homer game $0.2M, complete game $0.4M, shutout $0.8M, save $0.2M, caught stealing $0.2M each, comeback from 4+ runs down $0.5M, extra-inning win $0.3M. Season awards also pay the player's club (MVP and Cy Young $3M each, each stat title $1M, All-MLB and Gold Glove $0.5M each, Rookie of the Year $1M). Base gate is $1.5M at home and $0.9M on the road, win or lose. From Season 3 on, all game revenue grows in step with the league's average payroll (10% higher than at the start of Season 2 means 10% more revenue). The season is 132 games, all three-game series, five games a week: 7 series against each division rival, 4 against each other team in the league and 3 against each team in the other league. Each league sends its two division winners and one wild card to the playoffs: the division winner with the better record gets a bye, and the other hosts the wild card in a best-of-3 Wild Card Series; then a best-of-5 League Championship Series and a best-of-7 World Series. Ties in the standings are broken by head-to-head record, then run differential. Pitcher stamina: there are no fixed starters or relievers, it depends on how you use them. −3 per batter when he starts the game and −9 per batter in relief, and with runners in scoring position each batter costs 1 more (3 in relief). Recovery depends on his role in his last appearance: after a start he gets +24 on the first day of rest, +30 on the second, +36 on the third and so on (pitching again resets it); after a relief outing he gets +42 a day; each day also adds a random −2 to +2 (−6 to +6 in relief) and form counts too (±2 to 4, ×3 in relief); the maximum is 105. Bear down: for one batter, Control and Stuff +2 at a cost of 5 stamina (15 in relief). Pace yourself: for one batter, Control −2 and Stuff −6 at a cost of only 2 stamina (6 in relief); it does nothing against a grinding hitter. Bullpen warm-up: ordering a warm-up costs 3 stamina and the pitcher is ready after 2 plate appearances; he stays ready for 5 more plate appearances (then another 3 stamina every 5). A pitcher who enters cold loses 5 Control and Stuff for his first 2 batters; pitching changes at the start of an inning and injury replacements are exempt. Once a pitcher's remaining stamina runs out during a game, fatigue costs him 10 per batter. When trailing by 6 or more, a position player can pitch with flat dice (batter Contact and Power and pitcher Control and Stuff are ignored; the batter just gets +5 on both dice), unlimited stamina, and no season stamina used. Grind: before an at-bat the batter can try to wear the pitcher down; he loses 10 Contact and 10 Power for that at-bat, and the pitcher spends 6 stamina on him (15 in relief, 2 batters' worth in the game for a starter), and pacing does not work. Diving: when an infield ball is up to 5 points above the fielder's range, or an outfield ball up to 5 points below or above it, the defense can dive; both sides roll, the hitting side adds 10 for every point beyond the range, and the hitting side wins on a higher roll (a tie is a catch). After an infield dive the fielder still has to beat the batter with his Arm on the throw to first; a diving catch in the outfield lets a runner on third score without a duel; a missed outfield dive turns a double into a triple. A diving fielder then rolls for injury: 1–85 fine, 86–95 leaves the game, 96–98 leaves and misses 1 game, 99 misses 2 games, 100 misses 3 games. Every week each player's training item is rolled and may improve (training never lowers a rating). You can add at most one player per day (free agent, international signing or trade). Age: the chance of a training gain depends on how that rating ranks in the league (20% a week in the bottom 25%, 12% from 25 to 50%, 7% from 50 to 75%, 3.5% from 75 to 90%, 1.5% in the top 10%), halved from 31 to 35, and there are no gains from 36 on. Declines come from monthly aging instead: 25 and under never decline; from 26 to 35 each rating has a 4% chance to drop by 1 every month, 5% at 36, 6% at 37 and 1% more for every year after that (hitters: Contact, Power, Speed, Arm and Range; pitchers: Control, Stuff, stamina maximum and strikeout zone); everyone ages a year each season. Revenue sharing: 20% of every gate goes into a league fund that is split evenly among all teams each month. The rookie draft is held once a year at midseason (40 rookies, worst first-half record picks first every round, up to 3 per team); undrafted rookies leave, and rookies improve more easily in their first year. League aid: each month the three teams with the worst records get $20M, $15M and $10M.${S.LUX ? 'Luxury tax: once the season starts, the old payroll cap becomes a tax line. You can go over it, but every month you pay tax on the amount over (50% on the first 10% over the line, 100% on 10 to 20% over, 150% beyond 20%), taken with the weekly payroll; at the end of each month the tax is split evenly among the teams under the line. Payroll can reach 1.5 times the line (hard cap), you cannot sign players while your cash is negative, and the opening draft still uses a fixed budget. ' : ''}Trades: you can propose one trade a week to one team, up to 3 players a side plus up to $30M in cash; after the trade both teams must meet the roster minimums and the ${S.LUX ? 'hard payroll cap' : 'payroll cap'} and have a catcher. No trades from August 1 through the end of the playoffs; trades open again during the offseason salary phase. After each season salaries adjust automatically based on performance (up to ±25% a year); a team over the cap must release or trade players.</p>
  <h3>Replay challenges</h3><p>After any baserunning duel (steals, throws home, tag plays, the relay to first on a double play and so on), if the two rolls were within 10 points, the losing side can challenge. Each team has 2 challenges per game and keeps them when it wins. On a challenge both sides reroll one die with no Speed or Arm added; the original winner adds his original margin (for example 50 vs 70 gives the original winner +20), the challenger overturns the call with a higher roll, and a tie stands.</p>
  <h3>Hit and run</h3><p>With a runner on first and second base open you can call the hit and run (even with two outs): the runner breaks with the pitch, and the batter loses 2 Contact and 4 Power. An infield ground ball can't be turned into a double play (the runner is safe at second); on a single the runner goes to third, and on a double he scores. The risk: on a strikeout the runner has to beat the catcher on a steal of second, and on a caught fly ball to the outfield he has to beat the outfielder back to first (runner −20); either way, losing means a double play. It pays off more with a fast runner and a batter who isn't a slugger.</p>
  <h3>Power swing</h3><p>Before an at-bat you can call a power swing: Contact −15 and Power +10 for that at-bat. More strikeouts and fewer walks, but more extra-base hits when you make contact. A good gamble with two outs and nobody on, or when you need a big hit.</p>
  <h3>Bunting</h3><p>The ball goes at random toward the first baseman, the third baseman or the catcher, and one die is rolled (no ratings apply). <b>Sacrifice bunt / squeeze</b>: if the roll is inside that fielder's range, the defense can take the out at first or throw to second, third or home to duel the lead runner (runner +20 without a force); outside the range the bunt succeeds, the batter is out and every runner advances. <b>Bunt for a hit</b> (bases empty): the batter's Speed against the fielder's Arm for first base, an infield single if he wins; a roll inside the range means the fielder got to it quickly, Arm +30.</p>
  <h3>Draft</h3><p>The opening draft gives each team $15 to spend on 1–2 star players only, and every team needs 9 position players and 3 pitchers. Before the 3rd inning there is another $10 draft with players up to 4 stars, and before the 5th, 7th, 9th… $10 drafts with players of any star level. Money you don't spend carries over to the next draft (including what's left from the opening draft), so you can save up for a star. A player's stars are his price. The draft snakes, and the team batting first picks first.</p>
  <h3>Changing positions</h3><p>An outfielder playing an unfamiliar outfield spot, or an infielder at an unfamiliar infield spot: low +10, high −10. Switching between infield and outfield, or between catcher and any other position: −20 on both ends. A fielder always keeps at least a 40-point range.</p>
  <h3>Mercy rule</h3><p>A team ahead by 10 after 4 innings, 8 after 5 or 6 after 7 wins right away. If the home team reaches that margin in the bottom half, the game ends at once.</p>
  <h3>Three-way game</h3><p>Each team rolls for its spot in the batting order (top, middle, bottom). The draft snakes and a different team picks first each time: top → middle → bottom for the opening draft, middle → bottom → top before the 3rd, bottom → top → middle before the 5th, and so on. Every inning has three halves (top, middle, bottom). In odd innings top bats against middle, middle against bottom and bottom against top; even innings reverse it, so each team bats once and fields once an inning and faces both other teams. The highest score after 9 innings wins; if first place is tied, only the tied teams play extra innings. The mercy rule uses the lead of first place over second. All three teams get the same budget.</p>
  <h3>Extra innings</h3><p>From the 10th inning on, each half-inning starts with the last batter of the previous inning on second base, until there is a winner. In season mode the playoffs use no ghost runner.</p></div>${S.SAL_CAP_PCT ? '; raises are scaled to 70% for ages 31–35 and 50% from 36 on; a player\'s salary is limited to 15% of next season\'s team payroll cap, and players already above it keep their pay but get no raise' : ''}); a team over the cap must release or trade players.</p>
  <h3>Replay challenges</h3><p>After any baserunning duel (steals, throws home, tag plays, the relay to first on a double play and so on), if the two rolls were within 10 points, the losing side can challenge. Each team has 2 challenges per game and keeps them when it wins. On a challenge both sides reroll one die with no Speed or Arm added; the original winner adds his original margin (for example 50 vs 70 gives the original winner +20), the challenger overturns the call with a higher roll, and a tie stands.</p>
  <h3>Hit and run</h3><p>With a runner on first and second base open you can call the hit and run (even with two outs): the runner breaks with the pitch, and the batter loses 2 Contact and 4 Power. An infield ground ball can't be turned into a double play (the runner is safe at second); on a single the runner goes to third, and on a double he scores. The risk: on a strikeout the runner has to beat the catcher on a steal of second, and on a caught fly ball to the outfield he has to beat the outfielder back to first (runner −20); either way, losing means a double play. It pays off more with a fast runner and a batter who isn't a slugger.</p>
  <h3>Errors</h3><p>Every fielder has an Error rating (1–6): Range decides whether he gets to the ball, Error decides whether he handles it cleanly. A ball that would be an out (second die inside his range) gets one more percentile roll, and a roll at or below the Error rating is an error. +1 at an unfamiliar position and +1 when hurt; in Season mode −1 when hot and +1 when cold; a bloop to the middle infield or shallow center is easier (−1); foul flies are never errors.<br>
  · <b>Outfield drop</b>: batter to first, every runner up one base.<br>
  · <b>Infield fielding error</b> (balls to the first baseman are always fielding errors): batter to first, forced runners move up one base.<br>
  · <b>Infield throwing error</b> (70% of errors in front of the plate and 50% elsewhere in the infield): the first baseman first rolls against his own range to dig it out; inside his range the batter is still out. Outside it the error stands, the ball rolls into foul territory, the batter reaches second and every runner moves up two bases.<br>
  · Scoring: reaching on an error is an at-bat but not a hit, and runs that score because of an error are not RBIs (except a runner from third with fewer than two outs). ERA now uses <b>earned runs</b>: runs by runners who reached on an error, and runs after the inning should have ended, are unearned; runners left on base when a pitcher leaves are charged to him.</p>
  <h3>Power swing</h3><p>Before an at-bat you can call a power swing: Contact −15 and Power +12 for that at-bat, and he swings at everything, so a first die in the walk zone is a strikeout. Batting average drops, strikeouts go up and there are no walks, but more extra-base hits when you make contact. It pays off for power hitters and hurts weak hitters. A good gamble with two outs and nobody on, or when you need a big hit.</p>
  <h3>Bunting</h3><p>The ball goes at random toward the first baseman, the third baseman or the catcher, and one die is rolled (no ratings apply). <b>Sacrifice bunt / squeeze</b>: if the roll is inside that fielder's range, the defense can take the out at first or throw to second, third or home to duel the lead runner (runner +20 without a force); outside the range the bunt succeeds, the batter is out and every runner advances. <b>Bunt for a hit</b> (bases empty): the batter's Speed against the fielder's Arm for first base, an infield single if he wins; a roll inside the range means the fielder got to it quickly, Arm +30.</p>
  <h3>Draft</h3><p>The opening draft gives each team $15 to spend on 1–2 star players only, and every team needs 9 position players and 3 pitchers. Before the 3rd inning there is another $10 draft with players up to 4 stars, and before the 5th, 7th, 9th… $10 drafts with players of any star level. Money you don't spend carries over to the next draft (including what's left from the opening draft), so you can save up for a star. A player's stars are his price. The draft snakes, and the team batting first picks first.</p>
  <h3>Changing positions</h3><p>An outfielder playing an unfamiliar outfield spot, or an infielder at an unfamiliar infield spot: low +10, high −10. Switching between infield and outfield, or between catcher and any other position: −20 on both ends. A fielder always keeps at least a 40-point range.</p>
  <h3>Mercy rule</h3><p>A team ahead by 10 after 4 innings, 8 after 5 or 6 after 7 wins right away. If the home team reaches that margin in the bottom half, the game ends at once.</p>
  <h3>Three-way game</h3><p>Each team rolls for its spot in the batting order (top, middle, bottom). The draft snakes and a different team picks first each time: top → middle → bottom for the opening draft, middle → bottom → top before the 3rd, bottom → top → middle before the 5th, and so on. Every inning has three halves (top, middle, bottom). In odd innings top bats against middle, middle against bottom and bottom against top; even innings reverse it, so each team bats once and fields once an inning and faces both other teams. The highest score after 9 innings wins; if first place is tied, only the tied teams play extra innings. The mercy rule uses the lead of first place over second. All three teams get the same budget.</p>
  <h3>Extra innings</h3><p>From the 10th inning on, each half-inning starts with the last batter of the previous inning on second base, until there is a winner. In season mode the playoffs use no ghost runner.</p></div>`;
}

/* ---------- 擲骰決定先後攻 ---------- */
function vCoin() {
  const s = G.s, c = s.coin, P = s.pending, w = P ? P.team : c.winner, hum = s.human[w];
  const SL = s.n === 3 ? ['Top (bats first, picks first in the opening draft)', 'Mid', 'Bottom (bats last)'] : [s.quick ? 'Visitors (bat first)' : 'Away (picks first in drafts)', 'Home (last at-bat, walk-off chance)'];
  const taken = (c.slots || []).map((t, i) => t == null ? '' : `<div>${SL[i].split(' (')[0]}: <b>${esc(s.names[t])}</b></div>`).join('');
  return `${top(true)}<div class="card" style="max-width:680px"><h2>Roll for ${s.n === 3 ? 'batting order' : 'home and away'}</h2>
  <div class="row" style="gap:24px;margin:10px 0 16px">${E.TEAMS(s).map(t => `<div><div class="mute">${esc(s.names[t])}</div><span class="die ${t === c.rank[0] ? '' : 'r'}">${c.rolls[t]}</span></div>`).join('')}</div>
  ${taken ? `<div style="margin-bottom:10px">${taken}</div>` : ''}
  <p><b>${esc(s.names[w])}</b> chooses ${s.n === 3 ? 'batting order' : 'to bat first or last'}. ${s.n === 3 ? 'The draft snakes, the top team picks first in the opening draft, and the next team leads off each later draft.' : s.quick ? '' : 'The team batting first picks first in every draft.'}</p>
  ${s.quick && hum && (G.tips == null ? ld('yqm_tips') !== false : G.tips !== false) ? '<div class="qtip">💡 <b>Home or away</b>: each team rolls a 100-sided die and the higher roll chooses. The visitors bat first; the home team bats last and can walk it off in the bottom of the 9th. Either choice is fine for a beginner.</div>' : ''}
  ${P && hum ? `<div class="acts">${P.free.map(i => `<button class="${i === 0 ? 'go' : ''}" data-act="coin" data-v="${i}">${SL[i]}</button>`).join('')}</div>` : `<p class="mute">The computer is deciding…</p>`}</div>`;
}

/* ---------- 選秀 ---------- */
function poolRows(s) {
  const d = s.draft, f = G.filter, t = s.pending && s.pending.type === 'draft' ? s.pending.team : 0;
  let ids = (d.offer || s.pool).filter(id => s.pool.includes(id) && PL[id].kind === f.kind && PL[id].st <= d.maxStar);
  if (f.pos !== 'all') ids = ids.filter(id => f.kind === 'F' ? PL[id].pos.includes(f.pos) : PL[id].ty === f.pos);
  if (f.star !== 'all') ids = ids.filter(id => PL[id].st === +f.star);
  const key = { sc: p => -p.sc, sk: p => -p.sk, pw: p => -p.pw, sp: p => -p.sp, ar: p => -p.ar, rng: p => -(p.hi - p.lo), er: p => E.erOf(p), st: p => -p.st, ctl: p => -p.ctl, vel: p => -p.vel, sta: p => -p.sta }[f.sort] || (p => -p.sc);
  ids.sort((a, b) => key(PL[a]) - key(PL[b]));
  const can = s.human[t] && s.pending && s.pending.type === 'draft';
  return `<div class="plist">${ids.map(id => { const p = PL[id], ok = can && E.validPick(s, t, id); return prow(p, { price: `${p.st} less`, btn: ok ? `<button class="go" data-act="pick" data-v="${id}">Pick</button>` : '' }); }).join('') || '<p class="mute" style="padding:10px">No matching players</p>'}</div>`;
}
function midRoster(s, t) {   // 換局選秀：列出這隊所有還能上場的人
  const T = s.teams[t], fs = (k, v) => `<span><i>${k}</i>${v}</span>`;
  const line = (lab, id, stats) => { const p = PL[id]; return `<div class="mrow"><b class="ml">${lab}</b><span class="mn"><span class="stars">${stars(p.st)}</span> ${esc(p.n)} <span class="mute">${p.kind === 'P' ? esc(p.ty) : p.pos.join('/')}</span></span><span class="ms">${stats}</span></div>`; };
  const bat = id => fs('Con', PL[id].sk) + fs('Pow', PL[id].pw) + fs('Spd', PL[id].sp);
  const pit = (id, left) => fs('Sta', left) + fs('Ctl', PL[id].ctl) + fs('Stf', PL[id].vel);
  const spc = T.pitcher ? staPt(s, T.pitcher, T.bf) : null;
  const field = E.SLOTS.filter(k => T.field[k]).map(k => line(ZH[k], T.field[k], bat(T.field[k]))).join('');
  const bench = T.bench.filter(id => PL[id].kind === 'F').map(id => line('Bench', id, bat(id))).join('');
  const cur = T.pitcher ? line('Pitching', T.pitcher, pit(T.pitcher, `${spc.left}/${spc.max}`)) : '';
  const pen = T.pen.map(id => line('Bullpen', id, pit(id, PL[id].sta))).join('');
  const SP = { C: [50, 90], '1B': [76, 60], '2B': [63, 42], '3B': [24, 60], SS: [37, 42], LF: [18, 22], CF: [50, 10], RF: [82, 22] };
  const dia = `<div class="subfield mini">${fieldSVG({})}${E.POS.filter(k => T.field[k]).map(k => { const id = T.field[k], p = PL[id], [lo, hi] = E.fieldRange(p, k), warn = !p.pos.includes(k);
    return `<div class="chip f" style="left:${SP[k][0]}%;top:${SP[k][1]}%"><b>${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${hi - lo}</span></div>`; }).join('')}</div>`;
  return `${dia}<div class="mlist"><div class="mh">Hitters</div>${field}${bench || ''}<div class="mh">Pitchers</div>${cur}${pen || '<div class="mute" style="padding:2px 0">No pitchers in the bullpen</div>'}</div>`;
}
function rosterBox(s, t) {
  const T = s.teams[t], d = s.draft;
  const list = d.kind === 'open' ? T.picks : d.log.filter(x => x.t === t).map(x => x.id);
  return `<div class="card ${tcls(s, t)}"><div class="row" style="justify-content:space-between"><h3>${esc(s.names[t])}<span class="mute" style="font-size:13px;font-weight:500">・${slotLabel(s, t)}</span></h3><span class="money">${T.money}</span></div>
  ${d.kind === 'open' ? budgetLine(s, t) : `<p class="mute">${d.done[t] ? 'Done drafting' : 'Drafting'}</p>`}
  ${d.kind === 'open' ? `<div>${list.length ? list.map(id => `<div><span class="stars">${stars(PL[id].st)}</span> ${esc(PL[id].n)} <span class="mute">${PL[id].kind === 'P' ? esc(PL[id].ty) : PL[id].pos.join('/')}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div>` : list.length ? `<p class="mute">Picked this time: ${list.map(id => esc(PL[id].n)).join(', ')}</p>` : ''}
  ${d.kind === 'open' ? coverage(s, t) : midRoster(s, t)}</div>`;
}
function budgetLine(s, t) {
  const d = s.draft, T = s.teams[t], left = d.needB[t] + d.needP[t];
  if (!left) return `<p class="mute">All 12 spots filled</p>`;
  const up = T.money - left;
  return `<p>Still need <b>${left}</b> more (hitters ${d.needB[t]}, pitchers ${d.needP[t]})<br><span class="${up <= 0 ? 'tired' : 'mute'}">${up <= 0 ? 'Only enough left for 1-star players' : `Enough left for up to ${up} 2-star players`}</span></p>`;
}
function scarcity(s) {
  const d = s.draft; if (!d.offer) return '';
  const left = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'F');
  const rows = E.POS.map(p => {
    const c = left.filter(id => PL[id].pos.includes(p));
    const cls = c.length === 0 ? 'tired' : c.length === 1 ? 'tired' : '';
    return `<div class="hbar" style="grid-template-columns:5.5em minmax(0,1fr)"><span class="${cls}">${ZH[p]} ${c.length}</span><span class="mute" style="font-size:13px">${c.length ? c.map(id => `${esc(PL[id].n)}${PL[id].st === 2 ? '★★' : ''}`).join(', ') : 'No one left, someone else has to fill in (reduced range)'}</span></div>`;
  }).join('');
  const pl = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'P').length;
  return `<div class="card"><h3>Who can still play where</h3><p class="mute" style="font-size:14px">Today's roster: hitters ${(d.offerSize || E.OFFER).F2 + (d.offerSize || E.OFFER).F1}, pitchers ${(d.offerSize || E.OFFER).P2 + (d.offerSize || E.OFFER).P1}. Red means one player or none. Pitchers left: ${pl}.</p>${rows}</div>`;
}
function coverage(s, t) {
  const have = s.teams[t].bench.map(id => PL[id]);
  const miss = E.POS.filter(p => !have.some(x => x.pos.includes(p)));
  return miss.length ? `<p class="mute" style="margin-top:8px">No one can play yet: ${miss.map(p => ZH[p]).join(', ')}</p>` : '';
}
function vDraft() {
  const s = G.s, d = s.draft, f = G.filter, P = s.pending;
  const turn = P && P.type === 'draft' ? P.team : null;
  const hum = turn != null && s.human[turn];
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all'].concat(['K King', 'Power', 'Wild Fire', 'Control', 'Finesse', 'Sinkerball', 'Groundball', 'Flyball', 'Average'].filter(t => (d.offer || s.pool).some(id => s.pool.includes(id) && PL[id].kind === 'P' && PL[id].ty === t)));   // 只列出目前選得到的類型
  const me = turn != null && hum ? turn : (s.human[0] ? 0 : 1), MT = s.teams[me];
  const dstat = `<div class="dstat ${turn == null ? '' : tcls(s, turn)}"><b>${turn == null ? '' : hum ? `Your pick, ${esc(s.names[turn])}` : `${esc(s.names[turn])} is picking…`}</b><span>${esc(s.names[me])}: <b class="num">$${MT.money}</b> left${d.kind === 'open' ? ` · need hitters ${d.needB[me]}, pitchers ${d.needP[me]}${MT.money - d.needB[me] - d.needP[me] > 0 ? ` · can buy ${MT.money - d.needB[me] - d.needP[me]} 2-star players` : ' · only 1-star players affordable'}` : ''}</span></div>`;
  return `${top(true, true)}${dstat}${s.phase === 'draft' && d.kind === 'mid' ? `<div class="midboard">${lineScore(s)}</div>` : ''}
  <div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${esc(d.label)}</h2><span class="mute">${d.kind === 'open' ? 'Only some players are available in the opening draft; once taken, they\'re gone' : `Up to ${d.maxStar} stars this round`} · snake draft · ${esc(s.names[d.first])} pick first</span></div>
  <div class="prompt dturn" style="font-size:20px">${turn == null ? '' : hum ? `<b>${esc(s.names[turn])}</b>, your pick` : `${esc(s.names[turn])} (computer) is picking…`}</div></div>
  <div class="grid2"><div>
    <div class="row" style="margin-bottom:8px">
      <button class="${f.kind === 'F' ? 'go' : ''}" data-act="fk" data-v="F">Hitters</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="fk" data-v="P">Pitchers</button>
      <select id="fstar" aria-label="Stars">${['all', 6, 5, 4, 3, 2, 1].filter(x => x === 'all' || x <= d.maxStar).map(o => `<option value="${o}" ${String(f.star) === String(o) ? 'selected' : ''}>${o === 'all' ? 'All stars' : o + ' stars this round'}</option>`).join('')}</select>
      <select id="fsort" aria-label="Sort">${(f.kind === 'F' ? [['sc', 'Overall'], ['sk', 'Contact'], ['pw', 'Power'], ['sp', 'Speed'], ['ar', 'Arm'], ['rng', 'Range'], ['er', 'Fewest errors']] : [['sc', 'Overall'], ['ctl', 'Control'], ['vel', 'Stuff'], ['sta', 'Stamina']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>By ${l}</option>`).join('')}</select>
    </div>
    ${hum && !(d.offer || s.pool).some(id => PL[id].kind === f.kind && E.validPick(s, turn, id)) && (d.offer || s.pool).some(id => E.validPick(s, turn, id)) ? `<p class="prompt">${f.kind === 'F' ? 'Hitters are full or unaffordable; pick from the Pitchers tab.' : 'Pitchers are full or unaffordable; pick from the Hitters tab.'} <button class="go" data-act="fk" data-v="${f.kind === 'F' ? 'P' : 'F'}">Switch</button></p>` : ''}
    <div class="fchips" role="group" aria-label="${f.kind === 'F' ? 'Position' : 'Type'} filter">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="fpos" data-v="${o}">${o === 'all' ? 'All' : f.kind === 'F' ? o : esc(o)}</button>`).join('')}</div>
    <div class="pool scroll">${poolRows(s)}</div>
    ${hum && d.kind === 'mid' ? `<p style="margin-top:10px"><button class="warn" data-act="pass">End my draft</button> <span class="mute">New hitters start on the bench; bring them in with Substitutions during the game.</span></p>` : ''}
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
  return `${top(true)}<h2>${esc(s.names[t])}: set the batting order and positions</h2>
  <p class="mute">Changing a position swaps with whoever was playing there. Red numbers mean an unfamiliar position with the range already reduced.</p>
  <div class="grid2"><div class="card scroll"><table class="t"><thead><tr><th>#</th><th class="l">Player</th><th class="l">Pos</th><th>Range</th><th>Con/Pow/Spd</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="card"><h3>Starting pitcher</h3>${pitchers.map(id => `<label style="display:block;padding:6px 0"><input type="radio" name="sp" value="${id}" ${id === L.sp ? 'checked' : ''}> <b>${esc(PL[id].n)}</b> <span class="mute">${esc(PL[id].ty)}・${playerStats(PL[id])}</span></label>`).join('')}
  <div class="row" style="margin-top:12px"><button data-act="luauto">Auto</button><button class="go" data-act="luok">Done, play ball</button></div></div></div>`;
}

/* ---------- 比賽 ---------- */
/* 投手體力條：剩餘人次 ÷ 體力，低於 50% 變黃、低於 30% 變紅 */
function staBar(label, rem, max, zone) {
  const f = max > 0 ? Math.max(0, Math.min(1, rem / max)) : 0, cls = zone != null ? (zone >= 2 ? 'sred' : zone === 1 ? 'syel' : '') : f < 0.3 ? 'sred' : f < 0.5 ? 'syel' : '';
  return `<div class="bar ${cls}"><span>${label}</span><u><i style="width:${Math.round(f * 100)}%"></i></u><span class="num">${Math.max(0, rem)}</span></div>`;
}
function bar(label, v, mx) { return `<div class="bar"><span>${label}</span><u><i style="width:${Math.max(0, Math.min(100, v * 100 / (mx || 50)))}%"></i></u><span class="num">${v}</span></div>`; }
const T = () => fast() ? 0.35 : 1;
function diceView() { return window.YQA.panel(G.cur, G.animNow, T()); }
function logText(e) {
  if (e.k === 'pa') return e.bunt ? `${e.batter} ${e.drag ? 'Bunt for a hit' : e.squeeze ? 'Squeeze' : 'Sacrifice bunt'}` : `${e.batter}${e.power ? ' (power swing)' : e.grind ? ' (grind)' : e.hnr ? ' (hit and run)' : ''} vs ${e.pitcher}${e.focus ? ' (bearing down)' : e.eco ? ' (pacing)' : ''}: ${e.text}`;
  if (e.k === 'duel') return `${e.what}: ${e.runner} ${e.win ? 'safe' : 'Out'} (${e.ra + e.att} vs ${e.rd + e.dfn}${e.ovr ? ', overturned on challenge' : ''})`;
  if (e.k === 'bunt') return `Bunt toward ${ZH[e.pos]} (${e.x}, range ${e.lo}–${e.hi})`;
  return e.text || '';
}
function logCls(e) { return e.k === 'half' || e.k === 'end' || e.k === 'final' ? 'half' : e.k === 'run' ? 'run' : e.k === 'duel' ? (e.win ? 'good' : 'bad') : e.cls || ''; }
function reviewView(s) {
  const R = s.rev, safe = R.win, lab = `Call: ${esc(PL[R.runner].n)} ${safe ? 'safe' : 'Out'} (${R.tot[0]} vs ${R.tot[1]}). Challenge the call?`;
  const btn = t => { const mine = t === R.loser, ok = mine && s.human[t] && s.revLeft[t] > 0;
    return `<button class="${ok ? 'go' : ''}" data-act="rev" data-v="${t}" ${ok ? '' : 'disabled'}>${esc(s.names[t])} challenge<small>${mine ? `left: ${s.revLeft[t]}` : 'call went their way'}</small></button>`; };
  return `<div class="prompt">${lab}</div><div class="acts">${s.human[R.loser] ? `<button data-act="revno">No challenge, continue</button>` : ''}${btn(R.off)}${btn(R.def)}</div>
  <p class="mute" style="margin:6px 0 0">On a challenge both teams reroll one die with no Speed or Arm added; the original winner adds this play's margin (${Math.abs(R.tot[0] - R.tot[1])}). The challenger overturns the call with a higher roll. 2 per team per game, and you keep it when you win.${s.human[R.loser] ? '' : 'The computer is deciding whether to challenge…'}</p>`;
}
function actionsView() {
  const s = G.s, P = s.pending;
  if (s.rev && !G.busy && G.seen >= (s.rev.evn || s.evn)) return reviewView(s);
  if (s.phase === 'final' && !G.busy && G.seen >= s.evn) return `<div class="prompt">Game over: ${esc(s.names[s.result.winner])} win</div><div class="acts"><button class="go" data-act="showfinal">See the result</button></div>`;
  if (s.phase === 'draft' && !G.busy && G.seen >= s.evn) return `<div class="prompt">Half-inning over! Up next: the draft before Inning ${s.inning}</div><div class="acts"><button class="go" data-act="todraft">Go to the draft</button></div>`;
  if (!P || G.busy) return `<p class="mute">${G.busy ? '…' : ''}</p>`;
  const who = esc(s.names[P.team]);
  if (P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady) {
    const d = E.defT(s);
    return `${quickTip(s, P)}<div class="prompt">${esc(s.names[d])} on defense: now's the time to change pitchers or adjust the defense. Pitch when ready.</div><div class="acts"><button class="go" data-act="pitchgo">Pitch to the next batter: ${esc(PL[E.curBatter(s)].n)}</button>${E.focusOK(s, d) ? `<button data-act="pfocus">🎯 Bear down<small>Control, Stuff +${E.FOCUS_UP} · costs 5 stamina for this batter (15 in relief)</small></button><button data-act="peco">🍃 Pace yourself<small>Control −${E.ECO_CTL}, Stuff −${E.ECO_VEL} · only 2 stamina for this batter (6 in relief), no effect against a grinding hitter</small></button>` : ''}<button data-act="ibb">Intentional walk<small>Walk ${esc(PL[E.curBatter(s)].n)}</small></button></div>${alignCtl(s, d)}`;
  }
  if (!s.human[P.team]) return `<p class="mute">${who} (computer) is thinking…</p>`;
  const lab = { offense: `${who} batting: choose your play for this at-bat`, dsteal_def: `${who} on defense: double steal, how do you handle it?`, bunt_def: `${who} on defense: the bunt is in range, where do you throw?`, go_def: `${who} on defense: infield ground ball, where do you throw?`, go_run: `${who} batting: infield ground ball! Send the runner from third?`, tag: `${who}: caught in the outfield, tag up?`, extra: `${who}: base hit! Send the lead runner for an extra base?`, batter3: `${who}: over the right fielder's head, does the batter go for third?`, dive: `${who} on defense: hard-hit ball, dive for it?` , injsub: `${who}: ${P.inj} is hurt and leaves the game; pick a bench player to replace him${P.pos}` }[P.type] || '';
  const btn = o => `<button class="${o.a === 'bat' || o.a === true || o.a === 'first' ? 'go' : ''}" data-act="do" data-v='${esc(JSON.stringify(o.a))}'>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.p != null ? `<small>${o.bunt && o.bunt !== 'bunthit' ? 'Bunt out of range' : 'Success'} about ${pct(o.p)}</small>` : ''}</button>`;
  return `${quickTip(s, P)}<div class="prompt">${lab}</div><div class="acts">${P.options.map(btn).join('')}</div>`;
}
function manageBtns() {
  const s = G.s; if (!E.canManage(s) || G.busy) return '';
  const out = [];
  const dT = E.defT(s), DT = s.teams[dT];
  if (s.human[dT] && DT.bf >= PL[DT.pitcher].sta) out.push(`<span class="tired">${s.mode === 'pvp' ? esc(s.names[dT]) + '\'s ' : ''}pitcher is out of stamina, ${DT.pen.length ? 'consider a change' : 'the bullpen is empty; add pitchers in the next draft'}</span>`);
  for (const t of E.TEAMS(s)) {
    if (!s.human[t]) continue;
    const T = s.teams[t];
    if (t === E.defT(s) && s.pending && s.pending.type === 'offense' && s.human[s.pending.team]) out.push(`<button data-act="ibb">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}Intentional walk</button>`);
    if (E.posPitchOK(s, t) && !E.isPP(T.pitcher)) out.push(`<button data-act="mpp" data-v="${t}">Position player pitches<small>When down by 6 or more</small></button>`);
    if (t === E.defT(s) && T.pen.length) {
      const ws = E.warmOK(s) ? T.pen.map(id => [id, E.warmState(s, t, id)]).filter(x => x[1].st !== 'cold') : [];
      out.push(`<button data-act="mpitch" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}${E.warmOK(s) ? 'Pitching change / warm-up' : 'Pitching change'} (${T.pen.length})${ws.length ? `<small>${ws.map(([id, w]) => `${esc(PL[id].n)} ${w.st === 'ready' ? '✅ready' : `🔥${w.need} PA to go`}`).join(', ')}</small>` : ''}</button>`);
    }
    if (T.bench.filter(id => PL[id].kind === 'F').length || t === E.defT(s)) out.push(`<button data-act="msub" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + ': ' : ''}Subs · positions</button>`);
  }
  return out.length ? `<div class="row" style="margin-top:8px">${out.join('')}</div>` : '';
}
function today(s, t, id, lab) {
  const x = s.box.bat[t] && s.box.bat[t][id];
  if (!x || !(x.ab || x.bb)) return `<div class="st td">${lab}: no at-bats yet</div>`;
  const ex = [x.hr ? `${x.hr} HR` : '', x.rbi ? `${x.rbi} RBI` : '', x.bb ? `${x.bb} BB` : '', x.k ? `${x.k} K` : ''].filter(Boolean).join('・');
  return `<div class="st td">${lab}: ${x.ab}-for-${x.h}${ex ? '・' + ex : ''}</div>`;
}
function onDeck(s, t, shift) {
  const T = s.teams[t];
  const row = (k, lab) => { const id = T.order[(T.li + k + (shift || 0) + 18) % 9], p = PL[id], x = s.box.bat[t] && s.box.bat[t][id];
    return `<div class="od"><span class="mute">${lab}</span><b>${esc(p.n)}<small class="mute">${p.b === 'L' ? ' L' : p.b === 'S' ? ' S' : ' R'}</small></b><span class="odst"><span><i>Con</i>${p.sk}</span><span><i>Pow</i>${p.pw}</span><span><i>Spd</i>${p.sp}</span><span class="mute">${x && (x.ab || x.bb) ? `${x.h}/${x.ab}` : '—'}</span></span></div>`; };
  return `<div class="ondeck">${row(1, 'On deck')}${row(2, 'In the hole')}</div>`;
}
function alignTag(s, d) {
  if (!E.alignOK(s)) return '';
  const A = E.align(s, d), t = [A.of === 'in' ? 'OF in' : A.of === 'back' ? 'OF back' : '', A.inf ? 'IF in' : ''].filter(Boolean);
  return t.length ? `<span class="altag">${t.join('・')}</span>` : '';
}
function alignCtl(s, d) {
  if (!E.alignOK(s) || !s.human[d]) return '';
  const A = E.align(s, d), canIn = s.bases[2] && s.outs < 2;
  const b = (k, v, lab, on, tip) => `<button class="${on ? 'go' : ''}" data-act="align" data-v="${k}:${v}" title="${tip}">${lab}</button>`;
  return `<div class="alctl"><span class="mute">Outfield</span><span class="seg">${b('of', 'n', 'normal', A.of === 'n', '')}${b('of', 'in', 'in', A.of === 'in', 'Range low −10, high −10; throws to the infield +30')}${b('of', 'back', 'back', A.of === 'back', 'Range low +15, high +10')}</span>
  ${canIn ? `<span class="mute">Infield</span><span class="seg">${b('inf', '0', 'normal', !A.inf, '')}${b('inf', '1', 'in', A.inf, 'Range low/high −5; throws home on grounders +30')}</span>` : ''}
  <small class="mute">${A.of === 'in' ? 'Outfield in: low −10, high −10, throws to the infield +30' : A.of === 'back' ? 'Outfield back: low +15, high +10' : ''}${A.inf ? `${A.of !== 'n' ? '; ' : ''}Infield in: low/high −5, throws home +30` : ''}</small></div>`;
}
/* 季賽投手體力：比賽裡顯示真正的體力點數（先發每位打者 −1、後援 −3），不換算成「能投幾人」 */
function staPt(s, id, bf) {
  const S0 = s.season;
  if (S0 && S0.sta0 && S0.sta0[id] != null) { const c = (S0.cost && S0.cost[id]) || 1, mx = S0.sta0[id]; return { left: Math.max(0, SX(mx - bf * c)), max: SX(mx), c: c * 3 }; }
  return { left: Math.max(0, Math.round(PL[id].sta - bf)), max: PL[id].sta, c: 1 };
}
const staNote = sp => sp.c > 3 ? ` (relief, per batter: −${sp.c})` : '';
function lineupView(s, o, d, btId, pt, bfShow, tired) {
  const O = s.teams[o], cur = O.order.indexOf(btId);
  const posOf = id => { const k = Object.keys(O.field).find(k => O.field[k] === id); return k ? ZH[k] : ''; };
  const rows = O.order.map((id, i) => { const p = PL[id], x = s.box.bat[o] && s.box.bat[o][id], on = i === cur, nx = i === (cur + 1) % 9;
    const tdy = x && (x.ab || x.bb) ? `${x.h}/${x.ab}${x.hr ? `・${x.hr} HR` : ''}${x.bb ? `・${x.bb}BB` : ''}` : '—';
    return `<div class="lur ${on ? 'lon' : ''}"><span class="lno">${i + 1}</span><b class="lnm">${esc(p.n)}${fIc(s, id)}<small class="mute"> ${p.b === 'L' ? 'L' : p.b === 'S' ? 'S' : 'R'}・${posOf(id)}</small></b><span class="lst"><i>Con</i>${p.sk}<i>Pow</i>${p.pw}<i>Spd</i>${p.sp}</span><span class="ltd">${on ? '<em class="lcur">At bat</em>' : nx ? '<em class="mute">On deck</em>' : ''} ${tdy}</span></div>`; }).join('');
  return `<div class="card lucard ${tcls(s, o)}"><h3>${esc(s.names[o])} lineup</h3><div class="lulist">${rows}</div></div>
  <div class="card lucard ${tcls(s, d)}"><h3>${esc(s.names[d])} pitcher: ${esc(pt.n)}</h3><p class="mute" style="margin:0">${esc(pt.ty)}・${pt.role === 'Hitters' ? `${bfShow} batters faced · unlimited stamina` : (() => { const sp = staPt(s, s.teams[d].pitcher, bfShow); return s.season ? `Faced ${bfShow} batters · stamina ${sp.left}/${sp.max}${staNote(sp)}` : `Faced ${bfShow}/${pt.sta} batters`; })()}${tired} · K 1–${pt.tb.K[1]} · BB ${pt.tb.BB[0]}–100 · IF ${zInf(pt.tb)} · OF ${zOf(pt.tb)}</p>${zoneStrip(pt.tb)}</div>`;
}
function vPlay() {
  const s = G.s;
  /* 畫面還在播上一個半局的最後動作時，用那個半局結束當下的樣子顯示（引擎已經先換局了） */
  const pe = s.ev.find(e => e.n > G.seen && e.k === 'end' && e.snap) || (s.phase === 'draft' ? [...s.ev].reverse().find(e => e.k === 'end' && e.snap) : null), sn = pe && G.seen >= 0 ? pe.snap : null;   // 等待進入局間選秀：顯示剛結束那半局
  const o = sn ? sn.off : E.offT(s), d = sn ? sn.def : E.defT(s), O = s.teams[o], Dt = s.teams[d];
  const btId = sn ? sn.bt : E.curBatter(s), bt = PL[btId], pt = PL[sn ? sn.p : Dt.pitcher];
  const [ctl, vel, over] = sn ? [Math.max(1, pt.ctl - 10 * Math.min(1, sn.over)), Math.max(1, pt.vel - 10 * Math.min(1, sn.over)), sn.over] : E.fatigue(s, d);
  const fieldIds = sn ? sn.field : Dt.field, bfShow = Math.round(sn ? sn.bf : Dt.bf), outsN = sn ? sn.outs : s.outs, basesV = sn ? sn.bases : s.bases;
  const innLab = sn ? `${sn.hn} ${sn.inning}` : `${halfZh(s)} ${s.inning}`;
  const fielders = {}; for (const p of E.POS) fielders[p] = PL[fieldIds[p]].n; fielders.P = pt.n;
  const ballSvg = window.YQA.ballSVG(G.cur, G.animNow, T(), FP, G.cur ? G.cur.n : 0);
  const shown = s.ev.filter(e => e.n <= G.seen).slice(-80).reverse();
  const outs = `<span class="outs">${[0, 1, 2].map(k => `<i class="${k < outsN ? 'on' : ''}"></i>`).join('')}</span>`;
  const tired = over > 0 ? ` <span class="tired">fatigue −${Math.min(10 * over, 99)}</span>` : '';
  const badC = !sn && E.badCatcher(s, d) ? ` <span class="tired" title="Not a natural catcher">non-catcher catching, Control −${E.BAD_C}</span>` : '';
  const vo = sn ? sn.off : s._vo != null && s.order.includes(s._vo) ? s._vo : o, vc = SLOTHEX[slotOf(s, vo)];
  try { document.body.style.setProperty('--offc', vc); document.body.classList.add('offtint'); } catch (e) { }
  return `${top(true, true)}
  <div class="offband" style="--offc:${vc}"><span class="dot"></span><b>${esc(s.names[vo])}</b> batting<span class="mute"> · ${esc(s.names[vo === o ? d : E.defT(s)])} in the field</span></div>
  <div class="play">
  <div class="a-board">${lineScore(s)}</div>
  <div class="a-sb sbug">${s.order.map(t => `<span class="tchip ${tcls(s, t)} ${o === t ? 'off' : ''}">${esc(s.names[t])} <b class="num">${s.score[t]}</b></span>`).join('')}<span class="inn">${innLab.replace(' ', '')}</span>${outs}</div>
  <div class="a-field field">${fieldSVG({ align: E.alignOK(s) ? E.align(s, d) : null, runners: basesV.map(id => id ? PL[id].n : null), fielders, ballSvg, runColor: SLOTHEX[slotOf(s, o)], fieldColor: SLOTHEX2[slotOf(s, d)] })}
    <div class="sit">${innLab} · Outs ${outs}${alignTag(s, d)}</div></div>
  <div class="a-who who"><div class="pcard ${tcls(s, o)}"><div class="nm">${esc(bt.n)}${fIc(s, btId, 1)} <small class="mute">${bt.b === 'L' ? 'Bats L' : bt.b === 'S' ? 'Bats S' : 'Bats R'}</small></div>${bar('Contact', bt.sk)}${bar('Power', bt.pw)}${bar('Speed', bt.sp, s.season && LGID === 'tw' ? 80 : 50)}</div>
    <div class="pcard ${tcls(s, d)}"><div class="nm">${esc(pt.n)}${fIc(s, sn ? sn.p : Dt.pitcher, 1)}</div>${bar('Control', ctl)}${bar('Stuff', vel)}${pt.role === 'Hitters' ? '' : (() => { const sp = staPt(s, sn ? sn.p : Dt.pitcher, bfShow); return staBar('Stamina', sp.left, sp.max, E.staZone(s, d)); })()}<div class="st">${pt.role === 'Hitters' ? `${bfShow} batters faced · unlimited stamina` : (() => { const sp = staPt(s, sn ? sn.p : Dt.pitcher, bfShow); return s.season ? `${bfShow} batters · stamina ${sp.left}/${sp.max}${sp.c > 1 ? ` · −${sp.c}` : ''}` : `${bfShow}/${pt.sta} batters`; })()}${tired}${badC}</div></div></div>
  <div class="a-dice offdice" style="--offc:${vc}"><span class="offtag">${esc(s.names[vo])} batting</span>${diceView()}</div>
  <div class="a-act card ${s.pending ? tcls(s, s.pending.team) : ''}">${actionsView()}${s.rev ? '' : manageBtns()}${PVPG && G.pvp && s.phase !== 'final' ? '<div style="text-align:right;margin-top:8px"><button class="pvpauto" data-act="pvpauto" style="font-size:13px;padding:4px 10px;min-height:0;width:auto">⏩ Sim the rest of the game</button></div>' : ''}</div>
  <div class="a-lu">${lineupView(s, o, d, btId, pt, bfShow, tired + badC)}</div>
  <div class="a-tools row"><span class="mute">${esc(s.names[o])} batting · ${esc(s.names[d])} in the field</span>
    <span class="row"><button class="ghost" data-act="snd">${window.YQA.Snd.on ? 'Sound: on' : 'Sound: off'}</button><button class="ghost" data-act="sbg">${window.YQA.Snd.bgOn ? 'Crowd: on' : 'Crowd: off'}</button><button class="ghost" data-act="speed">${fast() ? 'Speed: fast' : 'Speed: normal'}</button></span></div>
  <div class="a-log log" aria-live="polite">${shown.map(e => `<div class="${logCls(e)}">${esc(logText(e))}</div>`).join('')}</div>
  </div>`;
}

/* ---------- 換人對話框 ---------- */
/* ---------- 回報問題（Email） ---------- */
const BUG_MAIL = 'cchengkuang@gmail.com';
function bugInfo() {
  const L = [], s = G.s;
  L.push(`Version: ${UPDATES[0][0]}`, `Screen: ${G.view}`);
  try { L.push(`Device: ${navigator.userAgent}`, `Screen size: ${window.innerWidth}x${window.innerHeight}`); } catch (e) { }
  if (s) {
    L.push(`Mode: ${s.season ? 'season' : s.mode}${s.mode === 'cpu' && !s.season ? ` (${lvName(s.level, isSG(s))})` : ''} · phase ${s.phase} · ${E.halfName(s)} ${s.inning} · ${s.outs} out`);
    L.push(`Score: ${s.order.map(t => `${s.names[t]} ${s.score[t]}`).join(', ')}`);
    if (s.pending) L.push(`Waiting: ${s.pending.type} (${s.names[s.pending.team] || ''})`);
    const ev = s.ev.slice(-10).map(logText).filter(Boolean);
    if (ev.length) L.push('Recent events:', ...ev.map(x => '・' + x));
  }
  if (G.L) { const Lg = G.L; L.push(`Season: Season ${Lg.year}・${Lg.phase}・Game ${Lg.day + 1} · cash ${$M(Math.round(Lg.teams[Lg.human].cash))} · salary ${$M(S.payroll(Lg, Lg.human))}`); }
  if (G.lastErr) L.push(`Error: ${G.lastErr}`);
  return L.join('\n');
}
function bugMailto(info) {
  const body = `What happened? (please describe it here)\n\n\n\n---- Game info added automatically, please don't delete ----\n${info}`.slice(0, 1700);
  return `mailto:${BUG_MAIL}?subject=${encodeURIComponent('Dice Skipper bug report')}&body=${encodeURIComponent(body)}`;
}
function bugModal() {
  const info = bugInfo();
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>🐞 Report a problem</h2>
  ${G.lastErr ? `<p class="tired">The game just hit an error; the error message is attached below.</p>` : ''}
  <p>"Send by email" opens your mail app with the game info already filled in; just describe what happened and send it.</p>
  <p class="mute">If your mail app won't open, tap "Copy info" and send it to <b>${BUG_MAIL}</b>.</p>
  <textarea readonly rows="7" style="width:100%;font-size:13px" aria-label="Game info">${esc(info)}</textarea>
  <div class="row" style="margin-top:12px"><a class="btn go" href="${esc(bugMailto(info))}" target="_blank" rel="noopener">Send by email</a><button data-act="bugcopy">Copy info</button><button data-act="close">Close</button></div></div></div>`;
}
/* ---------- 存檔備份：匯出／匯入（換電腦接著玩） ---------- */
const BK_APP = 'yq-cpbl', BK_KEYS = ['yqm2_season', 'yqm2_save', 'yqm_prog', 'yqm_prog_sg', 'yqm_libs', 'yqm_name', 'yqm_speed', 'yqm_snd', 'yqm_tw_season', 'yqm_lg'];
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
  else throw new Error('That\'s not a Dice Skipper save code');
  const o = JSON.parse(json);
  if (o.app !== BK_APP || !o.data) throw new Error('This save is from a different edition');
  return o;
}
async function bkImport(code) {
  try {
    const o = await bkRead(code);
    for (const k of BK_KEYS) { if (o.data[k] != null) localStorage.setItem(k, o.data[k]); else localStorage.removeItem(k); }
    if ((o.data.yq_lg ? JSON.parse(o.data.yq_lg) : 'cpbl') !== (LGID || 'cpbl') && LGS.length) { location.reload(); return; }   // 匯入的存檔用的是另一個聯盟：重新載入
    G.L = loadL(); G.L0 = null; G.modal = null; G.view = 'home';
    toast(`Imported the save from ${new Date(o.at).toLocaleString()}`);
  } catch (e) { G.bk = Object.assign(G.bk || {}, { err: 'Import failed: ' + (e.message || e) }); render(); }
}
function bkModal() {
  const b = G.bk || {};
  const L = loadL(), sv0 = ld('yqm2_save');
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>💾 Back up saves</h2>
  <p>Your progress is stored in this device's browser and doesn't sync between devices. To keep playing on another device, export it here and import it under Back up saves on the other device.</p>
  <p class="mute">Current saves: ${L ? `season ${esc(L.teams[L.human].name)} Season ${L.year}` : 'no season'}${sv0 ? `, game in progress ${esc(sv0.names[0])} vs ${esc(sv0.names[1])}` : ''}</p>
  <h3>Export</h3>
  <div class="row"><button class="go" data-act="bkdl" ${b.code ? '' : 'disabled'}>Download save file</button><button data-act="bkcopy" ${b.code ? '' : 'disabled'}>Copy save code</button></div>
  <textarea id="bkout" readonly rows="3" style="width:100%;font-size:12px;margin-top:8px" aria-label="Save code">${b.code ? esc(b.code) : 'Generating…'}</textarea>
  <p class="mute">If download or copy doesn't work, select the whole code above and send it to yourself by email or chat.</p>
  <h3>Import</h3>
  <p class="tired">Importing replaces all progress on this device.</p>
  <div class="row"><label class="btn">Choose a save file<input type="file" id="bkfile" accept=".txt,text/plain" style="display:none"></label></div>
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
    const wm = E.warmOK(s), top = !s.hs || s.pa === s.hs.pa, nW = wm ? T.pen.filter(id => E.warmState(s, m.t, id).st !== 'cold').length : 0;
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}: pitching change</h2>
    <p class="mute">Now pitching: ${esc(PL[T.pitcher].n)}, ${(() => { const sp = staPt(s, T.pitcher, T.bf); return s.season ? `Faced ${Math.round(T.bf)} batters, stamina left ${sp.left}/${sp.max}${staNote(sp)}` : `Faced ${Math.round(T.bf)}/${PL[T.pitcher].sta} batters`; })()}. A pitcher who comes out can't return.</p>
    ${wm ? `<p class="mute sm">🔥 Warm-up: costs 3 stamina, ready after ${E.WARM_NEED} plate appearances; stays ready for ${E.WARM_KEEP} plate appearances, then another 3 stamina every ${E.WARM_KEEP} until he enters or sits down. A pitcher who enters before he's warm costs one batter of Control and Stuff −${E.COLD_PEN} per missing plate appearance (a cold pitcher: ${E.WARM_NEED} batters). ${top ? '<b>It\'s the start of an inning, so no warm-up is needed.</b>' : ''}Up to ${E.WARM_MAX}.</p>` : ''}
    <div class="penl">${T.pen.map(id => { const p = PL[id], w = wm ? E.warmState(s, m.t, id) : null;   // 每位投手一列，資料自動換行，不用左右捲動
      const wst = !wm ? '' : w.st === 'ready' ? `<span class="pos">✅ ready (${w.left} PA until the next point)</span>` : w.st === 'warming' ? `<span>🔥 warming (${w.need} PA to go)</span>` : `<span class="mute">❄️ cold</span>`;
      const wbtn = !wm ? '' : w.st === 'cold' ? `<button data-act="pwarm" data-v="${id}" ${nW >= E.WARM_MAX ? 'disabled' : ''}>Warm up</button>` : `<button data-act="psit" data-v="${id}">Sit down</button>`;
      return `<div class="penr"><div class="peni"><div><span class="stars">${stars(p.st)}</span> <b>${esc(p.n)}</b>${fIc(s, id, 1)} <span class="mute">${esc(p.ty)}</span> ${wst}</div>
        <div class="pens"><span>Sta <b>${s.season && s.season.sta0 && s.season.sta0[id] != null ? `${SX(s.season.sta0[id])}` : p.sta}</b>${s.season && s.season.sta0 ? `<small class="mute"> (relief −9 per batter, about ${Math.floor(p.sta)} batters)</small>` : ''}</span><span>Ctl <b>${p.ctl}</b></span><span>Stf <b>${p.vel}</b></span><span>K 1–${p.tb.K[1]}</span><span>BB ${p.tb.BB[0]}–100</span><span>IF ${zInf(p.tb)}</span><span>OF ${zOf(p.tb)}</span></div></div>
        <div class="penb">${wbtn}<button class="go" data-act="dopitch" data-v="${id}">Bring in${wm && !top && w.st !== 'ready' ? `<small>first ${w.st === 'warming' ? w.need : E.WARM_NEED} batters −${E.COLD_PEN}</small>` : ''}</button></div></div>`; }).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="go" data-act="close">Back to field</button><button data-act="pcancel" ${m.snap && m.snap.evn !== s.evn ? '' : 'disabled'}>Cancel</button><span class="mute sm">Cancel undoes the warm-ups and sit-downs you did in this window</span></div></div></div>`;
  }
  if (m.kind === 'pp') {
    const fs = T.bench.filter(id => PL[id].kind === 'F');
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}: position player pitching</h2>
    <p class="mute">Pick a position player from the bench to pitch. Position players pitch with flat dice: batter Contact and Power and pitcher Control and Stuff are ignored, and the batter gets +5 on both dice. He has unlimited stamina and uses no season stamina. The pitcher he replaces can't return; you can still bring in a real pitcher from the bullpen later.</p>
    <div class="plist">${fs.map(id => prow(PL[id], { btn: `<button class="go" data-act="dopp" data-v="${id}">Pitch</button>` })).join('') || '<p class="mute">No position players on the bench</p>'}</div>
    <p style="margin-top:12px"><button data-act="close">Cancel</button></p></div></div>`;
  }
  const posOf = id => Object.keys(T.field).find(k => T.field[k] === id);
  const bench = T.bench.filter(id => PL[id].kind === 'F');
  const SPOT = { C: [50, 91], '1B': [73, 62], '2B': [62, 45], '3B': [27, 62], SS: [38, 45], LF: [20, 27], CF: [50, 14], RF: [80, 27], DH: [14, 91] };
  const chip = (id, i) => {
    const p = PL[id], pos = posOf(id), on = s.bases.indexOf(id), [x, y] = SPOT[pos];
    const warn = pos !== 'DH' && !p.pos.includes(pos);
    return `<div class="chip f${G.sel === 'f' + i ? ' sel' : ''}" style="left:${x}%;top:${y}%" data-act="slot" data-v="${i}" data-drag="f${i}" data-drop="${i}">
      <b>${i + 1}. ${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${ZH[pos].replace('手', '')}${pos !== 'DH' ? ' ' + rngW(p, pos) : ''}</span>
      <span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span>${on >= 0 && m.t === E.offT(s) ? `<i class="onb">on ${E.BASE_ZH[on]}</i>` : ''}</div>`;
  };
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card subcard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(s.names[m.t])}: subs · positions</h2><button class="go" data-act="close">Done</button></div>
  <p class="mute" style="margin:6px 0 10px;font-size:14px">Drag a bench player onto a player on the field to substitute (pinch hitter, pinch runner or defensive sub); drag two players on the field onto each other to swap positions. On a phone, press and hold a player before dragging (a plain swipe scrolls the page), or tap once and then tap the target. Players who come out can't return. Numbers are Con/Pow/Spd/Arm; red means an unfamiliar position.</p>
  <div class="subgrid"><div class="subfield">${fieldSVG({})}${T.order.map(chip).join('')}</div>
  <div class="bench"><h3>Bench</h3>${bench.length ? bench.map(id => { const p = PL[id]; return `<div class="chip b${G.sel === 'b' + id ? ' sel' : ''}" data-act="bsel" data-v="${id}" data-drag="b${id}"><b><span class="stars">${stars(p.st)}</span> ${esc(p.n)}${fIc(G.s, id)}</b><span>${p.pos.join('/')}</span><span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span></div>`; }).join('') : '<p class="mute">No position players on the bench. Hitters you draft show up here.</p>'}</div></div>
  </div></div>`;
}

/* ---------- 賽後 ---------- */
function boxTables(s, t) {
  const B = s.box.bat[t], P = s.box.pit[t];
  const posNow = id => { const k = Object.keys(s.teams[t].field).find(k => s.teams[t].field[k] === id); return k ? ZH[k] : 'Bench'; };
  const tot = { ab: 0, h: 0, d: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 };
  const rows = Object.entries(B).map(([id, x]) => { for (const k in tot) tot[k] += x[k]; return `<tr><td class="l">${esc(PL[id].n)} <span class="mute">${posNow(id)}</span></td><td>${x.ab}</td><td>${x.h}</td><td>${x.d}</td><td>${x.hr}</td><td>${x.rbi}</td><td>${x.r}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.sb}</td></tr>`; }).join('');
  const prow = Object.entries(P).filter(([, x]) => x.bf > 0).map(([id, x]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${E.ip(x.outs)}</td><td>${x.bf}</td><td>${x.h}</td><td>${x.r}</td><td>${E.ern(x)}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.hr}</td></tr>`).join('');
  const ers = []; for (const [id, X] of Object.entries(((s.box.fld || [])[t]) || {})) for (const [pos, v] of Object.entries(X)) if (v[4]) ers.push(`${esc(PL[id].n)} (${ZH[pos]})${v[4] > 1 ? ' ×' + v[4] : ''}`);
  return `<div class="card ${tcls(s, t)}"><h3>${esc(s.names[t])}</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Batter</th><th>AB</th><th>H</th><th>2B</th><th>HR</th><th>RBI</th><th>R</th><th>BB</th><th>K</th><th>SB</th></tr></thead><tbody>${rows}
  <tr><td class="l"><b>Total</b></td><td>${tot.ab}</td><td>${tot.h}</td><td>${tot.d}</td><td>${tot.hr}</td><td>${tot.rbi}</td><td>${tot.r}</td><td>${tot.bb}</td><td>${tot.k}</td><td>${tot.sb}</td></tr></tbody></table></div>
  <div class="scroll" style="margin-top:10px"><table class="t"><thead><tr><th class="l">Pitcher</th><th>IP</th><th>BF</th><th>H</th><th>R</th><th>ER</th><th>BB</th><th>K</th><th>HR</th></tr></thead><tbody>${prow}</tbody></table></div>${ers.length ? `<p class="mute sm">Errors: ${ers.join(', ')}</p>` : ''}</div>`;
}
function revCard(s, i) {
  if (i < 0) return '';
  const r = S.revenueOf(s, i), P = S.PAY, it = [];
  const add = (lab, n, per, v) => { if (v) it.push(`<span>${lab}${n != null ? ` ×${n}` : ''} <b class="num">${$M(v)}</b></span>`); };
  add(r.home ? 'Home gate' : 'Road gate', null, null, r.parts.base);
  add('Singles', r.single, P.single, r.parts.single); add('Extra-base hits', r.xbh, P.xbh, r.parts.xbh); add('HR', r.hr, P.hr, r.parts.hr);
  add('First-AB home run', r.leadhr, P.leadhr, r.parts.leadhr); add('Runs', r.run, P.run, r.parts.run); add('Steals', r.sb, P.sb, r.parts.sb);
  add('K', r.k, P.k, r.parts.k); add('Double plays', r.dp, P.dp, r.parts.dp); add('1-2-3 innings', r.p123, P.p123, r.parts.p123); add('Quality start', null, P.qs, r.parts.qs);
  add('Walk-off', null, 0, r.parts.walkoff); add('Grand slam', r.gslam, 0, r.parts.gslam); add('3-hit game', r.multi3, 0, r.parts.multi3); add('Multi-homer game', r.multihr, 0, r.parts.multihr);
  add('Run prevention', r.supp, 0, r.parts.supp); add('🏆 Perfect game', null, 0, r.parts.perfect); add('🚫 No-hitter', null, 0, r.parts.nohit); add('🔄 Cycle', r.cycle, 0, r.parts.cycle); add('3-homer game', r.hr3, 0, r.parts.hr3); add('10-K game', r.k10, 0, r.parts.k10);
  add('Complete game', null, 0, r.parts.cg); add('Shutout', null, 0, r.parts.sho); add('Save', null, 0, r.parts.save); add('Caught stealing', r.cs, 0, r.parts.cs); add('Runner out at home', r.hout, P.hout, r.parts.hout); add('Runner thrown out', r.tout, P.tout, r.parts.tout); add('Diving catch', r.dive, P.dive, r.parts.dive); add('Scoreless innings', r.hold, P.hold, r.parts.hold); add('Big comeback', null, 0, r.parts.comeback); add('Extra-inning win', null, 0, r.parts.xwin);
  if (r.cheer) { add('📣 Cheer squad doubles revenue', null, 0, r.parts.cheer); add('📣 Cheer squad fee', null, 0, r.parts.cheerCost); }
  return `<div class="card revc"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Gate revenue</h3><b class="money">${$M(r.total)}</b></div><div class="revi">${it.join('')}</div></div>`;
}
function vSFinal() {
  const s = G.s, r = s.result, n = E.news(s), w = r.winner, me = PVPG && G.pvp ? G.pvp.side : s.human.indexOf(true), won = w === me;
  if (PVPG) return `${top(true)}<h1 style="font-size:clamp(30px,5vw,48px)">${won ? 'Win!' : 'Loss'} ${esc(s.names[0])} ${r.score[0]} : ${r.score[1]} ${esc(s.names[1])}</h1>
  ${lineScore(s)}${pvpStatus()}
  <article class="news"><div class="by">Dice Skipper News</div><h2>${esc(n.head)}</h2>${n.body.map((p, i) => `<p>${esc(i ? p : String(p).replace(/^\u3010[^\u3011]*\u3011/, '[PVP] '))}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">${r.innings}-inning mercy rule</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${won ? 'Win!' : 'Loss'} ${esc(s.names[0])} ${r.score[0]} : ${r.score[1]} ${esc(s.names[1])}</h1>
  ${lineScore(s)}${revCard(s, me)}<div class="row" style="margin:14px 0"><button class="go" data-act="sback">Back to the season</button><span class="mute">Today's other games are played when you go back.</span></div>
  <article class="news"><div class="by">Dice Skipper News</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}
function vFinal() {
  if (G.s.season) return vSFinal();
  const s = G.s, r = s.result, n = E.news(s), w = r.winner;
  const cpu = s.mode === 'cpu', won = cpu && w === 0, nextLv = s.level + 1, three = s.mode === 'three';
  if (s.quick) return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">${r.innings}-inning mercy rule</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${won ? `${esc(s.names[0])} win!` : `So close: ${esc(s.names[w])} win`}</h1>
  ${lineScore(s)}
  <div class="row" style="margin:14px 0"><button class="go" data-act="quick">Another quick game</button><button data-act="levels">Solo challenge: add the draft</button><button data-act="home">Home</button>${G.tips === false ? '<button data-act="tipson">Turn tips back on</button>' : ''}</div>
  <article class="news"><div class="by">Dice Skipper News · ${new Date().toLocaleDateString('en-US')}</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
  const podium = three ? `<div class="podium">${r.rank.map((t, i) => `<div class="pd ${tcls(s, t)}"><span class="mute">#${i + 1}${s.human[t] ? ' · player' : ' · computer'}</span><b>${esc(s.names[t])}</b><span class="num">${r.score[t]} runs</span></div>`).join('')}</div>` : '';
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">${r.innings}-inning mercy rule</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${cpu ? (won ? `${lvName(s.level, isSG(s))} cleared!` : `${lvName(s.level, isSG(s))}: loss`) : three ? `Three-way winner: ${esc(s.names[w])}` : `${esc(s.names[w])} win`}</h1>
  ${podium}${lineScore(s)}
  <div class="row" style="margin:14px 0">${cpu && won && nextLv < 5 ? `<button class="go" data-act="setup-cpu" data-v="${nextLv}">Next round: ${lvName(nextLv, isSG(s))}</button>` : ''}
  ${cpu && won && nextLv >= 5 ? `<span class="money">All five rounds cleared, Galaxy champions!</span>` : ''}
  ${cpu ? `<button class="${won ? '' : 'go'}" data-act="setup-cpu" data-v="${s.level}">Play again: ${lvName(s.level, isSG(s))}</button>` : three ? `<button class="go" data-act="setup-three">Another three-way game</button>` : `<button class="go" data-act="setup-pvp">Play again</button>`}
  <button data-act="home">Home</button></div>
  <article class="news"><div class="by">Dice Skipper News · ${new Date().toLocaleDateString('en-US')}</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">Box score</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}

/* ---------- 留言板 ---------- */
function vBoard() {
  const list = G.bugs;
  const can = G.db && G.uid && G.canWrite;
  return `${top(true)}<div class="grid2"><div class="card"><h2>Message board · report a bug</h2>
  ${can ? `<form id="bugForm"><label for="bugText">Problem or suggestion (which screen, what you did)</label><textarea id="bugText" maxlength="600"></textarea><p style="margin-top:8px"><button class="go" type="submit">Send</button></p></form>`
    : `<p class="mute">${G.db ? 'Your access lets you read messages but not post.' : 'The message board needs a Claude sign-in and posting access shared by the site owner.'}</p>`}
  </div><div class="card"><h3>Latest messages</h3>${list == null ? `<p class="mute">${G.db ? 'Loading…' : 'Can\'t reach the message board right now.'}</p>` : list.length ? list.map(m => `<div class="msg"><div class="meta">${esc(G.names[m.u] || 'Player')}・${new Date(m.t).toLocaleString('en-US')}${G.admin ? ` <button class="ghost" data-act="delbug" data-u="${esc(m.u)}" data-t="${m.t}">Delete</button>` : ''}</div><div>${esc(m.text)}</div></div>`).join('') : '<p class="mute">No messages yet.</p>'}</div></div>`;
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
  <p class="mute">Only players with write access are counted (the site owner, editors and people given posting access).</p>
  <div class="kpis" style="margin:12px 0">
    <div class="kpi"><b>${A.visitors}</b>Visitors</div><div class="kpi"><b>${A.visits}</b>Total visits</div><div class="kpi"><b>${n}</b>Games finished</div>
    <div class="kpi"><b>${per(x => avgT(x, 'r'))}</b>Runs per team per game</div><div class="kpi"><b>${per(x => avgT(x, 'hr'))}</b>HR per team per game</div>
    <div class="kpi"><b>${per(x => avgT(x, 'k'))}</b>K per team per game</div><div class="kpi"><b>${per(x => avgT(x, 'bb'))}</b>BB per team per game</div>
    <div class="kpi"><b>${per(x => x.inn)}</b>Avg innings</div><div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.inn > 9).length / n) + '%' : '—'}</b>Extra-inning rate</div>
    <div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.mercy).length / n) + '%' : '—'}</b>Mercy-rule rate</div><div class="kpi"><b>${per(x => x.mins || 0, 0)}</b>Avg minutes</div>
  </div>
  <div class="grid2"><div class="card"><h3>Results by round (player win rate)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Round</th><th>Games</th><th>Player win %</th><th>Player avg runs</th><th>CPU avg runs</th></tr></thead><tbody>${lvRows}<tr><td class="l">Two players</td><td>${g.filter(x => x.mode === 'pvp').length}</td><td>—</td><td></td><td></td></tr><tr><td class="l">Three-way</td><td>${g.filter(x => x.mode === 'three').length}</td><td>${(() => { const t3 = g.filter(x => x.mode === 'three'); return t3.length ? Math.round(100 * t3.filter(x => x.humanWin).length / t3.length) + '%' : '—'; })()}</td><td></td><td></td></tr></tbody></table></div></div>
  <div class="card"><h3>Most-drafted players</h3>${topPick.length ? topPick.map(([id, c]) => `<div class="hbar"><span>${esc(PL[id].n)}</span><i style="width:${100 * c / maxP}%"></i><span class="num">${c}</span></div>`).join('') : '<p class="mute">No data yet</p>'}</div>
  <div class="card"><h3>Hitters (10+ AB, by average)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Player</th><th>★</th><th>AB</th><th>AVG</th><th>HR</th><th>BB</th><th>K</th></tr></thead><tbody>${batRows.map(([id, b]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${b.ab}</td><td>${(b.h / b.ab).toFixed(3)}</td><td>${b.hr}</td><td>${b.bb}</td><td>${b.k}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><h3>Pitchers (10+ batters faced, by runs per 9)</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Pitcher</th><th>★</th><th>IP</th><th>R/9</th><th>K</th><th>BB</th></tr></thead><tbody>${pitRows.map(([id, p]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${E.ip(p.outs)}</td><td>${(27 * p.r / Math.max(1, p.outs)).toFixed(2)}</td><td>${p.k}</td><td>${p.bb}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div class="card" style="margin-top:16px"><h3>Last 20 games</h3><div class="scroll"><table class="t"><thead><tr><th class="l">Time</th><th class="l">Mode</th><th>Score</th><th>Inn</th><th>Result</th></tr></thead><tbody>${g.slice().sort((a, b) => b.t - a.t).slice(0, 20).map(x => `<tr><td class="l">${new Date(x.t).toLocaleString('en-US')}</td><td class="l">${x.mode === 'cpu' ? LV[x.level].name : x.mode === 'three' ? 'Three-way' : 'Two players'}</td><td class="num">${x.score.join(':')}</td><td>${x.inn}</td><td>${x.mode === 'cpu' || x.mode === 'three' ? (x.humanWin ? 'Player won' : 'CPU won') : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
}

/* ---------- 季賽模式 ---------- */
const S = window.YQS;
const TRAIN_OPT = k => k === 'F' ? S.TRAIN_F : S.TRAIN_P;
/* 球員狀況圖示：季賽的比賽畫面、陣容調度／訓練頁面顯示；交易、市場等評估球員價值的頁面不顯示。能力數值一律顯示原始值 */
const fIc = (s, id, full) => { if (!s || !s.season || !G.L || !S.formOf) return ''; const f = S.formOf(G.L, id); if (f.lv === 3 && !full) return ''; return ` <span class="form f${f.lv}" title="Form: ${S.FORM_N[f.lv]}">${S.FORM_I[f.lv]}${full ? `<small>${S.FORM_N[f.lv]}</small>` : ''}</span>`; };
const fIcM = (id, full) => {   // 陣容調度頁面用（不在比賽中）：連「普通」也顯示，每個人都看得到狀況
  if (!G.L || !S.formOf) return ''; if (full) return fIc({ season: 1 }, id, 1);
  const f = S.formOf(G.L, id); return ` <span class="form f${f.lv}" title="Form: ${S.FORM_N[f.lv]}">${S.FORM_I[f.lv]}</span>`;
};
const money = x => $M(Math.round(x));
function saveL() { if (PVPG) return; if (G.L) sv('yqm2_season', G.L); }
function loadL() { const L = ld('yqm2_season'); if (L && L.v === 1) { S.mgmtFix(L); S.apply(L); if (S.fixSchedule(L)) sv('yqm2_season', L); return L; } return null; }
function myT() { return G.L.teams[G.L.human]; }
const TN = t => esc(G.L.teams[t].name);
function dayLabel(L, plain) {
  if (L.phase === 'regular') { const mw = S.monthWeek(L.day); return plain ? `Season ${L.year}・${S.dayText(L.day)}` : `Season ${L.year}・<b class="mw">${S.dayText(L.day)}</b> · regular season game ${L.day + 1}/${S.DAYS} · ${S.tradeOpen(L) ? 'Trading open (deadline Aug 1)' : 'Past the trade deadline'}`; }
  if (L.phase === 'tiebreak') return `Season ${L.year} · half-season tiebreaker`;
  if (L.phase === 'playoff') return `Season ${L.year} · Playoffs`;
  if (L.phase === 'offseason') return `Season ${L.year} over · offseason`;
  if (L.phase === 'draft') return L.draft.kind === 'main' ? `Season ${L.year} · opening draft` : L.draft.kind === 'mid' ? `Season ${L.year} · midseason rookie draft` : `Offseason · rookie draft`;
  return '';
}
/* ---------- 季賽存檔：每月自動存檔（保留最近 3 個）＋手動存檔 1 格；資金警示 ---------- */
const CK_KEY = 'yqm2_ckpt', MS_KEY = 'yqm2_msave';
const cashZone = c => c < 400 ? 2 : c < 800 ? 1 : 0;
function ckLabel(L) { return dayLabel(L, true); }
function ckSnap(L) { return { label: ckLabel(L), cash: Math.round(L.teams[L.human].cash), at: Date.now(), data: JSON.parse(JSON.stringify(L)) }; }
function autoCk(L) {   // 每 16 天（一個月）自動存一次
  if (!L || L.phase === 'over' || L.phase === 'draft') return;
  const key = `${L.year}-${Math.floor(L.day / 16)}`;
  if (L.ckLast === key) return;
  if (L.day % 16 !== 0 && L.phase === 'regular') return;
  L.ckLast = key;
  const a = (ld(CK_KEY) || []).filter(x => x && x.data); a.unshift(ckSnap(L)); try { sv(CK_KEY, a.slice(0, 3)); } catch (e) { }
}
function ckLoad(x) {
  if (!x || !x.data) return toast('Save not found');
  const L = x.data; S.mgmtFix(L); S.apply(L); G.L = L; G.s = null; G.sv = 'hub'; G.ckAsk = null; saveL(); render(); toast(`Loaded: ${x.label}`);
}
function saveCard() {
  const L = G.L, ck = (ld(CK_KEY) || []).filter(x => x && x.data), ms = ld(MS_KEY);
  const row = (x, v) => `<div class="prow"><div class="nm"><b>${esc(x.label)}</b> <span class="mute">cash ${money(x.cash)}・${new Date(x.at).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} saved</span></div><div><button data-act="sload" data-v="${v}">${G.ckAsk === v ? 'Load it? Your current progress will be overwritten' : 'Load'}</button></div></div>`;
  return `<div class="card"><h3 style="margin:0 0 6px">💾 Saves</h3><p class="mute">The game saves your progress automatically. It also keeps a checkpoint every month (the last 3), so you can go back if you run out of money. You can also keep one manual save.</p>
  <div class="row">${L.phase !== 'over' ? `<button class="go" data-act="ssave">Manual save (overwrites the last one)</button>` : ''}<button data-act="srestart">${G.rstAsk ? 'Give up for sure? Tap again' : '🔄 Abandon this season and start over'}</button></div>
  ${G.rstAsk ? '<p class="tired">Before you abandon it, your current progress is saved as an automatic checkpoint, so you can come back to it here.</p>' : ''}
  <div class="plist" style="margin-top:8px">${ms && ms.data ? row(ms, 'm') : '<p class="mute">No manual save yet.</p>'}${ck.map((x, i) => row(x, 'a' + i)).join('') || '<p class="mute">No checkpoints yet; one appears after a full month.</p>'}</div></div>`;
}
function seasonTop() {
  const L = G.L, T = myT(), t = L.human, cap = S.curCap(L), pay = S.payroll(L, t), R = L.rec && L.rec.year[t];
  const oth = LGS.find(x => x.id !== LGID);   // 中職版：可以直接切到另一個聯盟，兩邊進度都保留
  return `${top(true, true)}<div class="card sbar"><div><b style="font-size:18px">${TN(t)}</b> <span class="mute">${dayLabel(L)}</span>${oth ? ` <button class="sm lgsw" data-act="slg" data-v="${oth.id}" title="Your progress here is kept">🔁 Switch to ${oth.id === 'tw' ? esc(oth.title) : 'CPBL 2026'}</button>` : ''}</div>
  <div class="row"><span>Cash <b class="money${T.cash < pay / 2 ? 'tired' : ''}">${money(T.cash)}</b></span>${luxBar(L, t, pay, cap)}<span class="mute">Weekly pay ${money(pay / 4)}</span>${R ? `<span>Record <b class="num">${R.w}-${R.l}</b></span>` : ''}</div></div>
  ${L.phase !== 'draft' && L.phase !== 'over' && cashZone(T.cash) ? `<div class="card warnc ${cashZone(T.cash) === 2 ? 'danger' : ''}">${cashZone(T.cash) === 2 ? `⚠️ <b>Cash danger: only ${money(T.cash)}</b> left. If cash goes negative, you're out of business! Consider cutting coaches or releasing high-salary players, and make a manual save.` : `⚠️ <b>Cash running low: ${money(T.cash)}</b>. Watch your weekly payroll and upkeep (about ${money(S.payroll(L, t) / 4 + S.upkeep(L, t))} a week).`}</div>` : ''}
  ${L.phase !== 'draft' && L.phase !== 'over' ? `<div class="row stabs">${[['hub', 'Overview'], ['roster', 'Roster & training'], ['market', 'Player market'], ['stats', 'Standings & stats'], ['mgmt', 'Front office']].map(([k, l]) => `<button class="${G.sv === k ? 'go' : ''}" data-act="sv" data-v="${k}">${l}</button>`).join('')}</div>` : ''}`;
}
function vSeason() {
  const L = G.L;
  if (!L) return vSeasonSetup();
  if (L.phase === 'draft') return vSDraft();
  if (L.phase === 'over') return `${seasonTop()}<div class="card" style="max-width:640px"><h2>Out of business</h2><p>${TN(L.human)} ran out of money in Season ${L.over.year} (${money(L.over.cash)}) and the league took over the club.</p>
    <p class="mute">History: ${L.hist.length ? L.hist.map(h => `Season ${h.year} ${h.rec[L.human][0]}-${h.rec[L.human][1]}${h.champ === L.human ? ' (champions)' : ''}`).join(', ') : 'none'}</p><button class="go" data-act="snew">Start a new season</button></div>${saveCard()}`;
  const v = G.sv || 'hub';
  if (v === 'roster') return seasonTop() + vSRoster();
  if (v === 'market') return seasonTop() + vSMarket();
  if (v === 'stats') return seasonTop() + vSStats();
  if (v === 'mgmt') return seasonTop() + vSMgmt();
  if (L.phase === 'offseason') return seasonTop() + vSOff();
  return seasonTop() + vSHub();
}
function vSeasonSetup() {
  const pickT = Math.min(S.NT - 1, +ld('yqm_steam') || 0);
  const tw = LGID === 'tw', open = sOpen(), preset = open === 'preset';
  if (S.useScale) S.useScale(null);   // 表單上的金額用新球員庫的刻度（讀著舊存檔時，最後再切回去）
  const TWP = { f: ((window.YQ_TW || {}).fielders || []).length, p: ((window.YQ_TW || {}).pitchers || []).length };   // 夢幻聯盟球員池人數
  const CPP = { f: ((window.YQ_CP26 || {}).fielders || []).length, p: ((window.YQ_CP26 || {}).pitchers || []).length };   // 中職 2026 球員庫人數
  const lgPick = LGS.length ? `<p><label>Choose a format</label></p><div class="steam" role="radiogroup" aria-label="Choose a format">${LGS.map(x => { const v = x.id + ':' + x.open; return `<label class="dchip"><input type="radio" name="slg" value="${v}" data-act="slg" data-v="${v}"${x.id === LGID && x.open === open ? ' checked' : ''}> <b>${esc(x.title)}</b> <span class="mute sm">${esc(x.sub)}</span></label>`; }).join(' ')}</div>
  <p class="mute sm">Both CPBL 2026 formats share one season save; the Dream Taiwan League keeps its own save, so switching never overwrites the other.</p>` : '';
  return `${top(true)}<div class="card" style="max-width:640px"><h2>Season mode</h2>
  <form id="seasonForm">${lgPick}<p><label>Choose the club you'll run</label></p>
  <div class="steam" role="radiogroup" aria-label="Choose a club">${S.TEAM_NAMES.map((n, i) => `<label class="dchip"><input type="radio" name="steam" value="${i}"${i === pickT ? ' checked' : ''}> ${esc(n)}${S.DIVS ? ` <span class="mute sm">${esc(S.DIVS[S.divOf(i)].n)}</span>` : ''}</label>`).join(' ')}</div>
  <p><label for="sn0">Team name (leave blank to keep the club's name; you can also rename it later under Front office → Difficulty & tactics)</label><br><input id="sn0" maxlength="16" value="" placeholder="Blank = keep the chosen club's name"></p>
  <p><label>Difficulty</label><br>${S.DIFF_N.map((n, i) => `<label class="dchip"><input type="radio" name="sdiff" value="${i}" ${i === (+ld('yqm_diff') || 0) ? 'checked' : ''}> ${n}</label>`).join(' ')}</p>
  <p class="mute sm">${DIFF_DESC.join('<br>')}</p>
  <ul class="mute" style="line-height:1.8">${tw ? `
    <li>12 teams in the North (Taipei, Taoyuan, Hsinchu), Central (Yunlin, Taichung, Changhua), South (Tainan, Kaohsiung, Pingtung) and East (Yilan, Hualien, Taitung) divisions. The player pool holds ${TWP.f + TWP.p} (hitters ${TWP.f}, pitchers ${TWP.p}), and the 12 teams draft in turns at the start (you can auto-draft in one click); everyone left over becomes a free agent. Rosters are limited to ${S.MAXT} players, with at least ${S.MINF}, pitchers ${S.MINP} pitchers.</li>
    <li>${S.DAYS} games, all three-game series: ${S.LG.pc.div * S.LG.series} games against each division rival and ${S.LG.pc.lg * S.LG.series} games.</li>
    <li>Six teams make the playoffs: four division winners and two wild cards. The two best division winners get byes; seed 3 plays seed 6 and seed 4 plays seed 5 in the Wild Card Series (best of 3), then the semifinals (best of 5) and the Taiwan Series (best of 7).</li>
    <li>Stars earn more, so the monthly payroll cap (${$M(S.capOf(1) - S.DRAFT_ROOM)} during the draft, ${$M(S.capOf(1))} after the season starts), gate revenue and starting cash (${$M(S.START_CASH)}) are all higher than in the CPBL. Salaries are paid every week (4 games), and you are out if your cash goes negative. Training, raises, trades, free agents and the rookie draft work as in the CPBL season.</li>` : `
    <li>12 teams in the AL and NL (East and West divisions of three) snake-draft from about 700 real 2026 MLB players. Rosters are limited to ${S.MAXT} players, with at least ${S.MINF} position players and ${S.MINP} pitchers. The payroll cap is $80M during the draft and $90M once the season starts (+$10M each year); add talent through free agents, international signings and trades.</li>
    <li>Starting cash ${$M(S.START_CASH)}, payroll paid every week (5 games); every game earns gate revenue from offense (hits, home runs, runs, steals) and defense (scoreless innings, strikeouts, double plays, runners thrown out at home, quality starts), which count equally; more at home, win or lose, and revenue grows each season with the league's average payroll. Go negative and you're out.</li>
    <li>${S.DAYS} games, all three-game series, ${S.HALF}before the midseason rookie draft. Two division winners and one wild card per league make the playoffs: Wild Card Series (best of 3), LCS (best of 5) and World Series (best of 7).</li>
    <li>Manage any game yourself or simulate it, a week or a month at a time. Pitcher stamina: −3 per batter when starting and −9 in relief (bear down −5/−15, pace yourself −2/−6, runners in scoring position 1/3 more); recovery depends on his last appearance: after a start +24 on the first day off, +30 on the second, +36 on the third…, after a relief outing +42 a day, plus a random ±2 (±6 in relief) and ±2 to 4 for form.</li>
    <li>Give every player a training focus; a weekly roll can raise it, and the higher a rating ranks in the league the harder it is to raise. From 26 on players age every month, and older players decline more. Salaries adjust automatically after each season based on performance (up to ±25% a year${S.SAL_CAP_PCT ? `, smaller raises from 31 on, and each player is limited to a share of the team cap: ${Math.round(S.SAL_CAP_PCT * 100)}%` : ''}).</li>`}
  </ul>
  ${G.L0 ? `<p class="tired">You already have a season in progress; starting a new one will overwrite it.</p>` : ''}
  <div class="row"><button class="go" type="submit">${preset ? 'Start the season' : 'Start the draft'}</button>${G.L0 && G.L0.phase !== 'over' ? '<button type="button" data-act="scancel">Cancel, back to my season</button>' : ''}</div></form></div>${(S.useScale && (G.L0 || G.L) ? (S.useScale(G.L0 || G.L), '') : '')}`;
}
/* 季賽開季方式：中職可以「直接開打」或「S 型選秀」，夢幻聯盟只有選秀 */
function sOpen() { if (LGID === 'tw' || !LGS.length) return S.LG.preset ? 'preset' : 'draft'; const o = G.sopen || ld('yqm_open'); return o === 'draft' ? 'draft' : 'preset'; }
/* 選秀 */
function sPoolTable(ids, act, can, extra) {
  const L = G.L;
  return `<div class="plist">${ids.map(id => { const p = L.pl[id]; return prow(p, { sta: p.kind === 'P' ? SX(p.mx) : null, tag: p.tag === 'Rookie' ? ' · rookie' : '', price: `${$M(L.sal[id])}`, btn: can(id) ? (G.pickWarn === id && act === 'sdpick' ? `<button class="warn" data-act="${act}" data-v="${id}">Sure?</button>` : `<button class="go" data-act="${act}" data-v="${id}">${extra}</button>`) : '' }); }).join('') || '<p class="mute" style="padding:10px">No matching players</p>'}</div>`;
}
function sFilter(list) {
  const L = G.L, f = G.sf;
  let ids = list.filter(id => L.pl[id].kind === f.kind);
  if (f.pos !== 'all') ids = ids.filter(id => f.kind === 'F' ? L.pl[id].pos.includes(f.pos) : L.pl[id].ty === f.pos);
  const key = { sc: p => -p.sc, sk: p => -p.sk, pw: p => -p.pw, sp: p => -p.sp, ar: p => -p.ar, rng: p => -(p.hi - p.lo), er: p => E.erOf(p), ctl: p => -p.ctl, vel: p => -p.vel, sta: p => -p.mx, sal: p => -G.L.sal[p.id], cheap: p => G.L.sal[p.id] }[f.sort] || (p => -p.sc);
  return ids.sort((a, b) => key(L.pl[a]) - key(L.pl[b]));
}
function sFilterBar() {
  const f = G.sf;
  const tys = new Set(Object.values(G.L.pl).filter(p => p.kind === 'P').map(p => p.ty));   // 只列這個球員庫有的類型（新球員庫照 Excel，沒有軟投、精準控球、火球暴投）
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all'].concat(['K King', 'Power', 'Wild Fire', 'Control', 'Finesse', 'Sinkerball', 'Groundball', 'Flyball', 'Average'].filter(t => tys.has(t) || f.pos === t));
  return `<div class="row" style="margin-bottom:8px"><button class="${f.kind === 'F' ? 'go' : ''}" data-act="sfk" data-v="F">Hitters</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="sfk" data-v="P">Pitchers</button>
  <select id="ssort" aria-label="Sort">${(f.kind === 'F' ? [['sc', 'Overall'], ['sk', 'Contact'], ['pw', 'Power'], ['sp', 'Speed'], ['ar', 'Arm'], ['rng', 'Range'], ['er', 'Fewest errors'], ['sal', 'Salary high to low'], ['cheap', 'Salary low to high']] : [['sc', 'Overall'], ['ctl', 'Control'], ['vel', 'Stuff'], ['sta', 'Stamina'], ['sal', 'Salary high to low'], ['cheap', 'Salary low to high']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>By ${l}</option>`).join('')}</select></div>
  <div class="fchips" role="group" aria-label="Filter">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="sfpos" data-v="${o}">${o === 'all' ? 'All' : esc(o)}</button>`).join('')}</div>`;
}
/* 開季選秀的預算提醒：最低人數要花的錢、建議人數平均每人可用多少 */
function draftBudgetInfo(L, t, id) {
  const p = id ? L.pl[id] : null, sal = id ? L.sal[id] : 0, eF = p && p.kind === 'F' ? 1 : 0, eP = p && p.kind === 'P' ? 1 : 0;
  const f = S.cntK(L, t, 'F') + eF, q = S.cntK(L, t, 'P') + eP, room = S.capFor(L, t) - S.payroll(L, t) - sal;
  const nf = Math.max(0, S.MINF - f), np = Math.max(0, S.MINP - q), tf = Math.max(0, S.TGTF - f), tp = Math.max(0, S.TGTP - q);
  const mc = S.minCost(L, t, eF, eP, id), spare = room - mc, tn = tf + tp, avg = tn ? Math.floor(room / tn * 10) / 10 : room;
  const lv = (nf + np) && spare < 30 ? 2 : tn && avg < 16 ? 1 : 0;
  return { room, nf, np, tf, tp, mc, spare, tn, avg, lv };
}
function draftBudget(L, t) {
  const b = draftBudgetInfo(L, t);
  const lines = [`💰 Room left: <b>${money(b.room)}</b>`];
  if (b.nf + b.np) lines.push(`Short of the roster minimum by ${b.nf + b.np} (hitters ${b.nf}, pitchers ${b.np}); filling it as cheaply as possible costs ${money(b.mc)}, <b>leaving only ${money(Math.max(0, b.spare))}</b>`);
  else lines.push('Roster minimum reached ✅');
  { const slots = S.MAXT - L.teams[t].roster.length; if (b.nf + b.np && slots - (b.nf + b.np) <= 2) lines.push(`⚠️ Only <b>${slots}</b> roster spots left, and you still need hitters ${b.nf}, pitchers ${b.np}; once the spots left only cover what you still need, you can only pick from that side`); }
  if (b.tn) lines.push(`Suggested roster: hitters ${S.TGTF}, pitchers ${S.TGTP} (${b.tn} to go), averaging <b>${money(b.avg)}</b>`);
  const tip = b.lv === 2 ? '⚠️ Money\'s almost gone! Pick cheap players from here on, or you won\'t fill the roster minimum.' : b.lv === 1 ? '⚠️ Your budget per player is getting low; you\'ll mostly be picking low-salary players. Think twice before a big contract.' : 'Tip: too many big contracts early leave you without money to fill the roster.';
  return `<div class="avgpay ${b.lv === 2 ? 'danger' : b.lv === 1 ? 'warn' : ''}">${lines.join('<br>')}<div style="margin-top:4px">${tip}</div></div>`;
}
function myRosterCard(showRelease) {
  const L = G.L, t = L.human, T = L.teams[t];
  const ids = T.roster.slice().sort((a, b) => (L.pl[a].kind > L.pl[b].kind ? 1 : -1) || L.pl[b].sc - L.pl[a].sc);
  return `<div class="card"><h3>My roster <span class="mute" style="font-size:14px">Hitters ${S.cntK(L, t, 'F')}${LIM('F')} · Pitchers ${S.cntK(L, t, 'P')}${LIM('P')}${TOT(L, t)}</span></h3>
  <p class="mute">Payroll ${$M(S.payroll(L, t))}/${$M(S.capFor(L, t))} · room ${$M(S.capFor(L, t) - S.payroll(L, t))}</p>
  ${L.phase === 'draft' && L.draft.kind === 'main' ? draftBudget(L, t) : ''}
  ${(() => { const fs = T.roster.filter(id => L.pl[id].kind === 'F'), ps = T.roster.filter(id => L.pl[id].kind === 'P');
    const cnt = E.POS.map(q => [q, fs.filter(id => L.pl[id].pos.includes(q)).length]), miss = cnt.filter(([, c]) => !c).map(([q]) => ZH[q]);
    return `<div class="poscov">${cnt.map(([q, c]) => `<span class="${c ? (c === 1 ? 'one' : '') : 'none'}">${ZH[q]} ${c}</span>`).join('')}</div>
    <p class="${miss.length ? 'tired' : 'mute'}" style="margin:4px 0">${miss.length ? `No one at: ${miss.join(', ')}` : 'Every position is covered'}</p>`; })()}
  ${ids.length ? ids.map(id => `<div class="row" style="justify-content:space-between;padding:2px 0"><span><span class="stars">${stars(L.pl[id].st)}</span> ${esc(L.pl[id].n)} <span class="mute">${L.pl[id].kind === 'P' ? esc(L.pl[id].ty) : L.pl[id].pos.join('/')}</span></span><span><span class="num mute">${$M(L.sal[id])}</span>${showRelease ? ` <button class="sm" data-act="srel" data-v="${id}">${G.relPending === id ? 'Release?' : 'Release'}</button>` : ''}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div>`;
}
function vSDraft() {
  const L = G.L, d = L.draft, me = L.human, myTurn = d.turn === me && !d.done[me];
  const ids = sFilter(d.pool);
  const can = id => myTurn && S.validDraft(L, me, id);
  const recent = d.log.slice(-12).reverse();
  const rookie = d.kind !== 'main', mid = d.kind === 'mid';
  return `${seasonTop()}<div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${mid ? 'Midseason rookie draft' : rookie ? 'Offseason rookie draft' : 'Opening draft'}</h2>
  <span class="mute">${rookie ? `${mid ? 'first half' : 'full season'}: worst record picks first, in the same order every round (not a snake), up to 3 per team, and you can pass. Rookies earn $1M–$2.5M and have "potential" in their first year: better chances to improve and fewer declines. Undrafted rookies leave. If your roster is full or you're short on payroll room, release a player on the right first.` : `Snake draft, order drawn at random. Rosters are limited to ${S.MAXT} players; you need at least ${S.MINF} position players (including a catcher) and ${S.MINP} pitchers. Draft until you run out of money or end your draft. The cap during the opening draft is ${$M(S.DRAFT_ROOM)} lower than in the season, leaving room to add players later. `} Draft order: ${d.ord.map(TN).join(' → ')}</span></div>
  <div class="prompt dturn" style="font-size:20px">${d.done[me] ? 'Your draft is over' : myTurn ? 'Your pick' : `${TN(d.turn)} picking…`}</div></div>
  <div class="grid2"><div>${sFilterBar()}
  ${myTurn && !ids.some(can) && d.pool.some(can) ? `<p class="prompt">No one on this page you can pick; try another page.</p>` : ''}
  <div class="pool scroll">${sPoolTable(ids, 'sdpick', can, 'Pick')}</div>
  <div class="row" style="margin-top:10px">${myTurn ? `<button data-act="sdauto1">Pick one for me</button><button data-act="sdautoall">Pick the rest for me</button><button class="warn" data-act="sdpass">${rookie ? 'Pass' : 'End my draft'}</button>` : ''}</div>
  </div><div style="display:grid;gap:12px;align-content:start">${myRosterCard(rookie)}
  <div class="card"><h3>Recent picks</h3>${recent.length ? recent.map(x => `<div><span class="mute">${TN(x.t)}</span> ${esc(L.pl[x.id].n)} <span class="stars">${stars(L.pl[x.id].st)}</span> <span class="mute num">${$M(L.sal[x.id])}</span></div>`).join('') : '<span class="mute">No picks yet</span>'}</div></div></div>`;
}
function runCpuDraft() {
  const L = G.L; let k = 0;
  while (L.phase === 'draft' && (L.draft.turn !== L.human || L.draft.done[L.human]) && k++ < 2000) S.cpuDraftStep(L);
  if (L.phase !== 'draft') { G.sv = 'hub'; toast(L.phase === 'regular' ? (L.midDraft === L.year && L.day >= S.HALF ? 'Midseason rookie draft done, the second half begins' : !L.draft ? `${S.LG.title || ''} season 1 is under way!` : 'Draft complete! Season 1 begins') : 'Rookie draft complete'); }
  saveL(); render();
}
/* 總覽 */
function standTable(key, title) {
  const L = G.L, R = L.rec[key], ord = S.standingsOrder(L, key), top1 = R[ord[0]];
  const done = L.champ[key] != null, M = done ? null : S.magicNum(L, key);
  const mg = M ? (M.clinched ? ` <span class="tag clinch">🎉 ${TN(M.t)} clinched</span>` : M.m <= 20 ? ` <span class="tag">${TN(M.t)} magic number <b>${M.m}</b></span>` : '') : '';
  return `<div class="card"><h3>${title}${mg}</h3><table class="t"><thead><tr><th class="l">Team</th><th>W</th><th>L</th><th>Pct</th><th>GB</th><th>RS</th><th>RA</th></tr></thead><tbody>${ord.map(t => {
    const r = R[t], gb = ((top1.w - r.w) + (r.l - top1.l)) / 2;
    return `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}${L.champ[key === 'h1' ? 'h1' : key === 'h2' ? 'h2' : 'year'] === t ? ' 🏆' : ''}${M && M.clinched && M.t === t ? ' <span class="tag clinch">clinched</span>' : ''}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb ? gb : '—'}</td><td>${r.rs}</td><td>${r.ra}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
/* MLB 版：分區戰績（含封王魔術數字）＋外卡排名 */
function divTables() {
  const L = G.L, R = L.rec.year, lgN = S.LG.lgN || [];
  const row = (t, ref, extra) => { const r = R[t], gb = ref == null ? '—' : ((R[ref].w - r.w) + (r.l - R[ref].l)) / 2;
    return `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}${extra || ''}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb === 0 ? '—' : gb}</td><td>${r.rs - r.ra > 0 ? '+' : ''}${r.rs - r.ra}</td></tr>`; };
  const head = '<thead><tr><th class="l">Team</th><th>W</th><th>L</th><th>Pct</th><th>GB</th><th>Diff</th></tr></thead>';
  const div = S.DIVS.map((D, d) => { const ord = S.divOrder(L, d), M = L.phase === 'regular' ? S.divMagic(L, d) : null, won = L.champ && L.champ.divs ? L.champ.divs[d] : null;
    const mg = M ? (M.clinched ? ` <span class="tag clinch">🎉 ${TN(M.t)} clinched</span>` : M.m <= 20 ? ` <span class="tag">Magic number <b>${M.m}</b></span>` : '') : '';
    return `<div class="card"><h3>${esc(D.n)}${mg}</h3><table class="t">${head}<tbody>${ord.map(t => row(t, ord[0], (won === t || (M && M.clinched && M.t === t)) ? ' 🏆' : '')).join('')}</tbody></table></div>`; });
  const nWC = S.LG.po6 ? 2 : 1;   // 夢幻聯盟取 2 隊外卡
  const wc = lgN.map((nm, lg) => { const ord = S.wcOrder(L, lg);
    return `<div class="card"><h3>${esc(S.LG.po6 ? '' : nm)}Wild card (top ${nWC})</h3><table class="t">${head}<tbody>${ord.map((t, i) => row(t, ord[nWC - 1], i < nWC ? ' <span class="tag">WC</span>' : '')).join('')}</tbody></table></div>`; });
  // 季後賽種子：各分區目前第一名依全季戰績排序，前段的分區冠軍首輪輪空（夢幻聯盟前 2 名、MLB 每聯盟第 1 名），再接外卡
  const yo = S.standingsOrder(L, 'year'), nBye = S.LG.po6 ? 2 : 1;
  const seedCard = lg => { const dw = S.DIVS.map((D, d) => D.lg === lg || lgN.length === 1 ? S.divOrder(L, d)[0] : null).filter(t => t != null).sort((a, b) => yo.indexOf(a) - yo.indexOf(b));
    const wcs = S.wcOrder(L, lg).slice(0, nWC), all = dw.concat(wcs), dn = t => { const d = S.DIVS.findIndex((D, i) => S.divOrder(L, i)[0] === t); return d >= 0 ? S.DIVS[d].n : ''; };
    const tag = (t, i) => i < nBye ? ' <span class="tag clinch">Bye</span>' : i < dw.length ? ' <span class="tag">Wild card series</span>' : ' <span class="tag">WC</span>';
    return `<div class="card"><h3>${esc(lgN.length > 1 ? lgN[lg] : '')} playoff seeding <span class="mute sm">as of today</span></h3><table class="t"><thead><tr><th>Seed</th><th class="l">Team</th><th class="l">Spot</th><th>W</th><th>L</th><th>PCT</th><th>${nBye > 1 ? 'GB bye' : 'GB seed 1'}</th></tr></thead><tbody>${all.map((t, i) => { const r = R[t], ref = R[all[nBye - 1]], gb = i < nBye ? '—' : ((ref.w - r.w) + (r.l - ref.l)) / 2;
      return `<tr class="${t === L.human ? 'me' : ''}${i === nBye - 1 ? ' cutline' : ''}"><td>${i + 1}</td><td class="l">${TN(t)}${tag(t, i)}</td><td class="l mute">${i < dw.length ? `${esc(dn(t))} leader` : 'Wild card'}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb}</td></tr>`; }).join('')}</tbody></table><p class="mute sm">Division leaders are seeded by overall record: ${nBye > 1 ? `the top ${nBye} ` : 'the top seed'} get a first-round bye; the other division leaders and the wild cards play the wild card series first. GB shows games behind the last bye spot.</p></div>`; };
  if (lgN.length === 1) return `<div style="display:grid;gap:12px;align-content:start">${div[0]}${div[1]}${wc[0]}</div><div style="display:grid;gap:12px;align-content:start">${div.slice(2).join('')}${seedCard(0)}</div>`;   // 單一聯盟：左欄北、中區＋外卡，右欄南、東區
  return [0, 1].map(lg => `<div style="display:grid;gap:12px;align-content:start">${S.DIVS.map((D, d) => D.lg === lg ? div[d] : '').join('')}${wc[lg] || ''}${seedCard(lg)}</div>`).join('');
}
function poCardMLB() {
  const L = G.L, P = L.playoff; if (!P || !P.mlb) return '';
  const lgN = S.LG.lgN || [];
  const line = x => `<p>${esc(S.poName(L, x))} (${x.need * 2 - 1} games, first to ${x.need} wins): ${TN(x.hi)} <b class="num">${x.w[0]}</b> : <b class="num">${x.w[1]}</b> ${TN(x.lo)}${S.serWin(x) != null ? ` <span class="tag">${TN(S.serWin(x))} advance</span>` : ''}</p>`;
  if (P.six) {
    const bye = P.ser.some(x => x.r === 2) ? '' : `<p class="mute">${TN(P.seed[0])} (seed 1) and ${TN(P.seed[1])} (seed 2) get byes and wait in the semifinals for the wild card winners</p>`;
    const sd = `<p class="mute sm">Seeds: ${P.seed.map((t, i) => `${i + 1}. ${TN(t)}`).join(' · ')}</p>`;
    return `<div class="card"><h3>Playoffs</h3>${sd}${P.ser.map(line).join('')}${bye}${P.done ? `<p class="money">🏆 Taiwan Series champion: ${TN(P.champ)}</p>` : ''}</div>`;
  }
  const bye = lgN.map((nm, lg) => P.ser.some(x => x.lg === lg && x.r === 2) ? '' : `<p class="mute">${esc(nm)}: ${TN(P.seeds[lg][0])} has a bye, waiting for the Wild Card Series winner</p>`).join('');
  return `<div class="card"><h3>Playoffs</h3>${P.ser.map(line).join('')}${bye}${P.done ? `<p class="money">🏆 World Series champions: ${TN(P.champ)}</p>` : ''}</div>`;
}
function gameLine(it) {
  const L = G.L, me = L.human, mine = it.a === me || it.h === me, my = it.a === me ? 0 : 1;
  const kind = it.kind === 'po' ? 'Playoffs' : it.kind === 'tb' ? 'Tiebreaker' : `Week ${S.weekOf(it.d)}`;
  return `<div class="gl ${mine ? (it.w === me ? 'good' : 'bad') : ''}"><span class="mute">${kind}</span> ${TN(it.a)} <b class="num">${it.sc[0]}</b> : <b class="num">${it.sc[1]}</b> ${TN(it.h)}${it.inn !== 9 ? `<span class="mute"> (${it.inn} inn)</span>` : ''}${mine ? ` <span class="mute">${it.cheer && it.cheer[my] ? '📣 ' : ''}revenue ${$M(it.rev[my])}</span>` : ''}</div>`;
}
function vSHub() {
  const L = G.L, me = L.human, g = S.humanGame(L), busy = G.simming;
  let next = '';
  if (L.manual) next = `<div class="card nextg"><h3>Game in progress</h3><p>${esc(L.manual.names[0])} vs ${esc(L.manual.names[1])}</p><button class="go" data-act="sresume">Resume game</button></div>`;
  else if (g) {
    const opp = g.a === me ? g.h : g.a, home = g.h === me, sp = S.nextStarter(L, me), osp = S.nextStarter(L, opp);
    const kind = g.kind === 'po' ? (L.playoff.mlb ? S.poName(L, L.playoff.ser.find(x => x.id === g.sid)) : L.playoff.ts ? 'Taiwan Series' : 'Playoff challenge series') : g.kind === 'tb' ? 'Half-season tiebreaker' : `Game ${L.day % S.LG.series + 1} of ${S.LG.series}`;
    next = `<div class="card nextg"><h3>Today: ${kind}</h3><p style="font-size:18px">${home ? `Home vs <b>${TN(opp)}</b> (you bat last)` : `At <b>${TN(opp)}</b> (you bat first)`}</p>
    <p class="mute">Our starter: ${esc(L.pl[sp].n)} (stamina ${SX(L.sta[sp])}/${SX(L.pl[sp].mx)}${myT().todaySP === sp ? ', your pick' : ''})<button class="ghost" style="min-height:30px;padding:2px 10px;font-size:13px;margin:0 6px" data-act="spitch">Change</button> · their starter: ${esc(L.pl[osp].n)} (stamina ${SX(L.sta[osp])}/${SX(L.pl[osp].mx)})</p>
    <p class="mute" style="margin:0 0 8px">${S.LG.noCheer ? '' : `📣 Cheer squad: ${myT().cheer ? '<b>on</b> (revenue ×2 this game, fee ' + $M(S.CHEER_COST) + ')' : 'off'} · `}🧠 Sim tactics: ${TACS.filter(x => x[0] !== 'rest').map(([k, n, ls]) => ls[((myT().tac || {})[k] || 0) + 1]).join('・')} <button data-act="gotac">Adjust</button></p>
    <div class="row"><button class="go" data-act="splay" ${busy ? 'disabled' : ''}>Manage it myself</button><button data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>Sim today</button>
    ${L.phase === 'regular' ? `<button data-act="ssim" data-v="week" ${busy ? 'disabled' : ''}>Sim to end of week</button><button data-act="ssim" data-v="month" ${busy ? 'disabled' : ''}>Sim a month</button><button data-act="ssim" data-v="half" ${busy ? 'disabled' : ''}>Sim to the end of the ${L.day < S.HALF ? 'first half' : 'season'}</button>` : `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>Sim the whole postseason</button>`}</div>
    ${busy ? `<p class="prompt">Simulating…</p>` : ''}</div>`;
  } else if (L.phase === 'playoff' || L.phase === 'tiebreak') {
    next = `<div class="card nextg"><h3>${L.phase === 'tiebreak' ? 'Half-season tiebreaker' : 'Playoffs in progress'}</h3><p class="mute">Your team doesn't play today.</p><div class="row"><button class="go" data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>See the next result</button>${L.phase === 'playoff' ? `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>Sim the whole postseason</button>` : ''}</div></div>`;
  }
  const P = L.playoff;
  const po = P && P.mlb ? poCardMLB() : P ? `<div class="card"><h3>Playoffs</h3>
    <p>Challenge series (best of 5): ${TN(P.cs.hi)} <b class="num">${P.cs.w[0]}</b> : <b class="num">${P.cs.w[1]}</b> ${TN(P.cs.lo)} <span class="mute">${TN(P.cs.hi)} starts up 1-0</span></p>
    <p>Taiwan Series (best of 7): ${P.ts ? `${TN(P.ts.hi)} <b class="num">${P.ts.w[0]}</b> : <b class="num">${P.ts.w[1]}</b> ${TN(P.ts.lo)}` : `${TN(P.seed1)} awaits an opponent`}</p>${P.done ? `<p class="money">🏆 Champions: ${TN(P.champ)}</p>` : ''}</div>` : '';
  const key = L.day < S.HALF ? 'h1' : 'h2';
  const mine = L.log.filter(it => it.a === me || it.h === me).slice(0, 10);
  const myPay = S.payroll(L, me), myTax = S.LUX && L.phase !== 'draft' ? S.luxTax(L, myPay) : 0;   // 月薪超過稅線：提醒要繳豪華稅、怎麼降
  const luxNote = myTax ? `<div class="card" style="border-color:#c9a227"><h3>⚠️ Payroll over the luxury tax line</h3><p>Your payroll is <b>${$M(myPay)}</b>; the tax line is ${$M(S.curCap(L))}, so you pay a luxury tax of <b class="tired">${money(myTax)}</b> a month (taken with the weekly payroll).</p><p class="mute">To pay less: release bench players you do not need in Roster and Training, or trade high salaries for cheaper players. Below the line you pay nothing and get a share of the tax other teams pay.</p><button class="ghost" data-act="sv" data-v="roster">Adjust roster</button></div>` : '';
  return `<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${next}${luxNote}${L.offer ? offerCard() : ''}${po}
  ${L.rec ? (S.DIVS ? '' : standTable(L.phase === 'regular' ? key : 'year', L.phase === 'regular' ? (key === 'h1' ? 'First-half standings' : 'Second-half standings') : 'Season standings')) : ''}
  </div><div style="display:grid;gap:12px;align-content:start">
  <div class="card"><h3>Recent games</h3>${mine.length ? mine.map(gameLine).join('') : '<span class="mute">No games yet</span>'}</div>
  <div class="card"><h3>League news</h3><div class="news-feed">${L.news.slice(0, 14).map(n => `<div class="${n.cls}">${esc(n.text)}</div>`).join('')}</div></div></div></div>${L.rec && S.DIVS ? `<div class="grid2" style="margin-top:12px">${divTables()}</div>` : ''}`;
}
/* 陣容與訓練 */
function injTag(id) { const L = G.L, k = (L.streak || {})[id] || 0; return L.inj && L.inj[id] > 0 ? `<span class="tired">IL · out ${L.inj[id]}</span>` : k >= 8 ? `<span class="${k > S.STREAK_MAX ? 'tired' : 'mute'}">started ${k} games${k > S.STREAK_MAX ? ' straight · injury risk' : ''}</span>` : ''; }
/* ---------- 季賽：球隊管理（啦啦隊、設備、教練團） ---------- */
function scoutCard() {
  const L = G.L, me = L.human, T = myT(), sc = T.scout, f = G.scf = G.scf || { tier: 2, kind: 'F', pos: 'SS', style: 'sk' };
  const head = `<h2>✈️ International scouting</h2><p class="mute">Send a scout abroad to find international free agents; he reports back with a list after a week (5 games). The numbers in a report aren't always accurate: you only "unbox" a player's true ratings after you sign him. Better scouts are more accurate, find more players and match your request more often. Salary is whatever the report asks. There's no limit on international signings.</p>`;
  const res = G.scoutRes ? (() => { const r = G.scoutRes, k = r.tru.kind === 'F' ? [['sk', 'Contact'], ['pw', 'Power'], ['sp', 'Speed'], ['ar', 'Arm']] : [['ctl', 'Control'], ['vel', 'Stuff'], ['mx', 'Season stamina']];
    return `<div class="card ${r.sum > 0 ? 'warnc' : r.sum < 0 ? 'warnc danger' : ''}"><h3 style="margin:0 0 6px">📦 Unboxed: ${esc(r.tru.n)} ${r.sum > 0 ? 'Better than the report!' : r.sum < 0 ? 'A bit worse than the report…' : 'exactly as reported'}</h3>
    <table class="t"><thead><tr><th class="l">Rating</th><th>Scout report</th><th>Actual</th></tr></thead><tbody>${k.map(([a, l]) => `<tr><td class="l">${l}</td><td class="num">${r.rep[a]}</td><td class="num"><b>${r.tru[a]}</b>${r.tru[a] !== r.rep[a] ? ` <span class="${r.tru[a] > r.rep[a] ? '' : 'tired'}">(${r.tru[a] > r.rep[a] ? '+' : ''}${r.tru[a] - r.rep[a]})</span>` : ''}</td></tr>`).join('')}
    ${r.tru.kind === 'F' ? `<tr><td class="l">Range size</td><td class="num">${r.rep.hi - r.rep.lo}</td><td class="num"><b>${r.tru.hi - r.tru.lo}</b></td></tr>` : ''}</tbody></table><button data-act="sscout" data-v="okres">Got it</button></div>`; })() : '';
  if (sc && !sc.cands) return head + res + `<div class="card"><p>🧳 ${S.SCOUT[sc.tier].n} is abroad looking for a ${sc.kind === 'F' ? `${ZH[sc.pos]}・${S.SCOUT_F[sc.style]}Hitters` : `${sc.pos}・${S.SCOUT_P[sc.style]}pitchers`}; report expected ${S.dayText(Math.min(sc.due, S.DAYS - 1))} (${Math.max(1, sc.due - L.day)} games to go).</p></div>`;
  if (sc && sc.cands) {
    const rows = sc.cands.map((c, i) => prow(c.rep, { wide: true, tag: ' ' + (c.ok ? '<span class="tag">Matches request</span>' : `<span class="tag tired">Not quite: ${c.tru.kind === 'F' ? ZH[c.pos] + '・' + S.SCOUT_F[c.style] : c.pos + '・' + S.SCOUT_P[c.style]}</span>`), ex: c.rep.kind === 'P' ? `Season stamina ${SX(c.rep.mx)}` : `Range size ${c.rep.hi - c.rep.lo}`, price: `Salary ${$M(c.tru.sal)}`, btn: `<button class="go" data-act="sscout" data-v="sign:${i}">Sign</button>` })).join('');
    return head + res + `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${S.SCOUT[sc.tier].n}'s report (${sc.cands.length} players)</h3><button data-act="sscout" data-v="drop">${G.dropAsk ? 'Drop them all?' : 'Drop all'}</button></div>
      <p class="mute">You can sign only one player from the list; sign one or drop them all before sending another scout. If you're short on payroll room, release players under Roster & training first.</p><div class="plist">${rows}</div></div>`;
  }
  const opt = (k, list, cur) => `<select data-scf="${k}">${list.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const posList = f.kind === 'F' ? E.POS.map(k => [k, ZH[k]]) : [['SP', 'SP'], ['RP', 'RP']];
  const stList = Object.entries(f.kind === 'F' ? S.SCOUT_F : S.SCOUT_P);
  return head + res + `<div class="grid3">${[1, 2, 3].map(t => { const x = S.SCOUT[t]; return `<div class="card ${f.tier === t ? 'pick' : ''}"><h3 style="margin:0">${x.n}</h3><p class="mute">Fee ${$M(x.fee)} · finds ${x.cnt} players · match ${Math.round(x.match * 100)}%<br>Accurate ratings ${Math.round(x.odds[0] * 100)}% · error ±${x.mag[0]}–${x.mag[1]}</p><button class="${f.tier === t ? 'go' : ''}" data-act="sscout" data-v="tier:${t}">${f.tier === t ? 'Selected' : 'Choose'}</button></div>`; }).join('')}</div>
  <div class="card"><div class="row" style="align-items:center">Looking for ${opt('kind', [['F', 'Hitters'], ['P', 'pitchers']], f.kind)} position ${opt('pos', posList, f.pos)} type ${opt('style', stList, f.style)}
  <button class="go" data-act="sscout" data-v="send" ${T.cash < S.SCOUT[f.tier].fee || L.phase === 'offseason' ? 'disabled' : ''}>Send the ${S.SCOUT[f.tier].n} (${$M(S.SCOUT[f.tier].fee)})</button></div>${L.phase === 'offseason' ? '<p class="mute">You can\'t send scouts during the offseason.</p>' : ''}</div>`;
}

/* ---------- 財務報表 ---------- */
const FIN_GRP = { gate: 'i', bat: 'i', pit: 'i', play: 'i', clutch: 'i', cheer: 'i', bonus: 'i' };
const fsum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const fmtW = v => `${v < 0 ? '−' : v > 0 ? '+' : ''}${$M(Math.abs(Math.round(v)))}`;
const wkLabel = e => typeof e.wk === 'number' ? `Season ${e.y}・Week ${e.wk}` : `Season ${e.y} · season awards`;
function niceStep(span, n) { const raw = span / n, m = Math.pow(10, Math.floor(Math.log10(raw))); for (const k of [1, 2, 2.5, 5, 10]) if (k * m >= raw) return k * m; return 10 * m; }
function finTip(e) {
  const S0 = window.YQS, inc = fsum(e.i), out = fsum(e.o);
  const li = (o, M) => Object.keys(M).filter(k => o[k]).map(k => `<div class="tr"><span>${M[k]}</span><b>${Math.round(o[k])}</b></div>`).join('');
  return `<b>${wkLabel(e)}</b>${e.g ? `<div class="mute">${e.g} G ${e.w} W</div>` : ''}<div class="tr in"><span>Income</span><b>${$M(Math.round(inc))}</b></div>${li(e.i, S0.FIN_IN)}<div class="tr out"><span>Expenses</span><b>${$M(Math.round(out))}</b></div>${li(e.o, S0.FIN_OUT)}<div class="tr net"><span>Net</span><b>${fmtW(inc - out)}</b></div><div class="tr"><span>Cash at week's end</span><b>${$M(Math.round(e.cash))}</b></div>`;
}
function cashChart(rows) {
  const nar = innerWidth < 700, W = nar ? 380 : 680, H = nar ? 210 : 230, l = 44, r = nar ? 52 : 64, tp = 14, b = 26, iw = W - l - r, ih = H - tp - b;
  const vals = rows.map(e => e.cash), lo = Math.min(0, ...vals), hi = Math.max(1000, ...vals) * 1.05;
  const step = niceStep(hi - lo, 5), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const X = i => l + (rows.length === 1 ? iw / 2 : i * iw / (rows.length - 1)), Y = v => tp + ih - (v - y0) / (y1 - y0) * ih;
  let g = '';
  for (let v = y0; v <= y1 + 1e-6; v += step) g += `<line x1="${l}" x2="${l + iw}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'zero' : 'grid'}"/><text x="${l - 8}" y="${Y(v) + 4}" class="ax" text-anchor="end">${$M(Math.round(v))}</text>`;
  const ref = (v, c, t) => `<line x1="${l}" x2="${l + iw}" y1="${Y(v)}" y2="${Y(v)}" class="ref ${c}"/><text x="${l + iw + 6}" y="${Y(v) + 4}" class="ax ${c}">${t}</text>`;
  g += ref(800, 'warn', '$80M warning') + ref(400, 'danger', '$40M danger');
  // 換季分隔線
  rows.forEach((e, i) => { if (i && e.y !== rows[i - 1].y) g += `<line x1="${X(i)}" x2="${X(i)}" y1="${tp}" y2="${tp + ih}" class="sep"/><text x="${X(i) + 4}" y="${tp + 10}" class="ax">Season ${e.y}</text>`; });
  const pts = rows.map((e, i) => `${X(i).toFixed(1)},${Y(e.cash).toFixed(1)}`).join(' ');
  const area = rows.length > 1 ? `<polygon class="area" points="${X(0)},${Y(Math.max(y0, 0))} ${pts} ${X(rows.length - 1)},${Y(Math.max(y0, 0))}"/>` : '';
  const last = rows[rows.length - 1], lx = X(rows.length - 1), ly = Y(last.cash);
  const hw = rows.length > 1 ? iw / (rows.length - 1) : iw;
  const hits = rows.map((e, i) => `<g class="hit" data-tip="${esc(finTip(e))}"><rect x="${X(i) - hw / 2}" y="${tp}" width="${hw}" height="${ih}"/><line x1="${X(i)}" x2="${X(i)}" y1="${tp}" y2="${tp + ih}" class="xh"/><circle cx="${X(i)}" cy="${Y(e.cash)}" r="5" class="dot"/></g>`).join('');
  const xl = rows.length > 1 ? `<text x="${l}" y="${H - 6}" class="ax">${esc(wkLabel(rows[0]))}</text><text x="${l + iw}" y="${H - 6}" class="ax" text-anchor="end">${esc(wkLabel(last))}</text>` : '';
  return `<svg class="fchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly cash">${g}${area}<polyline class="cashl" points="${pts}"/><circle cx="${lx}" cy="${ly}" r="4" class="enddot"/><text x="${Math.min(lx + 6, l + iw - 4)}" y="${ly - 9}" class="lbl" text-anchor="${lx > l + iw - 60 ? 'end' : 'start'}">${$M(Math.round(last.cash))}</text>${xl}${hits}</svg>`;
}
function plChart(rows) {
  const nar = innerWidth < 700, W = nar ? 380 : 680, H = nar ? 210 : 230, l = 44, r = nar ? 52 : 64, tp = 14, b = 26, iw = W - l - r, ih = H - tp - b;
  const inc = rows.map(e => fsum(e.i)), out = rows.map(e => fsum(e.o));
  const hi = Math.max(50, ...inc) * 1.05, lo = -Math.max(50, ...out) * 1.05;
  const step = niceStep(hi - lo, 5), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const Y = v => tp + ih - (v - y0) / (y1 - y0) * ih, cw = iw / rows.length, bw = Math.max(2, Math.min(22, cw - 2));
  let g = '';
  for (let v = y0; v <= y1 + 1e-6; v += step) g += `<line x1="${l}" x2="${l + iw}" y1="${Y(v)}" y2="${Y(v)}" class="${Math.abs(v) < 1e-6 ? 'zero' : 'grid'}"/><text x="${l - 8}" y="${Y(v) + 4}" class="ax" text-anchor="end">${fmtW(v).replace('+', '')}</text>`;
  const rad = Math.min(4, bw / 2);
  const bar = (x, v, cls) => { if (!v) return ''; const h = Math.abs(Y(v) - Y(0)), up = v > 0, y = up ? Y(v) : Y(0), rr = Math.min(rad, h);
    // 只把遠離 0 軸那一端做圓角
    return up ? `<path class="${cls}" d="M${x},${Y(0)}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + bw - rr}Q${x + bw},${y} ${x + bw},${y + rr}V${Y(0)}Z"/>` : `<path class="${cls}" d="M${x},${Y(0)}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + bw - rr}Q${x + bw},${y + h} ${x + bw},${y + h - rr}V${Y(0)}Z"/>`; };
  rows.forEach((e, i) => { const x = l + i * cw + (cw - bw) / 2, net = inc[i] - out[i];
    g += `<g class="hit" data-tip="${esc(finTip(e))}"><rect x="${l + i * cw}" y="${tp}" width="${cw}" height="${ih}"/>${bar(x, inc[i], 'binc')}${bar(x, -out[i], 'bout')}<line x1="${x - 1}" x2="${x + bw + 1}" y1="${Y(net)}" y2="${Y(net)}" class="netk"/></g>`;
    if (i && e.y !== rows[i - 1].y) g += `<line x1="${l + i * cw}" x2="${l + i * cw}" y1="${tp}" y2="${tp + ih}" class="sep"/>`; });
  g += `<text x="${l + iw + 6}" y="${Y(hi / 2) + 4}" class="ax">Income</text><text x="${l + iw + 6}" y="${Y(lo / 2) + 4}" class="ax">Expenses</text>`;
  return `<svg class="fchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly income and expenses">${g}</svg>`;
}
function finCard() {
  const L = G.L, me = L.human, vt = G.fteam != null && G.fteam < L.teams.length ? G.fteam : me, T = L.teams[vt], S0 = S, all = (T.fin || []);   // vt：正在看哪一隊（預設自己，可以點聯盟比較表看別隊）
  const scope = G.fscope || 'season';
  const rows = scope === 'season' ? all.filter(e => e.y === L.year && typeof e.wk === 'number') : all;
  const head = `<div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">📊 Financials${vt !== me ? `・<span class="gold">${TN(vt)}</span>` : ''}</h2><div class="row">${vt !== me ? `<button class="ghost" data-act="sfteam" data-v="${me}">Back to my team</button>` : ''}${[['season', `Season ${L.year}`], ['all', 'All seasons']].map(([k, t]) => `<button class="${scope === k ? 'go' : ''}" data-act="fscope" data-v="${k}">${t}</button>`).join('')}</div></div>`;
  if (!rows.length) return `<div class="card fin">${head}<p class="mute">The books close every week; after the first week you'll see your cash trend and a breakdown here.</p></div>`;
  const tot = side => { const o = {}; rows.forEach(e => { for (const k in e[side]) o[k] = (o[k] || 0) + e[side][k]; }); return o; };
  const I = tot('i'), O = tot('o'), ti = fsum(I), to = fsum(O), net = ti - to, n = rows.filter(e => typeof e.wk === 'number').length || 1;
  const rec = rows.slice(-4), r4 = side => { const o = {}; rec.forEach(e => { for (const k in e[side]) o[k] = (o[k] || 0) + e[side][k]; }); return o; };
  const I4 = r4('i'), O4 = r4('o'), net4 = (fsum(I4) - fsum(O4)) / rec.length;
  const sal = (O.salF || 0) + (O.salP || 0), games = rows.reduce((a, e) => a + e.g, 0), wins = rows.reduce((a, e) => a + e.w, 0);
  const runway = net4 >= 0 ? 'Profitable' : ` about ${Math.max(0, Math.floor(T.cash / -net4))} weeks`;
  const kpi = (t, v, sub, cls) => `<div class="kpi"><div class="mute">${t}</div><b class="num ${cls || ''}">${v}</b><div class="mute sm">${sub}</div></div>`;
  const kpis = `<div class="kpis">${kpi('Cash', money(T.cash), cashZone(T.cash) === 2 ? '⚠️ below $40M' : cashZone(T.cash) ? '⚠️ below $80M' : 'above the warning line', cashZone(T.cash) === 2 ? 'neg' : '')}
    ${kpi('Total income', money(ti), `Weekly avg ${$M(Math.round(ti / n))}`)}${kpi('Total expenses', money(to), `Weekly avg ${$M(Math.round(to / n))}`)}
    ${kpi('Net', fmtW(net), `Margin ${ti ? Math.round(net / ti * 100) : 0}%`, net < 0 ? 'neg' : 'pos')}
    ${kpi('Payroll / income', ti ? Math.round(sal / ti * 100) + '%' : '—', 'A healthy club sits around 50–60%', ti && sal / ti > 0.8 ? 'neg' : '')}
    ${kpi('Runway', runway, `Last ${rec.length} weeks avg per week ${fmtW(net4)}`, net4 < 0 ? 'neg' : 'pos')}
    ${kpi('Cost per win', wins ? $M(Math.round(sal / wins)) : '—', `${games} G ${wins} W · player payroll ÷ wins`)}
    ${kpi('Revenue per game', games ? $M(Math.round(ti / games)) : '—', 'Excluding bonuses: ' + $M(games ? Math.round((ti - (I.bonus || 0)) / games) : 0))}</div>`;
  const mx = Math.max(ti, to) || 1;
  const line = (k, nm, v, v4, cls) => `<tr><td>${nm}</td><td class="num">${$M(v)}</td><td class="num">${$M(v / n)}</td><td class="num">${$M(v4 / rec.length)}</td><td class="num">${Math.round(v / ((cls === 'binc' ? ti : to) || 1) * 100)}%</td><td class="barc"><span class="${cls}" style="width:${(v / mx * 100).toFixed(1)}%"></span></td></tr>`;
  const sect = (M, X, X4, cls) => Object.keys(M).filter(k => X[k] || X4[k]).sort((a, b) => (X[b] || 0) - (X[a] || 0)).map(k => line(k, M[k], X[k] || 0, X4[k] || 0, cls)).join('');
  const sumRow = (t, v, v4, cls) => `<tr class="sum ${cls || ''}"><td>${t}</td><td class="num">${fmtW(v).replace(cls === 'plain' ? '+' : '', '')}</td><td class="num">${(v / n).toFixed(1)}</td><td class="num">${(v4 / rec.length).toFixed(1)}</td><td></td><td></td></tr>`;
  const stmt = `<div class="tscroll"><table class="ftab"><thead><tr><th>Item</th><th>${scope === 'season' ? 'This season' : 'Total'}</th><th>Weekly avg</th><th>Last ${rec.length} weeks avg</th><th>Share</th><th></th></tr></thead><tbody>
    <tr class="hd"><td colspan="6">Income</td></tr>${sect(S0.FIN_IN, I, I4, 'binc')}${sumRow('Total income', ti, fsum(I4), 'plain')}
    <tr class="hd"><td colspan="6">Expenses</td></tr>${sect(S0.FIN_OUT, O, O4, 'bout')}${sumRow('Total expenses', to, fsum(O4), 'plain')}
    ${sumRow('Net', net, fsum(I4) - fsum(O4), net < 0 ? 'neg' : 'pos')}</tbody></table></div>`;
  // 薪資結構：目前陣容
  const ros = T.roster.map(id => ({ id, p: L.pl[id], s: L.sal[id] })), tot0 = ros.reduce((a, x) => a + x.s, 0) || 1;
  const split = (t, a, b2) => { const va = a[1], vb = b2[1], pa = va / (va + vb || 1) * 100; return `<div class="split"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="mute">${a[0]} ${$M(Math.round(va))}・${b2[0]} ${$M(Math.round(vb))}/mo</span></div><div class="fsb"><span class="binc" style="width:${pa}%"></span><span class="bout" style="width:${100 - pa}%"></span></div><div class="row mute sm" style="justify-content:space-between"><span>${a[0]} ${Math.round(pa)}%</span><span>${b2[0]} ${Math.round(100 - pa)}%</span></div></div>`; };
  const sumBy = f => ros.filter(f).reduce((a, x) => a + x.s, 0);
  const top = ros.slice().sort((a, b) => b.s - a.s).slice(0, 5).map(x => { const st = (L.stats || {})[x.id], line2 = !st ? '' : x.p.kind === 'P' ? (st.outs ? `${st.w || 0} W · ERA ${(E.ern(st) * 27 / st.outs).toFixed(2)}` : 'No games this season') : (st.ab ? `AVG ${(st.h / st.ab).toFixed(3).replace(/^0/, '')}・${st.hr} HR` : 'No games this season');
    return `<div class="prow"><div class="nm"><span class="stars">${'★'.repeat(x.p.st || 1)}</span> <b>${esc(x.p.n)}</b>${FR(x.p) ? ' <span class="tag">Intl</span>' : ''} <span class="mute">${x.p.kind === 'P' ? 'pitchers' : 'Hitters'}${line2 ? '・' + line2 : ''}</span></div><div class="num">${$M(x.s)} <span class="mute">${Math.round(x.s / tot0 * 100)}%</span></div></div>`; }).join('');
  const struct = `<div class="grid2"><div>${split('Hitters vs pitchers', ['Hitters', sumBy(x => x.p.kind === 'F')], ['pitchers', sumBy(x => x.p.kind === 'P')])}${S.LG.intl ? '' : split('Domestic vs international', ['Domestic', sumBy(x => !x.p.fr)], ['Intl', sumBy(x => x.p.fr)])}
    <p class="mute sm">Payroll ${$M(Math.round(tot0))}${S0.LUX ? ` / luxury tax line ${$M(S0.curCap(L))} (hard cap ${$M(S0.hardCap(L))})${S0.luxTax(L, tot0) ? `); over the line, luxury tax each month: ${money(S0.luxTax(L, tot0))}` : ''}` : ` / cap ${$M(S0.curCap(L))}`}, actually paid each week: ${money(tot0 / 4)}. ${S0.LUX ? `Luxury tax paid this season: ${money(((T.luxY || {})[L.year]) || 0)}. ` : ''}</p></div><div><h3 style="margin:0 0 6px">Top 5 salaries</h3><div class="plist">${top}</div></div></div>`;
  // 聯盟比較：本季（點球隊名看那隊的完整報表）
  const R = (L.rec && L.rec.year) || [];
  const lg = L.teams.map((X, t) => { const rs = (X.fin || []).filter(e => e.y === L.year && typeof e.wk === 'number'), cur = X.fcur || { i: {}, o: {} };
    const a = rs.reduce((s2, e) => s2 + fsum(e.i), 0) + fsum(cur.i), o = rs.reduce((s2, e) => s2 + fsum(e.o), 0) + fsum(cur.o), r0 = R[t] || { w: 0, l: 0 };
    const salp = rs.reduce((s2, e) => s2 + (e.o.salF || 0) + (e.o.salP || 0), 0) + (cur.o.salF || 0) + (cur.o.salP || 0), pay = S0.payroll(L, t);
    return { t, a, o, pay, cash: X.cash, w: r0.w, l: r0.l, lux: S0.LUX ? S0.luxTax(L, pay) : 0, luxY: ((X.luxY || {})[L.year]) || 0, salp, eq: X.eq ? Object.values(X.eq).reduce((s2, v) => s2 + (+v || 0), 0) : 0 }; }).sort((x, y) => y.cash - x.cash);
  const league = `<div class="tscroll"><table class="ftab lgfin"><thead><tr><th>Team</th><th>W-L</th><th>Cash</th><th>Payroll</th>${S0.LUX ? '<th>Tax / month</th><th>Tax paid</th>' : ''}<th>Revenue</th><th>Expenses</th><th>Net</th><th>Payroll / revenue</th><th>Payroll per win</th></tr></thead><tbody>${lg.map(x => `<tr class="${x.t === me ? 'me' : ''}${x.t === vt ? ' sel' : ''}"><td><button class="linkb" data-act="sfteam" data-v="${x.t}">${TN(x.t)}</button></td><td class="num">${x.w}-${x.l}</td><td class="num ${x.cash < 400 ? 'neg' : ''}">${$M(x.cash)}</td><td class="num ${x.lux ? 'tired' : ''}">${$M(x.pay)}</td>${S0.LUX ? `<td class="num ${x.lux ? 'tired' : ''}">${x.lux ? Math.round(x.lux) : '—'}</td><td class="num">${x.luxY ? Math.round(x.luxY) : '—'}</td>` : ''}<td class="num">${$M(x.a)}</td><td class="num">${$M(x.o)}</td><td class="num ${x.a - x.o < 0 ? 'neg' : 'pos'}">${fmtW(x.a - x.o)}</td><td class="num">${x.a ? Math.round(x.salp / x.a * 100) + '%' : '—'}</td><td class="num">${x.w ? $M(x.salp / x.w) : '—'}</td></tr>`).join('')}</tbody></table></div><p class="mute sm">Tap a team name to see that team full financial report (cash trend, weekly income, income statement, payroll breakdown). Sorted by cash.</p>`;
  return `<div class="card fin">${head}
    <h3>League finances <span class="mute sm">Season ${L.year}</span></h3>${league}
    ${kpis}
    <h3>Cash trend <span class="mute sm">cash after each week's books</span></h3>${cashChart(rows)}
    <h3>Weekly income and expenses <span class="mute sm"><i class="lg binc"></i>Income <i class="lg bout"></i>Expenses <i class="lg netk"></i>Net · hover or tap for details</span></h3>${plChart(rows)}
    <h3>Income statement</h3>${stmt}
    <h3>Payroll breakdown <span class="mute sm">current roster</span></h3>${struct}</div>`;
}
/* ---------- 交易 ---------- */
function statBrief(id) {
  const L = G.L, p = L.pl[id], st = (L.stats || {})[id];
  if (!st) return 'No games this season';
  return p.kind === 'P' ? (st.outs ? `${st.w || 0} W · ERA ${(E.ern(st) * 27 / st.outs).toFixed(2)}` : 'No games this season') : (st.ab ? `AVG ${(st.h / st.ab).toFixed(3).replace(/^0/, '')}・${st.hr} HR` : 'No games this season');
}
const pRole = p => { const L = G.L, t = L && L.own ? L.own[p.id] : null; if (t != null) return L.teams[t].rot.includes(p.id) ? 'SP' : 'Bullpen'; return 'pitchers'; };   // 投手不分先發、後援（看怎麼用）
const roleOf = p => (p.age != null ? p.age + ' yrs · ' : '') + (p.kind === 'P' ? pRole(p) : p.pos.join('/'));
/* ---------- 交易：各隊球員一覽（薪資、能力、本季成績，可排序，可直接加入交易） ---------- */
function playerBrowser() {
  const L = G.L, me = L.human, v = G.tv = G.tv || { t: 'all', k: 'F', s: 'tal', asc: false };
  const f3 = x => x.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const st = id => (L.stats || {})[id] || {};
  const C = v.k === 'F' ? [
    ['tal', 'Rating', id => S.talent(L, id), x => Math.round(x)], ['sal', 'Salary', id => L.sal[id], x => $M(x)], ['age', 'Age', id => L.pl[id].age || 0],
    ['sk', 'Contact', id => L.pl[id].sk], ['pw', 'Power', id => L.pl[id].pw], ['sp', 'Speed', id => L.pl[id].sp], ['ar', 'Arm', id => L.pl[id].ar], ['rg', 'Range', id => L.pl[id].hi - L.pl[id].lo], ['er', 'Error', id => E.erOf(L.pl[id])],
    ['g', 'G', id => st(id).g || 0], ['avg', 'AVG', id => st(id).ab ? st(id).h / st(id).ab : 0, f3],
    ['obp', 'OBP', id => { const x = st(id), n = (x.ab || 0) + (x.bb || 0); return n ? (x.h + (x.bb || 0)) / n : 0; }, f3],
    ['hr', 'HR', id => st(id).hr || 0], ['rbi', 'RBI', id => st(id).rbi || 0], ['sb', 'Steals', id => st(id).sb || 0],
    ['ops', 'OPS', id => { const x = st(id), n = (x.ab || 0) + (x.bb || 0); return (n ? (x.h + (x.bb || 0)) / n : 0) + (x.ab ? (x.h + (x.d || 0) + 3 * (x.hr || 0)) / x.ab : 0); }, f3]]
    : [['tal', 'Rating', id => S.talent(L, id), x => Math.round(x)], ['sal', 'Salary', id => L.sal[id], x => $M(x)], ['age', 'Age', id => L.pl[id].age || 0],
    ['ctl', 'Control', id => L.pl[id].ctl], ['vel', 'Stuff', id => L.pl[id].vel], ['mx', 'Stamina', id => SX(L.pl[id].mx)],
    ['g', 'G', id => st(id).g || 0], ['w', 'W', id => st(id).w || 0], ['sv', 'SV', id => st(id).sv || 0], ['outs', 'IP', id => st(id).outs || 0, ip],
    ['era', 'ERA', id => st(id).outs ? E.ern(st(id)) * 27 / st(id).outs : 99, x => x === 99 ? '—' : x.toFixed(2)],
    ['whip', 'WHIP', id => st(id).outs ? ((st(id).h || 0) + (st(id).bb || 0)) * 3 / st(id).outs : 99, x => x === 99 ? '—' : x.toFixed(2)],
    ['k', 'K', id => st(id).k || 0]];
  const teams = v.t === 'all' ? S.TIDX() : [+v.t];
  let ids = [].concat(...teams.map(t => L.teams[t].roster)).filter(id => L.pl[id].kind === v.k);
  const col = C.find(c => c[0] === v.s) || C[0];
  ids.sort((a, b) => (v.asc ? 1 : -1) * (col[2](a) - col[2](b)));
  const tr = G.tr, open = S.tradeOpen(L);
  const th = C.map(([k, h]) => `<th class="sortable ${v.s === k ? 'on' : ''}" data-act="tvsort" data-v="${k}">${h}${v.s === k ? (v.asc ? ' ▲' : ' ▼') : ''}</th>`).join('');
  const rows = ids.map(id => { const p = L.pl[id], t = L.own[id], mine = t === me, inj = S.injured(L, id), lock = p.trd === L.year;
    const picked = tr && ((mine && tr.give.includes(id)) || (!mine && tr.b === t && tr.get.includes(id)));
    const btn = !open || lock ? '' : picked ? `<button class="sm" data-act="tvadd" data-v="${id}">✓ Added</button>` : `<button class="sm" data-act="tvadd" data-v="${id}">${mine ? 'Send' : 'Get'}</button>`;
    return `<tr class="${mine ? 'me' : ''}"><td class="l"><span class="mute sm">${TN(t)}</span></td><td class="l"><span class="stars">${'★'.repeat(p.st || 1)}</span> <b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b> <span class="mute sm">${p.kind === 'P' ? pRole(p) + '・' + esc(p.ty || '') : p.pos.join('/')}</span>${inj ? ' <span class="tag">IL</span>' : ''}${lock ? ' <span class="tag">just acquired</span>' : ''}${FR(p) ? ' <span class="tag">Intl</span>' : ''}</td>
      ${C.map(c => `<td class="num${c[0] === v.s ? ' hi' : ''}">${(c[3] || (x => x))(c[2](id))}</td>`).join('')}<td>${btn}</td></tr>`; }).join('');
  const tb = [['all', 'All'], ...S.TIDX().map(t => [String(t), TN(t)])].map(([k, l]) => `<button class="${String(v.t) === k ? 'go' : ''}" data-act="tvt" data-v="${k}">${l}</button>`).join('');
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📋 League player browser (${ids.length} players)</h3>
    <div class="row"><button class="${v.k === 'F' ? 'go' : ''}" data-act="tvk" data-v="F">Hitters</button><button class="${v.k === 'P' ? 'go' : ''}" data-act="tvk" data-v="P">Pitchers</button></div></div>
    <div class="row trteams" style="margin:8px 0">${tb}</div>
    <p class="mute sm">Tap a column header to sort, tap a name for details. ${open ? '"Get" makes that team your trade partner and adds the player; "Send" adds one of your own players. ' : 'Trading is closed right now; view only. '}Rating is an overall ability score.</p>
    <div class="tscroll tvb"><table class="ftab stt"><thead><tr><th class="l">Team</th><th class="l">Player</th>${th}<th></th></tr></thead><tbody>${rows || '<tr><td colspan="20" class="mute">No players</td></tr>'}</tbody></table></div></div>`;
}
function trRow(id, side, on) {
  const L = G.L, p = L.pl[id], lock = p.trd === L.year, inj = S.injured(L, id);
  return `<label class="prow trrow ${on ? 'on' : ''} ${lock ? 'lock' : ''}"><input type="checkbox" data-trsel="${side}:${id}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}>
    <div class="nm"><span class="stars">${'★'.repeat(p.st || 1)}</span> <b>${esc(p.n)}</b> <span class="mute">${roleOf(p)}</span>${FR(p) ? ' <span class="tag">Intl</span>' : ''}${inj ? ' <span class="tag">IL</span>' : ''}${lock ? ' <span class="tag">just acquired</span>' : ''}
    <div class="st"><span>Rating <b>${Math.round(S.talent(L, id))}</b></span><span>Salary ${$M(L.sal[id])}</span><span>${statBrief(id)}</span></div></div></label>`;
}
/* 交易比較表：雙方球員的數值和本季成績並排 */
function cmpTable(rows) {   // rows: [[id, '得到'|'送出'], ...]
  const L = G.L, F = rows.filter(([id]) => L.pl[id].kind === 'F'), P = rows.filter(([id]) => L.pl[id].kind === 'P');
  const nm = (id, side) => `<td class="l"><span class="tag ${side === 'get' ? 'gin' : 'gout'}">${side}</span> <b class="pn" data-act="pinfo" data-v="${id}">${esc(L.pl[id].n)}</b><div class="mute sm">${'★'.repeat(L.pl[id].st || 1)} ${roleOf(L.pl[id])}${FR(L.pl[id]) ? ' · Intl' : ''}</div></td>`;
  const best = (list, f, low) => { const v = list.map(([id]) => f(id)); const m = low ? Math.min(...v) : Math.max(...v); return id => list.length > 1 && f(id) === m ? ' class="num hi"' : ' class="num"'; };
  let out = '';
  if (F.length) {
    const st = id => (L.stats || {})[id] || {}, cols = [['Rating', id => Math.round(S.talent(L, id))], ['Contact', id => L.pl[id].sk], ['Power', id => L.pl[id].pw], ['Speed', id => L.pl[id].sp], ['Arm', id => L.pl[id].ar], ['Range', id => rngW(L.pl[id], L.pl[id].pos[0])], ['Error', id => E.erOf(L.pl[id]), 1]];
    const hb = cols.map(([, f, low]) => best(F, f, low));
    out += `<div class="tscroll"><table class="ftab cmp"><thead><tr><th>Hitter</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}<th>Salary</th><th>This season</th></tr></thead><tbody>${F.map(([id, side]) => { const x = st(id);
      return `<tr>${nm(id, side)}${cols.map(([, f], i) => `<td${hb[i](id)}>${f(id)}</td>`).join('')}<td class="num">${$M(L.sal[id])}</td><td class="sm">${x.ab ? `${(x.h / x.ab).toFixed(3).replace(/^0/, '')}・${x.hr} HR · ${x.rbi} RBI · ${x.sb || 0} SB` : 'did not play'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  if (P.length) {
    const st = id => (L.stats || {})[id] || {}, cols = [['Rating', id => Math.round(S.talent(L, id))], ['Control', id => L.pl[id].ctl], ['Stuff', id => L.pl[id].vel], ['Stamina', id => SX(L.pl[id].mx)], ['K zone', id => L.pl[id].tb.K[1]]];
    const hb = cols.map(([, f]) => best(P, f));
    out += `<div class="tscroll"><table class="ftab cmp"><thead><tr><th>Pitcher</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}<th>Type</th><th>Salary</th><th>This season</th></tr></thead><tbody>${P.map(([id, side]) => { const x = st(id);
      return `<tr>${nm(id, side)}${cols.map(([, f], i) => `<td${hb[i](id)}>${f(id)}</td>`).join('')}<td class="sm">${esc(L.pl[id].ty || '')}</td><td class="num">${$M(L.sal[id])}</td><td class="sm">${x.outs ? `${x.w || 0}-${x.l || 0}${x.sv ? `・${x.sv} SV` : ''} · ERA ${(E.ern(x) * 27 / x.outs).toFixed(2)}・${x.k || 0} K` : 'did not play'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  return out + `<p class="mute sm">Stamina = season stamina max; K zone = strikeout on a roll from 1 to this number; Range = range size at his main position; Error = chance (%) that he mishandles a ball he reaches (lower is better). The best number in each column is gold; tap a name for full ratings.</p>`;
}
function offerCard() {
  const L = G.L, f = L.offer; if (!f) return '';
  const pl = ids => ids.map(id => `<b>${esc(L.pl[id].n)}</b><span class="mute"> (${'★'.repeat(L.pl[id].st || 1)} ${roleOf(L.pl[id])} · rating ${Math.round(S.talent(L, id))} · salary ${$M(L.sal[id])})</span>`).join(', ');
  const cash = f.cash > 0 ? ` + cash <b>${$M(f.cash)}</b>` : '', want = f.cash < 0 ? ` + you pay <b>${$M(-f.cash)}</b>` : '';
  const e = S.tradeCheck(L, f.t, L.human, f.give, f.get, f.cash) || (f.give.length && !S.acqOK(L, L.human) ? S.ACQ_MSG + ' (offer good through the end of the week)' : '');
  return `<div class="card offer"><h3 style="margin:0 0 6px">📨 ${TN(f.t)} (${S.MODE_N[S.teamMode(L, f.t)]}) want a ${S.POS_N[f.pos] || ''}</h3>
    <p>They offer: ${pl(f.give)}${cash}</p><p>For your: ${pl(f.get)}${want}</p>
    ${e ? `<p class="neg">Can't be done right now: ${esc(e)}</p>` : ''}<p class="mute sm">Good through the end of this week. Accepting or declining doesn't use up your own trade proposal this week.</p>
    ${G.offCmp ? cmpTable(f.give.map(id => [id, 'get']).concat(f.get.map(id => [id, 'Send']))) : ''}
    <div class="row"><button data-act="offcmp">${G.offCmp ? 'Hide ratings' : '📋 Compare ratings'}</button><button class="go" data-act="offer" data-v="yes" ${e ? 'disabled' : ''}>${G.offAsk ? 'Accept for sure?' : 'Accept'}</button><button data-act="offer" data-v="no">Decline</button></div></div>`;
}
function vTrade() {
  const L = G.L, me = L.human, T = myT();
  const open = S.tradeOpen(L);
  const hist = (L.trades || []).slice(0, 10).map(x => `<div class="mute sm">Season ${x.y}${x.d != null ? `・${S.dayText(x.d)}` : ''}: ${esc(x.text.replace(/^Trade: /, ''))}</div>`).join('') || '<p class="mute">No trades yet.</p>';
  const rule = `<p class="mute">You can propose one trade a week to one team (whether it goes through or not, you wait until next week to try again). Up to ${S.TRADE_MAX} players a side, plus up to ${$M(S.TRADE_CASH)} in cash. After the trade both teams must meet the roster minimums and the ${S.LUX ? 'hard payroll cap (for the team whose payroll goes up)' : 'payroll cap'} and have a catcher. <b>No trades from August 1</b> through the playoffs; trading opens again during the offseason salary phase. A player acquired in a trade can't be traded again the same season. <b>One addition per day</b> (free agent, international signing or trade, combined). Computer teams decide based on their weaknesses, their status (contending / holding / rebuilding), cash and payroll.</p>`;
  if (!open) return `${offerCard()}<div class="card"><h3>Trades</h3><p class="warnc" style="padding:8px 10px;border-radius:10px">${L.phase === 'regular' ? 'Past the trade deadline (no trades from August 1); trading reopens in the offseason salary phase.' : 'Trading is closed right now.'}</p>${rule}</div><div class="card"><h3>League transactions</h3>${hist}</div>${playerBrowser()}`;
  const tr = G.tr = G.tr && G.tr.y === L.year ? G.tr : { y: L.year, b: null, give: [], get: [], cash: 0 };
  tr.give = tr.give.filter(id => T.roster.includes(id));
  const teams = S.TIDX().filter(t => t !== me).map(t => { const w = S.weakSpot(L, t);
    return `<button class="${tr.b === t ? 'go' : ''}" data-act="trteam" data-v="${t}">${TN(t)}<span class="mute sm"> ${S.MODE_N[S.teamMode(L, t)]}${w ? ` · needs a ${S.POS_N[w.pos]}` : ''}</span></button>`; }).join('');
  const used = T.trKey === S.tradeKey(L), last = T.trLast && T.trLast.key === S.tradeKey(L) ? T.trLast : null;
  let res = '';
  if (last) {
    const nm = ids => ids.map(id => L.pl[id].n).join(', ') || '(nothing)';
    const what = `${TN(last.b)}: you offered ${esc(nm(last.give))}${last.cash > 0 ? ` + ${$M(last.cash)}` : ''} for ${esc(nm(last.get))}${last.cash < 0 ? ` + ${$M(-last.cash)}` : ''}`;
    res = last.ok ? `<div class="card good">✅ <b>Deal!</b> ${what}</div>`
      : last.lv === 'close' ? `<div class="card warnc">🤏 <b>Close.</b> ${what}. They say: "Add about <b>${$M(last.need)}</b> more and we'll think about it."${last.room ? '' : ' (You\'re already at the cash limit, though; next week try adding another player.)'} Try again next week.</div>`
      : last.lv === 'far' ? `<div class="card warnc">🙅 <b>Not close.</b> ${what}. They don't think it's worth it; try again next week.</div>`
      : `<div class="card warnc danger">❌ <b>No way.</b> ${what}. They have no interest at all; try again next week.</div>`;
  }
  let body = '';
  if (tr.b != null) {
    const B = L.teams[tr.b];
    tr.get = tr.get.filter(id => B.roster.includes(id));
    const sortK = ids => ids.slice().sort((a, b) => (L.pl[a].kind > L.pl[b].kind ? 1 : L.pl[a].kind < L.pl[b].kind ? -1 : 0) || S.talent(L, b) - S.talent(L, a));
    const mine = sortK(T.roster).map(id => trRow(id, 'give', tr.give.includes(id))).join('');
    const theirs = sortK(B.roster).map(id => trRow(id, 'get', tr.get.includes(id))).join('');
    const err = S.tradeCheck(L, me, tr.b, tr.give, tr.get, tr.cash) || (tr.get.length && !S.acqOK(L, me) ? S.ACQ_MSG : '');
    const after = (t, out, inn) => { const r = L.teams[t].roster.filter(id => !out.includes(id)).concat(inn), k = x => r.filter(id => L.pl[id].kind === x).length, pay = r.reduce((s, id) => s + L.sal[id], 0);
      return `Hitters ${k('F')}${LIM('F')} · Pitchers ${k('P')}${LIM('P')}・<span class="${r.length > S.MAXT ? 'neg' : ''}">total ${r.length}/${S.MAXT}</span>${S.LG.intl ? '' : ` · Intl ${r.filter(id => L.pl[id].fr).length}/${S.FOREIGN_MAX}`} · payroll <b class="${pay > S.capFor(L, t) && pay > S.payroll(L, t) ? 'neg' : ''}">${$M(pay)}</b>/${S.LUX ? `tax line ${S.curCap(L)} · hard cap ${S.capFor(L, t)}${S.luxTax(L, pay) ? ` · <span class="tired">luxury tax ${money(S.luxTax(L, pay))}</span>` : ''}` : $M(S.curCap(L))}`; };
    const c = tr.cash, cl = c > 0 ? `I pay ${$M(c)}` : c < 0 ? `They pay me ${$M(-c)}` : 'No cash';
    const w = S.weakSpot(L, tr.b);
    body = `<div class="card"><p class="mute" style="margin-top:0">${TN(tr.b)} are <b>${S.MODE_N[S.teamMode(L, tr.b)]}</b>${w ? `; their weakest spot is <b>${S.POS_N[w.pos]}</b> (${esc(L.pl[w.id].n)}, rating ${Math.round(S.talent(L, w.id))})` : ''}. Cash ${money(B.cash)}. <span class="sm">Rating = ability score, adjusted up to ±8 by this season's stats.</span></p>
      <p>Send: <b>${tr.give.map(id => esc(L.pl[id].n)).join(', ') || '(none yet)'}</b> Get: <b>${tr.get.map(id => esc(L.pl[id].n)).join(', ') || '(none yet)'}</b></p>
      ${tr.give.length || tr.get.length ? cmpTable(tr.get.map(id => [id, 'get']).concat(tr.give.map(id => [id, 'Send']))) : ''}
      <h3>Cash: <b>${cl}</b></h3><input type="range" min="-${S.TRADE_CASH}" max="${S.TRADE_CASH}" step="10" value="${c}" data-trc="1" style="width:100%"><div class="row mute sm" style="justify-content:space-between"><span>← they pay me ${$M(S.TRADE_CASH)}</span><span>no cash</span><span>I pay ${$M(S.TRADE_CASH)} →</span></div>
      <p class="sm">After the trade, us: ${after(me, tr.give, tr.get)}<br>After the trade, ${TN(tr.b)}: ${after(tr.b, tr.get, tr.give)}</p>
      ${err && (tr.give.length || tr.get.length) ? `<p class="neg">⚠️ ${esc(err)}</p>` : ''}
      <div class="row"><button class="go" data-act="trask" ${err || used ? 'disabled' : ''}>${used ? 'Already proposed this week' : `Propose to ${TN(tr.b)}`}</button><button data-act="trclear">Clear</button></div>
      <div class="grid2" style="margin-top:12px"><div><h3>Send (us)<span class="mute sm"> selected ${tr.give.length}/${S.TRADE_MAX}</span></h3><div class="plist trlist">${mine}</div></div>
      <div><h3>Get (${TN(tr.b)})<span class="mute sm"> selected ${tr.get.length}/${S.TRADE_MAX}</span></h3><div class="plist trlist">${theirs}</div></div></div>
      </div>`;
  }
  return `${offerCard()}${res}<div class="card"><h3 style="margin-top:0">Trades <span class="mute sm">${used ? 'already proposed this week, try next week' : '1 proposal left this week'}</span></h3>${rule}
    <div class="row trteams">${teams}</div>${tr.b == null ? '<p class="mute">Pick a team first, or pick players straight from the League player browser below.</p>' : ''}</div>${body}
    ${playerBrowser()}
    <div class="card"><h3>League transactions</h3>${hist}</div>`;
}
const DIFF_DESC = ['Normal: the computer drafts, manages and plays the usual way.', 'Hard: the computer drafts smarter (it knows Power pays off most in this game and fills positions), sets better lineups, prioritizes young players in special training and optimizes in-game tactics; your trade proposals need to give it 5% more value.', 'Hell: everything in Hard, and the computer manages smarter: it sets each lineup against the opposing starter and player form, uses pinch hitters in key at-bats, brings in better gloves when protecting a late lead, saves its best reliever for high-leverage spots, finds its weakest position every week and upgrades it with free agents, and hires coaches and buys equipment on a plan when it has cash to spare. Computer teams get no extra money; your trade proposals need to give it 10% more value.'];
/* 模擬戰術 */
const TACS = [
  ['st', '🏃 Stealing', ['Conservative', 'Balanced', 'Aggressive'], ['Steal only at 80%+ success, almost never caught', 'Steal at 70%+ success', 'Run at 60%, double steals too; good for fast teams, but more caught stealing']],
  ['rn', '💨 Baserunning', ['Conservative', 'Balanced', 'Aggressive'], ['Only take the extra base, try to score or break for home on grounders when it\'s a good bet', 'Use the computer\'s normal judgment', 'Take the extra base more often: more runs, more outs on the bases']],
  ['bt', '🏏 Offense', ['Small ball', 'Balanced', 'Power'], ['Bunt, squeeze and bunt for hits in close games, one run at a time', 'Bunt and power swing only late in close games', 'Hitters with enough power often swing for the fences; no bunting']],
  ['gr', '🧱 Grinding', ['Never', 'Balanced', 'Often'], ['Never grind', 'Grind now and then when their starter is tiring', 'Grind often once their starter has fewer than 8 batters of stamina left to chase him early; those at-bats cost the batter 10 Contact and 10 Power']],
  ['pc', '⚾ Pitching changes', ['Long leash', 'Balanced', 'Quick hook'], ['Starters face 2 more batters after running out of stamina (tired), saving the bullpen', 'Change when the starter runs out of stamina', 'Change when the starter has 3 batters of stamina left: fewer blowups, but heavier bullpen use and faster season stamina drain']],
  ['rest', '🛌 Rest days', ['No auto-rest', 'Auto', '—'], ['No automatic rest; you handle it. Position players starting more than 10 straight games get more injury-prone', 'Players with 8+ straight starts rest automatically, up to 2 per game, replaced by the best bench fit (also applied to games you manage)', '']],
  ['dv', '🧤 Diving', ['Conservative', 'Balanced', 'Aggressive'], ['Dive only when it\'s very likely, almost no injuries', 'Dive at a 30%+ chance', 'Dive even on long shots: more outs, but about twice the injuries']]];
function vTactic() {
  const T = myT(), tc = T.tac || {};
  const rows = TACS.map(([k, n, ls, ds]) => { const v = tc[k] || 0;
    return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${n}</h3><div class="row">${ls.map((l, i) => l === '—' ? '' : `<button class="${v === i - 1 ? 'go' : ''}" data-act="stac" data-v="${k}:${i - 1}">${l}</button>`).join('')}</div></div>
      <p class="mute" style="margin:6px 0 0">${ds[v + 1]}</p></div>`; }).join('');
  const L = G.L, df = L.diff || 0;
  const diffCard = `<div class="card"><h3 style="margin-top:0">⚔️ League difficulty: ${S.DIFF_N[df]}</h3><p class="mute">${DIFF_DESC[df]}</p>
    <div class="row">${S.DIFF_N.map((n, i) => `<button class="${df === i ? 'go' : ''}" data-act="sdiff" data-v="${i}">${n}</button>`).join('')}</div><p class="mute sm">You can change it anytime; it takes effect from your next action.</p></div>`;
  return `${diffCard}<div class="card"><h3 style="margin-top:0">🧠 Sim tactics</h3><p class="mute">In simulated games the computer runs your team using these settings. Games you manage yourself are up to you. No setting is always best: choose based on your players (speed, power, bullpen depth) and their season stamina.</p>
    <button data-act="stac" data-v="reset">Reset all to Balanced</button></div><div class="grid2" style="margin-top:12px">${rows}</div>`;
}
function vSMgmt() {
  const L = G.L, me = L.human, T = myT(), up = S.upkeep(L, me), pay = S.payroll(L, me) / 4;
  const eqCard = Object.entries(S.EQ).map(([k, e]) => {
    const n = (T.eq || {})[k] || 0, as = ((T.eqA || {})[k] || []), cands = T.roster.filter(id => e.who === 'A' || L.pl[id].kind === e.who).sort((a, b) => k === 'frz' ? (L.pl[b].age || 0) - (L.pl[a].age || 0) || L.pl[b].sc - L.pl[a].sc : L.pl[b].sc - L.pl[a].sc);   // 凍結艙：老將排前面
    const sel = i => `<select data-eq="${k}" data-i="${i}"><option value="">(empty, no upkeep)</option>${cands.map(id => `<option value="${id}" ${as[i] === id ? 'selected' : ''}>${esc(L.pl[id].n)}・${L.pl[id].age != null ? L.pl[id].age + ' yrs · ' : ''}${L.pl[id].kind === 'P' ? 'pitchers' : L.pl[id].pos.join('/')}</option>`).join('')}</select>`;
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${e.n}</h3><span class="tag">${n} · in use ${as.length}</span></div>
    <p class="mute">${e.desc}. Each one <b>${$M(e.price)}</b>; upkeep <b>${$M(e.week)}</b> a week for each one assigned to a player.</p>
    ${k === 'frz' ? (() => { const busy = as.filter(id => ((T.eqA || {}).gym || []).includes(id) || ((T.eqA || {}).bat || []).includes(id) || Object.values(T.spx || {}).some(x => (x || []).includes(id))); return busy.length ? `<p class="tired sm">⚠️ ${busy.map(id => esc(L.pl[id].n)).join(', ')} is also using the weight room, the batting machine or special training, which does nothing while he's frozen; give that spot to someone else.</p>` : ''; })() : ''}
    ${n ? `<div style="display:grid;gap:6px">${Array.from({ length: n }, (_, i) => sel(i)).join('')}</div>` : ''}
    <div class="row" style="margin-top:8px"><button class="go" data-act="seq" data-v="${k}:buy" ${T.cash < e.price ? 'disabled' : ''}>Buy one (${$M(e.price)})</button>${n ? `<button data-act="seq" data-v="${k}:drop">${G.eqAsk === k ? 'Remove one? (no refund)' : 'Remove one'}</button>` : ''}</div></div>`; }).join('');
  const facCard = (k, f) => {
    if (f.staff) {   // 情蒐小組：訂閱制
      const u = T.sub && T.sub[k], on = T.fac[k] && u;
      const left = on ? Math.max(0, u.until - G.L.day) : 0;
      const stat = on ? `<p>${u.cancel ? `<b class="neg">Renewal canceled</b>, usable for ${left} more games, then disbanded` : `<b>${left} games</b> left in this term; auto-renews for ${$M(f.week)}`}</p>` : '';
      const btn = on ? (u.cancel ? `<button class="go" data-act="sfac" data-v="${k}:build">Turn auto-renew back on</button>` : `<button data-act="sfac" data-v="${k}:raze">${G.razeAsk === k ? 'Cancel renewal? (no refund)' : 'Cancel renewal'}</button>`)
        : `<button class="go" data-act="sfac" data-v="${k}:build" ${T.cash < f.week || !S.subOK(G.L) ? 'disabled' : ''}>${S.subOK(G.L) ? `Start (pay ${$M(f.week)} up front, lasts a week)` : 'Only during the season'}</button>`;
      return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${f.n}</h3>${on ? '<span class="tag">Active</span>' : ''}</div>
    <p class="mute">${f.desc}</p><p class="mute sm">Subscription: no build cost; pay ${$M(f.week)} up front and it runs for a week; it renews automatically unless you cancel. If you cancel mid-term it runs until the term ends, with no refund.</p>${stat}${btn}</div>`;
    }
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${f.n}</h3>${T.fac[k] ? '<span class="tag">Built</span>' : ''}</div>
    <p class="mute">${f.desc}</p><p>Build <b>${$M(f.build)}</b>${f.week ? ` · upkeep <b>${$M(f.week)}</b>` : ' · no upkeep'}</p>
    ${T.fac[k] ? `<button data-act="sfac" data-v="${k}:raze">${G.razeAsk === k ? 'Tear it down? (no refund)' : 'Tear down'}</button>` : `<button class="go" data-act="sfac" data-v="${k}:build" ${T.cash < f.build ? 'disabled' : ''}>Build (${$M(f.build)})</button>`}</div>`;
  };
  const fac = Object.entries(S.FAC).map(([k, f]) => facCard(k, f)).join('');
  const kinds = Object.keys(S.COACH_KIND);
  const staff = kinds.map(kind => {
    const c = S.coachOf(T.coach[kind]);
    if (!c) return `<div class="card"><h3 style="margin:0 0 6px">${S.COACH_KIND[kind]}</h3><p class="mute">Not hired yet. Sign one from the coaching market below.</p></div>`;
    const want = kind === 'pit' || kind === 'con' ? 'P' : 'F', cands = T.roster.filter(id => L.pl[id].kind === want).sort((a, b) => L.pl[b].sc - L.pl[a].sc), cur = T.spx[kind] || [];
    const sel = i => `<select data-spx="${kind}" data-i="${i}"><option value="">(no special training)</option>${cands.map(id => { const p = L.pl[id], b = (p.bst || {})[c.spec] || 0; const other = Object.keys(T.spx || {}).find(k => k !== kind && (T.spx[k] || []).includes(id)); return `<option value="${id}" ${cur[i] === id ? 'selected' : ''}>${other ? '⚠️ ' : ''}${esc(p.n)}・${S.COACH_SPEC[c.spec]} ${c.spec === 'rng' ? p.hi - p.lo : c.spec === 'ssta' ? SX(p.mx) : p[c.spec]}${b ? ` (+${b}/${S.BOOST_CAP})` : ''}${other ? ` (currently with the ${S.COACH_KIND[other]}; picking him moves him here)` : ''}</option>`; }).join('')}</select>`;
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${S.COACH_KIND[kind]}: ${esc(c.n)} <span class="stars">${'★'.repeat(c.st)}</span></h3><button data-act="sfire" data-v="${kind}">${G.fireAsk === kind ? 'Release him?' : 'Release'}</button></div>
      <p class="mute">Specialty: ${S.COACH_SPEC[c.spec]}・${esc(c.note)} · weekly pay ${$M(c.pay)} · trains ${c.slots} players a month, +${c.gain[0]}${c.gain[1] > c.gain[0] ? '–' + c.gain[1] : ''}</p>
      <div class="row">${Array.from({ length: c.slots }, (_, i) => sel(i)).join('')}</div></div>`;
  }).join('');
  const market = kinds.map(kind => `<h3>${S.COACH_KIND[kind]}</h3><div class="plist">${S.COACHES.filter(c => c.kind === kind).sort((a, b) => b.st - a.st).map(c => {
    const own = S.coachTaken(L, c.id), mine = own === me;
    return `<div class="prow"><div class="nm"><span class="stars">${'★'.repeat(c.st)}</span> <b>${esc(c.n)}</b> <span class="mute">${S.COACH_SPEC[c.spec]}・${esc(c.note)}</span><div class="st"><span>Weekly pay ${$M(c.pay)}</span><span>Trains ${c.slots}</span><span>Each month +${c.gain[0]}${c.gain[1] > c.gain[0] ? '–' + c.gain[1] : ''}</span></div></div>
      <div>${mine ? '<span class="tag">Yours</span>' : own >= 0 ? `<span class="mute">${TN(own)}</span>` : `<button class="go" data-act="shire" data-v="${c.id}" ${T.coach[kind] ? 'disabled' : ''}>Hire</button>`}</div></div>`;
  }).join('')}</div>`).join('');
  const sub = G.msub || 'fin', subs = [['fin', '📊 Financials'], ['trade', `🔁 Trades${L.offer ? ' 📨' : ''}`], ['ops', '🏟️ Facilities & coaches'], ['scout', '🌏 International scouting'], ['tac', '⚔️ Difficulty & tactics']];
  const nav = `<div class="row stabs msub">${subs.map(([k, l]) => `<button class="${sub === k ? 'go' : ''}" data-act="mgsub" data-v="${k}">${l}</button>`).join('')}</div>`;
  const nameCard = `<div class="card"><h3 style="margin:0 0 6px">✏️ Team name</h3><div class="row"><input id="srn" maxlength="16" value="${esc(L.teams[L.human].name)}" aria-label="Team name" style="max-width:260px"><button data-act="srename">Rename</button></div></div>`;
  if (sub === 'fin') return `<h2>Front office</h2>${saveCard()}${nav}${finCard()}`;
  if (sub === 'trade') return `<h2>Front office</h2>${saveCard()}${nav}${vTrade()}`;
  if (sub === 'scout') return `<h2>Front office</h2>${saveCard()}${nav}${scoutCard()}`;
  if (sub === 'tac') return `<h2>Front office</h2>${saveCard()}${nav}${nameCard}${vTactic()}`;
  return `<h2>Front office</h2>${saveCard()}${nav}
  <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Fixed weekly costs</h3><b class="money">${money(pay + up)}</b></div>
    <p class="mute">Player salaries ${money(pay)}${up ? ` + facilities and coaches ${money(up)}` : ''}. Facilities and coaches come out of cash and don't count against the payroll cap.</p></div>
  ${S.LG.noCheer ? '' : `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📣 Cheer squad</h3><button class="${T.cheer ? 'go' : ''}" data-act="scheer">${T.cheer ? 'On (tap to cancel)' : 'Off (tap to hire)'}</button></div>
    <p class="mute">One game costs ${$M(S.CHEER_COST)} and doubles that game's revenue, so it only pays when a game brings in more than ${$M(S.CHEER_COST)}. Once it's on, every game uses it (including sims) until you turn it off.</p></div>`}
  <h2>Player equipment</h2><p class="mute">Each unit serves one player, and you can buy as many as you like; units with no player assigned cost no upkeep. The effect is small, an extra investment for when you have money to spare.</p><div class="grid2">${eqCard}</div>
  <h2>Stadium facilities</h2><div class="grid2">${fac}</div>
  <h2>Coaching staff</h2><p class="mute">One coach of each kind. Each player can train with only one coach at a time (he can't work on fielding and hitting at once); choosing someone from another coach's list moves him over. Special training is settled every 4 weeks: chosen players always improve and never decline, and skip the regular training roll that week. Special training and the weight room together can add at most +${S.BOOST_CAP}. Veterans 31 and older gain nothing from special training but don't decline that month.</p>
  <div class="grid2">${staff}</div>
  <h2>Coaching market</h2>${market}`;
}
/* ---------- 季賽：先發打線（拖曳排陣容） ----------
   球場上的人互拖＝交換守位；板凳拖到球場或打序上＝換人；打序裡上下拖＝調整棒次。也可以先點一下、再點目標。 */
const LU_SPOT = { C: [50, 90], '1B': [74, 61], '2B': [62, 44], '3B': [26, 61], SS: [38, 44], LF: [19, 25], CF: [50, 12], RF: [81, 25], DH: [12, 90] };
function luLine(L, id) {
  const x = L.stats[id], p = L.pl[id];
  const a = x && x.ab ? (x.h / x.ab).toFixed(3).replace(/^0/, '') : '—', ob = x && (x.ab + x.bb) ? ((x.h + x.bb) / (x.ab + x.bb)).toFixed(3).replace(/^0/, '') : '—';
  return { avg: a, obp: ob, hr: x ? x.hr : 0, rbi: x ? x.rbi : 0, sb: x ? x.sb : 0, g: x ? x.g : 0, abil: `${p.sk}/${p.pw}/${p.sp}` };
}
function luEditor(L, t, ok) {
  const T = L.teams[t], lu = T.lu || (T.lu = { field: {}, order: [] }), sel = G.lsel || '';
  const F = T.roster.filter(id => L.pl[id].kind === 'F'), posOf = id => Object.keys(lu.field).find(k => lu.field[k] === id);
  const on = id => sel === 's:' + id || sel === 'b:' + id ? ' sel' : '';
  const field = E.SLOTS.map(k => {
    const id = lu.field[k], [x, y] = LU_SPOT[k];
    if (!id) return `<div class="chip f empty${G.lsel ? ' tgt' : ''}" style="left:${x}%;top:${y}%" data-act="lpick" data-v="f:${k}" data-drop="f:${k}"><b>${ZH[k].replace('手', '')}</b><span class="mute">vacant</span></div>`;
    const p = L.pl[id], o = lu.order.indexOf(id), w = k !== 'DH' && !p.pos.includes(k), sl = luLine(L, id);
    return `<div class="chip f${on(id)}" style="left:${x}%;top:${y}%" data-act="lpick" data-v="f:${k}" data-drag="s:${id}" data-drop="f:${k}">
      <b>${o >= 0 ? o + 1 + '. ' : ''}${esc(p.n)}${fIcM(id)}</b><span class="${w ? 'tired' : ''}">${ZH[k].replace('手', '')}${k !== 'DH' ? ' ' + rngW(p, k) : ''}</span><span class="mute">${sl.avg}・${sl.hr} HR</span>${L.inj && L.inj[id] > 0 ? '<i class="onb">IL</i>' : ((L.streak || {})[id] || 0) > S.STREAK_MAX ? '<i class="onb">tired</i>' : ''}</div>`;
  }).join('');
  const rows = Array.from({ length: 9 }, (_, i) => {
    const id = lu.order[i];
    if (!id) return `<div class="chip o empty" data-act="lpick" data-v="o:${i}" data-drop="o:${i}"><span class="n">${i + 1}</span><b class="mute">vacant</b></div>`;
    const p = L.pl[id], k = posOf(id), sl = luLine(L, id), w = k && k !== 'DH' && !p.pos.includes(k);
    return `<div class="chip o${on(id)}" data-act="lpick" data-v="o:${i}" data-drag="s:${id}" data-drop="o:${i}">
      <span class="n">${i + 1}</span><b>${esc(p.n)}${fIcM(id)} <small class="${w ? 'tired' : 'mute'}">${k ? ZH[k].replace('手', '') : ''}</small> ${injTag(id)}</b>
      <span class="st"><em>${sl.avg}</em><em>${sl.obp}</em><em>${sl.hr}</em><em>${sl.rbi}</em><em>${sl.sb}</em><em class="mute">${sl.abil}</em></span></div>`;
  }).join('');
  const bench = F.filter(id => !lu.order.includes(id) && !Object.values(lu.field).includes(id)).sort((a, b) => L.pl[b].sc - L.pl[a].sc);
  const bchips = bench.map(id => { const p = L.pl[id], sl = luLine(L, id);
    return `<div class="chip b${on(id)}" data-act="lpick" data-v="b:${id}" data-drag="b:${id}" data-drop="b:${id}"><b><span class="stars">${stars(p.st)}</span> ${esc(p.n)}${fIcM(id)} ${injTag(id)}</b><span>${p.pos.map(k => ZH[k] ? ZH[k].replace('手', '') : k).join('/')}</span><span class="mute">${sl.avg}・${sl.hr} HR · ${sl.abil}</span></div>`; }).join('');
  const hint = '';   // 選取狀態改在卡片最上方的提示列顯示（lutip）
  const selId = sel ? sel.slice(2) : '', selN = sel && sel[0] !== 'f' && L.pl[selId] ? L.pl[selId].n : sel && sel[0] === 'f' && lu.field[selId] ? L.pl[lu.field[selId]].n : '';
  const tip = selN ? `<div class="lutip on">✋ Selected: <b>${esc(selN)}</b>. Now tap the position, player or batting slot to swap with (tap the same player to cancel)</div>`
    : `<div class="lutip">👆 <b>Tap</b> a player to select him, then <b>tap the target</b>: two fielders swap positions, a bench player tapped onto a fielder subs in, tapping a batting slot moves him in the order. On a computer you can also drag.</div>`;
  return `<div class="card lued"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Starting lineup</h3><div class="row"><button data-act="slauto">Auto</button></div></div>${tip}
  ${ok ? '' : '<p class="tired">The starting nine isn\'t complete: drag a bench player to the open position, or tap Auto.</p>'}
  <p class="mute sm">Drag two players on the field onto each other to swap positions; drag a bench player onto the field or the order to sub him in; drag within the order to move a hitter up or down (he's inserted where you drop him). On a phone, press and hold before dragging, or tap once and then tap the target. Red means an unfamiliar position; numbers are Con/Pow/Spd.</p>${hint}
  <div class="lugrid"><div class="subfield">${fieldSVG({})}${field}</div>
  <div><div class="lohead"><span>#</span><span>Player</span><span class="st"><em>AVG</em><em>OBP</em><em>HR</em><em>RBI</em><em>SB</em><em>Con/Pow/Spd</em></span></div><div class="lorder">${rows}</div>
  <h3 style="margin:12px 0 6px">Bench (${bench.length})</h3><div class="lbench">${bchips || '<p class="mute">No position players on the bench</p>'}</div></div></div></div>`;
}
/* 陣容操作：src＝「s:球員」先發或「b:球員」板凳；tgt＝「f:守位」「o:棒次」「b:球員」 */
function luOp(src, tgt) {
  const L = G.L, T = myT(), lu = T.lu || (T.lu = { field: {}, order: [] }), F = lu.field, O = lu.order;
  const [sk, sid] = [src[0], src.slice(2)], [tk, tv] = [tgt[0], tgt.slice(2)];
  const posOf = id => Object.keys(F).find(k => F[k] === id);
  const replace = (out, inn) => { const k = posOf(out); if (k) F[k] = inn; const i = O.indexOf(out); if (i >= 0) O[i] = inn; };
  if (tk === 'f') {
    const X = F[tv];
    if (sk === 'b') { if (X) replace(X, sid); else { F[tv] = sid; if (O.length < 9) O.push(sid); } }
    else { const from = posOf(sid); if (!from || from === tv) return false; F[tv] = sid; if (X) F[from] = X; else delete F[from]; }
  } else if (tk === 'o') {
    const j = +tv, Y = O[j];
    if (sk === 'b') { if (!Y) { toast('Drag him to a position on the field first'); return false; } replace(Y, sid); }
    else { const i = O.indexOf(sid); if (i < 0 || i === j) return false; O.splice(i, 1); O.splice(Math.min(j, O.length), 0, sid); }
  } else if (tk === 'b') {
    if (sk !== 's') return false; replace(sid, tv);
  } else return false;
  saveL(); return true;
}
function luPick(v) {
  const T = myT(), lu = T.lu || { field: {}, order: [] }, k = v[0], x = v.slice(2);
  const asSrc = k === 'b' ? 'b:' + x : k === 'f' ? (lu.field[x] ? 's:' + lu.field[x] : null) : (lu.order[+x] ? 's:' + lu.order[+x] : null);
  if (!G.lsel) { G.lsel = asSrc; render(); return; }
  if (asSrc === G.lsel) { G.lsel = null; render(); return; }
  if (k === 'b' && G.lsel[0] === 'b') { G.lsel = asSrc; render(); return; }   // 板凳換選另一位板凳
  luOp(G.lsel, v); G.lsel = null; render();
}
function vSRoster() {
  const L = G.L, t = L.human, T = myT(), lu = T.lu || { field: {}, order: [] };
  const F = T.roster.filter(id => L.pl[id].kind === 'F'), Ps = T.roster.filter(id => L.pl[id].kind === 'P');
  const posOf = id => Object.keys(lu.field).find(k => lu.field[k] === id);
  const st = id => L.stats[id];
  const avg = id => st(id) && st(id).ab ? (st(id).h / st(id).ab).toFixed(3).replace(/^0/, '') : '—';
  const tr = (id, k) => `<select data-strain="${id}" aria-label="Training focus">${Object.entries(TRAIN_OPT(k)).map(([v, l]) => `<option value="${v}" ${T.train[id] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    + (() => { const k = Object.keys(T.spx || {}).find(k => (T.spx[k] || []).includes(id)), c = k && S.coachOf(T.coach[k]); return c ? ` <span class="tag">Special training: ${S.COACH_SPEC[c.spec]} (${esc(c.n)})</span>` : ''; })();
  const tierTxt = id => L.year === 1 ? '' : ({ 0: '<span class="tired">no raise · training has no effect</span>', 5: '', 10: '<span class="up">10% raise</span>' })[T.tier[id] != null ? T.tier[id] : 5];
  const grow = p => p.grow ? `<span class="${p.grow > 0 ? 'up' : 'tired'}">${p.grow > 0 ? '+' : ''}${p.grow}</span>` : '';
  const benchF = F.filter(id => !lu.order.includes(id));
  const fRows = F.sort((a, b) => L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id);
    return prow(p, { wide: true, tag: fIcM(id, 1) + ' ' + tierTxt(id) + ' ' + injTag(id), price: `${$M(L.sal[id])}`,
      ex: `<span>Season ${s0 ? `${avg(id)}・${s0.hr} HR` : '—'}</span><span>Growth ${grow(p) || '0'}</span><label>Training ${tr(id, 'F')}</label>`,
      btn: `${lu.order.includes(id) ? '' : `<button class="ghost" data-act="slin" data-v="${id}">Start him</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Release?' : 'Release'}</button>` });
  }).join('');
  const rot = T.rot;
  const pRows = Ps.sort((a, b) => (rot.includes(b) - rot.includes(a)) || rot.indexOf(a) - rot.indexOf(b) || L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id), ri = rot.indexOf(id), era = s0 && s0.outs ? (E.ern(s0) * 27 / s0.outs).toFixed(2) : '—', staP = Math.round(100 * L.sta[id] / p.mx);
    return prow(p, { wide: true, sta: `${SX(L.sta[id])}/${SX(p.mx)}`, tag: fIcM(id, 1) + ' ' + tierTxt(id), price: `${$M(L.sal[id])}`,
      ex: `<span class="stam"><i style="width:${staP}%" class="${staP < 50 ? 'low' : ''}"></i></span>${ri >= 0 ? `<span class="tag">#${ri + 1} SP</span>` : '<span class="tag">Bullpen</span>'}<span class="mute">${L.role && L.role[id] ? `Last outing ${L.role[id] === 'S' ? 'SP' : 'RP'}・` : ''}rest +${S.staNext(L, id)}</span><span>${s0 ? `${s0.w || 0}-${s0.l || 0}${s0.sv ? `・${s0.sv} SV` : ''}${s0.hd ? `・${s0.hd} holds` : ''} · ERA ${era}` : '—'}</span><span>Growth ${grow(p) || '0'}</span><label>Training ${tr(id, 'P')}</label>`,
      btn: `<button class="${T.todaySP === id ? 'go' : 'ghost'}" data-act="stoday" data-v="${id}">${T.todaySP === id ? '✓ Starting today' : 'Start today'}</button>${ri >= 0 ? `<button class="ghost" data-act="srotup" data-v="${id}" aria-label="Move up in rotation">↑</button><button class="ghost" data-act="srotout" data-v="${id}">Out of rotation</button>` : `<button class="ghost" data-act="srotin" data-v="${id}">Into rotation</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Release?' : 'Release'}</button>` });
  }).join('');
  const ok = S.lineupOK(L, t);
  const rt = G.rtab === 'P' ? 'P' : 'F';   // 分頁：調整守備打線／調整投手戰力
  const nav = `<div class="row stabs msub">${[['F', `🏏 Lineup and defense`], ['P', `⚾ Pitching staff`]].map(([k, l]) => `<button class="${rt === k ? 'go' : ''}" data-act="srtab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (rt === 'P') return `${nav}
  <p class="mute" style="margin:12px 0 0">Roster ${F.length + Ps.length} / limit ${S.MAXT} (at least ${S.MINF} position players and ${S.MINP} pitchers)</p>
  <h3 style="margin-top:16px">Pitchers (${Ps.length}${LIM('P')})</h3><div class="plist">${pRows}</div>
  <div class="card" style="margin-top:16px"><h3>Pitcher stamina and training</h3><p class="mute"><b>Pitcher stamina</b>: there are no fixed starters or relievers, it depends on how you use them. The rotation only sets the order of starters and can be changed at any time.<br>
  · Starting this game: −3 per batter; in relief this game: −9 per batter. <b>Bear down</b> (Control and Stuff +2) costs 5 for a starter and 15 in relief; <b>Pace yourself</b> (Control −2, Stuff −6) costs 2 for a starter and 6 in relief; with <b>runners in scoring position</b> each batter costs 1 more (3 in relief); an opposing <b>grind</b> costs 6 for a starter and 15 in relief (and cancels pacing).<br>
  · Recovery depends on <b>his role in his last appearance</b>: after a start, +24 on the first day of rest, +30 on the second, +36 on the third and so on, reset if he pitches in between; after a relief outing, +42 a day. Each day also adds a random −2 to +2 (−6 to +6 in relief), then form: 🔥 +4, 😊 +2, 😐 0, 😟 −2, 🥶 −4 (×3 in relief); form is set first each day, then recovery. No recovery on a day he pitches. Maximum stamina ${SX(S.STA_MAX)}.<br>
  · The rotation goes in order; anyone without enough stamina (${S.isNewL(L) ? 'not yet back to 3/4 of his max, e.g. a 105-stamina ace needs 78' : 'below 60 or more than 9 below his max'}) is skipped.</p>
  <p class="mute">Every week each player rolls once for his training focus: +1 or no change (training never lowers a rating). The higher that rating ranks in the league, the harder it is to raise: 20% a week in the bottom 25%, 12% from 25 to 50%, 7% from 50 to 75%, 3.5% from 75 to 90% and only 1.5% in the top 10%; chances are halved from 31 to 35 and players 36 and older no longer improve. Separately, players age at the end of every month: from 26 to 35 each rating has a 4% chance to drop by 1, 5% at 36, 6% at 37 and 1% more for every year after that; players 25 and under never decline. Range training moves the low end −1 or the high end +1 (never below 4 or above 95). Pitcher "stamina" training raises his stamina maximum; "K" training adds one square to his strikeout zone (taken from his biggest fielding zone, up to 35), and a decline takes one away. A player who got no raise after the season gets nothing from training the next season; a 10% raise gives the best odds.</p>
  <p class="mute"><b>Player form</b>: 🔥 On fire, 😊 Hot, 😐 Normal, 😟 Cold, 🥶 Ice cold. Form changes ratings during games (per level: hitters ±3 Contact and ±2 Power; pitchers ±3 Control and ±2 Stuff; fielders' Error −1 when hot and +1 when cold). Ratings shown here and on player cards are the base ratings. Form is not shown on the trade and market pages.</p></div>`;
  return `${nav}${luEditor(L, t, ok)}
  <p class="mute" style="margin:12px 0 0">Roster ${F.length + Ps.length} / limit ${S.MAXT} (at least ${S.MINF} position players and ${S.MINP} pitchers)</p>
  <h3 style="margin-top:16px">Hitters (${F.length}${LIM('F')})</h3><div class="plist">${fRows}</div>
  <div class="card" style="margin-top:16px"><h3>About training</h3><p class="mute"><b>Error</b> (1–6, lower is better): a successful Error workout lowers it by 1, with only 35% of the usual chance to improve, down to a minimum of 1; aging can also raise it by 1. In games it is −1 when hot and +1 when cold.<br>Every week each player rolls once for his training focus: +1 or no change (training never lowers a rating). The higher that rating ranks in the league, the harder it is to raise: 20% a week in the bottom 25%, 12% from 25 to 50%, 7% from 50 to 75%, 3.5% from 75 to 90% and only 1.5% in the top 10%; chances are halved from 31 to 35 and players 36 and older no longer improve. Separately, players age at the end of every month: from 26 to 35 each rating has a 4% chance to drop by 1, 5% at 36, 6% at 37 and 1% more for every year after that; players 25 and under never decline. Range training moves the low end −1 or the high end +1 (never below 4 or above 95). Pitcher "stamina" training raises his stamina maximum; "K" training adds one square to his strikeout zone (taken from his biggest fielding zone, up to 35), and a decline takes one away. A player who got no raise after the season gets nothing from training the next season; a 10% raise gives the best odds.</p>
  <p class="mute"><b>Player form</b>: 🔥 On fire, 😊 Hot, 😐 Normal, 😟 Cold, 🥶 Ice cold. Form changes ratings during games (per level: hitters ±3 Contact and ±2 Power; pitchers ±3 Control and ±2 Stuff; fielders' Error −1 when hot and +1 when cold). Ratings shown here and on player cards are the base ratings. Form is not shown on the trade and market pages.</p></div>`;
}
/* 球員市場 */
function vSMarket() {
  const L = G.L, t = L.human;
  const ids = sFilter(L.free);
  const acq = S.acqOK(L, t), can = id => acq && S.canSign(L, t, id) && !(L.relWeek && L.relWeek[id] === S.weekOf(L.day) && L.phase === 'regular');
  return `<div class="grid2"><div><p class="mute">Any undrafted player can be signed anytime at the listed salary, as long as you stay ${S.LUX ? `under the hard payroll cap (${$M(S.hardCap(L))}); payroll above the tax line of ${$M(S.curCap(L))} is subject to luxury tax` : 'under the payroll cap'}; a player you just released can't be re-signed the same week. <b>One addition per day</b> (free agent, international signing or trade, combined).${acq ? '' : '<br><b class="neg">You already added a player today, try again tomorrow.</b>'}${L.phase === 'offseason' ? ' Undrafted rookies from the rookie draft are here too.' : ''}</p>${sFilterBar()}
  <div class="pool scroll">${sPoolTable(ids, 'ssign', can, 'Sign')}</div></div>
  <div style="display:grid;gap:12px;align-content:start">${myRosterCard()}</div></div>`;
}
/* 戰績與排行 */
/* 完整個人成績表：點表頭排序 */
/* 球隊資訊列的月薪：有豪華稅就顯示稅線、硬上限、本月要繳多少 */
function luxBar(L, t, pay, cap) {
  if (!S.LUX || L.phase === 'draft') return `<span>Payroll <b class="num ${pay > cap ? 'tired' : ''}">${$M(pay)}</b> / cap ${$M(cap)}</span>`;
  const tax = S.luxTax(L, pay);
  return `<span>Payroll <b class="num ${tax ? 'tired' : ''}">${pay}</b> / tax line ${$M(cap)}<span class="mute"> (hard cap ${S.hardCap(L)})</span></span>${tax ? `<span class="tired">Luxury tax <b>${money(tax)}</b></span>` : ''}`;
}
/* 簽人、交易前：這筆會讓每月豪華稅變多少 */
function luxDelta(L, t, dPay) {
  if (!S.LUX) return ''; const p0 = S.payroll(L, t), a = S.luxTax(L, p0), b = S.luxTax(L, p0 + dPay);
  return b > a ? ` (luxury tax ${a ? `${money(a)} → ` : 'extra '}${money(b)})` : '';
}
/* 球隊比較：整隊的打擊、投手、守備，看出各隊風格（只算例行賽，跟著比賽當下的球隊記） */
function teamStats() {
  const L = G.L, A = L.tstat || {}, N = L.teams.length, f3 = v => isFinite(v) ? v.toFixed(3).replace(/^0/, '') : '—', f2 = v => isFinite(v) ? v.toFixed(2) : '—', f1 = v => isFinite(v) ? v.toFixed(1) : '—';
  const ts = []; for (let t = 0; t < N; t++) { const x = A[t]; if (x && x.g) ts.push([t, x]); }
  if (!ts.length) return '<div class="card"><p class="mute">No regular season games yet. Play a few and the team comparison shows up here.</p></div>';
  const rec = t => L.rec.year[t], wp = t => { const r = rec(t); return r.w / Math.max(1, r.w + r.l); };
  ts.sort((a, b) => wp(b[0]) - wp(a[0]));
  const B = [['W-L', t => `${rec(t).w}-${rec(t).l}`, null], ['R/G', (t, x) => x.r / x.g, f2, 1], ['AVG', (t, x) => x.h / x.ab, f3, 1], ['OBP', (t, x) => (x.h + x.bb) / (x.ab + x.bb), f3, 1],
    ['SLG', (t, x) => (x.h + x.d + 3 * x.hr) / x.ab, f3, 1], ['HR', (t, x) => x.hr, String, 1], ['Steals', (t, x) => x.sb, String, 1], ['BB', (t, x) => x.bb, String, 1], ['SO', (t, x) => x.k, String, -1]];
  const P = [['RA/G', (t, x) => x.ra / x.g, f2, -1], ['ERA', (t, x) => (x.er != null ? x.er : x.ra) * 27 / Math.max(1, x.outs), f2, -1], ['Opp AVG', (t, x) => x.ph / Math.max(1, x.pbf - x.pbb), f3, -1], ['K/9', (t, x) => x.pk * 27 / Math.max(1, x.outs), f1, 1],
    ['BB/9', (t, x) => x.pbb * 27 / Math.max(1, x.outs), f1, -1], ['HR allowed', (t, x) => x.phr, String, -1], ['Fielding', (t, x) => x.fs / Math.max(1, x.fo), f3, 1]];
  const best = cols => cols.map(c => { if (!c[3]) return null; const v = ts.map(([t, x]) => c[1](t, x)); return c[3] > 0 ? Math.max(...v) : Math.min(...v); });
  const tbl = (cols, title) => { const bs = best(cols); return `<div class="card"><h3>${title}</h3><div style="overflow-x:auto"><table class="t tstat"><thead><tr><th class="l">Team</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${ts.map(([t, x]) => `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}</td>${cols.map((c, j) => { const v = c[1](t, x); return `<td class="${bs[j] != null && v === bs[j] ? 'best' : ''}">${c[2] ? c[2](v) : v}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`; };
  // 球隊風格：各項排前段（12 隊排前 3、6 隊排前 2）就掛標籤
  const top = N >= 10 ? 3 : 2, rk = (f, hi) => { const o = ts.slice().sort((a, b) => hi ? f(b[1]) - f(a[1]) : f(a[1]) - f(b[1])).map(([t]) => t); return t => o.indexOf(t) < top; };
  const tags = [['💣 Power', rk(x => x.hr / x.g, 1)], ['🎯 Contact', rk(x => x.h / x.ab, 1)], ['👀 Patience', rk(x => x.bb / x.g, 1)], ['🏃 Speed', rk(x => x.sb / x.g, 1)],
    ['🛡️ Pitching', rk(x => (x.er != null ? x.er : x.ra) * 27 / Math.max(1, x.outs), 0)], ['🔥 Strikeouts', rk(x => x.pk / Math.max(1, x.outs), 1)], ['🎯 Control', rk(x => x.pbb / Math.max(1, x.outs), 0)], ['🧤 Defense', rk(x => x.fs / Math.max(1, x.fo), 1)]];
  const style = `<div class="card"><h3>Team style</h3><p class="mute" style="margin:0 0 8px">A team gets a tag for each category where it ranks in the top ${top} of the league.</p><div class="tsty">${ts.map(([t]) => { const tg = tags.filter(([, f]) => f(t)).map(([l]) => `<span class="tag">${l}</span>`).join(' '); return `<div class="${t === L.human ? 'me' : ''}"><b>${TN(t)}</b><span>${tg || '<span class="mute">Middle of the pack everywhere: balanced</span>'}</span></div>`; }).join('')}</div></div>`;
  return `${style}${tbl(B, '🏏 Team hitting')}${tbl(P, '⚾ Team pitching and defense')}<p class="mute">Regular season only; the best number in each column is gold and your team is highlighted. Fielding = (catches and putouts + throwing duels won) ÷ (fielding chances + throwing duels).${L.tstatApx ? 'Team stats did not exist when this season started, so earlier games are added up by each player current team; traded players count for their new team. From next season on the numbers are exact.' : ''}</p>`;
}
function fullStats(kind) {
  const L = G.L, me = L.human, games = Math.max(1, L.rec.year[me].w + L.rec.year[me].l);
  const sv = G.sts && G.sts.kind === kind ? G.sts : (G.sts = { kind, k: kind === 'F' ? 'avg' : 'era', asc: kind === 'P' });
  const ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const f3 = v => v.toFixed(3).replace(/^0/, '');
  const C = kind === 'F' ? [
    ['g', 'G', x => x.g || 0], ['ab', 'AB', x => x.ab], ['h', 'Hit', x => x.h], ['d', '2B+3B', x => x.d || 0], ['hr', 'HR', x => x.hr], ['rbi', 'RBI', x => x.rbi], ['r', 'Runs', x => x.r || 0],
    ['bb', 'BB', x => x.bb || 0], ['k', 'K', x => x.k || 0], ['sb', 'Steals', x => x.sb || 0],
    ['avg', 'AVG', x => x.ab ? x.h / x.ab : 0, f3], ['obp', 'OBP', x => (x.ab + (x.bb || 0)) ? (x.h + (x.bb || 0)) / (x.ab + (x.bb || 0)) : 0, f3],
    ['slg', 'SLG', x => x.ab ? (x.h + (x.d || 0) + 3 * x.hr) / x.ab : 0, f3], ['ops', 'OPS', x => (x.ab + (x.bb || 0) ? (x.h + (x.bb || 0)) / (x.ab + (x.bb || 0)) : 0) + (x.ab ? (x.h + (x.d || 0) + 3 * x.hr) / x.ab : 0), f3]]
    : [['g', 'G', x => x.g || 0], ['w', 'W', x => x.w || 0], ['l', 'L', x => x.l || 0], ['sv', 'SV', x => x.sv || 0], ['hd', 'LR', x => x.hd || 0], ['outs', 'IP', x => x.outs, ip],
    ['h', 'H', x => x.h || 0], ['r', 'R', x => x.r], ['bb', 'BB', x => x.bb || 0], ['k', 'K', x => x.k || 0],
    ['era', 'ERA', x => x.outs ? E.ern(x) * 27 / x.outs : 99, v => v === 99 ? '—' : v.toFixed(2)], ['whip', 'WHIP', x => x.outs ? ((x.h || 0) + (x.bb || 0)) * 3 / x.outs : 99, v => v === 99 ? '—' : v.toFixed(2)], ['k9', 'K/9', x => x.outs ? (x.k || 0) * 27 / x.outs : 0, v => v.toFixed(1)]];
  const qual = kind === 'F' ? x => x.ab + (x.bb || 0) >= games * 2.5 : x => x.outs >= games * 3;
  let rows = Object.entries(L.stats).filter(([id, x]) => L.pl[id] && L.pl[id].kind === kind && (kind === 'F' ? x.ab != null && x.ab > 0 : x.outs > 0));
  if (G.stmine) rows = rows.filter(([id]) => L.own[id] === me);
  const rate = ['avg', 'obp', 'slg', 'ops', 'era', 'whip', 'k9'].includes(sv.k);
  if (G.stq !== false && rate) rows = rows.filter(([, x]) => qual(x));
  const col = C.find(c => c[0] === sv.k) || C[0];
  rows.sort((a, b) => (sv.asc ? 1 : -1) * (col[2](a[1]) - col[2](b[1])));
  const th = C.map(([k, h]) => `<th class="sortable ${sv.k === k ? 'on' : ''}" data-act="stsort" data-v="${k}">${h}${sv.k === k ? (sv.asc ? ' ▲' : ' ▼') : ''}</th>`).join('');
  const tb = rows.map(([id, x], i) => `<tr class="${L.own[id] === me ? 'me' : ''}"><td class="num">${i + 1}</td><td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(L.pl[id].n)}</b> <span class="mute sm">${L.own[id] != null ? TN(L.own[id]) : 'Free agent'}</span></td>${C.map(([k, , f, fmt]) => `<td class="num">${fmt ? fmt(f(x)) : f(x)}</td>`).join('')}</tr>`).join('');
  const qn = kind === 'F' ? `Qualified PA ${Math.ceil(games * 2.5)}` : `Qualified IP ${Math.ceil(games)}`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${kind === 'F' ? 'Swing' : 'pitchers'} stats (${rows.length} players)</h3>
    <div class="row"><button class="${G.stmine ? 'go' : ''}" data-act="stmine">${G.stmine ? 'My team only' : 'All teams'}</button><button class="${G.stq !== false ? 'go' : ''}" data-act="stq">${G.stq !== false ? `Rate stats: qualified only, ${qn}` : 'Rate stats: everyone'}</button></div></div>
    <p class="mute sm">Tap a column header to sort. Rate stats such as AVG and ERA list only players who reach ${qn} by default; counting stats (HR, K…) list everyone.</p>
    <div class="tscroll"><table class="ftab stt"><thead><tr><th>#</th><th class="l">Player</th>${th}</tr></thead><tbody>${tb || '<tr><td colspan="20" class="mute">No data yet</td></tr>'}</tbody></table></div></div>`;
}
function vSStats() {
  const L = G.L;
  if (!L.rec) return '<p class="mute">The season hasn\'t started yet.</p>';
  const stv = G.stv || 'lead';
  const nav = `<div class="row stabs msub">${[['lead', '🏆 Standings & leaders'], ['T', '📊 Team comparison'], ['F', '🏏 Batting stats'], ['P', '⚾ Pitching stats']].map(([k, l]) => `<button class="${stv === k ? 'go' : ''}" data-act="stv" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (stv === 'T') return nav + teamStats();
  if (stv !== 'lead') return nav + fullStats(stv);
  const S0 = Object.entries(L.stats), name = id => `${esc(L.pl[id].n)} <span class="mute">${L.own[id] != null ? TN(L.own[id]) : 'Free agent'}</span>`;
  const games = Math.max(1, L.rec.year[0].w + L.rec.year[0].l);
  const bat = S0.filter(([id, x]) => L.pl[id].kind === 'F' && x.ab >= games * 2.5);
  const pit = S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.outs >= games * 3);
  const list = (arr, f, fmt, title, asc) => `<div class="card"><h3>${title}</h3>${arr.slice().sort((a, b) => asc ? f(a[1]) - f(b[1]) : f(b[1]) - f(a[1])).slice(0, 5).map(([id, x], i) => `<div class="row" style="justify-content:space-between"><span>${i + 1}. ${name(id)}</span><b class="num">${fmt(x)}</b></div>`).join('') || '<span class="mute">not qualified</span>'}</div>`;
  const hist = L.hist.length ? `<div class="card"><h3>Past champions</h3>${L.hist.map(h => `<div>Season ${h.year}: 🏆 ${TN(h.champ)} · runner-up ${TN(h.runner)} · best record ${TN(h.best)}</div>`).join('')}</div>` : '';
  const leaders = `${list(bat, x => x.h / x.ab, x => (x.h / x.ab).toFixed(3).replace(/^0/, ''), 'AVG')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.hr, x => x.hr, 'HR')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.rbi, x => x.rbi, 'RBI')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.sb, x => x.sb, 'Steals')}
  ${list(pit, x => E.ern(x) * 27 / x.outs, x => (E.ern(x) * 27 / x.outs).toFixed(2), 'ERA', true)}${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.w || 0, x => x.w || 0, 'Wins')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.k || 0, x => x.k || 0, 'K')}${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.sv), x => x.sv, x => x.sv, 'SV')}
  ${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.hd), x => x.hd, x => x.hd, 'LR')}`;
  if (S.DIVS) return `${nav}<div class="grid2">${divTables()}</div>${hist}<div class="grid2" style="align-content:start;margin-top:12px">${leaders}</div>`;
  return `${nav}<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${standTable('year', 'Season standings')}${standTable('h1', 'first half')}${L.day >= S.HALF ? standTable('h2', 'Second half') : ''}${hist}</div>
  <div class="grid2" style="align-content:start">${leaders}</div></div>`;
}
/* 休賽季 */
function vSOff() {
  const L = G.L, t = L.human, T = myT(), step = L.off.step;
  const P = L.playoff, h = L.hist[L.hist.length - 1];
  const head = h ? `<div class="card"><h2>Season ${h.year} champions: ${TN(h.champ)}</h2><p class="mute">Runner-up ${TN(h.runner)}・${h.divs ? ` · division winners ${h.divs.map(TN).join(', ')}` : ` · first half ${TN(h.h1)} · second half ${TN(h.h2)}`} · best record ${TN(h.best)}</p><p>Your record ${h.rec[t][0]}-${h.rec[t][1]} · gate revenue ${money(T.earn || 0)} · payroll spent ${money(T.spent || 0)}</p></div>` : '';
  const aw = h && L.awards && L.awards[h.year];
  const awCard = aw && aw.length ? (() => { const mine = aw.filter(a => a.t === t).reduce((x, a) => x + a.amt, 0);
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Season ${h.year}Season awards</h2>${mine ? `<b class="money">Your team's bonuses ${$M(Math.round(mine))}</b>` : ''}</div>
    <div class="plist">${aw.map(a => `<div class="mrow ${a.t === t ? 'mine' : ''}"><b class="ml">${esc(a.label)}</b><span class="mn">${esc(a.n)} <span class="mute">${a.t == null ? 'Free agent' : esc(TN(a.t))}</span></span><span class="ms">${esc(a.val)}・<b class="num">${$M(a.amt)}</b></span></div>`).join('')}</div>
    <p class="mute" style="margin-top:6px">Bonuses go to the player's club. The Gold Glove goes by fielding success at the position: (catches and putouts + throwing duels won) ÷ (chances + throwing duels).</p></div>`; })() : '';
  if (step === 'raise') {
    const line = S.capOf(L.year + 1), cap = S.LUX ? Math.round(line * S.LUX.hard) : line, pay = S.payroll(L, t), R = L.off.raises || {}, ntax = S.LUX ? S.luxTaxLine(line, pay) : 0;   // 豪華稅：下一季硬上限才擋，超過稅線只是要繳稅
    const rows = T.roster.slice().sort((a, b) => (R[b] ? R[b].to - R[b].from : 0) - (R[a] ? R[a].to - R[a].from : 0)).map(id => {
      const p = L.pl[id], r = R[id], st0 = L.stats[id];
      const perf = p.kind === 'F' ? (st0 && st0.ab ? `${(st0.h / st0.ab).toFixed(3).replace(/^0/, '')}・${st0.hr} HR` : '—') : (st0 && st0.outs ? `${st0.w || 0}-${st0.l || 0} L · ${(E.ern(st0) * 27 / st0.outs).toFixed(2)}` : '—');
      const d = r ? r.to - r.from : 0;
      return prow(p, { wide: true, sta: p.kind === 'P' ? SX(p.mx) : null, price: r ? `${r.from} → <b class="${d > 0 ? 'neg' : d < 0 ? 'pos' : ''}">${$M(r.to)}</b>` : `${$M(L.sal[id])}`,
        ex: `<span>Season ${perf}</span>${r ? `<span class="${d > 0 ? 'neg' : d < 0 ? 'pos' : 'mute'}">${r.pct > 0 ? '+' : ''}${r.pct}%</span><span class="mute sm">${esc(r.why.join(', ') || 'average season, no change')}</span>` : '<span class="mute">new</span>'}`,
        btn: `<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? 'Release?' : 'Release'}</button>` });
    }).join('');
    const lg = Object.entries(R).filter(([id, r]) => r.to > r.from && L.pl[id]).sort((a, b) => (b[1].to - b[1].from) - (a[1].to - a[1].from)).slice(0, 6)
      .map(([id, r]) => `<div class="mute sm">${esc(L.pl[id].n)} (${L.own[id] != null ? TN(L.own[id]) : 'Free agent'})${r.from} → ${$M(r.to)}</div>`).join('');
    return `${head}${awCard}<div class="card"><h2>Performance-based salaries</h2><p class="mute">Every player's salary adjusts automatically based on this season (up to ±${Math.round(S.RAISE_MAX * 100)}% a year): hitters by OPS rank among qualified players, plus home runs and steals; starters by ERA rank, plus wins and strikeouts; relievers by ERA, saves and holds; award winners get an extra raise. Poor seasons or too few games mean a pay cut. ${S.SAL_CAP_PCT ? `Raises are scaled to 70% for ages 31–35 and 50% from 36 on (pay cuts are not). A player's salary is limited to ${Math.round(S.SAL_CAP_PCT * 100)}% of next season's team payroll cap (now ${$M(S.salMax(L))}); players already above it keep their pay but get no raise. ` : ''}Training no longer affects salaries.</p>
    <p>Payroll after raises: <b class="num ${pay > cap ? 'tired' : ''}">${$M(pay)}</b> / ${S.LUX ? `next season tax line ${$M(line)} · hard cap ${$M(cap)}` : `next season's cap ${$M(cap)}`}${pay > cap ? ` <b class="neg">Over by ${$M(pay - cap)}; release or trade players before continuing</b>` : ntax ? `  <b class="tired">luxury tax next season: about ${money(ntax)}</b> a month (release or trade high salaries to lower it)` : ''}</p>
    ${lg ? `<div class="card"><h3 style="margin-top:0">Biggest raises in the league</h3>${lg}</div>` : ''}
    <div class="plist">${rows}</div>
    <div class="row" style="margin-top:12px"><button class="go" data-act="sraiseok" ${pay > cap ? 'disabled' : ''}>Confirm and go to the rookie draft</button></div></div>`;
  }
  const msg = S.canStartNext(L);
  return `${head}${awCard}<div class="card"><h2>Getting ready for Season ${L.year}</h2><p>${S.LUX ? `Luxury tax line ${$M(S.curCap(L))}, hard cap ${$M(S.hardCap(L))}` : `Salary cap ${$M(S.curCap(L))}`}, current payroll ${$M(S.payroll(L, t))}${S.LUX && S.luxTax(L, S.payroll(L, t)) ? ` (luxury tax ${money(S.luxTax(L, S.payroll(L, t)))})` : ''}, cash ${money(T.cash)}.</p>
  ${msg ? `<p class="tired">${esc(msg)}</p>` : '<p class="mute">Add players in the Player market, and set the lineup and training under Roster & training.</p>'}
  <button class="go" data-act="snext" ${msg ? 'disabled' : ''}>Start Season ${L.year}</button></div>`;
}
/* 模擬 */
function simUntil(mode) {
  const L = G.L;
  if (L.manual) return toast('Finish the game in progress first');
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('The roster or starting lineup is incomplete; fix it first'); }
  const startDay = L.day, startPhase = L.phase, half0 = L.day < S.HALF, zone0 = cashZone(L.teams[L.human].cash), off0 = L.offer && L.offer.key;
  const done = () => {
    if (L.phase === 'over' || L.phase === 'offseason') return true;
    if (cashZone(L.teams[L.human].cash) > zone0) return true;   // 資金掉到警戒線就先停下來
    if (L.offer && L.offer.key !== off0 && mode !== '1') return true;   // 有球隊來談交易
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
    for (let i = 0; i < 4; i++) { S.playDay(L); autoCk(L); if (done()) break; }
    if (done()) { G.simming = false; saveL(); G.sv = 'hub'; if (L.phase === 'draft') { toast('The midseason rookie draft begins!'); return runCpuDraft(); } render(); if (L.phase === 'over') toast('Out of money, game over'); else if (cashZone(L.teams[L.human].cash) > zone0) toast('Cash dropped below the warning line; sim paused'); else if (L.offer && L.offer.key !== off0) toast(`${L.teams[L.offer.t].name} want to talk trade; sim paused`); return; }
    render(); setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
function seasonPlay() {
  const L = G.L, g = S.humanGame(L);
  if (!g) return;
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('The roster or starting lineup is incomplete; fix it first'); }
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
  if (s && s.phase === 'final') { S.playDay(L, s); L.manual = null; autoCk(L); }
  G.s = null; G.view = 'season'; G.sv = 'hub'; saveL(); if (L.phase === 'draft') runCpuDraft(); else render();
}
function seasonClick(a, v) {
  const L = G.L, t = L && L.human, T = L && L.teams[t];
  switch (a) {
    case 'slg': { const [id, op] = String(v || '').split(':');   // 玩法：聯盟不同就重新載入網頁；中職兩種玩法之間只換開季方式
      if (op) { G.sopen = op; sv('yqm_open', op); }
      if (id && id !== LGID) { if (G.L) saveL(); sv('yqm_lg', id); sv('yqm_goseason', true); location.reload(); } else render(); return true; }
    case 'season': G.L = G.L || loadL(); G.L0 = G.L; G.view = 'season'; G.sv = 'hub'; if (G.L && G.L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snew': G.L0 = G.L; G.L = null; G.view = 'season'; render(); return true;
    case 'srestart': {
      if (!G.rstAsk) { G.rstAsk = true; render(); return true; }
      G.rstAsk = false; const L = G.L;
      if (L && L.phase !== 'over') { const x = ckSnap(L); x.label = 'Before abandoning · ' + x.label; const a = (ld(CK_KEY) || []).filter(y => y && y.data); a.unshift(x); try { sv(CK_KEY, a.slice(0, 3)); } catch (e) { } }
      G.L0 = G.L; G.L = null; G.view = 'season'; render(); return true; }
    case 'scancel': if (G.L0) { G.L = G.L0; G.sv = 'hub'; } render(); return true;
    case 'sv': G.sv = v; render(); return true;
    case 'fscope': G.fscope = v; render(); return true;
    case 'mgsub': G.msub = v; render(); return true;
    case 'seq': { const [k, op] = v.split(':'); if (op === 'buy') { if (!S.buyEq(G.L, G.L.human, k)) toast(' don\'t have enough cash'); } else if (G.eqAsk === k) { S.dropEq(G.L, G.L.human, k); G.eqAsk = null; } else G.eqAsk = k; saveL(); render(); return true; }
    case 'stv': G.stv = v; render(); return true;
    case 'srtab': G.rtab = v; G.lsel = null; render(); return true;
    case 'sfteam': G.fteam = +v; render(); return true;   // 財務報表：看哪一隊
    case 'spitch': G.sv = 'roster'; G.rtab = 'P'; G.lsel = null; render(); return true;   // 總覽「換人」→ 直接到投手分頁
    case 'stsort': { const sv = G.sts; if (sv.k === v) sv.asc = !sv.asc; else { sv.k = v; sv.asc = ['era', 'whip', 'l', 'r', 'h', 'bb'].includes(v) && sv.kind === 'P'; } render(); return true; }
    case 'stmine': G.stmine = !G.stmine; render(); return true;
    case 'stq': G.stq = G.stq === false; render(); return true;
    case 'offcmp': G.offCmp = !G.offCmp; render(); return true;
    case 'gotac': G.sv = 'mgmt'; G.msub = 'tac'; render(); return true;
    case 'srename': {
      const L = G.L, el = document.getElementById('srn'), n = ((el && el.value) || '').trim().slice(0, 16);
      if (!n) { toast('Enter a team name'); return true; }
      if (L.teams.some((T, t) => t !== L.human && T.name === n)) { toast('Another team already has that name'); return true; }
      if (L.names) L.names[L.human] = n;
      L.teams[L.human].name = n; saveL(); toast(`Team renamed to "${n}"`); render(); return true;
    }
    case 'sdiff': { const L = G.L; if ((L.diff || 0) !== +v) { L.diff = +v; L.news.unshift({ y: L.year, d: L.day, text: `League difficulty set to "${S.DIFF_N[+v]}"`, cls: '' }); for (let t = 0; t < S.NT; t++) if (t !== L.human) { S.autoLineup(L, t); } saveL(); } render(); return true; }
    case 'stac': { const T = myT(); if (v === 'reset') T.tac = {}; else { const [k, x] = v.split(':'); T.tac = Object.assign({}, T.tac, { [k]: +x }); } saveL(); render(); return true; }
    case 'trteam': G.tr = { y: G.L.year, b: +v, give: (G.tr && G.tr.give) || [], get: [], cash: (G.tr && G.tr.cash) || 0 }; render(); return true;
    case 'trclear': if (G.tr) { G.tr.give = []; G.tr.get = []; G.tr.cash = 0; } render(); return true;
    case 'tvt': G.tv.t = v; render(); return true;
    case 'tvk': G.tv.k = v; G.tv.s = 'tal'; G.tv.asc = false; render(); return true;
    case 'tvsort': if (G.tv.s === v) G.tv.asc = !G.tv.asc; else { G.tv.s = v; G.tv.asc = ['age', 'era', 'whip', 'sal', 'er'].includes(v); } render(); return true;
    case 'tvadd': {   // 從一覽表直接加入交易
      const L = G.L, t = L.own[v], me = L.human;
      if (t == null || !S.tradeOpen(L)) return true;
      if (!G.tr || G.tr.y !== L.year) G.tr = { y: L.year, b: null, give: [], get: [], cash: 0 };
      const tr = G.tr, list = t === me ? tr.give : tr.get;
      if (t !== me && tr.b !== t) { tr.b = t; tr.get = []; }
      const i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1); else if (list.length >= S.TRADE_MAX) toast(`At most ${S.TRADE_MAX} players per side`); else list.push(v);
      if (t !== me) toast(`Trade partner: ${TN(t)}`);
      render(); return true; }
    case 'trask': { const tr = G.tr; if (!tr || tr.b == null) return true; const r = S.tradeAsk(G.L, tr.b, tr.give.slice(), tr.get.slice(), tr.cash);
      if (r.err) { toast(r.err); return true; } if (r.ok) { tr.give = []; tr.get = []; tr.cash = 0; toast('Trade complete!'); } saveL(); render(); return true; }
    case 'offer': {
      if (v === 'yes' && !G.offAsk) { G.offAsk = true; render(); return true; }
      G.offAsk = false; const r = S.offerReply(G.L, v === 'yes'); if (r.err) toast(r.err); else if (r.ok) toast('Trade complete!'); saveL(); render(); return true; }
    case 'sfk': G.sf = { kind: v, pos: 'all', sort: 'sc' }; render(); return true;
    case 'sfpos': G.sf.pos = v; render(); return true;
    case 'sdpick': {
      if (L.draft.kind === 'main' && G.pickWarn !== v) {   // 高風險的選擇要按兩次
        const b = draftBudgetInfo(L, t, v);
        if (b.lv) { G.pickWarn = v; toast(b.lv === 2 ? `After picking ${L.pl[v].n} (${money(L.sal[v])}), filling the roster minimum leaves only ${money(Math.max(0, b.spare))} to spend freely. Tap "Pick" again to confirm` : `After picking ${L.pl[v].n}, the remaining ${b.tn} players average only ${money(b.avg)} each. Tap "Pick" again to confirm`); render(); return true; }
      }
      G.pickWarn = null; if (S.draftPick(L, t, v)) runCpuDraft(); return true;
    }
    case 'sdauto1': { const id = S.cpuDraftChoice(L, t); if (id) S.draftPick(L, t, id); runCpuDraft(); return true; }
    case 'sdautoall': { let k = 0; while (L.phase === 'draft' && k++ < 3000) S.cpuDraftStep(L); runCpuDraft(); return true; }
    case 'sdpass': if (S.draftPass(L, t)) runCpuDraft(); else toast(`You need at least ${S.MINF} position players (including a catcher) and ${S.MINP} pitchers to finish`); return true;
    case 'ssim': simUntil(v); return true;
    case 'ssave': { try { sv(MS_KEY, ckSnap(G.L)); toast('Saved'); } catch (e) { toast('Save failed: browser storage is full'); } render(); return true; }
    case 'sload': { if (G.ckAsk !== v) { G.ckAsk = v; render(); return true; } const x = v === 'm' ? ld(MS_KEY) : (ld(CK_KEY) || [])[+v.slice(1)]; ckLoad(x); return true; }
    case 'sscout': {
      const L = G.L, me = L.human, f = G.scf;
      if (v.startsWith('tier:')) f.tier = +v.slice(5);
      else if (v === 'send') { if (!S.sendScout(L, me, f.tier, f.kind, f.pos, f.style)) toast('Not enough cash, or a scout is already out'); }
      else if (v === 'drop') { if (G.dropAsk) { S.scoutDrop(L, me); G.dropAsk = false; } else G.dropAsk = true; }
      else if (v === 'okres') G.scoutRes = null;
      else if (v.startsWith('sign:')) { const r = S.scoutSign(L, me, +v.slice(5)); if (r && r.err) toast(r.err); else if (r) G.scoutRes = r; }
      saveL(); render(); return true;
    }
    case 'scheer': myT().cheer = !myT().cheer; saveL(); render(); return true;
    case 'sfac': { const [k, op] = v.split(':'); if (op === 'build') { if (!S.buildFac(G.L, G.L.human, k)) toast('Not enough cash, or already built'); } else if (G.razeAsk === k) { S.razeFac(G.L, G.L.human, k); G.razeAsk = null; } else { G.razeAsk = k; } saveL(); render(); return true; }
    case 'shire': if (!S.hireCoach(G.L, G.L.human, v)) toast('That spot already has a coach, or the coach was hired by another team'); saveL(); render(); return true;
    case 'sfire': if (G.fireAsk === v) { S.fireCoach(G.L, G.L.human, v); G.fireAsk = null; } else G.fireAsk = v; saveL(); render(); return true;
    case 'splay': seasonPlay(); return true;
    case 'sresume': seasonResume(); return true;
    case 'sback': seasonBack(); return true;
    case 'ssign': { const d = luxDelta(L, t, L.sal[v]);
      if (S.signFree(L, t, v)) { saveL(); toast(`Signed ${L.pl[v].n}${d}`); }
      else if (!S.acqOK(L, t)) toast(S.ACQ_MSG);
      else if (S.cashBlock(L, t)) toast('Your cash is negative, so you cannot sign players');
      else if (S.LUX && S.payroll(L, t) + L.sal[v] > S.capFor(L, t)) toast(`Signing him would exceed the hard cap of ${$M(S.capFor(L, t))}`);
      return true; }
    case 'srel': if (G.relPending !== v) { G.relPending = v; toast(`Tap "Release?" again to release ${L.pl[v].n}`); render(); } else { G.relPending = null; S.release(L, t, v); toast(`Released ${L.pl[v].n}`); saveL(); render(); } return true;
    case 'slup': case 'sldown': { const o = T.lu.order, i = +v, j = a === 'slup' ? i - 1 : i + 1; if (j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; saveL(); render(); } return true; }
    case 'slout': { const id = T.lu.order[+v]; G.slotOut = id; toast(`Tap "Start him" on a bench player to replace ${L.pl[id].n}`); render(); return true; }
    case 'slin': {
      const out = G.slotOut && T.lu.order.includes(G.slotOut) ? G.slotOut : null;
      if (!out) { toast('First tap ✕ in the lineup to pick who comes out'); return true; }
      const i = T.lu.order.indexOf(out); T.lu.order[i] = v;
      const k = Object.keys(T.lu.field).find(x => T.lu.field[x] === out); T.lu.field[k] = v; G.slotOut = null; saveL(); render(); return true;
    }
    case 'slauto': S.autoLineup(L, t); G.lsel = null; saveL(); render(); return true;
    case 'lpick': luPick(v); return true;
    case 'srotin': { const lk = S.rotLock(G.L, G.L.human, v); if (lk) toast(`This pitcher just changed roles; ${lk} more games before he can change again`); else if (T.rot.length >= 7) toast('The rotation can have at most 7'); else { S.rotSet(G.L, G.L.human, v, true); saveL(); render(); } return true; }
    case 'srotout': { const lk = S.rotLock(G.L, G.L.human, v); if (lk) toast(`This pitcher just changed roles; ${lk} more games before he can change again`); else if (T.rot.length <= 3) toast('The rotation needs at least 3'); else { S.rotSet(G.L, G.L.human, v, false); saveL(); render(); } return true; }
    case 'stoday': {   // 指定今天先發：只管下一場，打完自動取消；不在輪值的人就是臨時先發，輪值順序不動
      if (T.todaySP === v) { T.todaySP = null; toast('Pick cleared, the rotation decides the starter'); }
      else { T.todaySP = v; const p = G.L.pl[v], st = G.L.sta[v]; toast(st < 15 ? `${p.n} starts today, but has only ${SX(st)} stamina left, enough for about ${Math.floor(st)} batters` : `${p.n} starts today`); }
      saveL(); render(); return true; }
    case 'srotup': { const i = T.rot.indexOf(v); if (i > 0) { [T.rot[i - 1], T.rot[i]] = [T.rot[i], T.rot[i - 1]]; saveL(); render(); } return true; }
    case 'sraise': { const [id, r] = v.split(':'); S.setRaise(L, t, id, +r); render(); return true; }
    case 'sraiseall': for (const id of T.roster) S.setRaise(L, t, id, +v); render(); return true;
    case 'sraiseok': if (S.payroll(L, t) > (S.LUX ? Math.round(S.capOf(L.year + 1) * S.LUX.hard) : S.capOf(L.year + 1))) { toast(S.LUX ? 'Payroll is over next season hard cap; release or trade players first' : 'Payroll is over next season\'s cap; release or trade players first'); return true; } S.confirmRaises(L); saveL(); if (L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snext': if (S.startNext(L)) { G.sv = 'hub'; saveL(); toast(`Season ${L.year} begins!`); } else toast(S.canStartNext(L)); render(); return true;
  }
  return false;
}

/* ---------- 主繪製 ---------- */
function render() {
  if (G.view !== 'play') try { document.body.classList.remove('offtint'); } catch (e) { }
  if (G.s) { if (G.s.quick) quickReg(); E.useGame(G.s); }   // 讀回的快速比賽要先登記球員；跑速刻度跟著這場比賽
  let html = '';
  const s = G.s;
  const v = G.view;
  if (['coin', 'draft', 'lineup', 'play', 'final'].includes(v) && s) {
    html = ((s.phase === 'final' && G.finalShown !== s) || (s.phase === 'draft' && v === 'play') ? vPlay : { coin: vCoin, draft: vDraft, lineup: vLineup, play: vPlay, final: vFinal }[s.phase])();   // 局間選秀：先停在比賽畫面看完最後一個出局
  } else html = ({ home: vHome, solo: vSolo, local: vLocal, quick: vQuick, levels: vLevels, setup: vSetup, rules: vRules, board: vBoard, admin: vAdmin, season: vSeason }[v] || vHome)();
  // 重畫畫面時保留可捲動區塊（選秀名單、市場、板凳、表格等）的捲動位置：同一個畫面才還原，換畫面就從頭開始
  const SCR = '.pool,.scroll,.bench,.tvb,.log,.modal .card', key = [v, G.sv, G.rtab, G.stv, G.sf && G.sf.kind, G.modal && G.modal.kind].join('|');
  let keep = null; try { if (G.scrKey === key) keep = [...app.querySelectorAll(SCR)].map(e => e.scrollTop); } catch (e) { }
  app.innerHTML = html + modalView() + (G.toast ? `<div class="toast" role="status">${esc(G.toast)}</div>` : '');
  G.scrKey = key;
  if (keep && keep.some(x => x > 0)) try { const els = app.querySelectorAll(SCR); if (els.length === keep.length) els.forEach((e, i) => { if (keep[i] && !e.classList.contains('log')) e.scrollTop = keep[i]; }); } catch (e) { }
  try { window.YQA.Snd.scene(v === 'play' && s && s.phase === 'play' && !s.result ? s : null); } catch (e) { }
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
  if (e.k === 'amb' && G.s && PL[e.id]) { const f = fast(), secs = f ? 1.6 : 3.4; window.YQA.ambulance(PL[e.id].n, 'Hurt, leaving the game', secs); return secs * 1000; }   // 救護車動畫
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
  E.useGame(s);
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
  G.view = s.phase === 'final' ? 'final' : s.phase === 'play' ? 'play' : (s.phase === 'draft' && G.view === 'play') ? 'play' : s.phase;   // 打完半局要進選秀：停在比賽畫面，等玩家按「進入選秀」
  render(); save();
  if (s.rev) {   // 挑戰判決視窗：電腦是被判輸的一方就自己決定，玩家則等按鈕（要先於「進入選秀」：第三個出局被挑戰時，判決還沒定就不能進選秀）
    if (!s.human[s.rev.loser]) { G.busy = true; setTimeout(() => { G.busy = false; if (G.paused || G.s !== s) return; const r = E.cpuReview(s); if (r && r.flip) G.seen = r.from; pump(); }, fast() ? 300 : 900); }
    return;
  }
  if (s.phase === 'draft' && G.view === 'play') return;
  if (s.phase === 'final' && PVPG) { pvpUpload(); return; }
  if (s.phase === 'final') { if (!G.recorded && s.notes.some(n => n.k === 'walkoff')) window.YQA.cheer('Walk-off!', 3); record(); return; }
  const P = s.pending;
  const waitPitch = P && P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady;
  if (P && !s.human[P.team] && !waitPitch) {
    if (P.type === 'offense') G.pitchReady = false;
    G.busy = true;
    setTimeout(() => { G.busy = false; if (G.paused || G.s !== s) return; E.cpuStep(s); pump(); }, P.type === 'draft' ? (fast() ? 120 : 450) : P.type === 'coin' ? 1200 : (fast() ? 200 : 700));
  }
}
function save() { if (PVPG) return pvpSave(); if (G.s && G.s.season) { if (G.L) { G.L.manual = G.s; saveL(); } return; } if (G.s && G.s.phase !== 'final') sv('yqm2_save', G.s); else sv('yqm2_save', null); }

/* ---------- 開始比賽 ---------- */
/* 流量統計（自架網站用 GoatCounter；在 Claude 上沒有載入就不做事） */
function track(name) { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'event/' + name, title: name, event: true }); } catch (e) { } }
function startGame(mode, level, names, humans) {
  track(`start-${mode}${mode === 'cpu' ? '-' + (level + 1) : ''}`);
  const libs = libList(); if (libs.join() !== 'cpbl') track('pool-' + libs.join('-'));
  G.s = E.newGame({ mode, level, names, humans, libs, seed: (Math.random() * 2 ** 31) | 0 });
  G.seen = 0; G.cur = null; G.recorded = false; G.lu = null; G.modal = null; G.paused = false;
  E.coinRoll(G.s); G.view = 'coin'; render(); pump();
}

/* ---------- 紀錄 ---------- */
async function record() {
  if (G.recorded) return; G.recorded = true;
  const s = G.s;
  track(`finish-${s.season ? 'season' : s.quick ? 'quick' : s.mode}`);
  if (s.mode === 'cpu' && !s.quick && s.result.winner === 0) {
    const g = prog(isSG(s)); g.unlocked = Math.max(g.unlocked, Math.min(4, s.level + 1)); g.won = g.won || []; g.won[s.level] = true; sv(progKey(isSG(s)), g);
  }
  sv('yqm2_save', null); G.saved = null;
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
    await ref.set({ msgs }); toast('Sent, thanks for the report!');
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
  } catch (e) { G.adminData = { err: 'Couldn\'t load.' }; }
  render();
}

/* ---------- 換人的拖拉 ---------- */
let drag = null, skipClick = false;
function dropAt(src, x, y) {
  const el = document.elementFromPoint(x, y), tgt = el && el.closest('[data-drop]');
  if (tgt && !G.modal && tgt.closest('.lued')) { G.lsel = null; luOp(src, tgt.dataset.drop); render(); return; }   // 季賽陣容
  if (!tgt || !G.modal) return;
  const s = G.s, t = G.modal.t, slot = +tgt.dataset.drop;
  if (src[0] === 'b') E.substitute(s, t, slot, src.slice(1));
  else { const i = +src.slice(1); if (i !== slot) E.swapPositions(s, t, i, slot); }
  G.sel = null; G.seen = s.evn; render(); save();
}
app.addEventListener('pointerdown', e => {
  const c = e.target.closest('[data-drag]'); if (!c) return;
  if (!(G.modal && G.modal.kind === 'sub') && !(!G.modal && c.closest('.lued'))) return;
  drag = { src: c.dataset.drag, x: e.clientX, y: e.clientY, el: c, ghost: null, touch: e.pointerType === 'touch', ready: e.pointerType !== 'touch' };
  if (drag.touch) { const d = drag; d.timer = setTimeout(() => { if (drag === d) { d.ready = true; d.el.classList.add('lift'); try { navigator.vibrate && navigator.vibrate(15); } catch (x) { } } }, 220); }
});
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-drag]')) e.preventDefault(); });   // 長按球員不要跳出系統選單
/* 手機：按住約 0.2 秒才開始拖曳，直接滑動就是捲動畫面。
   2026/12/13 修正：手機瀏覽器（特別是 iPhone）開始滑動時常會送 pointercancel 把拖曳中斷，所以觸控拖曳改用 touch 事件來移動和放下；
   按住期間手指抖動 14px 以內不算滑動 */
function dragMove(x, y) {
  if (!drag.ghost) {
    if (Math.hypot(x - drag.x, y - drag.y) < 8) return;
    drag.ghost = drag.el.cloneNode(true); drag.ghost.className = 'chip ghost'; drag.ghost.removeAttribute('style');
    document.body.appendChild(drag.ghost); drag.el.classList.add('lift');
  }
  drag.ghost.style.left = x + 'px'; drag.ghost.style.top = y + 'px';
  document.querySelectorAll('.chip.over').forEach(c => c.classList.remove('over'));
  const el = document.elementFromPoint(x, y), tgt = el && el.closest('[data-drop]');
  if (tgt && tgt !== drag.el) tgt.classList.add('over');
}
function dragEnd(x, y) {
  const d = drag; drag = null; clearTimeout(d.timer); if (!d.ghost) d.el.classList.remove('lift');
  if (d.ghost) { d.ghost.remove(); skipClick = true; setTimeout(() => { skipClick = false; }, 0); dropAt(d.src, x, y); }
}
window.addEventListener('touchmove', e => {
  if (!drag || !drag.touch) return;
  const t = e.touches[0]; if (!t) return;
  if (!drag.ready) { if (Math.hypot(t.clientX - drag.x, t.clientY - drag.y) >= 14) { clearTimeout(drag.timer); drag = null; } return; }
  e.preventDefault(); drag.lx = t.clientX; drag.ly = t.clientY; dragMove(t.clientX, t.clientY);
}, { passive: false });
window.addEventListener('touchend', e => {
  if (!drag || !drag.touch) return;
  const t = e.changedTouches[0]; if (drag.ghost) e.preventDefault();
  dragEnd(t ? t.clientX : drag.lx, t ? t.clientY : drag.ly);
}, { passive: false });
window.addEventListener('touchcancel', () => { if (!drag || !drag.touch) return; clearTimeout(drag.timer); const had = !!drag.ghost; if (had) drag.ghost.remove(); drag.el.classList.remove('lift'); drag = null; if (had) render(); });
window.addEventListener('pointermove', e => {
  if (!drag || drag.touch) return;   // 觸控由 touchmove 處理
  e.preventDefault(); dragMove(e.clientX, e.clientY);
}, { passive: false });
window.addEventListener('pointerup', e => { if (!drag || drag.touch) return; dragEnd(e.clientX, e.clientY); });
window.addEventListener('pointercancel', () => { if (!drag || drag.touch) return; clearTimeout(drag.timer); const had = !!drag.ghost; if (had) drag.ghost.remove(); drag.el.classList.remove('lift'); drag = null; if (had) render(); });

/* 圖表提示框：滑過或點一下 data-tip 元素 */
let vtip = null;
function tipAt(el, x, y) {
  if (!vtip) { if (!el) return; vtip = document.createElement('div'); vtip.className = 'vtip'; document.body.appendChild(vtip); }
  if (!el) { vtip.style.display = 'none'; document.querySelectorAll('.hit.on').forEach(h => h.classList.remove('on')); return; }
  document.querySelectorAll('.hit.on').forEach(h => { if (h !== el) h.classList.remove('on'); }); el.classList.add('on');
  vtip.innerHTML = el.dataset.tip; vtip.style.display = 'block';
  const w = vtip.offsetWidth, h = vtip.offsetHeight, vw = innerWidth, vh = innerHeight;
  vtip.style.left = Math.max(6, Math.min(vw - w - 6, x + 14 + w > vw ? x - w - 14 : x + 14)) + 'px';
  vtip.style.top = Math.max(6, Math.min(vh - h - 6, y - h / 2)) + 'px';
}
if (document.addEventListener) document.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const el = e.target.closest && e.target.closest('[data-tip]'); tipAt(el, e.clientX, e.clientY); });
if (document.addEventListener) document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('[data-tip]'); tipAt(el, e.clientX, e.clientY); });
if (document.addEventListener) document.addEventListener('scroll', () => tipAt(null), true);

/* ---------- 點擊與輸入 ---------- */
app.addEventListener('click', ev => {
  window.YQA.Snd.unlock();
  if (skipClick) { skipClick = false; return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, v = b.dataset.v, s = G.s;
  if (PVPG && pvpClick(a, v)) return;
  if (seasonClick(a, v)) return;
  switch (a) {
    case 'home': window.YQA.stop(); G.paused = true; if (G.s && G.s.season) { G.s = null; G.view = G.L ? 'season' : 'home'; G.sv = 'hub'; G.modal = null; render(); break; } if (G.s && G.s.phase !== 'final') G.saved = G.s; G.view = 'home'; G.modal = null; render(); break;
    case 'resume': G.paused = false; G.s = G.saved; G.seen = G.s.evn; G.cur = null; G.recorded = false; G.view = G.s.phase; render(); pump(); break;
    case 'levels': G.view = 'levels'; render(); break;
    case 'solo': G.view = 'solo'; render(); break;
    case 'quick': G.view = 'quick'; G.qa = null; render(); break;
    case 'local': G.view = 'local'; render(); break;
    case 'qpick': G.qa = +v; render(); break;
    case 'qback': G.qa = null; render(); break;
    case 'qstart': if (G.qa != null) startQuick(G.qa, +v); break;
    case 'tipsoff': G.tips = false; sv('yqm_tips', false); render(); break;
    case 'tipson': G.tips = true; sv('yqm_tips', true); toast('Tips are on'); break;
    case 'rules': G.view = 'rules'; render(); break;
    case 'board': G.view = 'board'; subBugs(); render(); break;
    case 'admin': G.view = 'admin'; adminLoad(); break;
    case 'adminload': adminLoad(); break;
    case 'setup-cpu': G.setup = { mode: 'cpu', level: +v }; G.view = 'setup'; render(); break;
    case 'pool-sg': { const L = libSel(); L.sg = v === '1' || v === 1; sv('yqm_libs', L); render(); break; }
    case 'pool-lv': { const L = libSel(); L.sg = v === '1'; sv('yqm_libs', L); render(); break; }
    case 'pool-add': { const L = libSel(); L.add = L.add.includes(v) ? L.add.filter(k => k !== v) : L.add.concat(v); sv('yqm_libs', L); render(); break; }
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
    case 'pfocus': if (s && s.pending && !G.busy && E.setFocus(s, true)) { G.pitchReady = true; pump(); } break;
    case 'peco': if (s && s.pending && !G.busy && E.setEco(s, true)) { G.pitchReady = true; pump(); } break;
    case 'snd': window.YQA.Snd.on = !window.YQA.Snd.on; sv('yqm_snd', window.YQA.Snd.on); if (window.YQA.Snd.on) window.YQA.Snd.unlock(); render(); break;
    case 'sbg': window.YQA.Snd.bgOn = !window.YQA.Snd.bgOn; sv('yqm_bg', window.YQA.Snd.bgOn); if (window.YQA.Snd.bgOn) window.YQA.Snd.unlock(); render(); break;
    case 'speed': G.speed = fast() ? 'normal' : 'fast'; sv('yqm_speed', G.speed); render(); break;
    case 'todraft': G.view = 'draft'; render(); try { window.scrollTo(0, 0); } catch (e) { } pump(); break;
    case 'showfinal': G.finalShown = s; render(); try { window.scrollTo(0, 0); } catch (e) { } break;
    case 'mpp': G.modal = { kind: 'pp', t: +v }; render(); break;
    case 'dopp': E.posPitch(s, G.modal.t, v); G.seen = s.evn; G.modal = null; render(); save(); break;
    case 'mpitch': {   // 打開換投手視窗：先記下牛棚熱身狀態，「取消」可以還原這次在視窗裡做的熱身／坐下
      const t0 = +v, cp = o => JSON.parse(JSON.stringify(o || {}));
      G.modal = { kind: 'pitch', t: t0, snap: { warm: cp(s.warm && s.warm[t0]), wpts: cp(s.wpts && s.wpts[t0]), evn: s.evn } }; render(); break; }
    case 'pcancel': { const m0 = G.modal, sn0 = m0 && m0.snap; if (!sn0) break;
      const cp = o => JSON.parse(JSON.stringify(o || {}));
      s.warm = s.warm || {}; s.wpts = s.wpts || {}; s.warm[m0.t] = cp(sn0.warm); s.wpts[m0.t] = cp(sn0.wpts);
      s.ev = s.ev.filter(e => e.n <= sn0.evn); s.evn = sn0.evn; G.seen = Math.min(G.seen, s.evn);
      toast('Warm-ups and sit-downs undone'); render(); save(); break; }
    case 'msub': G.modal = { kind: 'sub', t: +v }; G.sel = null; render(); break;
    case 'pinfo': G.modal = { kind: 'pinfo', id: v, back: G.modal }; render(); break;
    case 'pclose': G.modal = G.modal && G.modal.back || null; render(); break;
    case 'close': G.modal = null; G.sel = null; G.lastErr = null; render(); break;
    case 'bug': G.modal = { kind: 'bug' }; render(); break;
    case 'backup': G.modal = { kind: 'backup' }; G.bk = {}; render(); bkMake().then(c => { if (G.modal && G.modal.kind === 'backup') { G.bk.code = c; render(); } }); break;
    case 'bkdl': { try { const a = document.createElement('a'), d = new Date(); a.href = URL.createObjectURL(new Blob([G.bk.code], { type: 'text/plain' }));
      a.download = `DiceSkipper_save_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`; document.body.appendChild(a); a.click(); a.remove(); toast('Save file downloaded'); } catch (e) { toast('Couldn\'t download; copy the code instead'); } break; }
    case 'bkcopy': { try { navigator.clipboard.writeText(G.bk.code).then(() => toast('Save code copied'), () => toast('Couldn\'t copy; select the code by hand')); } catch (e) { toast('Couldn\'t copy; select the code by hand'); } break; }
    case 'bkimp': { const t = (document.getElementById('bkin') || {}).value; if (!t || !t.trim()) { G.bk.err = 'Paste a save code first'; render(); break; } bkImport(t); break; }
    case 'bugcopy': { const t = bugInfo(); try { navigator.clipboard.writeText(`Send to ${BUG_MAIL}\n\n${t}`).then(() => toast('Copied'), () => toast('Couldn\'t copy; select the text by hand')); } catch (e) { toast('Couldn\'t copy; select the text by hand'); } break; }
    case 'dopitch': E.changePitcher(s, G.modal.t, v); G.seen = s.evn; G.modal = null; render(); save(); break;
    case 'pwarm': if (!E.warmUp(s, G.modal.t, v)) toast(`Up to ${E.WARM_MAX} warming up at once`); G.seen = s.evn; render(); save(); break;
    case 'psit': E.sitDown(s, G.modal.t, v); G.seen = s.evn; render(); save(); break;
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
  else if (el.dataset.scf) { const f = G.scf, k = el.dataset.scf; f[k] = el.value; if (k === 'kind') { f.pos = f.kind === 'F' ? 'SS' : 'SP'; f.style = f.kind === 'F' ? 'sk' : 'k'; } render(); }
  else if (el.dataset.trsel) { const [side, id] = el.dataset.trsel.split(':'), a = G.tr[side], i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else if (a.length < S.TRADE_MAX) a.push(id); else toast(`At most ${S.TRADE_MAX} `); render(); }
  else if (el.dataset.trc) { G.tr.cash = +el.value; render(); }
  else if (el.dataset.eq) { const T = myT(), k = el.dataset.eq, cur = ((T.eqA || {})[k] || []).slice(); cur[+el.dataset.i] = el.value; S.setEq(G.L, G.L.human, k, cur.filter(Boolean)); saveL(); render(); }
  else if (el.dataset.spx) { const T = myT(), k = el.dataset.spx, cur = (T.spx[k] || []).slice(); cur[+el.dataset.i] = el.value; S.setSpecial(G.L, G.L.human, k, cur); saveL(); render(); }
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
    const c = Math.min(S.NT - 1, +(((document.querySelector && document.querySelector('input[name=steam]:checked')) || {}).value || 0)); sv('yqm_steam', String(c));
    const n0 = (document.getElementById('sn0').value || '').trim().slice(0, 16);   // 空白就用原本的隊名
    const names = S.TEAM_NAMES.slice(); if (n0) names[c] = names.some((x, i) => i !== c && x === n0) ? n0 + ' II' : n0;
    track('season-new');
    const df = +(((document.querySelector && document.querySelector('input[name=sdiff]:checked')) || {}).value || 0); sv('yqm_diff', String(df));
    G.L = S.newLeague({ seed: (Math.random() * 2 ** 31) | 0, names, diff: df, human: c, preset: sOpen() === 'preset' }); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub'; G.view = 'season';
    runCpuDraft(); return;
  }
  if (ev.target.id === 'setupForm') {
    const n0 = (document.getElementById('n0').value || 'My Team').trim().slice(0, 10) || 'My Team';
    sv('yqm_name', n0);
    if (G.setup.mode === 'three') {
      const two = G.setup.humans === 2, n1 = two ? ((document.getElementById('n1').value || 'Challengers').trim().slice(0, 10) || 'Challengers') : null;
      const sg = libSel().sg, names = two ? [n0, n1, sg ? '黃巾軍' : 'North Stars'] : sg ? [n0, '曹魏軍', '東吳軍'] : [n0, 'North Stars', 'South Seas'];
      if (names.slice(1).includes(n0)) names[0] = n0 + ' II';
      startGame('three', 0, names, two ? [true, true, false] : [true, false, false]);
    }
    else if (G.setup.mode === 'cpu') startGame('cpu', G.setup.level, [n0, libSel().sg ? SG_LV[G.setup.level].foe : `${LV[G.setup.level].name} All-Stars`]);
    else startGame('pvp', 0, [n0, (document.getElementById('n1').value || 'Challengers').trim().slice(0, 10) || 'Challengers']);
  } else if (ev.target.id === 'bugForm') {
    const ta = document.getElementById('bugText'); postBug(ta.value); ta.value = '';
  }
});

/* ---------- 出錯時提示回報 ---------- */
window.addEventListener('error', e => { G.lastErr = String((e && (e.message || e.error)) || 'Unknown error').slice(0, 300) + (e && e.filename ? ` @${String(e.filename).split('/').pop()}:${e.lineno}` : ''); if (!G.modal) { G.modal = { kind: 'bug' }; try { render(); } catch (x) { } } });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && /db|permission|network/i.test(String(r))) return; });

/* ---------- PVP 比賽頁（pvpgame.html，2026/12/11 主動挑戰制） ----------
   從 PVP 頁按「挑戰」後，後台發的比賽資料存在 localStorage 的 pvp_match。這裡用同一個種子建好比賽，玩家指揮自己那一隊，對手由地獄電腦代管。
   玩家的每個操作（和電腦的每一步）都照順序記在 log：打完傳給後台，後台用同樣的種子重播核對（防作弊），所以這頁不能直接改比賽狀態，只能透過引擎的函式。
   中途重新整理：用 log 從頭重播一次就回到原本的局面。比賽中每分鐘回報一次，超過 15 分鐘沒回報後台會判棄權。 */
const PVPG = !!window.YQ_PVPGAME;
const PVP_LOGW = { act: 'act', cpuStep: 'cpu', cpuReview: 'cpu', review: 'review', noReview: 'norev', ibb: 'ibb', setFocus: 'focus', setEco: 'eco', setAlign: 'align', changePitcher: 'chp', warmUp: 'warm', sitDown: 'sit', posPitch: 'pp', substitute: 'sub', swapPositions: 'swap' };
let PVP_DEPTH = 0;
function pvpWrap() {
  for (const [fn, op] of Object.entries(PVP_LOGW)) {
    const orig = E[fn]; if (typeof orig !== 'function' || orig._pvp) continue;
    const w = function (s0, ...args) {
      const top = PVP_DEPTH === 0 && G.pvp && !G.pvp.mute && s0 === G.s;
      PVP_DEPTH++; let ret; try { ret = orig.call(this, s0, ...args); } finally { PVP_DEPTH--; }
      if (top && ret !== false && ret !== null && !(op === 'cpu' && fn === 'cpuStep' && ret !== true)) {
        const t = args[0];
        if (['chp', 'warm', 'sit', 'pp', 'sub', 'swap', 'align'].includes(op) && t !== G.pvp.side) return ret;   // 只記自己那一隊
        const rec = op === 'act' ? ['act', args[0]] : op === 'align' ? ['align', args[1], args[2]] : op === 'chp' || op === 'warm' || op === 'sit' || op === 'pp' ? [op, args[1]] : op === 'sub' || op === 'swap' ? [op, args[1], args[2]] : [op];
        G.pvp.log.push(rec); pvpSave();
      }
      return ret;
    };
    w._pvp = true; E[fn] = w;
  }
}
function pvpSave() { if (G.pvp && !G.pvp.done) sv('pvp_game', { id: G.pvp.m.id, log: G.pvp.log }); }
function pvpHB() { const P = G.pvp; if (!P || P.done || !G.s || G.s.phase === 'final') return; fetch(`${window.YQPVP.PVP.API}?a=hb&id=${encodeURIComponent(P.m.id)}&tok=${encodeURIComponent(P.m.tok || '')}`).then(r => r.json()).then(r => { if (r && r.ok === false && !P.done) { P.lost = true; render(); } }).catch(() => { }); }
function pvpBoot() {
  const m = ld('pvp_match');
  const fail = msg => { app.innerHTML = `<div class="card" style="margin:20px auto;max-width:560px"><h2>PVP game</h2><p>${esc(msg)}</p><a class="btn go" href="pvp.html">Back to PVP</a></div>`; };
  if (!m || !m.me || !m.opp) return fail('No game to play. Go back to the PVP page and press Challenge.');
  if (m.ver !== window.YQPVP.PVP.VER) return fail('This page is out of date. Go back to the PVP page, reload it and challenge again.');
  const X = m.side === 0 ? m.me : m.opp, Y = m.side === 0 ? m.opp : m.me;
  const R = S.pvpSetup(JSON.stringify(S.pvpTemplate()), X, Y, m.seed, [m.side === 0, m.side === 1]);
  G.L = R.L; G.pvp = { m, side: m.side, log: [], mute: true };
  pvpWrap();
  const sv0 = ld('pvp_game');
  if (sv0 && sv0.id === m.id && Array.isArray(sv0.log)) {   // 重新整理：照紀錄重播回原本的局面
    for (const op of sv0.log) { const e = S.pvpStep(R.s, m.side, op); if (e) break; G.pvp.log.push(op); }
  }
  G.pvp.mute = false;
  G.s = R.s; G.seen = G.pvp.log.length ? G.s.evn : 0; G.cur = null; G.recorded = true; G.modal = null; G.paused = false; G.view = 'play';
  pvpSave(); render(); pump();
  pvpHB(); setInterval(pvpHB, 60000);
}
function pvpStatus() {
  const P = G.pvp; if (!P) return '';
  if (P.done) { const r = P.res || {}; return `<div class="card"><h3>✅ Result uploaded</h3><p>${r.rev != null ? `Gate revenue ${$M(r.rev)}, salary −${$M(r.pay)}. ` : ''}cash ${P.cash != null ? $M(Math.round(P.cash)) : ''}</p><div class="row"><a class="btn go" href="pvp.html">Back to PVP</a></div></div>`; }
  if (P.err) return `<div class="card"><h3 class="tired">Upload failed</h3><p>${esc(P.err)}</p><div class="row"><button class="go" data-act="pvpup">Try again</button><a class="btn" href="pvp.html">Back to PVP</a></div></div>`;
  return '<div class="card"><p class="mute">Uploading the result, the server is checking it…</p></div>';
}
async function pvpUpload() {
  const P = G.pvp; if (!P || P.done || P.up) return; P.up = true; P.err = ''; render();
  try {
    const a = P.m.auth || ld('pvp_auth') || {};
    const r = await (await fetch(window.YQPVP.PVP.API, { method: 'POST', body: JSON.stringify({ a: 'finish', name: a.name, pw: a.pw, id: P.m.id, log: P.log }) })).json();
    if (r.ok) { P.done = true; P.res = r.result; P.cash = r.team && r.team.cash; sv('pvp_game', null); sv('pvp_match', null); }
    else P.err = r.err || 'No response from the server';
  } catch (e) { P.err = 'Connection failed (' + e.message + '). The game record is still on this device, you can try again'; }
  P.up = false; render();
}
function pvpClick(a, v) {
  const P = G.pvp, s = G.s;
  switch (a) {
    case 'home': if (s && s.phase !== 'final' && !window.confirm(`The game is not over. If you do not come back within ${window.YQPVP.PVP.HB_MIN} minutes it counts as a forfeit (a loss and a fine of ${$M(window.YQPVP.PVP.FORFEIT)}). Leave anyway?`)) return true; location.href = 'pvp.html'; return true;
    case 'pvpup': pvpUpload(); return true;
    case 'pcancel': toast('Warm-ups cannot be undone in PVP games (just close the pitching window)'); return true;
    case 'pvpauto': {
      if (!P || !s || s.phase === 'final' || G.busy) return true;
      if (!window.confirm('Let the computer (Hell level) play out the rest of the game? You will not be able to manage it after that.')) return true;
      window.YQA.stop();
      P.log.push(['auto']); P.mute = true; try { S.pvpStep(s, P.side, ['auto']); } finally { P.mute = false; }   // 跟後台重播用同一個函式，結果才會一樣
      pvpSave(); G.seen = s.evn; G.cur = null; G.view = 'final'; render(); pump(); return true; }
  }
  return false;
}

/* ---------- 啟動 ---------- */
function start(data) {
  if (PVPG) return pvpBoot();
  G.L = loadL(); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub';
  if (ld('yqm_goseason')) { sv('yqm_goseason', null); if (!(data && data.s)) { G.L0 = G.L; G.view = 'season'; if (G.L && G.L.phase === 'draft') { render(); runCpuDraft(); return; } render(); return; } }   // 剛換完聯盟：直接回到季賽
  if (data && data.s && data.s.season && G.L) S.applyGameSta(data.s);
  if (data && data.s) { G.s = data.s; G.view = data.view || data.s.phase; G.seen = G.s.evn; }
  else { const saved = ld('yqm2_save'); if (saved && saved.phase && saved.phase !== 'final' && saved.v === 3) G.saved = saved; }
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
