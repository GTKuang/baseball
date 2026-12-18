/* 聯盟設定：季賽可以選「中職 6 隊」或「夢幻台灣大聯盟 12 隊」。
   season.js 載入時就依 window.YQ_LEAGUE 決定隊數、賽程，所以切換聯盟要重新載入網頁。
   兩個聯盟的季賽存檔分開（keys：原本的存檔名稱 → 夢幻聯盟用的存檔名稱）。 */
(function () {
  var TW = {
    id: 'tw', title: '夢幻台灣大聯盟', luxTax: true,
    teams: 12, week: 4, days: 117, series: 3, m0: 3, months: 7,
    lgN: ['夢幻台灣大聯盟'],
    pc: { div: 6, lg: 3, il: 3 },          // 同區對手各打 6 組三連戰（18 場），其他區對手各 3 組（9 場）：2×18＋9×9＝117 場
    po6: true, poNeed: [2, 3, 4],          // 季後賽 6 隊：前兩名分區冠軍輪空；外卡賽三戰兩勝、四強五戰三勝、台灣大賽七戰四勝
    aid: [200, 150, 100],                  // 聯盟補助：每月最後三名
    rookies: [24, 16],                     // 新秀人數（12 隊，比中職多一倍）
    dataVar: 'YQ_TW',                      // 球員池：tw_data.js（Excel 轉出，野手 385、投手 320）
    payK: 1.35,                            // 球員月薪平均約是中職的 1.35 倍：薪資上限、門票收入、開局資金一起放大
    names: ['台北戰象', '桃園野猿', '新竹狂龍', '雲林悍將', '台中公牛', '彰化猛虎', '台南獅王', '高雄黑熊', '屏東獵鷹', '宜蘭蟒蛇', '花蓮藍鯨', '台東烈日'],
    divs: [{ n: '北區', lg: 0, teams: [0, 1, 2] }, { n: '中區', lg: 0, teams: [3, 4, 5] },
      { n: '南區', lg: 0, teams: [6, 7, 8] }, { n: '東區', lg: 0, teams: [9, 10, 11] }],
    keys: { yq_season: 'yq_tw_season', yq_ckpt: 'yq_tw_ckpt', yq_msave: 'yq_tw_msave', yq_steam: 'yq_tw_steam' }
    // 開季照一般季賽選秀（12 隊從球員池輪流選）；preset: true 可改成直接分隊
  };
  var lg = null; try { lg = JSON.parse(localStorage.getItem('yq_lg')); } catch (e) { }
  if (window.YQ_FORCE_LG) lg = window.YQ_FORCE_LG;   // PVP 頁面固定用夢幻聯盟（不改玩家季賽的選擇）
  /* 季賽三種玩法：中職 2026 直接開打、中職 2026 選秀（同一個聯盟、同一份存檔，只差開季方式）、夢幻台灣大聯盟 */
  window.YQ_LGS = [{ id: 'cpbl', open: 'preset', title: '中職 2026・直接開打', sub: '六隊照 2026 真實陣容，每隊約 1000 萬月薪、26 人直接開季' },
    { id: 'cpbl', open: 'draft', title: '中職 2026・S 型選秀', sub: '六隊從 2026 中職 270 位球員 S 型選秀組隊' },
    { id: 'tw', open: 'draft', title: '夢幻台灣大聯盟 12 隊', sub: '歷代球星選秀，北中南東四區' }];
  window.YQ_LGID = lg === 'tw' ? 'tw' : 'cpbl';
  if (lg !== 'tw') window.YQ_LEAGUE = { id: 'cpbl', title: '中職 2026', dataVar: 'YQ_CP26', payK: 1.35, presetPay: 1000, luxTax: true };   // 中職：2026 新球員庫（cpbl_data.js）；直接開打每隊挑約 1000 萬的 26 人
  if (lg === 'p12') { window.YQ_LGID = 'p12'; window.YQ_LEAGUE = { id: 'p12', title: '世界 12 強', dataVar: 'YQ_P12', keys: { yq_season: 'yq_p12_season', yq_ckpt: 'yq_p12_ckpt', yq_msave: 'yq_p12_msave', yq_steam: 'yq_p12_steam' } }; return; }   // 世界 12 強頁面（p12.html，2026/12/15）
  if (lg === 'wbc') { window.YQ_LGID = 'wbc'; window.YQ_LEAGUE = { id: 'wbc', title: 'WBC', dataVar: 'YQ_WBC', keys: { yq_season: 'yq_wbc_season', yq_ckpt: 'yq_wbc_ckpt', yq_msave: 'yq_wbc_msave', yq_steam: 'yq_wbc_steam' } }; return; }   // WBC 頁面（wbc.html，2026/12/18）
  if (lg === 'tw') { window.YQ_LEAGUE = TW; if (typeof document !== 'undefined' && document.write && !window.YQ_TW) document.write('<script src="tw_data.js"><\/script>'); }   // 只有選夢幻聯盟時才載入球員池
})();
/* 快速比賽（新手用）：六隊用 2026 中職新球員庫（cpbl_data.js 的各隊名單），不管薪水，各隊挑最強的 26 人 */
window.YQ_QUICK = ['中信兄弟', '統一7-ELEVEn獅', '樂天桃猿', '富邦悍將', '味全龍', '台鋼雄鷹'].map(name => ({ name }));
