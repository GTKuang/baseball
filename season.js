/* 野球司令 季賽模式：聯盟狀態（純 JSON）與經營邏輯。比賽本身交給 YQ 引擎。 */
(function (root) {
'use strict';
const E = root.YQ || (typeof require !== 'undefined' ? require('./engine.js') : null);
const LGX = root.YQ_LEAGUE || {}, SD0 = root.YQ_SEASON, LGD = LGX.data || (LGX.dataVar && root[LGX.dataVar]) || null;   // 夢幻聯盟：自己的球員池（tw_data.js）
const SD = LGD ? Object.assign({}, SD0, LGD) : SD0;
if (SD0) E.centerPool(SD0.pitchers); if (LGD) E.centerPool(LGD.pitchers);   // 中線的球比較多（每個投手只換算一次）   // 夢幻聯盟可以有自己的球員資料
const POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const INF = { C: 1, '1B': 1, '2B': 1, '3B': 1, SS: 1 };
const POS_ZH = E.POS_ZH;
/* 聯盟設定：中職版用預設值；MLB 版由 YQ_LEAGUE 覆寫（隊數、每週場數、例行賽場數…） */
const LG = Object.assign({ teams: 6, week: 4, days: 120, series: 3, m0: 3, months: 7, names: ['中信兄弟', '統一7-ELEVEn獅', '樂天桃猿', '富邦悍將', '味全龍', '台鋼雄鷹'] }, root.YQ_LEAGUE || {});
const NT = LG.teams;
const TEAM_NAMES = LG.names.slice(0, NT);
const DAYS = LG.days, HALF = Math.round(DAYS / 2), WEEK = LG.week;
const TIDX = () => Array.from({ length: NT }, (_, i) => i);   // 所有球隊的編號
/* 分區（MLB 版）：LG.divs = [{ n: '分區名', lg: 聯盟編號, teams: [...] }]；中職版沒有分區 */
const DIVS = LG.divs || null;
const divOf = t => DIVS ? DIVS.findIndex(d => d.teams.includes(t)) : -1;
const lgOf = t => DIVS ? DIVS[divOf(t)].lg : 0;
const RS = Object.assign({ maxF: 99, maxP: 99, maxT: 28, minF: 10, minP: 7, tgtF: 15, tgtP: 10 }, LG.roster || {});   // 名單沒有上限，只有下限（中職：野手 10、投手 7；MLB：野手 14、投手 10），薪資上限自然限制人數
const MAXF = RS.maxF, MAXP = RS.maxP, MAXT = RS.maxT, MINF = RS.minF, MINP = RS.minP;   // MAXT：總人數上限（中職 28、MLB 26，照一軍名額）
const rosFull = (L, t, k) => (k === 'F' ? cntK(L, t, 'F') >= MAXF : cntK(L, t, 'P') >= MAXP) || L.teams[t].roster.length >= MAXT;
let TGTF = RS.tgtF || MAXF, TGTP = RS.tgtP || MAXP;   // 電腦組隊的目標人數（中職 野手 15、投手 10；MLB 野手 16、投手 12）
const TGT_NEW = { F: 14, P: 12 };   // 新球員庫：投手體力較少、要多調度，電腦多帶 2 位投手（野手 14、投手 12）
let PAYK = 1;   // 新球員庫薪水比較高：薪資上限、門票收入、開局資金一起放大（useScale 依存檔切換）
const START_CASH = Math.round(1000 * (LGD ? LG.payK || 1 : 1));
const capOf = year => Math.round(((LG.cap0 || 800) + (LG.capStep || 50) * (year - 1)) * (LG.cap0 ? 1 : PAYK));   // 季中的月薪上限（MLB 版從 900 起）
let DRAFT_ROOM = 100;   // 開季選秀時上限少 100 萬，開季後放寬
const DIFF_N = ['普通', '困難', '地獄', '煉獄'];
/* 煉獄（2026/12/15）：地獄的全部 ＋ 電腦收入 ×2、薪資上限 +20%、更積極補強、練球進步較快；玩家收入打 6 折、稅線 85 折、硬上限＝稅線 ×1.3、訓練較難、老化較快 */
const PURG = { cpuRev: 1.0, myRev: 0.4, cpuCap: 1.2, line: 0.85, hard: 1.3, train: 0.7, sxFail: 0.3, ageK: 1.5, ageShift: 2, cpuUp: 0.03 };
const purg = L => (L.diff || 0) >= 3;
const smartT = (L, t) => L.aiT ? L.aiT[t] >= 1 : (L.diff || 0) >= 1 && t !== L.human;   // 困難以上：電腦變聰明（L.aiT：測試用，逐隊指定難度）
const offPen = (L, t) => smartT(L, t) ? 40 : (LG.offPen0 || 6);   // 排守位：守不熟的扣分（模擬測過，困難以上用 40，勝率約 +8%）
const hellT = (L, t) => L.aiT ? L.aiT[t] >= 2 && !L.aiNoRes : (L.diff || 0) >= 2 && t !== L.human;    // 地獄：電腦另有資源優勢
const HELL_BONUS = false;   // 地獄的金錢補貼（收入 +20%、訓練 +3%）：2026/12/09 拿掉，改靠電腦變聰明
const hellAI = (L, t, f) => (L.aiT ? L.aiT[t] >= 2 : (L.diff || 0) >= 2 && t !== L.human) && !(f && L.aiOff && L.aiOff.includes(f));   // 地獄：電腦更聰明（每場對位名單、補最弱環節、關鍵打席戰術、投資設施）
/* 豪華稅（中職、夢幻台灣大聯盟；MLB 不用）：原本的月薪上限變成「稅線」，可以超過但要繳稅；硬上限＝稅線 ×1.5；開季選秀還是硬預算 */
const LUX = LG.luxTax ? { hard: 1.5, tiers: [[0.1, 0.5], [0.2, 1], [Infinity, 1.5]] } : null;   // 超過稅線 0–10% 的部分課 50%、10–20% 課 100%、20% 以上課 150%
const luxOn = L => !!LUX && !(L.phase === 'draft' && L.draft && L.draft.kind === 'main');
const myLine = (L, t) => purg(L) && (t == null || t === L.human);   // 煉獄：玩家的稅線比較低
const lineOf = (L, t, y) => { const c = capOf(y || L.year); return myLine(L, t) ? Math.round(c * PURG.line) : c; };   // 稅線（t 省略＝玩家）
function luxTax(L, pay, t) { return luxTaxLine(lineOf(L, t), pay); }   // 這個月薪總額每月要繳多少豪華稅
function luxTaxLine(line, pay) {
  if (!LUX) return 0; let over = pay - line, tax = 0, lo = 0;
  if (over <= 0) return 0;
  for (const [hi, rate] of LUX.tiers) { const top = hi * line, seg = Math.min(over, top) - lo; if (seg > 0) tax += seg * rate; lo = top; if (over <= top) break; }
  return r1(tax);
}
const hardCap = (L, t, y) => luxOn(L) ? Math.round(myLine(L, t) ? lineOf(L, t, y) * PURG.hard : capOf(y || L.year) * LUX.hard) : curCap(L);
const capFor = (L, t) => {   // 這隊簽人、交易時月薪最多到多少：玩家到硬上限；電腦錢很多才稍微超過稅線（最多 10%）
  if (!luxOn(L)) return curCap(L, t);
  if (L.teams[t].human || t === L.human) return hardCap(L, t);
  if (purg(L)) return Math.round(capOf(L.year) * PURG.cpuCap);   // 煉獄電腦：可以超過稅線 20%（照一般稅線繳稅）
  const R = L.rec && L.rec.year && L.rec.year[t], g = R ? R.w + R.l : 0, win = g >= 15 ? R.w / g >= 0.55 : false;   // 爭冠中（勝率 .550 以上）
  return L.teams[t].cash >= 3000 && win ? Math.round(capOf(L.year) * 1.05) : capOf(L.year);   // 電腦：錢夠又在爭冠才稍微超過（最多 5%）
};
const cashBlock = (L, t) => !!LUX && L.teams[t].cash < 0;   // 現金是負的就不能簽人
const curCap = (L, t) => { const main = L.phase === 'draft' && L.draft && L.draft.kind === 'main'; return capOf(L.year) - (main ? DRAFT_ROOM : 0) ; };
/* 門票收入（萬）：每場依自己球隊的表現計算 */
const NO_CHEER = !!LG.noCheer;   // MLB 版沒有啦啦隊
const CHEER_COST = 50;   // 請啦啦隊一場的費用（萬）
const PAY = { hout: 3, tout: 1.5, dive: 1, hold: 1.8, xwin: 3, home: 17, away: 12, single: 0.5, xbh: 0.85, hr: 1.8, run: 0.55, k: 1.2, dp: 2.5, sb: 1.5, qs: 6, leadhr: 3, p123: 1, walkoff: 5, gslam: 4, multi3: 0.7, multihr: 2, cg: 4, sho: 8, nohit: 20, perfect: 20, cycle: 10, hr3: 4, k10: 3, supp: 4, suppB: 10, save: 2, cs: 2, comeback: 5 };   // 2026/12/05 進攻 ×0.7、防守加碼（hold＝零失分局）
Object.assign(PAY, LG.pay || {});   // MLB 版可以調整門票收入
const REV_F = LG.revF || 0.85;   // 2026/12/09 加「壓制失分」讓防守和進攻一樣值錢，整體收入多了約 17%，全部項目乘 0.85 縮回原本水準
const PAY0 = Object.assign({}, PAY);   // 原始門票單價（useScale 依存檔乘上 PAYK）
const BONUS = { half: 50, year: 100, champ: 200, runner: 80 };
const TRAIN_F = { sk: '技巧', pw: '力量', sp: '跑速', ar: '肩膀', rng: '守備範圍', er: '失誤' };
const TRAIN_P = { ctl: '控球', vel: '球威', k: '三振', ssta: '體力' };
/* 練三振：三振區 +1 格，從最大的守備區扣 1 格（退步就反過來），其他區段依序平移；三振區 1–35 格 */
const K_MAX = 35, TB_ORDER = ['K', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'BB'];
function kShift(p, d) {
  const tb = p.tb, size = z => tb[z][1] - tb[z][0] + 1, k = size('K');
  if (k + d > K_MAX || k + d < 1) return 0;
  const zs = TB_ORDER.slice(1, -1).filter(z => tb[z] && size(z) > 2).sort((a, b) => size(b) - size(a));
  if (!zs.length) return 0;
  const sz = {}; for (const z of TB_ORDER) sz[z] = size(z);
  sz.K += d; sz[zs[0]] -= d;
  let at = 1; const nt = {}; for (const z of TB_ORDER) { nt[z] = [at, at + sz[z] - 1]; at += sz[z]; }
  p.tb = nt; return d;
}
const TIER = { 0: null, 5: [0.25, 0.15], 10: [0.35, 0.08] };   // [進步, 退步]

/* ---------- 亂數 ---------- */
function rnd(L) {
  L.rng = (L.rng + 0x6D2B79F5) | 0; let t = L.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (L, n) => Math.floor(rnd(L) * n);
const r3 = v => Math.round(v * 3) / 3;
// 2026/12/12 體力差異：球數少的類型體力多一點、球數多的少一點（畫面點數；滾地球、控球好、軟投省球，三振、暴投費球）
const TY_STA = { 滾地球: 1, 滾地球高手: 2, 精準控球: 1, 軟投: 1, 三振型: -1, 三振王: -2, 火球暴投: -2 };   // 體力存成 1/3 的倍數（畫面 ×3 是整數）
function shuffle(L, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(L, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function gauss(L, m, sd) { let u = 0; for (let i = 0; i < 6; i++) u += rnd(L); return m + (u - 3) * sd * 0.7071 * 1.414; }

/* ---------- 分數、星級、薪水 ---------- */
const isF = p => p.kind === 'F';
function dvOf(p) { return ((p.hi - p.lo) - (INF[p.pos[0]] ? 64 : 59)) / 6; }
function fRaw(p) { const sp = p.sp / GS.sp, ar = p.ar / GS.ar; return (p.sk + p.pw) + sp * 0.4 + ar * 0.2 + dvOf(p) * 4 + erAdj(p) + 0.8 * Math.max(p.sk, p.pw, sp); }
/* 失誤（2026/12/11）：跟同守位基準比，每少 1 點 +0.3（一場少的失分約是守備範圍 0.4 點的價值） */
function erAdj(p) { const b = E.ER_BASE[p.pos[0]]; return b == null ? 0 : (b - E.erOf(p)) * 0.3; }
function fScore(p) { return Math.round((SCN.F[0] * fRaw(p) + SCN.F[1]) * 10) / 10; }
function pScore(p) {
  if (p.base) return Math.round((p.base.sc + (p.ctl - p.base.ctl) * p.dctl + (p.vel - p.base.vel) * p.dvel + (p.ssta - p.base.ssta) * 0.44 + (p.tb.K[1] - (p.base.k == null ? p.tb.K[1] : p.base.k)) * 0.6) * 10) / 10;   // 三振區每多 1 格約 +0.6
  return Math.round((SCN.P[0] * pRaw(p) + SCN.P[1]) * 10) / 10;
}
function pRaw(p) { const m = SD.pmodel, c = m.coef, ti = m.types.indexOf(p.ty); return c[0] + c[1] * p.ctl + c[2] * p.vel + c[3] * p.sta + (ti > 0 ? c[3 + ti] : 0); }
function scoreOf(p) { return isF(p) ? fScore(p) : pScore(p); }
/* 新球員庫（中職 2026 Excel、夢幻聯盟）的刻度跟舊資料不同（技巧、力量、控球、球威比較高，跑速、肩力是另一套刻度）：
   GS：各能力平均值是舊資料的幾倍（評價時跑速、肩力先除回來；新秀、洋將產生時乘上去）
   SCN：評價線性對齊到舊資料的分布（平均、標準差），星級、薪水對照、電腦判斷都能沿用
   刻度跟著存檔走（2026/12/08）：用新球員庫開的季賽（L.dv = 2，或夢幻聯盟）用換算；舊的中職存檔（舊球員）維持原本刻度。
   切換聯盟、讀檔、新開季賽時 useScale(L) 會自動套用，連帶調整薪資倍率 PAYK、選秀保留空間、門票收入。 */
const GS = { sk: 1, pw: 1, sp: 1, ar: 1, ctl: 1, vel: 1 }, SCN = { F: [1, 0], P: [1, 0] };
const GS1 = () => ({ sk: 1, pw: 1, sp: 1, ar: 1, ctl: 1, vel: 1 });
function calcScale(D) {   // 某個球員庫相對舊資料的刻度
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
  const g = GS1(), keep = Object.assign({}, GS);
  for (const k of ['sk', 'pw', 'sp', 'ar']) g[k] = avg(D.fielders.map(f => f[k])) / avg(SD0.fielders.map(f => f[k]));
  for (const k of ['ctl', 'vel']) g[k] = avg(D.pitchers.map(f => f[k])) / avg(SD0.pitchers.map(f => f[k]));
  const fit = (raw, ref) => { const a = sd(ref) / sd(raw); return [a, avg(ref) - a * avg(raw)]; };
  Object.assign(GS, g);
  const scn = { F: fit(D.fielders.map(f => fRaw(Object.assign({ kind: 'F' }, f))), SD0.fielders.map(f => f.sc)), P: fit(D.pitchers.map(p => pRaw(p)), SD0.pitchers.map(p => p.sc)) };
  Object.assign(GS, keep);
  const Z = {};   // 新秀、洋將換算用：舊資料的平均、標準差 → 新球員庫的平均、標準差（連分散程度一起對齊）
  for (const k of ['sk', 'pw', 'sp', 'ar']) { const o = SD0.fielders.map(f => f[k]), n = D.fielders.map(f => f[k]); Z[k] = [avg(o), sd(o) || 1, avg(n), sd(n)]; }
  for (const k of ['ctl', 'vel']) { const o = SD0.pitchers.map(f => f[k]), n = D.pitchers.map(f => f[k]); Z[k] = [avg(o), sd(o) || 1, avg(n), sd(n)]; }
  return { GS: g, SCN: scn, Z };
}
const NEWS = LGD ? calcScale(LGD) : { GS: GS1(), SCN: { F: [1, 0], P: [1, 0] } }, GS_N = NEWS.GS, SCN_N = NEWS.SCN, GZ = NEWS.Z;
let SC_NEW = null;
const spOK = (L, id, k = 0) => SC_NEW ? L.pl[id].role === '先發' : L.pl[id].mx >= 21 + k;   // 能不能當先發：舊資料看體力（21 以上）；新球員庫先發、後援體力有重疊，改看先發／後援定位
const isNewL = L => !!LGD && (!L || L.dv >= 2 || LG.id === 'tw');   // 夢幻聯盟一開始就是新刻度（12/08 第一版存檔沒有 dv）
function useScale(L) {
  const nw = isNewL(L); if (nw === SC_NEW) return nw; SC_NEW = nw;
  Object.assign(GS, nw ? GS_N : GS1());
  SCN.F = nw ? SCN_N.F : [1, 0]; SCN.P = nw ? SCN_N.P : [1, 0];
  PAYK = nw ? (LG.payK || 1) : 1; DRAFT_ROOM = Math.round(100 * PAYK);
  TGTF = nw ? TGT_NEW.F : RS.tgtF || MAXF; TGTP = nw ? TGT_NEW.P : RS.tgtP || MAXP;
  STA_MAX = STA_HI;   // 2026/12/22：體力上限統一 20–30（畫面 60–90），不分先發後援
  for (const k in PAY0) PAY[k] = Math.round(PAY0[k] * PAYK * 100) / 100;
  return nw;
}
function starOf(p, sc) {
  const th = isF(p) ? SD.fth : SD.pth; let s = 1;
  for (let k = 2; k <= 5; k++) if (sc >= th[k]) s = k;
  return s;
}
function salOf(p, sc) {   // 依分數查月薪對照表
  const t = isF(p) ? SD.fpay : SD.ppay;
  if (sc <= t[0][0]) return 10;
  if (sc >= t[t.length - 1][0]) return 100;
  for (let i = 1; i < t.length; i++) if (sc <= t[i][0]) {
    const [a, x] = t[i - 1], [b, y] = t[i]; return Math.max(10, Math.min(100, Math.round(x + (y - x) * (sc - a) / Math.max(0.01, b - a))));
  }
  return 10;
}

/* ---------- 建立聯盟 ---------- */
function newLeague(opt) {
  const L = {
    v: 1, rng: opt.seed || 12345, year: 1, phase: 'draft', day: 0, names: opt.names, human: opt.human || 0, diff: opt.diff || 0,
    pl: {}, own: {}, sal: {}, sta: {}, free: [], teams: [], sched: [], log: [], news: [], hist: [],
    stats: {}, rec: null, playoff: null, draft: null, champ: {}, over: null, rookieNo: 0
  };
  L.ageTw = 1;
  if (LGD) { L.dv = 2; L.uncap = 1; L.padj = 1; L.staV = 2; L.sta35 = 1; }   // 新球員庫（中職 2026 Excel、夢幻聯盟）：刻度換算跟著這個存檔；新開的不用補舊版修正；體力照 Excel，不再把牛棚拉到 20 以上
  useScale(L);
  for (const f of SD.fielders) { const q = Object.assign({ kind: 'F' }, JSON.parse(JSON.stringify(f)));
    if (LGD) { q.sc = fScore(q); q.st = starOf(q, q.sc); q.dv = Math.round(dvOf(q)); }   // 夢幻聯盟：能力照 Excel 原值（不壓頂），評價、星級依球員池換算
    L.pl[q.id] = LGD ? q : E.starCap(q); }
  for (let p of SD.pitchers) {
    const q = Object.assign({ kind: 'P' }, JSON.parse(JSON.stringify(p)));
    if (LGD) { q.sc = pScore(q); q.st = starOf(q, q.sc); q.dctl = SD.pmodel.coef[1] * SCN.P[0]; q.dvel = SD.pmodel.coef[2] * SCN.P[0]; p = Object.assign({}, p, { sc: q.sc }); }
    if (q.role !== '先發' && !LGD) q.ssta = relBump(q.ssta);
    q.ssta = r3(Math.min(STA_MAX, q.ssta));   // 新球員庫的體能照 Excel（1/3 的倍數）
    if (!LGD) { q.ctl += 2; q.vel += 2; }   // 2026/12/15 打席核心改版後的投手校正（原始資料季賽 9.0 → 10.1 分，校正回約 8～9 分；評價、薪水不變）
    q.base = { sc: p.sc, ctl: q.ctl, vel: q.vel, ssta: q.ssta, k: (q.tb || p.tb).K[1] }; q.mx = q.ssta; L.pl[q.id] = q;
  }
  for (const id in L.pl) { L.sal[id] = L.pl[id].sal; L.free.push(id); }
  ageFix(L);
  for (let t = 0; t < NT; t++) L.teams.push({ name: opt.names[t], human: t === (opt.human || 0), cash: START_CASH, roster: [], lu: null, rot: [], rotI: 0, train: {}, raise: {}, tier: {} });
  mgmtFix(L);
  if (!LGD) for (const id in L.pl) { const p = L.pl[id]; if (p.kind !== 'P') continue;   // 原始資料球員庫：體力依投手類型微調＋每人固定 −1～+1（畫面點數；夢幻／中職 2026 在 build_tw.py 已經做過）。放在 mgmtFix 之後，避免牛棚加成又捨入成整數
    const d = ((TY_STA[p.ty] || 0) + Math.min(1, Math.floor((E.idNoise(id) + 0.5) * 3) - 1)) / 3;
    p.mx = p.ssta = r3(Math.max(6, Math.min(STA_MAX, p.mx + d))); if (p.base) p.base.ssta = p.ssta; }
  apply(L);
  if (opt.preset != null ? opt.preset : LG.preset) presetRosters(L);   // 直接開打：照名單分隊開季
  else startDraft(L, 'main');
  return L;
}
/* 夢幻聯盟開季名單：LG.rosters 有就照名單；沒有就把球員依能力 S 型平均分給各隊（捕手、先發投手先分，確保每隊都有） */
function presetRosters(L) {
  const give = (t, id) => { const T = L.teams[t]; T.roster.push(id); L.own[id] = t; const i = L.free.indexOf(id); if (i >= 0) L.free.splice(i, 1); };
  const TM = LGD && LGD.teams;
  if (TM) TEAM_NAMES.forEach((nm, t) => { if (t < NT && TM[nm]) (LUX ? presetCore(L.pl, TM[nm].filter(id => L.pl[id])) : presetPick(L.pl, TM[nm].filter(id => L.pl[id]), LG.presetPay || Infinity)).forEach(id => give(t, id)); });   // 中職 2026：各隊從自己 45 人裡挑出約 1000 萬的 26 人，其餘變自由球員
  else if (LG.rosters) LG.rosters.forEach((ids, t) => ids.forEach(id => { if (L.pl[id] && L.own[id] == null) give(t, id); }));
  else {
    const by = f => L.free.filter(id => f(L.pl[id])).sort((a, b) => L.pl[b].sc - L.pl[a].sc || (a < b ? -1 : 1));
    let k = 0; const snake = ids => ids.forEach(id => { const r = Math.floor(k / NT), i = k % NT; give(r % 2 ? NT - 1 - i : i, id); k++; });   // S 型順序接續上一段，不會每段都由同一隊先拿
    snake(by(p => p.kind === 'F' && p.pos[0] === 'C'));
    snake(by(p => p.kind === 'F'));
    snake(by(p => p.kind === 'P' && p.role === '先發'));
    snake(by(p => p.kind === 'P'));
  }
  for (let t = 0; t < NT; t++) { autoLineup(L, t); autoRotation(L, t); }
  L.started = true; startSeason(L);
  addNews(L, `${LG.title || '聯盟'}開打！${NT} 隊照開季名單直接上場，月薪上限 ${curCap(L)} 萬`, 'half');
}
/* 從一隊的球員裡挑出開季名單（直接開打、快速比賽共用）：野手 nF、投手 nP 人。
   先補必要的人：2 位捕手、每個守位至少一人能守、4 位先發型投手（體能 28 以上）；再依評價由高到低補滿。
   budget：月薪總額目標（挑每個人時都保留足夠的錢補滿剩下的名額，最後會接近但不超過；Infinity＝不管薪水） */
function presetPick(pl, ids, budget, nF = 15, nP = 11) {
  const by = k => ids.filter(id => pl[id].kind === k).sort((a, b) => pl[b].sc - pl[a].sc || (a < b ? -1 : 1));
  const F = by('F'), P = by('P'), pick = []; let pay = 0;
  const left = () => ({ F: nF - pick.filter(id => pl[id].kind === 'F').length, P: nP - pick.filter(id => pl[id].kind === 'P').length });
  const cheap = (k, n, skip) => (k === 'F' ? F : P).filter(id => !pick.includes(id) && id !== skip).map(id => pl[id].sal).sort((a, b) => a - b).slice(0, Math.max(0, n)).reduce((a, b) => a + b, 0);
  const fits = id => { const l = left(), k = pl[id].kind; if (l[k] <= 0) return false;
    const rest = cheap('F', l.F - (k === 'F' ? 1 : 0), id) + cheap('P', l.P - (k === 'P' ? 1 : 0), id);
    return pay + pl[id].sal + rest <= budget; };
  const add = id => { pick.push(id); pay += pl[id].sal; };
  const tryAdd = list => { for (const id of list) if (!pick.includes(id) && fits(id)) { add(id); return true; } for (const id of list) if (!pick.includes(id) && left()[pl[id].kind] > 0) { add(id); return true; } return false; };   // 錢不夠也要補必要的人（挑最好的付得起的，沒有就挑最好的）
  for (let i = 0; i < 2; i++) tryAdd(F.filter(id => pl[id].pos.includes('C')).sort((a, b) => (pl[b].pos[0] === 'C') - (pl[a].pos[0] === 'C')));
  for (const pos of ['SS', '2B', 'CF', '3B', 'RF', 'LF', '1B']) if (!pick.some(id => pl[id].kind === 'F' && pl[id].pos.includes(pos))) tryAdd(F.filter(id => pl[id].pos.includes(pos)));
  for (let i = 0; i < 4; i++) tryAdd(P.filter(id => pl[id].role === '先發').sort((a, b) => (pl[b].ssta || pl[b].mx || 0) - (pl[a].ssta || pl[a].mx || 0) || pl[b].sc - pl[a].sc));   // 4 位先發（Excel 的先發定位，體力高的優先）
  for (const id of F.concat(P).sort((a, b) => pl[b].sc - pl[a].sc)) if (!pick.includes(id) && fits(id)) add(id);
  for (const k of ['F', 'P']) while (left()[k] > 0) { const c = (k === 'F' ? F : P).filter(id => !pick.includes(id)).sort((a, b) => pl[a].sal - pl[b].sal)[0]; if (!c) break; add(c); }   // 預算真的不夠：用最便宜的補滿
  return pick;
}
/* 直接開打（豪華稅版）：留住主力，板凳用最便宜的人補，薪資能壓多少壓多少；壓不到稅線也沒關係，開季後繳豪華稅
   主力＝最佳先發九人（含指定打擊）＋備用捕手、4 位先發投手（Excel 先發定位評價最高）、3 位最好的後援，再加上其他 3 星以上的明星。其餘名額由便宜的補（同價看評價） */
function presetCore(pl, ids, nF = 14, nP = 12) {
  const F = ids.filter(id => pl[id].kind === 'F'), P = ids.filter(id => pl[id].kind === 'P'), by = (a, b) => pl[b].sc - pl[a].sc;
  const keep = new Set(Object.values(pickLineup(pl, ids).field).filter(Boolean));
  if (![...keep].some(id => pl[id].pos[0] === 'C' || pl[id].pos.includes('C')) || [...keep].filter(id => pl[id].pos.includes('C')).length < 2) {   // 備用捕手：最便宜的捕手
    const c = F.filter(id => !keep.has(id) && pl[id].pos.includes('C')).sort((a, b) => pl[a].sal - pl[b].sal || by(a, b))[0]; if (c) keep.add(c); }
  P.filter(id => pl[id].role === '先發').sort(by).slice(0, 4).forEach(id => keep.add(id));
  P.filter(id => !keep.has(id)).sort(by).slice(0, 3).forEach(id => keep.add(id));
  for (const k of ['F', 'P']) (k === 'F' ? F : P).filter(id => !keep.has(id) && (pl[id].st || 0) >= 3).sort(by).slice(0, Math.max(0, (k === 'F' ? nF : nP) - (k === 'F' ? F : P).filter(id => keep.has(id)).length)).forEach(id => keep.add(id));   // 3 星以上的明星也留著（名額內）
  const fill = (list, n) => list.filter(id => !keep.has(id)).sort((a, b) => pl[a].sal - pl[b].sal || by(a, b)).slice(0, Math.max(0, n)).forEach(id => keep.add(id));
  fill(F, nF - F.filter(id => keep.has(id)).length); fill(P, nP - P.filter(id => keep.has(id)).length);
  return [...keep];
}
/* 快速比賽：依評價排先發九人、打序、先發投手（不管名單限制） */
function pickLineup(pl, ids) {
  const bats = ids.filter(id => pl[id].kind === 'F'), field = {}, used = new Set();
  const val = (id, pos) => { const p = pl[id], [lo, hi] = E.fieldRange(p, pos); return batVal(p, false) + (hi - lo) * 0.45 - (p.pos.includes(pos) ? 0 : 40); };
  for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B']) {
    let c = bats.filter(id => !used.has(id) && (pos !== 'C' || pl[id].pos.includes('C'))); if (!c.length) c = bats.filter(id => !used.has(id));
    c.sort((a, b) => val(b, pos) - val(a, pos)); if (c[0]) { field[pos] = c[0]; used.add(c[0]); }
  }
  field.DH = bats.filter(id => !used.has(id)).sort((a, b) => batVal(pl[b], false) - batVal(pl[a], false))[0];
  const ps = ids.filter(id => pl[id].kind === 'P'), sp = ps.filter(id => pl[id].sta >= 5).sort((a, b) => pl[b].sc - pl[a].sc)[0] || ps[0];
  // 打序：跟引擎的規則一樣（打擊價值排序，前五名裡速度＋技巧最好的當第一棒），跑速先換回舊刻度
  const st = E.SLOTS.map(k => field[k]).sort((a, b) => batVal(pl[b], false) - batVal(pl[a], false));
  const lead = st.slice(0, 5).sort((a, b) => (pl[b].sp / GS.sp + pl[b].sk) - (pl[a].sp / GS.sp + pl[a].sk))[0], rest = st.filter(x => x !== lead);
  return { field, order: [lead, rest[1], rest[0], rest[2], rest[3], rest[4], rest[5], rest[6], rest[7]], sp };
}
/* 快速比賽用的球員（預設中職 2026 新球員庫）：依那個球員庫自己的刻度算好評價、星級的副本。
   回傳 { pl, spk }：spk 是跑速刻度，開比賽時交給引擎 */
let QP = null;
function poolPlayers(D) {
  D = D || root.YQ_CP26; if (!D) return { pl: {}, spk: 1 };
  E.centerPool(D.pitchers);
  if (QP && QP.D === D) return QP;
  const sc = calcScale(D), keepGS = Object.assign({}, GS), keepSCN = { F: SCN.F, P: SCN.P };
  Object.assign(GS, sc.GS); SCN.F = sc.SCN.F; SCN.P = sc.SCN.P;
  const pl = {};
  for (const f of D.fielders) { const q = Object.assign({ kind: 'F' }, JSON.parse(JSON.stringify(f))); q.sc = fScore(q); q.st = starOf(q, q.sc); pl[q.id] = q; }
  for (const p of D.pitchers) { const q = Object.assign({ kind: 'P' }, JSON.parse(JSON.stringify(p))); q.sc = pScore(q); q.st = starOf(q, q.sc); pl[q.id] = q; }
  const lu = {}; for (const nm in D.teams || {}) { const ids = presetPick(pl, D.teams[nm], Infinity); lu[nm] = { ids, lu: pickLineup(pl, ids) }; }
  Object.assign(GS, keepGS); SCN.F = keepSCN.F; SCN.P = keepSCN.P;
  return (QP = { D, pl, spk: sc.GS.sp, teams: lu });
}
/* 把聯盟裡的球員數值寫進比賽引擎的球員表（同一個物件，介面也看得到） */
function apply(L) {
  useScale(L);
  const PL = E.PLmap();
  for (const id in L.pl) {
    { const p0 = L.pl[id]; if (p0.kind === 'F' && p0.er == null) p0.er = E.erOf(p0); }   // 失誤值寫進聯盟資料（舊存檔第一次讀取時補上，之後訓練、老化都改這個值）
    const q = PL[id] = Object.assign(PL[id] || {}, L.pl[id]); delete q.fsta;
    const f = L.form && L.form[id]; if (f && f.lv !== 3) formFx(q, f.lv - 3);   // 球員狀況只加在比賽用的數值上（球員頁面看的是原始數值）
    if (q.kind === 'F') ftgFx(q, ftgLv(L, id));   // 野手疲勞（季賽）
  }
}
/* ---------- 球員狀況（手感，只在季賽）：1 低潮 … 3 普通 … 5 火燙 ----------
   開季都在第 3 級、方向朝第 5 級；每場比賽後全隊各判定一次：
   第 2–4 級：50% 不變、30% 沿方向前進一級、20% 掉頭（這場先不動）；往下走的球員這場沒上場，掉頭機率提高到 40%
   第 1、5 級：方向自動朝中間，30% 不變、70% 往中間移一級 */
const FORM_N = ['', '低潮', '手感差', '普通', '手感好', '手感火燙'], FORM_I = ['', '🥶', '😟', '😐', '😊', '🔥'];
const formOf = (L, id) => (L.form && L.form[id]) || { lv: 3, dir: 1 };
/* ---------- 野手疲勞（2026/12/22，只在季賽；PVP／12 強／WBC 不用） ----------
   每場比賽後：先發 +1（先發捕手 +1.5）、替補上場 0、沒上場 −4（最少 0）。
   疲勞 6／9／12 以上：技巧、力量 −1／−2／−3，跑速 0／−1／−2；每場受傷機會 1%／3%／6%；疲勞 9 以上撲接、盜壘、本壘攻防受傷機會 ×1.5 */
const FTG_ST = 1, FTG_C = 1.5, FTG_SUB = 0, FTG_RST = 4, FTG_AUTO = 6;   // 2026/12/22 加重版：主力約每 4～5 場休 1 場
const FTG_LV = [6, 9, 12], FTG_PEN = [[0, 0], [1, 0], [2, 1], [3, 2]], FTG_INJ = [0, 0.01, 0.03, 0.06];
const ftgOn = L => !!L && L.human !== -1 && !L.pvpT;
const ftgOf = (L, id) => (ftgOn(L) && L.ftg && L.ftg[id]) || 0;
const ftgLv = (L, id) => { const f = ftgOf(L, id); return f >= FTG_LV[2] ? 3 : f >= FTG_LV[1] ? 2 : f >= FTG_LV[0] ? 1 : 0; };
function ftgFx(q, lv) { if (!lv || q.kind !== 'F') return; const [a, b] = FTG_PEN[lv]; q.sk = Math.max(0, q.sk - a); q.pw = Math.max(0, q.pw - a); q.sp = Math.max(0, q.sp - b); }
function formFx(q, d) {   // d = 等級 − 3（−2…+2）
  if (q.kind === 'F') {
    q.sk = Math.max(0, q.sk + 3 * d); q.pw = Math.max(0, q.pw + 2 * d); q.ar = Math.max(0, q.ar + d); q.sp = Math.max(0, q.sp + d);
    q.lo = Math.max(1, q.lo - d); q.hi = Math.min(99, q.hi + d);
    if (d) q.er = Math.max(1, Math.min(6, E.erOf(q) - Math.sign(d)));   // 失誤：手感好 −1、手感差 +1
  } else {
    q.ctl = Math.max(0, q.ctl + 3 * d); q.vel = Math.max(0, q.vel + 2 * d); q.fsta = d;
    const tb = q.tb, sz = {}; for (const z of TB_ORDER) sz[z] = tb[z][1] - tb[z][0] + 1;
    const k = Math.max(1 - sz.K, Math.min(d, sz.BB - 1)); sz.K += k; sz.BB -= k;   // 三振區增減的格數用四壞區補
    let at = 1; const nt = {}; for (const z of TB_ORDER) { nt[z] = [at, at + sz[z] - 1]; at += sz[z]; } q.tb = nt;
  }
}
function formStep(L, id, rested) {
  const f = Object.assign({}, formOf(L, id)), r = rnd(L);
  if (rested && ftgOn(L) && L.pl[id] && L.pl[id].kind === 'F' && f.lv <= 3) {   // 2026/12/22 季賽野手輪休：低潮／手感差 50% 回升一級，普通 25% 變手感好
    if (r < (f.lv <= 2 ? 0.5 : 0.25)) { f.lv++; f.dir = 1; (L.form = L.form || {})[id] = f; return; }
  }
  if (f.lv === 1 || f.lv === 5) { f.dir = f.lv === 1 ? 1 : -1; if (r < 0.7) f.lv += f.dir; }
  else { const flip = rested && f.dir < 0 ? 0.4 : 0.2; if (r < flip) f.dir = -f.dir; else if (r < flip + 0.3) f.lv += f.dir; }
  (L.form = L.form || {})[id] = f;
}
function formGame(L, s) {   // 一場比賽結束：兩隊全隊判定，沒上場的人算休息
  s.season.teams.forEach((t, i) => {
    const played = new Set(Object.keys(s.box.bat[i] || {}).concat(Object.keys(s.box.pit[i] || {})).map(String));
    for (const id of L.teams[t].roster) formStep(L, id, !played.has(String(id)));
    if (ftgOn(L)) {   // 野手疲勞
      const F = L.ftg = L.ftg || {}, nine = (s.season.nine || [])[i] || [], c = nine[E.SLOTS.indexOf('C')];
      for (const id of L.teams[t].roster) { if (L.pl[id].kind !== 'F') continue;
        const v = (F[id] || 0) + (id === c ? FTG_C : nine.includes(id) ? FTG_ST : played.has(String(id)) ? FTG_SUB : -FTG_RST);
        if (v > 0) F[id] = Math.round(v * 2) / 2; else delete F[id]; }
    }
  });
  apply(L);
}
const P = (L, id) => L.pl[id];
const payroll = (L, t) => L.teams[t].roster.reduce((a, id) => a + L.sal[id], 0);
const cntK = (L, t, k) => L.teams[t].roster.filter(id => L.pl[id].kind === k).length;
const hasC = (L, t) => L.teams[t].roster.some(id => L.pl[id].kind === 'F' && L.pl[id].pos.includes('C'));

/* ---------- 選秀（S 型），開季與季末新秀 ---------- */
function startDraft(L, kind) {
  let ord;
  if (kind === 'main') ord = shuffle(L, TIDX());
  else ord = standingsOrder(L, kind === 'mid' ? 'h1' : 'year').slice().reverse();     // 新秀：戰績最差先選（季中看上半季）
  const pool = kind === 'main' ? L.free.slice() : makeRookies(L, kind);
  L.draft = { kind, ord, k: 0, pool, done: Array(NT).fill(false), log: [], rounds: kind === 'main' ? 99 : 3, picks: Array(NT).fill(0) };
  if (kind === 'mid') { L.midDraft = L.year; addNews(L, `季中新秀選秀開始！上半季戰績最差的${L.teams[ord[0]].name}先選`, 'half'); }
  L.phase = 'draft';
  advanceDraft(L, true);
}
function draftTeam(d) { const n = NT, r = Math.floor(d.k / n), i = d.k % n; return d.kind === 'main' && r % 2 ? d.ord[n - 1 - i] : d.ord[i]; }   // 開季 S 型；新秀每輪都由最差的先選
function minCost(L, t, extraF, extraP, without) {   // 補到最低人數最少要多少錢
  const needF = Math.max(0, MINF - cntK(L, t, 'F') - extraF), needP = Math.max(0, MINP - cntK(L, t, 'P') - extraP);
  const cheap = k => L.free.filter(id => id !== without && L.pl[id].kind === k).map(id => L.sal[id]).sort((a, b) => a - b);
  const a = cheap('F').slice(0, needF), b = cheap('P').slice(0, needP);
  return a.reduce((x, y) => x + y, 0) + b.reduce((x, y) => x + y, 0);
}
function canSign(L, t, id) {
  const p = L.pl[id]; if (!p || !L.free.includes(id)) return false;
  if (rosFull(L, t, p.kind)) return false;
  { const f = cntK(L, t, 'F') + (p.kind === 'F' ? 1 : 0), q = cntK(L, t, 'P') + (p.kind === 'P' ? 1 : 0);   // 簽了之後剩下的名額要夠補滿最低人數
    if (MAXT - (f + q) < Math.max(0, MINF - f) + Math.max(0, MINP - q)) return false; }
  if (p.fr && foreignCnt(L, t) >= FOREIGN_MAX) return false;   // 洋將上限
  if (cashBlock(L, t)) return false;
  const left = capFor(L, t) - payroll(L, t) - L.sal[id];
  if (left < 0) return false;
  if (L.phase === 'draft' && L.draft.kind === 'main') return left >= minCost(L, t, p.kind === 'F' ? 1 : 0, p.kind === 'P' ? 1 : 0, id);
  return true;
}
function validDraft(L, t, id) { return L.draft.pool.includes(id) && canSign(L, t, id); }
function advanceDraft(L, initial) {
  const d = L.draft;
  for (let t = 0; t < NT; t++) {
    if (d.done[t]) continue;
    if (d.picks[t] >= d.rounds || !d.pool.length) { d.done[t] = true; continue; }
    // 新秀選秀：玩家名單滿了可以先釋出再選，所以不自動結束；電腦則看能不能換掉最弱的人
    if (d.kind !== 'main' && (t === L.human || rookieSwap(L, t))) continue;
    if (!d.pool.some(id => validDraft(L, t, id))) d.done[t] = true;
  }
  if (d.done.every(Boolean)) return finishDraft(L);
  if (!initial) d.k++;
  for (let i = 0; i < 12; i++) { const t = draftTeam(d); if (!d.done[t]) { d.turn = t; return; } d.k++; }
  d.turn = d.ord.find(t => !d.done[t]);
}
function sign(L, t, id) {
  L.free.splice(L.free.indexOf(id), 1); L.teams[t].roster.push(id); L.own[id] = t;
  const p = L.pl[id];
  if (p.kind === 'P') L.sta[id] = L.sta[id] == null ? p.mx : L.sta[id];
  if (!L.teams[t].train[id]) L.teams[t].train[id] = p.kind === 'F' ? bestTrain(p) : 'ctl';
}
function draftPick(L, t, id) {
  const d = L.draft;
  if (L.phase !== 'draft' || d.turn !== t || !validDraft(L, t, id)) return false;
  sign(L, t, id); d.pool.splice(d.pool.indexOf(id), 1); d.picks[t]++;
  d.log.push({ t, id, k: d.k });
  advanceDraft(L);
  return true;
}
function draftPass(L, t) {
  const d = L.draft; if (L.phase !== 'draft' || d.turn !== t) return false;
  if (d.kind === 'main' && (cntK(L, t, 'F') < MINF || cntK(L, t, 'P') < MINP || !hasC(L, t))) return false;
  d.done[t] = true; advanceDraft(L); return true;
}
/* 電腦選人：照位置需求與預算，挑「能力/薪水」划算的人 */
function cpuDraftChoice(L, t) {
  const d = L.draft, T = L.teams[t];
  const ids = d.pool.filter(id => validDraft(L, t, id));
  if (!ids.length) return null;
  const nf = cntK(L, t, 'F'), np = cntK(L, t, 'P');
  const slots = Math.max(0, TGTF - nf) + Math.max(0, TGTP - np), budget = capFor(L, t) - payroll(L, t), smart = smartT(L, t);
  const per = budget / Math.max(1, slots);
  const posCnt = p => T.roster.filter(id => L.pl[id].kind === 'F' && L.pl[id].pos.includes(p)).length;
  let best = null, bv = -1e9;
  for (const id of ids) {
    const p = L.pl[id], sal = L.sal[id];
    // 困難以上：照這個遊戲實際的得分效果估值（力量的價值約是技巧的 1.75 倍，跑速對打擊幾乎沒幫助）
    const base = smart && p.kind === 'F' ? p.sc + 0.8 * p.pw - 0.4 * p.sk - 0.3 * p.sp : p.sc;
    let v = base - Math.max(0, sal - per * 1.6) * 1.2 + rnd(L) * (smart ? 3 : 8);
    if (p.kind === 'F') {
      if (nf >= TGTF - 1 && !hasC(L, t) && !p.pos.includes('C')) v -= 200;
      if (nf >= TGTF) v -= 60;   // 野手夠了
      if (!hasC(L, t) && p.pos.includes('C')) v += 15;
      const need = p.pos.reduce((m, q) => Math.min(m, posCnt(q)), 9); if (need === 0) v += smart ? 16 : 10;
      if (np < MINP && nf >= 13) v -= 50;
    } else {
      const sps = T.roster.filter(id => L.pl[id].kind === 'P' && spOK(L, id)).length, rps = np - sps;
      if (spOK(L, p.id)) v += sps < 5 ? 25 - sps * 3 : -10;
      else v += sps < 4 && TGTP - np <= 5 - sps ? -80 : rps >= 6 ? -15 : 0;
      if (np >= TGTP) v -= 60;   // 投手夠了
      if (nf < MINF && np >= 9) v -= 50;
    }
    if (d.kind === 'rookie' && sal > per * 3) v -= 30;
    if (d.kind !== 'main') v += potVal(L, t, p);   // 潛力：普通難度看範圍猜，困難以上知道真實等級
    if (v > bv) { bv = v; best = id; }
  }
  return best;
}
function cpuDraftStep(L) {
  const d = L.draft, t = d.turn;
  if (d.kind !== 'main' && !d.pool.some(id => validDraft(L, t, id)) && rookieSwap(L, t, true)) fixRoster(L, t);
  const id = cpuDraftChoice(L, t);
  if (!id || (d.kind === 'main' && ((cntK(L, t, 'F') >= TGTF && cntK(L, t, 'P') >= TGTP) || (cntK(L, t, 'F') >= MINF + 3 && cntK(L, t, 'P') >= MINP + 2 && capFor(L, t) - payroll(L, t) < 20 && rnd(L) < 0.5)))) {
    if (!draftPass(L, t)) { if (id) draftPick(L, t, id); else { d.done[t] = true; advanceDraft(L); } }
  } else draftPick(L, t, id);
}
function finishDraft(L) {
  const kind = L.draft.kind;
  L.draft.finished = true;
  if (kind !== 'main') {   // 沒被選的新秀直接刪除
    for (const id of L.draft.pool) { const i = L.free.indexOf(id); if (i >= 0) L.free.splice(i, 1); delete L.pl[id]; delete L.sal[id]; delete L.sta[id]; }
    const n = L.draft.log.length; addNews(L, `${kind === 'mid' ? '季中' : '季末'}新秀選秀結束，共 ${n} 位新秀加入，其餘新秀未被選中`);
  }
  for (let t = 0; t < NT; t++) { if (kind === 'mid' && t === L.human) fixRoster(L, t); else { autoLineup(L, t); autoRotation(L, t); } }
  if (kind === 'main') startSeason(L);
  else if (kind === 'mid') L.phase = 'regular';
  else { L.phase = 'offseason'; L.off.step = 'ready'; }
}
/* 電腦名單滿了：新秀比自己最弱的人好（含潛力），就先釋出最弱的 */
function rookieBest(L, t, kind) { return L.draft.pool.filter(id => L.pl[id].kind === kind && L.sal[id] <= capFor(L, t) - payroll(L, t)).sort((a, b) => L.pl[b].sc + potVal(L, t, L.pl[b]) - L.pl[a].sc - potVal(L, t, L.pl[a]))[0]; }
function rookieSwap(L, t, doIt) {
  for (const k of ['F', 'P']) {
    if (cntK(L, t, k) < (k === 'F' ? TGTF : TGTP)) continue;
    const r = rookieBest(L, t, k); if (!r) continue;
    const worst = L.teams[t].roster.filter(id => L.pl[id].kind === k && !(k === 'F' && L.pl[id].pos.includes('C') && L.teams[t].roster.filter(x => L.pl[x].pos && L.pl[x].pos.includes('C')).length <= 1)).sort((a, b) => L.pl[a].sc - L.pl[b].sc)[0];
    if (worst && L.pl[r].sc + 8 + potVal(L, t, L.pl[r]) > L.pl[worst].sc && L.sal[r] <= capFor(L, t) - payroll(L, t) + L.sal[worst]) { if (doIt) release(L, t, worst); return true; }
  }
  return false;
}

/* ---------- 陣容 ---------- */
function bestTrain(p) { const o = { sk: p.sk, pw: p.pw }; return o.sk >= o.pw ? 'sk' : 'pw'; }
function batVal(p, smart) { const sp = p.sp / GS.sp; return smart ? p.sk + p.pw * 1.75 + sp * 0.1 : p.sk * 1.2 + p.pw + sp * 0.3; }   // 跑速先換回舊刻度
function autoLineup(L, t) {
  const T = L.teams[t], bats = T.roster.filter(id => L.pl[id].kind === 'F'), sm = smartT(L, t);
  const field = {}, used = new Set();
  const PP = id => sm && L.form ? (E.PLmap()[id] || L.pl[id]) : L.pl[id];   // 困難以上：電腦排打線會參考球員狀況
  const val = (id, pos) => { const p = PP(id), [lo, hi] = E.fieldRange(p, pos); return batVal(p, sm) + (hi - lo) * 0.45 - (p.pos.includes(pos) ? 0 : offPen(L, t)); };
  for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B']) {
    let c = bats.filter(id => !used.has(id) && (pos !== 'C' || L.pl[id].pos.includes('C')));
    if (!c.length) c = bats.filter(id => !used.has(id));
    c.sort((a, b) => val(b, pos) - val(a, pos));
    if (c[0]) { field[pos] = c[0]; used.add(c[0]); }
  }
  const rest = bats.filter(id => !used.has(id)).sort((a, b) => batVal(PP(b), sm) - batVal(PP(a), sm));
  field.DH = rest[0];
  T.lu = { field, order: E.battingOrder(E.SLOTS.map(k => field[k]).filter(Boolean)) };
}
function autoRotation(L, t) {
  const T = L.teams[t], ps = T.roster.filter(id => L.pl[id].kind === 'P');
  const sp = id => L.pl[id].role === '先發' || spOK(L, id, 6);
  ps.sort((a, b) => sp(b) - sp(a) || L.pl[b].sc - L.pl[a].sc);
  T.rot = ps.slice(0, LG.rot || 4);   // 中職：先發休 3 天就能回到 30，四人輪值；MLB 版一週 5 場，五人輪值
  T.rotI = 0;
}
function lineupOK(L, t) {
  const T = L.teams[t]; if (!T.lu) return false;
  const ids = E.SLOTS.map(k => T.lu.field[k]);
  return ids.every(id => id && T.roster.includes(id)) && new Set(ids).size === 9 && T.lu.order.length === 9 && T.lu.order.every(id => ids.includes(id));
}
function fixRoster(L, t) {   // 名單變動後，打序、輪值裡不在隊上的人自動補位
  const T = L.teams[t];
  if (!lineupOK(L, t)) autoLineup(L, t);
  T.rot = T.rot.filter(id => T.roster.includes(id));
  if (T.rot.length < 3) autoRotation(L, t);
  for (const id in T.train) if (!T.roster.includes(id)) delete T.train[id];
}
function release(L, t, id) {
  const T = L.teams[t]; if (!T.roster.includes(id)) return false;
  T.roster.splice(T.roster.indexOf(id), 1); delete L.own[id]; L.free.push(id);
  (L.relWeek = L.relWeek || {})[id] = weekOf(L.day);
  fixRoster(L, t); return true;
}
/* 每天最多補進一筆（簽自由球員、簽洋將、交易換來球員擇一） */
const acqKey = L => `${L.year}-${L.phase}-${L.day}`;
const ACQ_PH = ['regular', 'playoff', 'tiebreak'];
function acqOK(L, t) { return !ACQ_PH.includes(L.phase) || L.teams[t].acq !== acqKey(L); }
function acqMark(L, t) { if (ACQ_PH.includes(L.phase)) L.teams[t].acq = acqKey(L); }
const ACQ_MSG = '今天已經補進過球員了（每天限一筆），明天再來';
function signFree(L, t, id) {
  if (!acqOK(L, t)) return false;
  if (L.phase === 'draft' || !canSign(L, t, id)) return false;
  if (L.relWeek && L.relWeek[id] === weekOf(L.day) && L.phase === 'regular') return false;
  sign(L, t, id); fixRoster(L, t); acqMark(L, t); return true;
}
function rosterReady(L, t) { return cntK(L, t, 'F') >= MINF && cntK(L, t, 'P') >= MINP && hasC(L, t) && lineupOK(L, t); }

/* ---------- 賽程：三連戰為單位的循環賽（中職：6 隊，每隊和每個對手 8 組＝120 場） ---------- */
const CYCLES = Math.round(DAYS / LG.series / (NT - 1));   // 每個對手打幾組系列賽
function makeSchedule(L) {
  if (DIVS) return makeScheduleDiv(L);
  const rounds = [];   // 圓桌排法：NT−1 輪，每輪 NT/2 組
  const a = TIDX();
  for (let r = 0; r < NT - 1; r++) {
    const m = []; for (let i = 0; i < NT / 2; i++) m.push([a[i], a[NT - 1 - i]]);
    rounds.push(m); a.splice(1, 0, a.pop());
  }
  // 先排出所有輪次的對戰組合，再決定主客：每組對手主客各半，並盡量讓每隊主、客場交替，不會連續好幾輪都在客場
  const seq = [];
  for (let c = 0; c < CYCLES; c++) for (const i of shuffle(L, rounds.map((_, k) => k))) seq.push(rounds[i]);
  L.sched = orient(L, seq, 0); L.schedV = 2;
}
/* 分區賽程：每輪所有球隊兩兩配對打一組系列賽；同區對手、同聯盟另一區、跨聯盟各打 LG.pc 指定的組數 */
function pairCount(a, b) { if (divOf(a) === divOf(b)) return LG.pc.div; if (lgOf(a) === lgOf(b)) return LG.pc.lg; return LG.pc.il; }
function makeScheduleDiv(L) {
  const R = Math.round(DAYS / LG.series);
  for (let attempt = 0; attempt < 200; attempt++) {
    const left = {}; for (let a = 0; a < NT; a++) for (let b = a + 1; b < NT; b++) left[a + '-' + b] = pairCount(a, b);
    const K = (a, b) => a < b ? a + '-' + b : b + '-' + a, seq = []; let ok = true;
    for (let r = 0; r < R && ok; r++) {
      let m = null;
      for (let tries = 0; tries < 300 && !m; tries++) {   // 隨機找一組完美配對：先排選擇最少的隊，偏好剩餘組數多的對手
        const free = new Set(TIDX()), out = [];
        while (free.size) {
          const ts = [...free], opts = t => ts.filter(o => o !== t && left[K(t, o)] > 0);
          const t = ts.sort((a, b) => opts(a).length - opts(b).length || rnd(L) - 0.5)[0], os = opts(t);
          if (!os.length) break;
          const w = os.map(o => left[K(t, o)] + rnd(L) * 2), o = os[w.indexOf(Math.max(...w))];
          out.push([t, o]); free.delete(t); free.delete(o);
        }
        if (out.length === NT / 2) m = out;
      }
      if (!m) { ok = false; break; }
      for (const [a, b] of m) left[K(a, b)]--;
      seq.push(m);
    }
    if (ok) { L.sched = orient(L, seq, 0); L.schedV = 2; return; }
  }
  throw new Error('schedule');
}
/* 決定主客：前 from 輪照舊，之後的輪次依累計主客與連續客場數重新安排 */
function orient(L, seq, from) {
  const pairH = {}, home = Array(NT).fill(0), streak = Array(NT).fill(0);
  const HHof = (x, y) => Math.ceil((DIVS ? pairCount(x, y) : CYCLES) / 2);   // streak > 0 連續主場、< 0 連續客場
  const key = (x, y) => x < y ? x + '-' + y : y + '-' + x;
  const mark = (h, a2) => { const ph = pairH[key(h, a2)] || (pairH[key(h, a2)] = {}); ph[h] = (ph[h] || 0) + 1; home[h]++;
    streak[h] = streak[h] > 0 ? streak[h] + 1 : 1; streak[a2] = streak[a2] < 0 ? streak[a2] - 1 : -1; };
  return seq.map((r, ri) => r.map(([x, y]) => {
    if (ri < from) { mark(y, x); return [x, y]; }
    const k = key(x, y), ph = pairH[k] || (pairH[k] = {}), hx = ph[x] || 0, hy = ph[y] || 0;
    let h;
    const HH = HHof(x, y);
    if (hx >= HH) h = y; else if (hy >= HH) h = x;
    else h = (streak[x] - streak[y]) || (home[x] - home[y]) ? ((streak[x] - streak[y]) || (home[x] - home[y])) < 0 ? x : y : (rnd(L) < 0.5 ? x : y);
    const a2 = h === x ? y : x;
    mark(h, a2);
    return [a2, h];   // [客, 主]
  }));
}
/* 舊存檔：剩下還沒開打的系列重新安排主客 */
function fixSchedule(L) {
  if (L.schedV === 2 || !L.sched || L.phase !== 'regular') return false;
  L.sched = orient(L, L.sched, Math.ceil(L.day / 3)); L.schedV = 2; return true;
}
const weekOf = day => Math.floor(day / WEEK) + 1;
function monthOf(day) { return LG.m0 + Math.min(LG.months - 1, Math.floor(day / (DAYS / LG.months))); }
function emptyRec() { return Array.from({ length: NT }, () => ({ w: 0, l: 0, rs: 0, ra: 0, h2h: Array(NT).fill(0) })); }
function startSeason(L) {
  L.phase = 'regular'; L.day = 0; makeSchedule(L);
  L.form = {}; apply(L);   // 新球季：每個人的狀況重設回普通、朝火燙方向
  L.teams.forEach(T => { for (const k in (T.sub || {})) T.sub[k].until = 0; }); subTick(L);   // 新球季：還在訂閱的情蒐小組重新開始一期
  L.rec = { h1: emptyRec(), h2: emptyRec(), year: emptyRec() };
  L.stats = {}; L.tstat = {}; L.tstatApx = 0; L.log = []; L.playoff = null; L.champ = {}; L.relWeek = {}; L.inj = {}; L.ftg = {};
  for (const id in L.pl) if (L.pl[id].kind === 'P') L.sta[id] = L.pl[id].mx;
  for (const T of L.teams) { T.rotI = 0; T.earn = 0; T.spent = 0; }
  if (!L.started) { L.started = true; addNews(L, LUX ? `第 ${L.year} 季開打！選秀時的硬預算 ${curCap(L) - DRAFT_ROOM} 萬取消，改成豪華稅：稅線 ${curCap(L)} 萬、硬上限 ${hardCap(L)} 萬` : `第 ${L.year} 季開打！月薪上限從選秀時的 ${curCap(L) - DRAFT_ROOM} 萬放寬到 ${curCap(L)} 萬`); }
  else addNews(L, LUX ? `第 ${L.year} 季開打！豪華稅稅線 ${curCap(L)} 萬、硬上限 ${hardCap(L)} 萬` : `第 ${L.year} 季開打！薪資上限 ${curCap(L)} 萬`);
}
function addNews(L, text, cls) { L.news.unshift({ y: L.year, d: L.day, text, cls: cls || '' }); if (L.news.length > 60) L.news.length = 60; }

/* ---------- 一場比賽 ---------- */
function todaysGames(L) {
  if (L.phase === 'regular') return L.sched[Math.floor(L.day / LG.series)].map(([a, h]) => ({ a, h, kind: 'reg' }));
  if (L.phase === 'playoff') { if (DIVS) return mlbGames(L); const g = playoffGame(L); return g ? [g] : []; }
  if (L.phase === 'tiebreak') return [tiebreakGame(L)];
  return [];
}
const spReady = (L, id) => { const mx = L.pl[id].mx; return SC_NEW ? Math.min(mx - 3, Math.max(20, Math.round(mx * 0.75))) : Math.min(20, mx - 3); };   // 輪值先發要回到多少體力：舊資料 20（或上限 -3）；新球員庫上限的 3/4（體力 45 的王牌投滿要休 3–4 天）
const forcedSP = (L, T) => T.todaySP && T.roster.includes(T.todaySP) && L.pl[T.todaySP] && L.pl[T.todaySP].kind === 'P' && !injured(L, T.todaySP) ? T.todaySP : null;   // 玩家指定的今天先發（不管輪值、體力）
function nextStarter(L, t) {
  const T = L.teams[t], n = T.rot.length; if (forcedSP(L, T)) return T.todaySP;
  for (let i = 0; i < n; i++) { const id = T.rot[(T.rotI + i) % n]; if (L.sta[id] >= spReady(L, id)) return id; }
  return T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sta[b] - L.sta[a])[0];
}
function pickStarter(L, t) {
  const T = L.teams[t]; const n = T.rot.length; if (forcedSP(L, T)) return T.todaySP;
  for (let i = 0; i < n; i++) {
    const id = T.rot[(T.rotI + i) % n];
    if (!injured(L, id) && !offP(L, id) && consDays(L, id) < CONS_MAX && L.sta[id] >= spReady(L, id)) { T.rotI = (T.rotI + i) % n; return id; }
  }
  let all = T.roster.filter(id => L.pl[id].kind === 'P' && !injured(L, id) && !offP(L, id) && consDays(L, id) < CONS_MAX).sort((a, b) => L.sta[b] - L.sta[a]);
  if (!all.length) all = T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sta[b] - L.sta[a]);
  return all[0];
}
/* 建立一場比賽（引擎狀態）。slot0＝客隊（先攻），slot1＝主隊 */
function smartTac(L, t) {   // 依球隊特性選戰術（模擬測過：早換投、保守跑壘、少撲接最穩）
  const ids = L.teams[t].roster.filter(id => L.pl[id].kind === 'F'), avg = k => ids.reduce((a, id) => a + L.pl[id][k], 0) / Math.max(1, ids.length);
  return { pc: 1, rn: -1, dv: -1, st: avg('sp') >= 45 ? 1 : 0, bt: avg('pw') >= 30 ? 1 : 0, gr: 0 };
}
function buildGame(L, g, humanSlots) {
  staFix(L);
  const teams = [g.a, g.h];
  for (const t of teams) fixRoster(L, t);
  const s = E.newGame({ mode: 'cpu', names: teams.map(t => L.teams[t].name), seed: (rnd(L) * 2 ** 31) | 0, spk: GS.sp });
  s.intel = teams.map(t => { const f = L.teams[t].fac || {}; return { p: !!f.ip, b: !!f.ib }; });   // 情蒐小組
  s.season = { gm: gmOf(L), day: L.day, kind: g.kind, noGhost: g.kind === 'po' && !!LG.poNoGhost, teams, year: L.year, sta: {}, cheer: teams.map(t => !NO_CHEER && !!L.teams[t].cheer), seat: teams.map(t => !!(L.teams[t].fac && L.teams[t].fac.seat)) };   // 啦啦隊：開賽前決定
  s.human = humanSlots || [false, false];
  s.season.hell = teams.map((t, i) => !s.human[i] && hellAI(L, t, 'tac')); if (L.aiOff) s.season.hOff = L.aiOff;   // 地獄電腦：關鍵打席的戰術
  s.tac = teams.map(t => L.teams[t].tacFix ? (L.teams[t].tac || null) : smartT(L, t) ? smartTac(L, t) : (L.teams[t].tac || null));   // PVP：玩家選「照我的戰術」時，電腦代管也照玩家設定   // 模擬戰術；困難以上的電腦用最佳化的戰術
  const PL = E.PLmap(), sps = teams.map(t => pickStarter(L, t));
  teams.forEach((t, i) => {
    const T = L.teams[t], sp = sps[i];
    const lu = (hellAI(L, t, 'lu') && !s.human[i] && !T.luFix && hellLineup(L, t, sps[1 - i], L.teams[teams[1 - i]])) || gameLineup(L, t), nine = E.SLOTS.map(k => lu.field[k]);
    const ps = T.roster.filter(id => L.pl[id].kind === 'P' && id !== sp && !injured(L, id) && !offP(L, id) && consDays(L, id) < CONS_MAX);   // 連投 3 天的人今天休息
    (s.season.nine || (s.season.nine = []))[i] = nine;
    let pen = ps.filter(id => !T.rot.includes(id) && L.sta[id] >= 2 * staCost(L, t, id, false));
    if (!pen.length) pen = ps.filter(id => !T.rot.includes(id) && L.sta[id] >= staCost(L, t, id, false));
    const nextSP = T.rot.includes(sp) ? T.rot[(T.rot.indexOf(sp) + 1) % Math.max(1, T.rot.length)] : T.rot[T.rotI % Math.max(1, T.rot.length)];   // 明天輪到誰（臨時先發不在輪值裡，輪值照原本順序）
    const spPen = T.grpFix && !s.human[i] ? [] : ps.filter(id => T.rot.includes(id) && id !== nextSP && L.sta[id] >= L.pl[id].mx - 2 && (L.rest[id] == null || L.rest[id] >= 2));   // 輪值投手也能後援（體力要接近全滿、不是下一場先發）
    pen = pen.concat(spPen); (s.season.spPen = s.season.spPen || []).push(...spPen);
    if (s.human[i] || L.fullPen) {   // 玩家的球隊（WBC 雙方）：牛棚不設限，健康、體力還有剩的投手都能叫上來（輪值先發、體力沒滿的也可以），自己判斷
      const extra = ps.filter(id => !pen.includes(id) && L.sta[id] > 0);
      pen = pen.concat(extra); s.season.spPen.push(...extra.filter(id => T.rot.includes(id)));   // 自動換投（受傷等）時輪值投手還是最後才用
    }
    s.teams[i] = { money: 0, order: lu.order.slice(), field: Object.assign({}, lu.field), bench: T.roster.filter(id => L.pl[id].kind === 'F' && !nine.includes(id) && !injured(L, id)),
      pen, usedP: [sp], pitcher: sp, bf: 0, li: 0, removed: [], picks: [] };
    for (const id of lu.order.concat(sp)) if (injured(L, id)) E.markHurt(s, id);   // 沒有健康的人可換：帶傷先發
    const cost = s.season.cost = s.season.cost || {};
    const sta0 = s.season.sta0 = s.season.sta0 || {};   // 原始體力點數（畫面上顯示用；比賽內部仍用「能面對幾人」計算）
    cost[sp] = staCost(L, t, sp, true); s.season.sta[sp] = Math.floor(L.sta[sp] / cost[sp]); sta0[sp] = L.sta[sp];
    for (const id of pen) { cost[id] = staCost(L, t, id, false); s.season.sta[id] = Math.floor(L.sta[id] / cost[id]); sta0[id] = L.sta[id]; }
    if (ftgOn(L)) { const fx = s.season.ftgX = s.season.ftgX || {}; for (const id of T.roster) if (ftgOf(L, id) >= FTG_LV[1]) fx[id] = 1.5; }   // 疲勞 9 以上：撲接、盜壘、本壘攻防受傷 ×1.5
    const c3 = s.season.c3 = s.season.c3 || {};   // 連續第 3 天上場：每位打者多扣 2 點、控球球威 −2（engine.js staUse／fatigue）
    for (const id of [sp].concat(pen)) if (consDays(L, id) === CONS_MAX - 1) c3[id] = 1;
  });
  applyGameSta(s);
  s.ready = [false, false]; s.phase = 'lineup';
  E.lineupReady(s, 0); E.lineupReady(s, 1);
  return s;
}
/* 受傷：休息中的球員不能上場，先發九人裡受傷的由板凳最適合的人暫代（不改玩家排好的打序） */
function injured(L, id) { return !!(L.inj && L.inj[id] > 0); }
function offP(L, id) { return !!(L.off && L.off[id]); }   // WBC：用球數（人次）規定還在休息、今天不能上場的投手
const STREAK_MAX = 10, REST_AT = 8;   // 野手連續先發超過 10 場就有機會累到受傷；自動輪休從 8 場開始
function autoRest(L, t) { const T = L.teams[t]; return t !== L.human || !T.tac || T.tac.rest !== -1; }   // 自動輪休：電腦一定開；玩家預設開
/* ---------- 地獄電腦：每場依對手先發排名單 ----------
   打席期望值（得分價值）：照比賽規則把兩顆骰子 100×100 種結果全算出來——第一顆骰 r1−控球+技巧 落在投手結果表哪一區（三振、四壞、各守位），
   第二顆骰 r2−球威+力量 跟那個守位守備員的範圍比（範圍內出局、低於範圍一壘安打、高於範圍長打、100 以上全壘打），再乘上每種結果的得分價值 */
const paEV = (b, p, rng) => E.paEV(b, p, rng);
const formed = (L, id) => { const p = L.pl[id], f = L.form && L.form[id], fl = p.kind === 'F' ? ftgLv(L, id) : 0; if ((!f || f.lv === 3) && !fl) return p; const q = Object.assign({}, p, { tb: p.tb }); if (f && f.lv !== 3) formFx(q, f.lv - 3); ftgFx(q, fl); return q; };   // 套上今天的手感、疲勞   // 套上今天的手感
const POS_SHARE = { C: 0.04, '1B': 0.09, '2B': 0.11, '3B': 0.09, SS: 0.11, LF: 0.12, CF: 0.13, RF: 0.12 };   // 大約多少比例的打席會打到這個守位
function hellLineup(L, t, oppSP, oppT) {
  const T = L.teams[t], bats = T.roster.filter(id => L.pl[id].kind === 'F' && !injured(L, id));
  const P = formed(L, oppSP), OF = oppT.lu ? oppT.lu.field : {};
  const rng = {}; for (const pos of E.POS) { const f = OF[pos] && L.pl[OF[pos]]; rng[pos] = f ? E.fieldRange(f, pos) : [10, 60]; }
  const ev = {}; for (const id of bats) ev[id] = paEV(formed(L, id), P, rng) * 4.2;   // 一場約 4.2 個打席
  const def = (id, pos) => { if (pos === 'DH') return 0; const q = formed(L, id), [lo, hi] = E.fieldRange(q, pos); return ((hi - lo) - E.errVal({}, q, pos) * 0.4) * 0.028 * POS_SHARE[pos] * 10; };   // 失誤每 1 點約等於守備範圍 0.4 點   // 守備範圍每 1 點一場約少失 0.028×比例 分
  const weakSP = oppT && oppT.rot && oppT.rot.length > 2 && oppT.rot.slice().sort((a, b) => (L.pl[b].ctl + L.pl[b].vel) - (L.pl[a].ctl + L.pl[a].vel)).indexOf(oppSP) >= 2;   // 對方先發不是前兩號：主力趁這場休
  const tired = id => ftgOn(L) ? (ftgOf(L, id) >= FTG_LV[0] ? 0.08 * (ftgOf(L, id) - FTG_LV[0] + 1) * (weakSP ? 1.5 : 1) : 0) : (L.streak && (L.streak[id] || 0) >= REST_AT ? 0.15 : 0);   // 疲勞：扣分（季賽看疲勞值，其他看連續先發）
  const val = (id, pos) => ev[id] + def(id, pos) - tired(id) - (pos === 'C' && !L.pl[id].pos.includes('C') ? 99 : 0);
  // 貪婪先排，再用交換／換人局部最佳化
  const field = {}, used = new Set();
  for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B', 'DH']) {
    const c = bats.filter(id => !used.has(id)).sort((a, b) => val(b, pos) - val(a, pos));
    if (c[0]) { field[pos] = c[0]; used.add(c[0]); }
  }
  const slots = Object.keys(field), tot = () => slots.reduce((a, k) => a + val(field[k], k), 0);
  for (let it = 0; it < 4; it++) { let imp = false;
    for (const a of slots) for (const b of slots) if (a < b) { const x = field[a], y = field[b], before = val(x, a) + val(y, b), after = val(y, a) + val(x, b); if (after > before + 1e-6) { field[a] = y; field[b] = x; imp = true; } }
    for (const a of slots) for (const id of bats) if (!Object.values(field).includes(id) && val(id, a) > val(field[a], a) + 1e-6) { field[a] = id; imp = true; }
    if (!imp) break; }
  if (slots.length < 9) return null;
  const s9 = slots.map(k => field[k]).sort((a, b) => ev[b] - ev[a]);
  const order = [s9[1], s9[0], s9[2], s9[3], s9[4], s9[5], s9[6], s9[7], s9[8]];   // 最強的兩位放 1、2 棒，接著依期望值
  return { field, order };
}
function gameLineup(L, t) {
  const T = L.teams[t], lu = T.lu;
  // 自動輪休：連續先發 10 場以上的人，每場最多休 1 位（休最久的那位，板凳要有人能頂）
  const rest = new Set();   // 自動輪休：連續先發 8 場以上的人提早休息，每場最多休 2 位（休最久的先休，板凳要有人能頂）
  if (autoRest(L, t) && L.streak) {
    const free = T.roster.filter(x => L.pl[x].kind === 'F' && !E.SLOTS.some(k => lu.field[k] === x) && !injured(L, x));
    const tv = id => ftgOn(L) ? ftgOf(L, id) : (L.streak[id] || 0), th = ftgOn(L) ? FTG_AUTO : REST_AT;   // 季賽：疲勞 6 以上自動休
    for (const c of E.SLOTS.map(k => lu.field[k]).filter(id => id && tv(id) >= th && !injured(L, id)).sort((a, b) => tv(b) - tv(a))) {
      if (rest.size >= 2 || rest.size >= free.length) break;
      if (lu.field.C === c && !free.some(x => L.pl[x].pos.includes('C'))) continue;
      rest.add(c); }
  }
  const out = id => injured(L, id) || rest.has(id);
  if (!E.SLOTS.some(k => out(lu.field[k]))) return lu;
  const field = Object.assign({}, lu.field), order = lu.order.slice();
  const val = (id, pos) => { const p = L.pl[id]; if (pos === 'DH') return batVal(p); const [lo, hi] = E.fieldRange(p, pos); return batVal(p) + (hi - lo) * 0.45 - (p.pos.includes(pos) ? 0 : offPen(L, t)) - (pos === 'C' && !p.pos.includes('C') ? 200 : 0); };
  for (const k of E.SLOTS) {
    const id = field[k]; if (!out(id)) continue;
    const used = new Set(Object.values(field));
    const c = T.roster.filter(x => L.pl[x].kind === 'F' && !used.has(x) && !out(x)).sort((a, b) => val(b, k) - val(a, k))[0];
    if (!c) continue;
    field[k] = c; order[order.indexOf(id)] = c;
  }
  return { field, order };
}
function applyGameSta(s) { const PL = E.PLmap(); for (const id in s.season.sta) PL[id].sta = s.season.sta[id]; }
function simGame(s) {
  let guard = 0;
  while (s.phase !== 'final') { if (!E.cpuStep(s)) throw new Error('season sim stuck'); if (++guard > 30000) throw new Error('loop'); }
  return s;
}
/* 收入倍率：每季第一場比賽時，用聯盟平均月薪 ÷ 第 2 季開幕時的平均月薪（不低於 1），薪水漲多少、票房就漲多少 */
function gmOf(L) {
  if (L.gmY !== L.year) {
    const avg = L.teams.reduce((a, T, t) => a + payroll(L, t), 0) / NT;
    if (!L.pay0 && L.year >= 2) L.pay0 = avg;   // 基準：第 2 季開幕（第 1 季開幕時薪資被選秀上限壓低，不準）
    L.gm = L.pay0 ? Math.max(1, Math.round(avg / L.pay0 * 100) / 100) : 1; L.gmY = L.year;
  }
  return L.gm || 1;
}
function revenueOf(s, i) {
  let single = 0, xbh = 0, hr = 0;
  for (const x of Object.values(s.box.bat[i])) { hr += x.hr; xbh += x.d; single += x.h - x.d - x.hr; }
  let k = 0, sb = 0; for (const x of Object.values(s.box.pit[i])) k += x.k;
  for (const x of Object.values(s.box.bat[i])) sb += x.sb;
  const sp = s.box.pit[i][s.teams[i].usedP[0]], qs = sp && sp.outs >= 18 && sp.r <= 3 ? 1 : 0;
  const dp = s.notes.filter(n => n.k === 'dp' && n.t === i).length, run = s.score[i];
  const leadhr = s.notes.filter(n => n.k === 'leadhr' && n.t === i).length, p123 = s.notes.filter(n => n.k === 'p123' && n.t === i).length;
  const opp = 1 - i, win = s.result.winner === i, nn = k => s.notes.filter(n => n.k === k && n.t === i).length;
  const walkoff = nn('walkoff'), gslam = nn('gslam');
  const bats = Object.values(s.box.bat[i]), multi3 = bats.filter(x => x.h >= 3).length, multihr = bats.filter(x => x.hr >= 2).length;
  const T = s.teams[i], cg = T.usedP.length === 1 ? 1 : 0, sho = cg && s.score[opp] === 0 ? 1 : 0;
  const FT = E.feats(s).filter(f => f.t === i), fk = k => FT.filter(f => f.k === k).length;   // 特殊紀錄：無安打、完全比賽（再加碼）、完全打擊、單場 3 轟、單場 10 次三振
  const supp = Math.max(0, PAY0.suppB - s.score[opp]);   // 壓制失分：失分低於 6 分，每少 1 分給一次（2026/12/09：讓少失一分跟多得一分差不多值錢）
  const perfect = fk('perfect'), nohit = fk('nohit') + perfect, cycle = fk('cycle'), hr3 = fk('hr3'), k10 = fk('k10');
  const dec = E.decisions(s), save = win && dec && dec.sv ? 1 : 0;   // 救援成功照職棒記錄規則
  let cs = 0; for (const x of Object.values(s.box.bat[opp])) cs += x.cs || 0;
  const comeback = win && s.maxDef && s.maxDef[i] >= 4 ? 1 : 0, xwin = win && s.result.innings > 9 ? 1 : 0;
  const hout = nn('hout'), tout = nn('tout'), dive = nn('dive'), hold = (s.line[opp] || []).filter(x => x === 0).length;   // 防守收入：本壘觸殺、壘間傳殺、撲接成功、零失分局
  const parts = { base: (i === 1 ? PAY.home : PAY.away) + (i === 1 && s.season && s.season.seat && s.season.seat[1] ? 8 : 0), single: single * PAY.single, xbh: xbh * PAY.xbh, hr: hr * PAY.hr, run: run * PAY.run, k: k * PAY.k, dp: dp * PAY.dp, sb: sb * PAY.sb, qs: qs * PAY.qs, leadhr: leadhr * PAY.leadhr, p123: p123 * PAY.p123, walkoff: walkoff * PAY.walkoff, gslam: gslam * PAY.gslam, multi3: multi3 * PAY.multi3, multihr: multihr * PAY.multihr, cg: (cg && !sho) * PAY.cg, sho: sho * PAY.sho, save: save * PAY.save, cs: cs * PAY.cs, comeback: comeback * PAY.comeback, xwin: xwin * PAY.xwin, hout: hout * PAY.hout, tout: tout * PAY.tout, dive: dive * PAY.dive, hold: hold * PAY.hold, supp: supp * PAY.supp, nohit: nohit * PAY.nohit, perfect: perfect * PAY.perfect, cycle: cycle * PAY.cycle, hr3: hr3 * PAY.hr3, k10: k10 * PAY.k10 };
  const gm = ((s.season && s.season.gm) || 1) * REV_F;   // 收入跟著聯盟平均薪資一起成長；REV_F：加了壓制失分後整體縮回原本水準
  if (gm !== 1) for (const k in parts) parts[k] = Math.round(parts[k] * gm * 10) / 10;
  const gross = Math.round(Object.values(parts).reduce((a, b) => a + b, 0) * 10) / 10;
  // 啦啦隊：這場收入加倍，但要付固定費用；收入超過費用才賺
  const cheer = !!(s.season && s.season.cheer && s.season.cheer[i]);
  if (cheer) { parts.cheer = gross; parts.cheerCost = -CHEER_COST; }
  const total = cheer ? Math.round((gross * 2 - CHEER_COST) * 10) / 10 : gross;
  return { total, gross, cheer, hout, tout, dive, hold, gm, single, xbh, hr, run, k, dp, sb, qs, leadhr, p123, walkoff, gslam, multi3, multihr, cg, sho, save, cs, comeback, xwin, supp, nohit, perfect, cycle, hr3, k10, home: i === 1, parts };
}
/* 比賽結束：記錄戰績、收入、體力、個人成績 */
function recordGame(L, s) {
  formGame(L, s);
  for (const f of E.feats(s)) if (['perfect', 'nohit', 'cycle'].includes(f.k) || (f.k === 'hr3' && s.box.bat[f.t][f.ids[0]].hr >= 4)) {   // 大紀錄上聯盟新聞（電腦之間的比賽也算；單場 4 轟以上才上新聞，3 轟太常見）
    const tn = L.teams[s.season.teams[f.t]].name, on = L.teams[s.season.teams[1 - f.t]].name;
    addNews(L, `${f.k === 'perfect' ? '🏆 完全比賽！' : f.k === 'nohit' ? '🚫 無安打比賽！' : f.k === 'cycle' ? '🔄 完全打擊！' : '💣 單場四轟！'}${tn}的${f.txt}，對手是${on}`);
    (L.feats = L.feats || []).push({ y: L.year, d: L.day, k: f.k, t: s.season.teams[f.t], o: s.season.teams[1 - f.t], ids: f.ids, txt: f.txt });
  }
  const g = s.season, [a, h] = g.teams, sc = s.score, w = s.result.winner, win = g.teams[w], lose = g.teams[1 - w];
  const rev = [revenueOf(s, 0), revenueOf(s, 1)];
  g.teams.forEach((t, i) => { for (const k in rev[i].parts) { if (k === 'cheerCost') finAdd(L, t, 'o', 'cheer', -rev[i].parts[k]); else finAdd(L, t, 'i', PART_CAT[k] || 'bat', rev[i].parts[k]); } const fc = L.teams[t].fcur; fc.g++; if (s.result.winner === i) fc.w++; });
  // 收入分享：每場表現收入的 20% 繳進聯盟基金，每月平均分給六隊
  g.teams.forEach((t, i) => { const sh = r1(rev[i].gross * SHARE); rev[i].share = sh; finAdd(L, t, 'o', 'share', sh); L.teams[t].cash = r1(L.teams[t].cash - sh); L.pool = r1((L.pool || 0) + sh); });
  if (purg(L)) g.teams.forEach((t, i) => { const gr = rev[i].gross;   // 煉獄：電腦收入 ×2、玩家打 6 折
    if (t === L.human) { const c = r1(gr * PURG.myRev); rev[i].total = r1(rev[i].total - c); finAdd(L, t, 'o', 'purg', c); }
    else { const b = r1(gr * PURG.cpuRev); rev[i].total = r1(rev[i].total + b); finAdd(L, t, 'i', 'diff', b); } });
  g.teams.forEach((t, i) => { if (HELL_BONUS && hellT(L, t)) { const b = r1(rev[i].gross * 0.2); rev[i].total = r1(rev[i].total + b); finAdd(L, t, 'i', 'diff', b); } });
  g.teams.forEach((t, i) => { const T = L.teams[t]; T.cash = Math.round((T.cash + rev[i].total) * 10) / 10; T.earn = (T.earn || 0) + rev[i].total; (T.revH = T.revH || []).push(rev[i].gross); if (T.revH.length > 20) T.revH.shift(); });
  if (g.kind === 'reg') {
    const recs = [L.rec.year, L.day < HALF ? L.rec.h1 : L.rec.h2];
    for (const R of recs) {
      R[win].w++; R[lose].l++; R[win].h2h[lose]++;
      R[a].rs += sc[0]; R[a].ra += sc[1]; R[h].rs += sc[1]; R[h].ra += sc[0];
    }
    const T0 = L.teams[a], T1 = L.teams[h];
    for (const T of [T0, T1]) {   // 輪值往下一位；指定先發的話：他在輪值裡就從他的下一位接著輪，不在輪值裡（臨時先發）輪值順序不動
      if (T.todaySP) { const i = T.rot.indexOf(T.todaySP); if (i >= 0) T.rotI = (i + 1) % T.rot.length; T.todaySP = null; }
      else T.rotI = (T.rotI + 1) % Math.max(1, T.rot.length);
    }
  }
  if (g.kind !== 'reg') for (const t of g.teams) L.teams[t].todaySP = null;   // 季後賽、加賽用掉指定先發也要清掉
  if (g.kind === 'po') playoffResult(L, s, w);
  else if (g.kind === 'tb') tiebreakResult(L, s, w);
  // 投手體力：這場先發每位打者 1 點、後援 3 點，專注投球 +3；記下這場的角色（決定之後怎麼恢復）
  g.used = g.used || [];
  g.teams.forEach((t, i) => {
    const st = s.teams[i];
    st.usedP.forEach((pid, j) => {
      if (E.isPP(pid)) return;
      const bx = s.box.pit[i][pid] || { bf: 0 }, bf = bx.bf - (bx.ibb || 0);   // 故意四壞不扣季賽體力
      const used = bx.su != null ? bx.su * staCost(L, t, pid, j === 0) : bf * staCost(L, t, pid, j === 0) + FOCUS_STA * (bx.focus || 0) + 2 * (bx.grind || 0);   // su：這場用掉的人次（含專注、省力、得點圈、纏鬥，2026/12/11）；舊的進行中比賽沒有 su 照舊算
      L.sta[pid] = Math.max(0, Math.round((L.sta[pid] - used) * 3) / 3);   // 內部點數 ×3 才是畫面上的點數，存到 1/3 點
      (L.cons = L.cons || {})[pid] = consDays(L, pid) + 1; (L.use = L.use || {})[pid] = used;   // 連投天數、這場用掉多少（決定明天恢復多少）
      L.rest[pid] = 0; (L.role = L.role || {})[pid] = j === 0 ? 'S' : 'R'; g.used.push(pid);
    });
    const wp = (s.wpts && s.wpts[i]) || {};   // 牛棚熱身花掉的體力（不管有沒有上場）
    for (const id in wp) if (L.sta[id] != null) L.sta[id] = Math.max(0, L.sta[id] - wp[id]);
  });
  // 球隊成績（只算例行賽）：跟著比賽當下的球隊記，交易不影響
  if (g.kind === 'reg') g.teams.forEach((t, i) => {
    const T = tstatOf(L, t);
    T.g++;
    for (const x of Object.values(s.box.bat[i])) { T.ab += x.ab; T.h += x.h; T.d += x.d || 0; T.hr += x.hr; T.bb += x.bb; T.k += x.k; T.sb += x.sb; T.cs += x.cs || 0; T.r += x.r; }
    if (T.er == null) T.er = T.ra;   // 球隊自責分：舊紀錄當全部自責
    for (const [id, x] of Object.entries(s.box.pit[i])) { T.outs += x.outs; T.ra += x.r; T.er += E.ern(x); T.ph += x.h; T.pbb += x.bb; T.pk += x.k; T.phr += x.hr || 0; T.pbf += x.bf || 0; }
    for (const X of Object.values((s.box.fld || [])[i] || {})) for (const v of Object.values(X)) { T.fo += v[0] + v[3]; T.fs += v[1] + v[2]; }
  });
  // 個人成績（只算例行賽）
  if (g.kind === 'reg') g.teams.forEach((t, i) => {
    for (const [id, x] of Object.entries(s.box.bat[i])) {
      const S = L.stats[id] || (L.stats[id] = { g: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, sb: 0, r: 0 });
      S.g++; S.ab += x.ab; S.h += x.h; S.hr += x.hr; S.rbi += x.rbi; S.bb += x.bb; S.k += x.k; S.sb += x.sb; S.r += x.r; S.d = (S.d || 0) + (x.d || 0);
      // 依守位分開的打擊成績（最佳九人用）：先發記在先發守位，替補記在比賽結束時的守位（沒有守位＝指定打擊）
      const nine = (s.season.nine || [])[i] || [], si = nine.indexOf(id), endPos = Object.keys(s.teams[i].field).find(k => s.teams[i].field[k] === id);
      const pos = si >= 0 ? E.SLOTS[si] : endPos || 'DH', B = (S.bp || (S.bp = {}))[pos] || (S.bp[pos] = { g: 0, ab: 0, h: 0, d: 0, hr: 0, bb: 0, sb: 0, rbi: 0 });
      B.g++; for (const k of ['ab', 'h', 'd', 'hr', 'bb', 'sb', 'rbi']) B[k] += x[k] || 0;
    }
    for (const [id, X] of Object.entries((s.box.fld || [])[i] || {})) {
      const S = L.stats[id] || (L.stats[id] = { g: 0, ab: 0, h: 0, hr: 0, rbi: 0, bb: 0, k: 0, sb: 0, r: 0 }), F = S.fld || (S.fld = {});
      for (const [pos, v] of Object.entries(X)) { const a = F[pos] || (F[pos] = [0, 0, 0, 0]); v.forEach((n, j) => { a[j] = (a[j] || 0) + (n || 0); }); }   // 第 5 格是失誤（2026/12/11）
    }
    for (const [id, x] of Object.entries(s.box.pit[i])) {
      if (E.isPP(id)) continue;
      const S = L.stats[id] || (L.stats[id] = { g: 0, outs: 0, r: 0, k: 0, bb: 0, h: 0, w: 0, l: 0 });
      if (S.er == null) S.er = S.r || 0;   // 舊紀錄沒有自責分：之前的失分當全部自責
      S.g = (S.g || 0) + 1; S.outs = (S.outs || 0) + x.outs; S.r = (S.r || 0) + x.r; S.er += E.ern(x); S.k = (S.k || 0) + x.k; S.bb = (S.bb || 0) + x.bb; S.h = (S.h || 0) + x.h;
    }
    // 勝投、敗投、救援、中繼、救援失敗：照職棒記錄規則（E.decisions）
    const dec = E.decisions(s), mine = id => s.teams[i].usedP.includes(id) && L.stats[id];
    if (dec) {
      if (mine(dec.w)) L.stats[dec.w].w = (L.stats[dec.w].w || 0) + 1;
      if (mine(dec.l)) L.stats[dec.l].l = (L.stats[dec.l].l || 0) + 1;
      if (dec.sv && mine(dec.sv)) L.stats[dec.sv].sv = (L.stats[dec.sv].sv || 0) + 1;
      for (const id of dec.hd) if (mine(id)) L.stats[id].hd = (L.stats[id].hd || 0) + 1;
      for (const id of dec.bs) if (mine(id)) L.stats[id].bs = (L.stats[id].bs || 0) + 1;
    }
  });
  // 受傷：這場有出賽的球隊，休息中的球員少休一場；再加上這場新受傷的人
  L.inj = L.inj || {};
  for (const t of g.teams) for (const id of L.teams[t].roster) if (L.inj[id] > 0) { L.inj[id]--; if (!L.inj[id]) delete L.inj[id]; }
  for (const x of s.inj || []) {
    const t = g.teams[x.t], T = L.teams[t], med = T.fac && T.fac.med, n = L.injFix && x.games > 0 ? 1 : Math.max(0, x.games - (med ? 1 : 0));   // 醫療團隊：少休一場；世界 12 強（L.injFix）：受傷一律休一場
    if (n > 0) L.inj[x.id] = Math.max(L.inj[x.id] || 0, n);
    if (x.games > 0) addNews(L, `${T.name} ${L.pl[x.id].n} ${x.why || '撲接時'}受傷，${n > 0 ? `要休息 ${n} 場` : '醫療團隊處理後不用休息'}`, n > 0 ? 'bad' : '');
  }
  for (const id in s.hurt || {}) if (L.own[id] != null && !L.injFix) L.inj[id] = (L.inj[id] || 0) + 1;   // 帶傷上場：傷勢多休一場
  // 野手連續先發：超過 10 場開始有機會累到受傷（越久機會越高）
  L.streak = L.streak || {};
  g.teams.forEach((t, i) => {
    const nine = (s.season.nine || [])[i] || [];
    for (const id of L.teams[t].roster) if (L.pl[id].kind === 'F') L.streak[id] = nine.includes(id) ? (L.streak[id] || 0) + 1 : 0;
    for (const id of nine) { const k = L.streak[id] || 0, fv = ftgOf(L, id); if (ftgOn(L) ? (FTG_INJ[ftgLv(L, id)] && !injured(L, id) && rnd(L) < FTG_INJ[ftgLv(L, id)]) : (k > STREAK_MAX && !injured(L, id) && rnd(L) < Math.min(0.08, 0.01 * (k - STREAK_MAX)))) {
      const T = L.teams[t]; let r = rnd(L) * 100, d0 = 6; for (let j = 0; j < 6; j++) { r -= [35, 25, 17, 11, 7, 5][j]; if (r < 0) { d0 = j + 1; break; } }
      const n = L.injFix ? 1 : Math.max(0, d0 - (T.fac && T.fac.med ? 1 : 0));
      if (n > 0) L.inj[id] = n; L.streak[id] = 0;
      addNews(L, `${T.name} ${L.pl[id].n} ${ftgOn(L) ? `疲勞 ${Math.round(fv)}` : `連續先發 ${k} 場`}，體力透支受傷${n > 0 ? `，要休息 ${n} 場` : '（醫療團隊處理後不用休息）'}`, 'bad'); } }
  });
  const item = { cheer: rev.map(r => r.cheer), y: L.year, d: L.day, kind: g.kind, a, h, sc: sc.slice(), w: win, inn: s.result.innings, rev: [rev[0].total, rev[1].total], head: E.news(s).head };
  L.log.unshift(item); if (L.log.length > 300) L.log.length = 300;
  return item;
}

/* ---------- 一天 ---------- */
/* manual：玩家要親自指揮的那場比賽（由介面打完後再交回 finishDay） */
function dayGames(L) { return todaysGames(L); }
function humanGame(L) { return todaysGames(L).find(g => g.a === L.human || g.h === L.human); }
const AID = LG.aid || [200, 100];   // 聯盟補助：每月最後一名、倒數第二名
const SHARE = LG.share || 0.2;         // 收入分享比例
function sharePay(L) {      // 把聯盟基金平均分給各隊
  const amt = r1((L.pool || 0) / NT); if (amt <= 0) return;
  for (let t = 0; t < NT; t++) { const T = L.teams[t]; T.cash = r1(T.cash + amt); finAdd(L, t, 'i', 'shareIn', amt); }
  L.pool = 0; addNews(L, `收入分享：聯盟基金平均分給 ${NT} 隊，每隊 ${Math.round(amt)} 萬`);
}
function luxPay(L) {   // 豪華稅：平均分給月底月薪沒超過稅線的球隊（都超過的話六隊平分）
  const amt0 = L.luxPool || 0; if (!LUX || amt0 <= 0) return;
  let to = []; for (let t = 0; t < NT; t++) if (payroll(L, t) <= lineOf(L, t)) to.push(t);
  if (!to.length) to = [...Array(NT).keys()];
  const amt = r1(amt0 / to.length);
  for (const t of to) { L.teams[t].cash = r1(L.teams[t].cash + amt); finAdd(L, t, 'i', 'luxIn', amt); }
  L.luxPool = 0; addNews(L, `豪華稅分配：本月共 ${Math.round(amt0)} 萬，平均分給 ${to.length} 支沒超過稅線的球隊，每隊 ${Math.round(amt)} 萬`);
}
function leagueAid(L) {
  sharePay(L); luxPay(L);
  const ord = standingsOrder(L, 'year').slice().reverse();
  AID.forEach((amt, i) => { const t = ord[i], T = L.teams[t]; T.cash = r1(T.cash + amt); finAdd(L, t, 'i', 'aid', amt); });
  addNews(L, `聯盟補助：${AID.map((a, i) => `${L.teams[ord[i]].name} ${a} 萬`).join('、')}`);
}
function maybeMidDraft(L) {
  if (L.phase === 'regular' && L.day >= HALF && L.midDraft !== L.year && L.day < DAYS) { startDraft(L, 'mid'); return true; }
  return false;
}
function playDay(L, manualState) {
  if (!manualState && maybeMidDraft(L)) return [];
  const ph = L.phase;
  if (ph !== 'regular' && ph !== 'playoff' && ph !== 'tiebreak') return null;
  const games = todaysGames(L);
  if (!games.length) return [];
  const used = [];
  const out = [];
  for (const g of games) {
    const isHuman = g.a === L.human || g.h === L.human;
    if (isHuman && manualState) { out.push(recordGame(L, manualState)); used.push(...manualState.season.used); continue; }
    if (!rosterReady(L, g.a)) autoFix(L, g.a);
    if (!rosterReady(L, g.h)) autoFix(L, g.h);
    const s = simGame(buildGame(L, g)); betSettle(L, g, s);   // 賭場：玩家下注的那場
    out.push(recordGame(L, s)); used.push(...s.season.used);
  }
  // 沒上場的投手恢復：上一場先發 8、10、12…，上一場後援 14
  for (const id in L.sta) if (L.own[id] != null && !used.includes(id)) {
    L.rest[id] = (L.rest[id] || 0) + 1;
    if (injured(L, id)) continue;   // 受傷休養中的投手體力不恢復
    const T0 = L.teams[L.own[id]]; L.sta[id] = Math.min(L.pl[id].mx, L.sta[id] + staRecover(L, id) + (T0.eqA && T0.eqA.spa && T0.eqA.spa.includes(id) ? 3 : 0));
  }   // 受傷休養中的投手體力不恢復   // SPA：多回 2 點
  return endDay(L, out, ph);
}
function autoFix(L, t) {   // 電腦（或玩家名單不足時）自動補人
  let guard = 0;
  while ((cntK(L, t, 'F') < MINF || !hasC(L, t)) && guard++ < 20) {
    const c = L.free.filter(id => L.pl[id].kind === 'F' && (hasC(L, t) || L.pl[id].pos.includes('C'))).sort((a, b) => L.sal[a] - L.sal[b])[0];
    if (!c) break; sign(L, t, c);
  }
  guard = 0;
  while (cntK(L, t, 'P') < MINP && guard++ < 20) {
    const c = L.free.filter(id => L.pl[id].kind === 'P').sort((a, b) => L.sal[a] - L.sal[b])[0];
    if (!c) break; sign(L, t, c);
  }
  fixRoster(L, t);
}
function endDay(L, out, ph) {
  if (ph === 'regular' || ph === 'playoff') { mgmtFix(L); scoutTick(L); for (let t = 0; t < NT; t++) if (t !== L.human) cpuDaily(L, t); }
  if (ph === 'regular') {
    L.day++; subTick(L);
    if (L.day % WEEK === 0 || L.day === DAYS) weekEnd(L);
    if (L.over) return out;
    clinchCheck(L);
    if (L.day === HALF && !DIVS) halfEnd(L, 'h1');
    if (monthOf(L.day) !== monthOf(L.day - 1) && L.phase !== 'over') { leagueAid(L); ageDecline(L); }
    else if (L.day === DAYS && L.phase !== 'over') ageDecline(L);   // 最後一個月在例行賽結束時結算
    maybeMidDraft(L);
    if (L.day === DAYS) { if (DIVS) startPlayoffMLB(L); else { halfEnd(L, 'h2'); if (L.phase === 'regular') startPlayoff(L); } }
  } else if (ph === 'playoff') { L.day++; subTick(L); if (L.day % WEEK === 0 && L.phase === 'playoff') weekEnd(L); }
  return out;
}
/* 每週：扣薪水、訓練、電腦球隊經營 */
function weekEnd(L) {
  for (let t = 0; t < NT; t++) {
    mgmtFix(L);
    const T = L.teams[t], up = upkeep(L, t), pay = Math.round((payroll(L, t) / 4 + up) * 10) / 10;   // 薪水＋設備、教練維護費
    T.cash = Math.round((T.cash - pay) * 10) / 10; T.spent = (T.spent || 0) + pay;
    const lux = r1(luxTax(L, payroll(L, t), t) / 4);   // 豪華稅跟著每週發薪繳（月稅的 1/4），進聯盟稅金，月底分給沒超過稅線的球隊
    if (lux > 0) { T.cash = r1(T.cash - lux); T.spent = (T.spent || 0) + lux; finAdd(L, t, 'o', 'lux', lux); L.luxPool = r1((L.luxPool || 0) + lux); (T.luxY = T.luxY || {})[L.year] = r1((T.luxY[L.year] || 0) + lux); }
    for (const id of T.roster) finAdd(L, t, 'o', L.pl[id].kind === 'P' ? 'salP' : 'salF', L.sal[id] / 4);
    for (const k in FAC) if (T.fac[k] && FAC[k].week && !FAC[k].staff) finAdd(L, t, 'o', 'fac', FAC[k].week);
    for (const k in EQ) if (eqUsed(T, k)) finAdd(L, t, 'o', 'fac', eqUsed(T, k) * EQ[k].week);
    T.eqWk = {};
    for (const k in T.coach) { const c = coachOf(T.coach[k]); if (c) finAdd(L, t, 'o', 'coach', c.pay); }
    finClose(L, t);
    if (t === L.human && T.cash < 0) { L.over = { year: L.year, day: L.day, cash: T.cash }; L.phase = 'over'; addNews(L, '球隊資金用盡，經營宣告結束', 'bad'); return; }
    const month = weekOf(L.day - 1) % 4 === 0;   // 每 4 週結算一次特訓和重訓
    const sp = month ? specialTrain(L, t) : null;
    train(L, t, sp);
    if (month) gymMonth(L, t);
    if (t !== L.human) { cpuManage(L, t); cpuMgmt(L, t); cpuScoutSend(L, t); }
  }
  cpuTradeWeek(L);
  addNews(L, `第 ${weekOf(L.day - 1)} 週結束：發薪 ${Math.round(payroll(L, L.human) / 4)} 萬${upkeep(L, L.human) ? `、設備與教練 ${upkeep(L, L.human)} 萬` : ''}，現金 ${Math.round(L.teams[L.human].cash)} 萬`);
}
function cpuTrainPick(L, p) {   // 電腦：每週輪流練，打者和投手對稱——野手技巧／力量輪流，投手控球／球威輪流（第一顆骰：技巧 vs 控球；第二顆骰：力量 vs 球威）
  let h = 0; for (const c of String(p.id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  const odd = (weekOf(L.day) + (h & 1)) % 2;
  return p.kind === 'F' ? (odd ? 'pw' : 'sk') : (odd ? 'vel' : 'ctl');
}
function train(L, t, skip) {
  const T = L.teams[t];
  for (const id of T.roster) {
    if (skip && skip.has(id)) continue;   // 這週有特訓的人不擲一般訓練
    if ((T.eqA && (T.eqA.frz || []).includes(id))) continue;   // 時光凍結艙：能力不變
    const p = L.pl[id], tier = TIER[5];   // 訓練不再看調薪，進退步只看年齡
    if (!tier) continue;
    const a = T.train[id] || (t !== L.human ? cpuTrainPick(L, p) : p.kind === 'F' ? 'sk' : 'ctl');
    let cur = a === 'rng' ? (p.hi - p.lo) / 2 : a === 'er' ? -E.erOf(p) : a === 'ssta' ? p.mx : a === 'k' ? p.tb.K[1] : p[a];
    const hellUp = (HELL_BONUS && hellT(L, t)) || (purg(L) && t !== L.human) ? PURG.cpuUp : 0;   // 地獄（停用）／煉獄：電腦球員訓練進步機會較高
    const myK = purg(L) && t === L.human ? PURG.train : 1;   // 煉獄：玩家訓練較難
    const pot = p.pot && p.pot >= L.year;   // 新秀潛力：進步機會 ×1.5，偶爾一次 +2
    const base = BAND[a] ? bandProb(p, a) : trainUp(L, p, a, cur);   // 技巧、力量、跑速、守備範圍、控球、球威照數值區間；其他項目照聯盟排名（PR）
    const [up, down] = ageRates(p.age || 28, (base * (pot ? 1.5 : 1) * myK + hellUp) * (a === 'er' ? ER_TRAIN : 1), 0);
    const r = rnd(L); let d = r < up ? (pot && rnd(L) < 0.15 ? 2 : 1) : r < up + down ? -1 : 0;
    if (p.pg != null && p.pgK === 0 && (p.pgW = (p.pgW || 0) + 1) >= POT_HALF()) potReveal(L, t, p);   // 潛力：練滿半季揭曉
    if (d > 0) { const rm = growRoom(p, a, L); if (rm <= 0) d = 0; else if (a !== 'ssta' && a !== 'er') d = Math.min(d, Math.ceil(rm)); }   // 到訓練上限、潛力上限就不再長（見 growRoom）
    if (!d) continue;
    if (a === 'er') { p.er = Math.max(1, Math.min(6, E.erOf(p) - d)); }   // 失誤越練越少
    else if (a === 'rng') {
      if (rnd(L) < 0.5) p.lo = Math.max(4, Math.min(p.hi - 40, p.lo - d)); else p.hi = Math.min(95, Math.max(p.lo + 40, p.hi + d));
    } else if (a === 'k') { if (!kShift(p, d)) continue;
    } else if (a === 'ssta') { if (d > 0 && p.mx >= STA_MAX) continue; const dd = d > 0 ? Math.min(d * (1 + ri(L, 3)) / 3, growRoom(p, a, L)) : d * (1 + ri(L, 3)) / 3;   // 2026/12/12：體力每次進退步畫面 1～3 點（內部 1/3～1），不再固定 3 的倍數
      p.mx = r3(Math.max(6, Math.min(STA_MAX, p.mx + dd))); L.sta[id] = r3(Math.min(p.mx, L.sta[id] + Math.max(0, dd))); }
    else p[a] = Math.max(0, p[a] + d);
    p.grow = (p.grow || 0) + d;
  }
  apply(L);
}
/* ---------- 電腦每天的傷兵應變 ----------
   1. 輪值裡有人要休 2 場以上：從牛棚拉健康的人頂進輪值。
   2. 野手：有守位找不到健康、守得來的人（捕手一定要有），或健康野手不夠 10 人 → 從自由市場簽能守那個位置的人來頂。
   3. 投手：健康投手少於 8 人 → 簽一位。
   4. 名單滿了或薪資上限卡住：先釋出價值最低的人（長期傷兵或板凳）騰出空間。
   普通難度只處理「人數不夠、沒有捕手」這種非補不可的情況；困難以上才會為了守不熟的位置補人。每天最多補進一人（跟玩家一樣）。 */
const KEY_POS = ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B'];
function cpuDaily(L, t) {
  const T = L.teams[t], smart = smartT(L, t), out = id => injured(L, id), left = id => (L.inj && L.inj[id]) || 0;
  // 1. 輪值補洞
  for (let i = 0; i < T.rot.length; i++) {
    const id = T.rot[i]; if (left(id) < 2) continue;
    const c = T.roster.filter(x => L.pl[x].kind === 'P' && !T.rot.includes(x) && !out(x)).sort((a, b) => spOK(L, b, 3) - spOK(L, a, 3) || L.sta[b] - L.sta[a] || L.pl[b].sc - L.pl[a].sc)[0];
    if (c) T.rot[i] = c;
  }
  if (!acqOK(L, t)) return;
  const F = T.roster.filter(id => L.pl[id].kind === 'F'), hF = F.filter(id => !out(id));
  const fits = (id, pos) => (L.pl[id].pos || []).includes(pos);
  const lu = T.lu || { field: {} };
  // 找最嚴重的洞
  let need = null;
  if (!hF.some(id => fits(id, 'C'))) need = { pos: 'C', why: '沒有健康的捕手' };
  else if (hF.length < 10) need = { pos: null, why: '健康野手不夠' };
  else if (KEY_POS.some(pos => !hF.some(id => fits(id, pos)))) { const pos = KEY_POS.find(pos => !hF.some(id => fits(id, pos))); need = { pos, why: `沒有人能守${POS_N[pos] || pos}`, keep: true }; }   // 整個名單沒人會守這個位置
  else if (smart) for (const pos of KEY_POS) {
    const st = lu.field[pos]; if (!st || !out(st) || left(st) < 2) continue;   // 先發在這個位置受傷、還要休 2 場以上
    if (!hF.some(id => fits(id, pos) && !Object.values(lu.field).filter(x => x !== st && !out(x)).includes(id))) { need = { pos, why: `${L.pl[st].n}受傷，沒人守得了${POS_N[pos] || pos}` }; break; }
  }
  const hP = T.roster.filter(id => L.pl[id].kind === 'P' && !out(id));
  if (!need && hP.length < 8 && T.roster.some(id => L.pl[id].kind === 'P' && left(id) >= 2)) need = { kind: 'P', why: '健康投手不夠' };
  if (!need) return;
  const kind = need.kind || 'F', sm = smartT(L, t);
  const score = id => { const p = L.pl[id]; if (kind === 'P') return p.sc; const pos = need.pos; if (!pos) return batVal(p, sm);
    const [lo, hi] = E.fieldRange(p, pos); return batVal(p, sm) + (hi - lo) * 0.45; };
  const pool = L.free.filter(id => L.pl[id].kind === kind && !out(id) && (!need.pos || fits(id, need.pos)) && !(L.relWeek && L.relWeek[id] === weekOf(L.day)) && !(L.pl[id].fr && foreignCnt(L, t) >= FOREIGN_MAX));
  if (!pool.length) return;
  const room0 = capFor(L, t) - payroll(L, t), full = cntK(L, t, kind) >= (kind === 'F' ? TGTF : TGTP);
  const cashOK = id => T.cash > L.sal[id] * 3 + 50;
  // 不用釋出就能簽：挑最好的
  let pick = !full && pool.filter(id => L.sal[id] <= room0 && cashOK(id)).sort((a, b) => score(b) - score(a))[0], cut = null;
  if (!pick) {   // 要騰出空間：釋出價值最低的人（長期傷兵優先、不能是唯一的健康捕手、不能是要頂替的位置）
    const keepC = id => fits(id, 'C') && (need.pos === 'C' || (hF.filter(x => fits(x, 'C')).length <= 1 && !out(id)));   // 缺捕手時不放掉任何捕手
    const cands = T.roster.filter(id => L.pl[id].kind === kind && !keepC(id) && !(T.temp && T.temp[id] && !out(id) && kind === 'F' && need.pos && fits(id, need.pos)))
      .map(id => ({ id, v: (L.pl[id].sc || 0) - (left(id) >= 5 ? 25 : left(id) >= 2 ? 8 : 0) + (Object.values(lu.field).includes(id) && !out(id) ? 40 : 0) + (T.rot.includes(id) && !out(id) ? 40 : 0) }))
      .sort((a, b) => a.v - b.v);
    for (const c of cands.slice(0, 3)) {
      const room = room0 + L.sal[c.id];
      const p2 = pool.filter(id => L.sal[id] <= room && cashOK(id)).sort((a, b) => score(b) - score(a))[0];
      if (p2 && score(p2) > (L.pl[c.id].kind === kind ? score(c.id) : 0) + (out(c.id) ? -50 : 3)) { pick = p2; cut = c.id; break; }
    }
  }
  if (!pick) return;
  if (cut) { addNews(L, `${T.name}釋出 ${L.pl[cut].n}，騰出名單空間`); release(L, t, cut); }
  if (!signFree(L, t, pick)) return;
  if (!need.keep) (T.temp = T.temp || {})[pick] = L.year;
  addNews(L, `${T.name}（${need.why}）簽下自由球員 ${L.pl[pick].n} 補位`);
  if (kind === 'P' && T.rot.some(id => out(id))) { const i = T.rot.findIndex(id => out(id)); if (i >= 0 && spOK(L, pick, 3)) T.rot[i] = pick; }
  autoLineup(L, t);
}
/* 每週：傷兵回來後，臨時補進來的人如果卡住薪資或名單，就釋出 */
function cpuTempCleanup(L, t) {
  const T = L.teams[t]; if (!T.temp) return;
  for (const id of Object.keys(T.temp)) {
    if (!T.roster.includes(id)) { delete T.temp[id]; continue; }
    const k = L.pl[id].kind, room = capFor(L, t) - payroll(L, t), full = cntK(L, t, k) >= (k === 'F' ? TGTF : TGTP) - 1;
    const inLu = T.lu && Object.values(T.lu.field).includes(id), anyOut = T.roster.some(x => L.pl[x].kind === k && injured(L, x));
    if (!inLu && !anyOut && (room < 20 || full) && cntK(L, t, k) > (k === 'F' ? MINF + 1 : MINP + 1) && !(k === 'F' && L.pl[id].pos.includes('C') && T.roster.filter(x => L.pl[x].kind === 'F' && L.pl[x].pos.includes('C')).length <= 1)) {
      release(L, t, id); delete T.temp[id];
    }
  }
}
/* 名單沒有上限：電腦人數超過目標 +2 時，釋出價值最低、沒在先發或輪值裡的健康球員（至少留 2 位捕手） */
function trimOne(L, t, k) {
  const T = L.teams[t]; if (cntK(L, t, k) <= (k === 'F' ? MINF : MINP)) return false;
  const cs = T.roster.filter(x => L.pl[x].kind === 'F' && L.pl[x].pos.includes('C')).length;
  const busy = new Set([].concat(T.lu ? Object.values(T.lu.field) : [], T.rot || []));
  const only = id => KEY_POS.some(pos => L.pl[id].pos.includes(pos) && T.roster.filter(x => L.pl[x].kind === 'F' && !injured(L, x) && L.pl[x].pos.includes(pos)).length <= 1);   // 唯一會守某個位置的人不放
  const x = T.roster.filter(id => L.pl[id].kind === k && !busy.has(id) && !injured(L, id) && !(k === 'F' && (only(id) || (L.pl[id].pos.includes('C') && cs <= 2))))
    .sort((a, b) => L.pl[a].sc - L.pl[b].sc)[0];
  if (!x) return false;
  release(L, t, x); return true;
}
function cpuTrim(L, t) {
  const T = L.teams[t];
  for (let guard = 0; T.roster.length > MAXT && guard < 15; guard++) {   // 總人數超過上限：從超出目標比較多的那一邊釋出
    const k = cntK(L, t, 'F') - TGTF >= cntK(L, t, 'P') - TGTP ? 'F' : 'P';
    if (!trimOne(L, t, k)) break;
  }
  for (const k of ['F', 'P']) {
    const lim = (k === 'F' ? TGTF : TGTP) + 2;
    for (let guard = 0; cntK(L, t, k) > lim && guard < 15; guard++) if (!trimOne(L, t, k)) break;
  }
}
function cpuManage(L, t) {
  cpuTempCleanup(L, t);
  cpuTrim(L, t);
  const T = L.teams[t];
  // 資金不夠：先砍開銷（啦啦隊、教練），再把高薪球員賣給有錢的球隊換現金；真的快撐不住才釋出
  const wk = payroll(L, t) / 4 + upkeep(L, t), sk = LG.cpuSafe || 1;   // MLB 版提早應變
  if (T.cash < wk * 2 * sk) {
    T.cheer = false;
    for (const k in EQ) if (T.eqA) T.eqA[k] = [];   // 先把器材閒置，省營運費
    for (const k of ['ib', 'ip']) if (T.fac[k]) razeFac(L, t, k);   // 情蒐小組最先解散
    if (T.fac.med && T.cash < wk) razeFac(L, t, 'med');
    const sold = T.cash < wk * 1.2 * sk && sellStar(L, t);
    if (!sold && T.cash < wk * 0.8 * sk) {
      const cs = Object.keys(T.coach).filter(k => coachOf(T.coach[k])).sort((a, b) => coachOf(T.coach[b]).pay - coachOf(T.coach[a]).pay);
      if (cs.length) fireCoach(L, t, cs[0]);
    }
    if (!sold && T.cash < (sk > 1 ? wk * 0.5 : 0)) {
      const rich = T.roster.slice().sort((a, b) => L.sal[b] - L.sal[a])[0];
      if (rich && L.sal[rich] > 30) { release(L, t, rich); autoFix(L, t); }
    }
  }
  // 名單有空位且預算夠：補一個划算的人
  const room = capFor(L, t) - payroll(L, t);
  if (room > 15 && rnd(L) < 0.3) {
    const k = cntK(L, t, 'P') < TGTP && (cntK(L, t, 'F') >= TGTF || rnd(L) < 0.5) ? 'P' : 'F';
    if (cntK(L, t, k) < (k === 'F' ? TGTF : TGTP)) {
      const c = L.free.filter(id => L.pl[id].kind === k && L.sal[id] <= room && T.cash > L.sal[id] * 3).sort((a, b) => L.pl[b].sc - L.pl[a].sc)[0];
      if (c) { sign(L, t, c); fixRoster(L, t); }
    }
  }
  // 名單不足時補齊
  if (!rosterReady(L, t)) autoFix(L, t);
  autoLineup(L, t);
}

/* ---------- 球隊管理：啦啦隊、球場設備、教練團、洋將上限 ---------- */
const FAC = {   // 全隊設施
  med: { n: '運動傷害醫療團隊', build: 300, week: 30, desc: '球員受傷要休息的場數 −1（最少 0 場，輕傷當場就好）' },
  seat: { n: '觀眾席擴建', build: 800, week: 10, desc: '主場每場基本收入 +8 萬（扣掉營運費一季淨賺約 180 萬，大約 4～5 季回本）' },
  ip: { n: '投手情蒐小組', build: 0, week: 50, staff: true, desc: '研究對手投手的配球習慣：比賽時自家打者技巧 +1' },
  ib: { n: '打者情蒐小組', build: 0, week: 50, staff: true, desc: '研究對手打者的弱點：比賽時對方打者技巧 −1' }
};
const EQ = {   // 一套給一位球員；可以買很多套；有指派球員才扣營運費
  spa: { n: 'SPA 恢復艙', price: 150, week: 10, who: 'P', desc: '指定的投手休息日體力恢復 +13（一般 +10）' },
  gym: { n: '重訓器材', price: 200, week: 10, who: 'A', desc: '指定的球員每月 35% 機會 +1：野手力量、投手球威' },
  bat: { n: '打擊練習機', price: 150, week: 10, who: 'F', desc: '指定的野手每月 35% 機會技巧 +1' },
  frz: { n: '時光凍結艙', price: 250, week: 6, who: 'A', desc: '指定的球員能力完全凍結：不退步也不進步，不管幾歲都有效（凍結期間重訓、特訓對他也沒有效果）' }
};
const isFrz = (L, id) => L.teams.some(T => T.eqA && (T.eqA.frz || []).includes(id) && T.roster.includes(id));   // 時光凍結艙：能力不會變動
const BOOST_CAP = 12;   // 每位球員每一項，靠重訓和特訓累計最多 +12
const FOREIGN_MAX = LG.intl ? 99 : 5;  // 每隊洋將上限（MLB 版是國際簽約，沒有名額限制）
const FOREIGN = ['蔣銲', '威能帝', '喬登', '勝騎士', '坎南', '鈴木駿輔', '銳力獅', '鋼龍', '布雷克', '艾速特', '魔爾曼', '艾菩樂', '梅賽鍶', '羅戈', '德保拉', '魔力藍', '威鳳山', '魔神龍', '悍里歐', '菲力士', '獅帝芬', '瑪帝斯', '威戈神', '後勁', '髙塩將樹', '麥斯威尼', '黎克', '伍鐸', '阿部雄大', '道威聖', '魔鷹', '邦力多'];
const COACH_KIND = { bat: '打擊教練', fld: '守備教練', run: '跑壘教練', pit: '投手教練', con: '體能教練' };
const PKIND = k => k === 'pit' || k === 'con';   // 特訓投手的教練
const COACH_SPEC = { sk: '技巧', pw: '力量', rng: '守備範圍', sp: '跑速', ctl: '控球', vel: '球威', ssta: '體能' };
const COACH_TIER = { 1: { pay: 10, slots: 1, gain: [1, 1] }, 2: { pay: 20, slots: 2, gain: [1, 2] }, 3: { pay: 35, slots: 4, gain: [1, 2] } };
const COACH_LIST = [
  ['林智勝', 'bat', 'pw', 3, '中職全壘打王，305 轟'], ['陳金鋒', 'bat', 'pw', 3, '台灣巨砲'], ['張泰山', 'bat', 'pw', 2, '強打三壘手'], ['林威助', 'bat', 'pw', 2, '旅日強打'], ['謝佳賢', 'bat', 'pw', 1, '左打砲手'],
  ['彭政閔', 'bat', 'sk', 3, '安打製造機，恰恰'], ['胡金龍', 'bat', 'sk', 2, '最速千安'], ['周思齊', 'bat', 'sk', 2, '關鍵打擊'], ['劉芙豪', 'bat', 'sk', 1, '穩定好球帶'],
  ['鄭昌明', 'fld', 'rng', 3, '金手套游擊'], ['高志綱', 'fld', 'rng', 3, '鐵捕'], ['葉君璋', 'fld', 'rng', 2, '捕手出身'], ['郭建霖', 'fld', 'rng', 2, '內野防守'], ['陳江和', 'fld', 'rng', 2, '游擊名將'], ['王勝偉', 'fld', 'rng', 2, '守備美技'], ['黃忠義', 'fld', 'rng', 1, '外野守備'],
  ['黃甘霖', 'run', 'sp', 3, '盜壘王'], ['張建銘', 'run', 'sp', 2, '飛毛腿'], ['林哲瑄', 'run', 'sp', 2, '外野快腿'], ['張正偉', 'run', 'sp', 1, '跑壘積極'],
  ['王建民', 'pit', 'ctl', 3, '伸卡球、滾地球'], ['謝長亨', 'pit', 'ctl', 3, '名投手教練'], ['許銘傑', 'pit', 'ctl', 2, '旅日控球'], ['倪福德', 'pit', 'ctl', 1, '左投控球'], ['蔡仲南', 'pit', 'ctl', 1, '穩健型'],
  ['郭泓志', 'pit', 'vel', 3, '火球左投'], ['曹錦輝', 'pit', 'vel', 2, '速球'], ['林英傑', 'pit', 'vel', 2, '三振能力'], ['林岳平', 'pit', 'vel', 1, '終結者'],
  ['潘威倫', 'con', 'ssta', 3, '耐投的熊貓'], ['陽建福', 'con', 'ssta', 2, '大局數'], ['黃欽智', 'con', 'ssta', 1, '長中繼'],
  /* 2026/12/15 加教練（夢幻台灣大聯盟 12 隊，原本 32 位一下就被搶光）：只往後加，原本的編號不變 */
  ['林益全', 'bat', 'sk', 3, '打擊王'], ['陳連宏', 'bat', 'sk', 2, '左打好手'], ['潘武雄', 'bat', 'sk', 2, '安打機器'], ['曾豪駒', 'bat', 'sk', 1, '內野工兵'],
  ['陳致遠', 'bat', 'pw', 2, '強打外野'], ['羅國輝', 'bat', 'pw', 2, '長打砲手'], ['蔣智賢', 'bat', 'pw', 1, '左打砲手'], ['鄭兆行', 'bat', 'pw', 1, '指定打擊'],
  ['許峰賓', 'fld', 'rng', 2, '游擊手'], ['陳鏞基', 'fld', 'rng', 2, '內野守備'], ['馮勝賢', 'fld', 'rng', 2, '外野美技'], ['陳峰民', 'fld', 'rng', 1, '捕手出身'], ['鄭達鴻', 'fld', 'rng', 1, '外野守備'], ['王峻杰', 'fld', 'rng', 1, '外野守備'], ['陳瑞昌', 'fld', 'rng', 1, '內野守備'],
  ['張家浩', 'run', 'sp', 2, '速度型'], ['黃泰龍', 'run', 'sp', 2, '盜壘高手'], ['葉竹軒', 'run', 'sp', 2, '外野快腿'], ['姚冠瑋', 'run', 'sp', 1, '跑壘積極'], ['陳冠任', 'run', 'sp', 1, '外野快腿'], ['蔡建偉', 'run', 'sp', 1, '內野快腿'], ['沈鈺傑', 'run', 'sp', 1, '代跑專家'], ['林宗男', 'run', 'sp', 1, '跑壘指導'],
  ['陳偉殷', 'pit', 'ctl', 3, '旅外左投'], ['蔡英峰', 'pit', 'ctl', 1, '穩健右投'], ['羅錦龍', 'pit', 'ctl', 1, '旅美右投'], ['吳思佑', 'pit', 'ctl', 1, '控球指導'],
  ['林恩宇', 'pit', 'vel', 2, '左投火球'], ['陽耀勳', 'pit', 'vel', 2, '速球左投'], ['陳鴻文', 'pit', 'vel', 2, '中繼火球'],
  ['黃俊中', 'con', 'ssta', 2, '中繼鐵人'], ['王鏡銘', 'con', 'ssta', 2, '耐投右投'], ['許文雄', 'con', 'ssta', 2, '大局數左投'], ['張誌家', 'con', 'ssta', 2, '旅日右投'],
  ['林正豐', 'con', 'ssta', 1, '長中繼'], ['郭勇志', 'con', 'ssta', 1, '體能訓練'], ['耿伯軒', 'con', 'ssta', 1, '左投中繼'], ['廖于誠', 'con', 'ssta', 1, '中繼'], ['羅嘉仁', 'con', 'ssta', 1, '中繼']
]; const COACHES = (LG.coaches || COACH_LIST).map(([n, kind, spec, st, note], i) => ({ id: 'C' + (i + 1), n, kind, spec, st, note, ...COACH_TIER[st] }));
const coachOf = id => COACHES.find(c => c.id === id);
/* ---------- 交易 ---------- */
const TRADE_CASH = 300, TRADE_MAX = 3;
const DEADLINE_M = LG.deadline || 9;   // 這個月起禁止交易（MLB 版 8 月）
function monthWeek(day) { const m = monthOf(day), s = Math.ceil((m - LG.m0) * DAYS / LG.months); return { m, w: weekOf(day) - weekOf(s) + 1 }; }
function dayText(day) { const mw = monthWeek(day); return `${mw.m} 月第 ${mw.w} 週第 ${day % WEEK + 1} 場`; }   // 一週只有 4 場，用「第幾場」避免跟一週七天搞混
function tradeOpen(L) { return (L.phase === 'regular' && monthOf(L.day) < DEADLINE_M) || (L.phase === 'offseason' && L.off && L.off.step === 'raise'); }
function tradeKey(L) { return L.phase === 'offseason' ? `${L.year}-off` : `${L.year}-${weekOf(L.day)}`; }
let TAL = null, LGC = null;
function freshTal() { TAL = new Map(); LGC = null; }
function lgPerf(L) {
  if (LGC) return LGC;
  let w = 0, pa = 0, r = 0, outs = 0;
  for (const id in L.stats || {}) { const x = L.stats[id], p = L.pl[id]; if (!p) continue;
    if (p.kind === 'F' && x.ab) { const n = x.ab + (x.bb || 0), d = x.d || 0; w += 0.7 * (x.bb || 0) + 0.9 * (x.h - d - x.hr) + 1.25 * d + 2 * x.hr; pa += n; }
    if (p.kind === 'P' && x.outs) { r += E.ern(x); outs += x.outs; } }
  return (LGC = { w: pa ? w / pa : 0.33, era: outs ? r * 27 / outs : 4.5 });
}
/* 電腦眼中的球員實力：能力分數為主，本季成績好壞最多 ±8 */
function talent(L, id) {
  if (!TAL) freshTal();
  if (TAL.has(id)) return TAL.get(id);
  const p = L.pl[id], x = (L.stats || {})[id], lg = lgPerf(L); let adj = 0;
  if (x && p.kind === 'F' && x.ab) { const n = x.ab + (x.bb || 0), d = x.d || 0, w = (0.7 * (x.bb || 0) + 0.9 * (x.h - d - x.hr) + 1.25 * d + 2 * x.hr) / n; adj = Math.max(-8, Math.min(8, (w / lg.w - 1) * 40)) * Math.min(1, n / 150); }
  if (x && p.kind === 'P' && x.outs) { const era = E.ern(x) * 27 / x.outs; adj = Math.max(-8, Math.min(8, (lg.era / Math.max(era, 0.5) - 1) * 16)) * Math.min(1, x.outs / 150); }
  const v = scoreOf(p) + adj; TAL.set(id, v); return v;
}
const ageWorth = a => a == null ? 1 : a <= 24 ? 1.08 : a <= 30 ? 1 : a <= 32 ? 0.92 : a <= 35 ? 0.8 : 0.65;   // 年輕有未來、老將會退步
/* 價值隨實力加速成長：兩個普通球員換不到一個球星 */
const worthOf = (L, id) => 100 * Math.pow(Math.max(talent(L, id), 5) / (L.pl[id].kind === 'F' ? 64 : 75), 2.2) * (injured(L, id) ? 0.75 : 1) * ageWorth(L.pl[id].age);
/* 整隊的價值：先發最重要，板凳遞減 */
function teamVal(L, ids) {
  const F = ids.filter(id => L.pl[id].kind === 'F').sort((a, b) => talent(L, b) - talent(L, a));
  const P = ids.filter(id => L.pl[id].kind === 'P').sort((a, b) => talent(L, b) - talent(L, a));
  let v = 0;
  const ci = F.findIndex(id => L.pl[id].pos.includes('C'));
  if (ci >= 0) v += worthOf(L, F[ci]); else v -= 400;
  F.filter((_, i) => i !== ci).forEach((id, i) => { v += worthOf(L, id) * (i < 8 ? 1 : i < 11 ? 0.35 : 0.1); });
  const sp = P.filter(id => spOK(L, id)).slice(0, 5);
  sp.forEach(id => { v += worthOf(L, id); });
  if (sp.length < 4) v -= 150 * (4 - sp.length);
  P.filter(id => !sp.includes(id)).forEach((id, i) => { v += worthOf(L, id) * (i < 3 ? 0.55 : 0.15); });
  return v;
}
function teamMode(L, t) {
  if (L.phase !== 'regular' || L.day < 12) return 'mid';
  const r = standingsOrder(L, 'year').indexOf(t);
  return r <= 1 ? 'win' : r >= 4 ? 'build' : 'mid';
}
const MODE_N = { win: '爭冠', mid: '觀望', build: '重建' };
function cashRate(L, t) {   // 1 萬元值多少「價值」
  const T = L.teams[t], m = teamMode(L, t); let k = 0.35;
  if (T.cash < 800) k *= 1.6; else if (T.cash > 2000) k *= 0.75;
  if (m === 'build') k *= 1.25; if (m === 'win') k *= 0.85;
  return k;
}
const weeksLeft = L => L.phase === 'regular' ? Math.max(1, (DAYS - L.day) / WEEK) : DAYS / WEEK;
/* t 隊送出 out、拿到 inn、收到 cash 萬（負的就是付錢）後，自己覺得賺多少 */
function tradeGain(L, t, out, inn, cash) {
  const T = L.teams[t], m = teamMode(L, t), pf = m === 'win' ? 1.1 : m === 'build' ? 0.9 : 1;
  const after = T.roster.filter(id => !out.includes(id)).concat(inn);
  const dv = (teamVal(L, after) - teamVal(L, T.roster)) * pf;
  const dsal = inn.reduce((a, id) => a + L.sal[id], 0) - out.reduce((a, id) => a + L.sal[id], 0);
  return dv + (cash - dsal / 4 * weeksLeft(L)) * cashRate(L, t);
}
function hash(a, b, c) { let h = 2166136261; for (const x of [a, b, c]) { h ^= x; h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }
/* 電腦要賺多少才答應：送出去的越值錢，要求越高；每週心情不同 */
function tradeThr(L, t, out) {
  const mood = 0.8 + 0.5 * hash(L.year, L.phase === 'offseason' ? 99 : weekOf(L.day), t + 7);
  return (6 + 0.06 * out.reduce((a, id) => a + worthOf(L, id), 0)) * mood;
}
/* a 送 outA 給 b、b 送 outB 給 a，a 另外付 b cash 萬（負數代表 b 付 a） */
function tradeCheck(L, a, b, outA, outB, cash) {
  if (!tradeOpen(L)) return L.phase === 'regular' ? '9 月起禁止交易' : '現在不能交易';
  if (a === b) return '不能跟自己交易';
  if (outA.length > TRADE_MAX || outB.length > TRADE_MAX) return `每邊最多 ${TRADE_MAX} 位球員`;
  if (!outA.length && !outB.length) return '至少要放一位球員';
  if (Math.abs(cash) > TRADE_CASH) return `現金最多 ${TRADE_CASH} 萬`;
  const A = L.teams[a], B = L.teams[b];
  for (const [T, ids] of [[A, outA], [B, outB]]) for (const id of ids) {
    if (!T.roster.includes(id)) return '球員已不在隊上';
    if (L.pl[id].trd === L.year) return `${L.pl[id].n} 這季剛交易過來，不能再交易`;
  }
  if (cash > 0 && A.cash < cash) return `${A.name}現金不夠`;
  if (cash < 0 && B.cash < -cash) return `${B.name}現金不夠`;
  for (const [t, T, out, inn] of [[a, A, outA, outB], [b, B, outB, outA]]) {
    const r = T.roster.filter(id => !out.includes(id)).concat(inn), k = x => r.filter(id => L.pl[id].kind === x).length;
    if (k('F') > MAXF) return `${T.name}野手會超過 ${MAXF} 人`;
    if (k('P') > MAXP) return `${T.name}投手會超過 ${MAXP} 人`;
    if (r.length > MAXT) return `${T.name}名單會超過 ${MAXT} 人`;
    if (k('F') < MINF) return `${T.name}野手會少於 ${MINF} 人`;
    if (k('P') < MINP) return `${T.name}投手會少於 ${MINP} 人`;
    if (!r.some(id => L.pl[id].kind === 'F' && L.pl[id].pos.includes('C'))) return `${T.name}會沒有捕手`;
    if (r.filter(id => L.pl[id].fr).length > FOREIGN_MAX) return `${T.name}洋將會超過 ${FOREIGN_MAX} 人`;
    { const np = r.reduce((s, id) => s + L.sal[id], 0), lim = capFor(L, t);   // 月薪會增加的那邊不能超過上限（豪華稅：玩家到硬上限）
      if (np > lim && np > payroll(L, t)) return `${T.name}月薪會超過${LUX ? '硬上限' : '上限'} ${lim} 萬`; }
  }
  return '';
}
function doTrade(L, a, b, outA, outB, cash) {
  const mv = (from, to, id) => {
    const F = L.teams[from], T = L.teams[to];
    F.roster.splice(F.roster.indexOf(id), 1); T.roster.push(id); L.own[id] = to; L.pl[id].trd = L.year;
    if (F.tier && F.tier[id] != null) { T.tier = T.tier || {}; T.tier[id] = F.tier[id]; delete F.tier[id]; }
    if (F.raise && F.raise[id] != null) { T.raise = T.raise || {}; T.raise[id] = F.raise[id]; delete F.raise[id]; }
    for (const k in F.spx || {}) F.spx[k] = F.spx[k].filter(x => x !== id);
  };
  outA.forEach(id => mv(a, b, id)); outB.forEach(id => mv(b, a, id));
  if (cash) {
    const pay = cash > 0 ? a : b, get = cash > 0 ? b : a, c = Math.abs(cash);
    L.teams[pay].cash = r1(L.teams[pay].cash - c); L.teams[get].cash = r1(L.teams[get].cash + c);
    finAdd(L, pay, 'o', 'trade', c); finAdd(L, get, 'i', 'trade', c);
  }
  for (const t of [a, b]) { if (t !== L.human) { autoLineup(L, t); autoRotation(L, t); } fixRoster(L, t); }
  const nm = ids => ids.map(id => L.pl[id].n).join('、');
  const side = (ids, c) => [ids.length ? nm(ids) : '', c > 0 ? `現金 ${c} 萬` : ''].filter(Boolean).join('＋') || '（無）';
  const text = `交易：${L.teams[a].name}以 ${side(outA, cash)} 換${L.teams[b].name}的 ${side(outB, -cash)}`;
  addNews(L, text, a === L.human || b === L.human ? 'good' : '');
  (L.trades = L.trades || []).unshift({ y: L.year, d: L.day, a, b, outA: outA.slice(), outB: outB.slice(), cash, text });
  if (L.trades.length > 40) L.trades.length = 40;
  freshTal();
}
/* 玩家提出交易：每週一次，不管成不成 */
function tradeAsk(L, b, give, get, cash) {
  freshTal();
  const a = L.human, T = L.teams[a];
  if (T.trKey === tradeKey(L)) return { err: '這週已經提過交易了，下週再來' };
  const e = tradeCheck(L, a, b, give, get, cash); if (e) return { err: e };
  if (get.length && !acqOK(L, a)) return { err: ACQ_MSG };
  const g = tradeGain(L, b, get, give, cash), thr = tradeThr(L, b, get) + 0.05 * (L.diff || 0) * get.reduce((a, id) => a + worthOf(L, id), 0);   // 困難／地獄：電腦要多賺 5%／10% 才答應
  T.trKey = tradeKey(L);
  let res;
  if (g >= thr) { doTrade(L, a, b, give, get, cash); if (get.length) acqMark(L, a); res = { ok: true }; }
  else {
    const need = Math.ceil((thr - g) / cashRate(L, b) / 10) * 10;
    if (need <= 150) res = { ok: false, lv: 'close', need, room: cash + need <= TRADE_CASH && T.cash >= cash + need };
    else if (need <= 450) res = { ok: false, lv: 'far' };
    else res = { ok: false, lv: 'no' };
  }
  T.trLast = Object.assign({ key: T.trKey, b, give: give.slice(), get: get.slice(), cash }, res);
  return res;
}
/* 找球隊最弱的位置：打線先發最弱的守位，或輪值最弱的先發 */
function weakSpot(L, t) {
  const T = L.teams[t]; if (!T.lu) return null;
  let best = null;
  for (const k of E.SLOTS) { const id = T.lu.field[k]; if (!id) continue; const v = talent(L, id) - 64; if (!best || v < best.v) best = { kind: 'F', pos: k, id, v }; }
  for (const id of T.rot || []) { const v = talent(L, id) - 75; if (!best || v < best.v) best = { kind: 'P', pos: 'SP', id, v }; }
  return best;
}
const fits = (L, id, w) => { const p = L.pl[id]; return w.kind === 'R' ? p.kind === 'P' : w.kind === 'P' ? p.kind === 'P' && spOK(L, id) : p.kind === 'F' && (w.pos === 'DH' || p.pos.includes(w.pos)); };
/* t 想要 o 的 x：找出 t 最划算、o 也願意的條件 */
function buildOffer(L, t, o, x, human) {
  const T = L.teams[t], mine = T.roster.filter(id => L.pl[id].trd !== L.year && id !== x);
  // 對方最想要的 6 位＋薪水最高的 4 位（用來對齊薪資上限）
  const want0 = mine.map(id => [id, tradeGain(L, o, [x], [id], 0)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);
  const rich = mine.filter(id => !want0.includes(id)).sort((a, b) => L.sal[b] - L.sal[a]).slice(0, 4);
  const cand = want0.concat(rich), pk = cand.map(id => [id]);
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) pk.push([cand[i], cand[j]]);
  let best = null;
  const rO = cashRate(L, o), rT = cashRate(L, t);
  for (const p of pk) {
    const gO0 = tradeGain(L, o, [x], p, 0), want = human ? 0.04 * worthOf(L, x) + 3 : tradeThr(L, o, [x]);
    let c = Math.ceil((want - gO0) / rO / 10) * 10; const cap = human ? 150 : TRADE_CASH; c = Math.max(-cap, Math.min(cap, c));
    if (gO0 + c * rO < want) continue;
    if (tradeCheck(L, t, o, p, [x], c)) continue;
    const gT = tradeGain(L, t, p, [x], -c);
    if (gT > 4 && (!best || gT > best.g)) best = { give: p, get: [x], cash: c, g: gT };
  }
  return best;
}
function shopFor(L, t, pool) {   // 依弱點挑一個目標
  const w = weakSpot(L, t); if (!w) return null;
  const cur = talent(L, w.id);
  const tg = pool.filter(id => fits(L, id, w) && talent(L, id) > cur + 8 && L.pl[id].trd !== L.year).sort((a, b) => talent(L, b) - talent(L, a)).slice(0, 4);
  for (const x of tg) { const o = L.own[x], off = buildOffer(L, t, o, x, o === L.human); if (off) return Object.assign(off, { t, o, w }); }
  return null;
}
const POS_N = { C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外野', CF: '中外野', RF: '右外野', DH: '指定打擊', SP: '先發投手' };
/* 地獄電腦：每週跟全聯盟比，找出自己最弱的守位、先發輪值、牛棚王牌，優先用自由球員補，再找電腦球隊交易 */
function hellWeak(L, t) {
  const lg = {}, add = (k, v) => (lg[k] = lg[k] || []).push(v);
  const bp = T => T.roster.filter(id => L.pl[id].kind === 'P' && !(T.rot || []).includes(id) && !injured(L, id)).sort((a, b) => talent(L, b) - talent(L, a))[0];
  L.teams.forEach(T => { if (!T.lu) return; for (const k of E.SLOTS) if (T.lu.field[k]) add(k, talent(L, T.lu.field[k])); for (const id of T.rot || []) add('SP', talent(L, id)); const r = bp(T); if (r) add('RP', talent(L, r)); });
  const avg = k => (lg[k] || [0]).reduce((a, b) => a + b, 0) / Math.max(1, (lg[k] || []).length);
  const T = L.teams[t], out = [];
  if (!T.lu) return out;
  for (const k of E.SLOTS) { const id = T.lu.field[k]; if (id) out.push({ kind: 'F', pos: k, id, v: talent(L, id) - avg(k) }); }
  for (const id of T.rot || []) out.push({ kind: 'P', pos: 'SP', id, v: talent(L, id) - avg('SP') });
  const r = bp(T); if (r) out.push({ kind: 'R', pos: 'RP', id: r, v: talent(L, r) - avg('RP') });
  return out.sort((a, b) => a.v - b.v);
}
function hellShop(L, t) {
  if (!hellAI(L, t, 'shop') || !acqOK(L, t)) return;
  const T = L.teams[t];
  const pg = purg(L);   // 煉獄：看最弱的 3 個位置、差一點就補、好一點就簽
  for (const w of hellWeak(L, t).slice(0, pg ? 3 : 2)) {
    if (w.v > (pg ? -1 : -3)) break;   // 已經不輸聯盟平均太多
    const cur = talent(L, w.id), kind = w.kind === 'F' ? 'F' : 'P';
    // 1. 自由球員：比現在的人好 6 以上、簽得下（必要時放掉同類型最弱的板凳）
    const fa = L.free.filter(id => fits(L, id, w) && talent(L, id) > cur + (pg ? 3 : 6) && !(L.relWeek && L.relWeek[id] === weekOf(L.day)) && !(L.pl[id].fr && foreignCnt(L, t) >= FOREIGN_MAX) && T.cash > L.sal[id] * 4 + 300).sort((a, b) => talent(L, b) - talent(L, a));
    for (const x of fa.slice(0, 3)) {
      if (cntK(L, t, kind) >= (kind === 'F' ? TGTF : TGTP) || payroll(L, t) + L.sal[x] > capFor(L, t)) {
        const keep = new Set([...Object.values(T.lu.field), ...(T.rot || [])]);
        const cut = T.roster.filter(id => L.pl[id].kind === kind && !keep.has(id) && !(kind === 'F' && L.pl[id].pos.includes('C') && T.roster.filter(y => L.pl[y].pos && L.pl[y].pos.includes('C')).length <= 2)).sort((a, b) => talent(L, a) - talent(L, b))[0];
        if (!cut || talent(L, cut) >= talent(L, x) - (pg ? 3 : 6) || payroll(L, t) - L.sal[cut] + L.sal[x] > capFor(L, t)) continue;
        release(L, t, cut);
        if (signFree(L, t, x)) { addNews(L, `${T.name}釋出 ${L.pl[cut].n}，簽下自由球員 ${L.pl[x].n} 補強${POS_N[w.pos] || '牛棚'}`); autoLineup(L, t); return; }
      } else if (signFree(L, t, x)) { addNews(L, `${T.name}簽下自由球員 ${L.pl[x].n} 補強${POS_N[w.pos] || '牛棚'}`); autoLineup(L, t); return; }
    }
    // （試過主動找電腦球隊交易：模擬勝率反而下降約 3%，交易交給一般的電腦交易流程）
  }
}
/* 每週：電腦之間交易、電腦找玩家談 */
function cpuTradeWeek(L) {
  freshTal();
  if (L.offer) { L.offer = null; }
  if (L.phase === 'regular' && L.day >= 8) TIDX().forEach(t => { if (t !== L.human) hellShop(L, t); });
  if (!tradeOpen(L) || L.phase !== 'regular' || L.day < 8) return;
  L.trN = L.trN || {}; const n = L.trN[L.year] || 0;
  if (n < 8 && rnd(L) < 0.3) {
    // 12/10 修正：原本假設玩家一定是第 0 隊，玩家選了別隊時，電腦之間的交易會把玩家的球員交易掉
    const cpu = TIDX().filter(o => o !== L.human), t = cpu[ri(L, cpu.length)], pool = []; for (const o of cpu) if (o !== t) pool.push(...L.teams[o].roster);
    const off = shopFor(L, t, pool);
    if (off) { doTrade(L, t, off.o, off.give, off.get, off.cash); L.trN[L.year] = n + 1; }
  }
  if (rnd(L) < 0.45) {
    const cpu = TIDX().filter(o => o !== L.human), t = cpu[ri(L, cpu.length)], off = shopFor(L, t, L.teams[L.human].roster.slice());
    if (off) { L.offer = { t, give: off.give, get: off.get, cash: off.cash, pos: off.w.pos, key: tradeKey(L) }; addNews(L, `${L.teams[t].name}想補強${POS_N[off.w.pos]}，向你提出交易，到「球隊管理」看看`, 'good'); }
  }
}
/* 玩家回覆電腦的提議（cash：電腦付給玩家的錢） */
function offerReply(L, yes) {
  const f = L.offer; if (!f) return { err: '提議已經過期' };
  L.offer = null;
  if (!yes) { addNews(L, `你婉拒了${L.teams[f.t].name}的交易提議`); return { ok: false }; }
  freshTal();
  const e = tradeCheck(L, f.t, L.human, f.give, f.get, f.cash); if (e) { L.offer = f; return { err: e }; }
  if (f.give.length && !acqOK(L, L.human)) { L.offer = f; return { err: ACQ_MSG }; }
  doTrade(L, f.t, L.human, f.give, f.get, f.cash); if (f.give.length) acqMark(L, L.human); return { ok: true };
}
/* ---------- 財務帳本：每週結一次帳 ---------- */
const FIN_IN = { gate: '門票基本收入', bat: '打擊表現', pit: '投手表現', play: '守備跑壘', clutch: '關鍵時刻', cheer: '啦啦隊加成', bonus: '獎金', trade: '交易收到現金', aid: '聯盟補助', diff: '電腦難度加成', bet: '賭場彩金', hb: '霸主挑戰獎金', shareIn: '收入分享（分配）', luxIn: '豪華稅分配' };
const FIN_OUT = { salF: '野手薪資', salP: '投手薪資', coach: '教練薪資', fac: '設備維護', build: '設備建置', cheer: '啦啦隊費用', scout: '球探費用', trade: '交易付出現金', share: '收入分享（繳交）', lux: '豪華稅', bet: '賭場下注', purg: '煉獄難度扣減' };
const PART_CAT = { supp: 'pit', nohit: 'pit', perfect: 'pit', k10: 'pit', cycle: 'bat', hr3: 'bat', hout: 'play', tout: 'play', dive: 'play', hold: 'play', base: 'gate', single: 'bat', xbh: 'bat', hr: 'bat', run: 'bat', gslam: 'bat', multi3: 'bat', multihr: 'bat', leadhr: 'bat', k: 'pit', qs: 'pit', cg: 'pit', sho: 'pit', save: 'pit', p123: 'pit', dp: 'play', sb: 'play', cs: 'play', walkoff: 'clutch', comeback: 'clutch', xwin: 'clutch', cheer: 'cheer' };
const r1 = v => Math.round(v * 10) / 10;
/* ---------- 投手體力（季賽） ----------
   投手不分先發、後援，看怎麼用（2026/12/08）：
   這場先發：每位打者 1 點；這場後援：每位打者 3 點；專注投球每位打者再多 3 點。
   恢復看「上一場出賽的角色」：上一場先發 → 休息第 1 天 +8、第 2 天 +10、第 3 天 +12…（有上場就中斷重算）；上一場後援 → 每天 +14。 */
let STA_MAX = 30; const STA_SP = 1, STA_RP = 1, STA_MIS = 0, FOCUS_STA = 3, FOCUS_UP = 2;   // 2026/12/22：後援也是每位打者 1 單位（畫面 3 點）
/* ---------- 投手體力（2026/12/22 統一） ----------
   不分先發、後援：體力上限 20–30（畫面 ×3＝60–90），每位打者都扣 3 點，得點圈 +1、專注 +2、省力 −1、被纏鬥 +3。
   恢復看最近怎麼被使用：每天 +30（手感 ±，見 staRecover）；上一場扣超過 45 點，隔天每多扣 3 點就少回 3 點（最多少回 15，也就是最少 +15）。2026/12/22 整季模擬後由 +15 調成 +30。
   連投：連續第 3 天上場每位打者多扣 2 點、控球球威 −2；連續 3 天都投了，第 4 天不能上場。
   舊資料的體力（先發 24–35、後援 20–32 這種）依各自的高低換算到 20–30（staFix）。 */
const STA_LO = 20, STA_HI = 30, STA_DAY = 10, STA_HEAVY = 15, CONS_MAX = 3;
function staFix1(L, p) {
  if (p.kind !== 'P' || p.staV === 2 || p.mx == null) return;
  if (!L.staR) L.staR = { S: [24, 35], R: [20, 32] };
  const k = p.role === '先發' ? 'S' : 'R', [lo, hi] = L.staR[k], conv = v => r3(STA_LO + Math.max(0, Math.min(1, (v - lo) / Math.max(1e-9, hi - lo))) * (STA_HI - STA_LO)), old = p.mx, nw = conv(old);
  p.mx0 = old; p.mx = nw; p.ssta = nw; if (p.base) p.base.ssta = nw;
  if (p.pg0 && p.pg0.ssta != null) p.pg0.ssta = conv(p.pg0.ssta);
  if (L.sta && L.sta[p.id] != null) L.sta[p.id] = r3(Math.min(nw, L.sta[p.id] * nw / Math.max(1e-9, old)));
  p.staV = 2;
}
function staFix(L) {
  const ps = []; for (const id in L.pl) { const p = L.pl[id]; if (p.kind === 'P' && p.staV !== 2 && p.mx != null) ps.push(p); }
  if (!ps.length) return;
  if (!L.staR) {   // 第一次換算：記下這個聯盟原本先發、後援體力的範圍（之後的新秀、洋將照同一個範圍換算）
    const R = { S: [Infinity, -Infinity], R: [Infinity, -Infinity] };
    for (const p of ps) { const k = p.role === '先發' ? 'S' : 'R'; R[k][0] = Math.min(R[k][0], p.mx); R[k][1] = Math.max(R[k][1], p.mx); }
    for (const k of ['S', 'R']) if (!(R[k][1] > R[k][0])) R[k] = k === 'S' ? [24, 35] : [20, 32];
    L.staR = R;
  }
  for (const p of ps) staFix1(L, p);
}
const consDays = (L, id) => L.rest && L.rest[id] === 0 ? ((L.cons && L.cons[id]) || 0) : 0;   // 到昨天為止連續幾天有上場投球
const relBump = v => Math.max(v, Math.min(STA_MAX, Math.round(20 + (v - 12) * 0.75)));   // 牛棚投手原本 12～20 → 20～26
function staCost(L, t, id, started) { return started ? STA_SP : STA_RP; }
const lastRole = (L, id) => (L.role && L.role[id]) || (L.own[id] != null && L.teams[L.own[id]].rot.includes(id) ? 'S' : 'R');   // 還沒出賽過：輪值裡的當先發
/* 2026/12/11：每天恢復另外隨機 ±2 點（畫面點數；後援 ±6），再依今天的手感：🔥 +4、😊 +2、😐 0、😟 −2、🥶 −4（後援 ×3）。手感在比賽結束後先更新，所以用的是新的手感 */
const FORM_REC = [0, -4, -2, 0, 2, 4];
// 2026/12/22：上一場扣超過 15（畫面 45）的部分，隔天每多 1 就少回 1（畫面每多扣 3 少回 3），最多少回一半
const staDay1 = (L, id, r) => r === 1 && L.use ? STA_DAY - Math.min(STA_DAY / 2, Math.max(0, (L.use[id] || 0) - STA_HEAVY)) : STA_DAY;
function staRecover(L, id) {   // 2026/12/22：每天 +10（畫面 30），上一場扣超過 45 點隔天漸進少回（最多 −15）；手感 ± 見 FORM_REC
  const r = L.rest[id] || 1, base = staDay1(L, id, r);
  const x = ri(L, 5) - 2 + FORM_REC[formOf(L, id).lv || 3], bonus = x / 3;   // 內部點數：畫面點數 ÷ 3
  return Math.max(0, Math.round((base + bonus) * 3) / 3);
}
const staNext = (L, id) => { const r = (L.rest[id] || 0) + 1; return Math.round(3 * staDay1(L, id, r)); };   // 明天沒上場的話大約回幾點（畫面點數，不含手感）
const RP_REC = 14;   // 上一場後援：每天恢復 14
/* 輪值進出：季中改過之後要等一週（4 場）才能再改 */
function rotLock(L, t, id) { return 0; }   // 體力恢復改看上一場角色，輪值隨時可以改
function rotSet(L, t, id, on) {
  const T = L.teams[t]; if (rotLock(L, t, id)) return false;
  if (on) { if (T.rot.includes(id) || T.rot.length >= 7) return false; T.rot.push(id); }
  else { if (!T.rot.includes(id) || T.rot.length <= 3) return false; T.rot.splice(T.rot.indexOf(id), 1); T.rotI = T.rotI % T.rot.length; }
  if (L.phase === 'regular' || L.phase === 'playoff' || L.phase === 'tiebreak') (T.rotT = T.rotT || {})[id] = L.day;
  return true;
}
function finAdd(L, t, side, cat, amt) {
  const T = L.teams[t]; if (!amt) return;
  const c = T.fcur = T.fcur || { i: {}, o: {}, g: 0, w: 0 };
  c[side][cat] = r1((c[side][cat] || 0) + amt);
}
function finClose(L, t, label) {
  const T = L.teams[t], c = T.fcur || { i: {}, o: {}, g: 0, w: 0 };
  (T.fin = T.fin || []).push({ y: L.year, wk: label || weekOf(L.day - 1), ph: L.phase, cash: r1(T.cash), i: c.i, o: c.o, g: c.g, w: c.w });
  const finMax = t === L.human ? 120 : 40;   // 2026/12/15：存檔太大（手機空間不夠）→ 玩家留約 4 季、電腦隊留約 1 季
  if (T.fin.length > finMax) T.fin.splice(0, T.fin.length - finMax);
  T.fcur = { i: {}, o: {}, g: 0, w: 0 };
}
/* ---------- 年齡：30 歲為基準 ---------- */
function estAge(p) {   // 沒有真實年齡資料：依球員編號估一個固定的年齡（星級高的稍微年長）
  let h = 7; for (const c of String(p.id) + p.n) h = (Math.imul(h ^ c.charCodeAt(0), 2654435761)) >>> 0;
  const nx = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const u = (nx() + nx() + nx()) / 3;   // 三個均勻數平均，接近常態
  const base = p.fr || p.tm === '洋將' ? 29 : 27.5 + ((p.st || 1) >= 4 ? 1.5 : 0);
  return Math.max(20, Math.min(38, Math.round(base + (u - 0.5) * 22)));
}
const REAL_AGE = {"陳傑憲":32,"范國宸":31,"陳晨威":28,"郭天信":26,"魔鷹":34,"張育成":30,"威克":34,"張政禹":26,"陳文杰":28,"李凱威":28,"蘇智傑":31,"王順和":24,"潘傑楷":32,"曾頌恩":26,"宋晟睿":23,"江坤宇":25,"張祐銘":29,"張仁瑋":23,"林政華":24,"林澤彬":27,"林立":30,"劉基鴻":25,"陳聖平":25,"張士綸":21,"陳重羽":30,"林子偉":32,"曾子祐":22,"邱智呈":25,"朱迦恩":25,"王威晨":34,"朱育賢":34,"梁家榮":31,"林岳谷":24,"拿莫.伊漾":27,"王念好":21,"藍寅倫":36,"馬傑森":24,"張肇元":28,"林子豪":24,"吳念庭":33,"廖永詮":20,"道威聖":31,"孔念恩":22,"王博玄":26,"申皓瑋":28,"高聖恩":25,"永田颯太郎":25,"李宗賢":32,"王柏融":32,"黃韋盛":27,"岳政華":25,"葉子霆":28,"劉俊緯":21,"張皓崴":21,"周佳樂":26,"王正棠":30,"許庭綸":20,"岳東華":30,"張志豪":39,"陳俊秀":37,"何品室融":20,"林志綱":27,"廖健富":27,"林書逸":33,"紀慶然":24,"陳子豪":30,"林祖傑":35,"曾昱磬":23,"童堉誠":26,"李勛傑":21,"宋柏翰":20,"林培緯":22,"林瑞鈞":25,"張偉聖":28,"王苡丞":23,"董子恩":23,"詹子賢":32,"李丞齡":25,"劉時豪":35,"吉力吉撈.鞏冠":32,"高宇杰":28,"湯家豪":26,"戴培峰":26,"顏郁軒":26,"林泓弦":20,"池恩齊":22,"成晉":27,"石翔宇":29,"許哲晏":28,"李聖裕":29,"劉貴元":24,"邱文佑":18,"張洺瑀":27,"田子杰":22,"陳鏞基":42,"歐晉":29,"林泓育":40,"郭阜林":35,"林承飛":29,"黃鈞麟":22,"張翔":23,"許書誠":18,"李展毅":23,"許賀捷":23,"葉保弟":27,"余德龍":38,"陳佳樂":22,"張閔勛":31,"劉子杰":23,"宋嘉翔":21,"曾冠傑":20,"杜禹鋒":21,"董順傑":22,"嚴宏鈞":29,"游承勳":19,"張趙紘":20,"鍾玉成":23,"林智平":39,"瑪仕革斯．俄霸律尼":29,"張育豪":19,"陳真":27,"辛元旭":27,"張進德":33,"高捷":23,"高國麟":33,"邦力多":30,"林岱安":34,"劉俊豪":24,"蔡佳諺":23,"陳柏凱":18,"許基宏":33,"林吳晉瑋":24,"徐紹予":20,"楊祥禾":23,"王政順":29,"徐博瑋":25,"陳統恩":24,"郭永維":38,"董秉軒":28,"杜家明":30,"朱盟":19,"顏清浤":25,"黃劼希":22,"林家鋐":24,"黃秉揚":23,"吳柏萱":22,"陳致嘉":24,"陳世嘉":23,"顏采丞":22,"林靖凱":25,"何恆佑":24,"黃靖哲":18,"林佳緯":21,"陳重廷":30,"柯育民":28,"余羿賢":22,"吳柏賢":19,"林辰勳":24,"曾聖安":20,"林孝程":26,"張祐嘉":23,"黃柏豪":29,"蔣少宏":28,"陳思仲":25,"姚冠瑋":30,"張奕":32,"廖任磊":32,"李振昌":39,"王維中":34,"陳冠宇":35,"王躍霖":35,"陳韻文":30,"胡智爲":32,"黃子鵬":32,"郭俊麟":34,"張景淯":26,"曾仁和":31,"黃暐傑":32,"布雷克":31,"林禹叡":22,"冉皓燐":24,"周委宏":23,"鄭鈞澤":18,"陳九登":21,"胡孟智":20,"邱勝宥":24,"豊暐":26,"毛英傑":23,"蔣銲":33,"曾峻岳":24,"威能帝":32,"喬登":27,"勝騎士":31,"坎南":37,"鈴木駿輔":28,"李欣穎":25,"銳力獅":29,"鋼龍":36,"艾速特":33,"呂彥青":30,"艾菩樂":33,"梅賽鍶":32,"羅戈":29,"王偉軒":28,"德保拉":38,"林詔恩":22,"周彥農":21,"陳克羿":26,"鍾允華":22,"魔力藍":33,"威鳳山":36,"魔神龍":29,"林凱威":30,"悍里歐":28,"蘇俊璋":27,"林子崴":24,"黃群":23,"許峻暘":28,"菲力士":36,"劉予承":24,"獅帝芬":32,"陳仕朋":28,"曾家輝":23,"瑪帝斯":27,"鄭浩均":28,"余謙":25,"江忠城":36,"李超":26,"陳柏清":27,"李軍":20,"李吳永勤":28,"陳禹勳":37,"髙塩將樹":37,"李建勳":29,"鄭澔":24,"陳品宏":21,"王志煊":24,"陳冠偉":29,"陳冠穎":22,"林子昱":32,"韋宏亮":20,"王浩原":30,"莊昕諺":25,"江國豪":28,"趙璟榮":28,"李其峰":28,"郭郁政":28,"王柏傑":21,"陳正毅":26,"陳琥":28,"邱駿威":23,"游竣宥":22,"曾品洋":27,"江承諺":31,"吳俊偉":27,"楊強森":23,"王伯洋":26,"石梓霖":21,"邱浩鈞":35,"呂偉晟":26,"劉家翔":22,"賴胤豪":21,"伍鐸":39,"伍立辰":24,"廖乙忠":30,"張瑞麟":34,"黃竣彥":32,"李東洺":26,"魏碩成":29,"許育銘":27,"辛俊昇":22,"陳宇宏":25,"王凱程":34,"蔡齊哲":30,"呂詠臻":27,"舒治浩":21,"高偉強":26,"吳承諭":29,"施子謙":31,"謝榮豪":35,"李柏毓":20,"王鏡銘":40,"鄧朝駿":24,"盧冠宇":24,"賴鴻誠":38,"王定穎":30,"張宥謙":19,"林鋅杰":27,"曹祐齊":23,"林栚呈":26,"伍祐城":22};   // 2026 球季的真實年齡（中職官網生日為主，另參考 Baseball-Reference、維基百科）；查不到的用估計值
function ageFix(L) {
  const upd = L.ageV !== 2;   // 舊存檔：把估計年齡換成真實年齡（依目前季數補上）
  for (const id in L.pl) { const p = L.pl[id]; const real = !LGD && p.rookie == null && !String(p.id).startsWith('SX') && REAL_AGE[p.n];   // 夢幻聯盟的年齡照 Excel
    if (real && (p.age == null || upd)) p.age = real + (L.year - 1);
    else if (p.age == null) p.age = p.rookie != null || p.tag === '新秀' ? 20 : estAge(p); }
  L.ageV = 2;
}
/* 依年齡調整訓練的進步、退步機率 */
function ageRates(age, up, down) {   // 訓練只看進步（2026/12/08 起退步改成每月老化，見 ageDecline）
  if (age <= 30) return [up, 0];                          // 30 歲以下：正常進步
  if (age <= 35) return [up * 0.5, 0];                    // 31–35：進步機會減半
  return [0, 0];                                          // 36 以上：不會再進步
}
/* 訓練進步機會看「這項能力在聯盟裡的等級」：跟同類球員（野手或投手，含自由球員）比，數值越高越難再進步。
   後 25%：每週 20%；25–50%：12%；50–75%：7%；75–90%：3.5%；前 10%：1.5%。用排名分級，中職、夢幻聯盟、MLB 的刻度不同也能通用，整個聯盟變強時門檻也會跟著變高。 */
const TRAIN_UP = [[0.25, 0.20], [0.5, 0.12], [0.75, 0.07], [0.9, 0.035], [1.01, 0.015]];
const ER_TRAIN = 0.35;   // 失誤 1 點的差別很大（1–6），進步機會打 35 折
const trVal = (p, a) => a === 'rng' ? (p.hi - p.lo) / 2 : a === 'er' ? (p.kind === 'F' ? -E.erOf(p) : null) : a === 'ssta' ? p.mx : a === 'k' ? p.tb.K[1] - p.tb.K[0] + 1 : p[a];
let TR_CACHE = null;
function trainLevel(L, p, a, v) {   // 0＝最低、1＝最高：同類球員裡比這個數值低的比例
  if (!TR_CACHE || TR_CACHE.L !== L || TR_CACHE.day !== L.day || TR_CACHE.year !== L.year) TR_CACHE = { L, day: L.day, year: L.year, m: {} };
  const key = p.kind + a;
  let arr = TR_CACHE.m[key];
  if (!arr) { arr = TR_CACHE.m[key] = []; for (const id in L.pl) { const q = L.pl[id]; if (q.kind === p.kind && (L.own[id] != null || L.free.includes(id))) { const x = trVal(q, a); if (x != null) arr.push(x); } } arr.sort((x, y) => x - y); }
  if (!arr.length) return 0.5;
  let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < v) lo = mid + 1; else hi = mid; }
  return lo / arr.length;
}
/* 骰子上互相抵銷的兩組（技巧 vs 控球、力量 vs 球威）：用「跟聯盟平均差幾點」來分級，打者、投手用同一把尺（以打者那項的分散程度為準）。
   只看排名的話，球威擠在 2–15、力量散在 12–38，同樣 +1 點球威排名跳很多、力量幾乎不動，打者會比投手多長一倍，整個聯盟得分越來越高 */
const DIE_PAIR = { sk: 'sk', ctl: 'sk', pw: 'pw', vel: 'pw' };
const ncdf = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - q : q; };
function dieLevel(L, p, a, v) {
  if (!TR_CACHE || TR_CACHE.L !== L || TR_CACHE.day !== L.day || TR_CACHE.year !== L.year) TR_CACHE = { L, day: L.day, year: L.year, m: {} };
  const st = k => { const key = 'ms' + k; if (TR_CACHE.m[key]) return TR_CACHE.m[key]; const kind = k === 'ctl' || k === 'vel' ? 'P' : 'F', xs = [];
    for (const id in L.pl) { const q = L.pl[id]; if (q.kind === kind && (L.own[id] != null || L.free.includes(id))) xs.push(q[k]); }
    const m = xs.reduce((x, y) => x + y, 0) / Math.max(1, xs.length), sd = Math.sqrt(xs.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, xs.length)) || 1;
    return TR_CACHE.m[key] = [m, sd]; };
  const [m] = st(a), [, sd] = st(DIE_PAIR[a]);
  return ncdf((v - m) / sd);
}
function trainUp(L, p, a, v) { const lv = DIE_PAIR[a] ? dieLevel(L, p, a, v) : trainLevel(L, p, a, v); for (const [lim, r] of TRAIN_UP) if (lv < lim) return r; return 0.015; }
/* ---------- 每月老化（2026/12/08） ----------
   25 歲以下不退步；26–35 歲每個月每項能力有 4% 機會 −1；36 歲 5%、37 歲 6%，之後每老一歲再 +1%。
   野手：技巧、力量、跑速、肩膀、守備範圍；投手：控球、球威、體力上限、三振區。時光凍結艙的球員不會老化。 */
const agePct = age => age <= 25 ? 0 : age <= 35 ? 0.04 : 0.05 + 0.01 * (age - 36);   // 26–35：4%，36：5%，37：6%…
function ageDecline(L) {
  const frz = new Set(); for (const T of L.teams) for (const id of ((T.eqA && T.eqA.frz) || [])) frz.add(id);
  const mine = [];
  for (const id in L.pl) {
    const p = L.pl[id], mineP = purg(L) && L.own[id] === L.human, pr = mineP ? Math.min(0.5, agePct((p.age || 28) + PURG.ageShift) * PURG.ageK) : agePct(p.age || 28); if (!pr || frz.has(id)   // 煉獄：玩家的球員老化提早 2 歲、機率 ×1.5
       || (L.own[id] == null && !L.free.includes(id))) continue;
    let n = 0;
    const roll = () => rnd(L) < pr;
    if (p.kind === 'F') {
      for (const a of ['sk', 'pw', 'sp', 'ar']) if (p[a] > 0 && roll()) { p[a]--; n++; }
      if (roll() && p.hi - p.lo > 40) { if (rnd(L) < 0.5) p.lo++; else p.hi--; n++; }
      if (roll() && E.erOf(p) < 6) { p.er = E.erOf(p) + 1; n++; }   // 失誤也會隨年紀變多
    } else {
      for (const a of ['ctl', 'vel']) if (p[a] > 0 && roll()) { p[a]--; n++; }
      if (roll() && p.mx > 6) { p.mx = r3(Math.max(6, p.mx - (1 + ri(L, 3)) / 3)); if (L.sta[id] > p.mx) L.sta[id] = p.mx; n++; }   // 老化：畫面體力 −1～−3
      if (roll() && kShift(p, -1)) n++;
    }
    if (n) { p.grow = (p.grow || 0) - n; if (L.own[id] === L.human) mine.push(`${p.n} −${n}`); }
  }
  apply(L);
  if (mine.length) addNews(L, `月底老化：${mine.join('、')}`);
}
function tstatOf(L, t) {
  const A = L.tstat || (L.tstat = {});
  return A[t] || (A[t] = { g: 0, ab: 0, h: 0, d: 0, hr: 0, bb: 0, k: 0, sb: 0, cs: 0, r: 0, outs: 0, ra: 0, ph: 0, pbb: 0, pk: 0, phr: 0, pbf: 0, fo: 0, fs: 0 });
}
function tstatBackfill(L) {   // 舊存檔沒有球隊成績：用個人成績依「目前所屬球隊」加總（交易過的人會算到新球隊，所以標成約略值）
  if (L.tstat || !L.stats || !L.rec) return;
  L.tstat = {}; let any = 0;
  for (const [id, x] of Object.entries(L.stats)) {
    const t = L.own[id], p = L.pl[id]; if (t == null || !p) continue; const T = tstatOf(L, t); any = 1;
    if (p.kind === 'F') { T.ab += x.ab || 0; T.h += x.h || 0; T.d += x.d || 0; T.hr += x.hr || 0; T.bb += x.bb || 0; T.k += x.k || 0; T.sb += x.sb || 0; T.r += x.r || 0;
      for (const a of Object.values(x.fld || {})) { T.fo += a[0] + a[3]; T.fs += a[1] + a[2]; } }
    else { T.outs += x.outs || 0; T.ra += x.r || 0; T.er = (T.er || 0) + E.ern(x); T.ph += x.h || 0; T.pbb += x.bb || 0; T.pk += x.k || 0; }
  }
  for (let t = 0; t < L.teams.length; t++) { const R = L.rec.year[t]; tstatOf(L, t).g = R ? R.w + R.l : 0; }
  L.tstatApx = any ? 1 : 0;
}
function mgmtFix(L) {   // 舊存檔補欄位
  staFix(L);   // 2026/12/22 投手體力統一 60–90
  potInit(L);   // 2026/12/21 潛力等級
  if (LGD && LG.id === 'tw' && L.ageTw !== 1) {   // 2026/12/21 夢幻聯盟年齡重排（依出生年攤到 20–35）：舊存檔的原有球員改成新年齡＋已過的季數
    const A = {}; for (const q of LGD.fielders.concat(LGD.pitchers)) A[q.id] = q.age;
    for (const id in L.pl) { const p = L.pl[id]; if (A[id] != null && p.tag === '原有') p.age = A[id] + (L.year - 1); }
    L.ageTw = 1;
  }
  tstatBackfill(L);
  L.teams.forEach((T, t) => { const mx = t === L.human ? 120 : 40; if (T.fin && T.fin.length > mx) T.fin.splice(0, T.fin.length - mx); });   // 12/15 財報歷史瘦身
  if (L.staV === 2 && !L.sta35) {   // 12/10 先發體力上限 45 → 35：舊存檔的投手 28 以上照比例壓縮（45→35、32→30），28 以下不變
    const sq = v => v > 28 ? r3(28 + (v - 28) * 7 / 17) : v;
    for (const id in L.pl) { const p = L.pl[id]; if (p.kind !== 'P') continue;
      p.mx = sq(p.mx); if (p.ssta != null) p.ssta = sq(p.ssta); if (p.base && p.base.ssta != null) p.base.ssta = sq(p.base.ssta);
      if (L.sta[id] != null) L.sta[id] = Math.min(p.mx, L.sta[id]); }
    L.sta35 = 1;
  }
  E.centerPool(Object.values(L.pl).filter(p => p.kind === 'P'));   // 12/09 中線的球比較多：舊存檔的投手換算一次
  const nw = useScale(L);
  ageFix(L);
  if (!nw) for (const id in L.pl) if (L.pl[id].kind === 'F' && !L.pl[id].cap) { E.starCap(L.pl[id]); L.capNews = 1; }   // 頂級打者壓縮（舊存檔、新秀、洋將都只壓一次）；新球員庫照 Excel 原值
  if (nw && !L.uncap) {   // 12/08 第一版夢幻聯盟誤壓了頂級打者：把壓掉的量加回來（只做一次）
    const raw = {}; for (const f of LGD.fielders) raw[f.id] = f;
    for (const id in L.pl) { const p = L.pl[id], r = raw[id]; if (!p.cap || !r) continue; const c = E.starCap(Object.assign({}, r)); p.sk += r.sk - c.sk; p.pw += r.pw - c.pw; delete p.cap; }
    L.uncap = 1;
  }
  if (nw && LG.id === 'tw' && !L.padj) {   // 12/08 夢幻聯盟投手校正（控球 +3、球威 +7）：第一版存檔裡的原有投手補上（只做一次）
    for (const id in L.pl) { const p = L.pl[id]; if (p.kind !== 'P' || !String(id).startsWith('SW')) continue; p.ctl += 3; p.vel += 7; if (p.base) { p.base.ctl += 3; p.base.vel += 7; } }
    L.padj = 1;
  }
  if (!LGD) for (const id in L.pl) if (FOREIGN.includes(L.pl[id].n)) L.pl[id].fr = 1;   // 夢幻聯盟的洋將照 Excel 的球員身分
  L.rest = L.rest || {};
  if ((L.staV || 0) < 2) {   // 新體力制度：牛棚投手體力上限提高到 20 以上，全部最多 35
    for (const id in L.pl) { const p = L.pl[id]; if (p.kind !== 'P') continue;
      const b0 = p.base ? p.base.ssta : p.mx, d = p.role === '先發' ? 0 : relBump(b0) - b0;
      p.mx = Math.min(STA_MAX, p.mx + d); p.ssta = Math.min(STA_MAX, (p.ssta || p.mx) + d); if (p.base) p.base.ssta = Math.min(STA_MAX, p.base.ssta + d);
      if (L.sta[id] != null) L.sta[id] = Math.min(p.mx, L.sta[id] + d); }
    L.staV = 2;
  }
  L.teams.forEach((T, t) => {
    T.fac = T.fac || {}; T.coach = T.coach || {}; T.spx = T.spx || {}; T.revH = T.revH || [];
    T.eq = T.eq || { spa: 0, gym: 0, bat: 0 }; T.eqA = T.eqA || { spa: [], gym: [], bat: [] };
    for (const k of ['spa', 'gym']) if (T.fac[k] === true || T.fac[k] === false) { if (T.fac[k]) T.eq[k] += 2; delete T.fac[k]; }   // 舊的整隊設備換成 2 套
    for (const k in EQ) T.eqA[k] = (T.eqA[k] || []).filter(id => T.roster.includes(id)).slice(0, T.eq[k] || 0);
    if (T.cheer == null) T.cheer = !!(t === L.human && L.cheer);
    T.sub = T.sub || {}; T.eqWk = T.eqWk || {}; T.rotT = T.rotT || {};
    if (T.coach.pit && coachOf(T.coach.pit) && coachOf(T.coach.pit).kind === 'con') { T.coach.con = T.coach.pit; T.spx.con = T.spx.pit || []; delete T.coach.pit; T.spx.pit = []; }   // 體能教練獨立出來
    for (const k in FAC) if (FAC[k].staff && T.fac[k] && !T.sub[k]) T.sub[k] = { until: L.day, cancel: false };   // 舊版成立的情蒐小組：下一場開始照訂閱扣款
  });
}
const foreignCnt = (L, t) => L.teams[t].roster.filter(id => L.pl[id].fr).length;
function upkeep(L, t) {
  const T = L.teams[t]; let w = 0;
  for (const k in FAC) if (T.fac[k] && !FAC[k].staff) w += FAC[k].week;   // 情蒐小組是訂閱制，另外扣
  for (const k in EQ) w += eqUsed(T, k) * EQ[k].week;
  for (const k in T.coach) { const c = coachOf(T.coach[k]); if (c) w += c.pay; }
  return w;
}
/* 器材：這週只要有指派過，就收這週的營運費（避免發薪前取消指派） */
function eqUsed(T, k) { return Math.max(((T.eqA && T.eqA[k]) || []).length, (T.eqWk && T.eqWk[k]) || 0); }
/* 情蒐小組：訂閱制。成立時先付一期（4 場），到期沒取消自動續扣；取消後用到這期結束 */
function subPay(L, t, k) { const T = L.teams[t], w = FAC[k].week; T.cash = r1(T.cash - w); T.spent = (T.spent || 0) + w; finAdd(L, t, 'o', 'fac', w); }
function subTick(L) {
  L.teams.forEach((T, t) => {
    for (const k in FAC) {
      const u = T.sub && T.sub[k]; if (!FAC[k].staff || !T.fac[k] || !u || L.day < u.until) continue;
      if (u.cancel || T.cash < FAC[k].week) {
        T.fac[k] = false; delete T.sub[k];
        if (t === L.human) addNews(L, u.cancel ? `${FAC[k].n}約期結束，已解散` : `現金不足，${FAC[k].n}無法續約，已解散`, u.cancel ? '' : 'bad');
      } else { subPay(L, t, k); u.until = L.day + WEEK; }
    }
  });
}
function subOK(L) { return L.phase === 'regular' || L.phase === 'playoff' || L.phase === 'tiebreak'; }
function buildFac(L, t, k) {
  const T = L.teams[t], f = FAC[k]; if (!f) return false;
  if (f.staff) {
    T.sub = T.sub || {};
    if (T.fac[k] && T.sub[k] && T.sub[k].cancel) { T.sub[k].cancel = false; if (t === L.human) addNews(L, `${f.n}恢復自動續約`); return true; }
    if (T.fac[k] || !subOK(L) || T.cash < f.week) return false;
    subPay(L, t, k); T.fac[k] = true; T.sub[k] = { until: L.day + WEEK, cancel: false };
    addNews(L, `${T.name}成立${f.n}`); return true;
  }
  if (T.fac[k] || T.cash < f.build) return false;
  T.cash = Math.round((T.cash - f.build) * 10) / 10; finAdd(L, t, 'o', 'build', f.build); T.fac[k] = true; T.spent = (T.spent || 0) + f.build;
  addNews(L, f.staff ? `${T.name}成立${f.n}` : `${T.name}斥資 ${f.build} 萬建置${f.n}`); return true;
}
function razeFac(L, t, k) {
  const T = L.teams[t]; if (!T.fac[k]) return false;
  if (FAC[k].staff && T.sub && T.sub[k]) { if (T.sub[k].cancel) return false; T.sub[k].cancel = true; if (t === L.human) addNews(L, `${FAC[k].n}已取消續約，可以用到約期結束`); return true; }
  T.fac[k] = false; return true;
}
function buyEq(L, t, k) {
  const T = L.teams[t], e = EQ[k]; if (!e || T.cash < e.price) return false;
  T.cash = r1(T.cash - e.price); finAdd(L, t, 'o', 'build', e.price); T.eq[k] = (T.eq[k] || 0) + 1; T.spent = (T.spent || 0) + e.price;
  if (t === L.human) addNews(L, `買了一套${e.n}（共 ${T.eq[k]} 套）`); return true;
}
function dropEq(L, t, k) {   // 拆掉一套（不退錢）
  const T = L.teams[t]; if (!T.eq[k]) return false; T.eq[k]--; T.eqA[k] = T.eqA[k].slice(0, T.eq[k]); return true;
}
function setEq(L, t, k, ids) {
  const T = L.teams[t], e = EQ[k]; if (!e) return false;
  T.eqA[k] = ids.filter((id, i) => id && T.roster.includes(id) && (e.who === 'A' || L.pl[id].kind === e.who) && ids.indexOf(id) === i).slice(0, T.eq[k] || 0);
  T.eqWk = T.eqWk || {}; T.eqWk[k] = Math.max(T.eqWk[k] || 0, T.eqA[k].length);
  return true;
}
function coachTaken(L, cid) { return L.teams.findIndex(T => T.coach && Object.values(T.coach).includes(cid)); }
function hireCoach(L, t, cid) {
  const c = coachOf(cid), T = L.teams[t]; if (!c || T.coach[c.kind] || coachTaken(L, cid) >= 0) return false;
  T.coach[c.kind] = cid; T.spx[c.kind] = []; addNews(L, `${T.name}聘請 ${c.n} 擔任${COACH_KIND[c.kind]}`); return true;
}
function fireCoach(L, t, kind) { const T = L.teams[t]; if (!T.coach[kind]) return false; delete T.coach[kind]; T.spx[kind] = []; return true; }
function setSpecial(L, t, kind, ids) {
  const T = L.teams[t], c = coachOf(T.coach[kind]); if (!c) return false;
  const want = PKIND(kind) ? 'P' : 'F';
  T.spx[kind] = ids.filter((id, i) => id && T.roster.includes(id) && L.pl[id].kind === want && ids.indexOf(id) === i).slice(0, c.slots);
  // 一位球員同時只能跟一位教練特訓：從其他教練的名單移除
  for (const k in T.spx) if (k !== kind) T.spx[k] = (T.spx[k] || []).filter(id => !T.spx[kind].includes(id));
  return true;
}
/* 把成長加到球員身上（重訓、特訓共用），回傳實際加了幾點 */
/* ---------- 訓練區間與硬天花板（2026/12/15 使用者定，取代 12/14 的「平均＋3 標準差」和兩項合計上限） ----------
   照能力數值分區間，越高越難練（每週一般訓練升 1 點的機率），到硬天花板就不再長：
   技巧：10 以下 40%、11–15 35%、16–20 30%、21–25 22%、26–30 15%、31–35 9%、36–39 5%，硬天花板 40
   控球、球威：整張表往前一格（5 以下 40%、6–10 35% …… 31–35 5%、36–39 3%），硬天花板 40（模擬 5 季：用技巧那張表投手控球漲太快，得分從 6.2 掉到 4.4）
   力量：同上，40–44 3%，硬天花板 45
   跑速：每 10 點一區（30 以下 40% …… 81–89 5%），硬天花板 90
   守備範圍大小（上限 − 下限）：55 以下 40%、56–60 35% …… 81–84 5%，硬天花板 85
   刻度是夢幻聯盟／中職 2026 球員庫；舊資料存檔（數值刻度比較小）按兩邊平均的比例換算。
   年齡照舊（31–35 歲機會減半、36 歲以上不再進步）。不設兩項合計上限。 */
const BAND_P = [0.40, 0.35, 0.30, 0.22, 0.15, 0.09, 0.05, 0.03];
const BAND = { sk: { base: 10, w: 5, cap: 40 }, ctl: { base: 5, w: 5, cap: 40 }, vel: { base: 5, w: 5, cap: 40 }, pw: { base: 10, w: 5, cap: 45 },
  sp: { base: 30, w: 10, cap: 90 }, rng: { base: 55, w: 5, cap: 85 } };
const bandK = a => (zOn() || !GZ || !GZ[a]) ? 1 : GZ[a][0] / GZ[a][2];   // 舊資料：新刻度 × 這個比例
const bandCur = (p, a) => a === 'rng' ? p.hi - p.lo : p[a];
function bandCap(a) { const b = BAND[a]; return b ? Math.round(b.cap * bandK(a)) : Infinity; }
function bandIdx(p, a) { const b = BAND[a], v = bandCur(p, a) / bandK(a); return v <= b.base ? 0 : Math.ceil((v - b.base) / b.w); }
function bandProb(p, a) { if (!BAND[a] || bandCur(p, a) >= bandCap(a)) return 0; return BAND_P[Math.min(bandIdx(p, a), BAND_P.length - 1)]; }
function capTbl() { const c = {}; for (const a in BAND) c[a] = bandCap(a); return c; }
/* 還能長多少（d>0 時）：Infinity＝沒有上限 */
function growRoom0(p, a) {
  if (a === 'er') return p.kind === 'F' ? E.erOf(p) - 1 : 0;   // 失誤最低 1
  if (!BAND[a] || ((a === 'ctl' || a === 'vel') !== (p.kind === 'P'))) return Infinity;
  if (a === 'rng') return Math.min(bandCap(a) - (p.hi - p.lo), 95 - p.hi + p.lo - 4);
  return bandCap(a) - p[a];
}
function growRoom(p, a, L) {   // 訓練上限＋個人潛力上限（2026/12/21，見 potCap）
  const r = growRoom0(p, a), L0 = L || (POTQ && POTQ.L);
  if (!L0 || p.pg == null || !POT_K[p.kind] || !POT_K[p.kind].includes(a)) return r;
  return Math.min(r, potCap(L0, p, a) - potCur(p, a));
}
/* 給畫面用：每一項目前值、天花板（硬上限和潛力上限取小的）、還能長多少、這個區間每週練成的機率 */
function growInfo(p, L) {
  const keys = p.kind === 'F' ? ['sk', 'pw', 'sp', 'rng'] : ['ctl', 'vel'], L0 = L || (POTQ && POTQ.L);
  return { pg: potLabel(p), known: p.pgK !== 0, items: keys.map(a => { const room = Math.max(0, growRoom(p, a, L0)), cur = bandCur(p, a);
    return { a, cap: Math.min(bandCap(a), L0 && p.pg != null ? Math.max(cur, Math.floor(potCap(L0, p, a))) : Infinity), cur, room: room === Infinity ? 0 : room, prob: room > 0 ? bandProb(p, a) : 0, pot: L0 && p.pg != null && potCap(L0, p, a) < bandCap(a) }; }) };
}
/* ---------- 潛力等級（2026/12/21） ----------
   S／A／B／C／D：每項能力最多練到——S＝全聯盟硬上限、A＝聯盟前 10%、B＝前 25%、C＝前 50%、D＝入團時 +2（A～C 至少也有 +2）。
   門檻跟同類球員（野手或投手，有球隊的＋自由球員）比，整個聯盟變強時門檻跟著變高。已經超過上限的人不會被扣，只是不再長。
   新秀：S 5%、A 15%、B 30%、C 30%、D 20%；選秀時只看到球探評估的兩級範圍，可以花 20 萬考察（每次選秀最多 3 人）看真實等級，入團練滿半季自動揭曉。
   洋將：S 8%、A 22%、B 35%、C 25%、D 10%，球探報告給範圍，簽約開箱時揭曉。
   原有球員（含舊存檔裡的所有人）：依目前實力給下限（前 10% 至少 A、前 25% 至少 B、前 50% 至少 C），24 歲以下有機會往上一兩級、25–29 偶爾一級，直接公開。
   電腦：普通難度照範圍猜，困難以上知道真實等級。 */
const PG = ['D', 'C', 'B', 'A', 'S'], PG_Q = [null, 0.5, 0.75, 0.9, null];
const POT_K = { F: ['sk', 'pw', 'sp', 'ar', 'rng'], P: ['ctl', 'vel', 'k', 'ssta'] };
const POT_ROOKIE = [0.20, 0.30, 0.30, 0.15, 0.05], POT_FOREIGN = [0.10, 0.25, 0.35, 0.22, 0.08];   // D, C, B, A, S
const INSP_FEE = 20, INSP_MAX = 3;
const potCur = (p, a) => a === 'rng' ? p.hi - p.lo : a === 'k' ? (p.tb ? p.tb.K[1] : null) : a === 'ssta' ? p.mx : p[a];
const potPlus = a => a === 'ssta' ? 2 / 3 : 2;   // D 級：入團時 +2（體力是畫面 +2）
let POTQ = null;
function potQ(L) {   // 各項能力的聯盟門檻（前 50%／25%／10%），每天算一次
  if (POTQ && POTQ.L === L && POTQ.day === L.day && POTQ.y === L.year && POTQ.n === L.free.length) return POTQ.q;
  const fr = new Set(L.free), q = {};
  for (const kd of ['F', 'P']) {
    q[kd] = {}; const ps = [];
    for (const id in L.pl) if (L.pl[id].kind === kd && (L.own[id] != null || fr.has(id))) ps.push(L.pl[id]);
    for (const a of POT_K[kd]) { const v = ps.map(p => potCur(p, a)).filter(x => x != null).sort((x, y) => x - y);
      q[kd][a] = PG_Q.map(f => f == null || !v.length ? null : v[Math.min(v.length - 1, Math.floor(f * v.length))]); }
  }
  POTQ = { L, day: L.day, y: L.year, n: L.free.length, q }; return q;
}
function potCap(L, p, a) {
  if (p.pg == null || p.pg >= 4 || !POT_K[p.kind] || !POT_K[p.kind].includes(a)) return Infinity;
  const e0 = p.pg0 && p.pg0[a] != null ? p.pg0[a] : potCur(p, a); if (e0 == null) return Infinity;
  const e = e0 + potPlus(a); if (p.pg === 0) return e;
  const t = potQ(L)[p.kind][a][p.pg]; return t == null ? e : Math.max(e, t);
}
function potRange(L, g) { return g >= 4 ? [3, 4] : g <= 0 ? [0, 1] : rnd(L) < 0.5 ? [g - 1, g] : [g, g + 1]; }
function potPick(L, w) { let r = rnd(L); for (let i = 4; i >= 0; i--) { r -= w[i]; if (r < 0) return i; } return 0; }
function potSet(L, p, g, known) {
  p.pg = g; p.pgK = known ? 1 : 0; p.pgR = known ? [g, g] : potRange(L, g); p.pgW = 0; p.pg0 = {};
  for (const a of POT_K[p.kind]) { const v = potCur(p, a); if (v != null) p.pg0[a] = v; }
}
function potLabel(p) {   // 畫面：知道就寫等級，不知道寫範圍
  if (p.pg == null) return '';
  return p.pgK !== 0 ? PG[p.pg] : `${PG[p.pgR[0]]}～${PG[p.pgR[1]]}`;
}
function hashU(x) { let h = 2166136261; for (const c of String(x)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function potInit(L) {   // 沒有等級的球員補發（新開聯盟的原有球員、舊存檔的所有人）：依實力給下限，年輕的往上抽，直接公開
  const need = []; for (const id in L.pl) if (L.pl[id].pg == null) need.push(id);
  if (!need.length) return;
  for (const kd of ['F', 'P']) {
    const all = []; for (const id in L.pl) if (L.pl[id].kind === kd) all.push(L.pl[id].sc || 0);
    all.sort((a, b) => a - b);
    const rank = v => { let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m] < v) lo = m + 1; else hi = m; } return lo / Math.max(1, all.length); };
    for (const id of need) { const p = L.pl[id]; if (p.kind !== kd) continue;
      const r = rank(p.sc || 0), age = p.age || 28, u = hashU(p.id);   // 不用聯盟亂數：PVP、世界 12 強的範本（同一個種子）結果不變
      let g = r >= 0.9 ? 3 : r >= 0.75 ? 2 : r >= 0.5 ? 1 : 0;
      if (age <= 24) g += u < 0.10 ? 2 : u < 0.45 ? 1 : 0; else if (age <= 29) g += u < 0.15 ? 1 : 0;
      potSet(L, p, Math.min(4, g), true); }
  }
}
const POT_HALF = () => Math.max(1, Math.round(HALF / WEEK));   // 練滿半季（週數）揭曉
function potReveal(L, t, p) {
  p.pgK = 1;
  if (t === L.human) { const r = `${PG[p.pgR[0]]}～${PG[p.pgR[1]]}`, hiT = p.pg === p.pgR[1];
    addNews(L, `🔍 潛力揭曉：${p.n} 是 ${PG[p.pg]} 級（球探評估 ${r}）${p.pg >= 4 ? '，未來的超級球星！' : p.pg === 0 ? '，成長空間很小…' : hiT ? '，比較好的那一頭' : ''}`, hiT || p.pg >= 3 ? 'good' : p.pg === 0 ? 'bad' : ''); }
}
function inspLeft(L, t) { const T = L.teams[t], k = L.draft ? `${L.year}${L.draft.kind}` : ''; return INSP_MAX - (T.insp && T.insp.k === k ? T.insp.n : 0); }
function inspect(L, t, id) {   // 選秀時考察新秀：20 萬看真實潛力
  const T = L.teams[t], p = L.pl[id], d = L.draft;
  if (L.phase !== 'draft' || !d || d.kind === 'main' || !d.pool.includes(id) || !p || p.pg == null) return { err: '現在不能考察' };
  if (p.pgK) return { err: '已經知道潛力了' };
  if (inspLeft(L, t) <= 0) return { err: `每次選秀最多考察 ${INSP_MAX} 人` };
  if (T.cash < INSP_FEE) return { err: '現金不夠' };
  T.cash = r1(T.cash - INSP_FEE); T.spent = (T.spent || 0) + INSP_FEE; finAdd(L, t, 'o', 'scout', INSP_FEE);
  const k = `${L.year}${d.kind}`; if (!T.insp || T.insp.k !== k) T.insp = { k, n: 0 }; T.insp.n++;
  p.pgK = 1;
  if (t === L.human) addNews(L, `考察新秀 ${p.n}：潛力 ${PG[p.pg]} 級（球探原本評估 ${PG[p.pgR[0]]}～${PG[p.pgR[1]]}）`, p.pg >= 3 ? 'good' : p.pg === 0 ? 'bad' : '');
  return { g: p.pg };
}
function potGuess(L, t, p) { return p.pg == null ? 2 : smartT(L, t) || p.pgK ? p.pg : (p.pgR[0] + p.pgR[1]) / 2; }   // 電腦眼中的等級
function potVal(L, t, p) { if (p.pg == null || (p.age || 28) > 26) return 0; const g = potGuess(L, t, p); return (g - 2) * 6 - (g === 0 && smartT(L, t) ? 15 : 0); }
function boost(L, id, attr, d) {
  if (isFrz(L, id)) return 0;   // 凍結中：特訓、重訓都不會變動
  const p = L.pl[id]; p.bst = p.bst || {};
  const room = BOOST_CAP - (p.bst[attr] || 0); d = Math.min(d, room); if (d <= 0) return 0;
  { const r = growRoom(p, attr, L); if (r < Infinity) { d = Math.min(d, attr === 'ssta' ? r : Math.floor(r)); if (r <= 0 || d <= 0) return 0; } }   // 訓練上限、潛力上限（見 growRoom）
  if (attr === 'rng') { for (let i = 0; i < d; i++) { if (i % 2 === 0 && p.lo > 4) p.lo--; else if (p.hi < 95) p.hi++; else if (p.lo > 4) p.lo--; } }
  else if (attr === 'ssta') { d = Math.min(d, STA_MAX - p.mx); if (d <= 0) return 0; p.mx += d; L.sta[id] = Math.min(p.mx, (L.sta[id] || 0) + d); }
  else p[attr] = (p[attr] || 0) + d;
  p.bst[attr] = (p.bst[attr] || 0) + d; p.grow = (p.grow || 0) + d;
  return d;
}
function specialTrain(L, t) {   // 每月：被選中特訓的球員一定成長
  const T = L.teams[t], done = new Set(), out = [];
  for (const kind in T.coach) {
    const c = coachOf(T.coach[kind]); if (!c) continue;
    for (const id of (T.spx[kind] || []).slice(0, c.slots)) {
      if (!T.roster.includes(id) || done.has(id)) continue;   // 同一位球員一個月只特訓一項
      if (L.pl[id].age > 30) { done.add(id); out.push(`${L.pl[id].n} 維持狀態（老將特訓不會退步）`); continue; }   // 31 歲以上：特訓只保住不退步
      if (purg(L) && t === L.human && rnd(L) < PURG.sxFail) { done.add(id); out.push(`${L.pl[id].n} ${COACH_SPEC[c.spec]} 這個月沒練成（煉獄：特訓有 30% 會失敗）`); continue; }
      if (BAND[c.spec] && bandIdx(L.pl[id], c.spec) >= 5 && rnd(L) >= Math.min(1, bandProb(L.pl[id], c.spec) * 3)) { done.add(id); out.push(`${L.pl[id].n} ${COACH_SPEC[c.spec]} 這個月沒練成（高檔區間特訓機率＝一般訓練 ×3）`); continue; }   // 2026/12/15：31 以上（跑速 71、守備範圍 76 以上）特訓不再保證成長
      const d = boost(L, id, c.spec, c.gain[0] + ri(L, c.gain[1] - c.gain[0] + 1));
      done.add(id); if (d) out.push(`${L.pl[id].n} ${COACH_SPEC[c.spec]} +${d}`);
    }
  }
  if (t === L.human && out.length) addNews(L, `特訓成果：${out.join('、')}`, 'good');
  return done;
}
function gymMonth(L, t) {   // 重訓器材、打擊練習機：每月一次
  const T = L.teams[t]; if (!T.eqA) return;
  const out = [];
  for (const id of T.eqA.gym || []) if (T.roster.includes(id) && rnd(L) < 0.35) { const a = L.pl[id].kind === 'F' ? 'pw' : 'vel'; if (boost(L, id, a, 1)) out.push(`${L.pl[id].n} ${a === 'pw' ? '力量' : '球威'} +1`); }
  for (const id of T.eqA.bat || []) if (T.roster.includes(id) && rnd(L) < 0.35) { if (boost(L, id, 'sk', 1)) out.push(`${L.pl[id].n} 技巧 +1`); }
  if (t === L.human && ((T.eqA.gym || []).length || (T.eqA.bat || []).length)) addNews(L, `器材訓練本月成果：${out.join('、') || '這個月沒有人進步'}`, out.length ? 'good' : '');
  if (out.length) apply(L);
}
/* 窮隊把高薪球員賣給有錢的電腦球隊：換回比較便宜的球員＋現金 */
function sellStar(L, t) {
  if (!tradeOpen(L) || L.phase !== 'regular') return false;
  freshTal();
  const T = L.teams[t], stars = T.roster.filter(id => L.sal[id] > 30 && L.pl[id].trd !== L.year).sort((a, b) => L.sal[b] - L.sal[a]).slice(0, 3);
  const buyers = TIDX().filter(o => o !== t && o !== L.human && L.teams[o].cash > 1500 / (LG.cpuSafe || 1)).sort((a, b) => L.teams[b].cash - L.teams[a].cash);
  for (const x of stars) for (const o of buyers) {
    const off = buildOffer(L, o, t, x, false);
    if (!off || off.cash < 30) continue;
    const back = off.give.reduce((a, id) => a + L.sal[id], 0); if (back >= L.sal[x]) continue;   // 要真的省到薪水
    doTrade(L, o, t, off.give, off.get, off.cash);
    addNews(L, `${T.name}資金吃緊，把 ${L.pl[x].n} 賣給${L.teams[o].name}`);
    return true;
  }
  return false;
}
function hellInvest(L, t, wk) {   // 地獄電腦：錢夠就有計畫地投資（保留一個月薪水＋600 萬的安全存款）
  const T = L.teams[t], spare = () => T.cash - (wk * 4 + 600);
  const young = id => L.pl[id].sc + Math.max(0, 30 - (L.pl[id].age || 28)) * 3;
  // 1. 教練：缺的先補，再把低階換成高階（一季薪水 ≈ 週薪 × 26，至少要留得起半季）
  for (const kind of ['bat', 'pit', 'fld', 'con', 'run']) {
    const cur = coachOf(T.coach[kind]);
    const c = COACHES.filter(c => c.kind === kind && coachTaken(L, c.id) < 0 && (!cur || c.st > cur.st) && c.pay * 13 < spare()).sort((a, b) => b.st - a.st || (kind === 'bat' ? (b.spec === 'pw') - (a.spec === 'pw') : 0))[0];
    if (c) { if (cur) fireCoach(L, t, kind); hireCoach(L, t, c.id); }
  }
  // 2. 醫療團隊、情蒐小組
  if (!T.fac.med && spare() > 900) buildFac(L, t, 'med');
  for (const k of ['ip', 'ib']) if (!T.fac[k] && spare() > 1200) buildFac(L, t, k);
  // 3. 器材：恢復艙給輪值，重訓／打擊機給年輕主力
  const nRot = Math.min((T.rot || []).length, 5);
  while ((T.eq.spa || 0) < nRot && spare() > 600 && buyEq(L, t, 'spa'));
  while ((T.eq.gym || 0) < 4 && spare() > 800 && buyEq(L, t, 'gym'));
  while ((T.eq.bat || 0) < 3 && spare() > 800 && buyEq(L, t, 'bat'));
  if (spare() > 2500 && !T.fac.seat) buildFac(L, t, 'seat');
  T.eqA.spa = T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => (T.rot.includes(b) - T.rot.includes(a)) || L.pl[b].sc - L.pl[a].sc).slice(0, T.eq.spa || 0);
  T.eqA.gym = T.roster.filter(id => (L.pl[id].age || 28) <= 30).sort((a, b) => young(b) - young(a)).slice(0, T.eq.gym || 0);
  T.eqA.bat = T.roster.filter(id => L.pl[id].kind === 'F' && (L.pl[id].age || 28) <= 30 && !T.eqA.gym.includes(id)).sort((a, b) => young(b) - young(a)).slice(0, T.eq.bat || 0);
  const vets = T.roster.filter(id => (L.pl[id].age || 28) >= 33).sort((a, b) => L.pl[b].sc - L.pl[a].sc);
  if (!(T.eq.frz || 0) && vets.length && L.pl[vets[0]].sc >= 85 && spare() > 1500) buyEq(L, t, 'frz');
  T.eqA.frz = vets.slice(0, T.eq.frz || 0);
}
function cpuMgmt(L, t) {   // 電腦球隊：有錢就蓋設備、請教練，缺錢就砍；啦啦隊看最近收入
  const T = L.teams[t], wk = payroll(L, t) / 4;
  if (T.cash < wk * 2) {
    // 缺錢的處理在 cpuManage：先關啦啦隊、拆設備，最後才砍教練
  } else if (hellAI(L, t, 'inv') && T.cash > wk * 4 + 600) {
    hellInvest(L, t, wk);
  } else if (T.cash > 900) {
    const ek = ['spa', 'gym', 'bat'][ri(L, 3)];   // 有錢才買，最多各 2 套，保守一點
    if (T.cash > 1500 && (T.eq[ek] || 0) < 2 && rnd(L) < 0.2) buyEq(L, t, ek);
    if (T.cash > 2500 && !T.fac.med && rnd(L) < 0.1) buildFac(L, t, 'med');
    if (T.cash > 4000 && !T.fac.seat && rnd(L) < 0.05) buildFac(L, t, 'seat');
    if (T.cash > 3000 && rnd(L) < 0.06) { const k = rnd(L) < 0.5 ? 'ip' : 'ib'; if (!T.fac[k]) buildFac(L, t, k); }   // 很有錢才成立情蒐小組
    // 器材指派：恢復艙給先發投手，重訓／打擊機給年輕主力
    const young = id => L.pl[id].sc + Math.max(0, 30 - (L.pl[id].age || 28)) * 3;
    T.eqA.spa = T.roster.filter(id => L.pl[id].kind === 'P').sort((a, b) => spOK(L, b) - spOK(L, a) || L.pl[b].sc - L.pl[a].sc).slice(0, T.eq.spa || 0);
    T.eqA.gym = T.roster.filter(id => (L.pl[id].age || 28) <= 30).sort((a, b) => young(b) - young(a)).slice(0, T.eq.gym || 0);
    T.eqA.bat = T.roster.filter(id => L.pl[id].kind === 'F' && (L.pl[id].age || 28) <= 30 && !T.eqA.gym.includes(id)).sort((a, b) => young(b) - young(a)).slice(0, T.eq.bat || 0);
    const vets = T.roster.filter(id => (L.pl[id].age || 28) >= 33).sort((a, b) => L.pl[b].sc - L.pl[a].sc);   // 時光凍結艙：很有錢才買一台給最強的老將
    if (T.cash > 2000 && !(T.eq.frz || 0) && vets.length && L.pl[vets[0]].sc >= 85 && rnd(L) < 0.1) buyEq(L, t, 'frz');   // 評分 85 以上約是前 10% 的球員
    T.eqA.frz = vets.slice(0, T.eq.frz || 0);
    const kind = ['pit', 'bat', 'fld', 'run', 'con'][ri(L, 5)];
    if (!T.coach[kind] && rnd(L) < 0.3) {
      const c = COACHES.filter(c => c.kind === kind && coachTaken(L, c.id) < 0 && c.pay * 20 < T.cash).sort((a, b) => b.st - a.st)[0];
      if (c) hireCoach(L, t, c.id);
    }
  }
  for (const kind in T.coach) {   // 特訓：挑數值還有成長空間的主力
    const c = coachOf(T.coach[kind]); if (!c) continue;
    const want = PKIND(kind) ? 'P' : 'F';
    const sm = smartT(L, t), key = id => L.pl[id].sc + (sm ? Math.max(0, 30 - (L.pl[id].age || 28)) * 4 : 0);   // 困難以上：優先練年輕人
    const ids = T.roster.filter(id => L.pl[id].kind === want && ((L.pl[id].bst || {})[c.spec] || 0) < BOOST_CAP && growRoom(L.pl[id], c.spec, L) > 0 && !(sm && L.pl[id].age > 30)).sort((a, b) => key(b) - key(a));
    T.spx[kind] = ids.slice(0, c.slots);
  }
  const h = T.revH.slice(-10);
  T.cheer = !NO_CHEER && T.cash >= wk * 2 && h.length >= 6 && h.reduce((a, b) => a + b, 0) / h.length > CHEER_COST * 1.15;
}

/* ---------- 海外球探：派出一週後回報名單，簽約時「開箱」看真實數值 ---------- */
const SCOUT = {
  1: { n: '低階球探', fee: 30, cnt: 4, match: 0.6, odds: [0.40, 0.36, 0.24], mag: [3, 6] },
  2: { n: '中階球探', fee: 80, cnt: 6, match: 0.8, odds: [0.50, 0.30, 0.20], mag: [2, 4] },
  3: { n: '高階球探', fee: 150, cnt: 8, match: 0.95, odds: [0.70, 0.18, 0.12], mag: [1, 2] }
};
const SCOUT_F = { sk: '打擊型', pw: '力量型', sp: '速度型', rng: '守備型' };
const SCOUT_P = { k: '三振型', ctl: '控球型', sta: '耐投型' };
const FN1 = ['魔', '威', '布', '艾', '喬', '坎', '銳', '鋼', '羅', '德', '悍', '菲', '獅', '瑪', '麥', '黎', '邦', '霸', '泰', '雷', '酷', '飛', '戴', '史', '豪', '洛', '凱', '萊'];
const FN2 = ['力藍', '帝', '登', '南', '克', '速特', '爾曼', '菩樂', '戈', '保拉', '鳳山', '神龍', '里歐', '力士', '帝芬', '帝斯', '戈神', '勁', '斯威尼', '鐸', '力多', '帝士', '威', '傑', '諾', '森', '巴', '倫', '格', '頓'];
function foreignName(L) { if (LG.names2) return engName(L); const used = new Set(Object.values(L.pl).map(p => p.n)); for (let i = 0; i < 200; i++) { const n = FN1[ri(L, FN1.length)] + FN2[ri(L, FN2.length)]; if (!used.has(n)) return n; } return '洋將' + ri(L, 1000); }
function sendScout(L, t, tier, kind, pos, style) {
  const T = L.teams[t], S0 = SCOUT[tier];
  if (!S0 || T.scout || T.cash < S0.fee || L.phase === 'offseason' || L.phase === 'draft' || L.phase === 'over') return false;
  T.cash = Math.round((T.cash - S0.fee) * 10) / 10; finAdd(L, t, 'o', 'scout', S0.fee); T.spent = (T.spent || 0) + S0.fee;
  T.scout = { tier, kind, pos, style, due: L.day + WEEK, cands: null, y: L.year };
  return true;
}
function genForeign(L, kind, pos, style, yr, i) {
  const clip = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)));
  const id = `SX${yr}_${L.day}_${i}_${ri(L, 1e6)}`;
  if (kind === 'F') {
    const pos0 = pos, extra = POS.filter(p => p !== pos0 && p !== 'C' && (INF[p] ? INF[pos0] : !INF[pos0]));
    const p = { kind: 'F', id, n: foreignName(L), tm: '洋將', pos: [pos0].concat(pos0 === 'C' ? [] : shuffle(L, extra).slice(0, ri(L, 2))),
      sk: clip(gauss(L, 15, 7), 3, 42), pw: clip(gauss(L, 17, 9), 3, 48), sp: clip(gauss(L, 13, 7), 3, 42), ar: clip(gauss(L, 20, 6), 8, 36), b: rnd(L) < 0.35 ? 'L' : 'R', fr: 1, age: 24 + ri(L, 10), tag: '洋將' };
    let dv = clip(gauss(L, 0, 1.2), -3, 3);
    if (style === 'sk') p.sk = clip(p.sk + 8, 4, 48); if (style === 'pw') p.pw = clip(p.pw + 10, 4, 55);
    if (style === 'sp') p.sp = clip(p.sp + 18, 3, 55); if (style === 'rng') dv = clip(dv + 2.5, -1, 4);
    const inf = INF[pos0]; p.lo = Math.max(4, (inf ? 6 : 10) - 2 * dv + 3); p.hi = Math.min(94, (inf ? 76 : 75) + 4 * dv - 3); p.dv = dv;
    if (zOn()) zForeign(L, p, style);
    return gsScale(p);
  }
  const start = pos === '先發';
  const ty0 = style === 'k' ? (rnd(L) < 0.5 ? '三振王' : '三振型') : style === 'ctl' ? (rnd(L) < 0.5 ? '精準控球' : '滾地球高手') : '平均', ty = SC_NEW ? poolTy(ty0) : ty0;
  const A = SD.arch[ty];
  const p = { kind: 'P', id, n: foreignName(L), tm: '洋將', role: start ? '先發' : '後援', ty, sta: start ? 6 + ri(L, 2) : 3,
    ctl: Math.max(1, Math.round(clip(gauss(L, 17, 6), 4, 36) * 0.6) + A[3] + (style === 'ctl' ? 3 : 0)), vel: Math.max(1, Math.round(clip(gauss(L, 23, 7), 8, 42) * 0.5) + A[4]),
    th: rnd(L) < 0.3 ? 'L' : 'R', fr: 1, age: 24 + ri(L, 10), tag: '洋將' };
  p.tb = makeTable(L, ty); p._ctr = 1; p.mx = p.ssta = Math.min(STA_MAX, (start ? 24 + ri(L, 8) + (style === 'sta' ? 6 : 0) : 20 + ri(L, 4) + (style === 'sta' ? 4 : 0)) + (ri(L, 3) - 1) / 3);   // 畫面體力不一定是 3 的倍數
  if (zOn()) zForeign(L, p, style);
  return gsScale(p);
}
/* 新球員庫：新秀、洋將直接照 Excel 球員庫的分布產生（平均＋z×標準差），打者、投手同一套規則 */
const zOn = () => !!(SC_NEW && GZ);
const zVal = (L, k, z) => { const [, , m, sd] = GZ[k]; return Math.max(1, Math.round(m + sd * (z + gauss(L, 0, 0.8)))); };
function zRookie(L, p, lv) {   // 一般新秀比平均低 0.5 個標準差；有天分 +1、頂級 +1.6
  const z = -0.5 + [0, 1, 1.6][lv];
  for (const k of p.kind === 'F' ? ['sk', 'pw', 'sp', 'ar'] : ['ctl', 'vel']) p[k] = zVal(L, k, z);
  p.zgen = 1;
}
function zForeign(L, p, style) {   // 洋將：比平均高一點（+0.3），球探指定的類型那項再 +1
  const up = { sk: 'sk', pw: 'pw', sp: 'sp', ctl: 'ctl', k: 'vel' }[style];
  for (const k of p.kind === 'F' ? ['sk', 'pw', 'sp', 'ar'] : ['ctl', 'vel']) p[k] = zVal(L, k, 0.3 + (k === up ? 1 : 0));
  p.zgen = 1;
}
function gsScale(p) {   // 新球員庫：新秀、洋將的能力依球員池刻度放大（舊存檔 GS 都是 1，不會變）
  if (!LGD) return p;
  for (const k of p.kind === 'F' ? ['sk', 'pw', 'sp', 'ar'] : ['ctl', 'vel']) {
    if (p.zgen) continue;   // 已經照新球員庫分布產生
    if (SC_NEW && GZ) { const [mo, so, mn, sn] = GZ[k]; p[k] = Math.max(1, Math.round(mn + (p[k] - mo) / so * sn)); }   // 新球員庫：照分散程度換算（只乘平均比例的話，技巧、力量、控球的新秀會分散兩三倍，前段新秀變怪物；球威反而太集中）
    else p[k] = Math.max(1, Math.round(p[k] * GS[k]));
  }
  if (p.kind === 'P' && SC_NEW) p.mx = p.ssta = p.role === '先發' ? Math.max(24, Math.min(45, r3(24 + (p.ssta - 22) * 2))) : Math.max(20, Math.min(32, r3(20 + (p.ssta - 20) * 2.5)));   // 體力換成新球員庫的範圍：先發 24–45、後援 20–32
  return p;
}
function rateP(p) {   // 依數值算分數、星級、月薪
  if (p.kind === 'F') p.sc = fScore(p);
  else { delete p.base; p.sc = pScore(p); p.base = { sc: p.sc, ctl: p.ctl, vel: p.vel, ssta: p.ssta, k: p.tb.K[1] }; p.dctl = 1.07; p.dvel = 2.67; }
  p.st = starOf(p, p.sc); p.sal = salOf(p, p.sc); p.val = p.sal; return p;
}
function scoutTick(L) {   // 每天檢查：球探回來了沒
  for (let t = 0; t < NT; t++) {
    const T = L.teams[t], sc = T.scout; if (!sc || sc.cands || L.day < sc.due) continue;
    const S0 = SCOUT[sc.tier], out = [];
    for (let i = 0; i < S0.cnt; i++) {
      let pos = sc.pos, style = sc.style;
      if (rnd(L) > S0.match) {   // 沒完全照要求：守位或類型跑掉
        if (rnd(L) < 0.5) pos = sc.kind === 'F' ? POS.filter(x => x !== sc.pos)[ri(L, 7)] : (sc.pos === '先發' ? '後援' : '先發');
        else { const ks = Object.keys(sc.kind === 'F' ? SCOUT_F : SCOUT_P).filter(k => k !== sc.style); style = ks[ri(L, ks.length)]; }
      }
      const tru = rateP(genForeign(L, sc.kind, pos, style, L.year, i));
      staFix1(L, tru); potSet(L, tru, potPick(L, POT_FOREIGN), false);   // 潛力：報告只給範圍，簽約開箱揭曉
      // 球探報告：一樣／偏低（真實比報告差）／偏高（真實比報告好）
      const r = rnd(L), dir = r < S0.odds[0] ? 0 : r < S0.odds[0] + S0.odds[1] ? -1 : 1, rep = JSON.parse(JSON.stringify(tru));
      const m = () => S0.mag[0] + ri(L, S0.mag[1] - S0.mag[0] + 1);
      if (dir) {
        const keys = tru.kind === 'F' ? ['sk', 'pw', 'sp', 'ar'] : ['ctl', 'vel'];
        for (const k of keys) rep[k] = Math.max(1, tru[k] - dir * m());   // 報告寫的與真實相反方向偏
        if (tru.kind === 'F') { const d = m(); rep.lo = Math.max(4, tru.lo + dir * Math.ceil(d / 2)); rep.hi = Math.min(95, tru.hi - dir * Math.floor(d / 2)); }
        else { rep.mx = rep.ssta = Math.max(6, Math.min(STA_MAX, tru.mx - dir * m())); }
      }
      rateP(rep);
      tru.sal = rep.sal; tru.val = rep.sal;   // 薪水照報告開價
      out.push({ rep, tru, style, pos, ok: pos === sc.pos && style === sc.style });
    }
    sc.cands = out;
    if (t === L.human) addNews(L, `${S0.n}回報了：找到 ${out.length} 位${sc.kind === 'F' ? '野手' : '投手'}，到「球隊管理」看名單`, 'good');
    else cpuScoutPick(L, t);
  }
}
function scoutSign(L, t, idx) {
  const T = L.teams[t], sc = T.scout; if (!sc || !sc.cands || !sc.cands[idx]) return null;
  const c = sc.cands[idx], p = c.tru;
  if (!acqOK(L, t)) return { err: ACQ_MSG };
  if (rosFull(L, t, p.kind)) return { err: `名單已滿（上限 ${MAXT} 人），請先釋出一位` };
  if (foreignCnt(L, t) >= FOREIGN_MAX) return { err: `洋將已達上限 ${FOREIGN_MAX} 人` };
  if (cashBlock(L, t)) return { err: '現金是負的，不能簽人' };
  if (capFor(L, t) - payroll(L, t) < p.sal) return { err: LUX ? `會超過硬上限 ${hardCap(L)} 萬` : '月薪上限不夠' };
  L.pl[p.id] = p; L.sal[p.id] = p.sal; L.free.push(p.id); sign(L, t, p.id); fixRoster(L, t); apply(L); acqMark(L, t);
  T.scout = null;
  const diff = p.kind === 'F' ? ['sk', 'pw', 'sp', 'ar'].map(k => p[k] - c.rep[k]) : ['ctl', 'vel'].map(k => p[k] - c.rep[k]);
  if (p.pg != null) p.pgK = 1;
  const sum = diff.reduce((a, b) => a + b, 0), verdict = sum > 0 ? '比報告更強！' : sum < 0 ? '比報告弱一些…' : '跟報告一樣。';
  addNews(L, `${T.name}簽下洋將 ${p.n}（月薪 ${p.sal} 萬），開箱結果：${verdict}${p.pg != null ? `潛力 ${PG[p.pg]} 級（報告評估 ${PG[p.pgR[0]]}～${PG[p.pgR[1]]}）` : ''}`, sum > 0 ? 'good' : sum < 0 ? 'bad' : '');
  return { id: p.id, rep: c.rep, tru: p, sum };
}
function scoutDrop(L, t) { L.teams[t].scout = null; }
function cpuScoutPick(L, t) {   // 電腦：挑報告分數最高、簽得起的；簽不了就放棄
  const T = L.teams[t], sc = T.scout;
  const best = sc.cands.map((c, i) => [c, i]).filter(([c]) => capFor(L, t) - payroll(L, t) >= c.tru.sal).sort((a, b) => b[0].rep.sc - a[0].rep.sc)[0];
  if (best && (best[0].rep.st >= 3) && foreignCnt(L, t) < FOREIGN_MAX && (best[0].tru.kind === 'F' ? cntK(L, t, 'F') < TGTF : cntK(L, t, 'P') < TGTP)) scoutSign(L, t, best[1]);
  T.scout = null;
}
function cpuScoutSend(L, t) {
  const T = L.teams[t];
  if (T.scout || T.cash < 900 || foreignCnt(L, t) >= FOREIGN_MAX || capFor(L, t) - payroll(L, t) < 35 || rnd(L) > 0.15) return;
  const kind = cntK(L, t, 'P') < TGTP && rnd(L) < 0.6 ? 'P' : 'F';
  if (kind === 'F' && cntK(L, t, 'F') >= TGTF) return;
  const tier = T.cash > 1500 ? 3 : 2;
  if (kind === 'F') sendScout(L, t, tier, 'F', POS[ri(L, 8)], Object.keys(SCOUT_F)[ri(L, 4)]);
  else sendScout(L, t, tier, 'P', rnd(L) < 0.6 ? '先發' : '後援', Object.keys(SCOUT_P)[ri(L, 3)]);
}

/* ---------- 戰績與排名 ---------- */
const pct = r => r.w + r.l ? r.w / (r.w + r.l) : 0;
/* 封王魔術數字（半季冠軍）：領先隊再贏幾場（或對手再輸幾場）就確定拿下；同勝率要加賽，所以要「超過」才算封王 */
function magicNum(L, key) {
  if (!L.rec || (key !== 'h1' && key !== 'h2')) return null;
  const R = L.rec[key], ord = standingsOrder(L, key), lead = ord[0], r1 = R[lead];
  const best2 = Math.max(...ord.slice(1).map(t => HALF - R[t].l));   // 其他隊最多還能拿幾勝
  const m = best2 + 1 - r1.w;
  return { t: lead, m, clinched: m <= 0 };
}
function clinchCheck(L) {
  if (DIVS) return divClinchCheck(L);
  const key = L.day <= HALF ? 'h1' : 'h2', M = magicNum(L, key); if (!M) return;
  L.clinch = L.clinch || {};
  const k = L.year + key;
  if (M.clinched && L.clinch[k] == null) { L.clinch[k] = M.t; addNews(L, `🎉 ${L.teams[M.t].name}提前封王！確定拿下${key === 'h1' ? '上' : '下'}半季冠軍`, 'good'); }
}
/* ---------- 分區戰績（MLB 版） ---------- */
function divOrder(L, d, key) { const R = L.rec[key || 'year']; return standingsOrder(L, key || 'year').filter(t => DIVS[d].teams.includes(t)); }
/* 分區封王魔術數字：同勝率看對戰成績，所以保守算「超過」才封王 */
function divMagic(L, d) {
  const R = L.rec.year, ord = divOrder(L, d), lead = ord[0];
  const best2 = Math.max(...ord.slice(1).map(t => DAYS - R[t].l));
  const m = best2 + 1 - R[lead].w; return { t: lead, m, clinched: m <= 0 };
}
/* 外卡排名：每個聯盟非分區領先的球隊 */
function wcOrder(L, lg) { const leaders = DIVS.map((_, d) => divOrder(L, d)[0]); return standingsOrder(L, 'year').filter(t => lgOf(t) === lg && !leaders.includes(t)); }
function divClinchCheck(L) {
  L.clinch = L.clinch || {};
  DIVS.forEach((D, d) => { const M = divMagic(L, d), k = L.year + 'd' + d;
    if (M.clinched && L.clinch[k] == null) { L.clinch[k] = M.t; addNews(L, `🎉 ${L.teams[M.t].name}提前拿下${D.n}分區冠軍！`, 'good'); } });
}
function standingsOrder(L, key) {
  const R = L.rec[key];
  return TIDX().sort((a, b) => pct(R[b]) - pct(R[a]) || (R[b].h2h[a] - R[a].h2h[b]) || ((R[b].rs - R[b].ra) - (R[a].rs - R[a].ra)) || (a - b));
}
function halfEnd(L, key) {
  const R = L.rec[key], ord = standingsOrder(L, key), top = pct(R[ord[0]]);
  const tied = ord.filter(t => pct(R[t]) === top);
  if (tied.length >= 2) {   // 同勝率：加賽一場（取前兩隊）
    L.tb = { key, a: tied[1], h: tied[0], after: L.phase };
    L.phase = 'tiebreak';
    addNews(L, `${key === 'h1' ? '上' : '下'}半季勝率相同！${L.teams[tied[0]].name}、${L.teams[tied[1]].name}加賽一場`, 'half');
    return;
  }
  setHalfChamp(L, key, ord[0]);
}
function setHalfChamp(L, key, t) {
  L.champ[key] = t; L.teams[t].cash += BONUS.half; finAdd(L, t, 'i', 'bonus', BONUS.half);
  addNews(L, `${L.teams[t].name}拿下${key === 'h1' ? '上' : '下'}半季冠軍！獎金 ${BONUS.half} 萬`, 'good');
}
function tiebreakResult(L, s, w) {
  const tb = L.tb, t = s.season.teams[w];
  setHalfChamp(L, tb.key, t);
  L.tb = null; L.phase = 'regular';
  if (tb.key === 'h2') startPlayoff(L); else maybeMidDraft(L);
}
function tiebreakGame(L) { return L.tb ? { a: L.tb.a, h: L.tb.h, kind: 'tb' } : null; }

/* ---------- 季後賽 ---------- */
/* 上、下半季冠軍＋全年勝率最佳的其他球隊。同一隊包辦兩個半季冠軍：直接進台灣大賽，全年第 2、3 名打挑戰賽。
   兩個半季冠軍不同：全年勝率較高的半季冠軍直接進台灣大賽，另一位半季冠軍（帶 1 勝）對第三隊。 */
/* 季後賽每一輪開打前：這一輪的球隊，投手自動補兩天的休息（跟平常沒上場一樣算：先發 8、10…，後援 14，SPA 多回） */
function poRest(L, ts) {
  for (const t of ts) for (const id of L.teams[t].roster) if (L.sta[id] != null && !injured(L, id)) for (let k = 0; k < 2; k++) {
    L.rest[id] = (L.rest[id] || 0) + 1;
    const T0 = L.teams[t]; L.sta[id] = Math.min(L.pl[id].mx, L.sta[id] + staRecover(L, id) + (T0.eqA && T0.eqA.spa && T0.eqA.spa.includes(id) ? 3 : 0));
  }
}
function startPlayoff(L) {
  const yr = standingsOrder(L, 'year'), h1 = L.champ.h1, h2 = L.champ.h2;
  L.champ.year = yr[0]; L.teams[yr[0]].cash += BONUS.year; finAdd(L, yr[0], 'i', 'bonus', BONUS.year);
  addNews(L, `${L.teams[yr[0]].name}以全年勝率第一拿下全年冠軍！獎金 ${BONUS.year} 萬`, 'good');
  let seed1, hi, lo;
  if (h1 === h2) { seed1 = h1; const rest = yr.filter(t => t !== h1); hi = rest[0]; lo = rest[1]; }
  else {
    const [x, y] = yr.indexOf(h1) < yr.indexOf(h2) ? [h1, h2] : [h2, h1];
    seed1 = x; hi = y; lo = yr.find(t => t !== h1 && t !== h2);
  }
  L.phase = 'playoff';
  L.playoff = { seed1, cs: { hi, lo, w: [1, 0], need: 3, games: [] }, ts: null, done: false };
  poRest(L, [hi, lo]);
  addNews(L, `季後挑戰賽：${L.teams[hi].name}（帶 1 勝）對 ${L.teams[lo].name}，五戰三勝；${L.teams[seed1].name}在台灣大賽等待`, 'half');
}
/* ---------- MLB 季後賽：每聯盟 2 個分區冠軍＋1 個外卡；戰績較好的分區冠軍輪空，另一個分區冠軍對外卡（三戰兩勝）→ 聯盟冠軍賽（五戰三勝）→ 世界大賽（七戰四勝） ---------- */
const PO_NEED = LG.poNeed || [2, 3, 4];
function startPlayoffMLB(L) {
  const R = L.rec.year, yr = standingsOrder(L, 'year');
  L.champ.year = yr[0]; L.teams[yr[0]].cash += BONUS.year; finAdd(L, yr[0], 'i', 'bonus', BONUS.year);
  addNews(L, `${L.teams[yr[0]].name}以全聯盟最佳戰績作收！獎金 ${BONUS.year} 萬`, 'good');
  const divW = DIVS.map((D, d) => { const t = divOrder(L, d)[0]; L.teams[t].cash += BONUS.half; finAdd(L, t, 'i', 'bonus', BONUS.half); addNews(L, `${L.teams[t].name}拿下${D.n}分區冠軍！獎金 ${BONUS.half} 萬`, 'good'); return t; });
  L.champ.divs = divW;
  if (LG.po6) return startPlayoff6(L, divW, yr);
  const ser = [], seeds = {};
  (LG.lgN || ['聯盟一', '聯盟二']).forEach((nm, lg) => {
    const dw = divW.filter(t => lgOf(t) === lg).sort((a, b) => yr.indexOf(a) - yr.indexOf(b)), wc = wcOrder(L, lg)[0];
    seeds[lg] = [dw[0], dw[1], wc];
    ser.push({ id: 'wc' + lg, lg, r: 1, hi: dw[1], lo: wc, w: [0, 0], need: PO_NEED[0], games: [] });
    addNews(L, `${nm}季後賽：${L.teams[dw[0]].name}輪空；${L.teams[dw[1]].name}對外卡 ${L.teams[wc].name}（${PO_NEED[0] * 2 - 1} 戰 ${PO_NEED[0]} 勝）`, 'half');
  });
  L.phase = 'playoff'; L.playoff = { mlb: true, seeds, ser, done: false };
  poRest(L, ser.flatMap(S => [S.hi, S.lo]));
}
/* 夢幻聯盟：單一聯盟 6 隊。4 個分區冠軍依戰績排第 1–4 種子，外卡 2 隊是第 5、6 種子。
   第 1、2 種子輪空；外卡賽 3 對 6、4 對 5（三戰兩勝）→ 四強：第 1 種子對剩下種子較低的、第 2 種子對另一隊（五戰三勝）→ 台灣大賽（七戰四勝） */
function startPlayoff6(L, divW, yr) {
  const dw = divW.slice().sort((a, b) => yr.indexOf(a) - yr.indexOf(b)), wc = wcOrder(L, 0).slice(0, 2);
  const seed = dw.concat(wc);   // seed[0] = 第 1 種子
  const ser = [{ id: 'wcA', lg: 0, r: 1, hi: seed[2], lo: seed[5], w: [0, 0], need: PO_NEED[0], games: [] }, { id: 'wcB', lg: 0, r: 1, hi: seed[3], lo: seed[4], w: [0, 0], need: PO_NEED[0], games: [] }];
  L.phase = 'playoff'; L.playoff = { mlb: true, six: true, seed, seeds: { 0: seed }, ser, done: false };
  poRest(L, ser.flatMap(S => [S.hi, S.lo]));
  addNews(L, `外卡：${wc.map(t => L.teams[t].name).join('、')}搶下最後兩張季後賽門票`, 'half');
  addNews(L, `季後賽：${L.teams[seed[0]].name}、${L.teams[seed[1]].name}輪空；外卡賽 ${L.teams[seed[2]].name} 對 ${L.teams[seed[5]].name}、${L.teams[seed[3]].name} 對 ${L.teams[seed[4]].name}（${PO_NEED[0] * 2 - 1} 戰 ${PO_NEED[0]} 勝）`, 'half');
}
function po6Next(L, S, win) {
  const P = L.playoff, sd = t => P.seed.indexOf(t);
  if (S.r === 1) {
    const r1 = P.ser.filter(x => x.r === 1); if (r1.some(x => serWin(x) == null)) return;
    const [lo1, lo2] = r1.map(serWin).sort((a, b) => sd(b) - sd(a));   // lo1：種子較低（數字較大）的勝隊
    P.ser.push({ id: 'sfA', lg: 0, r: 2, hi: P.seed[0], lo: lo1, w: [0, 0], need: PO_NEED[1], games: [] }, { id: 'sfB', lg: 0, r: 2, hi: P.seed[1], lo: lo2, w: [0, 0], need: PO_NEED[1], games: [] });
    poRest(L, [P.seed[0], lo1, P.seed[1], lo2]);
    addNews(L, `四強賽：${L.teams[P.seed[0]].name} 對 ${L.teams[lo1].name}、${L.teams[P.seed[1]].name} 對 ${L.teams[lo2].name}（${PO_NEED[1] * 2 - 1} 戰 ${PO_NEED[1]} 勝）`, 'half');
  } else if (S.r === 2) {
    const r2 = P.ser.filter(x => x.r === 2); if (r2.some(x => serWin(x) == null)) return;
    const [hi, lo] = r2.map(serWin).sort((a, b) => sd(a) - sd(b));
    P.ser.push({ id: 'ts', lg: -1, r: 3, hi, lo, w: [0, 0], need: PO_NEED[2], games: [] }); poRest(L, [hi, lo]);
    addNews(L, `台灣大賽：${L.teams[hi].name} 對 ${L.teams[lo].name}（${PO_NEED[2] * 2 - 1} 戰 ${PO_NEED[2]} 勝）`, 'half');
  }
}
const serWin = S => S.w[0] >= S.need ? S.hi : S.w[1] >= S.need ? S.lo : null;
function mlbGames(L) { const P = L.playoff; if (!P || P.done) return []; return P.ser.filter(S => serWin(S) == null).map(S => ({ a: S.lo, h: S.hi, kind: 'po', sid: S.id })); }
function poName(L, S) { if (L.playoff && L.playoff.six) return S.r === 1 ? '外卡賽' : S.r === 2 ? '四強賽' : '台灣大賽'; const nm = (LG.lgN || [])[S.lg] || ''; return S.r === 1 ? `${nm}外卡系列賽` : S.r === 2 ? `${nm}冠軍賽` : '世界大賽'; }
function mlbResult(L, s, w) {
  const P = L.playoff, t = s.season.teams[w], [a, h] = s.season.teams;
  const S = P.ser.find(x => serWin(x) == null && ((x.hi === h && x.lo === a) || (x.hi === a && x.lo === h))); if (!S) return;
  S.w[t === S.hi ? 0 : 1]++; S.games.push(s.score.slice());
  const win = serWin(S); if (win == null) return;
  const lose = win === S.hi ? S.lo : S.hi;
  addNews(L, `${L.teams[win].name}贏得${poName(L, S)} ${Math.max(...S.w)}:${Math.min(...S.w)}${S.r < 3 ? '，晉級！' : ''}`, 'good');
  if (P.six && S.r < 3) po6Next(L, S, win);
  else if (S.r === 1) { P.ser.push({ id: 'cs' + S.lg, lg: S.lg, r: 2, hi: P.seeds[S.lg][0], lo: win, w: [0, 0], need: PO_NEED[1], games: [] }); poRest(L, [P.seeds[S.lg][0], win]); }
  else if (S.r === 2) {
    const other = P.ser.find(x => x.r === 2 && x.lg !== S.lg);
    if (other && serWin(other) != null) { const x = win, y = serWin(other), yr = standingsOrder(L, 'year'), [hi, lo] = yr.indexOf(x) < yr.indexOf(y) ? [x, y] : [y, x];
      P.ser.push({ id: 'ws', lg: -1, r: 3, hi, lo, w: [0, 0], need: PO_NEED[2], games: [] }); poRest(L, [hi, lo]); addNews(L, `世界大賽：${L.teams[hi].name} 對 ${L.teams[lo].name}`, 'half'); }
  } else {
    P.done = true; P.champ = win; P.runner = lose;
    L.teams[win].cash += BONUS.champ; L.teams[lose].cash += BONUS.runner; finAdd(L, win, 'i', 'bonus', BONUS.champ); finAdd(L, lose, 'i', 'bonus', BONUS.runner);
    addNews(L, `🏆 ${L.teams[win].name}奪下第 ${L.year} 季${poName(L, S)}冠軍！`, 'good');
    L.hist.push({ year: L.year, champ: win, runner: lose, divs: L.champ.divs, best: L.champ.year, rec: L.rec.year.map(r => [r.w, r.l]) });
    startOffseason(L);
  }
}
function playoffGame(L) {
  const P = L.playoff; if (!P || P.done) return null;
  const S = P.ts || P.cs;
  return { a: S.lo, h: S.hi, kind: 'po' };    // 高種子當主隊（後攻）
}
function playoffResult(L, s, w) {
  if (DIVS) return mlbResult(L, s, w);
  const P = L.playoff, S = P.ts || P.cs, t = s.season.teams[w];
  S.w[t === S.hi ? 0 : 1]++; S.games.push(s.score.slice());
  if (S.w[0] >= S.need || S.w[1] >= S.need) {
    const win = S.w[0] >= S.need ? S.hi : S.lo, lose = win === S.hi ? S.lo : S.hi;
    if (!P.ts) {
      addNews(L, `${L.teams[win].name}贏得季後挑戰賽 ${S.w[win === S.hi ? 0 : 1]}:${S.w[win === S.hi ? 1 : 0]}，晉級台灣大賽！`, 'good');
      P.ts = { hi: P.seed1, lo: win, w: [0, 0], need: 4, games: [] }; poRest(L, [P.seed1, win]);
    } else {
      P.done = true; P.champ = win; P.runner = lose;
      L.teams[win].cash += BONUS.champ; L.teams[lose].cash += BONUS.runner; finAdd(L, win, 'i', 'bonus', BONUS.champ); finAdd(L, lose, 'i', 'bonus', BONUS.runner);
      addNews(L, `🏆 ${L.teams[win].name}奪下第 ${L.year} 季台灣大賽總冠軍！`, 'good');
      L.hist.push({ year: L.year, champ: win, runner: lose, h1: L.champ.h1, h2: L.champ.h2, best: L.champ.year, rec: L.rec.year.map(r => [r.w, r.l]) });
      startOffseason(L);
    }
  }
}

/* ---------- 季末個人獎項（例行賽成績） ---------- */
const AWARD = { mvp: 30, cy: 30, title: 10, nine: 5, glove: 5, roy: 10 };
/* ---------- 依表現調薪（每年季末自動計算，單年最多 ±25%） ----------
   2026/12/08：個人月薪上限＝下一季球隊月薪上限的 15%（跟著聯盟上限長；已經超過的人不減薪，但不能再加）；
   加薪打折看年齡：31–35 歲 ×0.7、36 歲以上 ×0.5（減薪照常）。 */
const RAISE_MAX = 0.25, SAL_MAX = 200, SAL_MIN = 10, SAL_CAP_PCT = LG.oldSal ? 0 : 0.15;   // MLB 版（oldSal）維持舊規則：個人最高 200、加薪不看年齡
const salMax = L => SAL_CAP_PCT ? Math.round(capOf(L.year + 1) * SAL_CAP_PCT) : SAL_MAX;   // 個人月薪上限（下一季）
const raiseAgeK = age => LG.oldSal ? 1 : age >= 36 ? 0.5 : age >= 31 ? 0.7 : 1;
function perfRaises(L) {
  const G = Math.max(1, ...L.rec.year.map(r => r.w + r.l));
  const st = id => L.stats[id] || {};
  const pa = x => (x.ab || 0) + (x.bb || 0);
  const ops = x => { const n = pa(x); if (!n || !x.ab) return 0; return (x.h + (x.bb || 0)) / n + (x.h + (x.d || 0) + 3 * x.hr) / x.ab; };
  const era = x => x.outs ? E.ern(x) * 27 / x.outs : 99;
  const owned = Object.keys(L.own).filter(id => L.pl[id]);
  const qF = owned.filter(id => L.pl[id].kind === 'F' && pa(st(id)) >= 2 * G);
  const isSP = id => spOK(L, id);
  const qSP = owned.filter(id => L.pl[id].kind === 'P' && isSP(id) && (st(id).outs || 0) >= 1.5 * G);
  const qRP = owned.filter(id => L.pl[id].kind === 'P' && !isSP(id) && (st(id).outs || 0) >= 0.4 * G);
  // 在同類球員中的排名百分位（0 = 最好）
  const rank = (list, f, asc) => { const s = list.slice().sort((a, b) => asc ? f(a) - f(b) : f(b) - f(a)); const m = {}; s.forEach((id, i) => { m[id] = list.length > 1 ? i / (list.length - 1) : 0; }); return m; };
  const tier = (p, steps) => { for (const [lim, v] of steps) if (p <= lim) return v; return 0; };
  const MAIN = [[0.05, 22, '頂尖'], [0.15, 16, '前段'], [0.3, 10, '中上'], [0.75, 5, '穩定']];
  const mainTier = p => { for (const [lim, v, n] of MAIN) if (p <= lim) return [v, n]; return [-6, '表現不佳']; };
  const rOps = rank(qF, id => ops(st(id))), rHr = rank(qF, id => st(id).hr || 0), rSb = rank(qF, id => st(id).sb || 0);
  const rSp = rank(qSP, id => era(st(id)), true), rW = rank(qSP, id => st(id).w || 0), rK = rank(qSP, id => st(id).k || 0);
  const rRp = rank(qRP, id => era(st(id)), true), rSv = rank(qRP, id => st(id).sv || 0), rHd = rank(qRP, id => st(id).hd || 0);
  const aw = {}; for (const a of (L.awards && L.awards[L.year]) || []) (aw[a.id] = aw[a.id] || []).push(a);
  const AWP = { mvp: 10, cy: 10, roy: 8, nine: 5, glove: 3 };
  const res = {};
  for (const id of owned) {
    const p = L.pl[id], x = st(id), why = []; let pct = 0;
    const add = (v, t) => { if (v) { pct += v; why.push(`${t} ${v > 0 ? '+' : ''}${v}%`); } };
    if (p.kind === 'F') {
      if (rOps[id] != null) { const [v, n] = mainTier(rOps[id]); add(v, `打擊${n}（OPS 排第 ${Math.round(rOps[id] * (qF.length - 1)) + 1}/${qF.length}）`);
        add(tier(rHr[id], [[0.1, 6], [0.25, 3]]), `全壘打 ${x.hr || 0} 支`); add(tier(rSb[id], [[0.1, 3]]), `盜壘 ${x.sb || 0} 次`); }
      else if (pa(x) >= 0.7 * G) add(0, ''); else add(-5, '出賽太少');
    } else if (isSP(id)) {
      if (rSp[id] != null) { const [v, n] = mainTier(rSp[id]); add(v, `先發${n}（防禦率 ${era(x).toFixed(2)}）`);
        add(tier(rW[id], [[0.1, 5]]), `${x.w || 0} 勝`); add(tier(rK[id], [[0.1, 4]]), `${x.k || 0} 次三振`); }
      else if ((x.outs || 0) >= 0.5 * G) add(0, ''); else add(-5, '出賽太少');
    } else {
      if (rRp[id] != null) { const [v, n] = mainTier(rRp[id]); add(Math.round(v * 0.8), `後援${n}（防禦率 ${era(x).toFixed(2)}）`);
        if (x.sv) add(tier(rSv[id], [[0.08, 8], [0.2, 4]]), `${x.sv} 次救援`); if (x.hd) add(tier(rHd[id], [[0.08, 5], [0.2, 3]]), `${x.hd} 次中繼`); }
      else if ((x.outs || 0) >= 0.15 * G) add(0, ''); else add(-5, '出賽太少');
    }
    for (const a of aw[id] || []) { const k = AWP[a.k] != null ? a.k : 'title'; add(AWP[k] != null ? AWP[k] : 5, a.label); }
    const ak = raiseAgeK(p.age || 28);
    if (pct > 0 && ak < 1) { const v = Math.round(pct * ak); why.push(`${p.age} 歲加薪打 ${ak * 10} 折（${pct}% → ${v}%）`); pct = v; }
    const lim = Math.round(RAISE_MAX * 100); let cut = Math.max(-lim, Math.min(lim, pct));
    if (cut !== pct) why.push(`單年調幅上限 ${cut > 0 ? '+' : ''}${cut}%`);
    const old = L.sal[id], mx = salMax(L);
    let to = Math.max(SAL_MIN, Math.round(old * (1 + cut / 100)) + (cut > 0 && old * cut / 100 < 2 ? 1 : 0));
    if (!SAL_CAP_PCT) to = Math.min(SAL_MAX, to);   // 舊規則：直接壓在 200
    else if (cut > 0 && to > mx) { to = Math.max(old, mx); why.push(`個人月薪上限 ${mx} 萬`); cut = Math.round((to / old - 1) * 100); }
    res[id] = { from: old, to, pct: cut, why };
  }
  return res;
}
function seasonAwards(L) {
  const G = Math.max(1, ...L.rec.year.map(r => r.w + r.l)), out = [];
  const St = Object.entries(L.stats).filter(([id]) => L.pl[id]);
  const bat = St.filter(([id, x]) => L.pl[id].kind === 'F' && x.ab != null);
  const pit = St.filter(([id, x]) => L.pl[id].kind === 'P' && x.outs);
  const pa = x => x.ab + x.bb, avg = x => x.ab ? x.h / x.ab : 0, era = x => E.ern(x) * 27 / x.outs;
  // 打擊價值：簡化 wOBA × 打席，與聯盟平均比較
  const wob = x => { const d = x.d || 0, one = x.h - d - x.hr; return pa(x) ? (0.7 * x.bb + 0.9 * one + 1.25 * d + 2 * x.hr) / pa(x) : 0; };
  const tPA = bat.reduce((a, [, x]) => a + pa(x), 0) || 1, lgw = bat.reduce((a, [, x]) => a + wob(x) * pa(x), 0) / tPA;
  const bval = x => (wob(x) - lgw) * pa(x) / 1.2 + (x.sb || 0) * 0.2;
  const tOut = pit.reduce((a, [, x]) => a + x.outs, 0) || 1, lgra = pit.reduce((a, [, x]) => a + x.r, 0) * 27 / tOut;
  const pval = x => lgra * x.outs / 27 - x.r + (x.k || 0) * 0.05;
  const give = (k, label, id, val, amt) => { if (!id) return; const t = L.own[id]; out.push({ k, label, id, n: L.pl[id].n, t: t == null ? null : t, val, amt }); if (t != null) { L.teams[t].cash = Math.round((L.teams[t].cash + amt) * 10) / 10; finAdd(L, t, 'i', 'bonus', amt); } };
  const best = (arr, f, ok) => { let b = null; for (const e of arr) if (!ok || ok(e[1])) { const v = f(e[1]); if (b === null || v > b[1]) b = [e[0], v]; } return b; };
  const fmt3 = v => v.toFixed(3).replace(/^0/, '');
  const qB = x => pa(x) >= 2.5 * G, qP = x => x.outs >= 3 * G;
  let b;
  if ((b = best(bat, bval, x => pa(x) >= 2 * G))) give('mvp', '年度 MVP', b[0], `打擊 ${fmt3(avg(L.stats[b[0]]))}・${L.stats[b[0]].hr} 轟・${L.stats[b[0]].rbi} 打點`, AWARD.mvp);
  if ((b = best(pit, pval, x => x.outs >= 1.5 * G))) { const x = L.stats[b[0]]; give('cy', '最佳投手', b[0], `${x.w || 0} 勝・防禦率 ${era(x).toFixed(2)}・${x.k} 三振`, AWARD.cy); }
  if ((b = best(bat, avg, qB))) give('avg', '打擊王', b[0], fmt3(b[1]), AWARD.title);
  if ((b = best(bat, x => x.hr + avg(x) / 10))) give('hr', '全壘打王', b[0], `${L.stats[b[0]].hr} 支`, AWARD.title);
  if ((b = best(bat, x => x.rbi + avg(x) / 10))) give('rbi', '打點王', b[0], `${L.stats[b[0]].rbi} 分`, AWARD.title);
  if ((b = best(bat, x => (x.sb || 0) + avg(x) / 10)) && L.stats[b[0]].sb) give('sb', '盜壘王', b[0], `${L.stats[b[0]].sb} 次`, AWARD.title);
  if ((b = best(pit, x => (x.w || 0) - era(x) / 100))) give('w', '勝投王', b[0], `${L.stats[b[0]].w || 0} 勝`, AWARD.title);
  if ((b = best(pit, x => (x.k || 0) - era(x) / 100))) give('k', '三振王', b[0], `${L.stats[b[0]].k} 次`, AWARD.title);
  if ((b = best(pit, x => -era(x), qP))) give('era', '防禦率王', b[0], era(L.stats[b[0]]).toFixed(2), AWARD.title);
  if ((b = best(pit, x => (x.sv || 0) - era(x) / 100)) && L.stats[b[0]].sv) give('sv', '救援王', b[0], `${L.stats[b[0]].sv} 次`, AWARD.title);
  // 最佳九人（2026/12/11）：看「在那個守位上場時」的打擊成績，在該守位至少 2×場數 個打席；每人只拿一個守位（價值最高的先分配）
  // 舊存檔沒有分守位的打擊紀錄：照舊用主守位，指定打擊從剩下的打者中選
  const SL9 = POS.concat(['DH']), ZH9 = Object.assign({ DH: '指定打擊' }, POS_ZH);
  if (bat.some(([, x]) => x.bp)) {
    const cand = [];
    for (const [id, x] of bat) for (const pos of SL9) { const B = x.bp && x.bp[pos]; if (B && pa(B) >= 2 * G) cand.push({ id, pos, v: bval(B), B }); }
    cand.sort((a, c) => c.v - a.v);
    const done = new Set(), used = new Set();
    for (const c of cand) { if (done.has(c.pos) || used.has(c.id)) continue; done.add(c.pos); used.add(c.id);
      give('nine', `最佳九人・${ZH9[c.pos]}`, c.id, `${fmt3(avg(c.B))}・${c.B.hr} 轟（守${ZH9[c.pos]} ${c.B.g} 場）`, AWARD.nine); }
  } else {
    const taken = new Set();
    for (const pos of POS) {
      if ((b = best(bat.filter(([id]) => L.pl[id].pos[0] === pos), bval, x => pa(x) >= 2 * G))) { taken.add(b[0]); const x = L.stats[b[0]]; give('nine', `最佳九人・${POS_ZH[pos]}`, b[0], `${fmt3(avg(x))}・${x.hr} 轟`, AWARD.nine); }
    }
    if ((b = best(bat.filter(([id]) => !taken.has(id)), bval, x => pa(x) >= 2 * G))) { const x = L.stats[b[0]]; give('nine', '最佳九人・指定打擊', b[0], `${fmt3(avg(x))}・${x.hr} 轟`, AWARD.nine); }
  }
  // 金手套：該守位的守備成功率（接殺＋對決勝）÷（機會＋對決），機會至少要該守位最多者的四成
  for (const pos of POS) {
    const c = bat.map(([id, x]) => [id, x.fld && x.fld[pos]]).filter(e => e[1]);
    const mx = Math.max(0, ...c.map(e => e[1][0] + e[1][3])); if (!mx) continue;
    const g = c.filter(e => e[1][0] + e[1][3] >= Math.max(5, 0.4 * mx)).map(([id, f]) => [id, (f[1] + f[2]) / (f[0] + f[3]) + f[2] * 0.002]);
    if (!g.length) continue; g.sort((a, b2) => b2[1] - a[1]);
    const f = L.stats[g[0][0]].fld[pos];
    give('glove', `金手套・${POS_ZH[pos]}`, g[0][0], `守備成功率 ${fmt3((f[1] + f[2]) / (f[0] + f[3]))}・${f[0] + f[3]} 次機會・助殺 ${f[2]}`, AWARD.glove);
  }
  // 新人王：這一季的季中、季末（開季前）新秀；舊存檔的新秀記的是前一年
  const roo = St.filter(([id]) => { const p = L.pl[id]; return p.rookie != null && (p.pot ? p.rookie === L.year : p.rookie === L.year - 1); });
  const rv = x => x.outs ? pval(x) : bval(x);
  if ((b = best(roo, rv, x => (x.outs ? x.outs >= 0.5 * G : pa(x) >= G)))) give('roy', '新人王', b[0], L.pl[b[0]].kind === 'P' ? `防禦率 ${era(L.stats[b[0]]).toFixed(2)}` : `${fmt3(avg(L.stats[b[0]]))}・${L.stats[b[0]].hr} 轟`, AWARD.roy);
  (L.awards = L.awards || {})[L.year] = out;
  const mine = out.filter(a => a.t === L.human).reduce((a, x) => a + x.amt, 0);
  addNews(L, `第 ${L.year} 季個人獎項揭曉：MVP ${(out.find(a => a.k === 'mvp') || {}).n || '—'}、最佳投手 ${(out.find(a => a.k === 'cy') || {}).n || '—'}${mine ? `；你的球隊拿到獎金 ${Math.round(mine)} 萬` : ''}`, 'good');
  return out;
}
/* ---------- 季末：調薪、新秀 ---------- */
function startOffseason(L) {
  L.phase = 'offseason';
  sharePay(L);   // 季後賽的基金也分掉
  seasonAwards(L);
  // 重新評分（星級、身價）
  for (const id in L.pl) { const p = L.pl[id]; p.sc = scoreOf(p); p.st = starOf(p, p.sc); p.val = salOf(p, p.sc); }
  for (const id of L.free) L.sal[id] = L.pl[id].val;        // 自由球員依新身價
  L.off = { step: 'raise' };
  // 依本季表現自動調薪（取代原本的 0/5/10% 調薪）
  const R = perfRaises(L); L.off.raises = R;
  for (const id in R) { L.sal[id] = R[id].to; L.pl[id].sal = R[id].to; }
  for (let t = 0; t < NT; t++) { const T = L.teams[t]; T.raise = {}; T.tier = {}; }
  apply(L);
}
const SUR = '陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余趙盧梁顏柯翁魏孫戴范方宋鄧'.split('');
const GIV = '志明家豪建宏俊傑冠宇承翰宗柏彥廷子昱浩然信文彬育成國華士弘品睿聖哲威少軍岳霖書民耀勳恩祐霆崴皓翔'.split('');
/* MLB 版：英文名字（名＋姓） */
function engName(L) { const used = new Set(Object.values(L.pl).map(p => p.n)), [A, B] = LG.names2; for (let i = 0; i < 500; i++) { const n = A[ri(L, A.length)] + ' ' + B[ri(L, B.length)]; if (!used.has(n)) return n; } return A[0] + ' ' + B[0] + ' ' + ri(L, 999); }
function rookieName(L) { if (LG.names2) return engName(L); const used = new Set(Object.values(L.pl).map(p => p.n)); for (;;) { const n = SUR[ri(L, SUR.length)] + GIV[ri(L, GIV.length)] + GIV[ri(L, GIV.length)]; if (!used.has(n)) return n; } }
/* 新球員庫（Excel）：新秀、洋將投手的結果表直接拿 Excel 裡同類型投手的表（三振區、四壞區、打向分布），不用舊版的產生規則；
   舊版的產生規則三振區太小（平均 11 格，Excel 約 24 格），新秀一多，整個聯盟的三振就越來越少、得分越來越高 */
const TY_MAP = { 三振王: ['三振王', '三振型'], 精準控球: ['平均'], 軟投: ['滾地球', '平均'], 火球暴投: ['三振型'], 滾地球高手: ['滾地球高手', '滾地球'] };
function poolTy(ty) {   // 這個類型在 Excel 球員庫裡有沒有；沒有就換成最接近的
  if (!LGD) return ty; const has = t => LGD.pitchers.some(p => p.ty === t);
  if (has(ty)) return ty; for (const t of TY_MAP[ty] || []) if (has(t)) return t; return '平均';
}
function poolTable(L, ty) {
  const c = LGD.pitchers.filter(p => p.ty === ty && p.tb);
  const src = c.length ? c[ri(L, c.length)] : LGD.pitchers[ri(L, LGD.pitchers.length)];
  const nt = {}; for (const z in src.tb) nt[z] = src.tb[z].slice(); return nt;
}
function makeTable(L, ty) {
  if (SC_NEW && LGD) return poolTable(L, ty);
  const [k, bb, inf] = SD.arch[ty], mid = (bb - 1) - k;
  const w = { C: 0.15, '1B': 1, '2B': 1.5, '3B': 1, SS: 1.5, LF: 1, CF: 1.5, RF: 1 };   // 中線的球比較多
  for (const p in w) w[p] *= 0.85 + rnd(L) * 0.3;
  const infw = ['C', '1B', '2B', '3B', 'SS'].reduce((a, p) => a + w[p], 0), ofw = w.LF + w.CF + w.RF;
  const raw = {}; for (const p of POS) raw[p] = (INF[p] ? w[p] / infw * inf : w[p] / ofw * (1 - inf)) * mid;
  const cnt = {}; for (const p of POS) cnt[p] = Math.max(1, Math.floor(raw[p]));
  let sum = () => POS.reduce((a, p) => a + cnt[p], 0);
  while (sum() < mid) { const p = POS.slice().sort((a, b) => (raw[b] - cnt[b]) - (raw[a] - cnt[a]))[0]; cnt[p]++; }
  while (sum() > mid) { const p = POS.slice().sort((a, b) => (cnt[b] - raw[b]) - (cnt[a] - raw[a]))[0]; cnt[p]--; }
  const t = { K: [1, k] }; let cur = k + 1;
  for (const p of POS) { t[p] = [cur, cur + cnt[p] - 1]; cur += cnt[p]; }
  t.BB = [bb, 100]; return t;
}
function makeRookies(L, kind) {
  const yr = L.year, tg = kind === 'mid' ? 'M' : 'E', ids = [], pot = L.year + (kind === 'mid' ? 1 : 0);   // 潛力：季中新秀到下一季結束，季末新秀到這一季結束
  const clip = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)));
  const lift = () => { const r = rnd(L); return r < 0.04 ? 2 : r < 0.2 ? 1 : 0; };   // 偶有亮點
  for (let i = 0; i < (LG.rookies ? LG.rookies[0] : 12); i++) {
    const pos0 = POS[ri(L, 8)], extra = POS.filter(p => p !== pos0 && (INF[p] ? INF[pos0] : !INF[pos0]) && p !== 'C');
    const pos = [pos0].concat(pos0 === 'C' ? [] : shuffle(L, extra).slice(0, ri(L, 3)));
    const dv = clip(gauss(L, 0.3, 1), -2, 3), lv = lift(), talent = [0, 13, 18][lv];
    const p = { kind: 'F', id: `SR${yr}${tg}F${i + 1}`, n: rookieName(L), tm: '新秀', pos, sk: clip(gauss(L, 11 + talent, 6), 2, 40), pw: clip(gauss(L, 10 + talent, 7), 2, 40),
      sp: clip(gauss(L, 18, 9), 2, 46), ar: clip(gauss(L, 20, 6), 6, 36), b: rnd(L) < 0.4 ? 'L' : 'R', rookie: yr, pot, age: 20, tag: '新秀' };
    const inf = INF[pos0];
    p.lo = Math.max(4, (inf ? 6 : 10) - 2 * dv + 3); p.hi = Math.min(94, (inf ? 76 : 75) + 4 * dv - 3); p.dv = dv;
    if (zOn()) zRookie(L, p, lv);
    gsScale(p); p.sc = fScore(p); p.st = starOf(p, p.sc); p.sal = rookieSal(p); p.val = p.sal;
    potSet(L, p, potPick(L, POT_ROOKIE), false);   // 潛力等級：選秀時只看到範圍
    L.pl[p.id] = p; L.sal[p.id] = p.sal; L.free.push(p.id); ids.push(p.id);
  }
  const TY = ['平均', '平均', '三振型', '滾地球', '飛球', '精準控球', '軟投', '火球暴投', '三振王', '滾地球高手'];
  for (let i = 0; i < (LG.rookies ? LG.rookies[1] : 8); i++) {
    const ty0 = TY[ri(L, TY.length)], ty = SC_NEW ? poolTy(ty0) : ty0, A = SD.arch[ty0], start = rnd(L) < 0.45, lv = lift(), tl = [0, 4, 6][lv];
    const p = { kind: 'P', id: `SR${yr}${tg}P${i + 1}`, n: rookieName(L), tm: '新秀', role: start ? '先發' : '後援', ty, sta: start ? 5 + ri(L, 2) : 3,
      ctl: Math.max(1, Math.round(clip(gauss(L, 16, 6), 4, 34) * 0.6) + A[3] + tl), vel: Math.max(1, Math.round(clip(gauss(L, 22, 6), 8, 40) * 0.5) + A[4] + tl),
      th: rnd(L) < 0.3 ? 'L' : 'R', rookie: yr, pot, age: 20, tag: '新秀' };
    p.tb = makeTable(L, ty); p._ctr = 1; p.mx = p.ssta = (start ? 22 + ri(L, 8) : 20 + ri(L, 4)) + (ri(L, 3) - 1) / 3;
    if (zOn()) zRookie(L, p, lv);
    gsScale(p); p.sc = pScore(p); p.base = { sc: p.sc, ctl: p.ctl, vel: p.vel, ssta: p.ssta, k: p.tb.K[1] }; p.dctl = 1.07; p.dvel = 2.67;
    p.st = starOf(p, p.sc); p.sal = rookieSal(p); p.val = p.sal;
    staFix1(L, p); potSet(L, p, potPick(L, POT_ROOKIE), false);
    L.pl[p.id] = p; L.sal[p.id] = p.sal; L.free.push(p.id); ids.push(p.id);
  }
  legendRookies(L, ids, pot);
  apply(L);
  return ids;
}
/* ---------- 傳奇新秀（2026/12/26，只在中職季賽）：每次新秀選秀隨機出現 1 位（30% 機會 2 位）已退休或旅外的本土球星年輕版
   名單在 legend_data.js（tools/gen_legend.js 產生，巔峰能力已換算成中職刻度）。年輕版：技巧、力量、控球、球威約巔峰七成，跑速、肩力、守備接近巔峰，潛力固定 S（公開）
   被選走的傳奇在同一份存檔不會再出現；沒人選的會回到名單，之後還有機會出現 */
const LEG_YOUNG = { sk: 0.7, pw: 0.7, ctl: 0.7, vel: 0.7, sp: 0.95, ar: 0.9, rng: 0.9 }, LEG_N2 = 0.3;
function legendRookies(L, ids, pot) {
  const LEG = root.YQ_LEGEND; if (!LEG || !LGX || LGX.id !== 'cpbl') return;
  const own = L.legOwn = L.legOwn || {};
  for (const i of L.legUsed || []) if (L.own['LGD' + i] != null) own[i] = 1;   // 被選走過
  const used = L.legUsed = (L.legUsed || []).filter(i => own[i] || L.pl['LGD' + i]), left = LEG.filter(x => !used.includes(x.id)); if (!left.length) return;
  const n = Math.min(left.length, 1 + (rnd(L) < LEG_N2 ? 1 : 0)), yr = L.year;
  for (const x of shuffle(L, left).slice(0, n)) {
    used.push(x.id); const Y = LEG_YOUNG, id = 'LGD' + x.id;
    let p;
    if (x.kind === 'F') {
      const c = (x.lo + x.hi) / 2, h = (x.hi - x.lo) / 2 * Y.rng;
      p = { kind: 'F', id, n: x.n, tm: '新秀', pos: x.pos.slice(), sk: Math.max(1, Math.round(x.sk * Y.sk)), pw: Math.max(1, Math.round(x.pw * Y.pw)), sp: Math.max(1, Math.round(x.sp * Y.sp)), ar: Math.max(1, Math.round(x.ar * Y.ar)),
        lo: Math.max(2, Math.round(c - h)), hi: Math.min(96, Math.round(c + h)), dv: x.dv || 0, b: x.b || 'R', rookie: yr, pot, age: 20, tag: '傳奇新秀', legend: 1, zgen: 1 };
      p.sc = fScore(p);
    } else {
      p = { kind: 'P', id, n: x.n, tm: '新秀', role: x.role || '先發', ty: x.ty, sta: 5, ctl: Math.max(1, Math.round(x.ctl * Y.ctl)), vel: Math.max(1, Math.round(x.vel * Y.vel)),
        th: x.th || 'R', rookie: yr, pot, age: 20, tag: '傳奇新秀', legend: 1, zgen: 1 };
      p.tb = JSON.parse(JSON.stringify(x.tb)); p._ctr = 1; p.mx = p.ssta = p.mx0 = x.mx; p.staV = 2;
      p.sc = pScore(p); p.base = { sc: p.sc, ctl: p.ctl, vel: p.vel, ssta: p.ssta, k: p.tb.K[1] }; p.dctl = 1.07; p.dvel = 2.67;
    }
    p.st = starOf(p, p.sc); p.sal = rookieSal(p); p.val = p.sal;
    potSet(L, p, 4, true);
    L.pl[id] = p; L.sal[id] = p.sal; L.free.push(id); ids.push(id);
    addNews(L, `🌟 傳奇新秀登場：年輕的 ${x.n} 出現在這次新秀選秀名單！`);
  }
}
const rookieSal = p => Math.max(10, Math.min(25, Math.round(10 + (p.st - 1) * 5)));   // 新秀合約：10～25 萬
function setRaise(L, t, id, v) { if (L.phase === 'offseason' && L.off.step === 'raise' && L.teams[t].roster.includes(id)) L.teams[t].raise[id] = v; }
const raisedSal = (L, t, id) => { const r = L.teams[t].raise[id] || 0; return r ? Math.max(L.sal[id] + 1, Math.round(L.sal[id] * (1 + r / 100))) : L.sal[id]; };
function payrollAfterRaise(L, t) { return L.teams[t].roster.reduce((a, id) => a + raisedSal(L, t, id), 0); }
function confirmRaises(L) {
  for (let t = 0; t < NT; t++) {
    const T = L.teams[t];
    T.raise = {}; T.tier = {};   // 訓練不再跟調薪掛鉤
  }
  for (let t = 0; t < NT; t++) { const c = L.teams[t].fcur; if (c && (Object.keys(c.i).length || Object.keys(c.o).length)) finClose(L, t, '季後'); }
  for (const id in L.pl) if (L.pl[id].age != null) L.pl[id].age++;   // 大家都長一歲
  L.year++;
  addNews(L, LUX ? `第 ${L.year} 季豪華稅稅線調整為 ${curCap(L)} 萬、硬上限 ${hardCap(L)} 萬` : `第 ${L.year} 季薪資上限調整為 ${curCap(L)} 萬`);
  for (let t = 0; t < NT; t++) if (t !== L.human) { cpuFitCap(L, t); cpuTrim(L, t); }
  if (LG.endDraft === false) { L.off.step = 'ready'; return; }   // MLB 版：新秀選秀一年一次（季中），季末不辦
  L.off.step = 'rookie';
  startDraft(L, 'rookie');
}
/* 電腦超過上限：先把高薪球員交易出去，不行就釋出「薪水最不划算」的人（偶爾就是頂級球員） */
function cpuFitCap(L, t) {
  let guard = 0;
  while (payroll(L, t) > capFor(L, t) && guard++ < 10) {
    const T = L.teams[t];
    const x = T.roster.filter(id => L.sal[id] > 20).sort((a, b) => scoreOf(L.pl[a]) / L.sal[a] - scoreOf(L.pl[b]) / L.sal[b])[0] || T.roster.slice().sort((a, b) => L.sal[b] - L.sal[a])[0];
    addNews(L, `${T.name}薪資爆表，被迫釋出 ${L.pl[x].n}（月薪 ${L.sal[x]} 萬）`);
    release(L, t, x);
  }
  autoFix(L, t);
}
function cpuRaises(L, t) {
  const T = L.teams[t], cap = capOf(L.year + 1);
  const ids = T.roster.slice().sort((a, b) => L.pl[b].sc - L.pl[a].sc);
  for (const id of ids) T.raise[id] = 0;
  for (const id of ids) {
    for (const r of [10, 5]) { T.raise[id] = r; if (payrollAfterRaise(L, t) <= cap - 20) break; T.raise[id] = 0; }
  }
}
function canStartNext(L) {
  const t = L.human;
  if (payroll(L, t) > (LUX ? hardCap(Object.assign({}, L, { phase: 'regular' }), t, L.year + (L.phase === 'offseason' ? 1 : 0)) : hardCap(L))) return LUX ? `月薪總額超過硬上限 ${hardCap(L)} 萬，請先釋出球員` : '月薪總額超過上限，請先釋出球員';
  if (!rosterReady(L, t)) return `名單不足：至少 ${MINF} 位野手（含捕手）、${MINP} 位投手`;
  return '';
}
function startNext(L) {
  if (canStartNext(L)) return false;
  for (let t = 0; t < NT; t++) { if (t !== L.human && !rosterReady(L, t)) autoFix(L, t); fixRoster(L, t); }
  L.off = null; L.draft = null;
  startSeason(L);
  return true;
}

/* ================= PVP（非同步對戰，測試版） =================
   每位玩家的球隊各自獨立：同一位球員可以同時在很多隊。後台每小時把兩隊拿來打一場。
   做法：用一個「空殼聯盟」（夢幻聯盟球員池、例行賽狀態、所有球隊名單清空）當範本，每場比賽把兩隊的球員換上「a~／b~」開頭的編號放進去，
   照季賽的 buildGame／simGame／recordGame 打完，再把現金、體力、狀況、成績寫回兩隊。兩隊都由地獄等級的電腦代管（沒有金錢補貼）。 */
function pvpTemplate(seed, opt) {   // opt.full：先發體力不打九折（世界 12 強用）
  const L = newLeague({ seed: seed || 20261210, names: TEAM_NAMES, diff: 2, human: 0, preset: true });
  for (const T of L.teams) { T.roster = []; T.lu = null; T.rot = []; T.rotI = 0; }
  L.own = {}; L.free = Object.keys(L.pl); L.sta = {}; L.rest = {}; L.form = {}; L.streak = {}; L.inj = {}; L.stats = {}; L.log = []; L.news = []; L.role = {}; L.use = {}; L.cons = {};
  L.pvpT = 1;   // PVP／12 強／WBC：沒有野手疲勞
  if (opt && opt.full) L.tplFull = 1;   // 2026/12/22：體力統一 60–90，PVP 先發不再打九折（舊存檔換算見 pvpStaFix）
  L.human = -1; L.gm = 1; L.gmY = L.year;
  return L;
}
const PVP_KEYS = ['sta', 'rest', 'form', 'streak', 'inj', 'role', 'use', 'cons'];
function pvpStaFix(L, Z) {   // 2026/12/22：舊的 PVP／12 強／WBC 隊伍狀態（體力是舊刻度）換算一次，Z.staV＝2
  if (!Z || Z.staV === 2) return;
  for (const id of new Set(Object.keys(Z.sta || {}).concat(Object.keys(Z.ab || {})))) {
    const b = L.pl[id]; if (!b || b.kind !== 'P' || b.mx0 == null) continue;
    const old = !L.tplFull && b.role === '先發' ? Math.floor(b.mx0 * 3 * 0.9) / 3 : b.mx0, k = b.mx / Math.max(1e-9, old), a = Z.ab && Z.ab[id];
    let mx = b.mx;
    if (a && a.mx != null) { a.mx = r3(Math.min(STA_MAX, Math.max(b.mx, a.mx * k))); a.ssta = a.mx; if (a.base && a.base.ssta != null) a.base.ssta = a.mx; mx = a.mx; }
    if (Z.sta && Z.sta[id] != null) Z.sta[id] = r3(Math.min(mx, Z.sta[id] * k));
  }
  Z.staV = 2;
}
/* PVP 一場比賽拆成三步（2026/12/11 主動挑戰制）：
   pvpSetup：建好聯盟和比賽（humanSlots＝哪一隊由玩家親自操作；後台重播與玩家網頁用同一個種子，結果完全一樣）
   pvpFinish：比賽結束後照季賽規則記錄（收入、體力、傷病、手感、成績），寫回兩隊
   pvpMatch：兩隊都由電腦代管，直接打完（測試、電腦隊陪打用） */
function pvpSetup(tplJSON, X, Y, seed, humanSlots, diff) {
  const L = JSON.parse(tplJSON); L.rng = seed | 0 || 1; L.diff = diff == null ? 2 : diff; L.human = -1;
  const sides = [X, Y], base = {};
  for (const Z of sides) pvpStaFix(L, Z);
  sides.forEach((Z, k) => {
    const pre = k ? 'b~' : 'a~', m = id => pre + id;
    for (const id of Z.roster) {
      const nid = m(id), b = L.pl[id]; if (!b) continue;
      L.pl[nid] = Object.assign({}, b, Z.ab && Z.ab[id] ? JSON.parse(JSON.stringify(Z.ab[id])) : {}, { id: nid }); L.sal[nid] = L.sal[id]; L.own[nid] = k; base[nid] = id;   // Z.ab：這隊練出來的能力（PVP 訓練）
      for (const key of PVP_KEYS) { const v = Z[key] && Z[key][id]; if (v != null) L[key][nid] = v; }
      if (b.kind === 'P') L.sta[nid] = L.sta[nid] == null ? b.mx : Math.min(b.mx, L.sta[nid]);   // 體力上限調整過時，存的體力不超過現在的上限
      const st = Z.stats && Z.stats[id]; if (st) L.stats[nid] = JSON.parse(JSON.stringify(st));
    }
    if (Z.off) for (const id of Z.off) if (L.pl[m(id)]) (L.off = L.off || {})[m(id)] = 1;   // WBC：今天休息不能上場的投手
  });
  apply(L);   // 先把兩隊的球員放進比賽引擎，自動排打線才找得到人
  sides.forEach((Z, k) => {
    const pre = k ? 'b~' : 'a~', m = id => pre + id, T = L.teams[k];
    Object.assign(T, { name: Z.name, roster: Z.roster.filter(id => L.pl[m(id)]).map(m), rot: (Z.rot || []).filter(id => L.pl[m(id)]).map(m), rotI: Z.rotI || 0, tac: Z.tac || null, cash: Z.cash, fac: {}, eq: {}, eqA: {}, coach: {}, cheer: false,
      lu: Z.lu ? { field: Object.fromEntries(Object.entries(Z.lu.field).map(([pos, id]) => [pos, m(id)])), order: Z.lu.order.map(m) } : null,
      todaySP: Z.todaySP && L.pl[m(Z.todaySP)] ? m(Z.todaySP) : null });   // 世界 12 強：玩家賽前指定的先發（PVP 沒有這個欄位）
    if (!T.lu || !lineupOK(L, k)) autoLineup(L, k);
    if (!T.rot.length) autoRotation(L, k);
    T.luFix = Z.luMode !== 'ai'; T.tacFix = Z.tacMode === 'mine'; T.grpFix = true;   // 打線：預設照玩家排的；戰術：預設電腦（地獄）代管；先發組不後援
  });
  if (sides.some(Z => Z.fullPen)) L.fullPen = 1;   // WBC：沒有在休息的投手都能進牛棚（用球數上限到了一定有人可以換）
  const s = buildGame(L, { a: 0, h: 1, kind: 'reg' }, humanSlots || [false, false]); s.season.pvp = true;   // PVP 有提前結束規則
  s.season.subs = sides.map((Z, k) => { const pre = k ? 'b~' : 'a~', m = ids => (Array.isArray(ids) ? ids : []).filter(id => L.pl[pre + id]).map(id => pre + id);   // 電腦代管時的指定代打、代跑、防守組、終結者
    return { ph: m(Z.ph), pr: m(Z.pr), ds: m(Z.ds), cl: Z.cl && L.pl[pre + Z.cl] ? pre + Z.cl : null }; });
  return { L, s, base };
}
function pvpFinish(L, s, X, Y, base) {
  const sides = [X, Y];
  const item = recordGame(L, s);
  const back = L.pool || 0; L.teams[0].cash = r1(L.teams[0].cash + back / 2); L.teams[1].cash = r1(L.teams[1].cash + back / 2);   // 收入分享：兩隊平分（等於沒有分享）
  const used = s.season.used || [];
  for (const id in L.sta) if (!used.includes(id) && !injured(L, id)) { L.rest[id] = (L.rest[id] || 0) + 1; L.sta[id] = Math.min(L.pl[id].mx, L.sta[id] + staRecover(L, id)); }
  else if (!used.includes(id)) L.rest[id] = (L.rest[id] || 0) + 1;
  sides.forEach((Z, k) => {
    const T = L.teams[k];
    if (Z.house) return;   // 電腦隊：狀態不保留（每次都是休息充足的電腦隊）
    Z.cash0 = Z.cash; Z.cash = T.cash; Z.rotI = T.rotI;   // cash0：開打前的現金（後台判斷是不是整頓中）
    for (const key of PVP_KEYS) Z[key] = Z[key] || {};   // 不在名單上的人保留舊紀錄（釋出再簽回來，體力不會變滿）
    Z.stats = Z.stats || {};
    for (const nid of T.roster) { const id = base[nid];
      for (const key of PVP_KEYS) { if (L[key][nid] != null) Z[key][id] = L[key][nid]; else delete Z[key][id]; }
      if (L.stats[nid]) Z.stats[id] = L.stats[nid]; }
  });
  const nm = id => (L.pl[id] ? L.pl[id].n : id);
  const nw = E.news(s);
  // 精簡的比賽紀錄（box score）：用球員池編號（網頁用範本查名字），打者 [編號, 守位, 打數, 安打, 二安, 全壘打, 打點, 得分, 四壞, 三振, 盜壘]、投手 [編號, 出局數, 打者, 安打, 失分, 自責, 四壞, 三振, 全壘打]、失誤 [編號, 守位, 次數]
  const bid = id => base[id] || String(id).replace(/^[ab]~/, '');
  const box = [0, 1].map(t => { const T = s.teams[t], posOf = id => Object.keys(T.field).find(k => T.field[k] === id) || '';
    const e = []; for (const [id, X] of Object.entries(((s.box.fld || [])[t]) || {})) for (const [pos, v] of Object.entries(X)) if (v[4]) e.push([bid(id), pos, v[4]]);
    return { b: Object.entries(s.box.bat[t]).map(([id, x]) => [bid(id), posOf(id), x.ab, x.h, x.d, x.hr, x.rbi, x.r, x.bb, x.k, x.sb]),
      p: Object.entries(s.box.pit[t]).filter(([, x]) => x.bf > 0).map(([id, x]) => [bid(id), x.outs, x.bf, x.h, x.r, E.ern(x), x.bb, x.k, x.hr]), e }; });
  return { sc: s.score.slice(), w: s.result.winner, inn: s.result.innings, line: s.line, rev: item.rev, box, head: nw.head, body: [].concat(nw.body || []).join('\n').replace(/^【[^】]*】/, '【PVP 對戰】'),
    sp: [0, 1].map(i => nm(s.teams[i].usedP[0])), up: [0, 1].map(i => s.teams[i].usedP.map(id => (E.isPP(id) ? '野手' : '') + nm(id) + '(' + (s.box.pit[i][id] ? s.box.pit[i][id].bf : '?') + ')')), feats: E.feats(s).map(f => ({ t: f.t, k: f.k, txt: f.txt })) };
}

/* ---------- 賭場（2026/12/15）：電腦先把這場偷偷模擬 BET_N 次算出機率，再扣莊家抽成 6% 開賠率（中了拿回 下注×賠率）
   季賽：每個比賽日可以下一注，賭今天聯盟裡另外一場電腦對電腦的真實比賽，結果算進戰績
   PVP：每打一場可以下一注，後台隨機抽兩支其他玩家的隊伍打一場純模擬賽（不影響兩隊的戰績、收入、體力） */
const BET_EDGE = 0.06, BET_N = 120, BET_AMT = [10, 20, 50, 100];
const betOddsOf = p => Math.max(1.05, Math.floor((1 - BET_EDGE) / Math.max(0.03, Math.min(0.97, p)) * 20) / 20);
function betStat(s) { return { sc: s.score.slice(0, 2), f1: ((s.line[0] || [])[0] || 0) + ((s.line[1] || [])[0] || 0) > 0, inn: s.inning }; }
function betMarkets(R, names) {
  const n = R.length, fr = f => R.filter(f).length / n;
  const pA = fr(r => r.sc[0] > r.sc[1]), fav = pA >= 0.5 ? 0 : 1, dog = 1 - fav, pRL = fr(r => r.sc[fav] - r.sc[dog] >= 2);
  const tot = r => r.sc[0] + r.sc[1], tots = R.map(tot).sort((a, b) => a - b), med = tots[Math.floor(n / 2)];
  const line = [med - 0.5, med + 0.5].sort((a, b) => Math.abs(fr(r => tot(r) > a) - 0.5) - Math.abs(fr(r => tot(r) > b) - 0.5))[0];
  const pO = fr(r => tot(r) > line), p1 = fr(r => r.f1);
  return [
    { k: 'ml', name: '獨贏', desc: '押哪一隊贏（延長賽也算）', opts: [{ lab: `${names[0]} 贏`, odds: betOddsOf(pA) }, { lab: `${names[1]} 贏`, odds: betOddsOf(1 - pA) }] },
    { k: 'rl', name: '讓分', fav, desc: `${names[fav]} 讓 1.5 分：${names[fav]} 贏 2 分以上才算過盤，其他情況（${names[dog]} 贏、或只輸 1 分）算 ${names[dog]} 過盤`, opts: [{ lab: `${names[fav]} −1.5`, odds: betOddsOf(pRL) }, { lab: `${names[dog]} +1.5`, odds: betOddsOf(1 - pRL) }] },
    { k: 'ou', name: '大小分', line, desc: `兩隊總分加起來大於 ${line} 是「大」，小於是「小」`, opts: [{ lab: `大 ${line}`, odds: betOddsOf(pO) }, { lab: `小 ${line}`, odds: betOddsOf(1 - pO) }] },
    { k: 'f1', name: '首局得分', desc: '第一局（上、下半局）有沒有任何一隊得分', opts: [{ lab: '有得分', odds: betOddsOf(p1) }, { lab: '沒得分', odds: betOddsOf(1 - p1) }] }];
}
function betWin(m, pick, r) {
  if (m.k === 'ml') return (r.sc[0] > r.sc[1] ? 0 : 1) === pick;
  if (m.k === 'rl') { const cov = r.sc[m.fav] - r.sc[1 - m.fav] >= 2; return pick === 0 ? cov : !cov; }
  if (m.k === 'ou') { const o = r.sc[0] + r.sc[1] > m.line; return pick === 0 ? o : !o; }
  return pick === 0 ? r.f1 : !r.f1;
}
const betPrev = (L, s, i) => { const T = s.teams[i]; return { sp: T.pitcher, lu: T.order.map(id => ({ id, pos: Object.keys(T.field).find(k => T.field[k] === id) })) }; };
/* 季賽 */
const betGames = L => L.phase !== 'regular' ? [] : todaysGames(L).filter(g => g.a !== L.human && g.h !== L.human);
/* 2026/12/15：挑實力最接近的那場（每場先快速模擬 BET_PRE 次估勝率，選最接近五五波的），避免一面倒太好猜 */
const BET_PRE = 30;
function betOffer(L) {
  const gs = betGames(L); if (!gs.length) return null;
  const o = L.betOff; if (o && o.y === L.year && o.day === L.day && gs.some(g => g.a === o.a && g.h === o.h)) return o;
  const C = JSON.parse(JSON.stringify(L)), seed0 = (L.rng ^ 0x5bd1e995) | 0;
  const sims = (g, n, off) => { const R = []; let prev = null; for (let i = 0; i < n; i++) { C.rng = (seed0 + (off + i) * 7919) | 0 || 1; const s = buildGame(C, g); if (!prev) prev = [betPrev(C, s, 0), betPrev(C, s, 1)]; R.push(betStat(simGame(s))); } return { R, prev }; };
  let g = gs[0];
  if (gs.length > 1) g = gs.map(x => { const { R } = sims(x, BET_PRE, 5000); return { x, d: Math.abs(R.filter(r => r.sc[0] > r.sc[1]).length / R.length - 0.5) }; }).sort((a, b) => a.d - b.d)[0].x;
  const { R, prev } = sims(g, BET_N, 0);
  const names = [L.teams[g.a].name, L.teams[g.h].name];
  return (L.betOff = { y: L.year, day: L.day, a: g.a, h: g.h, names, mk: betMarkets(R, names), prev });
}
const betUsed = L => !!(L.bet && L.bet.y === L.year && L.bet.day === L.day);
function betPlace(L, mi, pick, amt) {
  const o = betOffer(L), T = L.teams[L.human];
  if (!o) return '今天沒有可以下注的比賽'; if (betUsed(L)) return '今天已經下過注了';
  if (!BET_AMT.includes(amt)) return '金額不對'; if (T.cash < amt) return '現金不夠';
  const m = o.mk[mi]; if (!m || !m.opts[pick]) return '沒有這個賭法';
  T.cash = r1(T.cash - amt); finAdd(L, L.human, 'o', 'bet', amt);
  L.bet = { y: L.year, day: L.day, a: o.a, h: o.h, names: o.names, m: { k: m.k, fav: m.fav, line: m.line, name: m.name }, pick, lab: m.opts[pick].lab, odds: m.opts[pick].odds, amt };
  return null;
}
function betSettle(L, g, s) {
  const B = L.bet; if (!B || B.done || B.y !== L.year || B.day !== L.day || B.a !== g.a || B.h !== g.h) return;
  const r = betStat(s), win = betWin(B.m, B.pick, r), pay = win ? r1(B.amt * B.odds) : 0, T = L.teams[L.human];
  if (pay) { T.cash = r1(T.cash + pay); finAdd(L, L.human, 'i', 'bet', pay); }
  B.done = { sc: r.sc, inn: r.inn, win, pay };
  (L.betLog = L.betLog || []).unshift(Object.assign({}, B)); if (L.betLog.length > 40) L.betLog.length = 40;
}
/* 賭場畫面（季賽、PVP 共用）：o＝盤口（names、mk、prev），P(id)＝球員資料，h＝{ esc, rec:[兩隊戰績文字], form(id), sta(id), sel:{mi,pick,amt}, cash, used, act前綴, note } */
const POSN = { C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '游', LF: '左', CF: '中', RF: '右', DH: '指' };
function betHTML(o, P, h) {
  const esc = h.esc, sel = h.sel || {}, a = h.act || 'cb';
  const team = i => { const pv = o.prev[i], sp = P(pv.sp);
    return `<div class="card"><h3 style="margin:0 0 4px">${i ? '主隊' : '客隊'}：${esc(o.names[i])}</h3><p class="mute" style="margin:0 0 6px">${h.rec ? esc(h.rec[i]) : ''}</p>
      ${sp ? `<p>先發投手：<b>${esc(sp.n)}</b>${h.form ? h.form(pv.sp) : ''} <span class="mute">${esc(sp.ty || '')}・控 ${sp.ctl} 威 ${sp.vel}${h.sta ? '・體力 ' + h.sta(pv.sp) : ''}</span></p>` : ''}
      <table class="t"><tbody>${pv.lu.map((x, k) => { const q = P(x.id); return q ? `<tr><td class="num">${k + 1}</td><td class="l">${esc(q.n)}${h.form ? h.form(x.id) : ''}</td><td class="mute">${POSN[x.pos] || ''}</td><td class="num mute">${q.sk}/${q.pw}/${q.sp}</td></tr>` : ''; }).join('')}</tbody></table></div>`; };
  const mk = o.mk.map((m, mi) => `<div class="card"><h3 style="margin:0">${esc(m.name)}</h3><p class="mute sm" style="margin:4px 0 8px">${esc(m.desc)}</p><div class="row">${m.opts.map((x, pi) =>
    `<button class="${sel.mi === mi && sel.pick === pi ? 'go' : ''}" data-act="${a}m" data-v="${mi}:${pi}" ${h.used ? 'disabled' : ''}>${esc(x.lab)}<br><b>× ${x.odds.toFixed(2)}</b></button>`).join('')}</div></div>`).join('');
  const pickTxt = sel.mi != null && o.mk[sel.mi] ? o.mk[sel.mi].opts[sel.pick] : null;
  const amts = BET_AMT.map(v => `<button class="${sel.amt === v ? 'go' : ''}" data-act="${a}a" data-v="${v}" ${h.used || h.cash < v ? 'disabled' : ''}>${v} 萬</button>`).join('');
  const go = h.used ? '' : `<div class="card notice"><h3 style="margin:0 0 6px">下注</h3><div class="row">${amts}</div>
    <p>${pickTxt ? `押「<b>${esc(pickTxt.lab)}</b>」` : '先在上面選一個賭法'}${pickTxt && sel.amt ? `，下 ${sel.amt} 萬，中了拿回 <b>${Math.round(sel.amt * pickTxt.odds * 10) / 10} 萬</b>（含本金）` : ''}</p>
    <button class="go" data-act="${a}go" ${pickTxt && sel.amt && h.cash >= sel.amt ? '' : 'disabled'}>確認下注</button></div>`;
  return `<div class="grid2">${team(0)}${team(1)}</div><h3 style="margin:14px 0 6px">盤口</h3><p class="mute sm">賠率＝中了拿回的倍數（含本金）。賠率是電腦先把這場模擬 ${h.n || BET_N} 次算出來的，莊家抽 ${Math.round(BET_EDGE * 100)}%，長期亂押會小賠，看得懂陣容、先發、手感才有機會賺。${h.note || ''}</p>
    <div class="grid2">${mk}</div>${go}`;
}
const betDesc = b => `${b.names[0]} vs ${b.names[1]}・${b.m.name}「${b.lab}」${b.amt} 萬 × ${b.odds.toFixed(2)}`;
/* PVP：後台用（純模擬，不呼叫 pvpFinish，兩隊什麼都不會變） */
function betSimPvp(tplJSON, X, Y, seed, n) {
  const R0 = pvpSetup(tplJSON, X, Y, seed), L = R0.L, R = [], prev = [betPrev(L, R0.s, 0), betPrev(L, R0.s, 1)].map(p => ({ sp: R0.base[p.sp] || p.sp, lu: p.lu.map(x => ({ id: R0.base[x.id] || x.id, pos: x.pos })) }));
  for (let i = 0; i < n; i++) { L.rng = (seed + 1 + i * 7919) | 0 || 1; const s = buildGame(L, { a: 0, h: 1, kind: 'reg' }); s.season.pvp = true; R.push(betStat(simGame(s))); }
  return { mk: betMarkets(R, [X.name, Y.name]), prev };
}
function betPlayPvp(tplJSON, X, Y, seed, wantBox) {
  const R0 = pvpSetup(tplJSON, X, Y, seed); simGame(R0.s); const s = R0.s, r = Object.assign(betStat(s), { line: s.line.slice(0, 2).map(a => a.slice()), news: E.news(s).head });
  if (wantBox) {   // 台灣霸主挑戰：每場的個人投打紀錄（精簡）
    const d = E.decisions(s) || {};
    r.box = [0, 1].map(t => ({ b: Object.entries(s.box.bat[t] || {}).map(([id, x]) => [id.replace(/^[ab]~/, ''), x.ab, x.h, x.hr, x.rbi, x.bb, x.k, x.r, x.sb || 0]),
      p: Object.entries(s.box.pit[t] || {}).map(([id, x]) => [id.replace(/^[ab]~/, ''), x.outs, x.h, x.r, x.er, x.bb, x.k, d.w === id ? 1 : 0, d.sv === id ? 1 : 0]) }));
  }
  return r;
}
function pvpMatch(tplJSON, X, Y, seed, prep, diff) {   // prep：世界 12 強用來換規則（PVP 不傳）
  const R = pvpSetup(tplJSON, X, Y, seed, null, diff); if (prep) prep(R);
  simGame(R.s);
  return pvpFinish(R.L, R.s, X, Y, R.base);
}
/* 玩家親自打的那場：照紀錄重播一次（後台防作弊）。log 每一筆是 [動作, ...參數]，side＝玩家那一隊（0 客隊、1 主隊）。
   每一步都檢查「這時候輪到誰」：玩家只能替自己那一隊做決定，電腦那一隊只能用 'cpu'（電腦自己想）。 */
const PVP_OPS = { act: 1, cpu: 1, review: 1, norev: 1, ibb: 1, focus: 1, eco: 1, align: 1, chp: 1, warm: 1, sit: 1, pp: 1, sub: 1, swap: 1, auto: 1 };
function pvpStep(s, side, op) {
  const f = op[0], a = op.slice(1), dT = E.defT(s), P = s.pending;
  if (!PVP_OPS[f]) return '不認得的動作 ' + f;
  if (s.phase === 'final') return '比賽已經結束';
  switch (f) {
    case 'cpu': { const turn = s.rev ? s.rev.loser : P ? P.team : null; if (turn == null || s.human[turn]) return '不是電腦的回合'; return E.cpuStep(s) ? null : '電腦沒有動作'; }
    case 'act': {
      if (!P || s.rev || P.team !== side) return '不是你的回合';
      const js = JSON.stringify(a[0]);
      if (!(P.options || []).some(o => JSON.stringify(o.a) === js)) return '不合法的選項';
      E.act(s, a[0]); return null; }
    case 'review': if (!s.rev || s.rev.loser !== side) return '不能挑戰'; E.review(s, side); return null;
    case 'norev': if (!s.rev || s.rev.loser !== side) return '不能挑戰'; E.noReview(s); return null;
    case 'ibb': if (!P || P.type !== 'offense' || dT !== side || s.rev) return '現在不能故意四壞'; E.ibb(s); return null;
    case 'focus': if (dT !== side || s.rev) return '現在不能專注投球'; E.setFocus(s, true); return null;
    case 'eco': if (dT !== side || s.rev) return '現在不能省力投球'; E.setEco(s, true); return null;
    case 'align': if (dT !== side) return '不是你的防守'; E.setAlign(s, side, String(a[0]), a[0] === 'inf' ? !!a[1] : String(a[1])); return null;
    case 'chp': return E.changePitcher(s, side, String(a[0])) ? null : '不能換這位投手';
    case 'warm': E.warmUp(s, side, String(a[0])); return null;
    case 'sit': E.sitDown(s, side, String(a[0])); return null;
    case 'pp': return E.posPitch(s, side, String(a[0])) ? null : '不能派這位野手投球';
    case 'sub': return E.substitute(s, side, a[0] | 0, String(a[1])) ? null : '不能換這位球員';
    case 'swap': E.swapPositions(s, side, a[0] | 0, a[1] | 0); return null;
    case 'auto': s.human[side] = false; if (s.season.hell) s.season.hell[side] = true; simGame(s); return null;   // 交給電腦：跟被挑戰時一樣用地獄等級的頭腦
  }
  return null;
}
function pvpReplay(tplJSON, X, Y, seed, side, log) {
  if (!Array.isArray(log) || log.length > 20000) return { err: '比賽紀錄格式錯誤' };
  const allAuto = log.length === 1 && Array.isArray(log[0]) && log[0][0] === 'auto';   // 自動挑戰：一開始就交給電腦，牛棚照電腦代管的規則（先發組不後援）
  const R = pvpSetup(tplJSON, X, Y, seed, allAuto ? [false, false] : [side === 0, side === 1]);
  for (let i = 0; i < log.length; i++) {
    const op = log[i]; if (!Array.isArray(op)) return { err: '比賽紀錄格式錯誤' };
    let e; try { e = pvpStep(R.s, side, op); } catch (x) { e = '重播出錯：' + x.message; }
    if (e) return { err: `比賽紀錄第 ${i + 1} 步不符合規則（${e}）` };
  }
  if (R.s.phase !== 'final') return { err: '比賽還沒打完' };
  return R;
}
/* PVP 訓練（每天晚上 11 點結算時全隊練一次）：照季賽的訓練規則（聯盟排名越高越難進步、上限），但不看年紀（PVP 不老化），沒指定項目的由電腦挑。
   練出來的能力存在 Z.ab[球員] 裡（只存跟原始資料不同的欄位），之後每場比賽建隊時套上。回傳 ['名字 項目+1', ...] */
const PVP_AB = ['sk', 'pw', 'sp', 'ar', 'lo', 'hi', 'er', 'ctl', 'vel', 'mx', 'tb'];
function pvpTrain(tplJSON, Z) {
  const L = JSON.parse(tplJSON); L.rng = (Z.g || 0) * 7919 + (Z.w || 0) * 31 + String(Z.key || '').length || 1; L.human = -1; L.diff = 1;
  pvpStaFix(L, Z);
  const T = L.teams[0], base = {}, out = [];
  T.roster = []; T.train = {};
  for (const id of Z.roster || []) {
    const b = L.pl[id]; if (!b) continue; const nid = 'a~' + id;
    L.pl[nid] = Object.assign({}, b, Z.ab && Z.ab[id] ? JSON.parse(JSON.stringify(Z.ab[id])) : {}, { id: nid, age: 28, pg: null }); L.own[nid] = 0; base[nid] = id; T.roster.push(nid);   // PVP 沒有球季、不會老化：訓練不看年紀（夢幻聯盟多數球星 36 歲以上，照季賽規則幾乎練不動）
    L.sta[nid] = b.kind === 'P' ? L.pl[nid].mx : 0;
    const a = Z.train && Z.train[id]; if (a && (b.kind === 'F' ? TRAIN_F : TRAIN_P)[a]) T.train[nid] = a;
    if (b.kind === 'F' && L.pl[nid].er == null) L.pl[nid].er = E.erOf(L.pl[nid]);
  }
  const before = {}; for (const nid of T.roster) before[nid] = JSON.stringify(PVP_AB.map(k => L.pl[nid][k]));
  const mx0 = {}; for (const nid of T.roster) mx0[nid] = L.pl[nid].mx;
  train(L, 0);
  Z.ab = Z.ab || {};
  for (const nid of T.roster) {
    if (JSON.stringify(PVP_AB.map(k => L.pl[nid][k])) === before[nid]) continue;
    const id = base[nid], q = L.pl[nid], b = L.pl[id], d = {};
    for (const k of PVP_AB) if (JSON.stringify(q[k]) !== JSON.stringify(b[k]) && !(k === 'er' && b.er == null && q.er === E.erOf(b))) d[k] = q[k];
    if (Object.keys(d).length) Z.ab[id] = d; else delete Z.ab[id];
    const a = T.train[nid] || cpuTrainPick(L, q), lab = (q.kind === 'F' ? TRAIN_F : TRAIN_P)[a] || a;
    const dv = a === 'ssta' ? Math.round((q.mx - mx0[nid]) * 3) : null;
    out.push(`${q.n} ${lab}${a === 'er' ? ' −1' : dv != null ? (dv < 0 ? ' −' + -dv : ' +' + dv) : ' +1'}`);
  }
  return out;
}
function pvpPayroll(tpl, Z) { return r1(Z.roster.reduce((a, id) => a + (tpl.sal[id] || 0), 0)); }
useScale(null);   // 預設：有新球員庫就用新刻度（表單、快速比賽）；讀檔時 mgmtFix 會再依存檔切換
const api = {
  PURG, purg, lineOf, finAdd, betHTML, betDesc, BET_EDGE, BET_N, BET_AMT, betOffer, betPlace, betUsed, betWin, betMarkets, betSimPvp, betPlayPvp,
  injured, STREAK_MAX, EQ, buyEq, dropEq, setEq, DIFF_N, magicNum, perfRaises, RAISE_MAX, SAL_CAP_PCT, salMax, raiseAgeK, ageRates, estAge, AID, SHARE, makeRookies, acqOK, ACQ_MSG, newLeague, apply, payroll, capOf, curCap, get DRAFT_ROOM() { return DRAFT_ROOM; }, get PAYK() { return PAYK; }, useScale, isNewL, presetPick, pickLineup, poolPlayers, cntK, hasC, canSign, minCost, validDraft, draftPick, draftPass, cpuDraftStep, cpuDraftChoice, draftTeam,
  autoLineup, autoRotation, lineupOK, tstatOf, luxTax, luxTaxLine, hardCap, capFor, cashBlock, get LUX() { return LUX; }, fixRoster, release, signFree, rosterReady, buildGame, simGame, recordGame, playDay, humanGame, todaysGames,
  standingsOrder, pct, weekOf, monthOf, applyGameSta, setRaise, raisedSal, payrollAfterRaise, confirmRaises, canStartNext, startNext,
  PG, potLabel, potCap, inspect, inspLeft, INSP_FEE, INSP_MAX, POT_HALF, tiebreakGame, nextStarter, TRADE_CASH, TRADE_MAX, DEADLINE_M, MODE_N, POS_N, monthWeek, dayText, tradeOpen, tradeKey, tradeGain, tradeThr, buildOffer, cashRate, tradeCheck, tradeAsk, offerReply, teamMode, weakSpot, talent, freshTal, FIN_IN, FIN_OUT, CHEER_COST, SCOUT, SCOUT_F, SCOUT_P, sendScout, scoutSign, scoutDrop, FAC, subOK, STA_MAX, STA_SP, STA_RP, STA_MIS, FOCUS_STA, FOCUS_UP, agePct, ageDecline, TRAIN_UP, trainLevel, trainUp, staCost, staNext, lastRole, rotLock, rotSet, BOOST_CAP, growRoom, growInfo, capTbl, BAND, BAND_P, bandProb, FOREIGN_MAX, COACHES, COACH_KIND, COACH_SPEC, coachOf, coachTaken, mgmtFix, foreignCnt, upkeep, buildFac, razeFac, hireCoach, fireCoach, setSpecial, revenueOf, scoreOf, starOf, salOf, autoFix, seasonAwards, AWARD, fixSchedule,
  pvpTemplate, staRecover, pvpStaFix, staFix, consDays, LEG_YOUNG, ftgOn, ftgOf, ftgLv, FTG_LV, FTG_PEN, FTG_AUTO, CONS_MAX, STA_LO, STA_HI, pvpMatch, pvpPayroll, pvpSetup, pvpFinish, pvpReplay, pvpStep, pvpTrain, presetPick,
  LG, NT, TIDX, DIVS, divOf, lgOf, divOrder, divMagic, wcOrder, poName, serWin, DAYS, HALF, WEEK, MAXF, MAXP, MAXT, MINF, MINP, get TGTF() { return TGTF; }, get TGTP() { return TGTP; }, PAY, BONUS, TRAIN_F, TRAIN_P, FORM_N, FORM_I, formOf, TEAM_NAMES, START_CASH
};
if (typeof module !== 'undefined') module.exports = api; else root.YQS = api;
})(typeof window !== 'undefined' ? window : globalThis);
