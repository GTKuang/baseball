/* 野球司令 動畫與音效 */
(function (root) {
'use strict';
const capLab = c => c > 0 ? `（能力差封頂 −${c}）` : c < 0 ? `（能力差封頂 +${-c}）` : '';   // 投打能力差超過 ±25 的部分（2026/12/15）
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const SHORT = { C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '游', LF: '左', CF: '中', RF: '右' };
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
  let segs = seg(1, tb.K[1], COL.K, '三振');
  for (const p of POS) if (tb[p]) segs += seg(tb[p][0], tb[p][1], COL[p], SHORT[p]);
  segs += seg(tb.BB[0], 100, COL.BB, '四壞');
  const oz = e.d1 > 100 && tb[e.zone] ? tb[e.zone] : null;   // 超過 100：游標停在隨機抽到的外野區
  const x = e.d1 <= 0 ? 0 : oz ? (oz[0] + oz[1]) / 2 - 0.5 : e.d1 > 100 ? 100 : e.d1 - 0.5;
  const zone = e.d1 <= 0 ? '≤ 0：三振' : e.zone === 'K' ? '三振區' : e.zone === 'BB' ? '四壞區' : e.over100 ? `超過 100 → 隨機飛向${esc(posName(e.zone))}，第二顆 +${e.over100}` : `${esc(posName(e.zone))}區`;
  return `<div class="dbar"><div class="tk"><b id="tk1">${anim ? '--' : e.d1}</b><small>${e.flat ? `骰 ${e.r1} +5（野手投球：平骰，打者 +5）` : `骰 ${e.r1} −控 ${e.ctl} +技 ${e.sk}${e.power ? '（強振 −15）' : e.grind ? '（干擾 −10）' : e.hnr ? '（打帶跑 −2）' : ''}${e.focus ? '（專注 +2）' : ''}${e.eco ? '（省力 −2）' : ''}${e.hurt ? '（帶傷）' : ''}${e.phurt ? '（投手帶傷）' : ''}${e.cold ? '（投手還沒熱開 −5）' : ''}${capLab(e.cap1)}${e.sh ? `・落點表${e.sh > 0 ? '左' : '右'}移 ${Math.abs(e.sh)} 格` : ''}${e.floor ? `・保底${e.floor === 'K' ? '三振' : e.floor === 'BB' ? '四壞' : '觸身球'}` : ''}`}</small></div>
  <div class="strip">${segs}${e.d1 > 100 ? '<span class="ovr">→</span>' : ''}${cursor(x, L.t1 * T, (L.c1 - L.t1) * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${zone}</div></div>`;
}
function posName(p) { return { C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外野', CF: '中外野', RF: '右外野' }[p] || p; }

/* ---------- 第二顆骰：守備範圍條 ---------- */
function bar2(e, anim, T) {
  if (e.r2 == null) return '';
  const L = timeline(e), inf = !!INF[e.pos];
  let segs = seg(1, e.lo - 1, '#e2b84f', inf ? '內野安打' : '鳥飛安打', 'dk');
  segs += seg(e.lo, e.hi, '#c4473f', `${esc(e.fname)} 接得到`);
  segs += seg(e.hi + 1, 99, '#e07a3b', e.pos === 'C' ? '沿邊線滾出' : inf ? '穿越內野' : '飛過頭頂');
  segs += seg(100, 100, '#f2d06b', '');
  const x = cl(e.d2, 0, 100) - (e.d2 >= 1 && e.d2 <= 100 ? 0.5 : 0);
  const out = ['GO', 'FLY', 'POP'].includes(e.res);
  return `<div class="dbar"><div class="tk"><b id="tk2">${anim ? '--' : e.d2}</b><small>${e.nat ? '骰到 100！不扣球威' : e.flat ? `骰 ${e.r2} +5（野手投球：平骰，打者 +5）` : `骰 ${e.r2} −威 ${e.vel} +力 ${e.pw}${capLab(e.cap2)}`}${e.power ? '（強振 +12）' : e.grind ? '（干擾 −10）' : e.hnr ? '（打帶跑 −4）' : ''}${e.focus ? '（專注 +2）' : ''}${e.eco ? '（省力 −6）' : ''}${e.hurt ? '（帶傷）' : ''}${e.phurt ? '（投手帶傷）' : ''}${e.cold ? '（投手還沒熱開 −5）' : ''}${e.extra ? ' +' + e.extra : ''}</small></div>
  <div class="strip">${segs}<span class="hr100">${e.pos === 'C' ? '一安' : inf ? '二安' : 'HR'}</span>${cursor(x, L.t2 * T, (L.c2 - L.t2) * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''} ${out ? 'bad' : 'good'}" style="animation-delay:${L.c2 * T}s">${e.nat ? (e.pos === 'C' ? '骰到 100：沿邊線滾出的一壘安打' : inf ? '骰到 100：強勁穿越的二壘安打' : '骰到 100：飛出全壘打牆') : e.d2 <= 0 ? '被球威壓制' : e.d2 >= 100 ? (e.pos === 'C' ? '沿邊線滾出' : inf ? '強勁穿越' : '飛出全壘打牆') : e.d2 < e.lo ? '落在守備範圍前方' : e.d2 > e.hi ? '超過守備範圍' : '在守備範圍內'}</div>${e.ev != null ? `<div class="zl${anim ? ' fade' : ''} ${e.err ? 'good' : 'bad'}" style="animation-delay:${(L.c2 + 0.3) * T}s">失誤骰 ${e.er1} ≤ 失誤值 ${e.ev}：${esc(e.efn || '')} 失誤${e.scoop ? `・一壘手救球骰 ${e.scoop.roll}（範圍 ${e.scoop.lo}–${e.scoop.hi}）${e.scoop.ok ? '救起來，出局！' : '沒救到'}` : ''}</div>` : ''}</div>`;
}
function buntBar(e, anim, T) {
  const L = timeline(e);
  const segs = seg(1, e.lo - 1, '#e2b84f', '成功') + seg(e.lo, e.hi, '#c4473f', `${esc(e.fname)} 處理`) + seg(e.hi + 1, 100, '#e2b84f', '成功');
  return `<div class="dbar"><div class="tk"><b id="tk1">${anim ? '--' : e.x}</b><small>觸擊・${esc(posName(e.pos))}</small></div>
  <div class="strip">${segs}${cursor(e.x - 0.5, 0, L.c1 * T, anim)}</div>
  <div class="zl${anim ? ' fade' : ''} ${e.inside ? 'bad' : 'good'}" style="animation-delay:${L.c1 * T}s">${e.inside ? '在守備範圍內' : '在守備範圍外'}</div></div>`;
}
function duelBox(e, anim, T) {
  const L = timeline(e);
  return `<div class="duel"><div class="dr"><span>${esc(e.runner)}<small>${e.labs ? esc(e.labs[0]) + ' +' : '跑速 '}${e.att}</small></span><b class="die" id="tk1">${anim ? '--' : e.ra}</b><b class="tot${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${e.ra + e.att}</b></div>
  <div class="dr"><span>${esc(e.dfnName)}<small>${e.labs ? esc(e.labs[1]) : '肩膀 ' + e.dfn}</small></span><b class="die r" id="tk2">${anim ? '--' : e.rd}</b><b class="tot${anim ? ' fade' : ''}" style="animation-delay:${L.c1 * T}s">${e.rd + e.dfn}</b></div></div>`;
}
function panel(e, anim, T) {
  if (!e) return '<div class="dice"><p class="mute">按下「打擊」開始這個打席。</p></div>';
  const L = timeline(e);
  let body = '', res = '', cls = '';
  if (e.k === 'pa' && !e.bunt) { body = bar1(e, anim, T) + bar2(e, anim, T); res = e.text; cls = e.dive ? '' : HITS.includes(e.res) || e.err ? 'good' : 'bad'; }
  else if (e.k === 'bunt') { body = buntBar(e, anim, T); res = e.inside ? (e.kind === 'drag' ? '很快接到球，肩膀 +30' : '守備員處理到球') : (e.kind === 'drag' ? '點到空檔！拼一壘' : e.kind === 'sq' ? '強迫取分成功' : '犧牲觸擊成功'); cls = e.inside ? 'bad' : 'good'; }
  else if (e.k === 'duel') { body = `<div class="mute">${esc(e.what)}${e.extra ? '・' + esc(e.extra) : ''}</div>` + duelBox(e, anim, T); res = (e.ovr ? '改判' : '') + (e.win ? '安全！' : '出局！'); cls = e.win ? 'good' : 'bad'; }
  else return `<div class="dice"><p>${esc(e.text || '')}</p></div>`;
  const at = (e.k === 'pa' && e.r2 != null ? L.c2 + 0.4 : L.c1 + 0.3) * T;
  return `<div class="dice">${body}<div class="result ${cls}${anim ? ' fade' : ''}" style="animation-delay:${at}s">${esc(res)}</div></div>`;
}

/* ---------- 球場上的球 ---------- */
const H = [200, 318], B1 = [272, 250];
const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
function landing(e, FP) {
  const P = FP[e.pos]; if (!P) return null;
  if (e.err) { const L0 = landing(Object.assign({}, e, { err: null, res: e.base }), FP); if (L0) { L0.out = false; if (e.err === 'T') L0.throwTo = [B1[0] + 40, B1[1] + 25]; } return L0; }   // 失誤：照原本的出局路線，標成上壘；傳球失誤球飛過一壘
  switch (e.res) {
    case 'GO': return { to: P, ground: true, throwTo: B1, out: true };
    case 'FLY': return { to: e.d2 <= 49 ? lerp(H, P, 0.8) : P, out: true };
    case 'POP': return { to: e.pos === 'C' ? [238, 346] : e.pos === '1B' ? [322, 262] : e.pos === '3B' ? [78, 262] : lerp(H, P, 1.25), out: true };
    case '1B_IF': return { to: lerp(H, P, 0.7), ground: true, throwTo: B1, late: true };
    case '1B_OVER': {   // 穿過內野的一壘安打：停在那個方向的外野手前面（二壘安打才會滾到牆邊）
      if (e.pos === 'C') return { to: lerp(H, P, 1.8), ground: true };
      const ang = q => Math.atan2(q[0] - H[0], H[1] - q[1]), a0 = ang(P);
      const of = ['LF', 'CF', 'RF'].map(k => FP[k]).filter(Boolean).sort((x, y) => Math.abs(ang(x) - a0) - Math.abs(ang(y) - a0))[0];
      if (!of) return { to: lerp(H, P, 1.5), ground: true };
      const d = Math.hypot(of[0] - H[0], of[1] - H[1]) * 0.8;   // 外野手前方：本壘到外野手距離的八成，方向沿著原本打向的內野手
      return { to: [H[0] + Math.sin(a0) * d, H[1] - Math.cos(a0) * d], ground: true }; }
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
  const lab = e.dive ? '撲接？' : e.err ? '失誤！' : e.res === 'HR' ? '全壘打！' : L.out ? '出局' : '安打';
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
function cheer(text, level, sfx) {
  level = level || 1;
  if (crowdTimer && level < crowdLevel) return;
  ensureCrowd(); crowdLevel = level;
  for (const id of ['crowdL', 'crowdR']) {
    const el = document.getElementById(id); el.querySelector('.shout').textContent = text;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); el.classList.toggle('big', level >= 2);
  }
  clearTimeout(crowdTimer);
  crowdTimer = setTimeout(() => { for (const id of ['crowdL', 'crowdR']) document.getElementById(id).classList.remove('on'); crowdTimer = null; crowdLevel = 0; }, 1400 + level * 700);
  if (!(sfx && Snd.sample(sfx, 0.85))) Snd.cheer(level);
}


/* ---------- 三振：主審動作 ---------- */
const POSES = [
  { k: 'bow', say: 'Strike three!', text: '拉弓三振！' },
  { k: 'punch', say: 'You are out!', text: '三振出局！' },
  { k: 'saw', say: 'Steee-rike three!', text: '電鋸三振！' },
  { k: 'point', say: 'Strike! Out!', text: '指名三振！' },
  { k: 'spin', say: 'Strike three! Grab some pine!', text: '旋轉三振！' }];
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
const FLIPS = [{ k: 'flip', text: '帥氣甩棒！' }, { k: 'toss', text: '目送全壘打！' }, { k: 'raise', text: '霸氣丟棒！' }];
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
  el.querySelector('.umptext').textContent = `${e.chain || ''} 雙殺！`;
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
/* 救護車：受傷時從左邊開進來、停一下、再開出去，紅藍燈閃爍＋警笛 */
let ambTimer = null;
function ambSVG() {
  return `<svg viewBox="0 0 220 110" class="ambcar" aria-hidden="true">
  <rect x="8" y="30" width="140" height="58" rx="8" fill="#f7f7f2" stroke="#c9c9c0" stroke-width="2"/>
  <path d="M148 46 h34 l26 22 v20 h-60 z" fill="#f7f7f2" stroke="#c9c9c0" stroke-width="2"/>
  <path d="M154 51 h24 l18 16 h-42 z" fill="#9fd3f0" stroke="#7ab" stroke-width="1.5"/>
  <rect x="8" y="64" width="200" height="8" fill="#d8262f"/>
  <rect x="56" y="38" width="14" height="38" fill="#d8262f"/><rect x="44" y="50" width="38" height="14" fill="#d8262f"/>
  <rect x="100" y="40" width="34" height="20" rx="3" fill="#9fd3f0" stroke="#7ab" stroke-width="1.5"/>
  <rect x="200" y="74" width="10" height="8" rx="2" fill="#ffe07a"/>
  <rect class="ambl r" x="30" y="20" width="22" height="11" rx="4" fill="#ff3b3b"/><rect class="ambl b" x="56" y="20" width="22" height="11" rx="4" fill="#3b7bff"/>
  <circle cx="44" cy="90" r="14" fill="#2b2b2b"/><circle cx="44" cy="90" r="6" fill="#999"/>
  <circle cx="172" cy="90" r="14" fill="#2b2b2b"/><circle cx="172" cy="90" r="6" fill="#999"/>
</svg>`;
}
function ambulance(title, sub, secs) {
  let el = document.getElementById('ambov');
  if (!el) { document.body.insertAdjacentHTML('beforeend', `<div id="ambov"><div class="ambtx"><b class="ambt"></b><span class="ambs"></span></div><div class="ambroad">${ambSVG()}</div></div>`); el = document.getElementById('ambov'); }
  if (!el || !el.querySelector('.ambt')) return;
  el.querySelector('.ambt').textContent = '🚑 ' + title; el.querySelector('.ambs').textContent = sub || '';
  el.style.setProperty('--as', secs + 's');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(ambTimer); ambTimer = setTimeout(() => el.classList.remove('on'), secs * 1000);
  try { Snd.siren && Snd.siren(secs); } catch (e) { }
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
const ORGAN = !!(typeof window !== 'undefined' && window.YQ_LEAGUE && window.YQ_LEAGUE.organ);
const SFX_NAMES = ['bat_hit1', 'bat_hit2', 'bat_hit3', 'bat_hit4', 'bat_out1', 'bat_out2', 'catch', 'single_cheer', 'ump_k', 'ump_bb', 'ump_out', 'ump_safe'];
const Snd = {
  on: true, bgOn: true, ctx: null, dst: null, rev: null, nb: null, bg: null, beat: null, heatV: 0.3,
  unlock() {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
        this.dst = c.createGain(); this.dst.gain.value = 0.8; this.dst.connect(comp);
        // 球場回音：用衰減的雜訊做殘響
        const n = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, n, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.8); }
        const conv = c.createConvolver(); conv.buffer = ir; this.rev = c.createGain(); this.rev.connect(conv); conv.connect(this.dst);
        // 粉紅雜訊（比白雜訊自然），重複使用
        const m = c.sampleRate * 3; this.nb = c.createBuffer(1, m, c.sampleRate); const d = this.nb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < m; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .2; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.loadSfx();
    } catch (e) { this.ctx = null; }
  },
  ok() { return this.on && this.ctx && this.ctx.state === 'running'; },
  /* 真實錄音音效（2026/12/15 使用者提供，放在 sfx/）：載入成功就用錄音，沒載到（MLB 版、離線第一次）就用原本的合成音 */
  sfx: {}, sfxLoading: false,
  loadSfx() {
    if (this.sfxLoading || !this.ctx || typeof fetch !== 'function') return; this.sfxLoading = true;
    const c = this.ctx;
    for (const n of SFX_NAMES) fetch('sfx/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : null).then(b => b && new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(buf => { if (buf) this.sfx[n] = buf; }).catch(() => { });
  },
  has(n) { return !!this.sfx[n]; },
  pick(pre, k) { const a = []; for (let i = 1; i <= k; i++) if (this.sfx[pre + i]) a.push(pre + i); return a.length ? a[Math.floor(Math.random() * a.length)] : null; },
  sample(n, vol, delay) {   // 播放錄音；回傳 true＝有播
    if (!this.ok() || !n || !this.sfx[n]) return false;
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = this.sfx[n]; g.gain.value = vol == null ? 1 : vol;
    src.connect(g); g.connect(this.dst); src.start(c.currentTime + (delay || 0)); return true;
  },
  noise(dur) {
    const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; return s;
  },
  pink(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.nb; s.loop = true; s.start(t, Math.random() * 2); s.stop(t + dur + 0.05); return s; },
  out(node, rev, pan) {
    const c = this.ctx; let n = node;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; }
    n.connect(this.dst); if (rev) { const g = c.createGain(); g.gain.value = rev; n.connect(g); g.connect(this.rev); }
  },
  genv(t, a, peak, d) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; },
  filt(type, f, q) { const x = this.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q == null ? 1 : q; return x; },
  env(g, t, a, peak, rel) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel); },

  /* ---- 基本音色 ---- */
  drumAt(t, amp, pan) {
    if (ORGAN) return;   // MLB 球場沒有應援大鼓
    const c = this.ctx, o = c.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    const g = this.genv(t, 0.004, amp, 0.42); o.connect(g); this.out(g, 0.25, pan); o.start(t); o.stop(t + 0.5);
    const n = this.pink(t, 0.08), f = this.filt('lowpass', 380), g2 = this.genv(t, 0.002, amp * 0.5, 0.06); n.connect(f); f.connect(g2); this.out(g2, 0.2, pan);
  },
  sticksAt(t, amp, people) {   // 加油棒：很多人一起敲，時間有些微誤差
    if (ORGAN) return this.clapAt(t, amp * 0.8, people);   // MLB 版：拍手取代加油棒
    for (let i = 0; i < people; i++) {
      const tt = t + Math.random() * 0.025, n = this.pink(tt, 0.09), f = this.filt('bandpass', 900 + Math.random() * 900, 2.5), g = this.genv(tt, 0.002, amp * (0.6 + Math.random() * 0.5), 0.07);
      n.connect(f); f.connect(g); this.out(g, 0.35, (Math.random() - 0.5) * 1.4);
    }
  },
  voicesAt(t, dur, o) {   // 人群喊聲：一群鋸齒波經過母音共振峰
    const c = this.ctx, VOW = { a: [800, 1200, 2500], o: [480, 820, 2400], e: [450, 1900, 2600] };
    const n = o.n || 22, f0 = o.f0 || 230, slide = o.slide || 1, lvl = o.lvl || 0.5, att = o.att || 0.25, fm = VOW[o.v || 'a'];
    const bus = c.createGain(); bus.gain.value = lvl / Math.sqrt(n) * 0.9;
    fm.forEach((F, i) => { const f = this.filt('bandpass', F, F / 90), g = c.createGain(); g.gain.value = [1, 0.6, 0.15][i] * 6; bus.connect(f); f.connect(g); this.out(g, 0.45); });
    for (let i = 0; i < n; i++) {
      const tt = t + Math.random() * 0.18, low = Math.random() < 0.55, fr = f0 * (low ? 0.7 + Math.random() * 0.25 : 1.15 + Math.random() * 0.35);
      const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(fr, tt); s.frequency.linearRampToValueAtTime(fr * slide, tt + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.8 + Math.random() * 0.4, tt + att); g.gain.setValueAtTime(0.8, tt + Math.max(att, dur * 0.45)); g.gain.linearRampToValueAtTime(0, tt + dur);
      s.connect(g); g.connect(bus); s.start(tt); s.stop(tt + dur + 0.05);
    }
    const nz = this.pink(t, dur), nf = this.filt('bandpass', 1100, 0.6), ng = c.createGain();
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(lvl * 0.5, t + att); ng.gain.linearRampToValueAtTime(0, t + dur);
    nz.connect(nf); nf.connect(ng); this.out(ng, 0.5);
  },
  /* MLB 版：球場管風琴（多個泛音的正弦波＋輕微顫音）、觀眾拍手 */
  organAt(t, notes) {
    const c = this.ctx; let tt = t;
    notes.forEach(([m, d, acc]) => {
      const fr = 440 * Math.pow(2, (m - 69) / 12), g = c.createGain(), pk = acc ? 0.2 : 0.15;
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(pk, tt + 0.012); g.gain.setValueAtTime(pk, tt + d * 0.85); g.gain.linearRampToValueAtTime(0, tt + d * 0.98);
      this.out(g, 0.55);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 6.2; lg.gain.value = fr * 0.004; lfo.connect(lg); lfo.start(tt); lfo.stop(tt + d);
      [[1, 1], [2, 0.6], [3, 0.35], [4, 0.25], [6, 0.12], [8, 0.08]].forEach(([h, a]) => {
        const o = c.createOscillator(), og = c.createGain(); o.frequency.value = fr * h; og.gain.value = a / 2.4; lg.connect(o.frequency);
        o.connect(og); og.connect(g); o.start(tt); o.stop(tt + d);
      });
      tt += d;
    });
    return tt;
  },
  clapAt(t, amp, people) {   // 觀眾一起拍手
    for (let i = 0; i < people; i++) {
      const tt = t + Math.random() * 0.03, n = this.pink(tt, 0.06), f = this.filt('bandpass', 1400 + Math.random() * 1200, 1.2), g = this.genv(tt, 0.002, amp * (0.6 + Math.random() * 0.5), 0.045);
      n.connect(f); f.connect(g); this.out(g, 0.4, (Math.random() - 0.5) * 1.6);
    }
  },
  hornAt(t, notes) {   // 應援喇叭（自編旋律）；MLB 版改成管風琴
    if (ORGAN) return this.organAt(t, notes);
    const c = this.ctx; let tt = t;
    notes.forEach(([m, d, acc]) => {
      const fr = 440 * Math.pow(2, (m - 69) / 12), lp = this.filt('lowpass', 700, 2);
      lp.frequency.setValueAtTime(700, tt); lp.frequency.linearRampToValueAtTime(3200, tt + 0.04); lp.frequency.linearRampToValueAtTime(2000, tt + d);
      const g = c.createGain(), pk = acc ? 0.3 : 0.22;
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(pk, tt + 0.025); g.gain.setValueAtTime(pk * 0.85, tt + d * 0.8); g.gain.linearRampToValueAtTime(0, tt + d * 0.97);
      lp.connect(g); this.out(g, 0.5);
      [-6, 5].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det; o.connect(lp); o.start(tt); o.stop(tt + d); });
      tt += d;
    });
    return tt;
  },
  bigPop(t) {   // 三振的手套「啪！」：高頻爆裂 + 低頻衝擊
    const c = this.ctx, n = this.pink(t, 0.1), hp = this.filt('highpass', 2500), ng = this.genv(t, 0.0005, 1.2, 0.03); n.connect(hp); hp.connect(ng); this.out(ng, 0.9);
    const n2 = this.pink(t, 0.08), lp = this.filt('lowpass', 1300), g2 = this.genv(t, 0.001, 1.2, 0.04); n2.connect(lp); lp.connect(g2); this.out(g2, 0.45);
    const b = c.createOscillator(); b.frequency.setValueAtTime(140, t); b.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    const bg = this.genv(t, 0.002, 1.1, 0.45); b.connect(bg); this.out(bg, 0.5); b.start(t); b.stop(t + 0.6);
  },

  /* ---- 比賽音效 ---- */
  tick() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = 900 + Math.random() * 500; this.env(g, t, 0.002, 0.03, 0.025); o.connect(g).connect(this.dst); o.start(t); o.stop(t + 0.04);
  },
  crack(kind) {   // kind：'hit' 安打（木棒擊球錄音）、'out' 出局（木棒音效錄音）；沒有錄音就合成
    if (!this.ok()) return; if (kind && this.sample(this.pick(kind === 'hit' ? 'bat_hit' : 'bat_out', kind === 'hit' ? 4 : 2), 0.9)) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.pink(t, 0.12), f = this.filt('highpass', 1600), g = this.genv(t, 0.001, 0.75, 0.075); n.connect(f); f.connect(g); this.out(g, 0.6);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(2100, t); o.frequency.exponentialRampToValueAtTime(1300, t + 0.05);
    const og = this.genv(t, 0.001, 0.4, 0.06); o.connect(og); this.out(og, 0.6); o.start(t); o.stop(t + 0.12);
    const b = c.createOscillator(); b.frequency.setValueAtTime(180, t); b.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const bg = this.genv(t, 0.001, 0.35, 0.12); b.connect(bg); this.out(bg, 0.4); b.start(t); b.stop(t + 0.2);
  },
  siren(secs) {   // 救護車警笛：兩個音調交替
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), end = t + Math.max(0.8, secs - 0.2);
    o.type = 'sawtooth'; for (let x = t, i = 0; x < end; x += 0.38, i++) o.frequency.setValueAtTime(i % 2 ? 740 : 960, x);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.4); g.gain.setValueAtTime(0.06, end - 0.5); g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(f).connect(g).connect(this.dst); o.start(t); o.stop(end + 0.05);
  },
  whistle() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime;
    [0, 0.16].forEach((d, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = i ? 880 : 660;
      this.env(g, t + d, 0.01, 0.12, 0.14); o.connect(g).connect(this.dst); o.start(t + d); o.stop(t + d + 0.18); });
  },
  slide() {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime, n = this.noise(0.45), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.4); this.env(g, t, 0.02, 0.35, 0.4);
    n.connect(f).connect(g).connect(this.dst); n.start(t);
  },
  mitt(fly) {   // fly：外野、內野接殺用接殺錄音
    if (!this.ok()) return; if (fly && this.sample('catch', 1)) return;
    const c = this.ctx, t = c.currentTime;
    const n = this.pink(t, 0.08), f = this.filt('lowpass', 1300), g = this.genv(t, 0.001, 0.9, 0.035); n.connect(f); f.connect(g); this.out(g, 0.4);
    const o = c.createOscillator(); o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.05);
    const og = this.genv(t, 0.001, 0.6, 0.06); o.connect(og); this.out(og, 0.35); o.start(t); o.stop(t + 0.12);
  },
  cheer(level) {   // 1：安打、得分、雙殺；2：大場面；3：全壘打
    if (!this.ok()) return; const t = this.ctx.currentTime + 0.02;
    if (level >= 3) {
      this.voicesAt(t, 1, { lvl: 0.45, v: 'o', slide: 1.25, att: 0.5 });
      this.voicesAt(t + 0.9, 4.2, { lvl: 0.95, v: 'a', slide: 1.08, f0: 260, n: 30, att: 0.15 });
      for (let x = 0, i = 0; x < 1; x += 0.065, i++) this.drumAt(t + 0.9 + x, 0.35 + 0.5 * x, i % 2 ? 0.3 : -0.3);
      this.drumAt(t + 1.95, 1); this.hornAt(t + 2.1, [[72, .12], [76, .12], [79, .12], [84, .55, 1], [79, .14], [84, 1, 1]]);
      for (let k = 0; k < 8; k++) this.sticksAt(t + 2 + k * 0.23, 0.4, 10);
      return;
    }
    const big = level >= 2;
    this.voicesAt(t, big ? 3 : 2.2, { lvl: big ? 0.75 : 0.5, v: 'a', slide: 1.1, f0: 250, n: big ? 28 : 22 });
    for (let k = 0; k < (big ? 6 : 3); k++) this.sticksAt(t + 0.35 + k * 0.24, 0.35, 8);
    if (big) this.hornAt(t + 0.6, [[69, .15], [69, .15], [71, .15], [74, .3, 1], [71, .15], [74, .15], [76, .65, 1]]);
  },
  aww() { if (!this.ok()) return; this.voicesAt(this.ctx.currentTime + 0.02, 1.8, { lvl: 0.5, v: 'o', slide: 0.7, f0: 240, att: 0.12 }); },
  strike(k, say, T) {
    if (!this.ok()) return; const c = this.ctx, t = c.currentTime;
    // 手套「啪！」＋全場爆發＋大鼓＋喇叭
    this.bigPop(t);
    this.voicesAt(t + 0.12, 0.5, { lvl: 0.5, v: 'o', slide: 1.3, att: 0.05, n: 22 });
    this.voicesAt(t + 0.35, 3, { lvl: 0.95, v: 'a', slide: 1.06, f0: 255, n: 30, att: 0.12 });
    [0, 0.14, 0.28].forEach(x => this.drumAt(t + 0.4 + x, 1)); this.drumAt(t + 0.85, 1.1);
    this.hornAt(t + 0.9, [[79, .1], [79, .1], [84, .7, 1]]);
    for (let i = 0; i < 9; i++) this.sticksAt(t + 0.45 + i * 0.2, 0.42, 10);
    if (k === 'bow') {   // 弓弦「嗡」＋箭「咻」
      const s = c.createOscillator(), sg = c.createGain(); s.type = 'triangle'; s.frequency.setValueAtTime(330, t + 0.9 * T); s.frequency.exponentialRampToValueAtTime(160, t + 1.2 * T);
      this.env(sg, t + 0.9 * T, 0.005, 0.35, 0.35); s.connect(sg).connect(this.dst); s.start(t + 0.9 * T); s.stop(t + 1.4 * T);
      const n = this.noise(0.4), nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'bandpass'; nf.frequency.setValueAtTime(3000, t + 0.95 * T); nf.frequency.exponentialRampToValueAtTime(600, t + 1.3 * T);
      this.env(ng, t + 0.95 * T, 0.02, 0.25, 0.3); n.connect(nf).connect(ng).connect(this.dst); n.start(t + 0.95 * T);
    } else if (k === 'saw') {   // 電鋸「嗡嗡」
      const s = c.createOscillator(), sf = c.createBiquadFilter(), sg = c.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(60, t + 0.5 * T);
      s.frequency.linearRampToValueAtTime(110, t + 1.4 * T); sf.type = 'lowpass'; sf.frequency.value = 900;
      sg.gain.setValueAtTime(0.0001, t + 0.5 * T); sg.gain.exponentialRampToValueAtTime(0.15, t + 0.6 * T); sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 * T);
      s.connect(sf).connect(sg).connect(this.dst); s.start(t + 0.5 * T); s.stop(t + 1.7 * T);
    } else {   // 揮拳「咻」
      const n = this.noise(0.25), nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'highpass'; nf.frequency.value = 1500;
      this.env(ng, t + 0.55 * T, 0.03, 0.2, 0.18); n.connect(nf).connect(ng).connect(this.dst); n.start(t + 0.55 * T);
    }
    if (this.sample('ump_k', 1, 0.2)) return;   // 有主審錄音就用錄音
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
    this.env(ng, t + 0.3 * T, 0.05, 0.18, 0.25); n.connect(nf).connect(ng).connect(this.dst); n.start(t + 0.3 * T);
    const land = (k === 'raise' ? 1.0 : 1.35) * T;   // 球棒落地「喀、喀喀」
    [0, 0.16, 0.27, 0.34].forEach((d, i) => {
      const b = this.noise(0.05), bf = c.createBiquadFilter(), bg = c.createGain(); bf.type = 'bandpass'; bf.frequency.value = 1300 - i * 120; bf.Q.value = 4;
      this.env(bg, t + land + d * T, 0.002, 0.5 / (i + 1), 0.05); b.connect(bf).connect(bg).connect(this.dst); b.start(t + land + d * T);
    });
  },
  fanfare() { if (this.ok()) this.hornAt(this.ctx.currentTime + 0.15, [[72, .12], [76, .12], [79, .12], [84, .55, 1], [79, .14], [84, 1, 1]]); },

  /* ---- 背景：觀眾聲＋應援節奏（熱度高時才打鼓） ---- */
  scene(s) {
    const want = !!(s && this.on && this.bgOn && this.ctx);
    if (!want) { this.bgStop(); return; }
    if (this.ctx.state !== 'running') return;
    const b = s.bases || [], n = s.score || [], diff = Math.abs((n[0] || 0) - (n[1] || 0));
    let h = 0.25 + (b[1] || b[2] ? 0.3 : b[0] ? 0.1 : 0) + (s.inning >= 7 && diff <= 2 ? 0.2 : 0) + (s.inning >= 9 && diff <= 1 ? 0.15 : 0) + (s.outs === 2 && (b[1] || b[2]) ? 0.05 : 0);
    this.heatV = Math.min(1, h);
    if (!this.bg) this.bgStart();
  },
  bgStart() {
    const c = this.ctx, t = c.currentTime, bus = c.createGain(); bus.gain.setValueAtTime(0, t); bus.gain.linearRampToValueAtTime(0.55, t + 2); this.out(bus, 0.4);
    const base = this.pink(t, 36000), bf = this.filt('bandpass', 650, 0.5), bg = c.createGain(); bg.gain.value = 0.3; base.connect(bf); bf.connect(bg); bg.connect(bus);
    const srcs = [base], babble = [0, 1, 2].map(i => { const n = this.pink(t, 36000), f = this.filt('bandpass', 500 + i * 500, 4), g = c.createGain(); g.gain.value = 0.5; n.connect(f); f.connect(g); g.connect(bus); srcs.push(n); return f; });
    const B = this.bg = { bus, bg, srcs, next: t + 1, step: 0, beatT: t + 0.5, bar: 0 };
    B.timer = setInterval(() => {
      if (!this.ok() || this.bg !== B) return;
      const now = c.currentTime, h = this.heatV;
      bg.gain.setTargetAtTime(0.22 + h * 0.5, now, 0.5);
      babble.forEach((f, i) => f.frequency.setTargetAtTime([350, 800, 1500][i] * (0.75 + Math.random() * 0.5), now, 0.15));
      if (now >= B.next) {   // 零星吶喊或敲棒
        if (Math.random() < 0.6) this.voicesAt(now + Math.random() * 0.2, 0.35 + Math.random() * 0.4, { n: 1 + Math.floor(Math.random() * 3), lvl: 0.08 + h * 0.12, v: 'aoe'[Math.floor(Math.random() * 3)], f0: 200 + Math.random() * 150, slide: 0.9 + Math.random() * 0.3, att: 0.05 });
        else if (ORGAN) { if (Math.random() < 0.3) this.organAt(now, [[60 + [0, 2, 4, 7][Math.floor(Math.random() * 4)], 0.18], [67, 0.18], [72, 0.36, 1]]); }
        else { const k = 1 + Math.floor(Math.random() * 3); for (let j = 0; j < k; j++) this.sticksAt(now + j * 0.22, 0.06 + h * 0.08, 2); }
        B.next = now + (3.5 - h * 2.8) * (0.4 + Math.random());
      }
      // 應援節奏：得點圈有人或比賽後段才打鼓，「咚‧咚‧咚咚咚‧」
      if (h >= 0.45) {
        const e = 60 / (118 + h * 50) / 2, PAT = [1, 0, 1, 0, 1, 1, 1, 0];
        if (B.beatT < now) B.beatT = now + 0.05;
        while (B.beatT < now + 0.25) {
          const st = B.step % 8, tt = B.beatT;
          if (PAT[st]) { if (ORGAN) this.clapAt(tt, 0.16 + h * 0.12, 8 + Math.floor(h * 8)); else { this.drumAt(tt, 0.3 + h * 0.2, st % 2 ? 0.15 : -0.15); this.sticksAt(tt, 0.1 + h * 0.08, 5); } }
          if (ORGAN && st === 0 && B.bar % 4 === 0 && h >= 0.6) this.organAt(tt, [[67, e], [71, e], [74, e], [79, e * 2, 1], [74, e], [79, e * 3, 1]]);   // 自編的管風琴樂句
          if (st === 6 && B.bar % 2 === 1) this.voicesAt(tt, 0.32, { n: 14, lvl: 0.15 + h * 0.2, v: 'e', f0: 230, att: 0.03, slide: 1.05 });
          B.beatT += e; B.step++; if (st === 7) B.bar++;
        }
      } else B.step = 0;
    }, 150);
  },
  bgStop() {
    const B = this.bg; if (!B) return; this.bg = null; clearInterval(B.timer);
    try { B.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3); setTimeout(() => { try { B.bus.disconnect(); B.srcs.forEach(x => x.stop()); } catch (e) { } }, 1500); } catch (e) { }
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
    if (e.res === 'BB' && !e.hbp) at(L.c1, () => Snd.sample('ump_bb', 1));   // 四壞：主審錄音
    if (e.r2 != null) {
      at(L.ball, () => Snd.crack((HITS.includes(e.res) || e.res === '3B_OF') && !e.err ? 'hit' : 'out'));
      const rb = e.base || e.res, flyEnd = L.ball + (['GO', '1B_IF', '1B_OVER', '2B_IF'].includes(rb) ? 0.55 : L.fly);
      if (['GO', 'FLY', 'POP'].includes(e.res)) at(flyEnd + (e.res === 'GO' ? L.thr : 0), () => Snd.mitt(e.res !== 'GO'));
      if (e.err) at(flyEnd + (rb === 'GO' ? L.thr : 0), () => cheer('失誤！', 1));
      if (e.res === 'HR') { at(flyEnd - 0.2, () => cheer('全壘打！', 3)); at(flyEnd + 0.3, () => batFlip(e, T, FLIP)); }
      else if (e.dive) { }
      else if (e.res === '2B_OF' || e.res === '2B_IF') at(flyEnd, () => cheer('二壘安打！', 1));
      else if (!e.err && e.res.startsWith('1B')) at(flyEnd, () => cheer('安打！', 1, 'single_cheer'));
    }
  } else if (e.k === 'bunt') {
    ticker('tk1', e.x, 0, (L.c1 - 0.15) * T); at(0.2, () => Snd.crack());
  } else if (e.k === 'duel') {
    ticker('tk1', e.ra, 0, (L.c1 - 0.15) * T); ticker('tk2', e.rd, 0, (L.c1 - 0.15) * T);
    at(L.c1, () => { if (!Snd.sample(e.win ? 'ump_safe' : 'ump_out', 1)) e.win ? Snd.tick() : Snd.mitt(); });   // 跑壘對決：主審喊 SAFE／OUT
  } else if (e.k === 'run') cheer('得分！', 1);
  else if (e.k === 'hl' && e.what === 'dp') { cheer('雙殺！', 1); dpAnim(e, T, DPT); }
  return Math.round(L.end * T * 1000);
}

root.YQA = { panel, ballSVG, play, stop, cheer, umpire, batFlip, dpAnim, halfBanner, ambulance, Snd, timeline };
})(window);
