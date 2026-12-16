/* 野球司令 PVP 對戰（測試版）：網頁端。後台是 Google Apps Script。
   2026/12/11 主動挑戰制：按「挑戰」抽一支對手，到 pvpgame.html 自己指揮比賽；被挑戰時由電腦代管。 */
(function () {
const E = window.YQ, S = window.YQS, P = window.YQPVP, API = P.PVP.API;
E.init(window.YQ_DATA);
const TPL = S.pvpTemplate(), PLX = TPL.pl;
const BUDGET = P.budget(S), LINE = P.capLine(S), HARD = Math.round(LINE * 1.5);
const app = document.getElementById('app');
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ld = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const r1 = v => Math.round(v * 10) / 10, SX = v => Math.round((+v || 0) * 3);   // 體力：畫面點數是內部的 3 倍
const dpg = r => (r.rs - r.ra) / Math.max(1, r.w + r.l), fdpg = r => { const v = Math.round(dpg(r) * 10) / 10; return (v > 0 ? '+' : '') + v.toFixed(1); };   // 平均每場得失分差
const stars = n => '★'.repeat(Math.max(0, Math.min(6, n || 0)));
const posOf = p => p.kind === 'P' ? (p.role || '投手') : (p.pos || []).join('/');
const pay = ids => r1(ids.reduce((a, id) => a + (TPL.sal[id] || 0), 0));
const pct = (w, l) => (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : '—');
const DEF_F = () => ({ kind: 'F', pos: 'all', sort: 'sal', q: '', asc: false });
const G = { tab: ld('pvp_tab') || 'board', board: null, me: null, auth: ld('pvp_auth'), mt: ld('pvp_mt') || 'home', bt: ld('pvp_bt') || 'day', msg: '', err: '', busy: false,
  draft: Object.assign(DEF_F(), { ids: [] }), edit: null, fa: DEF_F() };

async function api(q) {
  const r = q ? await fetch(API, { method: 'POST', body: JSON.stringify(q) }) : await fetch(API + '?a=board');
  return r.json();
}
/* 在線回報：網頁開著時每 2 分鐘告訴後台「我在」，在線的隊伍不會被別人挑戰 */
function ping() { if (!G.auth || !G.tok || !G.me) return; fetch(`${API}?a=ping&key=${encodeURIComponent(G.me.key)}&tok=${encodeURIComponent(G.tok)}`).catch(() => { }); }
setInterval(ping, 120000);
async function run(fn) { G.busy = true; G.err = ''; G.msg = ''; render(); try { await fn(); } catch (e) { G.err = '連線失敗，請稍後再試（' + e.message + '）'; } G.busy = false; render(); }
const loadBoard = () => run(async () => { const b = await api(); if (b.ok) G.board = b; else G.err = b.err; });
const loadMe = () => run(async () => { if (!G.auth) return; const r = await api({ a: 'me', name: G.auth.name, pw: G.auth.pw }); if (r.ok) setMe(r); else { G.err = r.err; } });
function setMe(r) { G.me = r.team; G.tok = r.tok; G.set = setOf(r.team); G.match = r.match || null; G.defending = r.defending || null; G.edit = { roster: r.team.roster.slice() };
  if (r.match) { const cur = ld('pvp_match'); if (!cur || cur.id !== r.match.id) sv('pvp_match', Object.assign({ auth: G.auth }, r.match)); } }
/* 挑戰：後台抽對手、鎖住兩隊，把比賽資料存在這台裝置，再到比賽頁面開打 */
function goGame(m) { sv('pvp_match', Object.assign({ auth: G.auth }, m)); location.href = 'pvpgame.html'; }
function challenge(auto) { return run(async () => { const r = await api({ a: 'challenge', name: G.auth.name, pw: G.auth.pw, ver: P.PVP.VER, auto: !!auto });
  if (r.ok && r.result) { setMe(r); const x = r.result, me = x.side, win = x.w === me; G.msg = `🤖 自動挑戰 ${x.opp}：${win ? '勝' : '敗'} ${x.sc[me]}:${x.sc[1 - me]}・收入 ${x.rev} 萬、薪水 −${x.pay} 萬`; }
  else if (r.ok) goGame(r.match); else { if (r.team) setMe(r); G.err = r.err; } }); }
function setTab(t) { G.tab = t; sv('pvp_tab', t); G.err = ''; G.msg = ''; render(); if (t === 'board') loadBoard(); if (t === 'me' && G.auth) loadMe(); }

/* ---------- 倒數 ---------- */
function clock() {   // 台灣時間晚上 11 點結算日冠軍（星期日晚上 11 點結算週冠軍）
  const now = Date.now(), tw = new Date(now + 8 * 3600e3), h = tw.getUTCHours(), m = tw.getUTCMinutes(), left = ((23 - h + 24) % 24) * 60 - m + (h === 23 && m === 0 ? 0 : 0), lm = left <= 0 ? left + 1440 : left;
  document.getElementById('clock').textContent = `今日結算：晚上 11:00（還有 ${Math.floor(lm / 60)} 小時 ${lm % 60} 分）・星期日晚上 11:00 結算週冠軍`;
}
setInterval(clock, 1000); clock();

/* ---------- 球員清單（選秀、自由球員共用） ---------- */
/* 欄位：可以點表頭排序（再點一次反過來）；守備＝主守位的守備範圍大小（上限−下限，越大越好） */
const zsz = (p, zs) => zs.reduce((a, z) => a + p.tb[z][1] - p.tb[z][0] + 1, 0), IFZ = ['C', '1B', '2B', '3B', 'SS'], OFZ = ['LF', 'CF', 'RF'];   // 落點：內野、外野各幾格
const rngW = (p, pos) => { const [lo, hi] = E.fieldRange(p, pos); return hi - lo; };
const defPos = (p, f) => f.pos !== 'all' && f.kind === 'F' && p.pos.includes(f.pos) ? f.pos : p.pos[0];
const COLS = {
  F: [['sk', '技巧', p => p.sk], ['pw', '力量', p => p.pw], ['sp', '跑速', p => p.sp], ['ar', '肩力', p => p.ar], ['rng', '守備', (p, f) => rngW(p, defPos(p, f))], ['er', '失誤', p => E.erOf(p)]],
  P: [['ctl', '控球', p => p.ctl], ['vel', '球威', p => p.vel], ['mx', '體力', p => SX(p.mx)], ['k', '三振區', p => p.tb.K[1]], ['bb', '四壞區', p => 101 - p.tb.BB[0]], ['if', '內野區', p => zsz(p, IFZ)], ['of', '外野區', p => zsz(p, OFZ)]]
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
  <p class="mute">點表頭也可以排序${f.kind === 'F' ? '；守備＝守備範圍大小（選了守位就看那個守位，否則看第一個守位）；失誤＝跑到球後處理失敗的機率（%，1–6，越小越好）' : '；三振區、四壞區、內野區、外野區＝第一顆骰子（1–100）落在那裡的格數：內野區大的是滾地球型（容易出局、少長打），外野區大的是飛球型（長打多）'}</p>
  <div class="scroll"><table><thead><tr><th></th><th>球員</th><th>${f.kind === 'F' ? '守位' : '定位'}</th>${cols.map(c => `<th class="n sort${col[0] === c[0] ? ' on' : ''}" data-sort="${c[0]}">${c[1]}${col[0] === c[0] ? (f.asc ? '↑' : '↓') : ''}</th>`).join('')}</tr></thead><tbody>
  ${ids.slice(0, 150).map(id => { const p = PLX[id]; return `<tr><td><button data-${act}="${id}">${act === 'add' ? '選' : '簽'}</button></td><td>${esc(p.n)}</td><td>${esc(posOf(p))}</td>${cols.map(c => `<td class="n">${Math.round(c[2](p, f))}</td>`).join('')}</tr>`; }).join('')}
  </tbody></table>${ids.length > 150 ? `<p class="mute">只列前 150 位，請用篩選或搜尋</p>` : ''}</div>`;
}
function rosterTable(ids, me, mark) {
  const rows = k => ids.filter(id => PLX[id] && PLX[id].kind === k).sort((a, b) => PLX[b].sc - PLX[a].sc).map(id => {
    const p = PLX[id], inj = me && me.inj && me.inj[id], fm = me && me.form && me.form[id], sta = me && me.sta && me.sta[id];
    return `<tr><td>${mark ? `<button data-${mark}="${id}">${mark === 'del' ? '移除' : '釋出'}</button>` : ''}</td><td>${esc(p.n)} ${inj ? '<span class="pill inj">傷</span>' : ''}${G.edit && me && !me.roster.includes(id) ? '<span class="pill add">新</span>' : ''}</td><td>${esc(posOf(p))}</td>
      <td class="n">${k === 'P' ? `${sta != null ? `${SX(sta)}/${SX(p.mx)}` : SX(p.mx)}・內 ${zsz(p, IFZ)}／外 ${zsz(p, OFZ)}` : `${p.sk}/${p.pw}/${p.sp}/${p.ar}/${rngW(p, p.pos[0])}`}</td><td>${fm ? S.FORM_I[fm.lv] + S.FORM_N[fm.lv] : ''}</td><td class="n">${TPL.sal[id]}</td></tr>`; }).join('');
  return `<table><tr><th></th><th>球員</th><th>守位／定位</th><th class="n">野手：技巧/力量/跑速/肩力/守備・投手：體力・內野／外野區</th><th>狀況</th><th class="n">月薪</th></tr>
    <tr><th colspan="6">野手 ${ids.filter(id => PLX[id] && PLX[id].kind === 'F').length} 人</th></tr>${rows('F')}<tr><th colspan="6">投手 ${ids.filter(id => PLX[id] && PLX[id].kind === 'P').length} 人</th></tr>${rows('P')}</table>`;
}
function rules() {
  return `<div class="card notice"><b>🧪 測試版</b>：規則還在調整，資料可能會重置，請多包涵。<br>
  <span class="mute">玩法：用 ${BUDGET} 萬月薪預算從夢幻台灣大聯盟歷代球星選秀組隊（同一位球員可以被很多隊選走），開場現金 ${P.PVP.START_CASH} 萬。名單至少野手 ${P.PVP.MIN_F} 人、投手 ${P.PVP.MIN_P} 人。<br>
  ・<b>帶傷上場</b>：板凳沒人可換、受傷的人硬上時，所有數據打 53 折（例如力量 30 變 16，守備範圍、肩膀、跑速、控球、球威都一樣），失誤值加倍（2 變 4），一定要準備好板凳深度。<br>
  ・<b>主動挑戰</b>：隨機抽一支其他玩家的球隊，對手由電腦代管（地獄等級）。「手動」你自己指揮整場（像季賽一樣）；「自動」整場交給電腦照你的球隊設定打完，馬上出結果。想打幾場就打幾場。<br>
  ・<b>球隊設定</b>：先發打線、先發組／牛棚組／終結者、代打順位、代跑、防守組、戰術（可以交給電腦）、每位球員的訓練項目。電腦代管時（被挑戰、自動挑戰、模擬剩下的比賽）照這些設定。<br>
  ・<b>訓練</b>：每天晚上 11 點全隊各練一次。<br>
  ・<b>被挑戰</b>：你不在線上時，別人可以挑戰你的球隊，由電腦代你指揮。網頁開著（在線上）、正在比賽、或兩天沒上線的隊伍不會被抽到。<br>
  ・<b>體力照場數回復</b>：每打完一場（挑戰或被挑戰都算）就像季賽過了一天。比賽進行中兩隊都鎖住，不會同時打兩場。<br>
  ・<b>每場結算</b>：先算門票收入，再扣這場的薪水（月薪 ÷ ${P.PVP.PAY_DIV}，超過稅線另扣豪華稅同比例）。現金變負就進入「整頓」：月薪總額要降到 ${P.PVP.DEBT_PAY} 萬以下才能出賽，不能簽人、不列入排行，現金回到正數就恢復正常。<br>
  ・<b>中途離開</b>：比賽中 ${P.PVP.HB_MIN} 分鐘沒有動作就判棄權：記一敗、罰 ${P.PVP.FORFEIT} 萬，對手不受影響，薪水、體力都不算。打到一半可以按「模擬剩下的比賽」讓電腦打完。<br>
  ・<b>冠軍</b>（台灣時間晚上 11 點結算；挑戰別人在自己主場、被挑戰是去客場）：<b>積分</b>——自己從頭打到尾 贏 +${P.PVP.PTS.full[0]}／輸 ${P.PVP.PTS.full[1]}，中途交給電腦或自動挑戰 贏 +${P.PVP.PTS.half[0]}／輸 ${P.PVP.PTS.half[1]}，被挑戰 贏 +${P.PVP.PTS.def[0]}／輸 ${P.PVP.PTS.def[1]}（以上是對手 .500 的分數；贏強隊分數多、輸強隊扣得少，最多 ±30%）；<b>勝率</b>——只算主動挑戰，用修正勝率（勝場 + ${P.PVP.BAYES_C * P.PVP.BAYES_M}）÷（場數 + ${P.PVP.BAYES_C}），每天至少 ${P.PVP.DAY_MIN} 場、每週至少 ${P.PVP.WEEK_MIN} 場。每天積分、勝率各取前三名，獎金 ${P.PVP.DAY_PRIZE.join('／')} 萬；每週也是各取前三名，獎金 ${P.PVP.WEEK_PRIZE.join('／')} 萬。<br>
  ・兩場比賽之間可以補進 1 位球員；比賽進行中不能調整名單。</span></div>`;
}

/* ---------- 畫面 ---------- */
/* 2026/12/16：點球隊名稱看別隊陣容與薪資（點了才向後台要那一隊的資料） */
const tBtn = (key, name) => `<button class="lnk" data-view="${esc(key)}" title="看陣容與薪資" style="background:none;border:0;padding:0;min-height:0;color:inherit;text-decoration:underline dotted;cursor:pointer;font:inherit">${esc(name)} 👁</button>`;
async function viewTeam(key) {
  if (G.view === key) { G.view = null; return render(); }
  G.view = key; G.viewT = G.viewT || {};
  if (G.viewT[key] && Date.now() - G.viewT[key].at < 60000) return render();
  G.viewT[key] = { busy: true }; render();
  try { const r = await (await fetch(`${API}?a=team&key=${encodeURIComponent(key)}`)).json(); G.viewT[key] = r.ok ? { t: r.t, at: Date.now() } : { err: r.err || '讀取失敗' }; }
  catch (e) { G.viewT[key] = { err: '連線失敗，請稍後再試' }; }
  render(); const el = document.getElementById('viewCard'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function vView() {
  if (!G.view) return '';
  const x = (G.viewT || {})[G.view] || {};
  if (x.busy) return '<div class="card" id="viewCard">讀取陣容中…</div>';
  if (x.err) return `<div class="card" id="viewCard"><p class="err">${esc(x.err)}</p><button data-view="${esc(G.view)}">關閉</button></div>`;
  const t = x.t; if (!t) return '';
  const pl = id => Object.assign({}, PLX[id], (t.ab && t.ab[id]) || {}), ids = (t.roster || []).filter(id => PLX[id]);
  const pay = Math.round(ids.reduce((a, id) => a + (TPL.sal[id] || 0), 0) * 10) / 10;
  const byS = k => ids.filter(id => PLX[id].kind === k).sort((a, b) => (TPL.sal[b] || 0) - (TPL.sal[a] || 0));
  const fieldOf = id => t.lu && t.lu.field ? (Object.entries(t.lu.field).find(([, v]) => v === id) || [])[0] : '';
  const order = t.lu && Array.isArray(t.lu.order) ? t.lu.order.filter(id => PLX[id]) : [];
  return `<div class="card" id="viewCard"><div class="row" style="justify-content:space-between"><h2 style="margin:0">👁 ${esc(t.name)}</h2><button data-view="${esc(t.key)}">關閉</button></div>
    <p>${t.w}-${t.l}（勝率 ${pct(t.w, t.l)}）・月薪總額 <b>${pay}</b> 萬${LINE ? `（稅線 ${LINE}）` : ''}・野手 ${byS('F').length} 人、投手 ${byS('P').length} 人</p>
    ${order.length ? `<p class="mute"><b>打線：</b>${order.map((id, i) => `${i + 1}. ${esc(PLX[id].n)}${fieldOf(id) ? `（${fieldOf(id)}）` : ''}`).join('、')}</p>` : ''}
    ${(t.rot || []).length ? `<p class="mute"><b>先發輪值：</b>${t.rot.filter(id => PLX[id]).map(id => esc(PLX[id].n)).join('、')}</p>` : ''}
    <div class="scroll"><table><tr><th>野手</th><th>守位</th><th class="n">技巧</th><th class="n">力量</th><th class="n">跑速</th><th class="n">肩力</th><th class="n">守備</th><th class="n">月薪</th></tr>
      ${byS('F').map(id => { const p = pl(id); return `<tr><td>${esc(p.n)}${t.inj && t.inj[id] ? ' <span class="pill inj">傷</span>' : ''}</td><td>${esc(posOf(p))}</td><td class="n">${p.sk}</td><td class="n">${p.pw}</td><td class="n">${p.sp}</td><td class="n">${p.ar}</td><td class="n">${rngW(p, p.pos[0])}</td><td class="n">${TPL.sal[id]}</td></tr>`; }).join('')}</table></div>
    <div class="scroll"><table><tr><th>投手</th><th>定位</th><th class="n">控球</th><th class="n">球威</th><th class="n">體力</th><th class="n">三振區</th><th class="n">四壞區</th><th class="n">內野區</th><th class="n">外野區</th><th class="n">月薪</th></tr>
      ${byS('P').map(id => { const p = pl(id); return `<tr><td>${esc(p.n)}${t.inj && t.inj[id] ? ' <span class="pill inj">傷</span>' : ''}</td><td>${esc(posOf(p))}</td><td class="n">${p.ctl}</td><td class="n">${p.vel}</td><td class="n">${SX(p.mx)}</td><td class="n">${p.tb.K[1]}</td><td class="n">${101 - p.tb.BB[0]}</td><td class="n">${zsz(p, IFZ)}</td><td class="n">${zsz(p, OFZ)}</td><td class="n">${TPL.sal[id]}</td></tr>`; }).join('')}</table></div>
    <p class="mute">能力已包含這隊練出來的成長。</p></div>`;
}
function vBoard() {
  const b = G.board; if (!b) return '<div class="card">讀取排行榜中…</div>';
  const nm = {}; b.teams.forEach(t => nm[t.key] = t);
  const ptsT = rec => { const ks = Object.keys(rec || {}).filter(k => nm[k] && !nm[k].debt).sort((a, c) => P.betterPts(rec[a], rec[c]) ? -1 : P.betterPts(rec[c], rec[a]) ? 1 : 0);
    return ks.length ? `<div class="scroll"><table><tr><th>#</th><th>球隊</th><th class="n">積分</th><th class="n">挑戰<br>勝-敗</th><th class="n">被挑戰<br>勝-敗</th><th class="n">平均每場<br>得失分差</th></tr>${ks.map((k, i) => { const r = rec[k]; return `<tr class="${G.me && G.me.key === k ? 'me' : ''}"><td>${i + 1}</td><td>${tBtn(k, nm[k].name)}</td><td class="n"><b>${r.pts || 0}</b></td><td class="n">${r.w}-${r.l}</td><td class="n">${r.dw || 0}-${r.dl || 0}</td><td class="n">${r.w + r.l ? fdpg(r) : ''}</td></tr>`; }).join('')}</table></div>` : '<p class="mute">還沒有比賽</p>'; };
  const recT = (rec, min) => { const ks = Object.keys(rec || {}).filter(k => nm[k] && !nm[k].debt && rec[k].w + rec[k].l > 0).sort((a, c) => P.betterPct(rec[a], rec[c]) ? -1 : P.betterPct(rec[c], rec[a]) ? 1 : 0);
    return ks.length ? `<div class="scroll"><table><tr><th>#</th><th>球隊</th><th class="n">勝-敗</th><th class="n">勝率</th><th class="n">修正勝率</th><th class="n">平均每場<br>得失分差</th><th></th></tr>${ks.map((k, i) => { const r = rec[k]; return `<tr class="${G.me && G.me.key === k ? 'me' : ''}"><td>${i + 1}</td><td>${tBtn(k, nm[k].name)}</td><td class="n">${r.w}-${r.l}</td><td class="n">${pct(r.w, r.l)}</td><td class="n"><b>${(P.bayes(r) * 100).toFixed(1)}%</b></td><td class="n">${fdpg(r)}</td><td class="mute">${r.w + r.l < min ? `未滿 ${min} 場` : ''}</td></tr>`; }).join('')}</table></div>` : '<p class="mute">還沒有主動挑戰的比賽</p>'; };
  const PT = P.PVP.PTS, bc = P.PVP.BAYES_C;
  const how = `<p class="mute">積分（對手 .500 時）：自己從頭打到尾 贏 +${PT.full[0]}／輸 ${PT.full[1]}；中途交給電腦或自動挑戰 贏 +${PT.half[0]}／輸 ${PT.half[1]}；被挑戰（電腦代管） 贏 +${PT.def[0]}／輸 ${PT.def[1]}；棄權 ${PT.full[1]}。對手修正勝率每比 .500 高 1 成，贏球多 15%、輸球少扣 15%（最多 ±30%）；對手比較弱就反過來。<br>修正勝率（只算主動挑戰）＝(勝場 + ${bc * P.PVP.BAYES_M}) ÷ (場數 + ${bc})，場數越多越接近真實勝率。現金是負數（整頓中）的球隊不列入排行，整頓期間打的比賽也不算。</p>`;
  const all = b.teams.slice().sort((a, c) => (!!a.debt - !!c.debt) || (c.w / Math.max(1, c.w + c.l)) - (a.w / Math.max(1, a.w + a.l)) || c.g - a.g);
  const dp = P.PVP.DAY_PRIZE, wp = P.PVP.WEEK_PRIZE;
  const sec = {
    day: `<div class="card"><h2>🏅 今日排行（${b.day ? b.day.id : ''}，晚上 11 點結算）</h2>${how}
    <h3>🥇 積分排行（前三名獎金 ${dp.join('／')} 萬）</h3>${ptsT(b.day && b.day.rec)}
    <h3>🏅 勝率排行（至少 ${P.PVP.DAY_MIN} 場；前三名獎金 ${dp.join('／')} 萬）</h3>${recT(b.day && b.day.rec, P.PVP.DAY_MIN)}</div>`,
    week: `<div class="card"><h2>🏆 本週排行（${b.week ? b.week.id : ''} 起，星期日晚上 11 點結算）</h2>
    <h3>👑 積分排行（前三名獎金 ${wp.join('／')} 萬）</h3>${ptsT(b.week && b.week.rec)}
    <h3>🏆 勝率排行（至少 ${P.PVP.WEEK_MIN} 場；前三名獎金 ${wp.join('／')} 萬）</h3>${recT(b.week && b.week.rec, P.PVP.WEEK_MIN)}</div>`,
    all: `<div class="card"><h2>📋 全部球隊（${b.teams.length} 隊）</h2>${all.length ? `<div class="scroll"><table><tr><th>球隊</th><th class="n">勝-敗</th><th class="n">勝率</th><th class="n">現金</th><th>狀態</th></tr>${all.map(t => `<tr class="${G.me && G.me.key === t.key ? 'me' : ''}"><td>${tBtn(t.key, t.name)}</td><td class="n">${t.w}-${t.l}</td><td class="n">${pct(t.w, t.l)}</td><td class="n">${Math.round(t.cash)}</td><td>${t.debt ? '💸 整頓中（不列入排行）' : t.busy === 'att' ? '⚔️ 挑戰中' : t.busy === 'def' ? '🛡️ 迎戰中' : t.on ? '🟢 在線上' : '⚾ 可被挑戰'}</td></tr>`).join('')}</table></div>` : '<p class="mute">還沒有人報名，快來當第一隊！</p>'}</div>`,
    champ: `<div class="card"><h2>👑 歷屆冠軍</h2>${(b.champs || []).length ? b.champs.map(c => `<div>${c.kind === 'day' ? '🏅 日' : '🏆 週'}${c.cat === 'wins' ? '勝場' : c.cat === 'pct' ? '勝率' : c.cat === 'pts' ? '積分' : ''}${['', '冠軍', '亞軍', '季軍'][c.place || 1]} ${esc(c.id)}：<b>${esc(c.name)}</b>（${c.cat === 'pts' ? `${c.pts} 分，` : c.cat === 'pct' && c.adj != null ? `修正勝率 ${c.adj}%，` : ''}${c.w} 勝 ${c.l} 敗，獎金 ${c.bonus} 萬）</div>`).join('') : '<p class="mute">還沒有冠軍</p>'}</div>`,
    news: `<div class="card"><h2>📰 聯盟消息</h2>${(b.news || []).map(n => `<div>${esc(n.t)} <span class="mute">${new Date(n.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') || '<p class="mute">還沒有消息</p>'}</div>`
  };
  /* 2026/12/15：排行榜分成分頁 */
  const tabs = [['day', '🏅 今日排行'], ['week', '🏆 本週排行'], ['all', '📋 全部球隊'], ['champ', '👑 歷屆冠軍'], ['news', '📰 聯盟消息']];
  const bt = tabs.some(([k]) => k === G.bt) ? G.bt : 'day';
  return `<div class="row mtabs" role="tablist" style="margin:10px 0">${tabs.map(([k, l]) => `<button class="${bt === k ? 'go' : ''}" data-bt="${k}" role="tab" aria-selected="${bt === k}">${l}</button>`).join('')}</div>${vView()}${sec[bt]}`;
}
function vLogin() {
  return `<div class="card"><h2>登入我的球隊</h2><div class="row"><input id="ln" placeholder="隊名" value="${esc(G.auth ? G.auth.name : '')}"><input id="lp" type="password" placeholder="密碼"><button class="go" data-a="login">登入</button></div>
  <p class="mute">還沒有球隊？到「🆕 報名選秀」組一隊。</p></div>`;
}
/* 戰報裡的比賽紀錄（box score）：後台存精簡格式，最近 10 場才有 */
function gameBox(g, myName) {
  if (!g.box) return '';
  const me = g.home ? 1 : 0, names = me ? [g.opp, myName] : [myName, g.opp], nm = id => (PLX[id] ? PLX[id].n : id);
  const H = t => g.box[t].b.reduce((a, r) => a + r[3], 0), Er = t => g.box[t].e.reduce((a, r) => a + r[2], 0), R = t => g.box[t].b.reduce((a, r) => a + r[7], 0);
  const line = g.line || [[], []], n = Math.max(9, line[0].length, line[1].length), cols = [...Array(n).keys()];
  const ls = `<div class="scroll"><table class="ls"><tr><th></th>${cols.map(i => `<th class="n">${i + 1}</th>`).join('')}<th class="n">R</th><th class="n">H</th><th class="n">E</th></tr>${[0, 1].map(t => `<tr class="${t === me ? 'me' : ''}"><td>${esc(names[t])}</td>${cols.map(i => `<td class="n">${line[t][i] == null ? '' : line[t][i]}</td>`).join('')}<td class="n"><b>${R(t)}</b></td><td class="n">${H(t)}</td><td class="n">${Er(t)}</td></tr>`).join('')}</table></div>`;
  const ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const team = t => { const B = g.box[t], tot = [2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => B.b.reduce((a, r) => a + r[k], 0));
    return `<h3>${esc(names[t])}</h3><div class="scroll"><table><tr><th>打者</th><th class="n">打數</th><th class="n">安打</th><th class="n">二安</th><th class="n">全壘打</th><th class="n">打點</th><th class="n">得分</th><th class="n">四壞</th><th class="n">三振</th><th class="n">盜壘</th></tr>
      ${B.b.map(r => `<tr><td>${esc(nm(r[0]))} <span class="mute">${r[1] ? PZH[r[1]] || r[1] : '替補'}</span></td>${r.slice(2).map(v => `<td class="n">${v}</td>`).join('')}</tr>`).join('')}
      <tr><td><b>合計</b></td>${tot.map(v => `<td class="n"><b>${v}</b></td>`).join('')}</tr></table></div>
      <div class="scroll"><table><tr><th>投手</th><th class="n">局數</th><th class="n">打者</th><th class="n">安打</th><th class="n">失分</th><th class="n">自責</th><th class="n">四壞</th><th class="n">三振</th><th class="n">全壘打</th></tr>
      ${B.p.map(r => `<tr><td>${PLX[r[0]] && PLX[r[0]].kind === 'F' ? '（野手）' : ''}${esc(nm(r[0]))}</td><td class="n">${ip(r[1])}</td>${r.slice(2).map(v => `<td class="n">${v}</td>`).join('')}</tr>`).join('')}</table></div>
      ${B.e.length ? `<p class="mute">失誤：${B.e.map(r => `${esc(nm(r[0]))}（${PZH[r[1]] || r[1]}）${r[2] > 1 ? ' ×' + r[2] : ''}`).join('、')}</p>` : ''}`; };
  return `<div class="gbox">${ls}${team(0)}${team(1)}</div>`;
}
/* 球員成績（PVP 累計）：打者打擊率、上壘率、全壘打…；投手防禦率（自責分算）、局數、勝敗救援、WHIP */
function statsCard(T) {
  const st = T.stats || {}, f3 = v => v.toFixed(3).replace(/^0/, ''), ip = o => `${Math.floor(o / 3)}${o % 3 ? '.' + (o % 3) : ''}`;
  const bats = T.roster.filter(id => PLX[id] && PLX[id].kind === 'F' && st[id] && st[id].ab != null && (st[id].ab + st[id].bb) > 0).sort((a, b) => (st[b].ab + st[b].bb) - (st[a].ab + st[a].bb));
  const pits = T.roster.filter(id => PLX[id] && PLX[id].kind === 'P' && st[id] && st[id].outs > 0).sort((a, b) => st[b].outs - st[a].outs);
  if (!bats.length && !pits.length) return '<div class="card"><h2>📊 球員成績</h2><p class="mute">還沒有比賽紀錄</p></div>';
  return `<div class="card"><h2>📊 球員成績（PVP 累計）</h2>
  <div class="scroll"><table><thead><tr><th>打者</th><th class="n">出賽</th><th class="n">打數</th><th class="n">安打</th><th class="n">二安</th><th class="n">全壘打</th><th class="n">打點</th><th class="n">得分</th><th class="n">保送</th><th class="n">三振</th><th class="n">盜壘</th><th class="n">打擊率</th><th class="n">上壘率</th><th class="n">長打率</th></tr></thead><tbody>
  ${bats.map(id => { const x = st[id], d = x.d || 0, tb = x.h + d + 3 * x.hr; return `<tr><td>${esc(PLX[id].n)}</td><td class="n">${x.g}</td><td class="n">${x.ab}</td><td class="n">${x.h}</td><td class="n">${d}</td><td class="n">${x.hr}</td><td class="n">${x.rbi}</td><td class="n">${x.r}</td><td class="n">${x.bb}</td><td class="n">${x.k}</td><td class="n">${x.sb}</td><td class="n">${x.ab ? f3(x.h / x.ab) : '—'}</td><td class="n">${f3((x.h + x.bb) / (x.ab + x.bb))}</td><td class="n">${x.ab ? f3(tb / x.ab) : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <div class="scroll"><table><thead><tr><th>投手</th><th class="n">出賽</th><th class="n">局數</th><th class="n">勝</th><th class="n">敗</th><th class="n">救援</th><th class="n">中繼</th><th class="n">失分</th><th class="n">自責</th><th class="n">被安打</th><th class="n">三振</th><th class="n">保送</th><th class="n">防禦率</th><th class="n">WHIP</th></tr></thead><tbody>
  ${pits.map(id => { const x = st[id], inn = x.outs / 3; return `<tr><td>${esc(PLX[id].n)}</td><td class="n">${x.g}</td><td class="n">${ip(x.outs)}</td><td class="n">${x.w || 0}</td><td class="n">${x.l || 0}</td><td class="n">${x.sv || 0}</td><td class="n">${x.hd || 0}</td><td class="n">${x.r}</td><td class="n">${E.ern(x)}</td><td class="n">${x.h}</td><td class="n">${x.k}</td><td class="n">${x.bb}</td><td class="n">${(E.ern(x) * 9 / inn).toFixed(2)}</td><td class="n">${((x.h + x.bb) / inn).toFixed(2)}</td></tr>`; }).join('')}
  </tbody></table></div><p class="mute">防禦率用自責分計算（因失誤上壘的跑者、本來三出局後才得的分不算自責；舊紀錄沒有自責分的部分當作全部自責）；長打率的三壘安打算在二壘安打裡。</p></div>`;
}
/* 賭場（2026/12/15）：每打一場可以下一注，後台抽兩支其他隊伍打一場純模擬賽（不影響那兩隊） */
function casinoCard(T) {
  const e = P.betCheck(T), O = T.betOff && T.betOff.exp > Date.now() ? T.betOff : null, last = (T.bets || [])[0];
  const lastHTML = last ? `<div class="card ${last.done.win ? 'ok' : ''}" style="margin:8px 0"><p style="margin:0">上一注：${esc(S.betDesc(last))} → <b>${esc(last.names[0])} ${last.done.sc[0]} : ${last.done.sc[1]} ${esc(last.names[1])}</b>${last.done.inn !== 9 ? `（${last.done.inn} 局）` : ''}，${last.done.win ? `<b class="ok">中了！拿回 ${last.done.pay} 萬</b>` : '沒中'}</p>${last.head ? `<p class="mute sm" style="margin:4px 0 0">${esc(last.head)}</p>` : ''}</div>` : '';
  const hist = (T.bets || []).length > 1 ? `<details><summary>下注紀錄（${T.bets.length}）</summary><table class="t"><tbody>${T.bets.map(b => `<tr><td class="l">${esc(S.betDesc(b))}</td><td>${b.done.sc[0]}:${b.done.sc[1]}</td><td><b>${b.done.win ? '+' + b.done.pay : '−' + b.amt}</b></td></tr>`).join('')}</tbody></table></details>` : '';
  const head = `<div class="card"><h2>🎰 賭場</h2><p class="mute">每打一場比賽可以下一注（已打 ${T.g || 0} 場、已下 ${T.betN || 0} 注）。按「開盤」後台會隨機抽兩支其他玩家的隊伍，打一場純模擬賽，不影響那兩隊的戰績、收入、體力。下注後馬上開打、馬上結算。</p>${lastHTML}`;
  if (!O) return head + `${e ? `<p class="mute">${esc(e)}</p>` : `<button class="go" data-act="pboff" ${G.busy ? 'disabled' : ''}>🎲 開盤</button>`}${hist}</div>`;
  return head + `<h3>${esc(O.names[0])} vs ${esc(O.names[1])}</h3>` + S.betHTML(O, id => PLX[id], { esc, rec: O.rec, sel: G.pb || {}, cash: T.cash, used: !!e || G.busy, act: 'pb', n: 60, note: '盤口 30 分鐘內有效。' }) + hist + '</div>';
}
function vMe() {
  if (!G.auth) return vLogin();
  const T = G.me; if (!T) return `<div class="card">讀取中…</div>${vLogin()}`;
  const ed = G.edit.roster, chg = ed.length !== T.roster.length || ed.some(id => !T.roster.includes(id)), p0 = pay(T.roster), p1 = pay(ed);
  const added = ed.filter(id => !T.roster.includes(id)), acqUsed = T.acqG != null && T.acqG === (T.g || 0), locked = !!T.lock;
  const lux = S.luxTaxLine(LINE, p1);
  const mp = S.pvpPayroll(TPL, T), per = r1(mp / P.PVP.PAY_DIV + S.luxTaxLine(LINE, mp) / P.PVP.PAY_DIV);
  const neg = T.cash < 0, stop = neg && mp > P.PVP.DEBT_PAY;
  const debtCard = !neg ? '' : `<div class="card notice"><h2>${stop ? '⛔ 停賽整頓中' : '💸 整頓中'}</h2>
    <p>現金是負數（${Math.round(T.cash)} 萬）。${stop ? `月薪總額 <b>${mp}</b> 萬，要降到 <b>${P.PVP.DEBT_PAY}</b> 萬以下（還差 <b>${r1(mp - P.PVP.DEBT_PAY)}</b> 萬）才能出賽：在下面「名單調度」釋出高薪球員後上傳。人數不夠時，開打前系統會自動補最低薪的球員。` : `月薪總額 ${mp} 萬已經在 ${P.PVP.DEBT_PAY} 萬以下，可以出賽，用比賽收入把現金賺回正數。`}</p>
    <p class="mute">整頓期間：不能簽自由球員、不列入每日／每週排行（這段時間打的比賽也不算）${stop ? '、不會被其他球隊抽到' : ''}。現金回到 0 以上就恢復正常。</p></div>`;
  const fight = !T.alive ? '' : G.match ? `<div class="card ok"><h2>⚔️ 你有一場比賽還沒打完</h2><p>對手：<b>${esc(G.match.opp.name)}</b>。${P.PVP.HB_MIN} 分鐘沒有動作會判棄權。</p><button class="go" data-a="resume">繼續比賽</button></div>`
    : G.defending ? `<div class="card notice"><h2>🛡️ 你的球隊正在迎戰 ${esc(G.defending.by)}</h2><p class="mute">對方打完（最晚約 ${Math.max(1, Math.ceil((Math.max(G.defending.at, G.defending.hb || 0) + P.PVP.HB_MIN * 60e3 - Date.now()) / 60e3))} 分鐘內沒動作就判棄權）就會解鎖，到時候就可以出賽、調整名單。</p><button data-a="refresh">重新整理</button></div>`
    : `<div class="card"><h2>⚔️ 挑戰</h2><p class="mute">隨機抽一支其他玩家的球隊，對手由電腦代管。<b>手動</b>：你親自指揮整場比賽。<b>自動</b>：整場交給電腦（地獄等級，照你的球隊設定），馬上出結果。每場薪水 ${per} 萬（月薪 ÷ ${P.PVP.PAY_DIV}${S.luxTaxLine(LINE, mp) ? '，含豪華稅' : ''}）。</p>
      <div class="row"><button class="go" data-a="challenge" ${G.busy || stop ? 'disabled' : ''}>⚔️ 挑戰一支球隊（手動）</button><button class="go" data-a="challengeauto" ${G.busy || stop ? 'disabled' : ''}>🤖 挑戰一支球隊（自動）</button></div></div>`;
  const teamCard = `<div class="card"><h2>${esc(T.name)} ${locked ? '🔒 比賽中' : stop ? '⛔ 停賽整頓' : neg ? '💸 整頓中' : '⚾ 可出賽'}</h2>
    <div class="row"><b>${T.w || 0} 勝 ${T.l || 0} 敗</b>（勝率 ${pct(T.w || 0, T.l || 0)}）・得 ${T.rs || 0} 失 ${T.ra || 0}・現金 <b>${Math.round(T.cash)}</b> 萬・月薪 ${p0} 萬（稅線 ${LINE}、硬上限 ${HARD}）</div>
    <div class="row"><button data-a="logout">登出</button><button class="warn" data-a="disband" ${locked ? 'disabled' : ''}>解散球隊、重新選秀</button></div>
    <p class="mute">每場結算：先收門票，再扣這場薪水 ${per} 萬（月薪 ${mp} 萬 ÷ ${P.PVP.PAY_DIV}${S.luxTaxLine(LINE, mp) ? `，含豪華稅每月 ${S.luxTaxLine(LINE, mp)} 萬 ÷ ${P.PVP.PAY_DIV}` : ''}）。已打 ${T.g || 0} 場。</p></div>`;
  const rosterSec = !T.alive ? '' : `<div class="card"><h2>名單調度</h2>
    <p class="mute">投手少於 ${P.PVP.MIN_P} 人、野手少於 ${P.PVP.MIN_F} 人或沒有捕手時，下一場開打前系統會自動補進最低薪的球員，之後你可以自己換掉。兩場比賽之間最多補進 1 位球員${acqUsed ? '（<b>已經補過了，打完下一場才能再補</b>）' : ''}${locked ? '。<b>比賽進行中不能調整名單。</b>' : ''}；釋出的球員要過 ${S.WEEK} 場才能簽回來；現金是負的就不能簽人。打線、守位、輪值由電腦每場依對手調整。</p>
    ${rosterTable(ed, T, 'rel')}
    <div class="row">調整後月薪 <b class="${p1 > HARD ? 'err' : ''}">${p1}</b> 萬${p1 > LINE ? `（超過稅線，每月豪華稅 ${lux} 萬）` : ''}・${added.length ? `補進：${added.map(id => esc(PLX[id].n)).join('、')}` : '還沒補人'}
      <button class="go" data-a="save" ${chg && !G.busy && !locked ? '' : 'disabled'}>上傳變更</button>${chg ? '<button data-a="undo">復原</button>' : ''}</div></div>`;
  const signSec = !T.alive ? '' : `<div class="card"><h2>簽自由球員</h2>${neg ? '<p class="mute">現金是負數，整頓期間不能簽人</p>' : added.length || acqUsed ? '<p class="mute">已經選好要補的人了，上傳後下一場生效；打完下一場才能再補</p>' : poolTable(G.fa, ed, 'sign')}</div>`;
  const logSec = `<div class="card"><h2>最近比賽</h2>${(T.log || []).map(g => g.forfeit ? `<div class="game"><span class="L">敗</span> 挑戰 ${esc(g.opp)} 中途離開，判棄權（罰 ${g.pay} 萬・積分 ${P.PVP.PTS.full[1]}）<span class="mute">${new Date(g.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>` : `<details class="game"><summary><span class="${g.win ? 'W' : 'L'}">${g.win ? '勝' : '敗'}</span> ${g.att === false ? '🛡️ 被挑戰' : g.att ? '⚔️ 挑戰' : ''} ${g.sc[0]}:${g.sc[1]} ${g.home ? '主場' : '客場'}對 ${esc(g.opp)}${g.inn > 9 ? `（${g.inn} 局）` : ''}・收入 ${g.rev}${g.pay ? `・薪水 −${g.pay}` : ''}${g.pts != null ? `・<b>積分 ${g.pts > 0 ? '+' : ''}${g.pts}</b>${g.oa != null ? `（對手修正勝率 ${g.oa.toFixed(3).replace(/^0/, '')}）` : ''}` : ''} <span class="mute">${new Date(g.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><br><b>${esc(g.head)}</b>${g.box ? ' <span class="mute">📋 點開看比賽紀錄</span>' : ''}</summary>${gameBox(g, T.name)}<pre>${esc(g.body)}</pre>${g.feats && g.feats.length ? `<div class="mute">特殊表現：${g.feats.map(esc).join('、')}</div>` : ''}</details>`).join('') || '<p class="mute">還沒有比賽，按「⚔️ 挑戰」開始</p>'}</div>`;
  /* 2026/12/15：我的球隊分成幾個分頁 */
  const tabs = [['home', '🏠 總覽'], ['roster', `📋 名單調度${chg ? ' ●' : ''}`], ['sign', '✍️ 簽球員'], ['casino', '🎰 賭場'], ['set', '⚙️ 球隊設定'], ['stats', '📊 成績']].filter(([k]) => T.alive || !['roster', 'sign', 'casino', 'set'].includes(k));
  const mt = tabs.some(([k]) => k === G.mt) ? G.mt : 'home';
  const bar = `<div class="row mtabs" role="tablist" style="margin:10px 0">${tabs.map(([k, l]) => `<button class="${mt === k ? 'go' : ''}" data-mt="${k}" role="tab" aria-selected="${mt === k}">${l}</button>`).join('')}</div>`;
  const body = { home: '', roster: rosterSec, sign: signSec, casino: T.alive ? casinoCard(T) : '', set: T.alive ? setCard(T) : '', stats: statsCard(T) }[mt];
  return `${debtCard}${fight}${bar}${mt === 'home' ? teamCard + (chg ? '<p class="err">名單有變更還沒上傳，到「📋 名單調度」按「上傳變更」</p>' : '') : body}${mt === 'home' ? logSec : ''}`;
}
/* ---------- 球隊設定（2026/12/11）：打線、投手分組、代打／代跑／防守組、戰術、訓練 ----------
   打線、投手分組：自己指揮和電腦代管都照這裡；代打、代跑、防守組、終結者、戰術：只有電腦代管時用（被挑戰、或按「模擬剩下的比賽」之後） */
const TACS = [
  ['st', '🏃 盜壘', ['保守', '平衡', '積極'], ['成功率 80% 以上才盜壘', '成功率 70% 以上才盜壘', '成功率 60% 就跑，也會雙盜壘']],
  ['rn', '💨 跑壘', ['保守', '平衡', '積極'], ['多跑一個壘、回本壘要比較有把握才跑', '照電腦原本的判斷', '比較常衝下一個壘，多拿分也多被觸殺']],
  ['bt', '🏏 打法', ['小球', '平衡', '強攻'], ['比分接近就犧牲觸擊、強迫取分、偷點', '後段比分接近才觸擊、強振', '力量夠的打者常常強振找長打，不觸擊']],
  ['gr', '🧱 纏鬥', ['不用', '平衡', '常用'], ['從不纏鬥', '對方先發快累時偶爾纏鬥', '對方先發快沒體力就常常纏鬥（打者技巧、力量 −10）']],
  ['pc', '⚾ 投手調度', ['投久', '平衡', '早換'], ['先發體力用完後再多面對 2 位打者', '先發體力用完就換', '先發體力剩 3 位打者就換人']],
  ['rest', '🛌 野手輪休', ['不輪休', '自動', '—'], ['不自動輪休（連續先發太多場容易受傷）', '連續先發 8 場以上的人自動休息', '']],
  ['dv', '🧤 撲接', ['保守', '平衡', '積極'], ['只有很有把握才撲', '接到機會 30% 以上才撲', '機會不大也撲，受傷次數大約多一倍']]];
const SLOT9 = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'], PZH = { C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外', CF: '中外', RF: '右外', DH: '指定打擊' };
const plOf = id => Object.assign({}, PLX[id], (G.me && G.me.ab && G.me.ab[id]) || {});   // 套上這隊練出來的能力
function autoLu(T) {   // 還沒排過打線：用比賽程式自動排一次（跟比賽時電腦排的一樣）
  try { const R = S.pvpSetup(JSON.stringify(TPL), T, Object.assign({}, T, { lu: null }), 1); const lu = R.L.teams[0].lu, u = id => id.replace(/^a~/, '');
    return { field: Object.fromEntries(Object.entries(lu.field).map(([k, id]) => [k, u(id)])), order: lu.order.map(u) }; } catch (e) { return null; }
}
function setOf(T) {
  const lu = T.lu && T.lu.order ? JSON.parse(JSON.stringify(T.lu)) : autoLu(T);
  return { lu, luMode: T.luMode || 'mine', tacMode: T.tacMode || 'ai', tac: Object.assign({}, T.tac || {}), rot: (T.rot || []).slice(), cl: T.cl || null, ph: (T.ph || []).slice(), pr: (T.pr || []).slice(), ds: (T.ds || []).slice(), train: Object.assign({}, T.train || {}), dirty: false };
}
function luErr(lu) {
  if (!lu) return '打線還沒排';
  const ps = lu.order.map(id => Object.keys(lu.field).find(k => lu.field[k] === id));
  if (lu.order.length !== 9 || new Set(lu.order).size !== 9 || lu.order.some(id => !id)) return '打線要 9 位不同的球員';
  const miss = SLOT9.filter(k => !ps.includes(k)); if (miss.length) return `還沒有人守：${miss.map(k => PZH[k]).join('、')}`;
  return '';
}
/* 球隊設定卡（2026/12/12 改版）：分成「打線／投手／替補／戰術／訓練」五個分頁，一次只看一件事。
   打線：每一棒一列，選球員＋選守位（選到別棒的人或別人的守位會自動互換）；替補：只從板凳挑；投手：先發 1～6 號、終結者，其他自動是牛棚 */
const STABS = [['lu', '📋 打線'], ['pit', '⚾ 投手'], ['sub', '🔄 替補'], ['tac', '🎛️ 戰術'], ['tr', '📈 訓練']];
function setCard(T) {
  const st = G.set; if (!st) return '';
  const tab = G.stab || 'lu', locked = !!T.lock;
  const ros = G.edit.roster.filter(id => PLX[id]), F = ros.filter(id => PLX[id].kind === 'F').sort((a, b) => PLX[b].sc - PLX[a].sc), Ps = ros.filter(id => PLX[id].kind === 'P').sort((a, b) => PLX[b].sc - PLX[a].sc);
  const lu = st.lu || { field: {}, order: [] }, posOfLu = id => Object.keys(lu.field).find(k => lu.field[k] === id) || '';
  const inLu = id => lu.order.includes(id), bench = F.filter(id => !inLu(id));
  const opt = (v, cur, lab) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`;
  const fLab = id => { const p = plOf(id); return `${p.n}（${p.pos.join('/')}・技${p.sk} 力${p.pw} 速${p.sp}・守${rngW(p, p.pos[0])} 肩${p.ar} 誤${E.erOf(p)}）`; };
  const pLab = id => { const p = plOf(id); return `${p.n}（${p.role || ''}・控${p.ctl} 威${p.vel} 體${SX(p.mx)}）`; };
  const fInfo = id => { const p = plOf(id); return `<span class="mute">${esc(p.pos.join('/'))}・技${p.sk} 力${p.pw} 速${p.sp}・守${rngW(p, p.pos[0])} 誤${E.erOf(p)}</span>`; };
  const nav = `<div class="row stabs">${STABS.map(([k, l]) => `<button data-stab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const modeBtns = (k, cur, a, b) => `<div class="row"><button class="${cur === 'mine' ? 'on' : ''}" data-mode="${k}:mine">${a}</button><button class="${cur === 'ai' ? 'on' : ''}" data-mode="${k}:ai">${b}</button></div>`;
  let body = '';
  if (tab === 'lu') {
    const le = luErr(st.lu);
    const rows = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const id = lu.order[i] || '', ps = id ? posOfLu(id) : '', p = id && plOf(id), off = p && ps && ps !== 'DH' && !p.pos.includes(ps);
      return `<div class="slot"><b class="bo">${i + 1}</b><select data-set="slotp" data-i="${i}">${opt('', id, '（選球員）')}${F.map(x => opt(x, id, fLab(x) + (inLu(x) && x !== id ? ` ← 第 ${lu.order.indexOf(x) + 1} 棒` : ''))).join('')}</select>
        <select data-set="slotpos" data-i="${i}" ${id ? '' : 'disabled'}${off ? ' class="offpos"' : ''}>${opt('', ps, '（守位）')}${SLOT9.map(k => opt(k, ps, PZH[k] + (p && k !== 'DH' ? ` 守${rngW(p, k)}${p.pos.includes(k) ? '' : '（不熟）'}` : '') + (lu.field[k] && lu.field[k] !== id ? `・${plOf(lu.field[k]).n}` : ''))).join('')}</select></div>`; }).join('');
    body = `<p class="mute">自己指揮和被挑戰時都用這份打線。選到已經在別棒的人，兩棒會互換；選到別人的守位，兩人守位互換。守＝守備範圍大小（越大越好，守位選單裡是他守每個位置的範圍，不熟的守位已經扣減）、肩＝肩力、誤＝失誤值（1–6，越小越穩）。</p>
      ${modeBtns('lu', st.luMode, '📋 照我排的打線', '🤖 電腦依對手先發調整')}
      <p class="mute sm">${st.luMode === 'ai' ? '比賽前電腦會看對手先發投手重新排，下面這份只是參考。' : '比賽一律照下面這份打線上場。'}</p>
      <div class="slots">${rows}</div>
      <div class="row">${le ? `<span class="err">${esc(le)}（沒排好的話，比賽時由電腦自動排）</span>` : '<span class="ok">✔ 打線完整</span>'}<button data-a="luauto" class="sm">🔄 依能力重排一次</button></div>
      <h3>板凳（${bench.length} 人）</h3>${bench.length ? bench.map(id => `<div class="brow">${esc(plOf(id).n)} ${fInfo(id)}</div>`).join('') : '<p class="mute">沒有板凳球員</p>'}`;
  } else if (tab === 'pit') {
    const rot = st.rot, pen = Ps.filter(id => !rot.includes(id) && st.cl !== id);
    const rotRow = i => { const id = rot[i] || ''; return `<div class="slot"><b class="bo">${i + 1}</b><select data-set="rot" data-i="${i}">${opt('', id, i < rot.length ? '（拿掉）' : '（空著）')}${Ps.filter(x => x === id || !rot.includes(x)).map(x => opt(x, id, pLab(x) + (st.cl === x ? ' ← 終結者' : ''))).join('')}</select>${T.sta && id && T.sta[id] != null ? `<span class="mute sm">今天體力 ${SX(T.sta[id])}/${SX(plOf(id).mx)}</span>` : ''}</div>`; };
    body = `<p class="mute">自己指揮和被挑戰時都照這裡分組。先發組照號碼輪值，電腦代管時不會拿去後援；牛棚組不會先發（先發組全部沒體力時，才由體力最多的人臨時先發）。</p>
      <h3>先發輪值</h3><div class="slots">${[0, 1, 2, 3, 4, 5].slice(0, Math.min(6, rot.length + 1)).map(rotRow).join('')}</div>
      <h3>終結者</h3><p class="mute">電腦代管時，九局以後領先 1～3 分換他上場；其他時候留著不用。</p>
      <div class="slot"><select data-set="cl">${opt('', st.cl || '', '（不指定，電腦判斷）')}${Ps.filter(x => !rot.includes(x)).map(x => opt(x, st.cl || '', pLab(x))).join('')}</select></div>
      <h3>牛棚（${pen.length} 人）</h3>${pen.map(id => { const p = plOf(id); return `<div class="brow">${esc(p.n)} <span class="mute">${esc(p.role || '')}・控${p.ctl} 威${p.vel} 體${SX(p.mx)}</span></div>`; }).join('') || '<p class="mute">牛棚沒有人</p>'}`;
  } else if (tab === 'sub') {
    const pick = (k, i, label) => { const cur = st[k][i] || ''; return `<div class="slot"><b class="bo">${label}</b><select data-set="sub" data-k="${k}" data-i="${i}">${opt('', cur, '（不指定）')}${bench.filter(x => x === cur || !st[k].includes(x)).map(x => opt(x, cur, fLab(x))).join('')}</select></div>`; };
    const n = (k, max) => Math.min(max, st[k].filter(x => bench.includes(x)).length + 1);
    body = `<p class="mute">只在<b>電腦代管</b>時使用（被挑戰、自動挑戰、模擬剩下的比賽）；自己指揮時由你自己換人。只能從板凳挑；沒有指定就由電腦自己判斷。</p>
      <h3>代打順位</h3><p class="mute">七局以後比分接近的關鍵打席，照順位找第一位比原打者有利的人上。</p><div class="slots">${Array.from({ length: n('ph', 5) }, (_, i) => pick('ph', i, `第 ${i + 1}`)).join('')}</div>
      <h3>代跑</h3><p class="mute">七局以後比分接近，腳比壘上跑者快 10 以上就換上去跑。</p><div class="slots">${Array.from({ length: n('pr', 3) }, (_, i) => pick('pr', i, `${i + 1}`)).join('')}</div>
      <h3>防守組</h3><p class="mute">八局以後領先 1～3 分，守備範圍比場上的人大 5 以上就換上去守。</p><div class="slots">${Array.from({ length: n('ds', 5) }, (_, i) => pick('ds', i, `${i + 1}`)).join('')}</div>
      ${bench.length ? '' : '<p class="err">板凳沒有野手，先到「打線」把一些人留在板凳</p>'}`;
  } else if (tab === 'tac') {
    const tacRows = TACS.map(([k, nm, ls, ds]) => { const v = st.tac[k] || 0;
      return `<div class="tacr"><b>${nm}</b><div class="row">${ls.map((l, i) => l === '—' ? '' : `<button class="${v === i - 1 ? 'on' : ''}" data-tac="${k}:${i - 1}" ${st.tacMode === 'ai' ? 'disabled' : ''}>${l}</button>`).join('')}</div><span class="mute sm">${esc(ds[v + 1])}</span></div>`; }).join('');
    body = `<p class="mute">只在電腦代管時使用。選「電腦代管」就用地獄等級的最佳化戰術，下面的設定暫時不生效。</p>${modeBtns('tac', st.tacMode, '🎛️ 照我的設定', '🤖 電腦代管（地獄等級）')}${tacRows}`;
  } else {
    const tr = T.trained;
    const row = id => { const p = plOf(id), k = p.kind; return `<div class="slot"><span class="nm">${esc(p.n)} <span class="mute sm">${esc(k === 'F' ? p.pos[0] : (p.role || ''))}</span></span><select data-set="train" data-id="${id}">${opt('', st.train[id] || '', '電腦挑')}${Object.entries(k === 'F' ? S.TRAIN_F : S.TRAIN_P).map(([v, l]) => opt(v, st.train[id] || '', l)).join('')}</select></div>`; };
    body = `<p class="mute">每天晚上 11 點結算時全隊各練一次，照季賽的進步機率（那一項在聯盟裡越高越難進步、有上限；失誤進步機會較低）。PVP 沒有球季：不看年紀、不會老化，練出來的能力月薪不變。</p>
      ${tr && tr.list ? `<p>📈 ${esc(tr.day)} 訓練結果：${tr.list.length ? tr.list.map(esc).join('、') : '這次沒有人進步'}</p>` : ''}
      <div class="row"><button data-a="trall">全部改回「電腦挑」</button></div>
      <h3>野手</h3><div class="slots two">${F.map(row).join('')}</div><h3>投手</h3><div class="slots two">${Ps.map(row).join('')}</div>`;
  }
  return `<div class="card"><h2>⚙️ 球隊設定</h2>${nav}<div class="stbody">${body}</div>
    <div class="row savebar"><button class="go" data-a="saveset" ${st.dirty && !G.busy && !locked ? '' : 'disabled'}>💾 儲存設定</button>${st.dirty ? '<button data-a="undoset">復原</button><span class="err sm">有還沒儲存的變更</span>' : '<span class="mute sm">設定都已儲存</span>'}${locked ? '<span class="mute">比賽進行中，結束後才能改</span>' : ''}</div></div>`;
}
function teamPayload() {   // 送到後台的完整隊伍設定（後台會再檢查一次）
  const st = G.set, ros = G.edit.roster;
  const keep = a => a.filter(id => ros.includes(id));
  return { roster: ros.slice(), rot: keep(st.rot), lu: st.lu && !luErr(st.lu) && st.lu.order.every(id => ros.includes(id)) ? st.lu : null, luMode: st.luMode, tacMode: st.tacMode, tac: st.tac,
    ph: keep(st.ph), pr: keep(st.pr), ds: keep(st.ds), cl: st.cl && ros.includes(st.cl) ? st.cl : null, train: Object.fromEntries(Object.entries(st.train).filter(([id]) => ros.includes(id))) };
}
function setChange(t) {
  const st = G.set, k = t.dataset.set, v = t.value, i = +t.dataset.i; if (!st) return;
  if (k === 'train') { const id = t.dataset.id; if (v) st.train[id] = v; else delete st.train[id]; }
  else if (k === 'slotp') {   // 第 i 棒換人：選到別棒的人就互換（守位跟著棒次走）
    const lu = st.lu = st.lu || { field: {}, order: [] }; while (lu.order.length < 9) lu.order.push(null);
    const old = lu.order[i], j = v ? lu.order.indexOf(v) : -1, posOf = id => Object.keys(lu.field).find(x => lu.field[x] === id);
    const pOld = old && posOf(old), pNew = v && posOf(v);
    if (j >= 0) { lu.order[j] = old || null; lu.order[i] = v; if (pOld) lu.field[pOld] = v; if (pNew) { if (old) lu.field[pNew] = old; else delete lu.field[pNew]; } }
    else { lu.order[i] = v || null; if (pOld) { if (v) lu.field[pOld] = v; else delete lu.field[pOld]; }
      else if (v) { const free = SLOT9.find(x => !lu.field[x] && plOf(v).pos.includes(x)) || SLOT9.find(x => !lu.field[x]); if (free) lu.field[free] = v; } }
  } else if (k === 'slotpos') {   // 第 i 棒換守位：選到別人的守位就互換
    const lu = st.lu; if (!lu) return; const id = lu.order[i]; if (!id) return;
    const cur = Object.keys(lu.field).find(x => lu.field[x] === id), other = v && lu.field[v];
    if (cur) delete lu.field[cur]; if (v) { lu.field[v] = id; if (other && other !== id && cur) lu.field[cur] = other; }
  } else if (k === 'rot') { const r = st.rot.slice(); if (v) { if (st.cl === v) st.cl = null; r[i] = v; } else r.splice(i, 1); st.rot = r.filter(Boolean).filter((x, n, a) => a.indexOf(x) === n).slice(0, 6); }
  else if (k === 'cl') st.cl = v || null;
  else if (k === 'sub') { const key = t.dataset.k, a = st[key].slice(); if (v) a[i] = v; else a.splice(i, 1); st[key] = a.filter(Boolean).filter((x, n, arr) => arr.indexOf(x) === n); }
  st.dirty = true; render();
}
function vDraft() {
  const d = G.draft, ids = d.ids, p = pay(ids), nF = ids.filter(id => PLX[id].kind === 'F').length, nP = ids.length - nF, hasC = ids.some(id => PLX[id].kind === 'F' && PLX[id].pos.includes('C'));
  const why = [];   // 還不能送出的原因（直接寫出來，不然按鈕反灰不知道為什麼）
  if (p > BUDGET) why.push(`月薪超過預算 ${r1(p - BUDGET)} 萬，請移除一些球員`);
  if (nF < P.PVP.MIN_F) why.push(`野手還差 ${P.PVP.MIN_F - nF} 人`);
  if (nP < P.PVP.MIN_P) why.push(`投手還差 ${P.PVP.MIN_P - nP} 人（投手太少會累垮）`);
  if (ids.length > S.MAXT) why.push(`總人數超過 ${S.MAXT} 人`);
  if (!hasC) why.push('至少要有一位捕手');
  const ok = !why.length;
  return `<div class="card"><h2>🆕 報名選秀</h2>
    ${p > BUDGET ? `<p class="err">⚠️ 超過預算 ${r1(p - BUDGET)} 萬，請移除一些球員才能報名</p>` : ''}
    <div class="row">預算 <b class="${p > BUDGET ? 'err' : ''}">${p}</b> / ${BUDGET} 萬・野手 ${nF}（至少 ${P.PVP.MIN_F}）・投手 ${nP}（至少 ${P.PVP.MIN_P}）・共 ${ids.length}/${S.MAXT} ${hasC ? '' : '・<span class="err">還沒有捕手</span>'}</div>
    <div class="bar ${p > BUDGET ? 'over' : ''}"><i style="width:${Math.min(100, p / BUDGET * 100)}%"></i></div>
    <div class="row"><button data-a="auto">🤖 剩下的電腦幫我選</button><button data-a="clear">全部清空</button></div>
    <p class="mute">建議選滿約 ${S.TGTF} 位野手、${S.TGTP} 位投手（至少 5 位能先發的投手），剩下的錢留作補人。</p>
    ${ids.length ? rosterTable(ids, null, 'del') : ''}</div>
  <div class="card"><h2>選球員</h2>${poolTable(d, ids, 'add')}</div>
  <div class="card"><h2>取隊名、設密碼，送出報名</h2><div class="row"><input id="rn" placeholder="隊名（最多 12 字）" maxlength="12"><input id="rp" type="password" placeholder="密碼（至少 4 字）"><button class="go" data-a="register" ${ok && !G.busy ? '' : 'disabled'}>送出報名</button></div>
  ${why.length ? `<p class="err">還不能送出：${why.join('；')}</p>` : ''}
  <p class="mute">密碼忘記就救不回來，請記好。之後用隊名＋密碼登入管理球隊。</p></div>`;
}
/* PVP 改動公告（2026/12/12）：pvp_news.js 由 build_site.py 從首頁的更新說明抽出 PVP 項目。看過幾項記在 pvp_news_seen（首頁也用同一個） */
const NEWS = window.PVP_NEWS || [];
function newsUnseen() { const v = ld('pvp_news_seen'); return Math.max(0, NEWS.length - (v == null ? NEWS.length - Math.min(5, NEWS.length) : v)); }
function newsCard() {
  if (!NEWS.length) return '';
  const nw = newsUnseen(), li = (u, i) => `<li class="${i < nw ? 'new' : ''}">${i < nw ? '<span class="newtag">NEW</span>' : ''}<span class="mute">${u[0]}</span> ${esc(u[1])}</li>`;
  if (!nw) return `<details class="card pnews"><summary>📢 PVP 改動紀錄（${NEWS.length} 項）</summary><ul>${NEWS.map(li).join('')}</ul></details>`;
  return `<div class="card notice pnews"><h2>📢 PVP 規則有改動（${nw} 項新的）</h2><ul>${NEWS.slice(0, Math.max(nw, 3)).map(li).join('')}</ul>
    ${NEWS.length > Math.max(nw, 3) ? `<details><summary class="mute">以前的改動（${NEWS.length - Math.max(nw, 3)} 項）</summary><ul>${NEWS.slice(Math.max(nw, 3)).map(li).join('')}</ul></details>` : ''}
    <button class="go" data-a="newsok">知道了</button></div>`;
}
function render() {
  const tabs = [['board', '🏆 排行榜'], ['me', '⚾ 我的球隊'], ['draft', '🆕 報名選秀']];
  const keep = [...app.querySelectorAll('.scroll')].map(e => e.scrollTop);
  app.innerHTML = newsCard() + rules() + `<div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${G.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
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
  if (ds.bt) { G.bt = ds.bt; sv('pvp_bt', ds.bt); return render(); }
  if (ds.view) return viewTeam(ds.view);
  if (ds.mt) { G.mt = ds.mt; sv('pvp_mt', ds.mt); G.err = ''; G.msg = ''; return render(); }
  const f = G.tab === 'draft' ? G.draft : G.fa;
  if (ds.k) { f.kind = ds.k; f.pos = 'all'; f.sort = 'sal'; f.asc = false; return render(); }
  if (ds.asc) { f.asc = !f.asc; return render(); }
  if (ds.add) { G.draft.ids.push(ds.add); return render(); }
  if (ds.del) { G.draft.ids = G.draft.ids.filter(id => id !== ds.del); return render(); }
  if (ds.sign) { if (G.edit.roster.length >= S.MAXT) { G.err = `名單已滿 ${S.MAXT} 人，請先釋出一位`; return render(); } G.edit.roster.push(ds.sign); G.err = ''; return render(); }
  if (ds.rel) { G.edit.roster = G.edit.roster.filter(id => id !== ds.rel); return render(); }
  if (ds.act === 'pboff') return run(async () => { const r = await api({ a: 'betoffer', name: G.auth.name, pw: G.auth.pw }); if (r.ok) { setMe(r); G.pb = null; } else G.err = r.err; });
  if (ds.act === 'pbm') { const [mi, pick] = ds.v.split(':').map(Number); G.pb = Object.assign({}, G.pb, { mi, pick }); return render(); }
  if (ds.act === 'pba') { G.pb = Object.assign({}, G.pb, { amt: +ds.v }); return render(); }
  if (ds.act === 'pbgo') { const c = G.pb || {}; return run(async () => { const r = await api({ a: 'bet', name: G.auth.name, pw: G.auth.pw, mi: c.mi, pick: c.pick, amt: c.amt });
    if (r.ok) { setMe(r); G.pb = null; const b = r.bet; G.msg = `🎰 ${b.names[0]} ${b.done.sc[0]}:${b.done.sc[1]} ${b.names[1]}：${b.done.win ? `中了！拿回 ${b.done.pay} 萬` : `沒中，輸掉 ${b.amt} 萬`}`; } else G.err = r.err; }); }
  const a = ds.a;
  if (a === 'auto') {
    G.draft.ids = autoDraft(G.draft.ids);
    if (!G.draft.ids.some(id => PLX[id].kind === 'F' && PLX[id].pos.includes('C'))) G.err = '電腦選完還是沒有捕手，請自己換一位捕手進來';
    return render();
  }
  if (a === 'newsok') { sv('pvp_news_seen', NEWS.length); return render(); }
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
    return run(async () => { const r = await api({ a: 'register', name, pw, team }); if (r.ok) { G.auth = { name, pw }; sv('pvp_auth', G.auth); setMe(r); G.draft.ids = []; G.tab = 'me'; sv('pvp_tab', 'me'); G.msg = `報名成功！按「⚔️ 挑戰」開始比賽`; } else G.err = r.err; });
  }
  if (a === 'save') {
    const team = teamPayload();
    const v = P.validateTeam(S, TPL, G.me, team, {}); if (v.err) { G.err = v.err; return render(); }
    return run(async () => { const r = await api({ a: 'save', name: G.auth.name, pw: G.auth.pw, team }); if (r.ok) { setMe(r); G.msg = '已上傳，下一場比賽生效'; } else G.err = r.err; });
  }
  if (a === 'disband') {
    if (!window.confirm(`確定要解散「${G.me.name}」嗎？戰績、現金、名單會全部清掉，不能復原。之後可以重新選秀報名（隊名也可以再用）。`)) return;
    return run(async () => { const r = await api({ a: 'disband', name: G.auth.name, pw: G.auth.pw }); if (r.ok) { G.auth = null; G.me = null; sv('pvp_auth', null); G.tab = 'draft'; sv('pvp_tab', 'draft'); G.msg = '球隊已解散，可以重新選秀報名了'; } else G.err = r.err; });
  }
  if (a === 'saveset') { const team = teamPayload(); const v = P.validateTeam(S, TPL, G.me, team, {}); if (v.err) { G.err = v.err; return render(); }
    return run(async () => { const r = await api({ a: 'save', name: G.auth.name, pw: G.auth.pw, team }); if (r.ok) { setMe(r); G.msg = '設定已儲存，下一場比賽生效'; } else G.err = r.err; }); }
  if (a === 'undoset') { G.set = setOf(G.me); return render(); }
  if (ds.stab) { G.stab = ds.stab; return render(); }
  if (a === 'luauto') { const T2 = Object.assign({}, G.me, { roster: G.edit.roster.slice(), lu: null }); const l2 = autoLu(T2); if (l2) { G.set.lu = l2; G.set.dirty = true; } return render(); }
  if (a === 'trall') { G.set.train = {}; G.set.dirty = true; return render(); }
  if (ds.mode) { const [k, v] = ds.mode.split(':'); G.set[k === 'lu' ? 'luMode' : 'tacMode'] = v; G.set.dirty = true; return render(); }
  if (ds.tac) { const [k, v] = ds.tac.split(':'); G.set.tac[k] = +v; G.set.dirty = true; return render(); }
  if (a === 'challenge') return challenge(false);
  if (a === 'challengeauto') return challenge(true);
  if (a === 'resume') return goGame(G.match);
  if (a === 'refresh') return loadMe();
});
app.addEventListener('click', e => { const th = e.target.closest('th[data-sort]'); if (!th) return; const f = G.tab === 'draft' ? G.draft : G.fa; if (f.sort === th.dataset.sort) f.asc = !f.asc; else { f.sort = th.dataset.sort; f.asc = false; } render(); });
app.addEventListener('change', e => { const t = e.target; if (t.dataset.set) return setChange(t); if (t.dataset.f && t.dataset.f !== 'q') { const f = G.tab === 'draft' ? G.draft : G.fa; f[t.dataset.f] = t.value; if (t.dataset.f === 'sort') f.asc = false; render(); } });
app.addEventListener('input', e => { const t = e.target; if (t.dataset.f === 'q') { (G.tab === 'draft' ? G.draft : G.fa).q = t.value; clearTimeout(G.qt); G.qt = setTimeout(() => { render(); const el = app.querySelector('input[data-f="q"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 350); } });
render(); loadBoard(); if (G.auth) loadMe();
})();
