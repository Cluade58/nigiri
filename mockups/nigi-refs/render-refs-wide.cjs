// Renders Nigi reference frames for the Higgsfield shots from the mockup's SVG drawings.
// Usage: node render-refs.cjs <projectRoot>
const path = require('path');
const fs = require('fs');
const root = process.argv[2];
const { createRequire } = require('module');
const req = createRequire(path.join(root, 'package.json'));
const puppeteer = req('puppeteer');

const html = fs.readFileSync(path.join(root, 'mockups/nigi-onboarding.html'), 'utf8');
const defs = html.slice(html.indexOf('<defs>') + 6, html.indexOf('</defs>'));

const extra = `
<!-- Idea / discovery: eyes wide, mouth open, right arm up pointing -->
<symbol id="a-idea" viewBox="0 0 64 64">
  <ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
  <g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"><use href="#a-feet"/><use href="#a-rice"/><use href="#a-fish"/></g>
  <g fill="none" stroke-linecap="round">
    <path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#fff" stroke-width="8.5"/>
    <path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#2B2530" stroke-width="5.2"/>
    <path d="M48 42Q55 36 54 25M16 44Q11 46 11 50" stroke="#FFFBF2" stroke-width="2.4"/>
  </g>
  <g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#a-feet"/><use href="#a-rice"/></g>
  <path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
  <g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#a-fish"/></g>
  <path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
  <circle cx="27" cy="42.6" r="2.5" fill="#2B2530"/><circle cx="27.9" cy="41.7" r=".9" fill="#fff"/>
  <circle cx="37" cy="42.6" r="2.5" fill="#2B2530"/><circle cx="37.9" cy="41.7" r=".9" fill="#fff"/>
  <ellipse cx="32" cy="47.8" rx="1.6" ry="1.9" fill="#2B2530"/>
  <ellipse cx="23.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46.5" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/>
</symbol>
<!-- Calm, looking up (shot 2 start) -->
<symbol id="a-lookup" viewBox="0 0 64 64">
  <ellipse cx="32" cy="58.5" rx="14" ry="2.2" fill="#2B2530" opacity=".14"/>
  <g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><use href="#a-feet"/><use href="#a-rice"/><use href="#a-fish"/></g>
  <g fill="none" stroke-linecap="round">
    <path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#fff" stroke-width="8.5"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#2B2530" stroke-width="5.2"/><path d="M16 44Q11 46 11 50M48 44Q53 46 53 50" stroke="#FFFBF2" stroke-width="2.4"/>
  </g>
  <g fill="#FFFBF2" stroke="#2B2530" stroke-width="1.5"><use href="#a-feet"/><use href="#a-rice"/></g>
  <g fill="#D9434F" stroke="#2B2530" stroke-width="1.5" stroke-linejoin="round"><use href="#a-fish"/></g>
  <path d="M20 35L23 30.5M42 34.5L44.5 30.5" stroke="#F28A92" stroke-width="2.2" stroke-linecap="round"/>
  <ellipse cx="27.4" cy="42" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="28" cy="41.2" r=".7" fill="#fff"/>
  <ellipse cx="37.4" cy="42" rx="1.8" ry="2.2" fill="#2B2530"/><circle cx="38" cy="41.2" r=".7" fill="#fff"/>
  <path d="M31 47h2.4" fill="none" stroke="#2B2530" stroke-width="1.4" stroke-linecap="round"/><ellipse cx="23.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><ellipse cx="40.5" cy="46" rx="2.2" ry="1.2" fill="#FF9BB0" opacity=".8"/><path d="M23 49q1.5-1 3 0M38 50q1.5-1 3 0" fill="none" stroke="#B9AE9C" stroke-width="1" stroke-linecap="round"/>
</symbol>
<!-- Lit lightbulb, sticker style -->
<symbol id="bulb" viewBox="-32 -36 64 72">
  <g stroke="#fff" stroke-width="7" stroke-linecap="round" fill="#fff"><path d="M-21-20l-4-4M21-20l4-4M-25 -2h-1M25-2h1M0-29v-1"/><circle cx="0" cy="-6" r="13"/><rect x="-7" y="7" width="14" height="11" rx="2"/></g>
  <g stroke="#2B2530" stroke-width="2.4" stroke-linecap="round"><path d="M-21-20l-4-4M21-20l4-4M-25 -2h-1M25-2h1M0-27v-2"/></g>
  <circle cx="0" cy="-6" r="13" fill="#FFD45C" stroke="#2B2530" stroke-width="2"/>
  <path d="M-5-10q2-5 7-5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  <rect x="-7" y="7" width="14" height="11" rx="2" fill="#C9C2B4" stroke="#2B2530" stroke-width="2"/>
  <path d="M-7 11.5h14M-7 15h14" stroke="#2B2530" stroke-width="1.4"/>
</symbol>
<!-- Blank card, no marks -->
<symbol id="card-plain" viewBox="0 0 34 24"><rect x="2" y="2" width="30" height="20" rx="3.5" fill="#fff" stroke="#fff" stroke-width="4"/><rect x="2" y="2" width="30" height="20" rx="3.5" fill="#FFFFFF" stroke="#2B2530" stroke-width="1.6"/></symbol>
`;

const C = { cream: '#F5F7FC', night: '#17243C', sun: '#F5F7FC', white: '#FFFFFF', sheet: '#FBEFD9' };
// 16:9 full-screen version (2026-11-28): Nigi centred, the lower third left empty for captions.
const W = 1920, H = 1080, N = 540; // Nigi box, centred horizontally, its body at ~42% height
const nx = (W - N) / 2, ny = H * 0.42 - N * 0.62;
const nigi = (pose) => `<svg x="${nx}" y="${ny}" width="${N}" height="${N}" viewBox="0 0 64 64"><use href="#${pose}"/></svg>`;
const card = (x, y, w, rot) => `<g transform="rotate(${rot} ${x + w / 2} ${y + w * 0.35})"><use href="#card-plain" x="${x}" y="${y}" width="${w}" height="${w * 24 / 34}"/></g>`;
const bulb = `<use href="#bulb" x="${W / 2 + 26}" y="${ny - 60}" width="235" height="265"/>`;

const drop = (x, y) => `<g transform="rotate(14 ${x} ${y})"><path d="M${x} ${y}v46" stroke="#fff" stroke-width="16" stroke-linecap="round"/><path d="M${x} ${y}v46" stroke="#2B2530" stroke-width="10" stroke-linecap="round"/><path d="M${x} ${y}v46" stroke="#8FB7FF" stroke-width="5" stroke-linecap="round"/></g>`;
const cloud = `<g transform="translate(${W / 2} ${ny + 10}) scale(0.87)"><path d="M-190 40a70 70 0 0 1 60-95a95 95 0 0 1 175-25a75 75 0 0 1 135 55a55 55 0 0 1-15 65z" fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round"/><path d="M-190 40a70 70 0 0 1 60-95a95 95 0 0 1 175-25a75 75 0 0 1 135 55a55 55 0 0 1-15 65z" fill="#B8C0CF" stroke="#2B2530" stroke-width="9" stroke-linejoin="round"/></g>`;
const rain = cloud + [[700,160],[860,210],[1060,150],[1220,200],[560,330],[1360,300],[640,520],[1290,500],[480,700],[1440,690],[760,860],[1170,880],[380,930],[1540,910]].map(([x,y])=>drop(x, y)).join('');
const frames = {
  's1-start': [C.cream, nigi('a-calm')],
  's1-end': [C.cream, nigi('a-wave')],
  's2-start': [C.night, rain + nigi('a-lookup') + card(470, 200, 160, -14) + card(1290, 140, 150, 12)],
  's2-end': [C.night, rain + nigi('a-sad')],
  's3-end': [C.night, nigi('a-idea') + bulb],
  's4-start': [C.sun, nigi('a-idea') + bulb],
  's4-end': [C.sun, nigi('a-cheer') + card(420, 300, 160, -16) + card(1340, 270, 160, 14) + card(1500, 520, 150, -4)],
  's5-end': [C.sun, nigi('a-calm') + card(1270, 560, 150, -3) + card(1275, 542, 150, 2) + card(1280, 524, 150, 6)],
};

function page(bg, body, w, h) {
  return `<!doctype html><html><head><style>html,body{margin:0;background:${bg}}svg.f{display:block}</style></head><body>
<svg width="0" height="0" style="position:absolute"><defs>${defs}${extra}</defs></svg>
<svg class="f" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg></body></html>`;
}

(async () => {
  const out = path.join(root, 'mockups/nigi-refs/wide');
  fs.mkdirSync(out, { recursive: true });
  const browser = await puppeteer.launch({ headless: true });
  const pg = await browser.newPage();
  for (const [name, [bg, body]] of Object.entries(frames)) {
    await pg.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    await pg.setContent(page(bg, body, W, H), { waitUntil: 'load' });
    await pg.screenshot({ path: path.join(out, name + '.png'), omitBackground: false });
    console.log('wrote', name);
  }
  // Character sheet: five poses on white, 2048x1024
  const poses = ['a-calm', 'a-wave', 'a-sad', 'a-idea', 'a-cheer'];
  const sw = 2880, sh = 1440, s = 540;
  const body = poses.map((p, i) => `<svg x="${30 + i * 566}" y="${(sh - s) / 2 + 60}" width="${s}" height="${s}" viewBox="0 0 64 64"><use href="#${p}"/></svg>`).join('')
    + `<use href="#bulb" x="${30 + 3 * 566 + 330}" y="${(sh - s) / 2 - 40}" width="200" height="225"/>`;
  await pg.setViewport({ width: sw, height: sh, deviceScaleFactor: 1 });
  await pg.setContent(page(C.sheet, body, sw, sh), { waitUntil: 'load' });
  await pg.screenshot({ path: path.join(out, 'nigi-sheet.png') });
  console.log('wrote nigi-sheet');
  await browser.close();
})();
