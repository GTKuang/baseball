/* 野球司令 介面 */
{
const D = window.YQ_DATA, E = window.YQ;
E.init(D, window.YQ_LIBS);
const PL = E.PLmap(), ZH = E.POS_ZH, LV = E.LEVELS;
const app = document.getElementById('app');
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stars = n => '★'.repeat(n);
const pct = p => p == null ? '' : Math.round(p * 100) + '%';
const ld = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

const G = {
  view: 'home', s: null, seen: 0, busy: false, cur: null, rolling: false,
  speed: ld('yq_speed') || 'normal', filter: { kind: 'F', pos: 'all', star: 'all', sort: 'sc' },
  modal: null, sel: null, db: null, user: null, uid: null, admin: false, canWrite: true,
  bugs: null, bugUnsub: null, names: {}, adminData: null, recorded: false, lu: null, toast: '', saved: null
};
window.YQA.Snd.on = ld('yq_snd') !== false; window.YQA.Snd.bgOn = ld('yq_bg') !== false;
const SLOTC = ['ta', 'th', 'tg'], SLOTHEX = ['#e04646', '#3477e0', '#2fbf71'], SLOTHEX2 = ['#b83232', '#2a5fb8', '#23925a'];
const slotOf = (s, t) => { const i = (s.order || [s.away, 1 - s.away]).indexOf(t); return i < 0 ? 0 : i; };
const tcls = (s, t) => SLOTC[slotOf(s, t)];
const slotLabel = (s, t) => s.n === 3 ? ['上（紅）', '中（藍）', '下（綠）'][slotOf(s, t)] : ['先攻（紅）', '後攻（藍）'][slotOf(s, t)];
const halfZh = s => E.halfName(s);
/* 三國武將球池有自己的戰役關卡和進度 */
const SG_LV = [{ name: '黃巾之亂', foe: '黃巾軍' }, { name: '虎牢關之戰', foe: '董卓軍' }, { name: '官渡之戰', foe: '袁紹軍' }, { name: '赤壁之戰', foe: '曹操大軍' }, { name: '五丈原之戰', foe: '司馬懿軍' }];
const isSG = s => !!(s && s.libs && s.libs.includes('sg'));
const lvName = (i, sg) => sg ? SG_LV[i].name : LV[i].name;
const progKey = sg => sg ? 'yq_prog_sg' : 'yq_prog';
const prog = sg => ld(progKey(sg === undefined ? (ld('yq_libs') || {}).sg : sg)) || { unlocked: 0, won: [] };
const fast = () => G.speed === 'fast';

/* ---------- 共用畫面元件 ---------- */
const FP = { C: [200, 338], '1B': [283, 228], '2B': [247, 168], '3B': [117, 228], SS: [153, 168], LF: [86, 100], CF: [200, 58], RF: [314, 100], P: [200, 238] };
const BASES = [[272, 250], [200, 178], [128, 250]];
const OFP = { LF: 1, CF: 1, RF: 1 };
/* 投手落點分布：三振、各守位、四壞各佔幾點 */
const ZCOL = { K: '#d9413f', C: '#7c4a2e', '1B': '#a65a32', '2B': '#bd7040', '3B': '#94502c', SS: '#c98250', LF: '#2b7f50', CF: '#38995f', RF: '#246f45', BB: '#3a78cf' };
const ZLAB = { K: '振', C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '游', LF: '左', CF: '中', RF: '右', BB: '壞' };
const zW = (tb, k) => tb[k] ? tb[k][1] - tb[k][0] + 1 : 0;
const zInf = tb => ['C', '1B', '2B', '3B', 'SS'].reduce((a, k) => a + zW(tb, k), 0), zOf = tb => ['LF', 'CF', 'RF'].reduce((a, k) => a + zW(tb, k), 0);
function zoneStrip(tb) {
  return `<div class="zstrip" role="img" aria-label="落點分布">${Object.keys(ZCOL).map(k => { const w = zW(tb, k); return w > 0 ? `<span style="flex:${w};background:${ZCOL[k]}" title="${ZLAB[k]} ${tb[k][0]}–${tb[k][1]}">${w >= 9 ? `${ZLAB[k]}<b>${w}</b>` : w >= 4 ? `<b>${w}</b>` : ''}</span>` : ''; }).join('')}</div>`;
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
  return `<svg viewBox="0 0 400 360" preserveAspectRatio="xMidYMid meet" role="img" aria-label="棒球場">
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
  return `<div class="top${slim ? ' slim' : ''}"><div class="brand">野球司令<small>2026 中職球員版</small></div><div class="row"><button class="ghost" data-act="bug" aria-label="回報問題">🐞 回報</button>${back ? `<button class="ghost" data-act="home">回首頁</button>` : ''}</div></div>`;
}
function playerStats(p) {
  if (p.kind === 'P') return `體力 ${p.sta}・控球 ${p.ctl}・球威 ${p.vel}`;
  return `技巧 ${p.sk}・力量 ${p.pw}・跑速 ${p.sp}・肩膀 ${p.ar}`;
}

/* 球員列：不用左右滑，窄螢幕自動換行 */
function statChips(p, sta) {
  const c = (k, v) => `<span><i>${k}</i>${v}</span>`;
  if (p.kind === 'P') return c('體', sta != null ? sta : p.sta) + c('控', p.ctl) + c('威', p.vel) + c('振', '1–' + p.tb.K[1]) + c('壞', p.tb.BB[0] + '–100') + c('內', zInf(p.tb)) + c('外', zOf(p.tb));
  return c('技', p.sk) + c('力', p.pw) + c('速', p.sp) + c('肩', p.ar) + c('守', p.hi - p.lo);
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
    body = `<table class="t">${row('體力', p.sta)}${row('控球', p.ctl)}${row('球威', p.vel)}</table>
    <h3>落點表</h3><table class="t"><thead><tr><th class="l">區域</th><th>點數</th><th>大小</th></tr></thead><tbody>${Z.filter(k => p.tb[k]).map(k => { const [a, b] = p.tb[k]; return `<tr><td class="l">${k === 'K' ? '三振' : k === 'BB' ? '四壞' : ZH[k]}</td><td class="num">${a}–${b}</td><td class="num">${Math.max(0, b - a + 1)}</td></tr>`; }).join('')}</tbody></table>`;
  } else {
    body = `<table class="t">${row('技巧', p.sk)}${row('力量', p.pw)}${row('跑速', p.sp)}${row('肩膀', p.ar)}</table>
    <h3>各守位的守備範圍</h3><table class="t"><thead><tr><th class="l">守位</th><th>下限–上限</th><th>大小</th></tr></thead><tbody>${E.POS.map(k => { const [lo, hi] = E.fieldRange(p, k), own = p.pos.includes(k); return `<tr class="${own ? '' : 'mute'}"><td class="l">${ZH[k]}${own ? '' : ' ' + '（不熟）'}</td><td class="num">${lo}–${hi}</td><td class="num"><b>${hi - lo}</b></td></tr>`; }).join('')}</tbody></table>
    <p class="mute">大小＝上限 − 下限，越大守得越好。灰色是不熟的守位，範圍已經扣減。</p>`;
  }
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card pinfo"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(p.n)}</h2><button class="go" data-act="pclose">關閉</button></div>
  <p class="mute">${p.age != null && G.view === 'season' ? `${p.age} 歲・${p.age <= 24 ? '年輕：不會退步' : p.age <= 30 ? '巔峰期：進步多於退步' : p.age <= 35 ? '老將：退步多於進步' : '高齡：只會退步'}・` : ''}${esc(tmTag(p))}${p.kind === 'P' ? (tmTag(p) ? '・' : '') + esc(p.ty || '') + (p.nick ? '・稱號「' + esc(p.nick) + '」' : '') : (tmTag(p) ? '・' : '') + p.pos.join('/')}</p>${body}</div></div>`;
}
function prow(p, o) {
  const ag = p.age != null && (G.view === 'season' || p.rookie != null) ? `${p.age} 歲・` : '';
  const tg = tmTag(p) ? esc(tmTag(p)) + '・' : '';
  const meta = ag + (p.kind === 'P' ? `${tg}${p.th === 'L' ? '左投' : '右投'}・${esc(p.role)}・${esc(p.ty)}` : `${tg}${p.b === 'L' ? '左打' : '右打'}・${p.pos.join('/')}`);
  return `<div class="prow${o.wide ? ' wide' : ''}"><div class="nm"><span class="stars">${stars(p.st)}</span> <b class="pn" data-act="pinfo" data-v="${p.id}">${esc(p.n)}</b> <span class="mute">${meta}${o.tag || ''}</span></div>
  <div class="st">${statChips(p, o.sta)}</div>${o.ex ? `<div class="ex">${o.ex}</div>` : ''}
  <div class="sd">${o.price ? `<span class="pr">${o.price}</span>` : ''}${o.btn ? `<span class="bt">${o.btn}</span>` : ''}</div></div>`;
}

/* ---------- 首頁、關卡、規則 ---------- */
function vHome() {
  const g = prog(), saved = G.saved;
  let moved = false; try { moved = !/github\.io$/.test(window.location.hostname); } catch (e) { }   // 舊網站（Claude 上）顯示搬家通知
  return `${top(false)}${moved ? `<div class="card movebox"><h2>📢 野球司令搬家了！</h2>
  <p>新網址：<a href="https://gtkuang.github.io/baseball/" target="_blank" rel="noopener"><b>https://gtkuang.github.io/baseball/</b></a></p>
  <p>這裡之後<b>不再更新</b>，新功能和修正都只會在新網站。新網站可以「加入主畫面」裝到手機，沒網路也能玩。</p>
  <p class="tired">注意：進度不會自動帶過去，直接去新網站會從頭開始。想保留季賽或進度，請先在這裡按「存檔備份」→「複製存檔代碼」，再到新網站的「存檔備份」貼上匯入。</p>
  <div class="row"><a class="btn go" href="https://gtkuang.github.io/baseball/" target="_blank" rel="noopener">前往新網站</a><button data-act="backup">先備份我的進度</button></div></div>` : ''}<div class="hero"><div>
  <h1>擲兩顆骰子，<br>打一場中職明星賽</h1>
  <p class="mute">從 2026 年中職 150 位球員裡選秀組隊。第一顆骰子決定球打到哪裡，第二顆骰子決定守不守得住。</p>
  <div class="menu">
    ${saved ? `<button class="go" data-act="resume">繼續上一場<span>${esc(saved.names[0])} 對 ${esc(saved.names[1])}</span></button>` : ''}
    <button class="${saved ? '' : 'go'}" data-act="levels">挑戰模式<span>對電腦五連戰，已解鎖到第 ${Math.min(5, g.unlocked + 1)} 關</span></button>
    <button data-act="setup-pvp">雙人同機<span>兩個人在同一台裝置輪流操作</span></button>
    <button data-act="season">季賽模式<span>${G.L ? `繼續：${esc(G.L.teams[G.L.human].name)}・第 ${G.L.year} 季${G.L.phase === 'regular' ? `・${S.dayText(G.L.day)}` : ''}` : '六隊選秀經營一整季：薪水、門票、訓練、季後賽'}</span></button>
    <button data-act="setup-three">三人對戰<span>三隊混戰，一位玩家對兩家電腦，或兩位玩家對一家電腦</span></button>
    <button data-act="rules">規則說明<span>骰子、跑壘、選秀怎麼算</span></button>
    <button data-act="backup">存檔備份<span>匯出、匯入進度，換一台電腦接著玩</span></button>
    <button data-act="bug">回報問題<span>遇到 Bug 或有建議，用 Email 告訴我們</span></button>
    ${G.admin ? `<button data-act="admin">後台<span>比賽統計、來訪人數、留言管理</span></button>` : ''}
  </div></div>
  <div class="field">${fieldSVG({ runners: ['陳晨威', null, '陳傑憲'], fielders: { C: '宋嘉翔', '1B': '范國宸', '2B': '李凱威', SS: '江坤宇', '3B': '劉基鴻', LF: '王柏融', CF: '郭天信', RF: '林立', P: '蔣銲' }, ball: { pos: 'RF', out: false } })}
  <div class="sit">7 局下・<span class="outs">出局<i class="on"></i><i></i></span></div></div></div>
  ${updatesCard()}`;
}
/* 球員原本的中職球隊名稱不顯示；洋將、新秀還是標出來 */
const LIM = k => (k === 'F' ? S.MAXF : S.MAXP) >= 99 ? `（至少 ${k === 'F' ? S.MINF : S.MINP}）` : `/${k === 'F' ? S.MAXF : S.MAXP}`;   // 野手、投手只有下限
const TOT = (L, t) => { const n = L.teams[t].roster.length; return `・<span class="${n >= S.MAXT ? 'tired' : ''}">共 ${n}/${S.MAXT}</span>`; };   // 總人數上限
const tmTag = p => ((p.tm === '洋將' && !S.LG.intl) || p.tm === '新秀') ? p.tm : '';   // MLB 版的國際球員不標國籍
const FR = p => !!(p && p.fr && !S.LG.intl);
const UPDATES = [
  ['2026/12/05', '季賽改用真實的中職六隊名稱（中信兄弟、統一7-ELEVEn獅、樂天桃猿、富邦悍將、味全龍、台鋼雄鷹）。開季時先選一隊來經營，可以沿用原本的隊名，也可以自己取名；季中也能在「球隊管理 → 難度與戰術」改隊名'],
  ['2026/12/05', '季賽收入改版：防守也能賺錢。新增零失分局（每局 1.8 萬）、本壘觸殺跑者 3 萬、壘間傳殺跑者 1.5 萬、撲接成功 1 萬；三振、雙殺、阻殺盜壘、優質先發的收入提高，進攻收入調低三成，總收入大致不變。比賽收入每季也會跟著全聯盟的平均月薪同比例成長，薪水漲多少、票房就漲多少'],
  ['2026/12/05', '季賽名單改成總人數上限 28 人（照一軍名額），野手至少 10、投手至少 7，其餘名額自由分配，避免囤一大堆低薪投手讓牛棚永遠不累。名單上會顯示「共 X/28」，滿了要先釋出才能再簽人。電腦球隊也會自動整理名單：人數太多時釋出價值最低的板凳，名單裡沒人會守某個位置時會從自由市場補人'],
  ['2026/12/04', '交易頁新增「各隊球員一覽」：可以看全聯盟或單一球隊每位球員的評價、月薪、年齡、能力和本季成績，點表頭排序，按「換來／送出」直接加入交易'],
  ['2026/12/04', '名單人數改成沒有上限、只有下限（野手至少 10 人、投手至少 7 人），薪資上限自然會限制人數。開季選秀新增預算提醒：顯示補滿最低人數最少要花多少、可以自由花的錢、建議人數平均每人預算；錢快不夠時會變色警告，選高薪球員可能讓後面補不滿人時要按兩次確認'],
  ['2026/12/04', '電腦球隊應變變聰明：有人受傷時，輪值會拉牛棚的人頂上；缺捕手、健康野手不夠、或（困難以上）主力受傷沒人守得了那個位置時，會從自由市場簽人補位，名單滿或薪資卡住會先釋出價值最低的人，傷兵回來後再把臨時補的人放掉。困難以上的電腦也不再讓打者去守不熟的位置。投手受傷又沒牛棚時，會緊急讓野手上去投'],
  ['2026/12/04', '季賽「訓練與陣容」的先發打線改成拖曳式：球場上互拖交換守位、板凳拖上去換人、打序上下拖調整棒次；同時看得到每個人的打擊率、上壘率、全壘打、打點、盜壘'],
  ['2026/12/04', '盜壘受傷機率從 3% 降到 1%（跑者和接球補位的守備員還是各自擲）'],
  ['2026/12/04', '季賽新增牛棚熱身：在「換投手／熱身」裡下令，扣 1 點體力，2 個打席後熱好；熱好可以待命 5 個打席，之後每 5 個打席自動再扣 1 點，直到上場或叫他坐下（只算自己防守的打席）。沒熱好就上場，前 2 位打者（熱身中差幾個打席就幾位）控球、球威 −5。局首換投、投手受傷被迫換人不罰。同時最多 2 人熱身，電腦也會提前熱身'],
  ['2026/12/04', '投手體力條改成看剩下的體力點數：剩 6 點以下變黃色、3 點以下變紅色（先發＝剩 6／3 人次，後援每人 3 點＝剩 2／1 人次）；紅色時每位打者有 0.2% 機率疲勞受傷，透支時 1%。帶傷上場的跑者跑速也 −5'],
  ['2026/12/04', '帶傷上場有懲罰了：板凳或牛棚沒人可換、只好讓受傷的人硬上時，野手技巧、力量 −5，投手控球、球威 −3；季賽裡帶傷上場的人傷勢還要多休一場'],
  ['2026/12/04', '球員卡拿掉原本的中職球隊名稱（只保留「洋將」「新秀」標示）'],
  ['2026/12/04', '季賽投手體力改版：所有投手共用一條體力（上限最高 35，原本的牛棚投手提高到 20～26）。先發出賽每位打者扣 1 點、後援扣 3 點；先發投手去後援或牛棚投手去先發，每位打者多扣 1 點。恢復：先發投手休第 1 天 +8、第 2 天 +10、第 3 天 +12…；牛棚投手每天 +12。季中改角色（進出輪值）要隔一週才能再改。輪值投手也可以拿來後援'],
  ['2026/12/04', '季賽新增「專注投球」：防守時按下，這位打者控球、球威 +2，但體力多扣 3 點（先發每人 4 點、後援 6 點）。電腦會在關鍵時刻對強打使用'],
  ['2026/12/04', '新增「體能教練」（潘威倫、陽建福、黃欽智）：專門特訓投手體力，可以和投手教練同時聘請'],
  ['2026/12/04', '情蒐小組改成訂閱制：成立時先付 50 萬可以用 4 場，到期沒取消自動續約；中途取消可以用到這一期結束。器材營運費改成「這週有指派過就收這週的費用」，避免發薪前取消指派省錢'],
  ['2026/12/04', '季賽「設備與教練」新增情蒐小組，不用建置費，每 4 場 50 萬：投手情蒐讓自家打者技巧 +1，打者情蒐讓對方打者技巧 −1。季賽日期改成「幾月第幾週第幾場」（一週 4 場），避免跟一週七天搞混；打帶跑兩出局也可以用'],
  ['2026/12/03', '新增「打帶跑」（一壘有人、二壘空時可用）：打者技巧 −2、力量 −4；內野滾地球不會被雙殺；一壘安打時一壘跑者直接上三壘，二壘安打直接跑回本壘。風險：三振時跑者要挑戰盜二壘，外野飛球被接殺時跑者要挑戰趕回一壘（跑速 −20），失敗就是雙殺。電腦也會在跑者夠快、打者不是強打者時使用'],
  ['2026/12/03', '音效全面翻新：加入球場回音、觀眾喊聲、加油棒、大鼓、應援喇叭；三振、全壘打更有氣勢；比賽中新增「觀眾加油」背景聲，得點圈有人或比賽後段比分接近時會開始打應援節奏，可以單獨關掉'],
  ['2026/12/03', '季賽「球隊管理」新增海外球探：分低階、中階、高階，指定野手或投手、守位和類型，一週後回報 4／6／8 位洋將。報告數值不一定準，簽約後才開箱看到真實數值，球探越高階越準、越符合要求。薪水照報告開價，電腦球隊也會派球探'],
  ['2026/12/03', '季末調薪改成依表現自動計算：打者看 OPS 排名、全壘打、盜壘，先發看防禦率、勝投、三振，後援看防禦率、救援、中繼，拿個人獎再加薪；表現差或出賽太少會減薪，單年最多 ±25%。訓練不再跟調薪有關，進退步只看年齡。薪資爆表的球隊要釋出或交易球員'],
  ['2026/12/03', '教練特訓調整（避免有錢的球隊越練越強）：3 星教練每月最多 +2（原本 +3），每項累計上限 +12（原本 +20）；31 歲以上的老將特訓不加分、改成那個月不會退步。電腦缺錢時先拆設備，最後才解約教練'],
  ['2026/12/03', '壓縮頂級打者：力量超過 28 的部分只保留 3 成、技巧超過 34 的部分只保留一半（一般球員不受影響，三國球池不壓）；季賽訓練也加上限：力量最多 36、技巧最多 40、兩項合計最多 60。測試一季全壘打王從約 150 支降到約 90 支、打擊率最高從 .70 降到 .55 左右'],
  ['2026/12/03', '新增規則：不會守捕手的人去蹲捕，投手控球 −5（投手卡上會標「非捕手蹲捕」）'],
  ['2026/12/03', '季賽器材改成一套給一位球員：SPA 恢復艙（150 萬）、重訓器材（200 萬）、新增打擊練習機（150 萬），可以買很多套，每套有指派球員時每週營運費 10 萬（沒指派不扣）；舊存檔的 SPA、重訓室各換成 2 套。新增全隊設施：運動傷害醫療團隊（受傷少休 1 場，每週 30 萬）、觀眾席擴建（主場每場 +8 萬，每週 10 萬）'],
  ['2026/12/03', '新增受傷：觸身球（四壞裡約一成是觸身，被打中 10% 會受傷）、盜壘 3%、本壘攻防 1.5%（跑者和觸殺的守備員各自擲）、投手體力低於 20% 或透支時投球；受傷後休息 1～6 場，越多場機率越低。投手受傷休養期間體力不恢復。野手連續先發超過 10 場會越來越容易受傷，季賽可在「難度與戰術」開啟自動輪休（預設開）'],
  ['2026/12/03', '「球隊管理」的存檔區新增「放棄這個季賽，重新開始」按鈕（按兩次確認，放棄前會自動存一個存檔點，想回來可以讀取）；開新賽季的畫面也可以按「取消」回到原本的季賽'],
  ['2026/12/03', '季賽新增三段難度（普通／困難／地獄），開新賽季時選，也可以在「球隊管理 → 難度與戰術」隨時調整。困難：電腦選秀更聰明、打線更好、特訓培養年輕人、比賽戰術最佳化、交易要求更高；地獄：再加上電腦收入 +20%、訓練進步較快'],
  ['2026/12/03', '一三壘雙盜壘時，守方多了「不傳球」選項：放一壘跑者上二壘（照職棒規則屬於無防守行為，不記盜壘），三壘跑者留在三壘，避免被跑回一分'],
  ['2026/12/03', '修正：比賽中按「換人・守位」沒有反應（今天新增球隊管理分頁時按鈕名稱撞到）'],
  ['2026/12/03', '三國球池：1、2 星會守游擊的球員太少（1 星只有 3 位），王平、吳懿、嚴白虎、祖茂、諸葛誕、曹仁、樂進、李典、關平、孟達、韓遂、賀齊、劉備增加游擊守位，便宜的游擊手變成 1 星 8 位、2 星 15 位'],
  ['2026/12/03', '半季戰績表新增「封王魔術數字」：領先球隊再贏幾場（或第二名再輸幾場）就能確定拿下半季冠軍；確定後顯示「封王」，新聞也會報導'],
  ['2026/12/03', '季賽新增球員年齡：以 30 歲為基準，24 歲以下不會退步，25–30 歲進步多於退步，31–35 歲退步多於進步，36 歲以上只會退步；每過一季大家長一歲，新秀都是 20 歲（中職球員用官網生日算出的真實年齡，少數已離隊、查不到的用估計值）。沒調薪的老將雖然不會進步，但照樣會退步'],
  ['2026/12/03', '季賽平衡：新增收入分享（每場門票收入的 20% 進聯盟基金，每月平均分給六隊）；電腦球隊缺錢時改成先關啦啦隊、解約教練，再把高薪球員賣給有錢的球隊換現金，不再直接釋出主力'],
  ['2026/12/03', '修正：每位球員同時只能跟一位教練特訓，不能同時練守備又練打擊；選到已經在別的教練名單上的球員，會自動從原本的名單移過來'],
  ['2026/12/03', '季賽幫助落後球隊：新增季中新秀選秀（上半季結束時，依上半季戰績），季末新秀選秀也改成每一輪都由戰績最差的先選（不再是 S 型）；每次 20 位新秀、每隊最多 3 位、可以不選，沒被選的新秀直接離開；新秀月薪 10～25 萬，偶爾有 3、4 星的亮點，第一年有潛力，訓練進步機會較高。另外每月發聯盟補助：全年戰績最後一名 200 萬、倒數第二名 100 萬'],
  ['2026/12/03', '「三國模式」改名為「三人對戰」，避免和三國武將球池搞混（玩法不變）'],
  ['2026/12/03', '「球隊管理」新增「模擬戰術」：盜壘、跑壘、打法（小球／平衡／強攻）、纏鬥、投手調度、撲接，各有三段可選，快速模擬時電腦會照你的方針打'],
  ['2026/12/03', '交易提議和交易頁新增「比較數值」表，雙方球員的能力、評價、月薪和本季成績並排，每欄最好的數字標金色；「戰績與排行」新增完整的打擊成績表、投手成績表，可以點表頭排序、只看自己球隊'],
  ['2026/12/03', '季賽每天最多補進一筆：簽自由球員、簽洋將、交易換來球員，三者合計一天只能一次，避免一開季就把月薪上限補滿'],
  ['2026/12/03', '季賽月薪上限調整：開季選秀時一樣是 700 萬，開季後放寬到 800 萬（之後每年 +50 萬），多出來的空間可以用來交易、簽自由球員或洋將'],
  ['2026/12/03', '季賽新增球隊交易（在「球隊管理」→「交易」）：一換一、二換一、加現金都可以（每邊最多 3 人、現金 300 萬以內），每週可以提一次；電腦依自己的弱點、戰績（爭冠／觀望／重建）、現金和薪水決定要不要，沒成交會告訴你差一點還是差很多；電腦之間也會交易，也會主動找你談。9 月起禁止交易。季賽上方改成顯示「幾月第幾週」'],
  ['2026/12/03', '「球隊管理」新增財務報表：現金走勢圖（標出 800／400 萬警戒線）、每週收支圖、損益表（收入分門票、打擊、投手、守備跑壘、關鍵時刻、啦啦隊、獎金；支出分野手薪資、投手薪資、教練、設備、啦啦隊、球探）、薪資結構、聯盟財務比較；滑過或點圖表可以看每週明細'],
  ['2026/12/03', '季賽新增資金警示與存檔：現金低於 800 萬顯示黃色提醒、低於 400 萬顯示紅色警告，快速模擬時掉到警戒線會自動暫停；每個月自動存一個存檔點（保留最近 3 個），也可以在「球隊管理」手動存檔，資金用盡時可以讀回之前的存檔重來'],
  ['2026/12/03', '季賽新增「球隊管理」分頁：啦啦隊開關搬到這裡；可以建置 SPA 恢復中心（投手每天多回 2 點體力）和重訓室（每月 30% 機會力量／球威 +1）；可以從 32 位中職退休名將組成的教練市場聘請打擊、守備、跑壘、投手教練，每月替指定球員特訓，一定成長。每位球員每項靠特訓和重訓最多 +20。設備和教練有每週維護費，電腦球隊也會用。每隊洋將上限 5 人'],
  ['2026/12/03', '季賽新增啦啦隊：在「今天」的比賽卡片上可以開關「請啦啦隊」，請一場 50 萬，那場收入加倍。收入超過 50 萬才賺，打得熱鬧的比賽最划算。設定會一直套用到之後的比賽（包括快速模擬），直到你關掉；賽後收入明細會列出加倍金額和費用'],
  ['2026/12/02', '選秀的錢可以累積了：每次選秀沒用完的錢會加到下一次選秀（開場剩下的也算），例如第 3 局只花 6 元，第 5 局就有 10 + 4 = 14 元，可以存錢等後面買大牌'],
  ['2026/12/02', '修正：三國武將球池選投手時，依類型篩選會找不到人。三國投手現在也分成三振王、火球暴投、軟投等類型，原本的稱號（例如諸葛亮「神機妙算」）點名字就看得到；類型按鈕只顯示球池裡有的類型'],
  ['2026/12/02', '三國武將球池有自己的「三國戰役」：黃巾之亂、虎牢關之戰、官渡之戰、赤壁之戰、五丈原之戰，對手依序是黃巾軍、董卓軍、袁紹軍、曹操大軍、司馬懿軍，進度跟一般挑戰模式分開；三人對戰的電腦球隊也改成曹魏軍、東吳軍、黃巾軍'],
  ['2026/12/02', '新增球員庫選擇（對電腦、雙人、三人對戰）：2026 中職是基本球池，可以加選「台灣名人堂」「日職明星」「MLB 明星」，明星多為 3–6 星，第 5 局起可以選到 6 星。另外新增獨立的「三國武將」球池：武將當野手、文官當投手，數值爆走，三振區最大到 50，實驗看看好不好玩。季賽不受影響，仍只用中職球員'],
  ['2026/12/01', '季賽撲接受傷時，你自己的球隊會跳出選單，讓你挑板凳上的野手接替（會顯示每個人在那個守位的範圍大小和打擊能力）；電腦隊伍一樣自動換最適合的人'],
  ['2026/12/01', '挑戰成功後的改判不再重擲一次骰子動畫，直接顯示結果；比賽紀錄會標註「挑戰推翻」，避免原本點數和結果對不起來時看不懂'],
  ['2026/12/01', '季賽新增「干擾投手」打擊選項：打者技巧 −10、力量 −10，但投手多消耗 2 點體力。比賽中這個打席算面對 3 位打者，季賽體力先發扣 3 點、後援扣 4 點。野手投球時不能用。電腦也會在對方投手快沒體力時使用'],
  ['2026/12/01', '投手卡新增體力條：顯示剩下還能面對幾位打者，剩不到一半變黃色，剩不到 30% 變紅色'],
  ['2026/12/01', '挑戰判決改成只有雙方點數相差 10 點以內的跑壘對決才能挑戰，例如 80 比 60 不能挑戰，80 比 75 可以；重擲時不加跑速和肩膀，原判勝方加上原本贏的點數（這例子是 +5）'],
  ['2026/12/01', '守備範圍顯示更直觀：球員列表、球場小圖、打序表等版面較窄的地方，只顯示守備範圍的大小（上限 − 下限），數字越大守得越好；點球員名字可以打開完整數據，看各守位的上下限'],
  ['2026/12/01', '修正：打到捕手區的球最多只會是一壘安打（原本第二顆骰子 100 以上會變成沿邊線的二壘安打）'],
  ['2026/12/01', '挑戰判決的按鈕換位置：「不挑戰，繼續」放在最左邊（原本打擊按鈕的位置），兩隊的挑戰按鈕移到右邊，避免連按時誤按挑戰'],
  ['2026/12/01', '季賽投手成績改照職棒記錄規則：勝投給球隊取得最後領先時的投手（先發未滿 5 局不能拿勝投，改給投最多局的後援），敗投給讓對手取得領先的投手；救援成功需在救援機會上場並投到比賽結束（領先 3 分內投滿 1 局、追平分在壘上或打擊區準備區，或投滿 3 局）；新增中繼點。排行榜新增救援、中繼'],
  ['2026/12/01', '修正：最後一個出局的跑壘對決，會先問要不要挑戰判決，挑戰完才換局（之前會先換局才問）'],
  ['2026/12/01', '季賽撲接：外野撲接接殺時，外野手倒在地上，三壘跑者直接回本壘得分，不用再擲高飛犧牲打的對決'],
  ['2026/12/01', '季賽新增撲接：內野球超過守備範圍上限 5 點以內、外野球低於下限或超過上限 5 點以內時，防守方可以選擇撲接。雙方擲骰對決，擊球方加上超出的點數 ×10，擊球方較大就安全。外野撲接接殺時，三壘跑者不用對決直接回本壘；外野撲接沒接到，二壘安打變三壘安打。不管有沒有接到都要擲受傷骰：1–70 沒事、71–90 退場、91–95 退場並休息 1 場、96–99 休息 2 場、100 休息 3 場'],
  ['2026/12/01', '雙殺轉傳一壘時，左打者離一壘較近，跑一壘的對決點數 +5'],
  ['2026/12/01', '季賽開季選秀的「我的名單」新增 🔔 提示：還能用的月薪除以最少還要選的人數，顯示平均每人可用多少月薪'],
  ['2026/11/30', '雙殺改成兩段對決：先傳二壘封殺一壘跑者（二壘手、游擊手接球肩膀 +70，一三壘手 +50），再轉傳一壘和打者對決（肩膀 +20）。雙殺率約六成五到七成；傳二壘偶爾慢了，會變成野手選擇全員安全'],
  ['2026/11/30', '新增「挑戰判決」（電視輔助判決）：任何跑壘對決後，被判輸的一方可以挑戰，每隊每場 2 次，成功不扣次數。挑戰時兩隊重擲一顆骰子，不加跑速和肩膀，原判勝方加上原本贏的點數，挑戰方點數較大就推翻'],
  ['2026/11/30', '三壘有人的內野滾地球：進攻方先決定三壘跑者要不要衝本壘（滿壘時被迫跑）；防守方傳本壘時，第二顆骰子離 50 每差 1 點，守備員肩膀 −1（太淺或太偏的球要多花時間處理）'],
  ['2026/11/30', '二壘跑者觸壘衝三壘也改成看飛球深度：基準左外野 60、中外野 50、右外野 40，第二顆骰子每少 1 點外野手肩膀 +2、每多 1 點 −2（取代原本的淺飛 +30、左外野 +10）'],
  ['2026/11/30', '高飛犧牲打改成看飛球深度：第二顆骰子比 50 每少 1 點，外野手肩膀 +2；每多 1 點 −2。淺飛很難回來、深遠飛球幾乎都能回來（取代原本的淺飛 +30）'],
  ['2026/11/30', '故意四壞不再消耗投手體力：比賽中不算面對人次，季賽體力也不扣（成績照樣記保送）'],
  ['2026/11/30', '比賽畫面精簡：右側打者、投手卡只留名字和基本能力（拿掉星等）；完整打線（標出打擊中、下一棒、今天成績）和投手詳細資訊移到畫面下方'],
  ['2026/11/30', '投手資訊新增落點分布：比賽中的投手卡會顯示三振、各守位、四壞各佔幾點的色條，以及內野、外野總點數；選秀和換投名單也會列出內野、外野點數'],
  ['2026/11/30', '首頁新增「存檔備份」：可以匯出存檔（下載檔案或複製代碼），到另一台電腦匯入，接著玩同一個季賽'],
  ['2026/11/30', '修正一、三壘有人、未滿兩出局時守方抓雙殺，三壘跑者沒有跑回來得分的問題'],
  ['2026/11/30', '二壘成為真正的得點圈：二壘跑者遇一壘安打衝本壘，跑速 +20（兩出局 +30）；高飛犧牲打三壘跑者回本壘，跑速 +20；兩出局時其他安打後多搶壘（一壘跑者衝三壘、二壘安打一壘跑者衝本壘）跑速 +10'],
  ['2026/11/30', '季賽賽程主客場重新安排：每隊主、客場交替，不會再連續好幾個系列都在客場（進行中的季賽，還沒開打的系列也會自動調整）'],
  ['2026/11/30', '修正比賽最後一球時結果畫面先閃出來又跳回球場的問題；季賽取消提前結束（扣倒），一定打滿九局'],
  ['2026/11/30', '全壘打後只播全壘打動畫，不再接著播每一分的得分動畫'],
  ['2026/11/30', '修正季賽無法釋出球員：改成按兩次「釋出」確認'],
  ['2026/11/30', '季賽新增季末個人獎項與獎金：MVP、最佳投手各 30 萬；打擊王、全壘打王、打點王、盜壘王、勝投王、三振王、防禦率王、救援王各 10 萬；最佳九人、金手套各 5 萬；新人王 10 萬。獎金發給球員所屬球隊。季賽個人成績改為只算例行賽'],
  ['2026/11/30', '最後一個出局後不再直接跳到結果畫面：會停在球場畫面讓你看完最後一球，再按「看比賽結果」'],
  ['2026/11/30', '季賽新增「野手投球」：落後 6 分以上時，可以讓板凳野手上去投球（控球、球威 −8，體力無限，不消耗季賽體力），電腦隊伍也會用；季賽新增延長賽勝利獎金 3 萬'],
  ['2026/11/30', '新增「強振」：打擊時可以選擇用力揮擊，這個打席技巧 −15、力量 +10，三振變多、四壞變少，但長打機會變大'],
  ['2026/11/30', '對電腦的比賽（挑戰模式、季賽）新增守備站位：外野可趨前（範圍下限 −10、上限 −10，傳回內野 +30）或後退（下限 +15、上限 +10）；三壘有人、兩出局前內野可趨前（上下限 −5，滾地球傳本壘 +30）'],
  ['2026/11/30', '第一顆骰子超過 100 時，游標改停在隨機抽到的外野區（左、中、右），說明也會寫出飛向哪裡'],
  ['2026/11/30', '修正：第三個出局的動畫播放時，球場上的守備員、跑者和打者卡會先換成下一個半局；現在會等動畫和換局橫幅播完才切換'],
  ['2026/11/30', '季賽再加特別獎金：再見、滿貫砲、猛打賞、雙響砲、完投、完封、救援成功、阻殺盜壘、大逆轉'],
  ['2026/11/30', '季賽新增兩項門票收入：首打席全壘打（3 萬）、防守三上三下（每局 1 萬）；季賽比賽結束畫面會列出本場收入明細'],
  ['2026/11/30', '擲骰區的外框改成進攻方的顏色（粗框加光暈），左上角標出誰在進攻'],
  ['2026/11/30', '更清楚看出誰在進攻：換半局時跳出「○局上・○○ 進攻」的橫幅，比賽畫面最上方加進攻方色帶，整個畫面也會帶一層很淡的進攻方顏色（先攻紅、後攻藍）'],
  ['2026/11/30', '用詞修正：打向捕手區、超過守備範圍的安打改為「沿著邊線滾出去的安打，捕手來不及處理」'],
  ['2026/11/30', '新增雙殺動畫：二壘補位的野手跳起來閃過滑壘跑者、空中轉傳一壘，附滑壘音效'],
  ['2026/11/30', '季賽選秀與球員市場的「我的名單」會列出每個守位有幾個人會守，並標出還沒有人守的位置和先發／後援人數'],
  ['2026/11/30', '比賽畫面的打者卡加上今天的打擊成績，以及下一棒、再下一棒的技巧、力量、跑速和今天成績，方便決定換投或故意四壞'],
  ['2026/11/29', '中職資料庫用 2026 例行賽真實數據重建：守位改為實際出賽守位、先發／後援照實際使用、技巧力量跑速與控球球威依成績換算；一般模式名單換成今年出賽最多的球員（新開的季賽也一起更新）'],
  ['2026/11/29', '觸擊可以選方向（一壘、捕手前、三壘），會顯示該守備員的範圍與成功率；新增故意四壞；換局選秀加上守備圖；手機上拖拉與捲動更順，換人視窗的按鈕固定在上方'],
  ['2026/11/29', '修正：挑戰模式選秀出現重複球員（季賽球員混入）；劉俊緯守位改為游擊／三壘／二壘、林鋅杰改為後援；換局選秀可看到雙方所有能上場球員的守位、技巧、力量、跑速與投手的剩餘體力、控球、球威'],
  ['2026/11/28', '新增「🐞 回報」按鈕：每個畫面右上角都有，按下會用 Email 寄出問題，遊戲資訊自動附上；遊戲出錯時也會自動跳出回報視窗'],
  ['2026/11/28', '季賽收入調整：取消勝場獎金，改為主場門票較高，並新增盜壘、優質先發收入；後援投手每位打者改扣 2 點體力'],
  ['2026/11/28', '新增季賽模式：六隊選秀經營一整季，月薪與門票收入、每週訓練、投手體力、上下半季冠軍與季後賽，季末調薪與新秀選秀'],
  ['2026/11/28', '觸擊規則統一：新增「偷點」（壘上無人時，打者跑速對守備員肩膀拼內野安打，球點在守備範圍內則肩膀 +30）；強迫取分改為點在範圍外直接得分、範圍內由守方選擇傳本壘或一壘'],
  ['2026/11/28', '新增三人對戰：三隊混戰，1 位玩家對 2 家電腦或 2 位玩家對 1 家電腦；每次選秀輪流換隊先選'],
  ['2026/11/28', '球隊顏色：先攻紅、後攻藍，記分板、打者投手卡、操作區都跟著攻守交換變色'],
  ['2026/11/28', '提前結束規則：打完 4 局領先 10 分、5 局領先 8 分、7 局領先 6 分'],
  ['2026/11/28', '選秀守位與投手類型篩選改成按鈕，一鍵切換'],
  ['2026/11/28', '全壘打甩棒動畫三種，左打自動鏡像'],
  ['2026/11/28', '三振主審動畫五種（拉弓、揮拳、電鋸、指名、旋轉）與音效'],
  ['2026/11/28', '換人改為在球場上拖拉，板凳放旁邊'],
  ['2026/11/28', '手機版面重新排版，比賽時不用上下滑；選秀名單不用左右滑'],
  ['2026/11/28', '玩家防守時新增「投下一位打者」按鈕，可先換人再投'],
  ['2026/11/28', '投手疲勞最低只降到 −10'],
  ['2026/11/28', '骰子跑馬燈條、球場球路動畫、觀眾歡呼與音效'],
  ['2026/11/28', '開場選秀改為卡位制，只端出部分球員'],
  ['2026/11/28', '網站上線：挑戰模式五關、雙人同機、賽後計分與新聞、留言板']];
function updatesCard() {
  const row = u => `<li><span class="mute num">${u[0]}</span> ${esc(u[1])}</li>`;
  return `<div class="card upd"><div class="row" style="justify-content:space-between"><h3 style="margin:0">更新說明</h3><span class="mute">最新更新：${UPDATES[0][0]}</span></div>
  <ul>${UPDATES.slice(0, 3).map(row).join('')}</ul>
  <details><summary>查看全部 ${UPDATES.length} 項更新</summary><ul>${UPDATES.slice(3).map(row).join('')}</ul></details></div>`;
}
function vLevels() {
  const sg = libSel().sg, g = prog(sg);
  return `${top(true)}<h2>${sg ? '三國戰役' : '挑戰模式'}</h2><p class="mute">每一關電腦每次選秀拿到的錢不同。贏了才能挑戰下一關。${sg ? '目前選的是三國武將球池，關卡和進度跟一般挑戰模式分開。' : ''}</p>
  <div class="acts" style="margin:8px 0 12px"><button class="${sg ? '' : 'go'}" data-act="pool-lv" data-v="0">2026 中職挑戰</button><button class="${sg ? 'go' : ''}" data-act="pool-lv" data-v="1">三國戰役</button></div>
  <div class="levels">${LV.map((l, i) => {
    const open = i <= g.unlocked, done = g.won && g.won[i];
    const diff = l.off < 0 ? `電腦少 ${-l.off} 元` : l.off === 0 ? '雙方一樣多' : `電腦多 ${l.off} 元`;
    return `<button class="card lv ${done ? 'done' : ''}" data-act="${open ? 'setup-cpu' : ''}" data-v="${i}" ${open ? '' : 'disabled'}><span class="mute">第 ${i + 1} 關</span><b>${lvName(i, sg)}</b>${sg ? `<span class="mute">對手：${SG_LV[i].foe}</span>` : ''}<span>${diff}</span><span class="mute">${done ? '已過關' : open ? '可挑戰' : '尚未解鎖'}</span></button>`;
  }).join('')}</div>`;
}
/* 球員庫選擇：2026 中職是基本球池，可加選台灣名人堂、日職明星、MLB 明星；三國武將是獨立球池 */
const LIBS = window.YQ_LIBS || {};
function libSel() { const v = ld('yq_libs'); return v && typeof v === 'object' ? { sg: !!v.sg, add: (v.add || []).filter(k => LIBS[k] && k !== 'sg') } : { sg: false, add: [] }; }
function libList() { const L = libSel(); return L.sg ? ['sg'] : ['cpbl'].concat(L.add); }
function poolPicker() {
  const L = libSel(), cnt = k => LIBS[k] ? `${LIBS[k].fielders.length} 野手・${LIBS[k].pitchers.length} 投手` : '';
  return `<div class="poolpick"><b>球員庫</b>
  <div class="acts" style="margin:8px 0"><button type="button" class="${L.sg ? '' : 'go'}" data-act="pool-sg" data-v="0">2026 中職<span>基本球池・100 野手・50 投手</span></button><button type="button" class="${L.sg ? 'go' : ''}" data-act="pool-sg" data-v="1">三國武將（獨立球池）<span>${cnt('sg')}・數值爆走實驗版</span></button></div>
  ${L.sg ? `<p class="mute" style="margin:0">只用三國人物：武將當野手（智力＝技巧、武力＝力量、統率＝守備、速度＝跑速），文官當投手（智力＝控球、政治口才＝球威）。數值誇張，三振區最大到 50。</p>`
    : `<div class="mute">加選（明星球員，多為 3–6 星，主要在第 3、5 局後的選秀登場）：</div><div class="acts" style="margin-top:6px">${['tw', 'jp', 'mlb'].filter(k => LIBS[k]).map(k => `<button type="button" class="${L.add.includes(k) ? 'on' : ''}" data-act="pool-add" data-v="${k}">${L.add.includes(k) ? '✓ ' : ''}${esc(LIBS[k].title)}<span>${cnt(k)}</span></button>`).join('')}</div>`}</div>`;
}
function vSetup() {
  if (G.setup.mode === 'three') {
    const two = G.setup.humans === 2;
    return `${top(true)}<div class="card" style="max-width:560px"><h2>三人對戰</h2>
    <form id="setupForm"><div class="acts" style="margin-bottom:12px"><button type="button" class="${two ? '' : 'go'}" data-act="three-h" data-v="1">1 位玩家對 2 家電腦</button><button type="button" class="${two ? 'go' : ''}" data-act="three-h" data-v="2">2 位玩家對 1 家電腦</button></div>
    <p><label for="n0">玩家一的球隊</label><br><input id="n0" maxlength="10" value="${esc(ld('yq_name') || '我的球隊')}"></p>
    ${two ? `<p><label for="n1">玩家二的球隊</label><br><input id="n1" maxlength="10" value="挑戰者"></p>` : ''}
    <p class="mute">三隊各擲一顆骰子，點數大的先挑打擊順序（上、中、下），選秀 S 型輪流，開場由「上」先選，之後每次選秀換下一隊先選。每局分上、中、下三個半局，每隊打一次、守一次，進攻時輪流遇到另外兩隊。打完 9 局分數最高的獲勝，三隊的錢都一樣。</p>
    ${poolPicker()}<button class="go" type="submit">開始</button></form></div>`;
  }
  const cpu = G.setup.mode === 'cpu';
  return `${top(true)}<div class="card" style="max-width:560px"><h2>${cpu ? `第 ${G.setup.level + 1} 關：${lvName(G.setup.level, libSel().sg)}` : '雙人同機'}</h2>
  <form id="setupForm"><p><label for="n0">${cpu ? '你的球隊名稱' : '玩家一的球隊'}</label><br><input id="n0" maxlength="10" value="${esc(ld('yq_name') || '我的球隊')}"></p>
  ${cpu ? '' : `<p><label for="n1">玩家二的球隊</label><br><input id="n1" maxlength="10" value="挑戰者"></p>`}
  <p class="mute">開場雙方各擲一顆骰子，點數大的人決定先攻或後攻。先攻的一方每次選秀都先選。</p>
  ${poolPicker()}<button class="go" type="submit">開始</button></form></div>`;
}
function vRules() {
  return `${top(true)}<div class="card"><h2>規則說明</h2>
  <h3>打擊：兩顆 100 面骰</h3>
  <p>第一顆 = 骰子 − 投手控球 + 打者技巧，對照投手的點數分布表：落在三振區（或 ≤ 0）三振，落在四壞區保送，其餘落在某位野手的區域。超過 100 直接打到外野（左中右隨機），超過的點數加到第二顆。</p>
  <p>第二顆 = 骰子 − 投手球威 + 打者力量，對照那位野手的守備範圍：範圍內出局（內野封殺、外野接殺）；低於範圍是內野安打或鳥飛安打；高於範圍是飛越內野的一壘安打（打向捕手區則是沿著邊線滾出去、捕手來不及處理的安打）或飛過外野手頭頂的二壘安打；≥ 100 內野是二壘安打（捕手區仍是一壘安打）、外野是全壘打；≤ 0 是被壓制的界外或鳥飛接殺。</p>
  <h3>投手疲勞</h3><p>超過體力後，第 1 位打者控球和球威各扣 10，第 2 位扣 20，依此類推，最低只會降到 −10。</p>
  <h3>跑壘對決</h3><p>跑者骰子 + 跑速，對上守備員骰子 + 肩膀，高者勝，平手算出局。盜三壘捕手 +10；點球傳非封殺壘包時跑者 +20；高飛犧牲打依飛球深度調整外野手肩膀：第二顆骰子比 50 每少 1 點 +2、每多 1 點 −2（越深越容易回來）；二壘跑者觸壘衝三壘也看飛球深度，但基準不同：左外野 60、中外野 50、右外野 40，每少 1 點肩膀 +2、每多 1 點 −2，跑者沒有加成；一壘安打時二壘跑者衝本壘 +20（兩出局 +30）；兩出局時其他安打後多搶壘的跑者 +10；高飛犧牲打三壘跑者回本壘 +20。</p>
  <h3>戰術</h3><p>盜二壘、盜三壘、一三壘雙盜壘（守方選觸殺二壘、傳本壘或不傳球；不傳球時一壘跑者直接上二壘，不記盜壘）、犧牲觸擊、強迫取分、偷點、高飛犧牲打、安打後最前面的跑者多搶一個壘；一壘有人的內野滾地球可抓雙殺：先傳二壘和一壘跑者對決（二遊接球肩膀 +70、一三壘手 +50，失手就是野手選擇全員安全），再轉傳一壘和打者對決（肩膀 +20，左打者離一壘較近，跑者 +5）；三壘有人時進攻方先決定三壘跑者要不要衝本壘（滿壘被迫跑），衝的話防守方可傳本壘，此時第二顆骰子離 50 每差 1 點，守備員肩膀 −1。</p>
  <h3>捕手</h3><p>守位清單裡沒有捕手的人去蹲捕，投手的控球 −5。</p>
  <h3>受傷</h3><p>撲接後擲受傷骰（照原本規則）。另外：投手的四壞裡約一成是觸身球，被打中有 10% 會受傷；盜壘 1%、本壘攻防 1.5%，跑者和觸殺的守備員（盜二壘是游擊手、盜三壘是三壘手、本壘是捕手）各自有這個機率受傷；投手體力條變紅（剩 3 點以下：先發剩 3 人次、後援剩 1 人次）時每位打者 0.2%、體力透支時每位打者 1% 會受傷並立刻換下。帶傷上場（沒人可換）的野手技巧、力量、跑速 −5，投手控球、球威 −3。受傷後休息 1～6 場（1 場 35%、2 場 25%、3 場 17%、4 場 11%、5 場 7%、6 場 5%），休養中的投手體力不恢復。季賽野手連續先發超過 10 場，每多一場受傷機會 +1%（最多 8%），可以開自動輪休；運動傷害醫療團隊讓受傷少休 1 場。
  <h3>季賽模式</h3><p>六隊從 2026 中職 178 位野手、131 位投手中 S 型選秀，名單總人數上限 28 人（野手至少 10、投手至少 7 人，其餘自由分配），月薪總額上限：開季選秀時 700 萬，開季後放寬到 800 萬，之後每年 +50 萬。開局資金 1000 萬，每 4 場發一次薪水（月薪的四分之一），現金變負的就出局。每場依自己球隊的表現賺門票收入，進攻和防守一樣重要。進攻：安打、長打、全壘打、首打席全壘打、得分、盜壘；防守：零失分的局數、三振、雙殺、三上三下、優質先發（先發投滿 6 局、失分 3 分以內）、本壘觸殺跑者 3 萬、壘間傳殺跑者 1.5 萬、撲接成功 1 萬。另有特別獎金：再見 5 萬、滿貫砲 4 萬、猛打賞（單人 3 安）每人 0.7 萬、雙響砲 2 萬、完投 4 萬、完封 8 萬、救援成功 2 萬、阻殺盜壘每次 2 萬、落後 4 分以上逆轉勝 5 萬、延長賽勝利 3 萬，季末另有個人獎項獎金（MVP、最佳投手各 30 萬，各項個人成績王各 10 萬，最佳九人、金手套各 5 萬，新人王 10 萬，發給球員所屬球隊），主場基本門票 17 萬、客場 12 萬，輸贏不影響收入。從第 3 季起，所有比賽收入跟著全聯盟的平均月薪同比例成長（平均月薪比第 2 季開幕時多 10%，收入就多 10%）。一季 120 場全部三連戰，上、下半季各 60 場；兩位半季冠軍加上全年勝率最好的另一隊進季後賽：全年勝率較高的半季冠軍直接進台灣大賽（七戰四勝），另外兩隊打五戰三勝的挑戰賽，半季冠軍先帶 1 勝。同一隊包辦兩個半季冠軍時，全年第 2、3 名打挑戰賽。投手體力：先發出賽每面對一位打者 −1、後援出賽 −3，角色不符（輪值投手後援、牛棚投手先發）每位多 −1；恢復：輪值投手休第 1 天 +8、第 2 天 +10、第 3 天 +12…，牛棚投手每天 +12；上限最高 35。專注投球：防守時可以選，這位打者控球、球威 +2，體力每位多 −3。牛棚熱身：下令扣 1 點、2 個打席後熱好，熱好可待命 5 個打席（之後每 5 個打席自動再扣 1 點），沒熱好就上場前 2 位打者控球、球威 −5；局首換投和受傷換投不罰。比賽中剩下的體力用完後照疲勞規則每位打者 −10。落後 6 分以上時可以讓板凳野手上去投球：控球、球威 −8，體力無限，不消耗季賽體力。干擾投手：打擊前可以選擇纏鬥，這個打席打者技巧 −10、力量 −10，但投手要多消耗 2 點體力（比賽中算面對 3 位打者；季賽體力先發扣 3 點、後援扣 4 點）。撲接：內野球超過守備範圍上限 5 點以內、外野球低於下限或超過上限 5 點以內時，防守方可以選擇撲接，雙方擲骰對決，擊球方加上超出的點數 ×10，擊球方較大就安全（平手算接到）；內野撲接接到後傳一壘時，打者還要和守備員肩膀對決；外野撲接接殺時，三壘跑者不用對決直接回本壘；外野撲接沒接到，二壘安打變三壘安打。撲接後守備員要擲受傷骰：1–70 沒事、71–90 退場、91–95 退場並休息 1 場、96–99 休息 2 場、100 休息 3 場。每週替每位球員的訓練項目擲骰，可能進步或退步。每天最多補進一筆（簽自由球員、簽洋將或交易換來球員）。年齡：24 歲以下不會退步，25–30 歲進步多於退步，31–35 歲退步多於進步，36 歲以上只會退步，每季長一歲。收入分享：每場門票收入 20% 進聯盟基金，每月平均分給六隊。新秀選秀一年兩次：上半季結束時（依上半季戰績）和休賽季（依全年戰績），每一輪都由戰績最差的先選，每次 20 位新秀，每隊最多 3 位，沒被選的新秀離開；新秀第一年訓練進步機會較高。聯盟補助：每月全年戰績最後一名 200 萬、倒數第二名 100 萬。交易：每週可以向一支球隊提出一次交易，每邊最多 3 位球員、可加 300 萬以內現金，交易後兩隊都要符合最低人數、月薪上限、洋將上限和捕手規定；9 月起到季後賽結束禁止交易，休賽季調薪階段可以交易。季末依表現自動調薪（單年最多 ±25%），薪資超過上限要釋出或交易球員。</p>
  <h3>挑戰判決</h3><p>任何跑壘對決（盜壘、傳本壘、觸殺、雙殺跑一壘等）結束後，如果雙方點數相差 10 點以內，被判輸的一方可以挑戰，每隊每場 2 次，挑戰成功不扣次數。挑戰時兩隊重擲一顆骰子，不加跑速和肩膀；原判勝方加上原本贏的點數（例如原本 50 對 70，原判勝方 +20），挑戰方點數較大就推翻判決，平手維持原判。</p>
  <h3>打帶跑</h3><p>一壘有人、二壘沒人時可以選「打帶跑」（兩出局也可以）：投手一出手一壘跑者就起跑，打者技巧 −2、力量 −4。內野滾地球不會被雙殺（跑者安全上二壘）；一壘安打時一壘跑者直接上三壘，二壘安打時直接跑回本壘。風險：三振時跑者要和捕手對決盜二壘，外野飛球被接殺時跑者要和外野手對決趕回一壘（跑者 −20），失敗都會變成雙殺。跑者越快、打者越不是強打者越划算。</p>
  <h3>強振</h3><p>打擊前可以選擇「強振」：這個打席技巧 −15、力量 +10。三振會變多、四壞球變少，但打得出去時長打機會變大。適合兩出局壘上無人、或落後需要長打的時候賭一把。</p>
  <h3>觸擊</h3><p>球隨機點向一壘手、三壘手或捕手，擲一顆骰子（不受任何能力影響）。<b>犧牲觸擊／強迫取分</b>：落在該守備員範圍內，守方可選擇傳一壘，或傳二、三壘、本壘和最前面的跑者對決（非封殺跑者 +20）；落在範圍外則觸擊成功，打者出局、跑者全部推進。<b>偷點</b>（壘上無人）：打者跑速和守備員肩膀對決拼一壘，贏了是內野安打；若落在範圍內代表守備員很快接到球，肩膀 +30。</p>
  <h3>球員庫</h3><p>對電腦、雙人、三人對戰開始前可以選球員庫。2026 中職是基本球池，可以再加選台灣名人堂、日職明星、MLB 明星，這些明星多為 3–6 星，主要在第 3、5 局之後的選秀登場。也可以改選獨立的三國武將球池：武將當野手（智力＝技巧、武力＝力量、統率＝守備範圍、速度＝跑速），文官當投手（智力＝控球、政治口才＝球威），數值比中職誇張很多。季賽模式只用中職球員。</p>
  <h3>選秀</h3><p>開場 15 元，只能選 1–2 星，需要 9 名野手和 3 名投手。第 3 局前 10 元可選到 4 星，第 5、7、9… 局前 10 元可選到最高星級（中職最高 5 星，額外球員庫有 6 星）。每次選秀沒用完的錢會累積到下一次選秀（開場剩下的也算），可以存錢等後面買大牌。星數就是價錢，錢不累積。選秀採 S 型輪流，先攻方先選。</p>
  <h3>換守位</h3><p>外野手換到不熟的外野、內野手換到不熟的內野：下限 +10、上限 −10。內外野互換、捕手與非捕手互換：上下限各扣 20。守備範圍最少保留 40 點。</p>
  <h3>提前結束</h3><p>打完 4 局領先 10 分、打完 5 局領先 8 分、打完 7 局領先 6 分，比賽直接結束。後攻方在該局下半追到這個分差時，比賽立刻結束。</p>
  <h3>三人對戰</h3><p>三隊各擲骰挑打擊順序（上、中、下）。選秀 S 型輪流，每次換一隊先選：開場上→中→下，第 3 局前中→下→上，第 5 局前下→上→中，依此輪替。每局分上、中、下三個半局。奇數局：上打中守、中打下守、下打上守；偶數局反過來，所以每隊每局打一次、守一次，進攻時輪流遇到另外兩隊。打完 9 局分數最高者獲勝；第一名同分時，只有同分的隊伍進延長賽。提前結束看第一名領先第二名的分差。三隊的錢都一樣。</p>
  <h3>延長賽</h3><p>第 10 局起每個半局由上一局最後一棒站上二壘，一直打到分出勝負。</p></div>`;
}

/* ---------- 擲骰決定先後攻 ---------- */
function vCoin() {
  const s = G.s, c = s.coin, P = s.pending, w = P ? P.team : c.winner, hum = s.human[w];
  const SL = s.n === 3 ? ['上（最先打、開場選秀先選）', '中', '下（最後打）'] : ['先攻（選秀先選）', '後攻（最後一局握有再見機會）'];
  const taken = (c.slots || []).map((t, i) => t == null ? '' : `<div>${SL[i].split('（')[0]}：<b>${esc(s.names[t])}</b></div>`).join('');
  return `${top(true)}<div class="card" style="max-width:680px"><h2>擲骰決定${s.n === 3 ? '打擊順序' : '先後攻'}</h2>
  <div class="row" style="gap:24px;margin:10px 0 16px">${E.TEAMS(s).map(t => `<div><div class="mute">${esc(s.names[t])}</div><span class="die ${t === c.rank[0] ? '' : 'r'}">${c.rolls[t]}</span></div>`).join('')}</div>
  ${taken ? `<div style="margin-bottom:10px">${taken}</div>` : ''}
  <p><b>${esc(s.names[w])}</b> 可以選擇${s.n === 3 ? '打擊順序' : '先攻或後攻'}。${s.n === 3 ? '選秀 S 型輪流，開場由「上」先選，之後每次選秀換下一隊先選。' : '先攻的一方每次選秀都先選人。'}</p>
  ${P && hum ? `<div class="acts">${P.free.map(i => `<button class="${i === 0 ? 'go' : ''}" data-act="coin" data-v="${i}">${SL[i]}</button>`).join('')}</div>` : `<p class="mute">電腦正在決定…</p>`}</div>`;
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
  return `<div class="plist">${ids.map(id => { const p = PL[id], ok = can && E.validPick(s, t, id); return prow(p, { price: `${p.st} 元`, btn: ok ? `<button class="go" data-act="pick" data-v="${id}">選</button>` : '' }); }).join('') || '<p class="mute" style="padding:10px">沒有符合的球員</p>'}</div>`;
}
function midRoster(s, t) {   // 換局選秀：列出這隊所有還能上場的人
  const T = s.teams[t], fs = (k, v) => `<span><i>${k}</i>${v}</span>`;
  const line = (lab, id, stats) => { const p = PL[id]; return `<div class="mrow"><b class="ml">${lab}</b><span class="mn"><span class="stars">${stars(p.st)}</span> ${esc(p.n)} <span class="mute">${p.kind === 'P' ? esc(p.ty) : p.pos.join('/')}</span></span><span class="ms">${stats}</span></div>`; };
  const bat = id => fs('技', PL[id].sk) + fs('力', PL[id].pw) + fs('速', PL[id].sp);
  const pit = (id, left) => fs('體', left) + fs('控', PL[id].ctl) + fs('威', PL[id].vel);
  const field = E.SLOTS.filter(k => T.field[k]).map(k => line(ZH[k], T.field[k], bat(T.field[k]))).join('');
  const bench = T.bench.filter(id => PL[id].kind === 'F').map(id => line('板凳', id, bat(id))).join('');
  const cur = T.pitcher ? line('投球中', T.pitcher, pit(T.pitcher, `${Math.max(0, Math.round(PL[T.pitcher].sta - T.bf))}/${PL[T.pitcher].sta}`)) : '';
  const pen = T.pen.map(id => line('牛棚', id, pit(id, PL[id].sta))).join('');
  const SP = { C: [50, 90], '1B': [76, 60], '2B': [63, 42], '3B': [24, 60], SS: [37, 42], LF: [18, 22], CF: [50, 10], RF: [82, 22] };
  const dia = `<div class="subfield mini">${fieldSVG({})}${E.POS.filter(k => T.field[k]).map(k => { const id = T.field[k], p = PL[id], [lo, hi] = E.fieldRange(p, k), warn = !p.pos.includes(k);
    return `<div class="chip f" style="left:${SP[k][0]}%;top:${SP[k][1]}%"><b>${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${hi - lo}</span></div>`; }).join('')}</div>`;
  return `${dia}<div class="mlist"><div class="mh">野手</div>${field}${bench || ''}<div class="mh">投手</div>${cur}${pen || '<div class="mute" style="padding:2px 0">牛棚沒有投手</div>'}</div>`;
}
function rosterBox(s, t) {
  const T = s.teams[t], d = s.draft;
  const list = d.kind === 'open' ? T.picks : d.log.filter(x => x.t === t).map(x => x.id);
  return `<div class="card ${tcls(s, t)}"><div class="row" style="justify-content:space-between"><h3>${esc(s.names[t])}<span class="mute" style="font-size:13px;font-weight:500">・${slotLabel(s, t)}</span></h3><span class="money">${T.money} 元</span></div>
  ${d.kind === 'open' ? budgetLine(s, t) : `<p class="mute">${d.done[t] ? '已結束選秀' : '選秀中'}</p>`}
  ${d.kind === 'open' ? `<div>${list.length ? list.map(id => `<div><span class="stars">${stars(PL[id].st)}</span> ${esc(PL[id].n)} <span class="mute">${PL[id].kind === 'P' ? esc(PL[id].ty) : PL[id].pos.join('/')}</span></div>`).join('') : '<span class="mute">尚未選人</span>'}</div>` : list.length ? `<p class="mute">這次選到：${list.map(id => esc(PL[id].n)).join('、')}</p>` : ''}
  ${d.kind === 'open' ? coverage(s, t) : midRoster(s, t)}</div>`;
}
function budgetLine(s, t) {
  const d = s.draft, T = s.teams[t], left = d.needB[t] + d.needP[t];
  if (!left) return `<p class="mute">已選滿 12 人</p>`;
  const up = T.money - left;
  return `<p>還要買 <b>${left}</b> 人（野手 ${d.needB[t]}、投手 ${d.needP[t]}）<br><span class="${up <= 0 ? 'tired' : 'mute'}">${up <= 0 ? '剩下的錢只夠買 1 星球員' : `剩下的錢最多還能買 ${up} 位 2 星`}</span></p>`;
}
function scarcity(s) {
  const d = s.draft; if (!d.offer) return '';
  const left = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'F');
  const rows = E.POS.map(p => {
    const c = left.filter(id => PL[id].pos.includes(p));
    const cls = c.length === 0 ? 'tired' : c.length === 1 ? 'tired' : '';
    return `<div class="hbar" style="grid-template-columns:5.5em minmax(0,1fr)"><span class="${cls}">${ZH[p]} ${c.length}</span><span class="mute" style="font-size:13px">${c.length ? c.map(id => `${esc(PL[id].n)}${PL[id].st === 2 ? '★★' : ''}`).join('、') : '沒人了，只能找別人代守（守備範圍扣減）'}</span></div>`;
  }).join('');
  const pl = d.offer.filter(id => s.pool.includes(id) && PL[id].kind === 'P').length;
  return `<div class="card"><h3>剩下誰會守</h3><p class="mute" style="font-size:14px">本場開場名單：野手 ${(d.offerSize || E.OFFER).F2 + (d.offerSize || E.OFFER).F1} 人、投手 ${(d.offerSize || E.OFFER).P2 + (d.offerSize || E.OFFER).P1} 人。紅字代表只剩一人或沒人。投手剩 ${pl} 人。</p>${rows}</div>`;
}
function coverage(s, t) {
  const have = s.teams[t].bench.map(id => PL[id]);
  const miss = E.POS.filter(p => !have.some(x => x.pos.includes(p)));
  return miss.length ? `<p class="mute" style="margin-top:8px">還沒有人會守：${miss.map(p => ZH[p]).join('、')}</p>` : '';
}
function vDraft() {
  const s = G.s, d = s.draft, f = G.filter, P = s.pending;
  const turn = P && P.type === 'draft' ? P.team : null;
  const hum = turn != null && s.human[turn];
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all'].concat(['三振王', '三振型', '火球暴投', '精準控球', '軟投', '滾地球高手', '滾地球', '飛球', '平均'].filter(t => (d.offer || s.pool).some(id => s.pool.includes(id) && PL[id].kind === 'P' && PL[id].ty === t)));   // 只列出目前選得到的類型
  const me = turn != null && hum ? turn : (s.human[0] ? 0 : 1), MT = s.teams[me];
  const dstat = `<div class="dstat ${turn == null ? '' : tcls(s, turn)}"><b>${turn == null ? '' : hum ? `輪到 ${esc(s.names[turn])}` : `${esc(s.names[turn])} 選人中…`}</b><span>${esc(s.names[me])}：剩 <b class="num">${MT.money}</b> 元${d.kind === 'open' ? `・還要野手 ${d.needB[me]}、投手 ${d.needP[me]}${MT.money - d.needB[me] - d.needP[me] > 0 ? `・可買 ${MT.money - d.needB[me] - d.needP[me]} 位 2 星` : '・只夠買 1 星'}` : ''}</span></div>`;
  return `${top(true, true)}${dstat}${s.phase === 'draft' && d.kind === 'mid' ? `<div class="midboard">${lineScore(s)}</div>` : ''}
  <div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${esc(d.label)}</h2><span class="mute">${d.kind === 'open' ? '開場只端出部分球員，搶走就沒了' : `本次最高 ${d.maxStar} 星`}・S 型輪流・${esc(s.names[d.first])}先選</span></div>
  <div class="prompt dturn" style="font-size:20px">${turn == null ? '' : hum ? `輪到 <b>${esc(s.names[turn])}</b> 選人` : `${esc(s.names[turn])}（電腦）選人中…`}</div></div>
  <div class="grid2"><div>
    <div class="row" style="margin-bottom:8px">
      <button class="${f.kind === 'F' ? 'go' : ''}" data-act="fk" data-v="F">野手</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="fk" data-v="P">投手</button>
      <select id="fstar" aria-label="星級">${['all', 6, 5, 4, 3, 2, 1].filter(x => x === 'all' || x <= d.maxStar).map(o => `<option value="${o}" ${String(f.star) === String(o) ? 'selected' : ''}>${o === 'all' ? '全部星級' : o + ' 星'}</option>`).join('')}</select>
      <select id="fsort" aria-label="排序">${(f.kind === 'F' ? [['sc', '綜合'], ['sk', '技巧'], ['pw', '力量'], ['sp', '跑速'], ['ar', '肩膀'], ['rng', '守備範圍']] : [['sc', '綜合'], ['ctl', '控球'], ['vel', '球威'], ['sta', '體力']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>依${l}排序</option>`).join('')}</select>
    </div>
    ${hum && !(d.offer || s.pool).some(id => PL[id].kind === f.kind && E.validPick(s, turn, id)) && (d.offer || s.pool).some(id => E.validPick(s, turn, id)) ? `<p class="prompt">${f.kind === 'F' ? '野手已選滿或買不起，請到「投手」分頁選人。' : '投手已選滿或買不起，請到「野手」分頁選人。'} <button class="go" data-act="fk" data-v="${f.kind === 'F' ? 'P' : 'F'}">切換</button></p>` : ''}
    <div class="fchips" role="group" aria-label="${f.kind === 'F' ? '守位' : '類型'}篩選">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="fpos" data-v="${o}">${o === 'all' ? '全部' : f.kind === 'F' ? o : esc(o)}</button>`).join('')}</div>
    <div class="pool scroll">${poolRows(s)}</div>
    ${hum && d.kind === 'mid' ? `<p style="margin-top:10px"><button class="warn" data-act="pass">結束我的選秀</button> <span class="mute">買來的野手先進板凳，比賽中用「換人」上場。</span></p>` : ''}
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
    <td class="l"><select data-lupos="${id}" aria-label="守位">${E.SLOTS.map(k => `<option value="${k}" ${k === pos ? 'selected' : ''}>${ZH[k]}</option>`).join('')}</select></td>
    <td class="num ${warn ? 'tired' : ''}">${rng}</td><td>${p.sk}/${p.pw}/${p.sp}</td>
    <td><button class="ghost" data-act="up" data-v="${i}" aria-label="上移">↑</button><button class="ghost" data-act="down" data-v="${i}" aria-label="下移">↓</button></td></tr>`;
  }).join('');
  const pitchers = [T.pitcher].concat(T.pen);
  return `${top(true)}<h2>${esc(s.names[t])}：排定打序與守位</h2>
  <p class="mute">更換守位會和原本守那裡的人互換。紅色數字代表守不熟悉的位置，守備範圍已經扣減。</p>
  <div class="grid2"><div class="card scroll"><table class="t"><thead><tr><th>棒</th><th class="l">球員</th><th class="l">守位</th><th>守備範圍</th><th>技/力/速</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="card"><h3>先發投手</h3>${pitchers.map(id => `<label style="display:block;padding:6px 0"><input type="radio" name="sp" value="${id}" ${id === L.sp ? 'checked' : ''}> <b>${esc(PL[id].n)}</b> <span class="mute">${esc(PL[id].ty)}・${playerStats(PL[id])}</span></label>`).join('')}
  <div class="row" style="margin-top:12px"><button data-act="luauto">自動排</button><button class="go" data-act="luok">完成，開始比賽</button></div></div></div>`;
}

/* ---------- 比賽 ---------- */
/* 投手體力條：剩餘人次 ÷ 體力，低於 50% 變黃、低於 30% 變紅 */
function staBar(label, rem, max, zone) {
  const f = max > 0 ? Math.max(0, Math.min(1, rem / max)) : 0, cls = zone != null ? (zone >= 2 ? 'sred' : zone === 1 ? 'syel' : '') : f < 0.3 ? 'sred' : f < 0.5 ? 'syel' : '';
  return `<div class="bar ${cls}"><span>${label}</span><u><i style="width:${Math.round(f * 100)}%"></i></u><span class="num">${Math.max(0, rem)}</span></div>`;
}
function bar(label, v) { return `<div class="bar"><span>${label}</span><u><i style="width:${Math.max(0, Math.min(100, v * 2))}%"></i></u><span class="num">${v}</span></div>`; }
const T = () => fast() ? 0.35 : 1;
function diceView() { return window.YQA.panel(G.cur, G.animNow, T()); }
function logText(e) {
  if (e.k === 'pa') return e.bunt ? `${e.batter} ${e.drag ? '偷點' : e.squeeze ? '強迫取分' : '犧牲觸擊'}` : `${e.batter}${e.power ? '（強振）' : e.grind ? '（干擾投手）' : e.hnr ? '（打帶跑）' : ''} 對 ${e.pitcher}${e.focus ? '（專注投球）' : ''}：${e.text}`;
  if (e.k === 'duel') return `${e.what}：${e.runner} ${e.win ? '安全' : '出局'}（${e.ra + e.att} 對 ${e.rd + e.dfn}${e.ovr ? '，挑戰推翻' : ''}）`;
  if (e.k === 'bunt') return `球點向${ZH[e.pos]}（${e.x}，範圍 ${e.lo}–${e.hi}）`;
  return e.text || '';
}
function logCls(e) { return e.k === 'half' || e.k === 'end' || e.k === 'final' ? 'half' : e.k === 'run' ? 'run' : e.k === 'duel' ? (e.win ? 'good' : 'bad') : e.cls || ''; }
function reviewView(s) {
  const R = s.rev, safe = R.win, lab = `判決：${esc(PL[R.runner].n)} ${safe ? '安全' : '出局'}（${R.tot[0]} 對 ${R.tot[1]}）。要挑戰判決嗎？`;
  const btn = t => { const mine = t === R.loser, ok = mine && s.human[t] && s.revLeft[t] > 0;
    return `<button class="${ok ? 'go' : ''}" data-act="rev" data-v="${t}" ${ok ? '' : 'disabled'}>${esc(s.names[t])} 挑戰<small>${mine ? `剩 ${s.revLeft[t]} 次` : '判決對他有利'}</small></button>`; };
  return `<div class="prompt">${lab}</div><div class="acts">${s.human[R.loser] ? `<button data-act="revno">不挑戰，繼續</button>` : ''}${btn(R.off)}${btn(R.def)}</div>
  <p class="mute" style="margin:6px 0 0">挑戰後兩隊重擲一顆骰子，不加跑速和肩膀；原判勝方加上這次贏的點數（${Math.abs(R.tot[0] - R.tot[1])}）。挑戰方點數較大就推翻判決。每隊每場 2 次，挑戰成功不扣次數。${s.human[R.loser] ? '' : '電腦正在考慮要不要挑戰…'}</p>`;
}
function actionsView() {
  const s = G.s, P = s.pending;
  if (s.rev && !G.busy && G.seen >= (s.rev.evn || s.evn)) return reviewView(s);
  if (s.phase === 'final' && !G.busy && G.seen >= s.evn) return `<div class="prompt">比賽結束：${esc(s.names[s.result.winner])} 獲勝</div><div class="acts"><button class="go" data-act="showfinal">看比賽結果</button></div>`;
  if (!P || G.busy) return `<p class="mute">${G.busy ? '…' : ''}</p>`;
  const who = esc(s.names[P.team]);
  if (P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady) {
    const d = E.defT(s);
    return `<div class="prompt">${esc(s.names[d])} 防守：要換投手或調整守備，現在是時機。準備好再投球。</div><div class="acts"><button class="go" data-act="pitchgo">投下一位打者：${esc(PL[E.curBatter(s)].n)}</button>${E.focusOK(s, d) ? `<button data-act="pfocus">🎯 專注投球<small>控球、球威 +${E.FOCUS_UP}・這位打者多耗 ${E.FOCUS_STA} 點體力</small></button>` : ''}<button data-act="ibb">故意四壞<small>直接保送 ${esc(PL[E.curBatter(s)].n)}</small></button></div>${alignCtl(s, d)}`;
  }
  if (!s.human[P.team]) return `<p class="mute">${who}（電腦）思考中…</p>`;
  const lab = { offense: `${who} 進攻：選擇這個打席的動作`, dsteal_def: `${who} 防守：雙盜壘，要怎麼處理？`, bunt_def: `${who} 防守：觸擊球在守備範圍內，要傳哪裡？`, go_def: `${who} 防守：內野滾地球，要傳哪裡？`, go_run: `${who} 進攻：內野滾地球！三壘跑者要衝本壘嗎？`, tag: `${who}：外野接殺，要觸壘起跑嗎？`, extra: `${who}：安打！最前面的跑者要多搶一個壘嗎？`, batter3: `${who}：飛過右外野手頭頂，打者要衝三壘嗎？`, dive: `${who} 防守：強勁擊球，要撲接嗎？` , injsub: `${who}：${P.inj} 受傷退場，選一位板凳野手接替${P.pos}` }[P.type] || '';
  const btn = o => `<button class="${o.a === 'bat' || o.a === true || o.a === 'first' ? 'go' : ''}" data-act="do" data-v='${esc(JSON.stringify(o.a))}'>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.p != null ? `<small>${o.bunt && o.bunt !== 'bunthit' ? '點到範圍外' : '成功率'}約 ${pct(o.p)}</small>` : ''}</button>`;
  return `<div class="prompt">${lab}</div><div class="acts">${P.options.map(btn).join('')}</div>`;
}
function manageBtns() {
  const s = G.s; if (!E.canManage(s) || G.busy) return '';
  const out = [];
  const dT = E.defT(s), DT = s.teams[dT];
  if (s.human[dT] && DT.bf >= PL[DT.pitcher].sta) out.push(`<span class="tired">${s.mode === 'pvp' ? esc(s.names[dT]) + '的' : ''}投手已用完體力，${DT.pen.length ? '建議換投' : '牛棚沒人了，等下次選秀補投手'}</span>`);
  for (const t of E.TEAMS(s)) {
    if (!s.human[t]) continue;
    const T = s.teams[t];
    if (t === E.defT(s) && s.pending && s.pending.type === 'offense' && s.human[s.pending.team]) out.push(`<button data-act="ibb">${s.mode === 'pvp' ? esc(s.names[t]) + '：' : ''}故意四壞</button>`);
    if (E.posPitchOK(s, t) && !E.isPP(T.pitcher)) out.push(`<button data-act="mpp" data-v="${t}">野手投球<small>落後 6 分以上可用</small></button>`);
    if (t === E.defT(s) && T.pen.length) {
      const ws = E.warmOK(s) ? T.pen.map(id => [id, E.warmState(s, t, id)]).filter(x => x[1].st !== 'cold') : [];
      out.push(`<button data-act="mpitch" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + '：' : ''}${E.warmOK(s) ? '換投手／熱身' : '換投手'}（${T.pen.length}）${ws.length ? `<small>${ws.map(([id, w]) => `${esc(PL[id].n)} ${w.st === 'ready' ? '✅熱好' : `🔥差 ${w.need} 打席`}`).join('、')}</small>` : ''}</button>`);
    }
    if (T.bench.filter(id => PL[id].kind === 'F').length || t === E.defT(s)) out.push(`<button data-act="msub" data-v="${t}">${s.mode === 'pvp' ? esc(s.names[t]) + '：' : ''}換人・守位</button>`);
  }
  return out.length ? `<div class="row" style="margin-top:8px">${out.join('')}</div>` : '';
}
function today(s, t, id, lab) {
  const x = s.box.bat[t] && s.box.bat[t][id];
  if (!x || !(x.ab || x.bb)) return `<div class="st td">${lab}：還沒打擊</div>`;
  const ex = [x.hr ? `${x.hr} 轟` : '', x.rbi ? `${x.rbi} 分打點` : '', x.bb ? `${x.bb} 保送` : '', x.k ? `${x.k} 三振` : ''].filter(Boolean).join('・');
  return `<div class="st td">${lab}：${x.ab} 打數 ${x.h} 安打${ex ? '・' + ex : ''}</div>`;
}
function onDeck(s, t, shift) {
  const T = s.teams[t];
  const row = (k, lab) => { const id = T.order[(T.li + k + (shift || 0) + 18) % 9], p = PL[id], x = s.box.bat[t] && s.box.bat[t][id];
    return `<div class="od"><span class="mute">${lab}</span><b>${esc(p.n)}<small class="mute">${p.b === 'L' ? ' 左' : ' 右'}</small></b><span class="odst"><span><i>技</i>${p.sk}</span><span><i>力</i>${p.pw}</span><span><i>速</i>${p.sp}</span><span class="mute">${x && (x.ab || x.bb) ? `${x.h}/${x.ab}` : '—'}</span></span></div>`; };
  return `<div class="ondeck">${row(1, '下一棒')}${row(2, '再下一棒')}</div>`;
}
function alignTag(s, d) {
  if (!E.alignOK(s)) return '';
  const A = E.align(s, d), t = [A.of === 'in' ? '外野趨前' : A.of === 'back' ? '外野後退' : '', A.inf ? '內野趨前' : ''].filter(Boolean);
  return t.length ? `<span class="altag">${t.join('・')}</span>` : '';
}
function alignCtl(s, d) {
  if (!E.alignOK(s) || !s.human[d]) return '';
  const A = E.align(s, d), canIn = s.bases[2] && s.outs < 2;
  const b = (k, v, lab, on, tip) => `<button class="${on ? 'go' : ''}" data-act="align" data-v="${k}:${v}" title="${tip}">${lab}</button>`;
  return `<div class="alctl"><span class="mute">外野</span><span class="seg">${b('of', 'n', '正常', A.of === 'n', '')}${b('of', 'in', '趨前', A.of === 'in', '範圍下限 −10、上限 −10；傳回內野 +30')}${b('of', 'back', '後退', A.of === 'back', '範圍下限 +15、上限 +10')}</span>
  ${canIn ? `<span class="mute">內野</span><span class="seg">${b('inf', '0', '正常', !A.inf, '')}${b('inf', '1', '趨前', A.inf, '範圍上下限 −5；滾地球傳本壘 +30')}</span>` : ''}
  <small class="mute">${A.of === 'in' ? '外野趨前：下限 −10、上限 −10，傳回內野 +30' : A.of === 'back' ? '外野後退：下限 +15、上限 +10' : ''}${A.inf ? `${A.of !== 'n' ? '；' : ''}內野趨前：上下限 −5，傳本壘 +30` : ''}</small></div>`;
}
function lineupView(s, o, d, btId, pt, bfShow, tired) {
  const O = s.teams[o], cur = O.order.indexOf(btId);
  const posOf = id => { const k = Object.keys(O.field).find(k => O.field[k] === id); return k ? ZH[k] : ''; };
  const rows = O.order.map((id, i) => { const p = PL[id], x = s.box.bat[o] && s.box.bat[o][id], on = i === cur, nx = i === (cur + 1) % 9;
    const tdy = x && (x.ab || x.bb) ? `${x.h}/${x.ab}${x.hr ? `・${x.hr}轟` : ''}${x.bb ? `・${x.bb}BB` : ''}` : '—';
    return `<div class="lur ${on ? 'lon' : ''}"><span class="lno">${i + 1}</span><b class="lnm">${esc(p.n)}<small class="mute"> ${p.b === 'L' ? '左' : '右'}・${posOf(id)}</small></b><span class="lst"><i>技</i>${p.sk}<i>力</i>${p.pw}<i>速</i>${p.sp}</span><span class="ltd">${on ? '<em class="lcur">打擊中</em>' : nx ? '<em class="mute">下一棒</em>' : ''} ${tdy}</span></div>`; }).join('');
  return `<div class="card lucard ${tcls(s, o)}"><h3>${esc(s.names[o])} 打線</h3><div class="lulist">${rows}</div></div>
  <div class="card lucard ${tcls(s, d)}"><h3>${esc(s.names[d])} 投手：${esc(pt.n)}</h3><p class="mute" style="margin:0">${esc(pt.ty)}・${pt.role === '野手' ? `${bfShow} 人次・體力無限` : `已面對 ${bfShow}/${pt.sta} 人次`}${tired}・三振 1–${pt.tb.K[1]}・四壞 ${pt.tb.BB[0]}–100・內野 ${zInf(pt.tb)} 點・外野 ${zOf(pt.tb)} 點</p>${zoneStrip(pt.tb)}</div>`;
}
function vPlay() {
  const s = G.s;
  /* 畫面還在播上一個半局的最後動作時，用那個半局結束當下的樣子顯示（引擎已經先換局了） */
  const pe = s.ev.find(e => e.n > G.seen && e.k === 'end' && e.snap), sn = pe && G.seen >= 0 ? pe.snap : null;
  const o = sn ? sn.off : E.offT(s), d = sn ? sn.def : E.defT(s), O = s.teams[o], Dt = s.teams[d];
  const btId = sn ? sn.bt : E.curBatter(s), bt = PL[btId], pt = PL[sn ? sn.p : Dt.pitcher];
  const [ctl, vel, over] = sn ? [Math.max(1, pt.ctl - 10 * Math.min(1, sn.over)), Math.max(1, pt.vel - 10 * Math.min(1, sn.over)), sn.over] : E.fatigue(s, d);
  const fieldIds = sn ? sn.field : Dt.field, bfShow = Math.round(sn ? sn.bf : Dt.bf), outsN = sn ? sn.outs : s.outs, basesV = sn ? sn.bases : s.bases;
  const innLab = sn ? `${sn.inning} 局${sn.hn}` : `${s.inning} 局${halfZh(s)}`;
  const fielders = {}; for (const p of E.POS) fielders[p] = PL[fieldIds[p]].n; fielders.P = pt.n;
  const ballSvg = window.YQA.ballSVG(G.cur, G.animNow, T(), FP, G.cur ? G.cur.n : 0);
  const shown = s.ev.filter(e => e.n <= G.seen).slice(-80).reverse();
  const outs = `<span class="outs">${[0, 1, 2].map(k => `<i class="${k < outsN ? 'on' : ''}"></i>`).join('')}</span>`;
  const tired = over > 0 ? ` <span class="tired">疲勞 −${Math.min(10 * over, 99)}</span>` : '';
  const badC = !sn && E.badCatcher(s, d) ? ` <span class="tired" title="捕手不是專職捕手">非捕手蹲捕 控球 −${E.BAD_C}</span>` : '';
  const vo = sn ? sn.off : s._vo != null && s.order.includes(s._vo) ? s._vo : o, vc = SLOTHEX[slotOf(s, vo)];
  try { document.body.style.setProperty('--offc', vc); document.body.classList.add('offtint'); } catch (e) { }
  return `${top(true, true)}
  <div class="offband" style="--offc:${vc}"><span class="dot"></span><b>${esc(s.names[vo])}</b> 進攻中<span class="mute">・${esc(s.names[vo === o ? d : E.defT(s)])} 防守</span></div>
  <div class="play">
  <div class="a-board">${lineScore(s)}</div>
  <div class="a-sb sbug">${s.order.map(t => `<span class="tchip ${tcls(s, t)} ${o === t ? 'off' : ''}">${esc(s.names[t])} <b class="num">${s.score[t]}</b></span>`).join('')}<span class="inn">${innLab.replace(' ', '')}</span>${outs}</div>
  <div class="a-field field">${fieldSVG({ align: E.alignOK(s) ? E.align(s, d) : null, runners: basesV.map(id => id ? PL[id].n : null), fielders, ballSvg, runColor: SLOTHEX[slotOf(s, o)], fieldColor: SLOTHEX2[slotOf(s, d)] })}
    <div class="sit">${innLab}・出局${outs}${alignTag(s, d)}</div></div>
  <div class="a-who who"><div class="pcard ${tcls(s, o)}"><div class="nm">${esc(bt.n)} <small class="mute">${bt.b === 'L' ? '左打' : '右打'}</small></div>${bar('技巧', bt.sk)}${bar('力量', bt.pw)}${bar('跑速', bt.sp)}</div>
    <div class="pcard ${tcls(s, d)}"><div class="nm">${esc(pt.n)}</div>${bar('控球', ctl)}${bar('球威', vel)}${pt.role === '野手' ? '' : staBar('體力', pt.sta - bfShow, pt.sta, E.staZone(s, d))}<div class="st">${pt.role === '野手' ? `${bfShow} 人次・體力無限` : `${bfShow}/${pt.sta} 人次`}${tired}${badC}</div></div></div>
  <div class="a-dice offdice" style="--offc:${vc}"><span class="offtag">${esc(s.names[vo])} 進攻</span>${diceView()}</div>
  <div class="a-act card ${s.pending ? tcls(s, s.pending.team) : ''}">${actionsView()}${s.rev ? '' : manageBtns()}</div>
  <div class="a-lu">${lineupView(s, o, d, btId, pt, bfShow, tired + badC)}</div>
  <div class="a-tools row"><span class="mute">${esc(s.names[o])} 進攻・${esc(s.names[d])} 防守</span>
    <span class="row"><button class="ghost" data-act="snd">${window.YQA.Snd.on ? '音效：開' : '音效：關'}</button><button class="ghost" data-act="sbg">${window.YQA.Snd.bgOn ? '觀眾加油：開' : '觀眾加油：關'}</button><button class="ghost" data-act="speed">${fast() ? '速度：快' : '速度：一般'}</button></span></div>
  <div class="a-log log" aria-live="polite">${shown.map(e => `<div class="${logCls(e)}">${esc(logText(e))}</div>`).join('')}</div>
  </div>`;
}

/* ---------- 換人對話框 ---------- */
/* ---------- 回報問題（Email） ---------- */
const BUG_MAIL = 'cchengkuang@gmail.com';
function bugInfo() {
  const L = [], s = G.s;
  L.push(`版本：${UPDATES[0][0]}`, `畫面：${G.view}`);
  try { L.push(`裝置：${navigator.userAgent}`, `螢幕：${window.innerWidth}x${window.innerHeight}`); } catch (e) { }
  if (s) {
    L.push(`模式：${s.season ? '季賽' : s.mode}${s.mode === 'cpu' && !s.season ? `（${lvName(s.level, isSG(s))}）` : ''}・階段 ${s.phase}・第 ${s.inning} 局${E.halfName(s)}・${s.outs} 出局`);
    L.push(`比分：${s.order.map(t => `${s.names[t]} ${s.score[t]}`).join('、')}`);
    if (s.pending) L.push(`等待：${s.pending.type}（${s.names[s.pending.team] || ''}）`);
    const ev = s.ev.slice(-10).map(logText).filter(Boolean);
    if (ev.length) L.push('最近事件：', ...ev.map(x => '・' + x));
  }
  if (G.L) { const Lg = G.L; L.push(`季賽：第 ${Lg.year} 季・${Lg.phase}・第 ${Lg.day + 1} 場・現金 ${Math.round(Lg.teams[Lg.human].cash)} 萬・月薪 ${S.payroll(Lg, Lg.human)}`); }
  if (G.lastErr) L.push(`錯誤：${G.lastErr}`);
  return L.join('\n');
}
function bugMailto(info) {
  const body = `發生了什麼事？（請寫在這裡）\n\n\n\n---- 以下是遊戲自動附上的資訊，請不要刪除 ----\n${info}`.slice(0, 1700);
  return `mailto:${BUG_MAIL}?subject=${encodeURIComponent('野球司令 問題回報')}&body=${encodeURIComponent(body)}`;
}
function bugModal() {
  const info = bugInfo();
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>🐞 回報問題</h2>
  ${G.lastErr ? `<p class="tired">遊戲剛剛出錯了，錯誤訊息已經附在下面。</p>` : ''}
  <p>按「用 Email 寄出」會打開你的郵件 App，遊戲資訊已經自動填好，只要寫下發生什麼事再送出就好。</p>
  <p class="mute">打不開郵件 App 的話，按「複製資訊」，再寄到 <b>${BUG_MAIL}</b>。</p>
  <textarea readonly rows="7" style="width:100%;font-size:13px" aria-label="遊戲資訊">${esc(info)}</textarea>
  <div class="row" style="margin-top:12px"><a class="btn go" href="${esc(bugMailto(info))}" target="_blank" rel="noopener">用 Email 寄出</a><button data-act="bugcopy">複製資訊</button><button data-act="close">關閉</button></div></div></div>`;
}
/* ---------- 存檔備份：匯出／匯入（換電腦接著玩） ---------- */
const BK_APP = 'yq-cpbl', BK_KEYS = ['yq_season', 'yq_save', 'yq_prog', 'yq_prog_sg', 'yq_libs', 'yq_name', 'yq_speed', 'yq_snd'];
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
  else throw new Error('不是野球司令的存檔代碼');
  const o = JSON.parse(json);
  if (o.app !== BK_APP || !o.data) throw new Error('這不是這個版本的存檔');
  return o;
}
async function bkImport(code) {
  try {
    const o = await bkRead(code);
    for (const k of BK_KEYS) { if (o.data[k] != null) localStorage.setItem(k, o.data[k]); else localStorage.removeItem(k); }
    G.L = loadL(); G.L0 = null; G.modal = null; G.view = 'home';
    toast(`已匯入 ${new Date(o.at).toLocaleString()} 的存檔`);
  } catch (e) { G.bk = Object.assign(G.bk || {}, { err: '匯入失敗：' + (e.message || e) }); render(); }
}
function bkModal() {
  const b = G.bk || {};
  const L = loadL(), sv0 = ld('yq_save');
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>💾 存檔備份</h2>
  <p>遊戲進度存在這台裝置的瀏覽器裡，換電腦不會自動同步。要在另一台電腦接著玩：在這裡匯出，到另一台電腦的「存檔備份」匯入。</p>
  <p class="mute">目前存檔：${L ? `季賽 ${esc(L.teams[L.human].name)} 第 ${L.year} 季` : '沒有季賽'}${sv0 ? `、進行中的比賽 ${esc(sv0.names[0])} 對 ${esc(sv0.names[1])}` : ''}</p>
  <h3>匯出</h3>
  <div class="row"><button class="go" data-act="bkdl" ${b.code ? '' : 'disabled'}>下載存檔檔案</button><button data-act="bkcopy" ${b.code ? '' : 'disabled'}>複製存檔代碼</button></div>
  <textarea id="bkout" readonly rows="3" style="width:100%;font-size:12px;margin-top:8px" aria-label="存檔代碼">${b.code ? esc(b.code) : '產生中…'}</textarea>
  <p class="mute">下載不了或複製不了的話，可以直接全選上面的代碼，用 Email 或 LINE 傳給自己。</p>
  <h3>匯入</h3>
  <p class="tired">匯入會覆蓋這台裝置目前的所有進度。</p>
  <div class="row"><label class="btn">選擇存檔檔案<input type="file" id="bkfile" accept=".txt,text/plain" style="display:none"></label></div>
  <textarea id="bkin" rows="3" style="width:100%;font-size:12px;margin-top:8px" placeholder="或把存檔代碼貼在這裡" aria-label="貼上存檔代碼"></textarea>
  ${b.err ? `<p class="tired">${esc(b.err)}</p>` : ''}
  <div class="row" style="margin-top:12px"><button class="go" data-act="bkimp">匯入貼上的代碼</button><button data-act="close">關閉</button></div></div></div>`;
}
function modalView() {
  const m = G.modal; if (!m) return '';
  if (m.kind === 'pinfo') return pinfoModal(m);
  if (m.kind === 'bug') return bugModal();
  if (m.kind === 'backup') return bkModal();
  const s = G.s, T = s.teams[m.t];
  if (m.kind === 'pitch') {
    const wm = E.warmOK(s), top = !s.hs || s.pa === s.hs.pa, nW = wm ? T.pen.filter(id => E.warmState(s, m.t, id).st !== 'cold').length : 0;
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}：換投手</h2>
    <p class="mute">現在是 ${esc(PL[T.pitcher].n)}，已面對 ${Math.round(T.bf)}/${PL[T.pitcher].sta} 人次。換下的投手不能再上場。</p>
    ${wm ? `<p class="mute sm">🔥 熱身：下令扣 1 點體力，${E.WARM_NEED} 個打席後熱好；熱好可以待命 ${E.WARM_KEEP} 個打席，之後每 ${E.WARM_KEEP} 個打席自動再扣 1 點，直到上場或叫他坐下。沒熱好就上場，差幾個打席就有幾位打者控球、球威 −${E.COLD_PEN}（冷的投手 ${E.WARM_NEED} 位）。${top ? '<b>現在是局首，換投不用熱身。</b>' : ''}同時最多 ${E.WARM_MAX} 人。</p>` : ''}
    <div class="scroll"><table class="t"><thead><tr><th class="l">投手</th><th class="l">類型</th><th>體力</th><th>控球</th><th>球威</th><th>三振區</th><th>四壞區</th><th>內野</th><th>外野</th>${wm ? '<th>熱身</th>' : ''}<th></th></tr></thead><tbody>
    ${T.pen.map(id => { const p = PL[id], w = wm ? E.warmState(s, m.t, id) : null;
      const wcell = !wm ? '' : `<td>${w.st === 'ready' ? `<span class="pos">✅ 熱好（再 ${w.left} 打席續扣）</span>` : w.st === 'warming' ? `🔥 熱身中（差 ${w.need} 打席）` : `<span class="mute">❄️ 冷</span>`} ${w.st === 'cold' ? `<button data-act="pwarm" data-v="${id}" ${nW >= E.WARM_MAX ? 'disabled' : ''}>熱身</button>` : `<button data-act="psit" data-v="${id}">坐下</button>`}</td>`;
      return `<tr><td class="l"><span class="stars">${stars(p.st)}</span> ${esc(p.n)}</td><td class="l">${esc(p.ty)}</td><td>${p.sta}</td><td>${p.ctl}</td><td>${p.vel}</td><td>1–${p.tb.K[1]}</td><td>${p.tb.BB[0]}–100</td><td>${zInf(p.tb)}</td><td>${zOf(p.tb)}</td>${wcell}<td><button class="go" data-act="dopitch" data-v="${id}">上場${wm && !top && w.st !== 'ready' ? `<small>前 ${w.st === 'warming' ? w.need : E.WARM_NEED} 人 −${E.COLD_PEN}</small>` : ''}</button></td></tr>`; }).join('')}
    </tbody></table></div><p style="margin-top:12px"><button data-act="close">取消</button></p></div></div>`;
  }
  if (m.kind === 'pp') {
    const fs = T.bench.filter(id => PL[id].kind === 'F');
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>${esc(s.names[m.t])}：野手投球</h2>
    <p class="mute">從板凳挑一位野手上去投球。野手投手的控球、球威都是 −8，體力無限，不會消耗季賽體力。換下的投手不能再上場；之後還是可以從牛棚換真正的投手。</p>
    <div class="plist">${fs.map(id => prow(PL[id], { btn: `<button class="go" data-act="dopp" data-v="${id}">上去投</button>` })).join('') || '<p class="mute">板凳沒有野手</p>'}</div>
    <p style="margin-top:12px"><button data-act="close">取消</button></p></div></div>`;
  }
  const posOf = id => Object.keys(T.field).find(k => T.field[k] === id);
  const bench = T.bench.filter(id => PL[id].kind === 'F');
  const SPOT = { C: [50, 91], '1B': [73, 62], '2B': [62, 45], '3B': [27, 62], SS: [38, 45], LF: [20, 27], CF: [50, 14], RF: [80, 27], DH: [14, 91] };
  const chip = (id, i) => {
    const p = PL[id], pos = posOf(id), on = s.bases.indexOf(id), [x, y] = SPOT[pos];
    const warn = pos !== 'DH' && !p.pos.includes(pos);
    return `<div class="chip f${G.sel === 'f' + i ? ' sel' : ''}" style="left:${x}%;top:${y}%" data-act="slot" data-v="${i}" data-drag="f${i}" data-drop="${i}">
      <b>${i + 1}. ${esc(p.n)}</b><span class="${warn ? 'tired' : ''}">${ZH[pos].replace('手', '')}${pos !== 'DH' ? ' ' + rngW(p, pos) : ''}</span>
      <span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span>${on >= 0 && m.t === E.offT(s) ? `<i class="onb">在${E.BASE_ZH[on]}</i>` : ''}</div>`;
  };
  return `<div class="modal" role="dialog" aria-modal="true"><div class="card subcard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(s.names[m.t])}：換人・守位</h2><button class="go" data-act="close">完成</button></div>
  <p class="mute" style="margin:6px 0 10px;font-size:14px">把板凳球員拖到場上的人身上就是換人（代打、代跑、代守）；場上兩人互拖是交換守位。手機上請按住球員一下再拖，直接滑動是捲動畫面；也可以先點一下、再點目標。換下的人不能再上場。數字是 技/力/速/肩，紅字代表守不熟的位置。</p>
  <div class="subgrid"><div class="subfield">${fieldSVG({})}${T.order.map(chip).join('')}</div>
  <div class="bench"><h3>板凳</h3>${bench.length ? bench.map(id => { const p = PL[id]; return `<div class="chip b${G.sel === 'b' + id ? ' sel' : ''}" data-act="bsel" data-v="${id}" data-drag="b${id}"><b><span class="stars">${stars(p.st)}</span> ${esc(p.n)}</b><span>${p.pos.join('/')}</span><span class="mute">${p.sk}/${p.pw}/${p.sp}/${p.ar}</span></div>`; }).join('') : '<p class="mute">板凳沒有野手。選秀時買的野手會在這裡。</p>'}</div></div>
  </div></div>`;
}

/* ---------- 賽後 ---------- */
function boxTables(s, t) {
  const B = s.box.bat[t], P = s.box.pit[t];
  const posNow = id => { const k = Object.keys(s.teams[t].field).find(k => s.teams[t].field[k] === id); return k ? ZH[k] : '替補'; };
  const tot = { ab: 0, h: 0, d: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 };
  const rows = Object.entries(B).map(([id, x]) => { for (const k in tot) tot[k] += x[k]; return `<tr><td class="l">${esc(PL[id].n)} <span class="mute">${posNow(id)}</span></td><td>${x.ab}</td><td>${x.h}</td><td>${x.d}</td><td>${x.hr}</td><td>${x.rbi}</td><td>${x.r}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.sb}</td></tr>`; }).join('');
  const prow = Object.entries(P).filter(([, x]) => x.bf > 0).map(([id, x]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${E.ip(x.outs)}</td><td>${x.bf}</td><td>${x.h}</td><td>${x.r}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.hr}</td></tr>`).join('');
  return `<div class="card ${tcls(s, t)}"><h3>${esc(s.names[t])}</h3><div class="scroll"><table class="t"><thead><tr><th class="l">打者</th><th>打數</th><th>安打</th><th>二安</th><th>全壘打</th><th>打點</th><th>得分</th><th>四壞</th><th>三振</th><th>盜壘</th></tr></thead><tbody>${rows}
  <tr><td class="l"><b>合計</b></td><td>${tot.ab}</td><td>${tot.h}</td><td>${tot.d}</td><td>${tot.hr}</td><td>${tot.rbi}</td><td>${tot.r}</td><td>${tot.bb}</td><td>${tot.k}</td><td>${tot.sb}</td></tr></tbody></table></div>
  <div class="scroll" style="margin-top:10px"><table class="t"><thead><tr><th class="l">投手</th><th>局數</th><th>打者</th><th>安打</th><th>失分</th><th>四壞</th><th>三振</th><th>全壘打</th></tr></thead><tbody>${prow}</tbody></table></div></div>`;
}
function revCard(s, i) {
  if (i < 0) return '';
  const r = S.revenueOf(s, i), P = S.PAY, it = [];
  const add = (lab, n, per, v) => { if (v) it.push(`<span>${lab}${n != null ? ` ×${n}` : ''} <b class="num">${Math.round(v * 10) / 10}</b></span>`); };
  add(r.home ? '主場門票' : '客場門票', null, null, r.parts.base);
  add('一壘安打', r.single, P.single, r.parts.single); add('長打', r.xbh, P.xbh, r.parts.xbh); add('全壘打', r.hr, P.hr, r.parts.hr);
  add('首打席全壘打', r.leadhr, P.leadhr, r.parts.leadhr); add('得分', r.run, P.run, r.parts.run); add('盜壘', r.sb, P.sb, r.parts.sb);
  add('三振', r.k, P.k, r.parts.k); add('雙殺', r.dp, P.dp, r.parts.dp); add('三上三下', r.p123, P.p123, r.parts.p123); add('優質先發', null, P.qs, r.parts.qs);
  add('再見', null, 0, r.parts.walkoff); add('滿貫砲', r.gslam, 0, r.parts.gslam); add('猛打賞', r.multi3, 0, r.parts.multi3); add('雙響砲', r.multihr, 0, r.parts.multihr);
  add('完投', null, 0, r.parts.cg); add('完封', null, 0, r.parts.sho); add('救援成功', null, 0, r.parts.save); add('阻殺盜壘', r.cs, 0, r.parts.cs); add('本壘觸殺', r.hout, P.hout, r.parts.hout); add('壘間傳殺', r.tout, P.tout, r.parts.tout); add('撲接成功', r.dive, P.dive, r.parts.dive); add('零失分局', r.hold, P.hold, r.parts.hold); add('大逆轉', null, 0, r.parts.comeback); add('延長賽勝利', null, 0, r.parts.xwin);
  if (r.cheer) { add('📣 啦啦隊收入加倍', null, 0, r.parts.cheer); add('📣 啦啦隊費用', null, 0, r.parts.cheerCost); }
  return `<div class="card revc"><div class="row" style="justify-content:space-between"><h3 style="margin:0">本場門票收入</h3><b class="money">${r.total} 萬</b></div><div class="revi">${it.join('')}</div></div>`;
}
function vSFinal() {
  const s = G.s, r = s.result, n = E.news(s), w = r.winner, me = s.human.indexOf(true), won = w === me;
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">${r.innings} 局提前結束</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${won ? '勝利！' : '落敗'} ${esc(s.names[0])} ${r.score[0]} : ${r.score[1]} ${esc(s.names[1])}</h1>
  ${lineScore(s)}${revCard(s, me)}<div class="row" style="margin:14px 0"><button class="go" data-act="sback">回到季賽</button><span class="mute">今天其他比賽會在回到季賽時一起結算。</span></div>
  <article class="news"><div class="by">野球司令新聞網</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">比賽紀錄</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}
function vFinal() {
  if (G.s.season) return vSFinal();
  const s = G.s, r = s.result, n = E.news(s), w = r.winner;
  const cpu = s.mode === 'cpu', won = cpu && w === 0, nextLv = s.level + 1, three = s.mode === 'three';
  const podium = three ? `<div class="podium">${r.rank.map((t, i) => `<div class="pd ${tcls(s, t)}"><span class="mute">第 ${i + 1} 名${s.human[t] ? '・玩家' : '・電腦'}</span><b>${esc(s.names[t])}</b><span class="num">${r.score[t]} 分</span></div>`).join('')}</div>` : '';
  return `${top(true)}${r.mercy ? `<p class="tag" style="margin-bottom:6px">${r.innings} 局提前結束</p>` : ''}<h1 style="font-size:clamp(30px,5vw,48px)">${cpu ? (won ? `${lvName(s.level, isSG(s))}過關！` : `${lvName(s.level, isSG(s))}落敗`) : three ? `三人對戰冠軍：${esc(s.names[w])}` : `${esc(s.names[w])}獲勝`}</h1>
  ${podium}${lineScore(s)}
  <div class="row" style="margin:14px 0">${cpu && won && nextLv < 5 ? `<button class="go" data-act="setup-cpu" data-v="${nextLv}">挑戰下一關：${lvName(nextLv, isSG(s))}</button>` : ''}
  ${cpu && won && nextLv >= 5 ? `<span class="money">五關全破，宇宙冠軍！</span>` : ''}
  ${cpu ? `<button class="${won ? '' : 'go'}" data-act="setup-cpu" data-v="${s.level}">再打一次${lvName(s.level, isSG(s))}</button>` : three ? `<button class="go" data-act="setup-three">再來一場三人對戰</button>` : `<button class="go" data-act="setup-pvp">再來一場</button>`}
  <button data-act="home">回首頁</button></div>
  <article class="news"><div class="by">野球司令新聞網・${new Date().toLocaleDateString('zh-TW')}</div><h2>${esc(n.head)}</h2>${n.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>
  <h2 style="margin-top:20px">比賽紀錄</h2><div class="grid2">${s.order.map(t => boxTables(s, t)).join('')}</div>`;
}

/* ---------- 留言板 ---------- */
function vBoard() {
  const list = G.bugs;
  const can = G.db && G.uid && G.canWrite;
  return `${top(true)}<div class="grid2"><div class="card"><h2>留言板・回報 Bug</h2>
  ${can ? `<form id="bugForm"><label for="bugText">遇到的問題或建議（請描述在哪個畫面、做了什麼）</label><textarea id="bugText" maxlength="600"></textarea><p style="margin-top:8px"><button class="go" type="submit">送出</button></p></form>`
    : `<p class="mute">${G.db ? '你目前的權限只能閱讀留言，無法送出。' : '留言板需要登入 Claude，並由網站擁有者分享給你「可參與」的權限才能使用。'}</p>`}
  </div><div class="card"><h3>最新留言</h3>${list == null ? `<p class="mute">${G.db ? '讀取中…' : '目前無法連線到留言板。'}</p>` : list.length ? list.map(m => `<div class="msg"><div class="meta">${esc(G.names[m.u] || '玩家')}・${new Date(m.t).toLocaleString('zh-TW')}${G.admin ? ` <button class="ghost" data-act="delbug" data-u="${esc(m.u)}" data-t="${m.t}">刪除</button>` : ''}</div><div>${esc(m.text)}</div></div>`).join('') : '<p class="mute">還沒有留言。</p>'}</div></div>`;
}

/* ---------- 後台 ---------- */
const avgT = (x, k) => x.team.reduce((a, t) => a + (t[k] || 0), 0) / x.team.length;
function vAdmin() {
  const A = G.adminData;
  if (!A) return `${top(true)}<h2>後台</h2><p class="mute">讀取中…</p>`;
  if (A.err) return `${top(true)}<h2>後台</h2><p class="mute">${esc(A.err)}</p>`;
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
  return `${top(true)}<div class="row" style="justify-content:space-between"><h2 style="margin:0">後台</h2><button data-act="adminload">重新整理</button></div>
  <p class="mute">只統計有寫入權限的玩家（網站擁有者、編輯者，以及被分享「可參與」權限的人）。</p>
  <div class="kpis" style="margin:12px 0">
    <div class="kpi"><b>${A.visitors}</b>來訪玩家</div><div class="kpi"><b>${A.visits}</b>總造訪次數</div><div class="kpi"><b>${n}</b>完成比賽</div>
    <div class="kpi"><b>${per(x => avgT(x, 'r'))}</b>每隊每場得分</div><div class="kpi"><b>${per(x => avgT(x, 'hr'))}</b>每隊每場全壘打</div>
    <div class="kpi"><b>${per(x => avgT(x, 'k'))}</b>每隊每場三振</div><div class="kpi"><b>${per(x => avgT(x, 'bb'))}</b>每隊每場四壞</div>
    <div class="kpi"><b>${per(x => x.inn)}</b>平均局數</div><div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.inn > 9).length / n) + '%' : '—'}</b>延長賽比例</div>
    <div class="kpi"><b>${n ? Math.round(100 * g.filter(x => x.mercy).length / n) + '%' : '—'}</b>提前結束比例</div><div class="kpi"><b>${per(x => x.mins || 0, 0)}</b>平均分鐘</div>
  </div>
  <div class="grid2"><div class="card"><h3>各關卡戰績（玩家勝率）</h3><div class="scroll"><table class="t"><thead><tr><th class="l">關卡</th><th>場數</th><th>玩家勝率</th><th>玩家平均得分</th><th>電腦平均得分</th></tr></thead><tbody>${lvRows}<tr><td class="l">雙人同機</td><td>${g.filter(x => x.mode === 'pvp').length}</td><td>—</td><td></td><td></td></tr><tr><td class="l">三人對戰</td><td>${g.filter(x => x.mode === 'three').length}</td><td>${(() => { const t3 = g.filter(x => x.mode === 'three'); return t3.length ? Math.round(100 * t3.filter(x => x.humanWin).length / t3.length) + '%' : '—'; })()}</td><td></td><td></td></tr></tbody></table></div></div>
  <div class="card"><h3>最常被選的球員</h3>${topPick.length ? topPick.map(([id, c]) => `<div class="hbar"><span>${esc(PL[id].n)}</span><i style="width:${100 * c / maxP}%"></i><span class="num">${c}</span></div>`).join('') : '<p class="mute">還沒有資料</p>'}</div>
  <div class="card"><h3>打者（10 打數以上，依打擊率）</h3><div class="scroll"><table class="t"><thead><tr><th class="l">球員</th><th>星</th><th>打數</th><th>打擊率</th><th>全壘打</th><th>四壞</th><th>三振</th></tr></thead><tbody>${batRows.map(([id, b]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${b.ab}</td><td>${(b.h / b.ab).toFixed(3)}</td><td>${b.hr}</td><td>${b.bb}</td><td>${b.k}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card"><h3>投手（面對 10 人次以上，依每 9 局失分）</h3><div class="scroll"><table class="t"><thead><tr><th class="l">投手</th><th>星</th><th>局數</th><th>每9局失分</th><th>三振</th><th>四壞</th></tr></thead><tbody>${pitRows.map(([id, p]) => `<tr><td class="l">${esc(PL[id].n)}</td><td>${PL[id].st}</td><td>${E.ip(p.outs)}</td><td>${(27 * p.r / Math.max(1, p.outs)).toFixed(2)}</td><td>${p.k}</td><td>${p.bb}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div class="card" style="margin-top:16px"><h3>最近 20 場</h3><div class="scroll"><table class="t"><thead><tr><th class="l">時間</th><th class="l">模式</th><th>比分</th><th>局數</th><th>結果</th></tr></thead><tbody>${g.slice().sort((a, b) => b.t - a.t).slice(0, 20).map(x => `<tr><td class="l">${new Date(x.t).toLocaleString('zh-TW')}</td><td class="l">${x.mode === 'cpu' ? LV[x.level].name : x.mode === 'three' ? '三人對戰' : '雙人'}</td><td class="num">${x.score.join(':')}</td><td>${x.inn}</td><td>${x.mode === 'cpu' || x.mode === 'three' ? (x.humanWin ? '玩家勝' : '電腦勝') : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
}

/* ---------- 季賽模式 ---------- */
const S = window.YQS;
const TRAIN_OPT = k => k === 'F' ? S.TRAIN_F : S.TRAIN_P;
const money = x => `${Math.round(x).toLocaleString('zh-TW')} 萬`;
function saveL() { if (G.L) sv('yq_season', G.L); }
function loadL() { const L = ld('yq_season'); if (L && L.v === 1) { S.mgmtFix(L); S.apply(L); if (S.fixSchedule(L)) sv('yq_season', L); return L; } return null; }
function myT() { return G.L.teams[G.L.human]; }
const TN = t => esc(G.L.teams[t].name);
function dayLabel(L, plain) {
  if (L.phase === 'regular') { const mw = S.monthWeek(L.day); return plain ? `第 ${L.year} 季・${S.dayText(L.day)}` : `第 ${L.year} 季・<b class="mw">${S.dayText(L.day)}</b>・例行賽第 ${L.day + 1}／${S.DAYS} 場・${S.tradeOpen(L) ? '交易開放中（9 月截止）' : '已過交易截止日'}`; }
  if (L.phase === 'tiebreak') return `第 ${L.year} 季・半季冠軍加賽`;
  if (L.phase === 'playoff') return `第 ${L.year} 季・季後賽`;
  if (L.phase === 'offseason') return `第 ${L.year} 季結束・休賽季`;
  if (L.phase === 'draft') return L.draft.kind === 'main' ? `第 ${L.year} 季・開季選秀` : L.draft.kind === 'mid' ? `第 ${L.year} 季・季中新秀選秀` : `休賽季・新秀選秀`;
  return '';
}
/* ---------- 季賽存檔：每月自動存檔（保留最近 3 個）＋手動存檔 1 格；資金警示 ---------- */
const CK_KEY = 'yq_ckpt', MS_KEY = 'yq_msave';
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
  if (!x || !x.data) return toast('找不到這個存檔');
  const L = x.data; S.mgmtFix(L); S.apply(L); G.L = L; G.s = null; G.sv = 'hub'; G.ckAsk = null; saveL(); render(); toast(`已讀取：${x.label}`);
}
function saveCard() {
  const L = G.L, ck = (ld(CK_KEY) || []).filter(x => x && x.data), ms = ld(MS_KEY);
  const row = (x, v) => `<div class="prow"><div class="nm"><b>${esc(x.label)}</b> <span class="mute">現金 ${money(x.cash)}・${new Date(x.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 存</span></div><div><button data-act="sload" data-v="${v}">${G.ckAsk === v ? '確定讀取？目前進度會被蓋掉' : '讀取'}</button></div></div>`;
  return `<div class="card"><h3 style="margin:0 0 6px">💾 存檔</h3><p class="mute">遊戲平常就會自動保存目前進度；另外每個月（16 場）自動存一個存檔點，保留最近 3 個，資金用盡時可以讀回去重來。也可以自己存一格手動存檔。</p>
  <div class="row">${L.phase !== 'over' ? `<button class="go" data-act="ssave">手動存檔（覆蓋上一次）</button>` : ''}<button data-act="srestart">${G.rstAsk ? '確定放棄？再按一次' : '🔄 放棄這個季賽，重新開始'}</button></div>
  ${G.rstAsk ? '<p class="tired">放棄前會把目前進度存成一個自動存檔點，之後想回來可以從這裡讀取。</p>' : ''}
  <div class="plist" style="margin-top:8px">${ms && ms.data ? row(ms, 'm') : '<p class="mute">還沒有手動存檔。</p>'}${ck.map((x, i) => row(x, 'a' + i)).join('') || '<p class="mute">還沒有自動存檔點，打滿一個月就會出現。</p>'}</div></div>`;
}
function seasonTop() {
  const L = G.L, T = myT(), t = L.human, cap = S.curCap(L), pay = S.payroll(L, t), R = L.rec && L.rec.year[t];
  return `${top(true, true)}<div class="card sbar"><div><b style="font-size:18px">${TN(t)}</b> <span class="mute">${dayLabel(L)}</span></div>
  <div class="row"><span>現金 <b class="money ${T.cash < pay / 2 ? 'tired' : ''}">${money(T.cash)}</b></span><span>月薪 <b class="num ${pay > cap ? 'tired' : ''}">${pay}</b>／上限 ${cap} 萬</span><span class="mute">每週發薪 ${money(pay / 4)}</span>${R ? `<span>戰績 <b class="num">${R.w}-${R.l}</b></span>` : ''}</div></div>
  ${L.phase !== 'draft' && L.phase !== 'over' && cashZone(T.cash) ? `<div class="card warnc ${cashZone(T.cash) === 2 ? 'danger' : ''}">${cashZone(T.cash) === 2 ? `⚠️ <b>資金危險：只剩 ${money(T.cash)}</b>。現金變成負的就會經營結束！建議先關掉啦啦隊、解約教練，或釋出高薪球員；也可以先手動存檔。` : `⚠️ <b>資金偏低：${money(T.cash)}</b>，請小心理財，留意每週薪水和維護費（每週約 ${money(S.payroll(L, t) / 4 + S.upkeep(L, t))}）。`}</div>` : ''}
  ${L.phase !== 'draft' && L.phase !== 'over' ? `<div class="row stabs">${[['hub', '總覽'], ['roster', '陣容與訓練'], ['market', '球員市場'], ['stats', '戰績與排行'], ['mgmt', '球隊管理']].map(([k, l]) => `<button class="${G.sv === k ? 'go' : ''}" data-act="sv" data-v="${k}">${l}</button>`).join('')}</div>` : ''}`;
}
function vSeason() {
  const L = G.L;
  if (!L) return vSeasonSetup();
  if (L.phase === 'draft') return vSDraft();
  if (L.phase === 'over') return `${seasonTop()}<div class="card" style="max-width:640px"><h2>經營結束</h2><p>${TN(L.human)}在第 ${L.over.year} 季資金用盡（${money(L.over.cash)}），球隊被聯盟接管。</p>
    <p class="mute">歷年成績：${L.hist.length ? L.hist.map(h => `第 ${h.year} 季 ${h.rec[L.human][0]}-${h.rec[L.human][1]}${h.champ === L.human ? '（總冠軍）' : ''}`).join('、') : '無'}</p><button class="go" data-act="snew">重新開始季賽</button></div>${saveCard()}`;
  const v = G.sv || 'hub';
  if (v === 'roster') return seasonTop() + vSRoster();
  if (v === 'market') return seasonTop() + vSMarket();
  if (v === 'stats') return seasonTop() + vSStats();
  if (v === 'mgmt') return seasonTop() + vSMgmt();
  if (L.phase === 'offseason') return seasonTop() + vSOff();
  return seasonTop() + vSHub();
}
function vSeasonSetup() {
  const pickT = Math.min(S.NT - 1, +ld('yq_steam') || 0);
  return `${top(true)}<div class="card" style="max-width:640px"><h2>季賽模式</h2>
  <form id="seasonForm"><p><label>選擇你要經營的球隊</label></p>
  <div class="steam" role="radiogroup" aria-label="選擇球隊">${S.TEAM_NAMES.map((n, i) => `<label class="dchip"><input type="radio" name="steam" value="${i}"${i === pickT ? ' checked' : ''}> ${esc(n)}${S.DIVS ? ` <span class="mute sm">${esc(S.DIVS[S.divOf(i)].n)}</span>` : ''}</label>`).join(' ')}</div>
  <p><label for="sn0">球隊名稱（想改名再填，空白就用原本的隊名；之後也可以在「球隊管理 → 難度與戰術」改）</label><br><input id="sn0" maxlength="16" value="" placeholder="空白＝使用所選球隊的原名"></p>
  <p><label>難度</label><br>${S.DIFF_N.map((n, i) => `<label class="dchip"><input type="radio" name="sdiff" value="${i}" ${i === (+ld('yq_diff') || 0) ? 'checked' : ''}> ${n}</label>`).join(' ')}</p>
  <p class="mute sm">${DIFF_DESC.join('<br>')}</p>
  <ul class="mute" style="line-height:1.8">
    <li>六隊用 2026 中職 178 位野手、131 位投手 S 型選秀，名單總人數上限 ${S.MAXT} 人，至少野手 ${S.MINF}、投手 ${S.MINP} 人，選秀時月薪總額上限 700 萬，開季後放寬到 800 萬，可以靠自由球員、球探或交易補強（每年再 +50 萬）。</li>
    <li>開局資金 ${S.START_CASH} 萬，每週（4 場）發一次薪水；每場依進攻（安打、全壘打、得分、盜壘）和防守（零失分局、三振、雙殺、本壘觸殺、優質先發）賺門票收入，兩邊一樣重要；主場收入較多，輸贏不影響收入，收入每季跟著聯盟平均薪資成長。現金變負的就出局。</li>
    <li>一季 ${S.DAYS} 場，全部三連戰；上下半季各 ${S.HALF} 場。兩個半季冠軍加上全年勝率最好的另一隊打季後賽，冠軍打七戰四勝的台灣大賽。</li>
    <li>每場可以親自指揮或快速模擬，也能一次模擬一週、一個月。投手體力：先發出賽每位打者 −1、後援出賽 −3（角色不符多 −1、專注投球多 −3）；輪值投手休第 1 天 +8、第 2 天 +10、第 3 天 +12…，牛棚投手每天 +12。</li>
    <li>每位球員可以設定訓練項目，每週擲骰可能進步或退步，年輕球員進步多、老將退步多。季末依表現自動調薪（單年最多 ±25%）。</li>
  </ul>
  ${G.L0 ? `<p class="tired">已經有一個進行中的季賽，開新的會蓋掉它。</p>` : ''}
  <div class="row"><button class="go" type="submit">開始選秀</button>${G.L0 && G.L0.phase !== 'over' ? '<button type="button" data-act="scancel">取消，回到目前的季賽</button>' : ''}</div></form></div>`;
}
/* 選秀 */
function sPoolTable(ids, act, can, extra) {
  const L = G.L;
  return `<div class="plist">${ids.map(id => { const p = L.pl[id]; return prow(p, { sta: p.kind === 'P' ? p.mx : null, tag: p.tag === '新秀' ? '・新秀' : '', price: `${L.sal[id]} 萬`, btn: can(id) ? (G.pickWarn === id && act === 'sdpick' ? `<button class="warn" data-act="${act}" data-v="${id}">確定選？</button>` : `<button class="go" data-act="${act}" data-v="${id}">${extra}</button>`) : '' }); }).join('') || '<p class="mute" style="padding:10px">沒有符合的球員</p>'}</div>`;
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
  const posOpts = f.kind === 'F' ? ['all'].concat(E.POS) : ['all', '三振王', '三振型', '火球暴投', '精準控球', '軟投', '滾地球高手', '滾地球', '飛球', '平均'];
  return `<div class="row" style="margin-bottom:8px"><button class="${f.kind === 'F' ? 'go' : ''}" data-act="sfk" data-v="F">野手</button><button class="${f.kind === 'P' ? 'go' : ''}" data-act="sfk" data-v="P">投手</button>
  <select id="ssort" aria-label="排序">${(f.kind === 'F' ? [['sc', '綜合'], ['sk', '技巧'], ['pw', '力量'], ['sp', '跑速'], ['ar', '肩膀'], ['rng', '守備範圍'], ['sal', '月薪高到低'], ['cheap', '月薪低到高']] : [['sc', '綜合'], ['ctl', '控球'], ['vel', '球威'], ['sta', '體力'], ['sal', '月薪高到低'], ['cheap', '月薪低到高']]).map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>依${l}排序</option>`).join('')}</select></div>
  <div class="fchips" role="group" aria-label="篩選">${posOpts.map(o => `<button class="fchip ${f.pos === o ? 'on' : ''}" data-act="sfpos" data-v="${o}">${o === 'all' ? '全部' : esc(o)}</button>`).join('')}</div>`;
}
/* 開季選秀的預算提醒：最低人數要花的錢、建議人數平均每人可用多少 */
function draftBudgetInfo(L, t, id) {
  const p = id ? L.pl[id] : null, sal = id ? L.sal[id] : 0, eF = p && p.kind === 'F' ? 1 : 0, eP = p && p.kind === 'P' ? 1 : 0;
  const f = S.cntK(L, t, 'F') + eF, q = S.cntK(L, t, 'P') + eP, room = S.curCap(L) - S.payroll(L, t) - sal;
  const nf = Math.max(0, S.MINF - f), np = Math.max(0, S.MINP - q), tf = Math.max(0, S.TGTF - f), tp = Math.max(0, S.TGTP - q);
  const mc = S.minCost(L, t, eF, eP, id), spare = room - mc, tn = tf + tp, avg = tn ? Math.floor(room / tn * 10) / 10 : room;
  const lv = (nf + np) && spare < 30 ? 2 : tn && avg < 16 ? 1 : 0;
  return { room, nf, np, tf, tp, mc, spare, tn, avg, lv };
}
function draftBudget(L, t) {
  const b = draftBudgetInfo(L, t);
  const lines = [`💰 還能用 <b>${money(b.room)}</b>`];
  if (b.nf + b.np) lines.push(`還差最低人數 ${b.nf + b.np} 人（野手 ${b.nf}、投手 ${b.np}），最便宜補滿也要 ${money(b.mc)}，<b>可以自由花的只剩 ${money(Math.max(0, b.spare))}</b>`);
  else lines.push('已達最低人數 ✅');
  { const slots = S.MAXT - L.teams[t].roster.length; if (b.nf + b.np && slots - (b.nf + b.np) <= 2) lines.push(`⚠️ 名單只剩 <b>${slots}</b> 個名額，要留給還缺的野手 ${b.nf}、投手 ${b.np}；名額不夠補滿時，另一邊的球員就不能再選`); }
  if (b.tn) lines.push(`建議湊到野手 ${S.TGTF}、投手 ${S.TGTP}（還差 ${b.tn} 人），平均每人 <b>${money(b.avg)}</b>`);
  const tip = b.lv === 2 ? '⚠️ 錢快不夠了！接下來請挑便宜的球員，不然會補不滿最低人數。' : b.lv === 1 ? '⚠️ 平均每人預算偏低，之後多半只能選低薪球員；高薪球員要想清楚再選。' : '提醒：一次選太多高薪球員，後面會沒錢補人。';
  return `<div class="avgpay ${b.lv === 2 ? 'danger' : b.lv === 1 ? 'warn' : ''}">${lines.join('<br>')}<div style="margin-top:4px">${tip}</div></div>`;
}
function myRosterCard(showRelease) {
  const L = G.L, t = L.human, T = L.teams[t];
  const ids = T.roster.slice().sort((a, b) => (L.pl[a].kind > L.pl[b].kind ? 1 : -1) || L.pl[b].sc - L.pl[a].sc);
  return `<div class="card"><h3>我的名單 <span class="mute" style="font-size:14px">野手 ${S.cntK(L, t, 'F')}${LIM('F')}・投手 ${S.cntK(L, t, 'P')}${LIM('P')}${TOT(L, t)}</span></h3>
  <p class="mute">月薪 ${S.payroll(L, t)}／${S.curCap(L)} 萬・還能用 ${S.curCap(L) - S.payroll(L, t)} 萬</p>
  ${L.phase === 'draft' && L.draft.kind === 'main' ? draftBudget(L, t) : ''}
  ${(() => { const fs = T.roster.filter(id => L.pl[id].kind === 'F'), ps = T.roster.filter(id => L.pl[id].kind === 'P');
    const cnt = E.POS.map(q => [q, fs.filter(id => L.pl[id].pos.includes(q)).length]), miss = cnt.filter(([, c]) => !c).map(([q]) => ZH[q]);
    const sp = ps.filter(id => L.pl[id].role === '先發').length;
    return `<div class="poscov">${cnt.map(([q, c]) => `<span class="${c ? (c === 1 ? 'one' : '') : 'none'}">${ZH[q]} ${c}</span>`).join('')}</div>
    <p class="${miss.length ? 'tired' : 'mute'}" style="margin:4px 0">${miss.length ? `還沒有人守：${miss.join('、')}` : '每個守位都有人了'}</p>
    <p class="mute" style="margin:0 0 6px">投手：先發 ${sp}・後援 ${ps.length - sp}</p>`; })()}
  ${ids.length ? ids.map(id => `<div class="row" style="justify-content:space-between;padding:2px 0"><span><span class="stars">${stars(L.pl[id].st)}</span> ${esc(L.pl[id].n)} <span class="mute">${L.pl[id].kind === 'P' ? esc(L.pl[id].ty) : L.pl[id].pos.join('/')}</span></span><span><span class="num mute">${L.sal[id]} 萬</span>${showRelease ? ` <button class="sm" data-act="srel" data-v="${id}">${G.relPending === id ? '確定釋出？' : '釋出'}</button>` : ''}</span></div>`).join('') : '<span class="mute">尚未選人</span>'}</div>`;
}
function vSDraft() {
  const L = G.L, d = L.draft, me = L.human, myTurn = d.turn === me && !d.done[me];
  const ids = sFilter(d.pool);
  const can = id => myTurn && S.validDraft(L, me, id);
  const recent = d.log.slice(-12).reverse();
  const rookie = d.kind !== 'main', mid = d.kind === 'mid';
  return `${seasonTop()}<div class="row" style="justify-content:space-between;margin:12px 0"><div><h2 style="margin:0">${mid ? '季中新秀選秀' : rookie ? '季末新秀選秀' : '開季選秀'}</h2>
  <span class="mute">${rookie ? `${mid ? '上半季' : '全年'}戰績最差的球隊先選，每一輪都照同樣順序（不是 S 型），每隊最多 3 位，可以不選。新秀月薪 10～25 萬，第一年有「潛力」：訓練進步的機會比較高、退步少。沒被選走的新秀會直接離開。名單滿了或薪資不夠，可以先在右邊釋出球員再選。` : `S 型輪流，順序抽籤決定。名單總人數上限 ${S.MAXT} 人，至少要有野手 ${S.MINF} 人（含捕手）、投手 ${S.MINP} 人；選到錢不夠或自己結束為止。開季選秀的月薪上限比季中少 ${S.DRAFT_ROOM} 萬，留空間給季中補人。`}選秀順序：${d.ord.map(TN).join(' → ')}</span></div>
  <div class="prompt dturn" style="font-size:20px">${d.done[me] ? '你的選秀已結束' : myTurn ? '輪到你選人' : `${TN(d.turn)}選人中…`}</div></div>
  <div class="grid2"><div>${sFilterBar()}
  ${myTurn && !ids.some(can) && d.pool.some(can) ? `<p class="prompt">這一頁沒有你能選的人，換另一頁看看。</p>` : ''}
  <div class="pool scroll">${sPoolTable(ids, 'sdpick', can, '選')}</div>
  <div class="row" style="margin-top:10px">${myTurn ? `<button data-act="sdauto1">幫我選一位</button><button data-act="sdautoall">剩下的全部幫我選</button><button class="warn" data-act="sdpass">${rookie ? '不選了' : '結束我的選秀'}</button>` : ''}</div>
  </div><div style="display:grid;gap:12px;align-content:start">${myRosterCard(rookie)}
  <div class="card"><h3>最近的指名</h3>${recent.length ? recent.map(x => `<div><span class="mute">${TN(x.t)}</span> ${esc(L.pl[x.id].n)} <span class="stars">${stars(L.pl[x.id].st)}</span> <span class="mute num">${L.sal[x.id]} 萬</span></div>`).join('') : '<span class="mute">還沒有人選</span>'}</div></div></div>`;
}
function runCpuDraft() {
  const L = G.L; let k = 0;
  while (L.phase === 'draft' && (L.draft.turn !== L.human || L.draft.done[L.human]) && k++ < 2000) S.cpuDraftStep(L);
  if (L.phase !== 'draft') { G.sv = 'hub'; toast(L.phase === 'regular' ? (L.midDraft === L.year && L.day >= S.HALF ? '季中新秀選秀完成，下半季開打' : '選秀完成！第一季開打') : '新秀選秀完成'); }
  saveL(); render();
}
/* 總覽 */
function standTable(key, title) {
  const L = G.L, R = L.rec[key], ord = S.standingsOrder(L, key), top1 = R[ord[0]];
  const done = L.champ[key] != null, M = done ? null : S.magicNum(L, key);
  const mg = M ? (M.clinched ? ` <span class="tag clinch">🎉 ${TN(M.t)}已封王</span>` : M.m <= 20 ? ` <span class="tag">${TN(M.t)}封王魔術數字 <b>${M.m}</b></span>` : '') : '';
  return `<div class="card"><h3>${title}${mg}</h3><table class="t"><thead><tr><th class="l">球隊</th><th>勝</th><th>敗</th><th>勝率</th><th>勝差</th><th>得分</th><th>失分</th></tr></thead><tbody>${ord.map(t => {
    const r = R[t], gb = ((top1.w - r.w) + (r.l - top1.l)) / 2;
    return `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}${L.champ[key === 'h1' ? 'h1' : key === 'h2' ? 'h2' : 'year'] === t ? ' 🏆' : ''}${M && M.clinched && M.t === t ? ' <span class="tag clinch">封王</span>' : ''}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb ? gb : '—'}</td><td>${r.rs}</td><td>${r.ra}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
/* MLB 版：分區戰績（含封王魔術數字）＋外卡排名 */
function divTables() {
  const L = G.L, R = L.rec.year, lgN = S.LG.lgN || [];
  const row = (t, ref, extra) => { const r = R[t], gb = ref == null ? '—' : ((R[ref].w - r.w) + (r.l - R[ref].l)) / 2;
    return `<tr class="${t === L.human ? 'me' : ''}"><td class="l">${TN(t)}${extra || ''}</td><td>${r.w}</td><td>${r.l}</td><td>${S.pct(r).toFixed(3).replace(/^0/, '')}</td><td>${gb === 0 ? '—' : gb}</td><td>${r.rs - r.ra > 0 ? '+' : ''}${r.rs - r.ra}</td></tr>`; };
  const head = '<thead><tr><th class="l">球隊</th><th>勝</th><th>敗</th><th>勝率</th><th>勝差</th><th>得失分差</th></tr></thead>';
  const div = S.DIVS.map((D, d) => { const ord = S.divOrder(L, d), M = L.phase === 'regular' ? S.divMagic(L, d) : null, won = L.champ && L.champ.divs ? L.champ.divs[d] : null;
    const mg = M ? (M.clinched ? ` <span class="tag clinch">🎉 ${TN(M.t)}已封王</span>` : M.m <= 20 ? ` <span class="tag">魔術數字 <b>${M.m}</b></span>` : '') : '';
    return `<div class="card"><h3>${esc(D.n)}${mg}</h3><table class="t">${head}<tbody>${ord.map(t => row(t, ord[0], (won === t || (M && M.clinched && M.t === t)) ? ' 🏆' : '')).join('')}</tbody></table></div>`; });
  const wc = lgN.map((nm, lg) => { const ord = S.wcOrder(L, lg);
    return `<div class="card"><h3>${esc(nm)}外卡（取 1 隊）</h3><table class="t">${head}<tbody>${ord.map((t, i) => row(t, ord[0], i === 0 ? ' <span class="tag">外卡</span>' : '')).join('')}</tbody></table></div>`; });
  return [0, 1].map(lg => `<div style="display:grid;gap:12px;align-content:start">${S.DIVS.map((D, d) => D.lg === lg ? div[d] : '').join('')}${wc[lg] || ''}</div>`).join('');
}
function poCardMLB() {
  const L = G.L, P = L.playoff; if (!P || !P.mlb) return '';
  const lgN = S.LG.lgN || [];
  const line = x => `<p>${esc(S.poName(L, x))}（${x.need * 2 - 1} 戰 ${x.need} 勝）：${TN(x.hi)} <b class="num">${x.w[0]}</b> : <b class="num">${x.w[1]}</b> ${TN(x.lo)}${S.serWin(x) != null ? ` <span class="tag">${TN(S.serWin(x))} 晉級</span>` : ''}</p>`;
  const bye = lgN.map((nm, lg) => P.ser.some(x => x.lg === lg && x.r === 2) ? '' : `<p class="mute">${esc(nm)}：${TN(P.seeds[lg][0])} 輪空，等待外卡系列賽勝隊</p>`).join('');
  return `<div class="card"><h3>季後賽</h3>${P.ser.map(line).join('')}${bye}${P.done ? `<p class="money">🏆 世界大賽冠軍：${TN(P.champ)}</p>` : ''}</div>`;
}
function gameLine(it) {
  const L = G.L, me = L.human, mine = it.a === me || it.h === me, my = it.a === me ? 0 : 1;
  const kind = it.kind === 'po' ? '季後賽' : it.kind === 'tb' ? '加賽' : `第 ${S.weekOf(it.d)} 週`;
  return `<div class="gl ${mine ? (it.w === me ? 'good' : 'bad') : ''}"><span class="mute">${kind}</span> ${TN(it.a)} <b class="num">${it.sc[0]}</b> : <b class="num">${it.sc[1]}</b> ${TN(it.h)}${it.inn !== 9 ? `<span class="mute">（${it.inn} 局）</span>` : ''}${mine ? ` <span class="mute">${it.cheer && it.cheer[my] ? '📣 ' : ''}收入 ${it.rev[my]} 萬</span>` : ''}</div>`;
}
function vSHub() {
  const L = G.L, me = L.human, g = S.humanGame(L), busy = G.simming;
  let next = '';
  if (L.manual) next = `<div class="card nextg"><h3>比賽進行中</h3><p>${esc(L.manual.names[0])} 對 ${esc(L.manual.names[1])}</p><button class="go" data-act="sresume">繼續比賽</button></div>`;
  else if (g) {
    const opp = g.a === me ? g.h : g.a, home = g.h === me, sp = S.nextStarter(L, me), osp = S.nextStarter(L, opp);
    const kind = g.kind === 'po' ? (L.playoff.mlb ? S.poName(L, L.playoff.ser.find(x => x.id === g.sid)) : L.playoff.ts ? '台灣大賽' : '季後挑戰賽') : g.kind === 'tb' ? '半季冠軍加賽' : `${S.LG.series} 連戰第 ${L.day % S.LG.series + 1} 場`;
    next = `<div class="card nextg"><h3>今天：${kind}</h3><p style="font-size:18px">${home ? `主場迎戰 <b>${TN(opp)}</b>（你後攻）` : `作客挑戰 <b>${TN(opp)}</b>（你先攻）`}</p>
    <p class="mute">我方先發：${esc(L.pl[sp].n)}（體力 ${L.sta[sp]}/${L.pl[sp].mx}）・對方先發：${esc(L.pl[osp].n)}（體力 ${L.sta[osp]}/${L.pl[osp].mx}）</p>
    <p class="mute" style="margin:0 0 8px">${S.LG.noCheer ? '' : `📣 啦啦隊：${myT().cheer ? '<b>有請</b>（這場收入 ×2，費用 ' + S.CHEER_COST + ' 萬）' : '沒請'}　`}🧠 模擬戰術：${TACS.filter(x => x[0] !== 'rest').map(([k, n, ls]) => ls[((myT().tac || {})[k] || 0) + 1]).join('・')}　<button data-act="gotac">調整</button></p>
    <div class="row"><button class="go" data-act="splay" ${busy ? 'disabled' : ''}>親自指揮</button><button data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>快速模擬今天</button>
    ${L.phase === 'regular' ? `<button data-act="ssim" data-v="week" ${busy ? 'disabled' : ''}>模擬到本週結束</button><button data-act="ssim" data-v="month" ${busy ? 'disabled' : ''}>模擬一個月（16 場）</button><button data-act="ssim" data-v="half" ${busy ? 'disabled' : ''}>模擬到${L.day < S.HALF ? '上半季' : '球季'}結束</button>` : `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>模擬整個季後賽</button>`}</div>
    ${busy ? `<p class="prompt">模擬中…</p>` : ''}</div>`;
  } else if (L.phase === 'playoff' || L.phase === 'tiebreak') {
    next = `<div class="card nextg"><h3>${L.phase === 'tiebreak' ? '半季冠軍加賽' : '季後賽進行中'}</h3><p class="mute">你的球隊今天沒有比賽。</p><div class="row"><button class="go" data-act="ssim" data-v="1" ${busy ? 'disabled' : ''}>看下一場結果</button>${L.phase === 'playoff' ? `<button data-act="ssim" data-v="po" ${busy ? 'disabled' : ''}>模擬整個季後賽</button>` : ''}</div></div>`;
  }
  const P = L.playoff;
  const po = P && P.mlb ? poCardMLB() : P ? `<div class="card"><h3>季後賽</h3>
    <p>季後挑戰賽（五戰三勝）：${TN(P.cs.hi)} <b class="num">${P.cs.w[0]}</b> : <b class="num">${P.cs.w[1]}</b> ${TN(P.cs.lo)} <span class="mute">${TN(P.cs.hi)} 帶 1 勝</span></p>
    <p>台灣大賽（七戰四勝）：${P.ts ? `${TN(P.ts.hi)} <b class="num">${P.ts.w[0]}</b> : <b class="num">${P.ts.w[1]}</b> ${TN(P.ts.lo)}` : `${TN(P.seed1)} 等待對手`}</p>${P.done ? `<p class="money">🏆 總冠軍：${TN(P.champ)}</p>` : ''}</div>` : '';
  const key = L.day < S.HALF ? 'h1' : 'h2';
  const mine = L.log.filter(it => it.a === me || it.h === me).slice(0, 10);
  return `<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${next}${L.offer ? offerCard() : ''}${po}
  ${L.rec ? (S.DIVS ? '' : standTable(L.phase === 'regular' ? key : 'year', L.phase === 'regular' ? (key === 'h1' ? '上半季戰績' : '下半季戰績') : '全年戰績')) : ''}
  </div><div style="display:grid;gap:12px;align-content:start">
  <div class="card"><h3>我的近況</h3>${mine.length ? mine.map(gameLine).join('') : '<span class="mute">還沒有比賽</span>'}</div>
  <div class="card"><h3>聯盟消息</h3><div class="news-feed">${L.news.slice(0, 14).map(n => `<div class="${n.cls}">${esc(n.text)}</div>`).join('')}</div></div></div></div>${L.rec && S.DIVS ? `<div class="grid2" style="margin-top:12px">${divTables()}</div>` : ''}`;
}
/* 陣容與訓練 */
function injTag(id) { const L = G.L, k = (L.streak || {})[id] || 0; return L.inj && L.inj[id] > 0 ? `<span class="tired">傷・休 ${L.inj[id]} 場</span>` : k >= 8 ? `<span class="${k > S.STREAK_MAX ? 'tired' : 'mute'}">連續先發 ${k} 場${k > S.STREAK_MAX ? '・易受傷' : ''}</span>` : ''; }
/* ---------- 季賽：球隊管理（啦啦隊、設備、教練團） ---------- */
function scoutCard() {
  const L = G.L, me = L.human, T = myT(), sc = T.scout, f = G.scf = G.scf || { tier: 2, kind: 'F', pos: 'SS', style: 'sk' };
  const head = `<h2>✈️ 海外球探</h2><p class="mute">派球探到國外找洋將，一週（4 場）後回報名單。報告上的數值不一定準，簽約後才「開箱」看到真實數值：越高階的球探越準、找的人越多、越符合你的要求。薪水照報告開價。洋將上限 ${S.FOREIGN_MAX} 人（目前 ${S.foreignCnt(L, me)} 人）。</p>`;
  const res = G.scoutRes ? (() => { const r = G.scoutRes, k = r.tru.kind === 'F' ? [['sk', '技巧'], ['pw', '力量'], ['sp', '跑速'], ['ar', '肩膀']] : [['ctl', '控球'], ['vel', '球威'], ['mx', '季賽體力']];
    return `<div class="card ${r.sum > 0 ? 'warnc' : r.sum < 0 ? 'warnc danger' : ''}"><h3 style="margin:0 0 6px">📦 開箱結果：${esc(r.tru.n)} ${r.sum > 0 ? '比報告更強！' : r.sum < 0 ? '比報告弱一些…' : '跟報告一樣'}</h3>
    <table class="t"><thead><tr><th class="l">項目</th><th>球探報告</th><th>真實數值</th></tr></thead><tbody>${k.map(([a, l]) => `<tr><td class="l">${l}</td><td class="num">${r.rep[a]}</td><td class="num"><b>${r.tru[a]}</b>${r.tru[a] !== r.rep[a] ? ` <span class="${r.tru[a] > r.rep[a] ? '' : 'tired'}">(${r.tru[a] > r.rep[a] ? '+' : ''}${r.tru[a] - r.rep[a]})</span>` : ''}</td></tr>`).join('')}
    ${r.tru.kind === 'F' ? `<tr><td class="l">守備範圍大小</td><td class="num">${r.rep.hi - r.rep.lo}</td><td class="num"><b>${r.tru.hi - r.tru.lo}</b></td></tr>` : ''}</tbody></table><button data-act="sscout" data-v="okres">知道了</button></div>`; })() : '';
  if (sc && !sc.cands) return head + res + `<div class="card"><p>🧳 ${S.SCOUT[sc.tier].n}正在國外找${sc.kind === 'F' ? `${ZH[sc.pos]}・${S.SCOUT_F[sc.style]}野手` : `${sc.pos}・${S.SCOUT_P[sc.style]}投手`}，預計 ${S.dayText(Math.min(sc.due, S.DAYS - 1))} 回報（還要 ${Math.max(1, sc.due - L.day)} 場）。</p></div>`;
  if (sc && sc.cands) {
    const rows = sc.cands.map((c, i) => prow(c.rep, { wide: true, tag: ' ' + (c.ok ? '<span class="tag">符合要求</span>' : `<span class="tag tired">不太符合：${c.tru.kind === 'F' ? ZH[c.pos] + '・' + S.SCOUT_F[c.style] : c.pos + '・' + S.SCOUT_P[c.style]}</span>`), ex: c.rep.kind === 'P' ? `季賽體力 ${c.rep.mx}` : `守備範圍大小 ${c.rep.hi - c.rep.lo}`, price: `月薪 ${c.tru.sal} 萬`, btn: `<button class="go" data-act="sscout" data-v="sign:${i}">簽約</button>` })).join('');
    return head + res + `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${S.SCOUT[sc.tier].n}的報告（${sc.cands.length} 位）</h3><button data-act="sscout" data-v="drop">${G.dropAsk ? '確定全部放棄？' : '全部放棄'}</button></div>
      <p class="mute">只能從名單裡簽一位，簽了或放棄後才能再派球探。名額或月薪上限不夠時，先到「陣容與訓練」釋出球員。</p><div class="plist">${rows}</div></div>`;
  }
  const opt = (k, list, cur) => `<select data-scf="${k}">${list.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const posList = f.kind === 'F' ? E.POS.map(k => [k, ZH[k]]) : [['先發', '先發'], ['後援', '後援']];
  const stList = Object.entries(f.kind === 'F' ? S.SCOUT_F : S.SCOUT_P);
  return head + res + `<div class="grid3">${[1, 2, 3].map(t => { const x = S.SCOUT[t]; return `<div class="card ${f.tier === t ? 'pick' : ''}"><h3 style="margin:0">${x.n}</h3><p class="mute">費用 ${x.fee} 萬・找 ${x.cnt} 位・符合要求 ${Math.round(x.match * 100)}%<br>數值準確 ${Math.round(x.odds[0] * 100)}%・偏差 ±${x.mag[0]}～${x.mag[1]}</p><button class="${f.tier === t ? 'go' : ''}" data-act="sscout" data-v="tier:${t}">${f.tier === t ? '已選' : '選這個'}</button></div>`; }).join('')}</div>
  <div class="card"><div class="row" style="align-items:center">要找 ${opt('kind', [['F', '野手'], ['P', '投手']], f.kind)} 守位 ${opt('pos', posList, f.pos)} 類型 ${opt('style', stList, f.style)}
  <button class="go" data-act="sscout" data-v="send" ${T.cash < S.SCOUT[f.tier].fee || L.phase === 'offseason' ? 'disabled' : ''}>派出${S.SCOUT[f.tier].n}（${S.SCOUT[f.tier].fee} 萬）</button></div>${L.phase === 'offseason' ? '<p class="mute">休賽季不能派球探。</p>' : ''}</div>`;
}

/* ---------- 財務報表 ---------- */
const FIN_GRP = { gate: 'i', bat: 'i', pit: 'i', play: 'i', clutch: 'i', cheer: 'i', bonus: 'i' };
const fsum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
const fmtW = v => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(Math.round(v)).toLocaleString('zh-TW')}`;
const wkLabel = e => typeof e.wk === 'number' ? `第 ${e.y} 季・第 ${e.wk} 週` : `第 ${e.y} 季・季後頒獎`;
function niceStep(span, n) { const raw = span / n, m = Math.pow(10, Math.floor(Math.log10(raw))); for (const k of [1, 2, 2.5, 5, 10]) if (k * m >= raw) return k * m; return 10 * m; }
function finTip(e) {
  const S0 = window.YQS, inc = fsum(e.i), out = fsum(e.o);
  const li = (o, M) => Object.keys(M).filter(k => o[k]).map(k => `<div class="tr"><span>${M[k]}</span><b>${Math.round(o[k])}</b></div>`).join('');
  return `<b>${wkLabel(e)}</b>${e.g ? `<div class="mute">${e.g} 場 ${e.w} 勝</div>` : ''}<div class="tr in"><span>收入</span><b>${Math.round(inc)}</b></div>${li(e.i, S0.FIN_IN)}<div class="tr out"><span>支出</span><b>${Math.round(out)}</b></div>${li(e.o, S0.FIN_OUT)}<div class="tr net"><span>淨額</span><b>${fmtW(inc - out)}</b></div><div class="tr"><span>週末現金</span><b>${Math.round(e.cash)} 萬</b></div>`;
}
function cashChart(rows) {
  const nar = innerWidth < 700, W = nar ? 380 : 680, H = nar ? 210 : 230, l = 44, r = nar ? 52 : 64, tp = 14, b = 26, iw = W - l - r, ih = H - tp - b;
  const vals = rows.map(e => e.cash), lo = Math.min(0, ...vals), hi = Math.max(1000, ...vals) * 1.05;
  const step = niceStep(hi - lo, 5), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
  const X = i => l + (rows.length === 1 ? iw / 2 : i * iw / (rows.length - 1)), Y = v => tp + ih - (v - y0) / (y1 - y0) * ih;
  let g = '';
  for (let v = y0; v <= y1 + 1e-6; v += step) g += `<line x1="${l}" x2="${l + iw}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'zero' : 'grid'}"/><text x="${l - 8}" y="${Y(v) + 4}" class="ax" text-anchor="end">${Math.round(v).toLocaleString('zh-TW')}</text>`;
  const ref = (v, c, t) => `<line x1="${l}" x2="${l + iw}" y1="${Y(v)}" y2="${Y(v)}" class="ref ${c}"/><text x="${l + iw + 6}" y="${Y(v) + 4}" class="ax ${c}">${t}</text>`;
  g += ref(800, 'warn', '800 警戒') + ref(400, 'danger', '400 危險');
  // 換季分隔線
  rows.forEach((e, i) => { if (i && e.y !== rows[i - 1].y) g += `<line x1="${X(i)}" x2="${X(i)}" y1="${tp}" y2="${tp + ih}" class="sep"/><text x="${X(i) + 4}" y="${tp + 10}" class="ax">第 ${e.y} 季</text>`; });
  const pts = rows.map((e, i) => `${X(i).toFixed(1)},${Y(e.cash).toFixed(1)}`).join(' ');
  const area = rows.length > 1 ? `<polygon class="area" points="${X(0)},${Y(Math.max(y0, 0))} ${pts} ${X(rows.length - 1)},${Y(Math.max(y0, 0))}"/>` : '';
  const last = rows[rows.length - 1], lx = X(rows.length - 1), ly = Y(last.cash);
  const hw = rows.length > 1 ? iw / (rows.length - 1) : iw;
  const hits = rows.map((e, i) => `<g class="hit" data-tip="${esc(finTip(e))}"><rect x="${X(i) - hw / 2}" y="${tp}" width="${hw}" height="${ih}"/><line x1="${X(i)}" x2="${X(i)}" y1="${tp}" y2="${tp + ih}" class="xh"/><circle cx="${X(i)}" cy="${Y(e.cash)}" r="5" class="dot"/></g>`).join('');
  const xl = rows.length > 1 ? `<text x="${l}" y="${H - 6}" class="ax">${esc(wkLabel(rows[0]))}</text><text x="${l + iw}" y="${H - 6}" class="ax" text-anchor="end">${esc(wkLabel(last))}</text>` : '';
  return `<svg class="fchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="每週現金走勢">${g}${area}<polyline class="cashl" points="${pts}"/><circle cx="${lx}" cy="${ly}" r="4" class="enddot"/><text x="${Math.min(lx + 6, l + iw - 4)}" y="${ly - 9}" class="lbl" text-anchor="${lx > l + iw - 60 ? 'end' : 'start'}">${Math.round(last.cash)} 萬</text>${xl}${hits}</svg>`;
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
  g += `<text x="${l + iw + 6}" y="${Y(hi / 2) + 4}" class="ax">收入</text><text x="${l + iw + 6}" y="${Y(lo / 2) + 4}" class="ax">支出</text>`;
  return `<svg class="fchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="每週收支">${g}</svg>`;
}
function finCard() {
  const L = G.L, me = L.human, T = myT(), S0 = S, all = (T.fin || []);
  const scope = G.fscope || 'season';
  const rows = scope === 'season' ? all.filter(e => e.y === L.year && typeof e.wk === 'number') : all;
  const head = `<div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">📊 財務報表</h2><div class="row">${[['season', `第 ${L.year} 季`], ['all', '全部季數']].map(([k, t]) => `<button class="${scope === k ? 'go' : ''}" data-act="fscope" data-v="${k}">${t}</button>`).join('')}</div></div>`;
  if (!rows.length) return `<div class="card fin">${head}<p class="mute">每週結算一次帳，打完第一週之後這裡就會出現現金走勢和收支明細。</p></div>`;
  const tot = side => { const o = {}; rows.forEach(e => { for (const k in e[side]) o[k] = (o[k] || 0) + e[side][k]; }); return o; };
  const I = tot('i'), O = tot('o'), ti = fsum(I), to = fsum(O), net = ti - to, n = rows.filter(e => typeof e.wk === 'number').length || 1;
  const rec = rows.slice(-4), r4 = side => { const o = {}; rec.forEach(e => { for (const k in e[side]) o[k] = (o[k] || 0) + e[side][k]; }); return o; };
  const I4 = r4('i'), O4 = r4('o'), net4 = (fsum(I4) - fsum(O4)) / rec.length;
  const sal = (O.salF || 0) + (O.salP || 0), games = rows.reduce((a, e) => a + e.g, 0), wins = rows.reduce((a, e) => a + e.w, 0);
  const runway = net4 >= 0 ? '持續獲利' : `約 ${Math.max(0, Math.floor(T.cash / -net4))} 週`;
  const kpi = (t, v, sub, cls) => `<div class="kpi"><div class="mute">${t}</div><b class="num ${cls || ''}">${v}</b><div class="mute sm">${sub}</div></div>`;
  const kpis = `<div class="kpis">${kpi('現金', money(T.cash), cashZone(T.cash) === 2 ? '⚠️ 低於 400 萬' : cashZone(T.cash) ? '⚠️ 低於 800 萬' : '高於警戒線', cashZone(T.cash) === 2 ? 'neg' : '')}
    ${kpi('總收入', money(ti), `每週平均 ${Math.round(ti / n)} 萬`)}${kpi('總支出', money(to), `每週平均 ${Math.round(to / n)} 萬`)}
    ${kpi('淨損益', fmtW(net) + ' 萬', `淨利率 ${ti ? Math.round(net / ti * 100) : 0}%`, net < 0 ? 'neg' : 'pos')}
    ${kpi('薪資佔收入', ti ? Math.round(sal / ti * 100) + '%' : '—', '職業球團的健康線約 50–60%', ti && sal / ti > 0.8 ? 'neg' : '')}
    ${kpi('資金可撐', runway, `近 ${rec.length} 週平均每週 ${fmtW(net4)} 萬`, net4 < 0 ? 'neg' : 'pos')}
    ${kpi('每勝花費', wins ? Math.round(sal / wins) + ' 萬' : '—', `${games} 場 ${wins} 勝・球員薪資 ÷ 勝場`)}
    ${kpi('每場收入', games ? Math.round(ti / games) + ' 萬' : '—', '不含獎金：' + (games ? Math.round((ti - (I.bonus || 0)) / games) : 0) + ' 萬')}</div>`;
  const mx = Math.max(ti, to) || 1;
  const line = (k, nm, v, v4, cls) => `<tr><td>${nm}</td><td class="num">${Math.round(v).toLocaleString('zh-TW')}</td><td class="num">${(v / n).toFixed(1)}</td><td class="num">${(v4 / rec.length).toFixed(1)}</td><td class="num">${Math.round(v / ((cls === 'binc' ? ti : to) || 1) * 100)}%</td><td class="barc"><span class="${cls}" style="width:${(v / mx * 100).toFixed(1)}%"></span></td></tr>`;
  const sect = (M, X, X4, cls) => Object.keys(M).filter(k => X[k] || X4[k]).sort((a, b) => (X[b] || 0) - (X[a] || 0)).map(k => line(k, M[k], X[k] || 0, X4[k] || 0, cls)).join('');
  const sumRow = (t, v, v4, cls) => `<tr class="sum ${cls || ''}"><td>${t}</td><td class="num">${fmtW(v).replace(cls === 'plain' ? '+' : '', '')}</td><td class="num">${(v / n).toFixed(1)}</td><td class="num">${(v4 / rec.length).toFixed(1)}</td><td></td><td></td></tr>`;
  const stmt = `<div class="tscroll"><table class="ftab"><thead><tr><th>項目（萬）</th><th>${scope === 'season' ? '本季累計' : '累計'}</th><th>每週平均</th><th>近 ${rec.length} 週平均</th><th>佔比</th><th></th></tr></thead><tbody>
    <tr class="hd"><td colspan="6">收入</td></tr>${sect(S0.FIN_IN, I, I4, 'binc')}${sumRow('收入合計', ti, fsum(I4), 'plain')}
    <tr class="hd"><td colspan="6">支出</td></tr>${sect(S0.FIN_OUT, O, O4, 'bout')}${sumRow('支出合計', to, fsum(O4), 'plain')}
    ${sumRow('淨損益', net, fsum(I4) - fsum(O4), net < 0 ? 'neg' : 'pos')}</tbody></table></div>`;
  // 薪資結構：目前陣容
  const ros = T.roster.map(id => ({ id, p: L.pl[id], s: L.sal[id] })), tot0 = ros.reduce((a, x) => a + x.s, 0) || 1;
  const split = (t, a, b2) => { const va = a[1], vb = b2[1], pa = va / (va + vb || 1) * 100; return `<div class="split"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="mute">${a[0]} ${Math.round(va)}・${b2[0]} ${Math.round(vb)} 萬／月</span></div><div class="fsb"><span class="binc" style="width:${pa}%"></span><span class="bout" style="width:${100 - pa}%"></span></div><div class="row mute sm" style="justify-content:space-between"><span>${a[0]} ${Math.round(pa)}%</span><span>${b2[0]} ${Math.round(100 - pa)}%</span></div></div>`; };
  const sumBy = f => ros.filter(f).reduce((a, x) => a + x.s, 0);
  const top = ros.slice().sort((a, b) => b.s - a.s).slice(0, 5).map(x => { const st = (L.stats || {})[x.id], line2 = !st ? '' : x.p.kind === 'P' ? (st.outs ? `${st.w || 0} 勝・防禦率 ${(st.r * 27 / st.outs).toFixed(2)}` : '本季未出賽') : (st.ab ? `打擊率 ${(st.h / st.ab).toFixed(3).replace(/^0/, '')}・${st.hr} 轟` : '本季未出賽');
    return `<div class="prow"><div class="nm"><span class="stars">${'★'.repeat(x.p.st || 1)}</span> <b>${esc(x.p.n)}</b>${FR(x.p) ? ' <span class="tag">洋將</span>' : ''} <span class="mute">${x.p.kind === 'P' ? '投手' : '野手'}${line2 ? '・' + line2 : ''}</span></div><div class="num">${x.s} 萬 <span class="mute">${Math.round(x.s / tot0 * 100)}%</span></div></div>`; }).join('');
  const struct = `<div class="grid2"><div>${split('野手 vs 投手', ['野手', sumBy(x => x.p.kind === 'F')], ['投手', sumBy(x => x.p.kind === 'P')])}${S.LG.intl ? '' : split('本土 vs 洋將', ['本土', sumBy(x => !x.p.fr)], ['洋將', sumBy(x => x.p.fr)])}
    <p class="mute sm">月薪總額 ${Math.round(tot0)} 萬／上限 ${S0.curCap(L)} 萬，每週實際發 ${money(tot0 / 4)}。</p></div><div><h3 style="margin:0 0 6px">薪水最高的 5 位</h3><div class="plist">${top}</div></div></div>`;
  // 聯盟比較：本季
  const R = (L.rec && L.rec.year) || [];
  const lg = L.teams.map((X, t) => { const rs = (X.fin || []).filter(e => e.y === L.year && typeof e.wk === 'number'); const a = rs.reduce((s2, e) => s2 + fsum(e.i), 0), o = rs.reduce((s2, e) => s2 + fsum(e.o), 0), r0 = R[t] || { w: 0, l: 0 };
    return { t, a, o, pay: S0.payroll(L, t), cash: X.cash, w: r0.w, l: r0.l }; }).sort((x, y) => y.cash - x.cash);
  const league = `<div class="tscroll"><table class="ftab"><thead><tr><th>球隊</th><th>戰績</th><th>月薪</th><th>本季收入</th><th>本季淨損益</th><th>現金</th></tr></thead><tbody>${lg.map(x => `<tr class="${x.t === me ? 'me' : ''}"><td>${TN(x.t)}</td><td class="num">${x.w}-${x.l}</td><td class="num">${x.pay}</td><td class="num">${Math.round(x.a).toLocaleString('zh-TW')}</td><td class="num ${x.a - x.o < 0 ? 'neg' : 'pos'}">${fmtW(x.a - x.o)}</td><td class="num">${Math.round(x.cash).toLocaleString('zh-TW')}</td></tr>`).join('')}</tbody></table></div>`;
  return `<div class="card fin">${head}${kpis}
    <h3>現金走勢 <span class="mute sm">每週結算後的現金（萬）</span></h3>${cashChart(rows)}
    <h3>每週收支 <span class="mute sm"><i class="lg binc"></i>收入 <i class="lg bout"></i>支出 <i class="lg netk"></i>淨額　滑過或點一下看明細</span></h3>${plChart(rows)}
    <h3>損益表</h3>${stmt}
    <h3>薪資結構 <span class="mute sm">目前陣容</span></h3>${struct}
    <h3>聯盟財務比較 <span class="mute sm">第 ${L.year} 季</span></h3>${league}</div>`;
}
/* ---------- 交易 ---------- */
function statBrief(id) {
  const L = G.L, p = L.pl[id], st = (L.stats || {})[id];
  if (!st) return '本季未出賽';
  return p.kind === 'P' ? (st.outs ? `${st.w || 0} 勝・防禦率 ${(st.r * 27 / st.outs).toFixed(2)}` : '本季未出賽') : (st.ab ? `打擊率 ${(st.h / st.ab).toFixed(3).replace(/^0/, '')}・${st.hr} 轟` : '本季未出賽');
}
const pRole = p => { const L = G.L, t = L && L.own ? L.own[p.id] : null; if (t != null) return L.teams[t].rot.includes(p.id) ? '先發' : '牛棚'; return p.role === '先發' ? '先發' : '後援'; };
const roleOf = p => (p.age != null ? p.age + ' 歲・' : '') + (p.kind === 'P' ? pRole(p) : p.pos.join('/'));
/* ---------- 交易：各隊球員一覽（薪資、能力、本季成績，可排序，可直接加入交易） ---------- */
function playerBrowser() {
  const L = G.L, me = L.human, v = G.tv = G.tv || { t: 'all', k: 'F', s: 'tal', asc: false };
  const f3 = x => x.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const st = id => (L.stats || {})[id] || {};
  const C = v.k === 'F' ? [
    ['tal', '評價', id => S.talent(L, id), x => Math.round(x)], ['sal', '月薪', id => L.sal[id]], ['age', '年齡', id => L.pl[id].age || 0],
    ['sk', '技巧', id => L.pl[id].sk], ['pw', '力量', id => L.pl[id].pw], ['sp', '跑速', id => L.pl[id].sp], ['ar', '肩膀', id => L.pl[id].ar], ['rg', '守備範圍', id => L.pl[id].hi - L.pl[id].lo],
    ['g', '出賽', id => st(id).g || 0], ['avg', '打擊率', id => st(id).ab ? st(id).h / st(id).ab : 0, f3],
    ['obp', '上壘率', id => { const x = st(id), n = (x.ab || 0) + (x.bb || 0); return n ? (x.h + (x.bb || 0)) / n : 0; }, f3],
    ['hr', '全壘打', id => st(id).hr || 0], ['rbi', '打點', id => st(id).rbi || 0], ['sb', '盜壘', id => st(id).sb || 0],
    ['ops', 'OPS', id => { const x = st(id), n = (x.ab || 0) + (x.bb || 0); return (n ? (x.h + (x.bb || 0)) / n : 0) + (x.ab ? (x.h + (x.d || 0) + 3 * (x.hr || 0)) / x.ab : 0); }, f3]]
    : [['tal', '評價', id => S.talent(L, id), x => Math.round(x)], ['sal', '月薪', id => L.sal[id]], ['age', '年齡', id => L.pl[id].age || 0],
    ['ctl', '控球', id => L.pl[id].ctl], ['vel', '球威', id => L.pl[id].vel], ['mx', '體力', id => L.pl[id].mx],
    ['g', '出賽', id => st(id).g || 0], ['w', '勝', id => st(id).w || 0], ['sv', '救援', id => st(id).sv || 0], ['outs', '局數', id => st(id).outs || 0, ip],
    ['era', '防禦率', id => st(id).outs ? st(id).r * 27 / st(id).outs : 99, x => x === 99 ? '—' : x.toFixed(2)],
    ['whip', 'WHIP', id => st(id).outs ? ((st(id).h || 0) + (st(id).bb || 0)) * 3 / st(id).outs : 99, x => x === 99 ? '—' : x.toFixed(2)],
    ['k', '三振', id => st(id).k || 0]];
  const teams = v.t === 'all' ? S.TIDX() : [+v.t];
  let ids = [].concat(...teams.map(t => L.teams[t].roster)).filter(id => L.pl[id].kind === v.k);
  const col = C.find(c => c[0] === v.s) || C[0];
  ids.sort((a, b) => (v.asc ? 1 : -1) * (col[2](a) - col[2](b)));
  const tr = G.tr, open = S.tradeOpen(L);
  const th = C.map(([k, h]) => `<th class="sortable ${v.s === k ? 'on' : ''}" data-act="tvsort" data-v="${k}">${h}${v.s === k ? (v.asc ? ' ▲' : ' ▼') : ''}</th>`).join('');
  const rows = ids.map(id => { const p = L.pl[id], t = L.own[id], mine = t === me, inj = S.injured(L, id), lock = p.trd === L.year;
    const picked = tr && ((mine && tr.give.includes(id)) || (!mine && tr.b === t && tr.get.includes(id)));
    const btn = !open || lock ? '' : picked ? `<button class="sm" data-act="tvadd" data-v="${id}">✓ 已選</button>` : `<button class="sm" data-act="tvadd" data-v="${id}">${mine ? '送出' : '換來'}</button>`;
    return `<tr class="${mine ? 'me' : ''}"><td class="l"><span class="mute sm">${TN(t)}</span></td><td class="l"><span class="stars">${'★'.repeat(p.st || 1)}</span> <b class="pn" data-act="pinfo" data-v="${id}">${esc(p.n)}</b> <span class="mute sm">${p.kind === 'P' ? pRole(p) + '・' + esc(p.ty || '') : p.pos.join('/')}</span>${inj ? ' <span class="tag">傷</span>' : ''}${lock ? ' <span class="tag">剛交易來</span>' : ''}${FR(p) ? ' <span class="tag">洋將</span>' : ''}</td>
      ${C.map(c => `<td class="num${c[0] === v.s ? ' hi' : ''}">${(c[3] || (x => x))(c[2](id))}</td>`).join('')}<td>${btn}</td></tr>`; }).join('');
  const tb = [['all', '全部'], ...S.TIDX().map(t => [String(t), TN(t)])].map(([k, l]) => `<button class="${String(v.t) === k ? 'go' : ''}" data-act="tvt" data-v="${k}">${l}</button>`).join('');
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📋 各隊球員一覽（${ids.length} 人）</h3>
    <div class="row"><button class="${v.k === 'F' ? 'go' : ''}" data-act="tvk" data-v="F">野手</button><button class="${v.k === 'P' ? 'go' : ''}" data-act="tvk" data-v="P">投手</button></div></div>
    <div class="row trteams" style="margin:8px 0">${tb}</div>
    <p class="mute sm">點表頭排序、點名字看詳細資料。${open ? '按「換來」會把那支球隊設成交易對象並加入他的球員；按「送出」加入自己的球員。' : '現在不能交易，只能查看。'}評價是綜合能力分數；月薪單位是萬。</p>
    <div class="tscroll tvb"><table class="ftab stt"><thead><tr><th class="l">球隊</th><th class="l">球員</th>${th}<th></th></tr></thead><tbody>${rows || '<tr><td colspan="20" class="mute">沒有球員</td></tr>'}</tbody></table></div></div>`;
}
function trRow(id, side, on) {
  const L = G.L, p = L.pl[id], lock = p.trd === L.year, inj = S.injured(L, id);
  return `<label class="prow trrow ${on ? 'on' : ''} ${lock ? 'lock' : ''}"><input type="checkbox" data-trsel="${side}:${id}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}>
    <div class="nm"><span class="stars">${'★'.repeat(p.st || 1)}</span> <b>${esc(p.n)}</b> <span class="mute">${roleOf(p)}</span>${FR(p) ? ' <span class="tag">洋將</span>' : ''}${inj ? ' <span class="tag">受傷</span>' : ''}${lock ? ' <span class="tag">剛交易來</span>' : ''}
    <div class="st"><span>評價 <b>${Math.round(S.talent(L, id))}</b></span><span>月薪 ${L.sal[id]} 萬</span><span>${statBrief(id)}</span></div></div></label>`;
}
/* 交易比較表：雙方球員的數值和本季成績並排 */
function cmpTable(rows) {   // rows: [[id, '得到'|'送出'], ...]
  const L = G.L, F = rows.filter(([id]) => L.pl[id].kind === 'F'), P = rows.filter(([id]) => L.pl[id].kind === 'P');
  const nm = (id, side) => `<td class="l"><span class="tag ${side === '得到' ? 'gin' : 'gout'}">${side}</span> <b class="pn" data-act="pinfo" data-v="${id}">${esc(L.pl[id].n)}</b><div class="mute sm">${'★'.repeat(L.pl[id].st || 1)} ${roleOf(L.pl[id])}${FR(L.pl[id]) ? '・洋將' : ''}</div></td>`;
  const best = (list, f) => { const v = list.map(([id]) => f(id)); const m = Math.max(...v); return id => list.length > 1 && f(id) === m ? ' class="num hi"' : ' class="num"'; };
  let out = '';
  if (F.length) {
    const st = id => (L.stats || {})[id] || {}, cols = [['評價', id => Math.round(S.talent(L, id))], ['技巧', id => L.pl[id].sk], ['力量', id => L.pl[id].pw], ['跑速', id => L.pl[id].sp], ['肩膀', id => L.pl[id].ar], ['守備', id => rngW(L.pl[id], L.pl[id].pos[0])]];
    const hb = cols.map(([, f]) => best(F, f));
    out += `<div class="tscroll"><table class="ftab cmp"><thead><tr><th>野手</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}<th>月薪</th><th>本季打擊</th></tr></thead><tbody>${F.map(([id, side]) => { const x = st(id);
      return `<tr>${nm(id, side)}${cols.map(([, f], i) => `<td${hb[i](id)}>${f(id)}</td>`).join('')}<td class="num">${L.sal[id]}</td><td class="sm">${x.ab ? `${(x.h / x.ab).toFixed(3).replace(/^0/, '')}・${x.hr} 轟・${x.rbi} 打點・${x.sb || 0} 盜` : '未出賽'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  if (P.length) {
    const st = id => (L.stats || {})[id] || {}, cols = [['評價', id => Math.round(S.talent(L, id))], ['控球', id => L.pl[id].ctl], ['球威', id => L.pl[id].vel], ['體力', id => L.pl[id].mx], ['三振區', id => L.pl[id].tb.K[1]]];
    const hb = cols.map(([, f]) => best(P, f));
    out += `<div class="tscroll"><table class="ftab cmp"><thead><tr><th>投手</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}<th>類型</th><th>月薪</th><th>本季投球</th></tr></thead><tbody>${P.map(([id, side]) => { const x = st(id);
      return `<tr>${nm(id, side)}${cols.map(([, f], i) => `<td${hb[i](id)}>${f(id)}</td>`).join('')}<td class="sm">${esc(L.pl[id].ty || '')}</td><td class="num">${L.sal[id]}</td><td class="sm">${x.outs ? `${x.w || 0} 勝 ${x.l || 0} 敗${x.sv ? `・${x.sv} 救援` : ''}・防禦率 ${(x.r * 27 / x.outs).toFixed(2)}・${x.k || 0} 振` : '未出賽'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  return out + `<p class="mute sm">體力＝季賽體力上限；三振區＝骰到 1 到這個數字就三振；守備＝主守位守備範圍大小。每欄最好的數字標成金色，點名字看完整數據。</p>`;
}
function offerCard() {
  const L = G.L, f = L.offer; if (!f) return '';
  const pl = ids => ids.map(id => `<b>${esc(L.pl[id].n)}</b><span class="mute">（${'★'.repeat(L.pl[id].st || 1)} ${roleOf(L.pl[id])}・評價 ${Math.round(S.talent(L, id))}・月薪 ${L.sal[id]}）</span>`).join('、');
  const cash = f.cash > 0 ? `＋現金 <b>${f.cash} 萬</b>` : '', want = f.cash < 0 ? `＋你付現金 <b>${-f.cash} 萬</b>` : '';
  const e = S.tradeCheck(L, f.t, L.human, f.give, f.get, f.cash) || (f.give.length && !S.acqOK(L, L.human) ? S.ACQ_MSG + '（提議這週結束前都有效）' : '');
  return `<div class="card offer"><h3 style="margin:0 0 6px">📨 ${TN(f.t)}（${S.MODE_N[S.teamMode(L, f.t)]}）想補強${S.POS_N[f.pos] || ''}</h3>
    <p>他們給你：${pl(f.give)}${cash}</p><p>換你的：${pl(f.get)}${want}</p>
    ${e ? `<p class="neg">目前不能成交：${esc(e)}</p>` : ''}<p class="mute sm">這週結束前有效。接受或婉拒都不會用掉你這週提交易的機會。</p>
    ${G.offCmp ? cmpTable(f.give.map(id => [id, '得到']).concat(f.get.map(id => [id, '送出']))) : ''}
    <div class="row"><button data-act="offcmp">${G.offCmp ? '收起數值' : '📋 比較數值'}</button><button class="go" data-act="offer" data-v="yes" ${e ? 'disabled' : ''}>${G.offAsk ? '確定接受？' : '接受'}</button><button data-act="offer" data-v="no">婉拒</button></div></div>`;
}
function vTrade() {
  const L = G.L, me = L.human, T = myT();
  const open = S.tradeOpen(L);
  const hist = (L.trades || []).slice(0, 10).map(x => `<div class="mute sm">第 ${x.y} 季${x.d != null ? `・${S.dayText(x.d)}` : ''}：${esc(x.text.replace(/^交易：/, ''))}</div>`).join('') || '<p class="mute">還沒有交易紀錄。</p>';
  const rule = `<p class="mute">每週可以向一支球隊提出一次交易（不管成不成，都要等下週才能再提）。每邊最多 ${S.TRADE_MAX} 位球員，可以再加 ${S.TRADE_CASH} 萬以內的現金。交易後兩隊都要符合最低人數、月薪上限、洋將上限，也要有捕手。<b>9 月起禁止交易</b>，季後賽也不行；休賽季調薪階段可以再交易。剛交易過來的球員同一季不能再轉手。<b>每天最多補進一位</b>（簽自由球員、簽洋將、交易換來球員合計一天一筆）。電腦會依照自己的弱點、戰績（爭冠／觀望／重建）、現金和薪水來決定要不要。</p>`;
  if (!open) return `${offerCard()}<div class="card"><h3>球隊交易</h3><p class="warnc" style="padding:8px 10px;border-radius:10px">${L.phase === 'regular' ? '已過交易截止日（9 月起禁止交易），休賽季調薪階段再開放。' : '現在不能交易。'}</p>${rule}</div><div class="card"><h3>聯盟交易紀錄</h3>${hist}</div>${playerBrowser()}`;
  const tr = G.tr = G.tr && G.tr.y === L.year ? G.tr : { y: L.year, b: null, give: [], get: [], cash: 0 };
  tr.give = tr.give.filter(id => T.roster.includes(id));
  const teams = S.TIDX().filter(t => t !== me).map(t => { const w = S.weakSpot(L, t);
    return `<button class="${tr.b === t ? 'go' : ''}" data-act="trteam" data-v="${t}">${TN(t)}<span class="mute sm">　${S.MODE_N[S.teamMode(L, t)]}${w ? `・最缺${S.POS_N[w.pos]}` : ''}</span></button>`; }).join('');
  const used = T.trKey === S.tradeKey(L), last = T.trLast && T.trLast.key === S.tradeKey(L) ? T.trLast : null;
  let res = '';
  if (last) {
    const nm = ids => ids.map(id => L.pl[id].n).join('、') || '（無）';
    const what = `${TN(last.b)}：你送 ${esc(nm(last.give))}${last.cash > 0 ? `＋${last.cash} 萬` : ''}，換 ${esc(nm(last.get))}${last.cash < 0 ? `＋${-last.cash} 萬` : ''}`;
    res = last.ok ? `<div class="card good">✅ <b>成交！</b>${what}</div>`
      : last.lv === 'close' ? `<div class="card warnc">🤏 <b>差一點。</b>${what}。對方說：「再多大約 <b>${last.need} 萬</b>，我們就考慮。」${last.room ? '' : '（不過現金已經加不上去了，下週可以試試多放一位球員。）'}下週再來談。</div>`
      : last.lv === 'far' ? `<div class="card warnc">🙅 <b>差很多。</b>${what}。對方覺得這筆交易對他們不划算，下週再來。</div>`
      : `<div class="card warnc danger">❌ <b>不可能。</b>${what}。對方完全沒興趣，下週再來。</div>`;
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
      return `野手 ${k('F')}${LIM('F')}・投手 ${k('P')}${LIM('P')}・<span class="${r.length > S.MAXT ? 'neg' : ''}">共 ${r.length}/${S.MAXT}</span>${S.LG.intl ? '' : `・洋將 ${r.filter(id => L.pl[id].fr).length}/${S.FOREIGN_MAX}`}・月薪 <b class="${pay > S.curCap(L) ? 'neg' : ''}">${pay}</b>/${S.curCap(L)}`; };
    const c = tr.cash, cl = c > 0 ? `我付 ${c} 萬` : c < 0 ? `對方付我 ${-c} 萬` : '不加錢';
    const w = S.weakSpot(L, tr.b);
    body = `<div class="card"><p class="mute" style="margin-top:0">${TN(tr.b)}目前<b>${S.MODE_N[S.teamMode(L, tr.b)]}</b>${w ? `，最弱的位置是<b>${S.POS_N[w.pos]}</b>（${esc(L.pl[w.id].n)}，評價 ${Math.round(S.talent(L, w.id))}）` : ''}。現金 ${money(B.cash)}。<span class="sm">評價＝能力分數，再依本季成績最多 ±8。</span></p>
      <p>送出：<b>${tr.give.map(id => esc(L.pl[id].n)).join('、') || '（還沒選）'}</b>　換來：<b>${tr.get.map(id => esc(L.pl[id].n)).join('、') || '（還沒選）'}</b></p>
      ${tr.give.length || tr.get.length ? cmpTable(tr.get.map(id => [id, '得到']).concat(tr.give.map(id => [id, '送出']))) : ''}
      <h3>現金：<b>${cl}</b></h3><input type="range" min="-${S.TRADE_CASH}" max="${S.TRADE_CASH}" step="10" value="${c}" data-trc="1" style="width:100%"><div class="row mute sm" style="justify-content:space-between"><span>← 對方付我 ${S.TRADE_CASH} 萬</span><span>不加錢</span><span>我付 ${S.TRADE_CASH} 萬 →</span></div>
      <p class="sm">交易後我方：${after(me, tr.give, tr.get)}<br>交易後${TN(tr.b)}：${after(tr.b, tr.get, tr.give)}</p>
      ${err && (tr.give.length || tr.get.length) ? `<p class="neg">⚠️ ${esc(err)}</p>` : ''}
      <div class="row"><button class="go" data-act="trask" ${err || used ? 'disabled' : ''}>${used ? '這週已提過交易' : `向${TN(tr.b)}提出交易`}</button><button data-act="trclear">清除選擇</button></div>
      <div class="grid2" style="margin-top:12px"><div><h3>送出（我方）<span class="mute sm">已選 ${tr.give.length}/${S.TRADE_MAX}</span></h3><div class="plist trlist">${mine}</div></div>
      <div><h3>換來（${TN(tr.b)}）<span class="mute sm">已選 ${tr.get.length}/${S.TRADE_MAX}</span></h3><div class="plist trlist">${theirs}</div></div></div>
      </div>`;
  }
  return `${offerCard()}${res}<div class="card"><h3 style="margin-top:0">球隊交易 <span class="mute sm">${used ? '這週已經提過，下週再來' : '這週還可以提 1 次'}</span></h3>${rule}
    <div class="row trteams">${teams}</div>${tr.b == null ? '<p class="mute">先選一支球隊，或在下面的「各隊球員一覽」直接挑人。</p>' : ''}</div>${body}
    ${playerBrowser()}
    <div class="card"><h3>聯盟交易紀錄</h3>${hist}</div>`;
}
const DIFF_DESC = ['普通：電腦照一般方式選秀、經營、比賽。', '困難：電腦選秀更聰明（知道這個遊戲力量最吃香、會補守位）、打線排法更好、特訓優先培養年輕人、比賽戰術最佳化；你提交易時電腦要多賺 5% 才答應。', '地獄：困難的全部，再加上電腦每場收入多 20%、電腦球員訓練進步機會較高；你提交易時電腦要多賺 10% 才答應。'];
/* 模擬戰術 */
const TACS = [
  ['st', '🏃 盜壘', ['保守', '平衡', '積極'], ['成功率 80% 以上才盜壘，幾乎不會被阻殺', '成功率 70% 以上才盜壘', '成功率 60% 就跑，也會雙盜壘；腳快的球隊適合，但被阻殺也會變多']],
  ['rn', '💨 跑壘', ['保守', '平衡', '積極'], ['多跑一個壘、回本壘、滾地球衝本壘都要比較有把握才跑', '照電腦原本的判斷', '比較常衝下一個壘，多拿分也多被觸殺']],
  ['bt', '🏏 打法', ['小球', '平衡', '強攻'], ['比分接近就犧牲觸擊、強迫取分、偷點，一分一分拿', '後段比分接近才觸擊、強振', '力量夠的打者常常強振找長打，不觸擊']],
  ['gr', '🧱 纏鬥', ['不用', '平衡', '常用'], ['從不纏鬥', '對方先發快累時偶爾纏鬥', '對方先發剩不到 8 位打者的體力就常常纏鬥，逼他早點下場；但這些打席打者技巧、力量 −10']],
  ['pc', '⚾ 投手調度', ['投久', '平衡', '早換'], ['先發投到體力用完後再多面對 2 位打者（會疲勞），牛棚比較省', '先發體力用完就換', '先發體力剩 3 位打者就換人，比較不會被打爆，但牛棚用得多，季賽體力消耗快']],
  ['rest', '🛌 野手輪休', ['不輪休', '自動', '—'], ['不自動輪休，由你自己安排；連續先發超過 10 場會越來越容易受傷', '連續先發 8 場以上的人會自動休息，每場最多休 2 位，由板凳最適合的人頂替（親自指揮的比賽也會照這樣排先發）', '']],
  ['dv', '🧤 撲接', ['保守', '平衡', '積極'], ['只有很有把握才撲，幾乎不會受傷', '接到機會 30% 以上才撲', '機會不大也撲，多抓一些出局數，但受傷次數大約多一倍']]];
function vTactic() {
  const T = myT(), tc = T.tac || {};
  const rows = TACS.map(([k, n, ls, ds]) => { const v = tc[k] || 0;
    return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">${n}</h3><div class="row">${ls.map((l, i) => l === '—' ? '' : `<button class="${v === i - 1 ? 'go' : ''}" data-act="stac" data-v="${k}:${i - 1}">${l}</button>`).join('')}</div></div>
      <p class="mute" style="margin:6px 0 0">${ds[v + 1]}</p></div>`; }).join('');
  const L = G.L, df = L.diff || 0;
  const diffCard = `<div class="card"><h3 style="margin-top:0">⚔️ 聯盟難度：${S.DIFF_N[df]}</h3><p class="mute">${DIFF_DESC[df]}</p>
    <div class="row">${S.DIFF_N.map((n, i) => `<button class="${df === i ? 'go' : ''}" data-act="sdiff" data-v="${i}">${n}</button>`).join('')}</div><p class="mute sm">可以隨時調整，從下一個動作開始生效。</p></div>`;
  return `${diffCard}<div class="card"><h3 style="margin-top:0">🧠 模擬戰術</h3><p class="mute">快速模擬時，你的球隊交給電腦打，電腦會照這裡的方針做決定。你親自指揮的比賽還是由你自己決定，不受影響。沒有哪一種永遠最好：要看你的球員特性（腳程、力量、牛棚深度）和季賽體力狀況來選。</p>
    <button data-act="stac" data-v="reset">全部改回平衡</button></div><div class="grid2" style="margin-top:12px">${rows}</div>`;
}
function vSMgmt() {
  const L = G.L, me = L.human, T = myT(), up = S.upkeep(L, me), pay = S.payroll(L, me) / 4;
  const eqCard = Object.entries(S.EQ).map(([k, e]) => {
    const n = (T.eq || {})[k] || 0, as = ((T.eqA || {})[k] || []), cands = T.roster.filter(id => e.who === 'A' || L.pl[id].kind === e.who).sort((a, b) => L.pl[b].sc - L.pl[a].sc);
    const sel = i => `<select data-eq="${k}" data-i="${i}"><option value="">（空著，不扣營運費）</option>${cands.map(id => `<option value="${id}" ${as[i] === id ? 'selected' : ''}>${esc(L.pl[id].n)}・${L.pl[id].age != null ? L.pl[id].age + ' 歲・' : ''}${L.pl[id].kind === 'P' ? '投手' : L.pl[id].pos.join('/')}</option>`).join('')}</select>`;
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${e.n}</h3><span class="tag">${n} 套・使用中 ${as.length}</span></div>
    <p class="mute">${e.desc}。一套 <b>${e.price} 萬</b>，有指派球員時每套每週 <b>${e.week} 萬</b>。</p>
    ${n ? `<div style="display:grid;gap:6px">${Array.from({ length: n }, (_, i) => sel(i)).join('')}</div>` : ''}
    <div class="row" style="margin-top:8px"><button class="go" data-act="seq" data-v="${k}:buy" ${T.cash < e.price ? 'disabled' : ''}>買一套（${e.price} 萬）</button>${n ? `<button data-act="seq" data-v="${k}:drop">${G.eqAsk === k ? '確定拆掉一套？（不退錢）' : '拆掉一套'}</button>` : ''}</div></div>`; }).join('');
  const facCard = (k, f) => {
    if (f.staff) {   // 情蒐小組：訂閱制
      const u = T.sub && T.sub[k], on = T.fac[k] && u;
      const left = on ? Math.max(0, u.until - G.L.day) : 0;
      const stat = on ? `<p>${u.cancel ? `<b class="neg">已取消續約</b>，還能用 ${left} 場，之後解散` : `這一期還剩 <b>${left} 場</b>，到期自動續約扣 ${f.week} 萬`}</p>` : '';
      const btn = on ? (u.cancel ? `<button class="go" data-act="sfac" data-v="${k}:build">恢復自動續約</button>` : `<button data-act="sfac" data-v="${k}:raze">${G.razeAsk === k ? '確定取消續約？（已付的不退）' : '取消續約'}</button>`)
        : `<button class="go" data-act="sfac" data-v="${k}:build" ${T.cash < f.week || !S.subOK(G.L) ? 'disabled' : ''}>${S.subOK(G.L) ? `成立（先付 ${f.week} 萬，可用 4 場）` : '球季中才能成立'}</button>`;
      return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${f.n}</h3>${on ? '<span class="tag">運作中</span>' : ''}</div>
    <p class="mute">${f.desc}</p><p class="mute sm">訂閱制：不用建置費，成立時先付 ${f.week} 萬可以用 4 場（一週）；到期沒有取消就自動續約扣款；中途取消可以用到這一期結束，已付的不退。</p>${stat}${btn}</div>`;
    }
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${f.n}</h3>${T.fac[k] ? '<span class="tag">已建置</span>' : ''}</div>
    <p class="mute">${f.desc}</p><p>建置 <b>${f.build} 萬</b>${f.week ? `・維護每週 <b>${f.week} 萬</b>` : '・沒有維護費'}</p>
    ${T.fac[k] ? `<button data-act="sfac" data-v="${k}:raze">${G.razeAsk === k ? '確定拆除？（不退錢）' : '拆除'}</button>` : `<button class="go" data-act="sfac" data-v="${k}:build" ${T.cash < f.build ? 'disabled' : ''}>建置（${f.build} 萬）</button>`}</div>`;
  };
  const fac = Object.entries(S.FAC).map(([k, f]) => facCard(k, f)).join('');
  const kinds = Object.keys(S.COACH_KIND);
  const staff = kinds.map(kind => {
    const c = S.coachOf(T.coach[kind]);
    if (!c) return `<div class="card"><h3 style="margin:0 0 6px">${S.COACH_KIND[kind]}</h3><p class="mute">還沒聘請。從下方教練市場簽約。</p></div>`;
    const want = kind === 'pit' || kind === 'con' ? 'P' : 'F', cands = T.roster.filter(id => L.pl[id].kind === want).sort((a, b) => L.pl[b].sc - L.pl[a].sc), cur = T.spx[kind] || [];
    const sel = i => `<select data-spx="${kind}" data-i="${i}"><option value="">（不特訓）</option>${cands.map(id => { const p = L.pl[id], b = (p.bst || {})[c.spec] || 0; const other = Object.keys(T.spx || {}).find(k => k !== kind && (T.spx[k] || []).includes(id)); return `<option value="${id}" ${cur[i] === id ? 'selected' : ''}>${other ? '⚠️ ' : ''}${esc(p.n)}・${S.COACH_SPEC[c.spec]} ${c.spec === 'rng' ? p.hi - p.lo : c.spec === 'ssta' ? p.mx : p[c.spec]}${b ? `（已 +${b}/${S.BOOST_CAP}）` : ''}${other ? `（目前在${S.COACH_KIND[other]}特訓，選了會換過來）` : ''}</option>`; }).join('')}</select>`;
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${S.COACH_KIND[kind]}：${esc(c.n)} <span class="stars">${'★'.repeat(c.st)}</span></h3><button data-act="sfire" data-v="${kind}">${G.fireAsk === kind ? '確定解約？' : '解約'}</button></div>
      <p class="mute">專長：${S.COACH_SPEC[c.spec]}・${esc(c.note)}・週薪 ${c.pay} 萬・每月特訓 ${c.slots} 人，每人 +${c.gain[0]}${c.gain[1] > c.gain[0] ? '～' + c.gain[1] : ''}</p>
      <div class="row">${Array.from({ length: c.slots }, (_, i) => sel(i)).join('')}</div></div>`;
  }).join('');
  const market = kinds.map(kind => `<h3>${S.COACH_KIND[kind]}</h3><div class="plist">${S.COACHES.filter(c => c.kind === kind).sort((a, b) => b.st - a.st).map(c => {
    const own = S.coachTaken(L, c.id), mine = own === me;
    return `<div class="prow"><div class="nm"><span class="stars">${'★'.repeat(c.st)}</span> <b>${esc(c.n)}</b> <span class="mute">${S.COACH_SPEC[c.spec]}・${esc(c.note)}</span><div class="st"><span>週薪 ${c.pay} 萬</span><span>特訓 ${c.slots} 人</span><span>每人每月 +${c.gain[0]}${c.gain[1] > c.gain[0] ? '～' + c.gain[1] : ''}</span></div></div>
      <div>${mine ? '<span class="tag">本隊</span>' : own >= 0 ? `<span class="mute">${TN(own)}</span>` : `<button class="go" data-act="shire" data-v="${c.id}" ${T.coach[kind] ? 'disabled' : ''}>簽約</button>`}</div></div>`;
  }).join('')}</div>`).join('');
  const sub = G.msub || 'fin', subs = [['fin', '📊 財務報表'], ['trade', `🔁 交易${L.offer ? ' 📨' : ''}`], ['ops', '🏟️ 設備與教練'], ['scout', '🌏 海外球探'], ['tac', '⚔️ 難度與戰術']];
  const nav = `<div class="row stabs msub">${subs.map(([k, l]) => `<button class="${sub === k ? 'go' : ''}" data-act="mgsub" data-v="${k}">${l}</button>`).join('')}</div>`;
  const nameCard = `<div class="card"><h3 style="margin:0 0 6px">✏️ 球隊名稱</h3><div class="row"><input id="srn" maxlength="16" value="${esc(L.teams[L.human].name)}" aria-label="球隊名稱" style="max-width:260px"><button data-act="srename">改名</button></div></div>`;
  if (sub === 'fin') return `<h2>球隊管理</h2>${saveCard()}${nav}${finCard()}`;
  if (sub === 'trade') return `<h2>球隊管理</h2>${saveCard()}${nav}${vTrade()}`;
  if (sub === 'scout') return `<h2>球隊管理</h2>${saveCard()}${nav}${scoutCard()}`;
  if (sub === 'tac') return `<h2>球隊管理</h2>${saveCard()}${nav}${nameCard}${vTactic()}`;
  return `<h2>球隊管理</h2>${saveCard()}${nav}
  <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">每週固定支出</h3><b class="money">${money(pay + up)}</b></div>
    <p class="mute">球員薪水 ${money(pay)}${up ? `＋設備與教練 ${money(up)}` : ''}。設備與教練的錢從現金扣，不算進月薪上限。</p></div>
  ${S.LG.noCheer ? '' : `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📣 啦啦隊</h3><button class="${T.cheer ? 'go' : ''}" data-act="scheer">${T.cheer ? '有請（點一下取消）' : '沒請（點一下請）'}</button></div>
    <p class="mute">請一場 ${S.CHEER_COST} 萬，那場收入加倍，收入超過 ${S.CHEER_COST} 萬才賺。開著的話之後每一場都會請（包括快速模擬），直到你關掉。</p></div>`}
  <h2>球員器材</h2><p class="mute">一套只能給一位球員用，可以買很多套；沒指派球員的器材不扣營運費。效果不大，算是有錢時的額外投資。</p><div class="grid2">${eqCard}</div>
  <h2>球場設施</h2><div class="grid2">${fac}</div>
  <h2>教練團</h2><p class="mute">每種教練最多一位。每位球員同時只能跟一位教練特訓（例如不能同時練守備又練打擊），選到別的教練名單上的人會自動換過來。每 4 週結算一次特訓：被選中的球員一定成長、不會退步，那一週也不擲一般訓練。每位球員每一項靠特訓和重訓累計最多 +${S.BOOST_CAP}。31 歲以上的老將特訓不會加分，但那個月不會退步。洋將上限每隊 ${S.FOREIGN_MAX} 人（目前 ${S.foreignCnt(L, me)} 人）。</p>
  <div class="grid2">${staff}</div>
  <h2>教練市場</h2>${market}`;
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
    if (!id) return `<div class="chip f empty${G.lsel ? ' tgt' : ''}" style="left:${x}%;top:${y}%" data-act="lpick" data-v="f:${k}" data-drop="f:${k}"><b>${ZH[k].replace('手', '')}</b><span class="mute">空缺</span></div>`;
    const p = L.pl[id], o = lu.order.indexOf(id), w = k !== 'DH' && !p.pos.includes(k), sl = luLine(L, id);
    return `<div class="chip f${on(id)}" style="left:${x}%;top:${y}%" data-act="lpick" data-v="f:${k}" data-drag="s:${id}" data-drop="f:${k}">
      <b>${o >= 0 ? o + 1 + '. ' : ''}${esc(p.n)}</b><span class="${w ? 'tired' : ''}">${ZH[k].replace('手', '')}${k !== 'DH' ? ' ' + rngW(p, k) : ''}</span><span class="mute">${sl.avg}・${sl.hr} 轟</span>${L.inj && L.inj[id] > 0 ? '<i class="onb">傷</i>' : ((L.streak || {})[id] || 0) > S.STREAK_MAX ? '<i class="onb">累</i>' : ''}</div>`;
  }).join('');
  const rows = Array.from({ length: 9 }, (_, i) => {
    const id = lu.order[i];
    if (!id) return `<div class="chip o empty" data-act="lpick" data-v="o:${i}" data-drop="o:${i}"><span class="n">${i + 1}</span><b class="mute">空缺</b></div>`;
    const p = L.pl[id], k = posOf(id), sl = luLine(L, id), w = k && k !== 'DH' && !p.pos.includes(k);
    return `<div class="chip o${on(id)}" data-act="lpick" data-v="o:${i}" data-drag="s:${id}" data-drop="o:${i}">
      <span class="n">${i + 1}</span><b>${esc(p.n)} <small class="${w ? 'tired' : 'mute'}">${k ? ZH[k].replace('手', '') : ''}</small> ${injTag(id)}</b>
      <span class="st"><em>${sl.avg}</em><em>${sl.obp}</em><em>${sl.hr}</em><em>${sl.rbi}</em><em>${sl.sb}</em><em class="mute">${sl.abil}</em></span></div>`;
  }).join('');
  const bench = F.filter(id => !lu.order.includes(id) && !Object.values(lu.field).includes(id)).sort((a, b) => L.pl[b].sc - L.pl[a].sc);
  const bchips = bench.map(id => { const p = L.pl[id], sl = luLine(L, id);
    return `<div class="chip b${on(id)}" data-act="lpick" data-v="b:${id}" data-drag="b:${id}" data-drop="b:${id}"><b><span class="stars">${stars(p.st)}</span> ${esc(p.n)} ${injTag(id)}</b><span>${p.pos.map(k => ZH[k] ? ZH[k].replace('手', '') : k).join('/')}</span><span class="mute">${sl.avg}・${sl.hr} 轟・${sl.abil}</span></div>`; }).join('');
  const hint = G.lsel ? `<p class="gold sm">已選 ${esc(L.pl[G.lsel.slice(2)].n)}：再點球場上的守位、打序或板凳球員；再點一次自己取消。</p>` : '';
  return `<div class="card lued"><div class="row" style="justify-content:space-between"><h3 style="margin:0">先發打線</h3><div class="row"><button data-act="slauto">自動排</button></div></div>
  ${ok ? '' : '<p class="tired">先發九人不完整：把板凳球員拖到空缺的守位，或按「自動排」。</p>'}
  <p class="mute sm">球場上兩人互拖＝交換守位；板凳拖到球場或打序上＝換人；打序裡上下拖＝調整棒次（拖到哪一棒就插到哪一棒）。手機請按住一下再拖，也可以先點一下、再點目標。紅字是守不熟的位置；數字是 技/力/速。</p>${hint}
  <div class="lugrid"><div class="subfield">${fieldSVG({})}${field}</div>
  <div><div class="lohead"><span>棒</span><span>球員</span><span class="st"><em>打擊率</em><em>上壘率</em><em>轟</em><em>打點</em><em>盜</em><em>技/力/速</em></span></div><div class="lorder">${rows}</div>
  <h3 style="margin:12px 0 6px">板凳（${bench.length}）</h3><div class="lbench">${bchips || '<p class="mute">沒有板凳野手</p>'}</div></div></div></div>`;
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
    if (sk === 'b') { if (!Y) { toast('先把他拖到球場上的守位'); return false; } replace(Y, sid); }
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
  const tr = (id, k) => `<select data-strain="${id}" aria-label="訓練項目">${Object.entries(TRAIN_OPT(k)).map(([v, l]) => `<option value="${v}" ${T.train[id] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    + (() => { const k = Object.keys(T.spx || {}).find(k => (T.spx[k] || []).includes(id)), c = k && S.coachOf(T.coach[k]); return c ? ` <span class="tag">特訓：${S.COACH_SPEC[c.spec]}（${esc(c.n)}）</span>` : ''; })();
  const tierTxt = id => L.year === 1 ? '' : ({ 0: '<span class="tired">不調薪・訓練無效</span>', 5: '', 10: '<span class="up">調 10%</span>' })[T.tier[id] != null ? T.tier[id] : 5];
  const grow = p => p.grow ? `<span class="${p.grow > 0 ? 'up' : 'tired'}">${p.grow > 0 ? '+' : ''}${p.grow}</span>` : '';
  const benchF = F.filter(id => !lu.order.includes(id));
  const fRows = F.sort((a, b) => L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id);
    return prow(p, { wide: true, tag: ' ' + tierTxt(id) + ' ' + injTag(id), price: `${L.sal[id]} 萬`,
      ex: `<span>本季 ${s0 ? `${avg(id)}・${s0.hr} 轟` : '—'}</span><span>成長 ${grow(p) || '0'}</span><label>訓練 ${tr(id, 'F')}</label>`,
      btn: `${lu.order.includes(id) ? '' : `<button class="ghost" data-act="slin" data-v="${id}">上先發</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? '確定釋出？' : '釋出'}</button>` });
  }).join('');
  const rot = T.rot;
  const pRows = Ps.sort((a, b) => (rot.includes(b) - rot.includes(a)) || rot.indexOf(a) - rot.indexOf(b) || L.pl[b].sc - L.pl[a].sc).map(id => {
    const p = L.pl[id], s0 = st(id), ri = rot.indexOf(id), era = s0 && s0.outs ? (s0.r * 27 / s0.outs).toFixed(2) : '—', staP = Math.round(100 * L.sta[id] / p.mx);
    return prow(p, { wide: true, sta: `${L.sta[id]}/${p.mx}`, tag: ' ' + tierTxt(id), price: `${L.sal[id]} 萬`,
      ex: `<span class="stam"><i style="width:${staP}%" class="${staP < 50 ? 'low' : ''}"></i></span>${ri >= 0 ? `<span class="tag">第 ${ri + 1} 號先發</span>` : '<span class="tag">牛棚</span>'}${S.rotLock(L, t, id) ? `<span class="mute">（${S.rotLock(L, t, id)} 場後才能改角色）</span>` : ''}<span>${s0 ? `${s0.w || 0} 勝 ${s0.l || 0} 敗${s0.sv ? `・${s0.sv} 救援` : ''}${s0.hd ? `・${s0.hd} 中繼` : ''}・防禦率 ${era}` : '—'}</span><span>成長 ${grow(p) || '0'}</span><label>訓練 ${tr(id, 'P')}</label>`,
      btn: `${ri >= 0 ? `<button class="ghost" data-act="srotup" data-v="${id}" aria-label="輪值往前">↑</button><button class="ghost" data-act="srotout" data-v="${id}">移出輪值</button>` : `<button class="ghost" data-act="srotin" data-v="${id}">加入輪值</button>`}<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? '確定釋出？' : '釋出'}</button>` });
  }).join('');
  const ok = S.lineupOK(L, t);
  return `${luEditor(L, t, ok)}
  <div class="grid2"><div class="card"><h3>訓練說明</h3><p class="mute">每週替每位球員擲一次骰子，練的那一項可能 +1、不變或 −1；那一項越高越難進步。守備範圍每次是下限 −1 或上限 +1（不低於 4、不高於 95）。投手的「體力」訓練是提高體力上限。季末不調薪的球員，下一季訓練沒有效果；調 10% 的進步機率最高。</p>
  <p class="mute"><b>投手角色與體力</b>：在輪值裡的是先發投手，其他是牛棚投手。季中改角色（加入或移出輪值）後，要等一週（4 場）才能再改。<br>
  ・先發出賽：每位打者扣 ${S.STA_SP} 點；後援出賽：每位打者扣 ${S.STA_RP} 點。先發投手去後援、或牛棚投手去先發，每位打者多扣 ${S.STA_MIS} 點。專注投球每位打者再多扣 ${S.FOCUS_STA} 點。<br>
  ・恢復：先發投手休息第 1 天 +8、第 2 天 +10、第 3 天 +12，越休越多；牛棚投手每天固定 +12。當天有上場就不恢復。體力上限最高 ${S.STA_MAX}。<br>
  ・輪值依序輪流，體力不夠（低於 20 或離上限 3 點以上）的人會被跳過。</p></div></div>
  <p class="mute" style="margin:12px 0 0">名單總人數 ${F.length + Ps.length}／上限 ${S.MAXT}（野手至少 ${S.MINF}、投手至少 ${S.MINP}）</p>
  <h3 style="margin-top:16px">野手（${F.length}${LIM('F')}）</h3><div class="plist">${fRows}</div>
  <h3 style="margin-top:16px">投手（${Ps.length}${LIM('P')}）</h3><div class="plist">${pRows}</div>`;
}
/* 球員市場 */
function vSMarket() {
  const L = G.L, t = L.human;
  const ids = sFilter(L.free);
  const acq = S.acqOK(L, t), can = id => acq && S.canSign(L, t, id) && !(L.relWeek && L.relWeek[id] === S.weekOf(L.day) && L.phase === 'regular');
  return `<div class="grid2"><div><p class="mute">沒被選走的球員都可以隨時簽下，月薪照列表。簽人要在名單人數與月薪上限內；剛釋出的人當週不能簽回。<b>每天最多補進一位</b>（簽自由球員、簽洋將、交易換來球員，三者合計一天一筆）。${acq ? '' : '<br><b class="neg">今天已經補進過球員了，明天再來。</b>'}${L.phase === 'offseason' ? '新秀選秀後沒被選走的新秀也在這裡。' : ''}</p>${sFilterBar()}
  <div class="pool scroll">${sPoolTable(ids, 'ssign', can, '簽下')}</div></div>
  <div style="display:grid;gap:12px;align-content:start">${myRosterCard()}</div></div>`;
}
/* 戰績與排行 */
/* 完整個人成績表：點表頭排序 */
function fullStats(kind) {
  const L = G.L, me = L.human, games = Math.max(1, L.rec.year[me].w + L.rec.year[me].l);
  const sv = G.sts && G.sts.kind === kind ? G.sts : (G.sts = { kind, k: kind === 'F' ? 'avg' : 'era', asc: kind === 'P' });
  const ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const f3 = v => v.toFixed(3).replace(/^0/, '');
  const C = kind === 'F' ? [
    ['g', '出賽', x => x.g || 0], ['ab', '打數', x => x.ab], ['h', '安打', x => x.h], ['d', '二三安', x => x.d || 0], ['hr', '全壘打', x => x.hr], ['rbi', '打點', x => x.rbi], ['r', '得分', x => x.r || 0],
    ['bb', '四壞', x => x.bb || 0], ['k', '三振', x => x.k || 0], ['sb', '盜壘', x => x.sb || 0],
    ['avg', '打擊率', x => x.ab ? x.h / x.ab : 0, f3], ['obp', '上壘率', x => (x.ab + (x.bb || 0)) ? (x.h + (x.bb || 0)) / (x.ab + (x.bb || 0)) : 0, f3],
    ['slg', '長打率', x => x.ab ? (x.h + (x.d || 0) + 3 * x.hr) / x.ab : 0, f3], ['ops', 'OPS', x => (x.ab + (x.bb || 0) ? (x.h + (x.bb || 0)) / (x.ab + (x.bb || 0)) : 0) + (x.ab ? (x.h + (x.d || 0) + 3 * x.hr) / x.ab : 0), f3]]
    : [['g', '出賽', x => x.g || 0], ['w', '勝', x => x.w || 0], ['l', '敗', x => x.l || 0], ['sv', '救援', x => x.sv || 0], ['hd', '中繼', x => x.hd || 0], ['outs', '局數', x => x.outs, ip],
    ['h', '被安打', x => x.h || 0], ['r', '失分', x => x.r], ['bb', '四壞', x => x.bb || 0], ['k', '三振', x => x.k || 0],
    ['era', '防禦率', x => x.outs ? x.r * 27 / x.outs : 99, v => v === 99 ? '—' : v.toFixed(2)], ['whip', 'WHIP', x => x.outs ? ((x.h || 0) + (x.bb || 0)) * 3 / x.outs : 99, v => v === 99 ? '—' : v.toFixed(2)], ['k9', '每九局三振', x => x.outs ? (x.k || 0) * 27 / x.outs : 0, v => v.toFixed(1)]];
  const qual = kind === 'F' ? x => x.ab + (x.bb || 0) >= games * 2.5 : x => x.outs >= games * 3;
  let rows = Object.entries(L.stats).filter(([id, x]) => L.pl[id] && L.pl[id].kind === kind && (kind === 'F' ? x.ab != null && x.ab > 0 : x.outs > 0));
  if (G.stmine) rows = rows.filter(([id]) => L.own[id] === me);
  const rate = ['avg', 'obp', 'slg', 'ops', 'era', 'whip', 'k9'].includes(sv.k);
  if (G.stq !== false && rate) rows = rows.filter(([, x]) => qual(x));
  const col = C.find(c => c[0] === sv.k) || C[0];
  rows.sort((a, b) => (sv.asc ? 1 : -1) * (col[2](a[1]) - col[2](b[1])));
  const th = C.map(([k, h]) => `<th class="sortable ${sv.k === k ? 'on' : ''}" data-act="stsort" data-v="${k}">${h}${sv.k === k ? (sv.asc ? ' ▲' : ' ▼') : ''}</th>`).join('');
  const tb = rows.map(([id, x], i) => `<tr class="${L.own[id] === me ? 'me' : ''}"><td class="num">${i + 1}</td><td class="l"><b class="pn" data-act="pinfo" data-v="${id}">${esc(L.pl[id].n)}</b> <span class="mute sm">${L.own[id] != null ? TN(L.own[id]) : '自由球員'}</span></td>${C.map(([k, , f, fmt]) => `<td class="num">${fmt ? fmt(f(x)) : f(x)}</td>`).join('')}</tr>`).join('');
  const qn = kind === 'F' ? `規定打席 ${Math.ceil(games * 2.5)}` : `規定局數 ${Math.ceil(games)}`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${kind === 'F' ? '打擊' : '投手'}成績（${rows.length} 人）</h3>
    <div class="row"><button class="${G.stmine ? 'go' : ''}" data-act="stmine">${G.stmine ? '只看我的球隊' : '全部球隊'}</button><button class="${G.stq !== false ? 'go' : ''}" data-act="stq">${G.stq !== false ? `率類只列達${qn}` : '率類不限'}</button></div></div>
    <p class="mute sm">點表頭排序。打擊率、防禦率這類「率」的排序預設只列出達到${qn}的球員；計數類（全壘打、三振…）全部列出。</p>
    <div class="tscroll"><table class="ftab stt"><thead><tr><th>#</th><th class="l">球員</th>${th}</tr></thead><tbody>${tb || '<tr><td colspan="20" class="mute">還沒有資料</td></tr>'}</tbody></table></div></div>`;
}
function vSStats() {
  const L = G.L;
  if (!L.rec) return '<p class="mute">球季還沒開始。</p>';
  const stv = G.stv || 'lead';
  const nav = `<div class="row stabs msub">${[['lead', '🏆 戰績與排行榜'], ['F', '🏏 打擊成績表'], ['P', '⚾ 投手成績表']].map(([k, l]) => `<button class="${stv === k ? 'go' : ''}" data-act="stv" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (stv !== 'lead') return nav + fullStats(stv);
  const S0 = Object.entries(L.stats), name = id => `${esc(L.pl[id].n)} <span class="mute">${L.own[id] != null ? TN(L.own[id]) : '自由球員'}</span>`;
  const games = Math.max(1, L.rec.year[0].w + L.rec.year[0].l);
  const bat = S0.filter(([id, x]) => L.pl[id].kind === 'F' && x.ab >= games * 2.5);
  const pit = S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.outs >= games * 3);
  const list = (arr, f, fmt, title, asc) => `<div class="card"><h3>${title}</h3>${arr.slice().sort((a, b) => asc ? f(a[1]) - f(b[1]) : f(b[1]) - f(a[1])).slice(0, 5).map(([id, x], i) => `<div class="row" style="justify-content:space-between"><span>${i + 1}. ${name(id)}</span><b class="num">${fmt(x)}</b></div>`).join('') || '<span class="mute">資格不足</span>'}</div>`;
  const hist = L.hist.length ? `<div class="card"><h3>歷屆冠軍</h3>${L.hist.map(h => `<div>第 ${h.year} 季：🏆 ${TN(h.champ)}・亞軍 ${TN(h.runner)}・全年第一 ${TN(h.best)}</div>`).join('')}</div>` : '';
  const leaders = `${list(bat, x => x.h / x.ab, x => (x.h / x.ab).toFixed(3).replace(/^0/, ''), '打擊率')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.hr, x => x.hr, '全壘打')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.rbi, x => x.rbi, '打點')}${list(S0.filter(([id]) => L.pl[id].kind === 'F'), x => x.sb, x => x.sb, '盜壘')}
  ${list(pit, x => x.r * 27 / x.outs, x => (x.r * 27 / x.outs).toFixed(2), '防禦率', true)}${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.w || 0, x => x.w || 0, '勝投')}
  ${list(S0.filter(([id]) => L.pl[id].kind === 'P'), x => x.k || 0, x => x.k || 0, '三振')}${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.sv), x => x.sv, x => x.sv, '救援')}
  ${list(S0.filter(([id, x]) => L.pl[id].kind === 'P' && x.hd), x => x.hd, x => x.hd, '中繼')}`;
  if (S.DIVS) return `${nav}<div class="grid2">${divTables()}</div>${hist}<div class="grid2" style="align-content:start;margin-top:12px">${leaders}</div>`;
  return `${nav}<div class="grid2"><div style="display:grid;gap:12px;align-content:start">${standTable('year', '全年戰績')}${standTable('h1', '上半季')}${L.day >= S.HALF ? standTable('h2', '下半季') : ''}${hist}</div>
  <div class="grid2" style="align-content:start">${leaders}</div></div>`;
}
/* 休賽季 */
function vSOff() {
  const L = G.L, t = L.human, T = myT(), step = L.off.step;
  const P = L.playoff, h = L.hist[L.hist.length - 1];
  const head = h ? `<div class="card"><h2>第 ${h.year} 季總冠軍：${TN(h.champ)}</h2><p class="mute">亞軍 ${TN(h.runner)}・${h.divs ? `分區冠軍 ${h.divs.map(TN).join('、')}` : `上半季 ${TN(h.h1)}・下半季 ${TN(h.h2)}`}・全年勝率第一 ${TN(h.best)}</p><p>你的戰績 ${h.rec[t][0]}-${h.rec[t][1]}・本季門票收入 ${money(T.earn || 0)}・薪資支出 ${money(T.spent || 0)}</p></div>` : '';
  const aw = h && L.awards && L.awards[h.year];
  const awCard = aw && aw.length ? (() => { const mine = aw.filter(a => a.t === t).reduce((x, a) => x + a.amt, 0);
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">第 ${h.year} 季個人獎項</h2>${mine ? `<b class="money">你的球隊獎金 ${Math.round(mine)} 萬</b>` : ''}</div>
    <div class="plist">${aw.map(a => `<div class="mrow ${a.t === t ? 'mine' : ''}"><b class="ml">${esc(a.label)}</b><span class="mn">${esc(a.n)} <span class="mute">${a.t == null ? '自由球員' : esc(TN(a.t))}</span></span><span class="ms">${esc(a.val)}・<b class="num">${a.amt} 萬</b></span></div>`).join('')}</div>
    <p class="mute" style="margin-top:6px">獎金發給球員所屬的球隊。金手套依該守位的守備成功率：（接殺、刺殺＋傳球對決勝）÷（守備機會＋傳球對決）。</p></div>`; })() : '';
  if (step === 'raise') {
    const cap = S.capOf(L.year + 1), pay = S.payroll(L, t), R = L.off.raises || {};
    const rows = T.roster.slice().sort((a, b) => (R[b] ? R[b].to - R[b].from : 0) - (R[a] ? R[a].to - R[a].from : 0)).map(id => {
      const p = L.pl[id], r = R[id], st0 = L.stats[id];
      const perf = p.kind === 'F' ? (st0 && st0.ab ? `${(st0.h / st0.ab).toFixed(3).replace(/^0/, '')}・${st0.hr} 轟` : '—') : (st0 && st0.outs ? `${st0.w || 0} 勝 ${st0.l || 0} 敗・${(st0.r * 27 / st0.outs).toFixed(2)}` : '—');
      const d = r ? r.to - r.from : 0;
      return prow(p, { wide: true, sta: p.kind === 'P' ? p.mx : null, price: r ? `${r.from} → <b class="${d > 0 ? 'neg' : d < 0 ? 'pos' : ''}">${r.to}</b> 萬` : `${L.sal[id]} 萬`,
        ex: `<span>本季 ${perf}</span>${r ? `<span class="${d > 0 ? 'neg' : d < 0 ? 'pos' : 'mute'}">${r.pct > 0 ? '+' : ''}${r.pct}%</span><span class="mute sm">${esc(r.why.join('、') || '表現普通，不調整')}</span>` : '<span class="mute">新加入</span>'}`,
        btn: `<button class="ghost" data-act="srel" data-v="${id}">${G.relPending === id ? '確定釋出？' : '釋出'}</button>` });
    }).join('');
    const lg = Object.entries(R).filter(([id, r]) => r.to > r.from && L.pl[id]).sort((a, b) => (b[1].to - b[1].from) - (a[1].to - a[1].from)).slice(0, 6)
      .map(([id, r]) => `<div class="mute sm">${esc(L.pl[id].n)}（${L.own[id] != null ? TN(L.own[id]) : '自由球員'}）${r.from} → ${r.to} 萬</div>`).join('');
    return `${head}${awCard}<div class="card"><h2>依表現調薪</h2><p class="mute">每位球員依本季表現自動調薪（單年最多 ±${Math.round(S.RAISE_MAX * 100)}%）：打擊看 OPS 在聯盟規定打席球員中的排名，再加全壘打、盜壘；先發看防禦率排名，再加勝投、三振；後援看防禦率、救援、中繼；拿到個人獎項另外加薪。表現不佳或出賽太少會減薪。訓練不再跟調薪有關。</p>
    <p>調薪後月薪總額：<b class="num ${pay > cap ? 'tired' : ''}">${pay}</b>／下一季上限 ${cap} 萬${pay > cap ? `　<b class="neg">超過 ${pay - cap} 萬，要先釋出球員或交易出去才能繼續</b>` : ''}</p>
    ${lg ? `<div class="card"><h3 style="margin-top:0">聯盟調薪最多</h3>${lg}</div>` : ''}
    <div class="plist">${rows}</div>
    <div class="row" style="margin-top:12px"><button class="go" data-act="sraiseok" ${pay > cap ? 'disabled' : ''}>確定，進行新秀選秀</button></div></div>`;
  }
  const msg = S.canStartNext(L);
  return `${head}${awCard}<div class="card"><h2>準備第 ${L.year} 季</h2><p>薪資上限 ${S.curCap(L)} 萬，目前月薪 ${S.payroll(L, t)} 萬，現金 ${money(T.cash)}。</p>
  ${msg ? `<p class="tired">${esc(msg)}</p>` : '<p class="mute">可以到「球員市場」補人、「陣容與訓練」調整打序和訓練項目。</p>'}
  <button class="go" data-act="snext" ${msg ? 'disabled' : ''}>開始第 ${L.year} 季</button></div>`;
}
/* 模擬 */
function simUntil(mode) {
  const L = G.L;
  if (L.manual) return toast('請先打完進行中的比賽');
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('名單或先發打序不完整，請先調整'); }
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
    if (done()) { G.simming = false; saveL(); G.sv = 'hub'; if (L.phase === 'draft') { toast('季中新秀選秀開始！'); return runCpuDraft(); } render(); if (L.phase === 'over') toast('資金用盡，經營結束'); else if (cashZone(L.teams[L.human].cash) > zone0) toast('資金掉到警戒線，模擬先暫停'); else if (L.offer && L.offer.key !== off0) toast(`${L.teams[L.offer.t].name}來談交易，模擬先暫停`); return; }
    render(); setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
function seasonPlay() {
  const L = G.L, g = S.humanGame(L);
  if (!g) return;
  if (!S.rosterReady(L, L.human)) { G.sv = 'roster'; render(); return toast('名單或先發打序不完整，請先調整'); }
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
    case 'season': G.L = G.L || loadL(); G.L0 = G.L; G.view = 'season'; G.sv = 'hub'; if (G.L && G.L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snew': G.L0 = G.L; G.L = null; G.view = 'season'; render(); return true;
    case 'srestart': {
      if (!G.rstAsk) { G.rstAsk = true; render(); return true; }
      G.rstAsk = false; const L = G.L;
      if (L && L.phase !== 'over') { const x = ckSnap(L); x.label = '放棄前・' + x.label; const a = (ld(CK_KEY) || []).filter(y => y && y.data); a.unshift(x); try { sv(CK_KEY, a.slice(0, 3)); } catch (e) { } }
      G.L0 = G.L; G.L = null; G.view = 'season'; render(); return true; }
    case 'scancel': if (G.L0) { G.L = G.L0; G.sv = 'hub'; } render(); return true;
    case 'sv': G.sv = v; render(); return true;
    case 'fscope': G.fscope = v; render(); return true;
    case 'mgsub': G.msub = v; render(); return true;
    case 'seq': { const [k, op] = v.split(':'); if (op === 'buy') { if (!S.buyEq(G.L, G.L.human, k)) toast('現金不夠'); } else if (G.eqAsk === k) { S.dropEq(G.L, G.L.human, k); G.eqAsk = null; } else G.eqAsk = k; saveL(); render(); return true; }
    case 'stv': G.stv = v; render(); return true;
    case 'stsort': { const sv = G.sts; if (sv.k === v) sv.asc = !sv.asc; else { sv.k = v; sv.asc = ['era', 'whip', 'l', 'r', 'h', 'bb'].includes(v) && sv.kind === 'P'; } render(); return true; }
    case 'stmine': G.stmine = !G.stmine; render(); return true;
    case 'stq': G.stq = G.stq === false; render(); return true;
    case 'offcmp': G.offCmp = !G.offCmp; render(); return true;
    case 'gotac': G.sv = 'mgmt'; G.msub = 'tac'; render(); return true;
    case 'srename': {
      const L = G.L, el = document.getElementById('srn'), n = ((el && el.value) || '').trim().slice(0, 16);
      if (!n) { toast('請輸入球隊名稱'); return true; }
      if (L.teams.some((T, t) => t !== L.human && T.name === n)) { toast('這個名稱跟其他球隊重複了'); return true; }
      if (L.names) L.names[L.human] = n;
      L.teams[L.human].name = n; saveL(); toast(`球隊改名為「${n}」`); render(); return true;
    }
    case 'sdiff': { const L = G.L; if ((L.diff || 0) !== +v) { L.diff = +v; L.news.unshift({ y: L.year, d: L.day, text: `聯盟難度改為「${S.DIFF_N[+v]}」`, cls: '' }); for (let t = 0; t < S.NT; t++) if (t !== L.human) { S.autoLineup(L, t); } saveL(); } render(); return true; }
    case 'stac': { const T = myT(); if (v === 'reset') T.tac = {}; else { const [k, x] = v.split(':'); T.tac = Object.assign({}, T.tac, { [k]: +x }); } saveL(); render(); return true; }
    case 'trteam': G.tr = { y: G.L.year, b: +v, give: (G.tr && G.tr.give) || [], get: [], cash: (G.tr && G.tr.cash) || 0 }; render(); return true;
    case 'trclear': if (G.tr) { G.tr.give = []; G.tr.get = []; G.tr.cash = 0; } render(); return true;
    case 'tvt': G.tv.t = v; render(); return true;
    case 'tvk': G.tv.k = v; G.tv.s = 'tal'; G.tv.asc = false; render(); return true;
    case 'tvsort': if (G.tv.s === v) G.tv.asc = !G.tv.asc; else { G.tv.s = v; G.tv.asc = ['age', 'era', 'whip', 'sal'].includes(v); } render(); return true;
    case 'tvadd': {   // 從一覽表直接加入交易
      const L = G.L, t = L.own[v], me = L.human;
      if (t == null || !S.tradeOpen(L)) return true;
      if (!G.tr || G.tr.y !== L.year) G.tr = { y: L.year, b: null, give: [], get: [], cash: 0 };
      const tr = G.tr, list = t === me ? tr.give : tr.get;
      if (t !== me && tr.b !== t) { tr.b = t; tr.get = []; }
      const i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1); else if (list.length >= S.TRADE_MAX) toast(`每邊最多 ${S.TRADE_MAX} 位球員`); else list.push(v);
      if (t !== me) toast(`交易對象：${TN(t)}`);
      render(); return true; }
    case 'trask': { const tr = G.tr; if (!tr || tr.b == null) return true; const r = S.tradeAsk(G.L, tr.b, tr.give.slice(), tr.get.slice(), tr.cash);
      if (r.err) { toast(r.err); return true; } if (r.ok) { tr.give = []; tr.get = []; tr.cash = 0; toast('交易成交！'); } saveL(); render(); return true; }
    case 'offer': {
      if (v === 'yes' && !G.offAsk) { G.offAsk = true; render(); return true; }
      G.offAsk = false; const r = S.offerReply(G.L, v === 'yes'); if (r.err) toast(r.err); else if (r.ok) toast('交易成交！'); saveL(); render(); return true; }
    case 'sfk': G.sf = { kind: v, pos: 'all', sort: 'sc' }; render(); return true;
    case 'sfpos': G.sf.pos = v; render(); return true;
    case 'sdpick': {
      if (L.draft.kind === 'main' && G.pickWarn !== v) {   // 高風險的選擇要按兩次
        const b = draftBudgetInfo(L, t, v);
        if (b.lv) { G.pickWarn = v; toast(b.lv === 2 ? `選了 ${L.pl[v].n}（${money(L.sal[v])}）之後，補滿最低人數只剩 ${money(Math.max(0, b.spare))} 可以自由花。確定的話再按一次「選」` : `選了 ${L.pl[v].n} 之後，剩下 ${b.tn} 人平均每人只剩 ${money(b.avg)}。確定的話再按一次「選」`); render(); return true; }
      }
      G.pickWarn = null; if (S.draftPick(L, t, v)) runCpuDraft(); return true;
    }
    case 'sdauto1': { const id = S.cpuDraftChoice(L, t); if (id) S.draftPick(L, t, id); runCpuDraft(); return true; }
    case 'sdautoall': { let k = 0; while (L.phase === 'draft' && k++ < 3000) S.cpuDraftStep(L); runCpuDraft(); return true; }
    case 'sdpass': if (S.draftPass(L, t)) runCpuDraft(); else toast(`至少要有 ${S.MINF} 位野手（含捕手）和 ${S.MINP} 位投手才能結束`); return true;
    case 'ssim': simUntil(v); return true;
    case 'ssave': { try { sv(MS_KEY, ckSnap(G.L)); toast('已手動存檔'); } catch (e) { toast('存檔失敗：瀏覽器空間不足'); } render(); return true; }
    case 'sload': { if (G.ckAsk !== v) { G.ckAsk = v; render(); return true; } const x = v === 'm' ? ld(MS_KEY) : (ld(CK_KEY) || [])[+v.slice(1)]; ckLoad(x); return true; }
    case 'sscout': {
      const L = G.L, me = L.human, f = G.scf;
      if (v.startsWith('tier:')) f.tier = +v.slice(5);
      else if (v === 'send') { if (!S.sendScout(L, me, f.tier, f.kind, f.pos, f.style)) toast('現金不夠，或已經有球探在外面'); }
      else if (v === 'drop') { if (G.dropAsk) { S.scoutDrop(L, me); G.dropAsk = false; } else G.dropAsk = true; }
      else if (v === 'okres') G.scoutRes = null;
      else if (v.startsWith('sign:')) { const r = S.scoutSign(L, me, +v.slice(5)); if (r && r.err) toast(r.err); else if (r) G.scoutRes = r; }
      saveL(); render(); return true;
    }
    case 'scheer': myT().cheer = !myT().cheer; saveL(); render(); return true;
    case 'sfac': { const [k, op] = v.split(':'); if (op === 'build') { if (!S.buildFac(G.L, G.L.human, k)) toast('現金不夠或已經蓋好了'); } else if (G.razeAsk === k) { S.razeFac(G.L, G.L.human, k); G.razeAsk = null; } else { G.razeAsk = k; } saveL(); render(); return true; }
    case 'shire': if (!S.hireCoach(G.L, G.L.human, v)) toast('這個位置已經有教練，或教練已被別隊聘走'); saveL(); render(); return true;
    case 'sfire': if (G.fireAsk === v) { S.fireCoach(G.L, G.L.human, v); G.fireAsk = null; } else G.fireAsk = v; saveL(); render(); return true;
    case 'splay': seasonPlay(); return true;
    case 'sresume': seasonResume(); return true;
    case 'sback': seasonBack(); return true;
    case 'ssign': if (S.signFree(L, t, v)) { saveL(); toast(`簽下 ${L.pl[v].n}`); } else if (!S.acqOK(L, t)) toast(S.ACQ_MSG); return true;
    case 'srel': if (G.relPending !== v) { G.relPending = v; toast(`再按一次「確定釋出？」就會釋出 ${L.pl[v].n}`); render(); } else { G.relPending = null; S.release(L, t, v); toast(`已釋出 ${L.pl[v].n}`); saveL(); render(); } return true;
    case 'slup': case 'sldown': { const o = T.lu.order, i = +v, j = a === 'slup' ? i - 1 : i + 1; if (j >= 0 && j < o.length) { [o[i], o[j]] = [o[j], o[i]]; saveL(); render(); } return true; }
    case 'slout': { const id = T.lu.order[+v]; G.slotOut = id; toast(`點選板凳球員的「上先發」來換下 ${L.pl[id].n}`); render(); return true; }
    case 'slin': {
      const out = G.slotOut && T.lu.order.includes(G.slotOut) ? G.slotOut : null;
      if (!out) { toast('先在打序表按 ✕ 選要換下的人'); return true; }
      const i = T.lu.order.indexOf(out); T.lu.order[i] = v;
      const k = Object.keys(T.lu.field).find(x => T.lu.field[x] === out); T.lu.field[k] = v; G.slotOut = null; saveL(); render(); return true;
    }
    case 'slauto': S.autoLineup(L, t); G.lsel = null; saveL(); render(); return true;
    case 'lpick': luPick(v); return true;
    case 'srotin': { const lk = S.rotLock(G.L, G.L.human, v); if (lk) toast(`這位投手剛改過角色，還要 ${lk} 場才能再改`); else if (T.rot.length >= 7) toast('輪值最多 7 人'); else { S.rotSet(G.L, G.L.human, v, true); saveL(); render(); } return true; }
    case 'srotout': { const lk = S.rotLock(G.L, G.L.human, v); if (lk) toast(`這位投手剛改過角色，還要 ${lk} 場才能再改`); else if (T.rot.length <= 3) toast('輪值至少 3 人'); else { S.rotSet(G.L, G.L.human, v, false); saveL(); render(); } return true; }
    case 'srotup': { const i = T.rot.indexOf(v); if (i > 0) { [T.rot[i - 1], T.rot[i]] = [T.rot[i], T.rot[i - 1]]; saveL(); render(); } return true; }
    case 'sraise': { const [id, r] = v.split(':'); S.setRaise(L, t, id, +r); render(); return true; }
    case 'sraiseall': for (const id of T.roster) S.setRaise(L, t, id, +v); render(); return true;
    case 'sraiseok': if (S.payroll(L, t) > S.capOf(L.year + 1)) { toast('月薪總額超過下一季上限，請先釋出或交易球員'); return true; } S.confirmRaises(L); saveL(); if (L.phase === 'draft') runCpuDraft(); else render(); return true;
    case 'snext': if (S.startNext(L)) { G.sv = 'hub'; saveL(); toast(`第 ${L.year} 季開打！`); } else toast(S.canStartNext(L)); render(); return true;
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
  if (e.k === 'half' && e.off != null && G.s) {
    G.s._vo = e.off; render();
    window.YQA.halfBanner(`${e.inning} 局${e.hn || ''}`, `${G.s.names[e.off]} 進攻`, SLOTHEX[slotOf(G.s, e.off)], f ? 0.7 : 1.6);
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
  if (s.phase === 'final') { if (!G.recorded && s.notes.some(n => n.k === 'walkoff')) window.YQA.cheer('再見！', 3); record(); return; }
  const P = s.pending;
  const waitPitch = P && P.type === 'offense' && !s.human[P.team] && s.human[E.defT(s)] && !G.pitchReady;
  if (P && !s.human[P.team] && !waitPitch) {
    if (P.type === 'offense') G.pitchReady = false;
    G.busy = true;
    setTimeout(() => { G.busy = false; if (G.paused || G.s !== s) return; E.cpuStep(s); pump(); }, P.type === 'draft' ? (fast() ? 120 : 450) : P.type === 'coin' ? 1200 : (fast() ? 200 : 700));
  }
}
function save() { if (G.s && G.s.season) { if (G.L) { G.L.manual = G.s; saveL(); } return; } if (G.s && G.s.phase !== 'final') sv('yq_save', G.s); else sv('yq_save', null); }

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
  track(`finish-${s.season ? 'season' : s.mode}`);
  if (s.mode === 'cpu' && s.result.winner === 0) {
    const g = prog(isSG(s)); g.unlocked = Math.max(g.unlocked, Math.min(4, s.level + 1)); g.won = g.won || []; g.won[s.level] = true; sv(progKey(isSG(s)), g);
  }
  sv('yq_save', null); G.saved = null;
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
        try { const ps = await G.user.profiles([...new Set(all.map(m => m.u))]); for (const id in ps) G.names[id] = (ps[id] && ps[id].name) || '玩家'; } catch (e) { }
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
    await ref.set({ msgs }); toast('已送出，謝謝回報！');
  } catch (e) { G.canWrite = false; toast('送出失敗，你可能沒有寫入權限'); }
}
async function delBug(u, t) {
  try { const ref = G.db.doc('bugs/' + u), snap = await ref.get(); if (!snap.exists) return; await ref.set({ msgs: (snap.data().msgs || []).filter(m => +m.t !== +t) }); } catch (e) { toast('刪除失敗'); }
}
async function adminLoad() {
  G.adminData = null; render();
  if (!G.db) { G.adminData = { err: '目前無法連線到資料庫。' }; render(); return; }
  try {
    const snap = await G.db.collection('plays').get();
    let visits = 0; const games = [];
    for (const d of snap.docs) { const x = d.data() || {}; visits += +x.visits || 0; for (const g of x.games || []) if (g && g.score && g.team) games.push(g); }
    G.adminData = { visitors: snap.size, visits, games };
  } catch (e) { G.adminData = { err: '讀取失敗。' }; }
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
    case 'pool-sg': { const L = libSel(); L.sg = v === '1' || v === 1; sv('yq_libs', L); render(); break; }
    case 'pool-lv': { const L = libSel(); L.sg = v === '1'; sv('yq_libs', L); render(); break; }
    case 'pool-add': { const L = libSel(); L.add = L.add.includes(v) ? L.add.filter(k => k !== v) : L.add.concat(v); sv('yq_libs', L); render(); break; }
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
    case 'snd': window.YQA.Snd.on = !window.YQA.Snd.on; sv('yq_snd', window.YQA.Snd.on); if (window.YQA.Snd.on) window.YQA.Snd.unlock(); render(); break;
    case 'sbg': window.YQA.Snd.bgOn = !window.YQA.Snd.bgOn; sv('yq_bg', window.YQA.Snd.bgOn); if (window.YQA.Snd.bgOn) window.YQA.Snd.unlock(); render(); break;
    case 'speed': G.speed = fast() ? 'normal' : 'fast'; sv('yq_speed', G.speed); render(); break;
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
      a.download = `野球司令存檔_${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`; document.body.appendChild(a); a.click(); a.remove(); toast('已下載存檔檔案'); } catch (e) { toast('無法下載，請改用複製代碼'); } break; }
    case 'bkcopy': { try { navigator.clipboard.writeText(G.bk.code).then(() => toast('已複製存檔代碼'), () => toast('無法複製，請手動全選代碼')); } catch (e) { toast('無法複製，請手動全選代碼'); } break; }
    case 'bkimp': { const t = (document.getElementById('bkin') || {}).value; if (!t || !t.trim()) { G.bk.err = '請先貼上存檔代碼'; render(); break; } bkImport(t); break; }
    case 'bugcopy': { const t = bugInfo(); try { navigator.clipboard.writeText(`寄到 ${BUG_MAIL}\n\n${t}`).then(() => toast('已複製'), () => toast('無法複製，請手動選取文字')); } catch (e) { toast('無法複製，請手動選取文字'); } break; }
    case 'dopitch': E.changePitcher(s, G.modal.t, v); G.seen = s.evn; G.modal = null; render(); save(); break;
    case 'pwarm': if (!E.warmUp(s, G.modal.t, v)) toast(`同時最多 ${E.WARM_MAX} 人熱身`); G.seen = s.evn; render(); save(); break;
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
  else if (el.dataset.scf) { const f = G.scf, k = el.dataset.scf; f[k] = el.value; if (k === 'kind') { f.pos = f.kind === 'F' ? 'SS' : '先發'; f.style = f.kind === 'F' ? 'sk' : 'k'; } render(); }
  else if (el.dataset.trsel) { const [side, id] = el.dataset.trsel.split(':'), a = G.tr[side], i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else if (a.length < S.TRADE_MAX) a.push(id); else toast(`每邊最多 ${S.TRADE_MAX} 位`); render(); }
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
    const c = Math.min(S.NT - 1, +(((document.querySelector && document.querySelector('input[name=steam]:checked')) || {}).value || 0)); sv('yq_steam', String(c));
    const n0 = (document.getElementById('sn0').value || '').trim().slice(0, 16);   // 空白就用原本的隊名
    const names = S.TEAM_NAMES.slice(); if (n0) names[c] = names.some((x, i) => i !== c && x === n0) ? n0 + '隊' : n0;
    track('season-new');
    const df = +(((document.querySelector && document.querySelector('input[name=sdiff]:checked')) || {}).value || 0); sv('yq_diff', String(df));
    G.L = S.newLeague({ seed: (Math.random() * 2 ** 31) | 0, names, diff: df, human: c }); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub'; G.view = 'season';
    runCpuDraft(); return;
  }
  if (ev.target.id === 'setupForm') {
    const n0 = (document.getElementById('n0').value || '我的球隊').trim().slice(0, 10) || '我的球隊';
    sv('yq_name', n0);
    if (G.setup.mode === 'three') {
      const two = G.setup.humans === 2, n1 = two ? ((document.getElementById('n1').value || '挑戰者').trim().slice(0, 10) || '挑戰者') : null;
      const sg = libSel().sg, names = two ? [n0, n1, sg ? '黃巾軍' : '魏國隊'] : sg ? [n0, '曹魏軍', '東吳軍'] : [n0, '魏國隊', '吳國隊'];
      if (names.slice(1).includes(n0)) names[0] = n0 + '隊';
      startGame('three', 0, names, two ? [true, true, false] : [true, false, false]);
    }
    else if (G.setup.mode === 'cpu') startGame('cpu', G.setup.level, [n0, libSel().sg ? SG_LV[G.setup.level].foe : `${LV[G.setup.level].name}代表隊`]);
    else startGame('pvp', 0, [n0, (document.getElementById('n1').value || '挑戰者').trim().slice(0, 10) || '挑戰者']);
  } else if (ev.target.id === 'bugForm') {
    const ta = document.getElementById('bugText'); postBug(ta.value); ta.value = '';
  }
});

/* ---------- 出錯時提示回報 ---------- */
window.addEventListener('error', e => { G.lastErr = String((e && (e.message || e.error)) || '未知錯誤').slice(0, 300) + (e && e.filename ? ` @${String(e.filename).split('/').pop()}:${e.lineno}` : ''); if (!G.modal) { G.modal = { kind: 'bug' }; try { render(); } catch (x) { } } });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && /db|permission|network/i.test(String(r))) return; });

/* ---------- 啟動 ---------- */
function start(data) {
  G.L = loadL(); G.sf = { kind: 'F', pos: 'all', sort: 'sc' }; G.sv = 'hub';
  if (data && data.s && data.s.season && G.L) S.applyGameSta(data.s);
  if (data && data.s) { G.s = data.s; G.view = data.view || data.s.phase; G.seen = G.s.evn; }
  else { const saved = ld('yq_save'); if (saved && saved.phase && saved.phase !== 'final' && saved.v === 3) G.saved = saved; }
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
