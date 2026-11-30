// Product Hunt relaunch assets (Dec 2026): 1270x760 gallery slides + 1200x630 social preview.
// Landing look (hero wash, ink, red accent) + iMessage threads with Penny + the violet app dashboard.
// Run: node scripts/build-ph-gallery.mjs  → design_refs/producthunt-2026-12/*.png (rendered @2x)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'design_refs', 'producthunt-2026-12');
mkdirSync(OUT, { recursive: true });

const MARK = (stroke = '#fff') =>
  `<svg viewBox="0 0 32 32" fill="none"><path d="M8 6v20M13.33 6v20M18.67 6v20M24 6v20" stroke="${stroke}" stroke-width="2.4"/><path d="M4 22.4 28 9.6" stroke="#ff3b2f" stroke-width="2.4"/></svg>`;
const link = (s) => s.replace(/(tallywhy\.com\/irc\/\d+)/g, '<u>$1</u>');

// --- iMessage pieces ---------------------------------------------------------
const me = (t, extra = '') => `<div class="row me"><div class="b blue">${t}${extra}</div></div>`;
const pen = (t, extra = '') => `<div class="row them"><div class="b gray">${link(t)}${extra}</div></div>`;
const tap = (e, side) => `<span class="tap ${side}">${e}</span>`;
const edited = `<div class="edited">Edited</div>`;
const stamp = (t) => `<div class="stamp"><b>iMessage</b><br>${t}</div>`;
const typing = `<div class="row them"><div class="b gray typing"><i></i><i></i><i></i></div></div>`;
const receipt = (vendor, lines, total) => `<div class="row me"><div class="receipt">
  <p class="rv">${vendor}</p><p class="rd">Nov 7 · 12:41 PM</p>
  ${lines.map(([a, b]) => `<p class="rl"><span>${a}</span><span>${b}</span></p>`).join('')}
  <p class="rt"><span>TOTAL</span><span>${total}</span></p></div></div>`;

const phone = (msgs) => `<div class="phone"><div class="screen">
  <div class="status"><span>9:41</span><span class="isl"></span><span class="sig">●●● ◗</span></div>
  <div class="head"><span class="av">${MARK()}</span><span class="nm">Penny ›</span></div>
  <div class="msgs">${msgs.join('')}</div>
  <div class="compose"><span class="plus">+</span><span class="field">iMessage</span></div>
</div></div>`;

// --- dashboard (app world: violet) ------------------------------------------
const rows = [
  ['Sweetgreen', 'Client lunch w/ Sarah, Acme', '$92.40', 'Nov 7', 'ok'],
  ['Delta', 'Flight to Austin, client workshop', '$318.20', 'Nov 12', 'ok'],
  ['Figma', 'Design software', '$35.00', 'Nov 3', 'ok'],
  ['Shell', 'Gas', '$48.10', 'Nov 18', 'need'],
  ['Staples', 'Printer ink', '$64.99', 'Nov 21', 'ok'],
  ['Blue Bottle', 'Coffee w/ Dana, rebrand kickoff', '$14.50', 'Nov 24', 'ok'],
];
const dashboard = `<div class="win"><div class="bar"><i></i><i></i><i></i><span>tallywhy.com/dashboard</span></div>
<div class="app">
  <div class="apphead"><span class="logo">${MARK()}</span><b>Expenses</b><span class="sp"></span><span class="chip">2026 ▾</span><span class="search">Search vendor or memo</span></div>
  <div class="review"><div><b>Your November review is ready</b><p>23 expenses · $1,842.16 · 1 item flagged for a quick look</p></div><span class="btn">Review and approve</span></div>
  <div class="stats"><div><p>Spent this month</p><b>$1,842.16</b></div><div><p>Receipts</p><b>23</b></div><div><p>Documented</p><b class="g">96%</b></div></div>
  <div class="ledger"><div class="lh"><span>Name</span><span>Memo</span><span>Amount</span><span>Date</span></div>
  ${rows.map(([n, m, a, d, s]) => `<div class="lr"><span><b>${n}</b></span><span class="memo">${m}${s === 'need' ? ' <em>Needs attention</em>' : ''}</span><span>${a}</span><span class="mut">${d}</span></div>`).join('')}
  </div>
  <div class="exp"><span>Export</span><span class="eb">CSV</span><span class="eb">Excel</span></div>
</div></div>`;

// --- slides -----------------------------------------------------------------
const SLIDES = [
  {
    file: '1-cover.png',
    h: 'Your expenses, tracked by AI. <span class="red">Just text it.</span>',
    p: 'Text Penny a receipt or a quick note. She logs it, files it under the right IRS code section, and keeps the why.',
    art: phone([
      stamp('Today 12:43 PM'),
      receipt('SWEETGREEN', [['Harvest bowl', '16.95'], ['Kale caesar', '15.45'], ['x4 guests', '']], '$92.40'),
      me('Client lunch w/ Sarah from Acme', tap('👍', 'r')),
      pen('Got it! $92.40 at Sweetgreen, client meal, 50% deductible. tallywhy.com/irc/274'),
    ]),
  },
  {
    file: '2-any-message.png',
    h: 'Say it however you want.',
    p: 'Two charges in one text, or a detail an hour later. Penny puts it on the right expense.',
    art: phone([
      stamp('Today 11:02 AM'),
      me('64 printer ink and 15 usps'),
      pen('Logged both! $64.00 printer ink and $15.00 USPS, office expenses, 100% deductible. tallywhy.com/irc/162'),
      stamp('Today 1:52 PM'),
      me('oh the blue bottle earlier was w Dana, a client, talking about her rebrand'),
      pen('Updated! $14.50 at Blue Bottle is now a client meal with Dana, 50% deductible. tallywhy.com/irc/274'),
    ]),
  },
  {
    file: '3-imessage.png',
    h: 'Lives in iMessage.',
    p: 'Typing, tapbacks, and edits. Made a typo? Edit your text and Penny fixes the expense.',
    art: phone([
      stamp('Today 6:15 PM'),
      me('$54 uber to the airport', edited),
      pen('Fixed it! $54.00 Uber to the airport, travel, 100% deductible. tallywhy.com/irc/162'),
      me('thanks penny', tap('❤️', 'r')),
      typing,
    ]),
  },
  {
    file: '4-duplicates.png',
    h: 'Catches double charges.',
    p: 'If something looks logged already, Penny asks before saving it twice.',
    art: phone([
      stamp('Today 9:20 AM'),
      me('35 figma'),
      pen('Looks like you already logged $35.00 at Figma on Nov 3. Is this a new one? Reply YES to log it or NO to skip.'),
      me('no same one'),
      pen('Skipped it 👍 Your Nov 3 Figma charge is still there.'),
    ]),
  },
  {
    file: '5-month-end.png',
    h: 'Month-end review, drafted for you.',
    p: 'Every expense with its category, IRS section, and the why. Approve it, send it to your accountant, or export.',
    art: dashboard,
    wide: true,
  },
];

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",sans-serif;color:#101210;-webkit-font-smoothing:antialiased}
.slide{position:relative;overflow:hidden;display:flex;align-items:center;
  background:radial-gradient(55% 70% at 0% 0%,#e1f2ea 0%,#e1f2ea00 70%),radial-gradient(50% 70% at 100% 0%,#d6defb 0%,#d6defb00 70%),
  radial-gradient(50% 60% at 10% 100%,#f8e0e8 0%,#f8e0e800 70%),radial-gradient(50% 60% at 90% 100%,#fbefdc 0%,#fbefdc00 70%),#f5f5f3}
.copy{flex:0 0 auto}
h1{font-weight:400;letter-spacing:-0.04em;line-height:1.02;text-wrap:balance}
.red{color:#d92d20}
.sub{color:#2c2e2a;line-height:1.45;text-wrap:pretty}
.brand{position:absolute;display:flex;align-items:center;gap:10px;font-size:22px;font-weight:500;letter-spacing:-0.02em}
.brand .lg{width:34px;height:34px;border-radius:9px;background:#101210;display:flex;align-items:center;justify-content:center}
.brand .lg svg{width:22px;height:22px}
/* phone */
.phone{width:372px;height:780px;border-radius:62px;background:#101210;padding:12px;box-shadow:0 40px 80px -30px #10121055,0 2px 4px #10121022;flex:0 0 auto}
.screen{width:100%;height:100%;border-radius:50px;background:#fff;overflow:hidden;display:flex;flex-direction:column}
.status{display:flex;justify-content:space-between;align-items:center;padding:16px 30px 0;font-size:15px;font-weight:600;height:50px}
.isl{width:104px;height:30px;border-radius:20px;background:#101210}
.sig{font-size:10px;letter-spacing:1px}
.head{display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px 0 10px;background:#f6f6f7;border-bottom:1px solid #e5e5ea}
.av{width:50px;height:50px;border-radius:50%;background:#101210;display:flex;align-items:center;justify-content:center}
.av svg{width:31px;height:31px}
.nm{font-size:12px;color:#101210}
.msgs{flex:1;display:flex;flex-direction:column;justify-content:flex-start;gap:5px;padding:10px 12px 8px}
.row{display:flex}.row.me{justify-content:flex-end}
.b{position:relative;max-width:76%;padding:8px 13px;border-radius:19px;font-size:15.5px;line-height:1.32;letter-spacing:-0.01em}
.b.blue{background:#0a84ff;color:#fff}
.b.gray{background:#e9e9eb;color:#101210}
.b u{color:#0a6cdc;text-decoration:underline;text-underline-offset:2px}
.edited{position:absolute;right:4px;bottom:-17px;font-size:11px;color:#0a84ff;font-weight:500}
.row:has(.edited){margin-bottom:16px}
.tap{position:absolute;top:-14px;width:30px;height:30px;border-radius:50%;background:#e9e9eb;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:14px}
.tap.r{left:-18px}
.row:has(.tap){margin-top:14px}
.stamp{text-align:center;font-size:11px;color:#8a8a8e;margin:8px 0 4px;line-height:1.35}
.stamp b{font-weight:600}
.typing{display:flex;gap:4px;padding:12px 14px}.typing i{width:8px;height:8px;border-radius:50%;background:#a0a0a5}
.typing i:nth-child(2){opacity:.7}.typing i:nth-child(3){opacity:.45}
.receipt{width:160px;background:#fff;border:1px solid #e5e5ea;border-radius:16px;padding:12px 14px;font-size:10px;margin-bottom:2px}
.rv{text-align:center;font-weight:700;letter-spacing:.08em;font-size:11px}.rd{text-align:center;color:#8a8d88;font-size:9px;margin-bottom:8px}
.rl,.rt{display:flex;justify-content:space-between;margin-top:3px}.rt{border-top:1px dashed #d4d4d2;margin-top:8px;padding-top:6px;font-weight:700;font-size:11px}
.compose{display:flex;align-items:center;gap:10px;padding:8px 14px 28px}
.plus{width:32px;height:32px;border-radius:50%;background:#e9e9eb;display:flex;align-items:center;justify-content:center;font-size:20px;color:#6b6b70}
.field{flex:1;border:1px solid #d1d1d6;border-radius:18px;padding:7px 14px;font-size:15px;color:#b0b0b5}
/* dashboard window (app world) */
.win{width:720px;border-radius:18px;background:#fff;box-shadow:0 40px 80px -30px #10121055,0 0 0 1px #0b0b1210;overflow:hidden;flex:0 0 auto;
  font-family:Geist,-apple-system,BlinkMacSystemFont,sans-serif;color:#0b0b12;font-feature-settings:"tnum"}
.bar{display:flex;align-items:center;gap:7px;padding:12px 16px;background:#f4f4f7;border-bottom:1px solid #ececf1}
.bar i{width:11px;height:11px;border-radius:50%;background:#dcdce3}
.bar span{margin-left:14px;flex:1;max-width:320px;background:#fff;border-radius:8px;padding:5px 12px;font-size:12px;color:#696978}
.app{padding:22px 24px 24px}
.apphead{display:flex;align-items:center;gap:10px}
.apphead .logo{width:28px;height:28px;border-radius:8px;background:#0b0b12;display:flex;align-items:center;justify-content:center}.apphead .logo svg{width:18px}
.apphead b{font-size:21px;letter-spacing:-0.03em}
.sp{flex:1}
.chip{font-size:13px;font-weight:600;background:#f4f4f7;border-radius:999px;padding:7px 13px}
.search{font-size:13px;color:#8b8b99;background:#f4f4f7;border-radius:999px;padding:7px 16px;width:200px}
.review{margin-top:18px;display:flex;align-items:center;gap:16px;background:#efedff;border-radius:16px;padding:16px 18px}
.review div{flex:1}.review b{font-size:15.5px}.review p{font-size:13px;color:#696978;margin-top:3px}
.btn{background:#4f3bff;color:#fff;font-size:13.5px;font-weight:600;border-radius:999px;padding:10px 18px;white-space:nowrap}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px}
.stats div{background:#f4f4f7;border-radius:14px;padding:12px 14px}.stats p{font-size:12px;color:#696978;font-weight:600}
.stats b{display:block;font-size:22px;letter-spacing:-0.03em;margin-top:2px}.stats .g{color:#00965a}
.ledger{margin-top:14px;font-size:13px}
.lh,.lr{display:grid;grid-template-columns:1.1fr 2.4fr .9fr .7fr;gap:10px;padding:9px 4px;align-items:center}
.lh{font-size:11.5px;font-weight:600;color:#8b8b99;border-bottom:1px solid #ececf1}
.lr+.lr{border-top:1px solid #ececf1}
.memo{color:#3a3a46;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mut{color:#696978}
.memo em{font-style:normal;font-size:11px;font-weight:600;background:#fff4dc;color:#8a5300;border-radius:999px;padding:2px 8px;margin-left:4px}
.exp{display:flex;align-items:center;gap:8px;margin-top:14px;font-size:13px;font-weight:600}
.exp span:first-child{color:#696978;margin-right:4px}.eb{border:1px solid #e9e9ef;border-radius:999px;padding:6px 14px}
`;

// Gallery slide: text left, art right; the phone bleeds off the bottom like a product shot.
function slideHtml(s) {
  const pad = 88;
  return `<div class="slide" style="width:1270px;height:760px;padding:0 ${pad}px;gap:${s.wide ? 48 : 80}px">
    <div class="copy" style="width:${s.wide ? 380 : 560}px">
      <h1 style="font-size:${s.wide ? 52 : 62}px">${s.h}</h1>
      <p class="sub" style="font-size:21px;margin-top:22px;max-width:480px">${s.p}</p>
    </div>
    <div style="flex:1;display:flex;justify-content:center;${s.wide ? '' : 'align-self:flex-start;margin-top:70px'}">${s.art}</div>
    <div class="brand" style="left:${pad}px;bottom:46px"><span class="lg">${MARK()}</span>Tally</div>
  </div>`;
}

// Social preview (og:image): logo, headline, phone peeking in from the right.
const og = `<div class="slide" style="width:1200px;height:630px;padding:0 84px;gap:40px">
  <div class="copy" style="width:620px">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:44px"><span style="width:56px;height:56px;border-radius:14px;background:#101210;display:flex;align-items:center;justify-content:center">${MARK().replace('<svg', '<svg width="36" height="36"')}</span><span style="font-size:34px;font-weight:500;letter-spacing:-0.03em">Tally</span></div>
    <h1 style="font-size:68px">Your expenses, tracked by AI. <span class="red">Just text it.</span></h1>
    <p class="sub" style="font-size:22px;margin-top:22px">Your personal AI bookkeeper, in iMessage. <span style="color:#d92d20">tallywhy.com</span></p>
  </div>
  <div style="align-self:flex-start;margin-top:60px">${SLIDES[0].art}</div>
</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
const shoot = async (html, w, h, file) => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>${html}</body></html>`);
  await page.screenshot({ path: join(OUT, file), clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', file);
};
for (const s of SLIDES) await shoot(slideHtml(s), 1270, 760, s.file);
await shoot(og, 1200, 630, 'og.png');
await browser.close();
