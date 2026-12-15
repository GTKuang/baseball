/* ===== 雲端存檔（2026/12/14，只有中職版；MLB 版不載入這個檔案）=====
   帳號跟 PVP 共用（隊名＋密碼，記在 localStorage 的 pvp_auth，PVP 頁面登入過就不用再登入）。
   上傳／下載用「存檔備份」同一種打包格式（app.js 的 bkMake／bkImport）；雲端只存一份，另外記時間和內容摘要。
   自動上傳：存檔（localStorage 寫入）後最多每 3 分鐘傳一次；切到別的分頁、關掉頁面時補傳。 */
(function () {
  if (window.YQ_PVPGAME) return;   // PVP 比賽頁不用
  const API = 'https://script.google.com/macros/s/AKfycbx4aikW5BECoyo9dvGVeNmxsWjGNCmh0ZZ8oqYhPRxoqnNK8BoVyHRTa0BcdOo9v-oU/exec';   // 跟 PVP 同一個後台（pvp_round.js 的 PVP.API）
  const GAP = 3 * 60 * 1000;
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const C = { auth: get('pvp_auth'), auto: !!get('yq_cloud_auto'), last: get('yq_cloud_last') || 0, meta: null, busy: false, msg: '', err: '', ask: null, dirty: false, timer: null, mode: 'login' };
  const A = () => window.YQAPP;
  async function api(body) {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    return r.json();
  }
  /* 內容摘要：照存檔裡有的模式寫一行 */
  function summary(data) {
    const out = [], j = k => { try { return data[k] ? (window.YQAPP && window.YQAPP.dec ? window.YQAPP.dec(data[k]) : JSON.parse(data[k])) : null; } catch (e) { return null; } };
    for (const [k, lab] of [['yq_season', '中職季賽'], ['yq_tw_season', '夢幻台灣大聯盟']]) {
      const L = j(k); if (L && L.teams && L.teams[L.human]) { const T = L.teams[L.human]; out.push(`${lab}：${T.name} 第 ${L.year} 季${L.day ? ` 第 ${L.day} 天` : ''}`); }
    }
    const pr = j('yq_prog'); if (pr) out.push('闖關進度');
    const sg = j('yq_save'); if (sg && sg.names) out.push(`進行中的比賽 ${sg.names[0]} 對 ${sg.names[1]}`);
    return out.join('・') || '（沒有季賽或闖關進度，只有設定）';
  }
  async function pack() { const code = await A().bkMake(), o = await A().bkRead(code); return { code, sum: summary(o.data) }; }
  async function upload(auto) {
    if (!C.auth || C.busy) return false;
    C.busy = true; C.dirty = false;
    try {
      const { code, sum } = await pack();
      const r = await api({ a: 'csave', name: C.auth.name, pw: C.auth.pw, data: code, sum, auto: !!auto });
      if (!r.ok) throw new Error(r.err);
      C.meta = r.meta; C.last = Date.now(); put('yq_cloud_last', C.last);
      if (!auto) { C.msg = '已上傳到雲端'; C.err = ''; }
      return true;
    } catch (e) { C.dirty = true; if (!auto) C.err = '上傳失敗：' + (e.message || e); return false; }
    finally { C.busy = false; redraw(); }
  }
  function redraw() { const G = A() && A().G; if (G && G.modal && G.modal.kind === 'cloud') A().render(); }
  /* 存檔後：自動上傳排程（最多每 3 分鐘一次） */
  function dirty() {
    if (!C.auto || !C.auth) return;
    C.dirty = true; if (C.timer) return;
    const wait = Math.max(5000, C.last + GAP - Date.now());
    C.timer = setTimeout(() => { C.timer = null; if (C.dirty) upload(true); }, wait);
  }
  function flush() { if (C.auto && C.auth && C.dirty && !C.busy) { clearTimeout(C.timer); C.timer = null; upload(true); } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  const when = t => t ? new Date(t).toLocaleString() : '';
  function modal() {
    const e = A().esc, b = C.busy ? 'disabled' : '';
    const note = `${C.msg ? `<p class="ok">${e(C.msg)}</p>` : ''}${C.err ? `<p class="tired">${e(C.err)}</p>` : ''}`;
    if (!C.auth) return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>☁️ 雲端存檔</h2>
      <p>把所有模式的進度存到雲端，換電腦、換手機用同一個帳號就能接著玩。帳號跟 PVP 共用：玩過 PVP 的人直接用 PVP 的隊名和密碼登入。</p>
      <div class="row"><button class="${C.mode === 'login' ? 'go' : ''}" data-act="clmode" data-v="login">登入</button><button class="${C.mode === 'new' ? 'go' : ''}" data-act="clmode" data-v="new">建立新帳號</button></div>
      <p><input id="clname" maxlength="12" placeholder="${C.mode === 'new' ? '取一個名字（以後報名 PVP 用同一個名字，密碼要一樣）' : 'PVP 隊名或雲端存檔帳號'}" style="width:100%" aria-label="帳號名稱"></p>
      <p><input id="clpw" type="password" placeholder="密碼（至少 4 個字）" style="width:100%" aria-label="密碼"></p>
      ${note}<div class="row"><button class="go" data-act="clgo" ${b}>${C.mode === 'new' ? '建立帳號' : '登入'}</button><button data-act="close">關閉</button></div></div></div>`;
    const m = C.meta;
    return `<div class="modal" role="dialog" aria-modal="true"><div class="card"><h2>☁️ 雲端存檔</h2>
      <p>帳號：<b>${e(C.auth.name)}</b> <button class="sm" data-act="clout">登出</button></p>
      <div class="card" style="margin:8px 0"><b>雲端上的存檔</b><br>${m ? `${when(m.at)}${m.auto ? '（自動上傳）' : ''}<br><span class="mute">${e(m.sum || '')}</span>` : C.meta === null && C.busy ? '讀取中…' : '<span class="mute">還沒有存檔</span>'}</div>
      <div class="row"><button class="go" data-act="clup" ${b}>⬆️ 上傳這台裝置的進度</button><button data-act="cldown" ${b || !m ? 'disabled' : ''}>⬇️ 下載雲端存檔</button></div>
      ${C.ask === 'down' ? `<p class="tired">下載會覆蓋這台裝置目前的所有進度（季賽、闖關、進行中的比賽）。確定要用 ${when(m && m.at)} 的雲端存檔嗎？</p><div class="row"><button class="go" data-act="cldown2">確定下載</button><button data-act="clno">取消</button></div>` : ''}
      ${C.ask === 'up' ? `<p class="tired">上傳會蓋掉雲端上 ${when(m && m.at)} 的存檔，確定嗎？</p><div class="row"><button class="go" data-act="clup2">確定上傳</button><button data-act="clno">取消</button></div>` : ''}
      <p style="margin-top:12px"><label><input type="checkbox" data-act="clauto" ${C.auto ? 'checked' : ''}> 自動上傳：存檔後最多每 3 分鐘自動傳一次，關掉頁面時補傳</label></p>
      ${C.last ? `<p class="mute sm">這台裝置上次上傳：${when(C.last)}</p>` : ''}
      ${note}<div class="row"><button data-act="close">關閉</button></div></div></div>`;
  }
  async function refresh() {
    if (!C.auth) return; C.busy = true; C.meta = null; redraw();
    try { const r = await api({ a: 'cmeta', name: C.auth.name, pw: C.auth.pw }); if (r.ok) C.meta = r.meta || false; else { C.err = r.err; if (/密碼/.test(r.err)) { C.auth = null; } } }
    catch (e) { C.err = '連不上雲端：' + (e.message || e); }
    C.busy = false; redraw();
  }
  async function act(a, v, el) {
    C.msg = ''; C.err = '';
    if (a === 'cloud') { A().G.modal = { kind: 'cloud' }; C.ask = null; A().render(); refresh(); return; }
    if (a === 'clmode') { C.mode = v; return A().render(); }
    if (a === 'clout') { C.auth = null; C.meta = null; put('pvp_auth', null); return A().render(); }
    if (a === 'clno') { C.ask = null; return A().render(); }
    if (a === 'clauto') { C.auto = !!(el && el.checked); put('yq_cloud_auto', C.auto); if (C.auto) { C.dirty = true; flush(); } return A().render(); }
    if (a === 'clgo') {
      const name = (document.getElementById('clname') || {}).value, pw = (document.getElementById('clpw') || {}).value;
      if (!name || !name.trim() || !pw || pw.length < 4) { C.err = '名字必填，密碼至少 4 個字'; return A().render(); }
      C.busy = true; A().render();
      try {
        const r = await api({ a: C.mode === 'new' ? 'csignup' : 'cmeta', name: name.trim(), pw });
        if (!r.ok) throw new Error(r.err);
        C.auth = { name: r.name || name.trim(), pw }; put('pvp_auth', C.auth); C.meta = r.meta || false; C.msg = C.mode === 'new' ? '帳號建立好了' : '登入成功';
      } catch (e) { C.err = e.message || String(e); }
      C.busy = false; return A().render();
    }
    if (a === 'clup') { if (C.meta) { C.ask = 'up'; return A().render(); } a = 'clup2'; }
    if (a === 'clup2') { C.ask = null; A().render(); if (await upload(false)) refresh(); return; }
    if (a === 'cldown') { C.ask = 'down'; return A().render(); }
    if (a === 'cldown2') {
      C.ask = null; C.busy = true; A().render();
      try { const r = await api({ a: 'cload', name: C.auth.name, pw: C.auth.pw }); if (!r.ok) throw new Error(r.err); C.busy = false; C.dirty = false; await A().bkImport(r.data); A().toast(`已下載 ${when(r.meta.at)} 的雲端存檔`); }
      catch (e) { C.busy = false; C.err = '下載失敗：' + (e.message || e); A().render(); }
    }
  }
  window.YQCLOUD = { btn: () => '<button data-act="cloud">☁️ 雲端存檔</button>', modal, act, dirty };
  try { if (A()) A().render(); } catch (e) { }   // app.js 先畫好了首頁：重畫一次讓按鈕出現
})();
