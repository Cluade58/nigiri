// Screenshot a page at one or more viewports so designs can be reviewed and iterated on.
//
// Usage:
//   npm run shot -- <url-or-file> [options]
//
// Examples:
//   npm run shot -- mockups/home.html
//   npm run shot -- http://localhost:5173 --viewport all --full
//   npm run shot -- mockups/home.html --dark --name home-v2
//
// Options:
//   --viewport mobile|small|narrow|tablet|landscape|laptop|desktop|all
//                                          (default: mobile; small = 360x640, narrow = 320x568,
//                                          landscape = 844x390, laptop = 1024x768, kb = 390x470: a phone
//                                          with its keyboard up; comma lists work)
//   --full                                 capture the full scrollable page
//   --dark                                 emulate prefers-color-scheme: dark
//   --reduced                              emulate prefers-reduced-motion: reduce
//   --name <name>                          output file prefix (default: from target)
//   --out <dir>                            output folder (default: screenshots)
//   --wait <ms>                            extra wait after load, for animations/fonts (default: 300)
//   --click <text>                         click the button whose text is exactly <text> before the wait
//                                          (for example "Show answer" for a revealed review card);
//                                          repeat it to click several in turn, 600 ms apart; it also
//                                          matches a button's aria-label, then a button whose text
//                                          starts with <text>
//   --press <key>                          press a key (Playwright-style name: " " or Space, 3, Escape),
//                                          in turn with the clicks, 600 ms apart
//   --focus <selector>                     focus the element (a field: the caret goes to its end), in turn
//                                          with the clicks; with the kb viewport (390x470) this stands in
//                                          for "a field focused with the keyboard open"
//   --eval <js>                            run a line of JavaScript in the page, in turn with the clicks
//                                          (for a selection: --eval "document.querySelector('#back').setSelectionRange(5,9)")
//   --keep                                 add a timestamp so earlier shots aren't overwritten

import puppeteer from 'puppeteer';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const VIEWPORTS = {
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  small: { width: 360, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  narrow: { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  landscape: { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  kb: { width: 390, height: 470, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { width: 1024, height: 768, deviceScaleFactor: 1 },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
};

function parseArgs(argv) {
  const opts = { viewport: 'mobile', out: 'screenshots', wait: 300 };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--full') opts.full = true;
    else if (a === '--dark') opts.dark = true;
    else if (a === '--keep') opts.keep = true;
    else if (a === '--reduced') opts.reduced = true;
    else if (a === '--click') (opts.steps ??= []).push({ click: argv[++i] });
    else if (a === '--press') (opts.steps ??= []).push({ press: argv[++i] });
    else if (a === '--focus') (opts.steps ??= []).push({ focus: argv[++i] });
    else if (a === '--eval') (opts.steps ??= []).push({ evaluate: argv[++i] });
    else if (['--viewport', '--name', '--out', '--wait'].includes(a)) opts[a.slice(2)] = argv[++i];
    else rest.push(a);
  }
  opts.target = rest[0];
  return opts;
}

function toUrl(target) {
  if (/^https?:\/\//i.test(target) || target.startsWith('file:')) return target;
  const abs = path.resolve(target);
  if (!existsSync(abs)) throw new Error(`File not found: ${abs}`);
  return pathToFileURL(abs).href;
}

function defaultName(target) {
  if (/^https?:\/\//i.test(target)) {
    const u = new URL(target);
    return (u.hostname + u.pathname).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'page';
  }
  return path.basename(target).replace(/\.[^.]+$/, '');
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.target) {
  console.error('Usage: npm run shot -- <url-or-file> [--viewport mobile|tablet|desktop|all] [--full] [--dark] [--name x]');
  process.exit(1);
}

const url = toUrl(opts.target);
const names = opts.viewport === 'all' ? Object.keys(VIEWPORTS) : opts.viewport.split(',');
for (const n of names) if (!VIEWPORTS[n]) throw new Error(`Unknown viewport "${n}". Use: ${Object.keys(VIEWPORTS).join(', ')}, all`);

const outDir = path.resolve(opts.out);
mkdirSync(outDir, { recursive: true });
const prefix = opts.name || defaultName(opts.target);
const stamp = opts.keep ? '-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) : '';

const browser = await puppeteer.launch({ headless: 'shell' });
let problems = 0;
try {
  for (const vpName of names) {
    const page = await browser.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warn') { problems++; console.log(`  [${vpName}] console.${m.type()}: ${m.text()}`); }
    });
    page.on('pageerror', (e) => { problems++; console.log(`  [${vpName}] page error: ${e.message}`); });
    page.on('requestfailed', (r) => { problems++; console.log(`  [${vpName}] failed request: ${r.url()}`); });

    await page.setViewport(VIEWPORTS[vpName]);
    const media = [];
    if (opts.dark) media.push({ name: 'prefers-color-scheme', value: 'dark' });
    if (opts.reduced) media.push({ name: 'prefers-reduced-motion', value: 'reduce' });
    if (media.length) await page.emulateMediaFeatures(media);
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.evaluate(() => document.fonts?.ready);
    for (const [i, step] of (opts.steps ?? []).entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, 600));
      if (step.press !== undefined) {
        await page.keyboard.press(step.press === ' ' ? 'Space' : step.press);
        continue;
      }
      if (step.focus !== undefined) {
        const found = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          el.focus();
          if (typeof el.setSelectionRange === 'function' && typeof el.value === 'string') el.setSelectionRange(el.value.length, el.value.length);
          return true;
        }, step.focus);
        if (!found) { problems++; console.log(`  [${vpName}] nothing matches ${step.focus}`); }
        continue;
      }
      if (step.evaluate !== undefined) {
        try {
          await page.evaluate(step.evaluate);
        } catch (e) {
          problems++;
          console.log(`  [${vpName}] --eval failed: ${e.message}`);
        }
        continue;
      }
      const text = step.click;
      const clicked = await page.evaluate((t) => {
        const all = [...document.querySelectorAll('button')];
        const b =
          all.find((el) => el.textContent.trim() === t) ??
          all.find((el) => el.getAttribute('aria-label') === t) ??
          all.find((el) => el.textContent.trim().startsWith(t));
        b?.click();
        return !!b;
      }, text);
      if (!clicked) { problems++; console.log(`  [${vpName}] no button with the text "${text}"`); }
    }
    await new Promise((r) => setTimeout(r, Number(opts.wait)));

    // Flag horizontal overflow, a common mobile layout bug.
    // (clientWidth, not innerWidth: with mobile emulation innerWidth grows to fit wide content.)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) { problems++; console.log(`  [${vpName}] horizontal overflow: ${overflow}px wider than viewport`); }

    const file = path.join(outDir, `${prefix}-${vpName}${opts.dark ? '-dark' : ''}${stamp}.png`);
    await page.screenshot({ path: file, fullPage: !!opts.full });
    console.log(`saved ${path.relative(process.cwd(), file)}`);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(problems ? `${problems} issue(s) reported above.` : 'No console errors, failed requests or overflow.');
