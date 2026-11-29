// Nigi's intro clips (D169, mockups/r-f-plan.md §6): re-encodes the two sets of masters for the app.
//
//   wide (16:9): mockups/nigi-clips/s1-forget/wide-shot-1.mp4 (D178) and wide/shot-2..5.mp4
//                -> public/nigi/wide/shot-N.mp4 (1920x1080)
//   tall (9:16): mockups/nigi-clips/s1-forget/tall-shot-1.mp4 (D178), tall60/shot-2..3.mp4 and tall-r/shot-4..5.mp4
//                (regenerated, D171) -> public/nigi/tall/shot-N.mp4 (1080x1920)
//
// `npm run clips` runs it, and so does `npm run build` (through `prebuild`).
//
// Each output: H.264 High, preset slow, tune animation, native size, 60 fps kept, no audio track, +faststart,
// tagged BT.709. Budget: 150 KB (KiB) per second of clip. The CRF starts at 23 and rises by 1 until the shot
// fits, never above 28 (the quality floor): a shot still over budget at 28 is kept and the script warns.
//
// Colour: each shot's background is sampled (the four corners of its first, middle and last frames) and
// corrected to its named colour, Snow (245,247,252) or Ink (23,36,60), with one straight line per RGB channel
// that keeps the other end of the scale fixed (black for Snow, white for Ink); values within 4 levels of the
// background (5 for tall shot 5, SNAP_FOR) become exactly the named colour, which flattens the masters' grain.
// That snap is per channel, so tall shot 4's faint blue blotches (R a few levels under the background, G and B
// not) would stay pale blue on Snow: for that shot, near-background pixels bluer than the background become it
// too (UNTINT_FOR). After encoding the same corners are sampled again; every sample must be within 2 levels per
// channel, or the line is nudged by what's left and the shot is encoded once more. The page around the video is
// that colour, so its edge never shows.
//
// Every master is encoded as delivered: the shot-1 "forget" masters (D178) come pre-aligned to the drawn
// composition (mockups/nigi-clips/s1-forget/README.md), so nothing is scaled or placed.
//
// Stamp: node_modules/.cache/nigi-clips-stamp.json holds, per clip, a key made of the source's content hash and
// every setting that changes the encode, and the clip's size. A clip whose key and size match is kept as it is.
// Without the stamp (a fresh checkout) all ten re-encode once: about 30 s here (R22), well inside the e2e web
// server's 120 s, so the stamp stays out of git.
//
// Failure isolation: each shot is encoded to a temp file and moved into public/nigi only once it worked, so a
// failed or interrupted encode never leaves a half-written clip and never stops the other shots. Without
// ffmpeg, or with a source missing, the script says so, keeps any existing clip and exits 0: `npm run build`
// never breaks on it, and the app draws any shot whose clip is missing.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Each set's five sources, its output folder, its size and its clip lengths (s). */
const SETS = {
  // Shot 1 is the "forget" master (D178, mockups/nigi-clips/s1-forget/README.md); 2 to 5 the wide set.
  wide: {
    src: ['s1-forget/wide-shot-1', 'wide/shot-2', 'wide/shot-3', 'wide/shot-4', 'wide/shot-5'].map((s) => `mockups/nigi-clips/${s}.mp4`),
    out: 'public/nigi/wide',
    w: 1920,
    h: 1080,
    secs: [5, 6, 5, 8, 5],
  },
  // Shot 1 the "forget" master (D178); 2 and 3 stay the tall60 ones; 4 and 5 regenerated (D171, tall-r/README.md).
  tall: {
    src: ['s1-forget/tall-shot-1', 'tall60/shot-2', 'tall60/shot-3', 'tall-r/shot-4', 'tall-r/shot-5'].map((s) => `mockups/nigi-clips/${s}.mp4`),
    out: 'public/nigi/tall',
    w: 1080,
    h: 1920,
    secs: [5, 6, 5, 8, 5],
  },
};
/** Shots 1, 4 and 5 are Snow; 2 and 3 are Ink (D106). */
const SHOT_BG = ['snow', 'ink', 'ink', 'snow', 'snow'];
const BG = { snow: [245, 247, 252], ink: [23, 36, 60] };
const FPS = 60;
const BUDGET_PER_S = 150 * 1024;
const CRF_START = 23;
const CRF_FLOOR = 28;
/**
 * Bump to force every clip to re-encode. The key follows the constants and functions listed in RECIPE_KEY and each
 * shot's own settings; anything else (another ffmpeg build, say) needs a bump.
 */
const RECIPE = 6;
const TOLERANCE = 2;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => path.join(root, p);
const log = (msg) => console.log(`[clips] ${msg}`);
const kb = (b) => `${Math.round(b / 1024)} KB`;

function has(cmd) {
  return spawnSync(cmd, ['-version'], { stdio: 'ignore', shell: false }).status === 0;
}

const STAMP = at('node_modules/.cache/nigi-clips-stamp.json');
function readStamps() {
  try {
    return JSON.parse(readFileSync(STAMP, 'utf8'));
  } catch {
    return {};
  }
}
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
/** A function's source with LF line ends, so a checkout's line endings never change a key. */
const code = (fn) => fn.toString().replace(/\r\n/g, '\n');

/** One frame at `t` seconds as full-range RGB, decoded as BT.709 limited range. */
function frameRgb(file, t, w, h) {
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv:flags=accurate_rnd+full_chroma_int,format=rgb24', '-f', 'rawvideo', '-'],
    { maxBuffer: w * h * 3 + 1024 },
  );
  if (r.status !== 0 || r.stdout.length < w * h * 3) throw new Error(`could not read a frame at ${t}s`);
  return r.stdout;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** The median colour of a 32x32 patch at (x, y). */
function patch(buf, w, x, y) {
  const ch = [[], [], []];
  for (let j = y; j < y + 32; j++) for (let i = x; i < x + 32; i++) for (let c = 0; c < 3; c++) ch[c].push(buf[(j * w + i) * 3 + c]);
  return ch.map(median);
}

/** The four corner patches (16px in) of a rectangle, in the frames at the start, middle and end. */
function sampleCorners(file, secs, w, h, rect = { x: 0, y: 0, w, h }) {
  const times = [0.02, secs / 2, Math.max(0, secs - 0.05)];
  const out = [];
  for (const t of times) {
    const buf = frameRgb(file, t, w, h);
    const xs = [rect.x + 16, rect.x + rect.w - 48];
    const ys = [rect.y + 16, rect.y + rect.h - 48];
    for (const y of ys) for (const x of xs) out.push(patch(buf, w, x, y));
  }
  return out;
}

/** Values this close to the measured background (per channel) become the background exactly: the masters' grain. */
const SNAP = 4;
/**
 * Shots whose background varies more than SNAP: tall-r shot 5's master is about 3 levels darker in its first frames
 * (R 239-240) than later (242-244), and its bottom 100px are lighter still (246-247), so 4 levels left the bottom
 * corners 3-4 off Snow. Its cards' white (254) stays well clear of 5.
 */
const SNAP_FOR = { 'tall:5': 5 };

/**
 * The line per channel taking `from` to `to`, keeping black (Snow) or white (Ink) where it is; values within `snap`
 * levels of `from` land on `to` exactly, so the background is flat.
 */
function lut(bg, from, to, snap) {
  const ch = ['r', 'g', 'b'].map((name, c) => {
    const line =
      bg === 'snow' ? `clipval*${(to[c] / from[c]).toFixed(5)}` : `255-(255-clipval)*${((255 - to[c]) / (255 - from[c])).toFixed(5)}`;
    return `${name}='if(lt(abs(clipval-${from[c].toFixed(2)}),${snap}),${to[c].toFixed(2)},${line})'`;
  });
  return `lutrgb=${ch.join(':')}`;
}

/**
 * Shots whose master has faint blue blotches on its Snow: tall-r shot 4 (UI-CRIT-23B), R 3-8 levels under the
 * background in patches up to about 40px across, all through the clip, mostly in the top half.
 */
const UNTINT_FOR = new Set(['tall:4']);
/**
 * Near the background, per channel: from `under` levels below it to `over` above (B has no top). White (the cards'
 * fills, Nigi's outline: R and G 7-9 over Snow), Nigi's shadow (R 212-216; only its faintest edge is this near) and
 * the dark lines are outside it.
 */
const UNTINT_NEAR = { under: [14, 12, 6], over: [1, 2] };

/**
 * Graph lines taking [src] to [dst]: a pixel near the background `to` (as the colour line leaves it) that is bluer
 * than the background, B - R or B - G at least 3 over the background's own, becomes the background exactly; 2
 * over, halfway; 1 over (the grain), as it is. Built from lookup tables (lut2) and a masked merge: exact, and about
 * 1.5 s for an 8 s clip, where the same per-pixel expression in geq took 97 s.
 */
function untint(src, dst, to) {
  const [r, g, b] = to.map(Math.trunc); // lutrgb truncates, so these are the background's own values
  const { under, over } = UNTINT_NEAR;
  const bluer = (own) => `255*clip((x-y-${own}-1)/2,0,1)*gte(x,${b - under[2]})`;
  return [
    `[${src}]split=3[ut0][ut1][ut2]`,
    // A frame of the background colour exactly (a constant lookup table)...
    `[ut1]lutrgb=r=${to[0].toFixed(2)}:g=${to[1].toFixed(2)}:b=${to[2].toFixed(2)}[utpage]`,
    '[ut2]extractplanes=r+g+b[utr][utg][utb]',
    '[utr]split=2[utr1][utr2]',
    '[utg]split=2[utg1][utg2]',
    '[utb]split=2[utb1][utb2]',
    // ...and a mask, 0-255 per pixel: bluer by B - R or by B - G (the larger), times near the background.
    `[utb1][utr1]lut2=c0='${bluer(b - r)}'[utbr]`,
    `[utb2][utg1]lut2=c0='${bluer(b - g)}'[utbg]`,
    `[utr2][utg2]lut2=c0='255*between(x,${r - under[0]},${r + over[0]})*between(y,${g - under[1]},${g + over[1]})'[utnear]`,
    '[utbr][utbg]blend=all_mode=lighten[utblue]',
    '[utblue][utnear]blend=all_mode=multiply[utw]',
    '[utw]split=3[utw0][utw1][utw2]',
    '[utw0][utw1][utw2]mergeplanes=format=gbrp:map0s=0:map0p=0:map1s=1:map1p=0:map2s=2:map2p=0[utmask]',
    `[ut0][utpage][utmask]maskedmerge[${dst}]`,
  ];
}

/**
 * The filter graph: decode as BT.709 into RGB, correct the colour (and, with `untintTo`, the blue patches), back to
 * BT.709 4:2:0. Output [v].
 */
function graph(lutExpr, untintTo = null) {
  const toRgb = 'scale=in_color_matrix=bt709:in_range=tv:flags=accurate_rnd+full_chroma_int,format=gbrp';
  const toYuv = 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p';
  const head = untintTo ? [`[0:v]${toRgb},${lutExpr}[lut]`, ...untint('lut', 'rgb', untintTo)] : [`[0:v]${toRgb},${lutExpr}[rgb]`];
  return [...head, `[rgb]${toYuv}[v]`].join(';');
}

/** Everything ffmpeg is told after the filter graph, except the CRF and the output file. */
const ENCODER = [
  '-r', String(FPS),
  '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-profile:v', 'high',
  '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
  '-movflags', '+faststart',
];

function encode(input, out, crf, fg) {
  const args = ['-y', '-v', 'error', '-i', input, '-an', '-filter_complex', fg, '-map', '[v]', ...ENCODER, '-crf', String(crf), out];
  const r = spawnSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (r.status !== 0) throw new Error(String(r.stderr || 'ffmpeg failed').split('\n')[0]);
  return statSync(out).size;
}

const worstOff = (samples, target) => Math.max(...samples.map((s) => Math.max(...s.map((v, c) => Math.abs(v - target[c])))));
const meanOf = (samples) => [0, 1, 2].map((c) => samples.reduce((sum, s) => sum + s[c], 0) / samples.length);
const range = (samples) => [0, 1, 2].map((c) => {
  const v = samples.map((s) => s[c]);
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  return lo === hi ? String(lo) : `${lo}-${hi}`;
}).join(',');

/** Moves the finished temp file into place; a copy if the rename is refused (a file held open on Windows). */
function place(tmp, out) {
  try {
    renameSync(tmp, out);
  } catch {
    copyFileSync(tmp, out);
    rmSync(tmp, { force: true });
  }
}

/**
 * Encodes one shot into `tmp`: the CRF rises from CRF_START until the clip fits its budget (or reaches the floor),
 * then the encoded corners are sampled; if any is more than TOLERANCE off, the colour line's aim is nudged by what
 * is left and the shot is encoded once more. Returns the CRF, the size and the samples.
 */
function encodeShot(input, tmp, { cfg, bg, target, measured, snap, untinted, secs, budget }) {
  let aim = [...target];
  let crf = CRF_START;
  let size = Infinity;
  let samples = [];
  for (let pass = 0; pass < 2; pass++) {
    const fg = graph(lut(bg, measured, aim, snap), untinted ? aim : null);
    for (;;) {
      size = encode(input, tmp, crf, fg);
      if (size <= budget || crf >= CRF_FLOOR) break;
      crf += 1;
    }
    // The edge the page meets: the frame's corners.
    samples = sampleCorners(tmp, secs, cfg.w, cfg.h);
    if (worstOff(samples, target) <= TOLERANCE) break;
    const got = meanOf(samples);
    aim = aim.map((a, c) => a + (target[c] - got[c]));
  }
  return { crf, size, samples };
}

/**
 * Every setting that changes an encode: the constants above, the encoder's arguments, and the code of every
 * function the encode and its colour check run (the filters, the sampling and the two-pass loop). Any change to
 * one of them makes every stamp stale; each shot's own settings are in its key (shot below).
 */
const RECIPE_KEY = createHash('sha256')
  .update(JSON.stringify({ RECIPE, FPS, SNAP, BUDGET_PER_S, CRF_START, CRF_FLOOR, TOLERANCE, ENCODER, UNTINT_NEAR }))
  .update([lut, untint, graph, encode, frameRgb, median, patch, sampleCorners, meanOf, worstOff, encodeShot].map(code).join(''))
  .digest('hex');

function shot(set, n, stamp, tmpDir) {
  const cfg = SETS[set];
  const input = at(cfg.src[n - 1]);
  const out = at(`${cfg.out}/shot-${n}.mp4`);
  const tag = `${set} shot ${n}`;
  if (!existsSync(input)) {
    log(`${tag}: source not found (${path.relative(root, input)}), skipped; ${existsSync(out) ? 'the existing clip is kept' : 'the app draws this shot'}.`);
    return;
  }
  const bg = SHOT_BG[n - 1];
  const target = BG[bg];
  const snap = SNAP_FOR[`${set}:${n}`] ?? SNAP;
  const untinted = UNTINT_FOR.has(`${set}:${n}`);
  const secs = cfg.secs[n - 1];
  const budget = secs * BUDGET_PER_S;
  const key = createHash('sha256')
    .update(JSON.stringify({ recipe: RECIPE_KEY, source: sha256(input), snap, untinted, target, budget, secs, w: cfg.w, h: cfg.h }))
    .digest('hex');
  if (stamp[n]?.key === key && existsSync(out) && statSync(out).size === stamp[n].bytes) {
    const s = stamp[n];
    log(`${tag}: up to date (CRF ${s.crf}, ${s.bytes} B, ${kb(s.bytes)} of ${kb(budget)}; background ${s.background})`);
    return;
  }
  const tmp = path.join(tmpDir, `${set}-shot-${n}.mp4`);
  try {
    const measured = meanOf(sampleCorners(input, secs, cfg.w, cfg.h));
    const { crf, size, samples } = encodeShot(input, tmp, { cfg, bg, target, measured, snap, untinted, secs, budget });
    const off = worstOff(samples, target);
    place(tmp, out);
    stamp[n] = { key, crf, bytes: size, background: range(samples), worst: off };
    const over = size > budget ? `, OVER the ${kb(budget)} budget at the CRF ${CRF_FLOOR} floor (kept)` : ` of ${kb(budget)}`;
    log(`${tag}: CRF ${crf}, ${size} B (${kb(size)}${over}); source background ${measured.map((v) => v.toFixed(1)).join(',')}, encoded ${range(samples)} (worst ${off} off ${target.join(',')})${off > TOLERANCE ? ' WARNING: over 2 levels' : ''}`);
  } catch (e) {
    // This shot only: the partial goes, any clip already in public/nigi stays, the other shots go on.
    rmSync(tmp, { force: true });
    delete stamp[n];
    log(`${tag}: encode failed (${e instanceof Error ? e.message : String(e)}), skipped; any existing clip is kept.`);
  }
}

function main() {
  if (!has('ffmpeg')) {
    log('Skipped: ffmpeg is not installed. Existing clips in public/nigi are kept; the app draws the intro without them.');
    return;
  }
  // The 24 fps single set (public/nigi/shot-N.mp4) is replaced by the two sets.
  for (let n = 1; n <= 5; n++) rmSync(at(`public/nigi/shot-${n}.mp4`), { force: true });
  const tmpDir = at('node_modules/.cache/nigi-clips');
  mkdirSync(tmpDir, { recursive: true });
  const stamps = readStamps();
  for (const set of Object.keys(SETS)) {
    mkdirSync(at(SETS[set].out), { recursive: true });
    const stamp = (stamps[set] ??= {});
    for (let n = 1; n <= 5; n++) shot(set, n, stamp, tmpDir);
    try {
      writeFileSync(STAMP, `${JSON.stringify(stamps, null, 2)}\n`);
    } catch {
      // the stamp only saves time next run
    }
  }
}

try {
  main();
} catch (e) {
  // Never fail the build over clips: the drawn intro covers every shot.
  log(`Skipped after an error: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
}
