// Nigi's intro clips (D111): re-encodes the five chosen takes into public/nigi/shot-1..5.mp4 for the app.
//
// The source is the final take2 (D113). To swap takes, change only CLIP_SOURCE below, then run
// `npm run clips` (the build runs it too, through `prebuild`).
//
// Output: H.264, 720x1280, 24 fps, no audio track, +faststart, tagged BT.709, at most 450 KB each.
// The CRF is raised step by step until a shot fits. Without ffmpeg, or with a source missing, the
// script says so and exits 0, so `npm run build` never breaks on it: the app's drawn fallback runs the
// whole intro with no clips at all.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The one source setting. {N} is the shot number, 1 to 5. */
export const CLIP_SOURCE = 'mockups/nigi-clips/shot-{N}-take2.mp4';

/**
 * Colour match (plan, NIGI-4 fix 5). Take2 decodes (BT.709) a touch dark: Snow as about 242,243,248
 * for #F5F7FC and Ink as about 18,32,57 for #17243C (ΔE2000 0.8 to 1.4). One straight line per RGB
 * channel through those two pairs puts both back on the page colours, so the page fill around the
 * framed video shows no step. Set to '' to encode without it.
 */
const COLOUR_FIX = 'lutrgb=r=clipval*0.99107+5.16:g=clipval*1.00238+1.6:b=clipval*1.00524+2.70';

const SHOTS = [1, 2, 3, 4, 5];
const OUT_DIR = 'public/nigi';
const MAX_BYTES = 450 * 1024;
const CRF_START = 26;
const CRF_MAX = 40;
// Remembers what each output was made from, so a rebuild with nothing changed takes no time.
const STAMP = 'node_modules/.cache/nigi-clips.json';
// Each encode goes to a temp file here first and is renamed into public/nigi only once it succeeded
// and fits, so a failed or interrupted encode never leaves a half-written clip in the app (CR m5).
const TMP_DIR = 'node_modules/.cache/nigi-clips';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => path.join(root, p);
const log = (msg) => console.log(`[clips] ${msg}`);

function hasFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', shell: false });
  return r.status === 0;
}

function readStamp() {
  try {
    return JSON.parse(readFileSync(at(STAMP), 'utf8'));
  } catch {
    return {};
  }
}

const VF = COLOUR_FIX
  ? `scale=720:1280:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv,format=gbrp,${COLOUR_FIX},scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,fps=24,format=yuv420p`
  : 'scale=720:1280:flags=lanczos,fps=24,format=yuv420p';

function encode(src, out, crf) {
  const args = [
    '-y', '-v', 'error',
    '-i', src,
    '-an',
    '-vf', VF,
    '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', String(crf),
    '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart',
    out,
  ];
  const r = spawnSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (r.status !== 0) throw new Error(String(r.stderr || 'ffmpeg failed'));
  return statSync(out).size;
}

function main() {
  const sources = SHOTS.map((n) => ({ n, src: at(CLIP_SOURCE.replace('{N}', String(n))), out: at(`${OUT_DIR}/shot-${n}.mp4`) }));
  const missing = sources.filter((s) => !existsSync(s.src));
  if (missing.length) {
    log(`Skipped: source not found (${missing.map((s) => path.relative(root, s.src)).join(', ')}). The app uses the drawn intro for missing shots.`);
    return;
  }
  if (!hasFfmpeg()) {
    log('Skipped: ffmpeg is not installed. Existing clips in public/nigi are kept; the app uses the drawn intro without them.');
    return;
  }
  mkdirSync(at(OUT_DIR), { recursive: true });
  mkdirSync(path.dirname(at(STAMP)), { recursive: true });
  mkdirSync(at(TMP_DIR), { recursive: true });
  const stamp = readStamp();
  for (const { n, src, out } of sources) {
    const tmp = at(`${TMP_DIR}/shot-${n}.mp4`);
    const st = statSync(src);
    const key = `${CLIP_SOURCE}|${VF}|${n}|${st.size}|${st.mtimeMs}`;
    if (stamp[n]?.key === key && existsSync(out) && statSync(out).size <= MAX_BYTES) {
      log(`shot ${n}: up to date (${Math.round(statSync(out).size / 1024)} KB)`);
      continue;
    }
    let size = Infinity;
    let crf = CRF_START;
    try {
      for (; crf <= CRF_MAX; crf += 2) {
        size = encode(src, tmp, crf);
        if (size <= MAX_BYTES) break;
      }
    } catch (e) {
      // This shot only: the partial is removed, any clip already in public/nigi stays, the rest go on.
      rmSync(tmp, { force: true });
      delete stamp[n];
      log(`shot ${n}: encode failed (${e instanceof Error ? e.message.split('\n')[0] : String(e)}), skipped; any existing clip is kept.`);
      continue;
    }
    if (size > MAX_BYTES) {
      rmSync(tmp, { force: true });
      rmSync(out, { force: true });
      log(`shot ${n}: still ${Math.round(size / 1024)} KB at CRF ${CRF_MAX}, over 450 KB, so it was left out (the drawn intro plays instead).`);
      delete stamp[n];
      continue;
    }
    renameSync(tmp, out);
    stamp[n] = { key, crf, bytes: size };
    log(`shot ${n}: ${Math.round(size / 1024)} KB at CRF ${crf}`);
  }
  writeFileSync(at(STAMP), JSON.stringify(stamp, null, 2));
}

try {
  main();
} catch (e) {
  // Never fail the build over clips: the drawn intro covers every shot.
  log(`Skipped after an error: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`);
}
