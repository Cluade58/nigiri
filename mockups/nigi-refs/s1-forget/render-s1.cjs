// Renders the new shot-1 start/end frames (calm -> lookup) on Snow, wide and tall, in the existing ref layouts.
const path = require('path');
const fs = require('fs');
const root = process.argv[2];
const outDir = process.argv[3];
const { createRequire } = require('module');
const req = createRequire(path.join(root, 'package.json'));
const puppeteer = req('puppeteer');
const html = fs.readFileSync(path.join(root, 'mockups/nigi-onboarding.html'), 'utf8');
const defs = html.slice(html.indexOf('<defs>') + 6, html.indexOf('</defs>'));
const src = fs.readFileSync(path.join(root, 'mockups/nigi-refs/render-refs-wide.cjs'), 'utf8');
const a = src.indexOf('const extra = `') + 'const extra = `'.length;
const extra = src.slice(a, src.indexOf('`;', a));
const SNOW = '#F5F7FC';
const layouts = {
  wide: { W: 1920, H: 1080, N: 540, ny: (H, N) => H * 0.42 - N * 0.62 },
  tall: { W: 1080, H: 1920, N: 620, ny: (H, N) => H * 0.4 - N * 0.62 },
};
const card = (x, y, w, rot) => `<g transform="rotate(${rot} ${x + w / 2} ${y + w * 0.35})"><use href="#card-plain" x="${x}" y="${y}" width="${w}" height="${w * 24 / 34}"/></g>`;
function page(bg, body, w, h) {
  return `<!doctype html><html><head><style>html,body{margin:0;background:${bg}}svg.f{display:block}</style></head><body>
<svg width="0" height="0" style="position:absolute"><defs>${defs}${extra}</defs></svg>
<svg class="f" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg></body></html>`;
}
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({ headless: true });
  const pg = await browser.newPage();
  for (const [set, L] of Object.entries(layouts)) {
    const nx = (L.W - L.N) / 2, ny = L.ny(L.H, L.N);
    const nigi = (pose) => `<svg x="${nx}" y="${ny}" width="${L.N}" height="${L.N}" viewBox="0 0 64 64"><use href="#${pose}"/></svg>`;
    // Mid reference: the cards floating above Nigi's head (style only; not a start or end frame).
    // Cards between about 13% and 30% of the height: under the Pause/Skip bar, over Nigi's head.
    const cards = set === 'wide'
      ? card(630, 205, 150, -12) + card(885, 140, 150, 3) + card(1140, 205, 150, 12)
      : card(195, 390, 170, -12) + card(455, 300, 170, 3) + card(715, 390, 170, 12);
    const frames = { start: nigi('a-calm'), end: nigi('a-lookup'), mid: nigi('a-lookup') + cards };
    for (const [name, body] of Object.entries(frames)) {
      await pg.setViewport({ width: L.W, height: L.H, deviceScaleFactor: 1 });
      await pg.setContent(page(SNOW, body, L.W, L.H), { waitUntil: 'load' });
      await pg.screenshot({ path: path.join(outDir, `${set}-${name}.png`) });
      console.log('wrote', set, name);
    }
  }
  await browser.close();
})();
