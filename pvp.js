/* 野球司令 PVP 對戰（測試版）：網頁端。後台是 Google Apps Script（每小時整點自動打一輪） */
(function () {
const API = 'https://script.google.com/macros/s/AKfycbx4aikW5BECoyo9dvGVeNmxsWjGNCmh0ZZ8oqYhPRxoqnNK8BoVyHRTa0BcdOo9v-oU/exec';
const E = window.YQ, S = window.YQS, P = window.YQPVP;
E.init(window.YQ_DATA);
const TPL = S.pvpTemplate(), PLX = TPL.pl;
const BUDGET = P.capLine(S) - S.DRAFT_ROOM, LINE = P.capLine(S), HARD = Math.round(LINE * 1.5);
const app = document.getElementById('app');
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const r1 = v => Math.round(v * 10) / 10;
const stars = n => '★'.repeat(Math.max(0, Math.min(6, n || 0)));
const posOf = p => p.kind === 'P' ? (p.role || '投手') : (p.pos || []).join('/');
const pay = ids => r1(ids.reduce((a, id) => a + (TPL.sal[id] || 0), 0));
const pct = (w, l) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '—');
const DEF_F = () => ({ kind: 'F', pos: 'all', sort: 'sal', q: '', asc: false });
const G = { tab: ld('pvp_tab') || 'board', board: null, me: null, auth: ld('pvp_auth'), msg: '', err: '', busy: false,
  draft: Object.assign(DEF_F(), { ids: [] }), edit: null, fa: DEF_F() };

async function api(q) {
  const r = q ? await fetch(API, { method: 'POST', body: JSON.stringify(q) }) : await fetch(API + '?a=board');
  return r.json();
}
async function run(fn) { G.busy = true; G.err = ''; G.msg = ''; render(); try { await fn(); } catch (e) { G.err = '連線失敗，請稍後再試（' + e.message + '）'; } G.busy = false; render(); }
const loadBoard = () => run(async () => { const b = await api(); if (b.ok) G.board = b; else G.err = b.err; });
const loadMe = () => run(async () => { if (!G.auth) return; const r = await api({ a: 'me', name: G.auth.name, pw: G.auth.pw }); if (r.ok) setMe(r); else { G.err = r.err; } });
function setMe(r) { G.me = r.team; G.rounds = r.rounds; G.edit = { roster: r.team.roster.slice() }; }
function setTab(t) { G.tab = t; sv('pvp_tab', t); G.err = ''; G.msg = ''; render(); if (t === 'board') loadBoard(); if (t === 'me' && G.auth) loadMe(); }

/* ---------- 倒數 ---------- */
function clock() {
  const now = Date.now(), next = Math.ceil((now + 1) / 3600e3) * 3600e3, m = Math.floor((next - now) / 60000), s = Math.floor((next - now) / 1000) % 60;
  document.getElementById('clock').textContent = `下一輪比賽：${new Date(next).getHours()}:00（還有 ${m} 分 ${String(s).padStart(2, '0')} 秒）・Google 排程可能晚幾分鐘才開打`;
}
setInterval(clock, 1000); clock();

/* ---------- 球員清單（選秀、自由球員共用） ---------- */
/* 欄位：可以點表頭排序（再點一次反過來）；守備＝主守位的守備範圍大小（上限−下限，越大越好） */
const zsz = (p, zs) => zs.reduce((a, z) => a + p.tb[z][1] - p.tb[z][0] + 1, 0), IFZ = ['C', '1B', '2B', '3B', 'SS'], OFZ = ['LF', 'CF', 'RF'];   // 落點：內野、外野各幾格
const rngW = (p, pos) => { const [lo, hi] = E.fieldRange(p, pos); return hi - lo; };
const defPos = (p, f) => f.pos !== 'all' && f.kind === 'F' && p.pos.includes(f.pos) ? f.pos : p.pos[0];
const COLS = {
  F: [['sk', '技巧', p => p.sk], ['pw', '力量', p => p.pw], ['sp', '跑速', p => p.sp], ['ar', '肩力', p => p.ar], ['rng', '守備', (p, f) => rngW(p, defPos(p, f))]],
  P: [['ctl', '控球', p => p.ctl], ['vel', '球威', p => p.vel], ['mx', '體力', p => p.mx], ['k', '三振區', p => p.tb.K[1]], ['bb', '四壞區', p => 101 - p.tb.BB[0]], ['if', '內野區', p => zsz(p, IFZ)], ['of', '外野區', p => zsz(p, OFZ)]]
};
const BASE_COLS = [['sal', '月薪', p => TPL.sal[p.id]]];   // 評價欄拿掉（使用者覺得沒用）
function poolTable(f, have, act) {
  let ids = Object.keys(PLX).filter(id => PLX[id].kind === f.kind && !have.includes(id));
  if (f.pos !== 'all') ids = ids.filter(id => f.kind === 'F' ? PLX[id].pos.includes(f.pos) : (PLX[id].role || '') === f.pos);
  if (f.q) ids = ids.filter(id => PLX[id].n.includes(f.q));
  const cols = COLS[f.kind].concat(BASE_COLS), col = cols.find(c => c[0] === f.sort) || BASE_COLS[0], dir = f.asc ? 1 : -1;
  ids.sort((a, b) => dir * (col[2](PLX[a], f) - col[2](PLX[b], f)) || PLX[b].sc - PLX[a].sc);
  return `<div class="row"><button data-k="F" class="${f.kind === 'F' ? 'on' : ''}">野手</button><button data-k="P" class="${f.kind === 'P' ? 'on' : ''}">投手</button>
    <select data-f="pos"><option value="all">全部${f.kind === 'F' ? '守位' : '定位'}</option>${(f.kind === 'F' ? ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] : ['先發', '後援']).map(x => `<option ${f.pos === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <select data-f="sort">${cols.map(c => `<option value="${c[0]}" ${col[0] === c[0] ? 'selected' : ''}>${c[1]}優先</option>`).join('')}</select>
    <button data-asc="1">${f.asc ? '↑ 低→高' : '↓ 高→低'}</button>
    <input data-f="q" placeholder="搜尋姓名" value="${esc(f.q)}" size="8"></div>
  <p class="mute">點表頭也可以排序${f.kind === 'F' ? '；守備＝守備範圍大小（選了守位就看那個守位，否則看第一個守位）' : '；三振區、四壞區、內野區、外野區＝第一顆骰子（1–100）落在那裡的格數：內野區大的是滾地球型（容易出局、少長打），外野區大的是飛球型（長打多）'}</p>
  <div class="scroll"><table><thead><tr><th></th><th>球員</th><th>${f.kind === 'F' ? '守位' : '定位'}</th>${cols.map(c => `<th class="n sort${col[0] === c[0] ? ' on' : ''}" data-sort="${c[0]}">${c[1]}${col[0] === c[0] ? (f.asc ? '↑' : '↓') : ''}</th>`).join('')}</tr></thead><tbody>
  ${ids.slice(0, 150).map(id => { const p = PLX[id]; return `<tr><td><button data-${act}="${id}">${act === 'add' ? '選' : '簽'}</button></td><td>${esc(p.n)}</td><td>${esc(posOf(p))}</td>${cols.map(c => `<td class="n">${Math.round(c[2](p, f))}</td>`).join('')}</tr>`; }).join('')}
  </tbody></table>${ids.length > 150 ? `<p class="mute">只列前 150 位，請用篩選或搜尋</p>` : ''}</div>`;
}
function rosterTable(ids, me, mark) {
  const rows = k => ids.filter(id => PLX[id] && PLX[id].kind === k).sort((a, b) => PLX[b].sc - PLX[a].sc).map(id => {
    const p = PLX[id], inj = me && me.inj && me.inj[id], fm = me && me.form && me.form[id], sta = me && me.sta && me.sta[id];
    return `<tr><td>${mark ? `<button data-${mark}="${id}">${mark === 'del' ? '移除' : '釋出'}</button>` : ''}</td><td>${esc(p.n)} ${inj ? '<span class="pill inj">傷</span>' : ''}${G.edit && me && !me.roster.includes(id) ? '<span class="pill add">新</span>' : ''}</td><td>${esc(posOf(p))}</td>
      <td class="n">${k === 'P' ? `${sta != null ? `${Math.round(sta)}/${p.mx}` : p.mx}・內 ${zsz(p, IFZ)}／外 ${zsz(p, OFZ)}` : `${p.sk}/${p.pw}/${p.sp}/${p.ar}/${rngW(p, p.pos[0])}`}</td><td>${fm ? S.FORM_I[fm.lv] + S.FORM_N[fm.lv] : ''}</td><td class="n">${TPL.sal[id]}</td></tr>`; }).join('');
  return `<table><tr><th></th><th>球員</th><th>守位／定位</th><th class="n">野手：技巧/力量/跑速/肩力/守備・投手：體力・內野／外野區</th><th>狀況</th><th class="n">月薪</th></tr>
    <tr><th colspan="6">野手 ${ids.filter(id => PLX[id] && PLX[id].kind === 'F').length} 人</th></tr>${rows('F')}<tr><th colspan="6">投手 ${ids.filter(id => PLX[id] && PLX[id].kind === 'P').length} 人</th></tr>${rows('P')}</table>`;
}
function rules() {
  return `<div class="card notice"><b>🧪 測試版</b>：規則還在調整，資料可能會重置，請多包涵。<br>
  <span class="mute">玩法：用 ${BUDGET} 萬月薪預算從夢幻台灣大聯盟 698 位歷代球星選秀組隊（同一位球員可以被很多隊選走），開場現金 ${P.PVP.START_CASH} 萬。每小時整點自動跟其他玩家的球隊打一場（電腦代你指揮，地獄等級的頭腦），照季賽規則：每場有收入、每場發日薪、投手體力每天回復、會受傷、手感會起伏（剛加入的球員手感高低和走向都隨機）。建議至少選 4～5 位先發投手，輪值才撐得住。兩場之間可以補進 1 位球員。現金變負就淘汰。每天、每週勝率第一名有獎金（日冠軍至少 ${P.PVP.DAY_MIN} 場、週冠軍至少 ${P.PVP.WEEK_MIN} 場；勝率相同比場數，再比得失分差）。睡覺時可以暫停出賽；超過 ${P.PVP.IDLE_DAYS} 天沒登入會自動停賽。</span></div>`;
}

/* ---------- 畫面 ---------- */
function vBoard() {
  const b = G.board; if (!b) return '<div class="card">讀取排行榜中…</div>';
  const nm = {}; b.teams.forEach(t => nm[t.key] = t);
  const recT = (rec, min) => { const ks = Object.keys(rec || {}).filter(k => nm[k]).sort((a, c) => { const A = rec[a], C = rec[c], pa = A.w / Math.max(1, A.w + A.l), pc = C.w / Math.max(1, C.w + C.l); return pc - pa || (C.w + C.l) - (A.w + A.l) || (C.rs - C.ra) - (A.rs - A.ra); });
    return ks.length ? `<table><tr><th>#</th><th>球隊</th><th class="n">勝-敗</th><th class="n">勝率</th><th class="n">得失分差</th><th></th></tr>${ks.map((k, i) => { const r = rec[k]; return `<tr class="${G.me && G.me.key === k ? 'me' : ''}"><td>${i + 1}</td><td>${esc(nm[k].name)}</td><td class="n">${r.w}-${r.l}</td><td class="n">${pct(r.w, r.l)}</td><td class="n">${r.rs - r.ra > 0 ? '+' : ''}${r.rs - r.ra}</td><td class="mute">${r.w + r.l < min ? `未滿 ${min} 場` : ''}</td></tr>`; }).join('')}</table>` : '<p class="mute">還沒有比賽</p>'; };
  const all = b.teams.slice().sort((a, c) => (c.alive - a.alive) || (c.w / Math.max(1, c.w + c.l)) - (a.w / Math.max(1, a.w + a.l)) || c.g - a.g);
  return `<div class="card"><h2>🏅 今日戰績（${b.day ? b.day.id : ''}）</h2>${recT(b.day && b.day.rec, P.PVP.DAY_MIN)}</div>
  <div class="card"><h2>🏆 本週戰績（${b.week ? b.week.id : ''} 起）</h2>${recT(b.week && b.week.rec, P.PVP.WEEK_MIN)}</div>
  <div class="card"><h2>📋 全部球隊（${b.teams.length} 隊）</h2>${all.length ? `<div class="scroll"><table><tr><th>球隊</th><th class="n">勝-敗</th><th class="n">勝率</th><th class="n">現金</th><th>狀態</th></tr>${all.map(t => `<tr class="${G.me && G.me.key === t.key ? 'me' : ''}"><td>${esc(t.name)}</td><td class="n">${t.w}-${t.l}</td><td class="n">${pct(t.w, t.l)}</td><td class="n">${Math.round(t.cash)}</td><td>${!t.alive ? '💸 淘汰' : t.paused ? '😴 暫停' : t.idle ? `💤 閒置（${P.PVP.IDLE_DAYS} 天沒上線）` : '⚾ 出賽中'}</td></tr>`).join('')}</table></div>` : '<p class="mute">還沒有人報名，快來當第一隊！</p>'}</div>
  <div class="card"><h2>👑 歷屆冠軍</h2>${(b.champs || []).length ? b.champs.map(c => `<div>${c.kind === 'day' ? '🏅 日冠軍' : '🏆 週冠軍'} ${esc(c.id)}：<b>${esc(c.name)}</b>（${c.w} 勝 ${c.l} 敗，獎金 ${c.bonus} 萬）</div>`).join('') : '<p class="mute">還沒有冠軍</p>'}</div>
  <div class="card"><h2>📰 聯盟消息</h2>${(b.news || []).map(n => `<div>${esc(n.t)} <span class="mute">${new Date(n.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') || '<p class="mute">還沒有消息</p>'}</div>
  <p class="mute">已經打了 ${b.rounds} 輪${b.last ? `・上一輪 ${new Date(b.last).toLocaleString('zh-TW')}` : ''}</p>`;
}
function vLogin() {
  return `<div class="card"><h2>登入我的球隊</h2><div class="row"><input id="ln" placeholder="隊名" value="${esc(G.auth ? G.auth.name : '')}"><input id="lp" type="password" placeholder="密碼"><button class="go" data-a="login">登入</button></div>
  <p class="mute">還沒有球隊？到「🆕 報名選秀」組一隊。</p></div>`;
}
/* 球員成績（PVP 累計）：打者打擊率、上壘率、全壘打…；投手防禦率（失分算）、局數、勝敗救援、WHIP */
function statsCard(T) {
  const st = T.stats || {}, f3 = v => v.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const bats = T.roster.filter(id => PLX[id] && PLX[id].kind === 'F' && st[id] && st[id].ab != null && (st[id].ab + st[id].bb) > 0).sort((a, b) => (st[b].ab + st[b].bb) - (st[a].ab + st[a].bb));
  const pits = T.roster.filter(id => PLX[id] && PLX[id].kind === 'P' && st[id] && st[id].outs > 0).sort((a, b) => st[b].outs - st[a].outs);
  if (!bats.length && !pits.length) return '<div class="card"><h2>📊 球員成績</h2><p class="mute">還沒有比賽紀錄</p></div>';
  return `<div class="card"><h2>📊 球員成績（PVP 累計）</h2>
  <div class="scroll"><table><thead><tr><th>打者</th><th class="n">出賽</th><th class="n">打數</th><th class="n">安打</th><th class="n">二安</th><th class="n">全壘打</th><th class="n">打點</th><th class="n">得分</th><th class="n">保送</th><th class="n">三振</th><th class="n">盜壘</th><th class="n">打擊率</th><th class="n">上壘率</th><th class="n">長打率</th></tr></thead><tbody>
  ${bats.map(id => { const x = st[id], d = x.d || 0, tb = x.h + d + 3 * x.hr; return `<tr><td>${esc(PLX[id].n)}</td><td class="n">${x.g}</td><td class="n">${x.ab}</td><td class="n">${x.h}</td><td class="n">${d}</td><td class="n">${x.hr}</td><td class="n">${x.rbi}</td><td class="n">${x.r}</td><td class="n">${x.bb}</td><td class="n">${x.k}</td><td class="n">${x.sb}</td><td class="n">${x.ab ? f3(x.h / x.ab) : '—'}</td><td class="n">${f3((x.h + x.bb) / (x.ab + x.bb))}</td><td class="n">${x.ab ? f3(tb / x.ab) : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <div class="scroll"><table><thead><tr><th>投手</th><th class="n">出賽</th><th class="n">局數</th><th class="n">勝</th><th class="n">敗</th><th class="n">救援</th><th class="n">中繼</th><th class="n">失分</th><th class="n">被安打</th><th class="n">三振</th><th class="n">保送</th><th class="n">防禦率</th><th class="n">WHIP</th></tr></thead><tbody>
  ${pits.map(id => { const x = st[id], inn = x.outs / 3; return `<tr><td>${esc(PLX[id].n)}</td><td class="n">${x.g}</td><td class="n">${ip(x.outs)}</td><td class="n">${x.w || 0}</td><td class="n">${x.l || 0}</td><td class="n">${x.sv || 0}</td><td class="n">${x.hd || 0}</td><td class="n">${x.r}</td><td class="n">${x.h}</td><td class="n">${x.k}</td><td class="n">${x.bb}</td><td class="n">${(x.r * 9 / inn).toFixed(2)}</td><td class="n">${((x.h + x.bb) / inn).toFixed(2)}</td></tr>`; }).join('')}
  </tbody></table></div><p class="mute">防禦率用失分計算（這個遊戲不分責失）；長打率的三壘安打算在二壘安打裡。</p></div>`;
}
function vMe() {
  if (!G.auth) return vLogin();
  const T = G.me; if (!T) return `<div class="card">讀取中…</div>${vLogin()}`;
  const ed = G.edit.roster, chg = ed.length !== T.roster.length || ed.some(id => !T.roster.includes(id)), p0 = pay(T.roster), p1 = pay(ed);
  const added = ed.filter(id => !T.roster.includes(id)), acqUsed = T.acqR === G.rounds;
  const lux = S.luxTaxLine(LINE, p1);
  return `<div class="card"><h2>${esc(T.name)} ${!T.alive ? '💸 已淘汰' : T.paused ? '😴 暫停出賽中' : '⚾ 出賽中'}</h2>
    <div class="row"><b>${T.w || 0} 勝 ${T.l || 0} 敗</b>（勝率 ${pct(T.w || 0, T.l || 0)}）・得 ${T.rs || 0} 失 ${T.ra || 0}・現金 <b>${Math.round(T.cash)}</b> 萬・月薪 ${p0} 萬（稅線 ${LINE}、硬上限 ${HARD}）</div>
    <div class="row">${T.alive ? `<button class="${T.paused ? 'go' : 'warn'}" data-a="pause">${T.paused ? '▶ 恢復出賽' : '😴 暫停出賽'}</button>` : ''}<button data-a="logout">登出</button><button class="warn" data-a="disband">解散球隊、重新選秀</button></div>
    <p class="mute">每場比賽後發日薪：每場約 ${r1((p0 + S.luxTaxLine(LINE, p0)) / (4 * S.WEEK))} 萬（月薪${lux ? '＋豪華稅' : ''} ÷ ${4 * S.WEEK} 場）。已打 ${T.g || 0} 場。<br>⚠️ 超過 ${P.PVP.IDLE_DAYS} 天沒登入「我的球隊」會自動停賽，登入就恢復。</p></div>
  ${T.alive ? `<div class="card"><h2>名單調度</h2>
    <p class="mute">投手少於 ${P.PVP.MIN_P} 人、野手少於 ${S.MINF} 人或沒有捕手時，下一輪開打前系統會自動補進最低薪的球員，之後你可以自己換掉。兩場比賽之間最多補進 1 位球員${acqUsed ? '（<b>這一小時已經補過了</b>）' : ''}；釋出的球員要過 ${S.WEEK} 場才能簽回來；現金是負的就不能簽人。打線、守位、輪值由電腦每場依對手調整。</p>
    ${rosterTable(ed, T, 'rel')}
    <div class="row">調整後月薪 <b class="${p1 > HARD ? 'err' : ''}">${p1}</b> 萬${p1 > LINE ? `（超過稅線，每月豪華稅 ${lux} 萬）` : ''}・${added.length ? `補進：${added.map(id => esc(PLX[id].n)).join('、')}` : '還沒補人'}
      <button class="go" data-a="save" ${chg && !G.busy ? '' : 'disabled'}>上傳變更</button>${chg ? '<button data-a="undo">復原</button>' : ''}</div></div>
  <div class="card"><h2>簽自由球員</h2>${added.length || acqUsed ? '<p class="mute">這一輪已經選好要補的人了，上傳後下一輪生效</p>' : poolTable(G.fa, ed, 'sign')}</div>` : ''}
  ${statsCard(T)}
  <div class="card"><h2>最近比賽</h2>${(T.log || []).map(g => `<details class="game"><summary><span class="${g.win ? 'W' : 'L'}">${g.win ? '勝' : '敗'}</span> ${g.sc[0]}:${g.sc[1]} ${g.home ? '主場' : '客場'}對 ${esc(g.opp)}${g.inn > 9 ? `（${g.inn} 局）` : ''}・收入 ${g.rev}${g.pay ? `・發薪 −${g.pay}` : ''} <span class="mute">${new Date(g.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><br><b>${esc(g.head)}</b></summary><pre>${esc(g.body)}</pre>${g.feats && g.feats.length ? `<div class="mute">特殊表現：${g.feats.map(esc).join('、')}</div>` : ''}</details>`).join('') || '<p class="mute">還沒有比賽，等下一個整點</p>'}</div>`;
}
function vDraft() {
  const d = G.draft, ids = d.ids, p = pay(ids), nF = ids.filter(id => PLX[id].kind === 'F').length, nP = ids.length - nF, hasC = ids.some(id => PLX[id].kind === 'F' && PLX[id].pos.includes('C'));
  const why = [];   // 還不能送出的原因（直接寫出來，不然按鈕反灰不知道為什麼）
  if (p > BUDGET) why.push(`月薪超過預算 ${r1(p - BUDGET)} 萬，請移除一些球員`);
  if (nF < S.MINF) why.push(`野手還差 ${S.MINF - nF} 人`);
  if (nP < P.PVP.MIN_P) why.push(`投手還差 ${P.PVP.MIN_P - nP} 人（每小時一場，投手太少會累垮）`);
  if (ids.length > S.MAXT) why.push(`總人數超過 ${S.MAXT} 人`);
  if (!hasC) why.push('至少要有一位捕手');
  const nSP = ids.filter(id => PLX[id].kind === 'P' && PLX[id].role === '先發').length;
  const ok = !why.length;
  return `<div class="card"><h2>🆕 報名選秀</h2>
    ${ids.length && nSP < 4 ? `<p class="err">💡 先發投手只有 ${nSP} 位，建議至少選 4 位（最好 5 位），不然輪值撐不住、投手會累垮</p>` : ''}
    ${p > BUDGET ? `<p class="err">⚠️ 超過預算 ${r1(p - BUDGET)} 萬，請移除一些球員才能報名</p>` : ''}
    <div class="row">預算 <b class="${p > BUDGET ? 'err' : ''}">${p}</b> / ${BUDGET} 萬・野手 ${nF}（至少 ${S.MINF}）・投手 ${nP}（至少 ${P.PVP.MIN_P}，其中先發 ${nSP}，建議 4 位以上）・共 ${ids.length}/${S.MAXT} ${hasC ? '' : '・<span class="err">還沒有捕手</span>'}</div>
    <div class="bar ${p > BUDGET ? 'over' : ''}"><i style="width:${Math.min(100, p / BUDGET * 100)}%"></i></div>
    <div class="row"><button data-a="auto">🤖 剩下的電腦幫我選</button><button data-a="clear">全部清空</button></div>
    <p class="mute">建議選滿約 ${S.TGTF} 位野手、${S.TGTP} 位投手（至少 5 位能先發的投手），剩下的錢留作補人。</p>
    ${ids.length ? rosterTable(ids, null, 'del') : ''}</div>
  <div class="card"><h2>選球員</h2>${poolTable(d, ids, 'add')}</div>
  <div class="card"><h2>取隊名、設密碼，送出報名</h2><div class="row"><input id="rn" placeholder="隊名（最多 12 字）" maxlength="12"><input id="rp" type="password" placeholder="密碼（至少 4 字）"><button class="go" data-a="register" ${ok && !G.busy ? '' : 'disabled'}>送出報名</button></div>
  ${why.length ? `<p class="err">還不能送出：${why.join('；')}</p>` : ''}
  <p class="mute">密碼忘記就救不回來，請記好。之後用隊名＋密碼登入管理球隊。</p></div>`;
}
function render() {
  const tabs = [['board', '🏆 排行榜'], ['me', '⚾ 我的球隊'], ['draft', '🆕 報名選秀']];
  const keep = [...app.querySelectorAll('.scroll')].map(e => e.scrollTop);
  app.innerHTML = rules() + `<div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${G.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${G.err ? `<div class="card err">${esc(G.err)}</div>` : ''}${G.msg ? `<div class="card ok">${esc(G.msg)}</div>` : ''}${G.busy ? '<div class="card mute">連線中…</div>' : ''}
    ${G.tab === 'board' ? vBoard() : G.tab === 'me' ? vMe() : vDraft()}`;
  const els = app.querySelectorAll('.scroll'); if (els.length === keep.length) els.forEach((e, i) => e.scrollTop = keep[i]);
}

/* 電腦幫忙選：先補缺的守位（2 位捕手、每個守位至少一人、5 位先發投手），再補滿 14 野手、12 投手。
   把剩下的預算平均分給剩下的名額，每次挑「不超過這個份額太多」裡面評價最高的，錢不會一開始就花光 */
function autoDraft(have) {
  const ids = have.slice(), pool = Object.keys(PLX).filter(id => !ids.includes(id));
  const nK = k => ids.filter(id => PLX[id].kind === k).length;
  const needs = () => {
    const out = [], cnt = f => ids.filter(id => f(PLX[id])).length;
    if (cnt(p => p.kind === 'F' && p.pos.includes('C')) < 2) out.push(p => p.kind === 'F' && p.pos.includes('C'));
    for (const pos of ['SS', 'CF', '2B', '3B', 'LF', 'RF', '1B']) if (!cnt(p => p.kind === 'F' && p.pos.includes(pos))) out.push(p => p.kind === 'F' && p.pos.includes(pos));
    if (cnt(p => p.kind === 'P' && p.role === '先發') < 5) out.push(p => p.kind === 'P' && p.role === '先發');
    if (nK('F') < S.TGTF) out.push(p => p.kind === 'F'); if (nK('P') < S.TGTP) out.push(p => p.kind === 'P');
    return out;
  };
  const lo = k => pool.filter(id => PLX[id].kind === k).map(id => TPL.sal[id]).sort((a, b) => a - b)[4] || 12, cheap = Math.max(lo('F'), lo('P'));   // 補滿名額時每人至少要留的錢
  for (let guard = 0; guard < 40; guard++) {
    const nd = needs(); if (!nd.length) break;
    const slots = Math.max(1, S.TGTF + S.TGTP - ids.length), left = BUDGET - pay(ids), share = left / slots;
    const room = left - (slots - 1) * cheap;   // 至少留下補滿其他名額的錢
    const c = pool.filter(id => !ids.includes(id) && nd[0](PLX[id]) && TPL.sal[id] <= Math.min(room, share * 1.6)).sort((a, b) => PLX[b].sc - PLX[a].sc)[0]
      || pool.filter(id => !ids.includes(id) && nd[0](PLX[id]) && TPL.sal[id] <= room).sort((a, b) => TPL.sal[a] - TPL.sal[b])[0];
    if (!c) break; ids.push(c);
  }
  return ids;
}
/* ---------- 操作 ---------- */
app.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const ds = b.dataset;
  if (ds.tab) return setTab(ds.tab);
  const f = G.tab === 'draft' ? G.draft : G.fa;
  if (ds.k) { f.kind = ds.k; f.pos = 'all'; f.sort = 'sal'; f.asc = false; return render(); }
  if (ds.asc) { f.asc = !f.asc; return render(); }
  if (ds.add) { G.draft.ids.push(ds.add); return render(); }
  if (ds.del) { G.draft.ids = G.draft.ids.filter(id => id !== ds.del); return render(); }
  if (ds.sign) { if (G.edit.roster.length >= S.MAXT) { G.err = `名單已滿 ${S.MAXT} 人，請先釋出一位`; return render(); } G.edit.roster.push(ds.sign); G.err = ''; return render(); }
  if (ds.rel) { G.edit.roster = G.edit.roster.filter(id => id !== ds.rel); return render(); }
  const a = ds.a;
  if (a === 'auto') {
    G.draft.ids = autoDraft(G.draft.ids);
    if (!G.draft.ids.some(id => PLX[id].kind === 'F' && PLX[id].pos.includes('C'))) G.err = '電腦選完還是沒有捕手，請自己換一位捕手進來';
    return render();
  }
  if (a === 'clear') { G.draft.ids = []; return render(); }
  if (a === 'undo') { G.edit.roster = G.me.roster.slice(); return render(); }
  if (a === 'logout') { G.auth = null; G.me = null; sv('pvp_auth', null); return render(); }
  if (a === 'login') { const name = document.getElementById('ln').value.trim(), pw = document.getElementById('lp').value; G.auth = { name, pw };
    return run(async () => { const r = await api({ a: 'me', name, pw }); if (r.ok) { setMe(r); sv('pvp_auth', G.auth); G.msg = '登入成功'; } else { G.err = r.err; G.auth = null; } }); }
  if (a === 'register') {
    const name = document.getElementById('rn').value.trim(), pw = document.getElementById('rp').value;
    if (!name || pw.length < 4) { G.err = '隊名必填，密碼至少 4 個字'; return render(); }
    const team = { roster: G.draft.ids.slice(), rot: [], lu: null };
    const v = P.validateTeam(S, TPL, null, team, {}); if (v.err) { G.err = v.err; return render(); }
    return run(async () => { const r = await api({ a: 'register', name, pw, team }); if (r.ok) { G.auth = { name, pw }; sv('pvp_auth', G.auth); setMe(r); G.draft.ids = []; G.tab = 'me'; sv('pvp_tab', 'me'); G.msg = `報名成功！${name} 會從下一個整點開始比賽`; } else G.err = r.err; });
  }
  if (a === 'save') {
    const team = { roster: G.edit.roster.slice(), rot: (G.me.rot || []).filter(id => G.edit.roster.includes(id)), lu: null, tac: G.me.tac || null };
    const v = P.validateTeam(S, TPL, G.me, team, { rounds: G.rounds }); if (v.err) { G.err = v.err; return render(); }
    return run(async () => { const r = await api({ a: 'save', name: G.auth.name, pw: G.auth.pw, team }); if (r.ok) { setMe(r); G.msg = '已上傳，下一輪比賽生效'; } else G.err = r.err; });
  }
  if (a === 'disband') {
    if (!window.confirm(`確定要解散「${G.me.name}」嗎？戰績、現金、名單會全部清掉，不能復原。之後可以重新選秀報名（隊名也可以再用）。`)) return;
    return run(async () => { const r = await api({ a: 'disband', name: G.auth.name, pw: G.auth.pw }); if (r.ok) { G.auth = null; G.me = null; sv('pvp_auth', null); G.tab = 'draft'; sv('pvp_tab', 'draft'); G.msg = '球隊已解散，可以重新選秀報名了'; } else G.err = r.err; });
  }
  if (a === 'pause') return run(async () => { const r = await api({ a: 'pause', name: G.auth.name, pw: G.auth.pw, on: !G.me.paused }); if (r.ok) { G.me.paused = r.paused; G.msg = r.paused ? '已暫停出賽，回來記得按恢復' : '已恢復出賽'; } else G.err = r.err; });
});
app.addEventListener('click', e => { const th = e.target.closest('th[data-sort]'); if (!th) return; const f = G.tab === 'draft' ? G.draft : G.fa; if (f.sort === th.dataset.sort) f.asc = !f.asc; else { f.sort = th.dataset.sort; f.asc = false; } render(); });
app.addEventListener('change', e => { const t = e.target; if (t.dataset.f && t.dataset.f !== 'q') { const f = G.tab === 'draft' ? G.draft : G.fa; f[t.dataset.f] = t.value; if (t.dataset.f === 'sort') f.asc = false; render(); } });
app.addEventListener('input', e => { const t = e.target; if (t.dataset.f === 'q') { (G.tab === 'draft' ? G.draft : G.fa).q = t.value; clearTimeout(G.qt); G.qt = setTimeout(() => { render(); const el = app.querySelector('input[data-f="q"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 350); } });
render(); loadBoard(); if (G.auth) loadMe();
})();
