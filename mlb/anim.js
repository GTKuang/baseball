/* 野球司令 動畫與音效 */
(function (root) {
'use strict';
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SHORT = { C: 'C', '1B': '1B', '2B': '2B', '3B': '3B', SS: 'SS', LF: 'LF', CF: 'CF', RF: 'RF' };
const COL = { K: '#d9413f', C: '#7c4a2e', '1B': '#a65a32', '2B': '#bd7040', '3B': '#94502c', SS: '#c98250', LF: '#2b7f50', CF: '#38995f', RF: '#246f45', BB: '#3a78cf' };
const INF = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1 };
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cl = (x, a, b) => Math.max(a, Math.min(b, x));
const HITS = ['1B_IF', '1B_OF', '1B_OVER', '2B_IF', '2B_OF', 'HR', 'BB'];

/* ---------- 時間軸（秒，乘上 T） ---------- */
const UMP = 2.2, FLIP = 2.4, DPT = 2.2;
function timeline(e) {
  const two = e.k === 'pa' && e.r2 != null;
  if (e.k === 'pa' && e.res === 'HR') return { t1: 0, c1: 1.0, t2: 1.1, c2: 2.1, ball: 2.15, fly: 0.75, thr: 0, end: 2.9 + 0.3 + FLIP + 0.2 };
  if (e.k === 'pa' && e.res === 'K') return { t1: 0, c1: 1.0, ball: 1.05, fly: 0.5, thr: 0, end: 1.0 + UMP + 0.2 };
  if (e.k === 'pa') return two ? { t1: 0, c1: 1.0, t2: 1.1, c2: 2.1, ball: 2.15, fly: 0.75, thr: 0.45, end: 3.6 } : { t1: 0, c1: 1.0, ball: 1.05, fly: 0.5, thr: 0, end: 1.9 };
  if (e.k === 'bunt') return { t1: 0, c1: 1.0, ball: 0.2, fly: 0.6, thr: 0, end: 1.7 };
  if (e.k === 'duel') return { t1: 0, c1: 0.9, end: 1.8 };
  return { end: 0.3 };
}

/* ---------- 第一顆骰：點數分布條 ---------- */
function seg(lo, hi, col, label, cls) {
  const w = hi - lo + 1; if (w <= 0) return '';
  return `<span class="sg ${cls || ''}" style="left:${lo - 1}%;width:${w}%;background:${col}">${w >= 5 ? `<em>${label}</em>` : ''}</span>`;
}
function cursor(x, delay, dur, anim) {
  return `<i class="cur${anim ? ' run' : ''}" style="--x:${x}%;animation-delay:${delay}s;animation-duration:${dur}s;${anim ? '' : `left:${x}%`}"></i>`;
}
function bar1(e, anim, T) {
  const tb = e.tb, L = timeline(e);
  if (!tb) return '';
  let segs = seg(1, tb.K[1], COL.K, 'K');
  for (const p of POS) segs += seg(tb[p][0], tb[p][1], COL[p], SHORT[p]);
  segs += seg(tb.BB[0], 100, COL.BB, 'BB');
  const oz = e.d1 > 100 && tb[e.zone] ? tb[e.zone] : null;   // 超過 100：游標停在隨機抽到的外野區
  const x = e.d1 <= 0 ? 0 : oz ? (oz[0] + oz[1]) / 2 - 0.5 : e.d1 > 100 ? 100 : e.d1 - 0.5;
  const zone = e.d1 <= 0 ? '≤ 0: strikeout' : e.zone === 'K' ? 'Strikeout zone' : e.zone === 'BB' ? 'Walk zone' : e.over100 ? `Over 100 → random fly to the ${esc(posName(e.zone))}, die 2 +${e.over100}` : `Hit to the ${esc(posName(e.zone))}`;
  return `<div class="dbar"><div class="tk"><b id="tk1">${anim ? '--' : e.d1}</b><small>roll ${e.r1} −ctl ${e.ctl} +con ${e.sk}${e.power ? ' (power swing −15)' : e.grind ? ' (grind −10)' : ''}</small></div>
  <div class="strip">${segs}${e.d1 > 100 ? '<span class="ovr">→</span>' : ''}${cursor(x, L.t1 * T, (L.c1 - L.t1) * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${zone}</div></div>`;
}
function posName(p) { return { C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', LF: 'left fielder', CF: 'center fielder', RF: 'right fielder' }[p] || p; }

/* ---------- 第二顆骰：守備範圍條 ---------- */
function bar2(e, anim, T) {
  if (e.r2 == null) return '';
  const L = timeline(e), inf = !!INF[e.pos];
  let segs = seg(1, e.lo - 1, '#e2b84f', inf ? 'Infield hit' : 'Bloop hit', 'dk');
  segs += seg(e.lo, e.hi, '#c4473f', `${esc(e.fname)} gets it`);
  segs += seg(e.hi + 1, 99, '#e07a3b', e.pos === 'C' ? 'Down the line' : inf ? 'Through the infield' : 'Over his head');
  segs += seg(100, 100, '#f2d06b', '');
  const x = cl(e.d2, 0, 100) - (e.d2 >= 1 && e.d2 <= 100 ? 0.5 : 0);
  const out = ['GO', 'FLY', 'POP'].includes(e.res);
  return `<div class="dbar"><div class="tk"><b id="tk2">${anim ? '--' : e.d2}</b><small>roll ${e.r2} −stuff ${e.vel} +pow ${e.pw}${e.power ? ' (power swing +10)' : e.grind ? ' (grind −10)' : ''}${e.extra ? ' +' + e.extra : ''}</small></div>
  <div class="strip">${segs}<span class="hr100">${e.pos === 'C' ? '1B' : inf ? '2B' : 'HR'}</span>${cursor(x, L.t2 * T, (L.c2 - L.t2) * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''} ${out ? 'bad' : 'good'}" style="animation-delay:${L.c2 * T}s">${e.d2 <= 0 ? 'Overpowered by the pitch' : e.d2 >= 100 ? (e.pos === 'C' ? 'Down the line' : inf ? 'Smoked through' : 'Gone, over the wall') : e.d2 < e.lo ? 'Drops in front of the fielder' : e.d2 > e.hi ? 'Beyond the fielder\'s range' : 'Within the fielder\'s range'}</div></div>`;
}
function buntBar(e, anim, T) {
  const L = timeline(e);
  const segs = seg(1, e.lo - 1, '#e2b84f', 'Safe') + seg(e.lo, e.hi, '#c4473f', `${esc(e.fname)} fields it`) + seg(e.hi + 1, 100, '#e2b84f', 'Safe');
  return `<div class="dbar"><div class="tk"><b id="tk1">${anim ? '--' : e.x}</b><small>Bunt · ${esc(posName(e.pos))}</small></div>
  <div class="strip">${segs}${cursor(e.x - 0.5, 0, L.c1 * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''} ${e.inside ? 'bad' : 'good'}" style="animation-delay:${L.c1 * T}s">${e.inside ? 'Within the fielder\'s range' : 'Outside the fielder\'s range'}</div></div>`;
}
function duelBox(e, anim, T) {
  const L = timeline(e);
  return `<div class="duel"><div class="dr"><span>${esc(e.runner)}<small>${e.labs ? esc(e.labs[0]) + ' +' : 'speed '}${e.att}</small></span><b class="die" id="tk1">${anim ? '--' : e.ra}</b><b class="tot${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${e.ra + e.att}</b></div>
  <div class="dr"><span>${esc(e.dfnName)}<small>${e.labs ? esc(e.labs[1]) : 'arm ' + e.dfn}</small></span><b class="die r" id="tk2">${anim ? '--' : e.rd}</b><b class="tot${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${e.rd + e.dfn}</b></div></div>`;
}
function panel(e, anim, T) {
  if (!e) return '<div class="dice"><p class="mute">Press Swing to start the at-bat.</p></div>';
  const L = timeline(e);
  let body = '', res = '', cls = '';
  if (e.k === 'pa' && !e.bunt) { body = bar1(e, anim, T) + bar2(e, anim, T); res = e.text; cls = e.dive ? '' : HITS.includes(e.res) ? 'good' : 'bad'; }
  else if (e.k === 'bunt') { body = buntBar(e, anim, T); res = e.inside ? (e.kind === 'drag' ? 'Fielded quickly, arm +30' : 'The fielder gets to it') : (e.kind === 'drag' ? 'Right in the gap! Race to first' : e.kind === 'sq' ? 'Squeeze works' : 'Sacrifice works'); cls = e.inside ? 'bad' : 'good'; }
  else if (e.k === 'duel') { body = `<div class="mute">${esc(e.what)}${e.extra ? ' · ' + esc(e.extra) : ''}</div>` + duelBox(e, anim, T); res = (e.ovr ? 'Overturned: ' : '') + (e.win ? 'Safe!' : 'Out!'); cls = e.win ? 'good' : 'bad'; }
  else return `<div class="dice"><p>${esc(e.text || '')}</p></div>`;
  const at = (e.k === 'pa' && e.r2 != null ? L.c2 + 0.4 : L.c1 + 0.3) * T;
  return `<div class="dice">${body}<div class="result ${cls}${anim ? ' fade' : ''}" style="animation-delay:${at}s">${esc(res)}</div></div>`;
}

/* ---------- 球場上的球 ---------- */
const H = [200, 318], B1 = [272, 250];
const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
function landing(e, FP) {
  const P = FP[e.pos]; if (!P) return null;
  switch (e.res) {
    case 'GO': return { to: P, ground: true, throwTo: B1, out: true };
    case 'FLY': return { to: e.d2 <= 49 ? lerp(H, P, 0.8) : P, out: true };
    case 'POP': return { to: e.pos === 'C' ? [238, 346] : e.pos === '1B' ? [322, 262] : e.pos === '3B' ? [78, 262] : lerp(H, P, 1.25), out: true };
    case '1B_IF': return { to: lerp(H, P, 0.7), ground: true, throwTo: B1, late: true };
    case '1B_OVER': return { to: lerp(H, P, 1.8), ground: true };
    case '1B_OF': return { to: lerp(H, P, 0.72) };
    case '2B_IF': return { to: lerp(H, P, 2.1), ground: true };
    case '2B_OF': return { to: lerp(H, P, 1.28) };
    case 'HR': return { to: lerp(H, P, 2.6), hr: true };
  }
  return null;
}
function ballSVG(e, anim, T, FP, n) {
  if (!e) return '';
  if (e.k === 'bunt') {
    const P = FP[e.pos], to = lerp(H, P, 0.6);
    if (!anim) return ring(to, e.inside);
    return moveBall(`M${H} L${to}`, 0.2 * T, 0.6 * T, false, n) + ring(to, e.inside, 0.8 * T);
  }
  if (e.k !== 'pa' || !e.pos) return '';
  const L = landing(e, FP); if (!L) return '';
  const lab = e.dive ? 'Dive?' : e.res === 'HR' ? 'Home run!' : L.out ? 'Out' : 'Hit';
  if (!anim) return ring(L.to, L.out) + label(L.to, lab, L.out);
  const tl = timeline(e), b = tl.ball * T, d = (L.ground ? 0.55 : tl.fly) * T;
  let path;
  if (L.ground) path = `M${H} L${L.to}`;
  else { const m = lerp(H, L.to, 0.5); path = `M${H} Q${m[0]},${m[1] - (L.hr ? 190 : 120)} ${L.to}`; }
  let out = moveBall(path, b, d, !L.ground, n, L.hr);
  let endT = b + d;
  if (L.throwTo) {
    const td = (L.late ? 0.5 : 0.35) * T;
    out += moveBall(`M${L.to} L${L.throwTo}`, endT, td, false, n + 't', false, true);
    endT += td;
  }
  return out + ring(L.throwTo && !L.late ? L.throwTo : L.to, L.out, endT) + label(L.to, lab, L.out, endT);
}
function moveBall(path, begin, dur, fly, id, hr, thrown) {
  return `<circle r="5" fill="${thrown ? '#f2d06b' : '#fff'}" stroke="#0b2a1b" stroke-width="1" opacity="0">
  <set attributeName="opacity" to="1" begin="${begin.toFixed(2)}s"/>
  ${hr || thrown ? `<set attributeName="opacity" to="0" begin="${(begin + dur).toFixed(2)}s"/>` : ''}
  <animateMotion dur="${dur.toFixed(2)}s" begin="${begin.toFixed(2)}s" fill="freeze" path="${path}"/>
  ${fly ? `<animate attributeName="r" values="4;10;5" dur="${dur.toFixed(2)}s" begin="${begin.toFixed(2)}s" fill="freeze"/>` : ''}</circle>`;
}
function ring(p, out, begin) {
  const c = out ? '#ef5350' : '#f2d06b';
  if (begin == null) return `<circle cx="${p[0]}" cy="${p[1]}" r="16" fill="none" stroke="${c}" stroke-width="3"/><circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#fff"/>`;
  return `<circle cx="${p[0]}" cy="${p[1]}" r="0" fill="none" stroke="${c}" stroke-width="3" opacity="0"><set attributeName="opacity" to="1" begin="${begin.toFixed(2)}s"/><animate attributeName="r" from="4" to="20" dur=".5s" begin="${begin.toFixed(2)}s" fill="freeze"/></circle>`;
}
function label(p, t, out, begin) {
  const y = Math.max(18, p[1] - 22), x = cl(p[0], 40, 360);
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="16" font-weight="900" fill="${out ? '#ff9a8f' : '#f2d06b'}" opacity="${begin == null ? 1 : 0}">${begin == null ? '' : `<set attributeName="opacity" to="1" begin="${begin.toFixed(2)}s"/>`}${esc(t)}</text>`;
}

/* ---------- 觀眾 ---------- */
let crowdTimer = null, crowdLevel = 0;
function crowdSVG(flip) {
  let s = '', seed = flip ? 7 : 3;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const shirts = ['#ef5350', '#f2d06b', '#3a78cf', '#fffdf6', '#e07a3b', '#7fdc9a'];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
    const x = 18 + i * 30 + (row % 2) * 14, y = 64 + row * 26, c = shirts[Math.floor(rnd() * shirts.length)];
    s += `<g class="fan" style="animation-delay:${(rnd() * 0.3).toFixed(2)}s"><path d="M${x - 11} ${y + 22} Q${x} ${y - 2} ${x + 11} ${y + 22} Z" fill="${c}"/><circle cx="${x}" cy="${y - 4}" r="7" fill="#e9c3a0"/><path class="arm" d="M${x - 9} ${y + 6} L${x - 15} ${y - 12} M${x + 9} ${y + 6} L${x + 15} ${y - 12}" stroke="${c}" stroke-width="4" stroke-linecap="round"/></g>`;
  }
  return `<svg viewBox="0 0 230 140" aria-hidden="true">${s}</svg><div class="shout"></div>`;
}
function ensureCrowd() {
  if (document.getElementById('crowdL')) return;
  document.body.insertAdjacentHTML('beforeend', `<div id="crowdL" class="crowd l">${crowdSVG(false)}</div><div id="crowdR" class="crowd r">${crowdSVG(true)}</div>`);
}
function cheer(text, level) {
  level = level || 1;
  if (crowdTimer && level < crowdLevel) return;
  ensureCrowd(); crowdLevel = level;
  for (const id of ['crowdL', 'crowdR']) {
    const el = document.getElementById(id); el.querySelector('.shout').textContent = text;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); el.classList.toggle('big', level >= 2);
  }
  clearTimeout(crowdTimer);
  crowdTimer = setTimeout(() => { for (const id of ['crowdL', 'crowdR']) document.getElementById(id).classList.remove('on'); crowdTimer = null; crowdLevel = 0; }, 1400 + level * 700);
  Snd.cheer(level);
}


/* ---------- 三振：主審動作 ---------- */
const POSES = [
  { k: 'bow', say: 'Strike three!', text: 'Bow and arrow K!' },
  { k: 'punch', say: 'You are out!', text: 'Punch out!' },
  { k: 'saw', say: 'Steee-rike three!', text: 'Chainsaw K!' },
  { k: 'point', say: 'Strike! Out!', text: 'Called out!' },
  { k: 'spin', say: 'Strike three! Grab some pine!', text: 'Spin-o-rama K!' }];
function umpSVG(k) {
  const arm = (cls, x) => `<g class="${cls}" style="transform-origin:${x}px 112px"><rect x="${x - 7}" y="108" width="14" height="58" rx="7" fill="#1d2a44"/><circle cx="${x}" cy="170" r="9" fill="#e9c3a0"/>${cls === 'armR' && (k === 'bow') ? '<g class="arrow"><rect x="' + (x - 46) + '" y="166" width="54" height="3" fill="#f2d06b"/><path d="M' + (x - 50) + ' 167.5 l8 -6 v12 z" fill="#fffdf6"/></g>' : ''}${cls === 'armL' && k === 'bow' ? '<path d="M' + (x - 2) + ' 140 Q' + (x + 30) + ' 170 ' + (x - 2) + ' 200" fill="none" stroke="#c66b3d" stroke-width="5" stroke-linecap="round"/>' : ''}${cls === 'armR' && k === 'saw' ? '<path d="M' + x + ' 178 q 10 30 -6 60" fill="none" stroke="#f3efe3" stroke-width="2" stroke-dasharray="4 3"/>' : ''}</g>`;
  return `<svg viewBox="0 0 240 280" class="ump ${k}" aria-hidden="true">
  <ellipse cx="120" cy="268" rx="70" ry="9" fill="#0008"/>
  <g class="body">
    <rect x="98" y="196" width="18" height="66" rx="8" fill="#6b7280"/><rect x="124" y="196" width="18" height="66" rx="8" fill="#6b7280"/>
    <rect x="92" y="258" width="26" height="10" rx="4" fill="#111"/><rect x="122" y="258" width="26" height="10" rx="4" fill="#111"/>
    <path d="M86 112 Q120 98 154 112 L150 204 L90 204 Z" fill="#1d2a44"/>
    <path d="M110 108 L120 124 L130 108" fill="none" stroke="#c4473f" stroke-width="4"/>
    <rect x="114" y="90" width="12" height="14" fill="#e9c3a0"/>
    <circle cx="120" cy="74" r="22" fill="#e9c3a0"/>
    <path d="M97 68 Q120 42 143 68 L146 70 L94 70 Z" fill="#111"/><rect x="92" y="66" width="56" height="6" rx="3" fill="#111"/>
    <g stroke="#333" stroke-width="2.5" fill="none"><rect x="104" y="70" width="32" height="24" rx="6"/><path d="M104 80 H136 M104 88 H136 M120 70 V94"/></g>
    <path class="mouth" d="M114 90 Q120 96 126 90" fill="#7a1f1f"/>
    ${arm('armL', 92)}${arm('armR', 148)}
  </g></svg>`;
}
let umpTimer = null;
function umpire(T, total) {
  let el = document.getElementById('umpire');
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="umpire" class="umpwrap"><div class="umpbox"></div><div class="umptext"></div></div>'); el = document.getElementById('umpire'); }
  const p = POSES[Math.floor(Math.random() * POSES.length)];
  el.querySelector('.umpbox').innerHTML = umpSVG(p.k);
  el.querySelector('.umptext').textContent = p.text;
  el.style.setProperty('--ut', (total * T).toFixed(2) + 's');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(umpTimer); umpTimer = setTimeout(() => el.classList.remove('on'), total * T * 1000);
  Snd.strike(p.k, p.say, T);
}


/* ---------- 全壘打：打者甩棒（左打用鏡像） ---------- */
const FLIPS = [{ k: 'flip', text: 'Bat flip!' }, { k: 'toss', text: 'Admiring it!' }, { k: 'raise', text: 'Bat spike!' }];
function batterSVG(k, lefty) {
  const arm = (cls, x) => `<g class="${cls}" style="transform-origin:${x}px 112px"><rect x="${x - 7}" y="108" width="14" height="56" rx="7" fill="#f3efe3"/><circle cx="${x}" cy="168" r="9" fill="#e9c3a0"/></g>`;
  const inner = `
  <ellipse cx="120" cy="268" rx="70" ry="9" fill="#0008"/>
  <g class="body">
    <rect x="98" y="196" width="18" height="66" rx="8" fill="#fffdf6"/><rect x="124" y="196" width="18" height="66" rx="8" fill="#fffdf6"/>
    <rect x="98" y="238" width="18" height="24" rx="6" fill="#c4473f"/><rect x="124" y="238" width="18" height="24" rx="6" fill="#c4473f"/>
    <rect x="92" y="258" width="26" height="10" rx="4" fill="#111"/><rect x="122" y="258" width="26" height="10" rx="4" fill="#111"/>
    <path d="M86 112 Q120 98 154 112 L150 204 L90 204 Z" fill="#f3efe3"/>
    <path d="M120 112 V200" stroke="#c4473f" stroke-width="3"/>
    <rect x="88" y="194" width="64" height="8" rx="3" fill="#1d2a44"/>
    <rect x="114" y="90" width="12" height="14" fill="#e9c3a0"/>
    <circle cx="120" cy="76" r="22" fill="#e9c3a0"/>
    <path d="M96 76 Q96 48 120 48 Q146 48 146 74 L158 78 L146 82 L96 82 Z" fill="#1d2a44"/>
    <path d="M110 92 Q120 100 130 92" fill="#7a1f1f"/>
    <circle cx="112" cy="82" r="2.5" fill="#222"/><circle cx="128" cy="82" r="2.5" fill="#222"/>
    ${arm('armL', 96)}${arm('armR', 144)}
  </g>
  <g class="bat" style="transform-origin:80px 52px"><path d="M80 52 L86 48 L170 14 L174 22 L90 58 Z" fill="#c98a4b" stroke="#8a5a2b" stroke-width="2"/><circle cx="82" cy="54" r="5" fill="#8a5a2b"/></g>`;
  return `<svg viewBox="0 0 240 280" class="hitter ${k}" aria-hidden="true">${lefty ? `<g transform="translate(240 0) scale(-1 1)">${inner}</g>` : inner}</svg>`;
}
/* 雙殺：二壘補位的野手跳起來躲過滑壘跑者，空中轉傳一壘 */
function dpSVG() {
  const man = (cls, jersey, pants) => `
    <rect x="-9" y="-58" width="18" height="34" rx="8" fill="${jersey}"/>
    <circle cx="0" cy="-70" r="11" fill="#e9c3a0"/><path d="M-12 -72 Q-12 -84 0 -84 Q13 -84 13 -73 L19 -71 L12 -68 L-12 -68 Z" fill="#1d2a44"/>`;
  return `<svg viewBox="0 0 340 250" class="dp" aria-hidden="true">
  <defs><radialGradient id="dpd" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#c79a63"/><stop offset="1" stop-color="#c79a6300"/></radialGradient></defs>
  <ellipse cx="170" cy="218" rx="165" ry="26" fill="#b07c48"/>
  <rect x="152" y="205" width="36" height="14" rx="3" fill="#fffdf6" stroke="#ddd"/>
  <g class="dust"><ellipse cx="150" cy="212" rx="40" ry="14" fill="url(#dpd)"/><circle cx="120" cy="205" r="12" fill="#d4ad7a" opacity=".7"/><circle cx="135" cy="198" r="9" fill="#d4ad7a" opacity=".6"/></g>
  <g class="runner">
    <g transform="translate(110 200) rotate(-12)">
      <rect x="-48" y="-12" width="54" height="22" rx="10" fill="#c4473f"/>
      <rect x="2" y="-6" width="52" height="12" rx="6" fill="#fffdf6"/><rect x="48" y="-8" width="16" height="12" rx="4" fill="#111"/>
      <rect x="-8" y="4" width="40" height="11" rx="5" fill="#fffdf6" transform="rotate(25 -8 4)"/>
      <circle cx="-56" cy="-8" r="11" fill="#e9c3a0"/><path d="M-68 -10 Q-68 -22 -56 -22 Q-43 -22 -43 -11 L-37 -9 L-44 -6 L-68 -6 Z" fill="#1d2a44"/>
      <rect x="-60" y="-26" width="10" height="30" rx="5" fill="#c4473f" transform="rotate(-140 -55 -10)"/>
    </g>
  </g>
  <g class="fielder"><g transform="translate(176 196)">
    <g class="legs"><rect x="-10" y="-26" width="9" height="30" rx="4" fill="#fffdf6" transform="rotate(30 -6 -24)"/><rect x="2" y="-26" width="9" height="30" rx="4" fill="#fffdf6" transform="rotate(-40 6 -24)"/></g>
    ${man('', '#2f6fd0', '#fffdf6')}
    <g class="glove"><rect x="-26" y="-58" width="8" height="26" rx="4" fill="#2f6fd0" transform="rotate(50 -22 -56)"/><circle cx="-36" cy="-40" r="7" fill="#7a4a24"/></g>
    <g class="tarm"><rect x="6" y="-58" width="8" height="28" rx="4" fill="#2f6fd0"/><circle cx="10" cy="-28" r="5" fill="#e9c3a0"/></g>
  </g></g>
  <g class="dpball"><circle cx="190" cy="140" r="5" fill="#fff" stroke="#c4473f" stroke-width="1.2"/></g>
  </svg>`;
}
let dpTimer = null;
function dpAnim(e, T, total) {
  let el = document.getElementById('dpov');
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="dpov" class="umpwrap"><div class="umpbox dpbox"></div><div class="umptext"></div></div>'); el = document.getElementById('dpov'); }
  if (!el || !el.querySelector('.umpbox')) return;
  el.querySelector('.umpbox').innerHTML = dpSVG();
  el.querySelector('.umptext').textContent = `${e.chain || ''} double play!`;
  el.style.setProperty('--ut', (total * T).toFixed(2) + 's');
  el.style.setProperty('--dt', T.toFixed(2));
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(dpTimer); dpTimer = setTimeout(() => el.classList.remove('on'), total * T * 1000);
  setTimeout(() => Snd.slide(), 250 * T); setTimeout(() => Snd.mitt(), 650 * T); setTimeout(() => Snd.mitt(), 1250 * T);
}
let halfTimer = null;
function halfBanner(title, sub, color, secs) {
  let el = document.getElementById('halfov');
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="halfov"><div class="hb"><span class="hbt"></span><b class="hbs"></b></div></div>'); el = document.getElementById('halfov'); }
  if (!el || !el.querySelector('.hbt')) return;
  el.querySelector('.hbt').textContent = title; el.querySelector('.hbs').textContent = sub;
  el.style.setProperty('--hc', color); el.style.setProperty('--hs', secs + 's');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(halfTimer); halfTimer = setTimeout(() => el.classList.remove('on'), secs * 1000);
  try { Snd.whistle && Snd.whistle(); } catch (e) { }
}
let flipTimer = null;
function batFlip(e, T, total) {
  let el = document.getElementById('batflip');
  if (!el) { document.body.insertAdjacentHTML('beforeend', '<div id="batflip" class="umpwrap"><div class="umpbox"></div><div class="umptext"></div></div>'); el = document.getElementById('batflip'); }
  const p = FLIPS[Math.floor(Math.random() * FLIPS.length)];
  el.querySelector('.umpbox').innerHTML = batterSVG(p.k, e.bh === 'L');
  el.querySelector('.umptext').textContent = `${e.batter} ${p.text}`;
  el.style.setProperty('--ut', (total * T).toFixed(2) + 's');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(flipTimer); flipTimer = setTimeout(() => el.classList.remove('on'), total * T * 1000);
  Snd.batFlip(p.k, T);
}

/* ---------- 音效（全部即時合成） ---------- */
const Snd = {
  on: true, ctx: null,
  unlock() {
    if (!this.on) return;
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.ctx = null; }
  },
  ok() { return this.on && this.ctx && this.ctx.state === 'running'; },
  noise(dur) {
    const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; return s;
  },
  env(g, t, a, peak, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel); },
  tick() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = 900 + Math.random() * 500; this.env(g, t, 0.002, 0.03, 0.025); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.04);
  },
  crack() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, n = this.noise(0.12), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8; this.env(g, t, 0.003, 0.9, 0.09);
    n.connect(f).connect(g).connect(c.destination); n.start(t);
    const o = c.createOscillator(), g2 = c.createGain(); o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(200, t + 0.05);
    this.env(g2, t, 0.002, 0.4, 0.05); o.connect(g2).connect(c.destination); o.start(t); o.stop(t + 0.08);
  },
  whistle() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime;
    [0, 0.16].forEach((d, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = i ? 880 : 660;
      this.env(g, t + d, 0.01, 0.12, 0.14); o.connect(g).connect(c.destination); o.start(t + d); o.stop(t + d + 0.18); });
  },
  slide() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, n = this.noise(0.45), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4); this.env(g, t, 0.02, 0.35, 0.4);
    n.connect(f).connect(g).connect(c.destination); n.start(t);
  },
  mitt() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    this.env(g, t, 0.004, 0.5, 0.14); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.2);
  },
  cheer(level) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, dur = 1.2 + level * 0.8;
    for (const fr of [700, 1400, 2600]) {
      const n = this.noise(dur), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = 0.6;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 * level / (fr / 700), t + 0.25);
      g.gain.setValueAtTime(0.12 * level / (fr / 700), t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lfo.frequency.value = 5 + Math.random() * 4; lg.gain.value = 0.04; lfo.connect(lg).connect(g.gain);
      n.connect(f).connect(g).connect(c.destination); n.start(t); lfo.start(t); lfo.stop(t + dur);
    }
    if (level >= 2) this.fanfare();
  },
  strike(k, say, T) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime;
    // 手套「啪」
    this.mitt();
    // 主審吼聲：鋸齒波經過移動的共振峰
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t + 0.15); o.frequency.linearRampToValueAtTime(210, t + 0.35); o.frequency.linearRampToValueAtTime(120, t + 0.9);
    v.frequency.value = 6; vg.gain.value = 6; v.connect(vg).connect(o.frequency);
    f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(500, t + 0.15); f.frequency.linearRampToValueAtTime(1400, t + 0.4); f.frequency.linearRampToValueAtTime(800, t + 0.9);
    g.gain.setValueAtTime(0.0001, t + 0.15); g.gain.exponentialRampToValueAtTime(0.35, t + 0.22); g.gain.setValueAtTime(0.35, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(f).connect(g).connect(c.destination); o.start(t + 0.15); v.start(t + 0.15); o.stop(t + 1.05); v.stop(t + 1.05);
    if (k === 'bow') {   // 弓弦「嗡」＋箭「咻」
      const s = c.createOscillator(), sg = c.createGain(); s.type = 'triangle'; s.frequency.setValueAtTime(330, t + 0.9 * T); s.frequency.exponentialRampToValueAtTime(160, t + 1.2 * T);
      this.env(sg, t + 0.9 * T, 0.005, 0.35, 0.35); s.connect(sg).connect(c.destination); s.start(t + 0.9 * T); s.stop(t + 1.4 * T);
      const n = this.noise(0.4), nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'bandpass'; nf.frequency.setValueAtTime(3000, t + 0.95 * T); nf.frequency.exponentialRampToValueAtTime(600, t + 1.3 * T);
      this.env(ng, t + 0.95 * T, 0.02, 0.25, 0.3); n.connect(nf).connect(ng).connect(c.destination); n.start(t + 0.95 * T);
    } else if (k === 'saw') {   // 電鋸「嗡嗡」
      const s = c.createOscillator(), sf = c.createBiquadFilter(), sg = c.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(60, t + 0.5 * T);
      s.frequency.linearRampToValueAtTime(110, t + 1.4 * T); sf.type = 'lowpass'; sf.frequency.value = 900;
      sg.gain.setValueAtTime(0.0001, t + 0.5 * T); sg.gain.exponentialRampToValueAtTime(0.15, t + 0.6 * T); sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 * T);
      s.connect(sf).connect(sg).connect(c.destination); s.start(t + 0.5 * T); s.stop(t + 1.7 * T);
    } else {   // 揮拳「咻」
      const n = this.noise(0.25), nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'highpass'; nf.frequency.value = 1500;
      this.env(ng, t + 0.55 * T, 0.03, 0.2, 0.18); n.connect(nf).connect(ng).connect(c.destination); n.start(t + 0.55 * T);
    }
    try {   // 瀏覽器支援時，主審真的開口喊
      if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(say); u.lang = 'en-US'; u.rate = 1.05; u.pitch = 0.7; u.volume = 0.9;
        setTimeout(() => window.speechSynthesis.speak(u), 250);
      }
    } catch (e) { }
  },
  batFlip(k, T) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime;
    const n = this.noise(0.35), nf = c.createBiquadFilter(), ng = c.createGain();   // 甩棒破風
    nf.type = 'bandpass'; nf.frequency.setValueAtTime(800, t + 0.3 * T); nf.frequency.exponentialRampToValueAtTime(2500, t + 0.6 * T);
    this.env(ng, t + 0.3 * T, 0.05, 0.18, 0.25); n.connect(nf).connect(ng).connect(c.destination); n.start(t + 0.3 * T);
    const land = (k === 'raise' ? 1.0 : 1.35) * T;   // 球棒落地「喀、喀喀」
    [0, 0.16, 0.27, 0.34].forEach((d, i) => {
      const b = this.noise(0.05), bf = c.createBiquadFilter(), bg = c.createGain(); bf.type = 'bandpass'; bf.frequency.value = 1300 - i * 120; bf.Q.value = 4;
      this.env(bg, t + land + d * T, 0.002, 0.5 / (i + 1), 0.05); b.connect(bf).connect(bg).connect(c.destination); b.start(t + land + d * T);
    });
  },
  fanfare() {
    const c = this.ctx, t0 = c.currentTime + 0.15;
    [[392, 0], [523, 0.16], [659, 0.32], [784, 0.48], [659, 0.7], [784, 0.86]].forEach(([fr, dt], i) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = fr;
      const t = t0 + dt; this.env(g, t, 0.01, 0.22, i === 5 ? 0.6 : 0.14); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.8);
    });
  }
};

/* ---------- 啟動一個事件的動畫：跑數字、排程音效與歡呼 ---------- */
let timers = [];
function stop() { timers.forEach(clearTimeout); timers.forEach(clearInterval); timers = []; }
function ticker(id, final, start, dur) {
  timers.push(setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    let k = 0;
    const iv = setInterval(() => { const e2 = document.getElementById(id); if (!e2) return clearInterval(iv); e2.textContent = 1 + Math.floor(Math.random() * 100); if (++k % 3 === 0) Snd.tick(); }, 55);
    timers.push(iv);
    timers.push(setTimeout(() => { clearInterval(iv); const e2 = document.getElementById(id); if (e2) e2.textContent = final; }, dur * 1000));
  }, start * 1000));
}
function play(e, T) {
  stop();
  const L = timeline(e), at = (s, f) => timers.push(setTimeout(f, s * T * 1000));
  if (e.k === 'pa' && !e.bunt) {
    ticker('tk1', e.d1, L.t1 * T, (L.c1 - L.t1 - 0.15) * T);
    if (e.r2 != null) ticker('tk2', e.d2, L.t2 * T, (L.c2 - L.t2 - 0.15) * T);
    if (e.res === 'K') at(L.c1, () => umpire(T, UMP));
    if (e.r2 != null) {
      at(L.ball, () => Snd.crack());
      const flyEnd = L.ball + (['GO', '1B_IF', '1B_OVER', '2B_IF'].includes(e.res) ? 0.55 : L.fly);
      if (['GO', 'FLY', 'POP'].includes(e.res)) at(flyEnd + (e.res === 'GO' ? L.thr : 0), () => Snd.mitt());
      if (e.res === 'HR') { at(flyEnd - 0.2, () => cheer('Home run!', 3)); at(flyEnd + 0.3, () => batFlip(e, T, FLIP)); }
      else if (e.dive) { }
      else if (e.res === '2B_OF' || e.res === '2B_IF') at(flyEnd, () => cheer('Double!', 1));
      else if (e.res.startsWith('1B')) at(flyEnd, () => cheer('Base hit!', 1));
    }
  } else if (e.k === 'bunt') {
    ticker('tk1', e.x, 0, (L.c1 - 0.15) * T); at(0.2, () => Snd.crack());
  } else if (e.k === 'duel') {
    ticker('tk1', e.ra, 0, (L.c1 - 0.15) * T); ticker('tk2', e.rd, 0, (L.c1 - 0.15) * T);
    at(L.c1, () => e.win ? Snd.tick() : Snd.mitt());
  } else if (e.k === 'run') cheer('Run scores!', 1);
  else if (e.k === 'hl' && e.what === 'dp') { cheer('Double play!', 1); dpAnim(e, T, DPT); }
  return Math.round(L.end * T * 1000);
}

root.YQA = { panel, ballSVG, play, stop, cheer, umpire, batFlip, dpAnim, halfBanner, Snd, timeline };
})(window);
