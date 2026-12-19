import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'remotion-bundle');
const STAMP = path.join(CACHE_DIR, '.stamp.json');

function latestMtime(dir) {
  let max = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) max = Math.max(max, latestMtime(full));
    else max = Math.max(max, fs.statSync(full).mtimeMs);
  }
  return max;
}

export async function getBundle(publicDir) {
  const srcMtime = latestMtime(path.join(ROOT, 'src'));
  let valid = false;
  if (fs.existsSync(STAMP) && fs.existsSync(path.join(CACHE_DIR, 'index.html'))) {
    try {
      if (JSON.parse(fs.readFileSync(STAMP, 'utf8')).srcMtime >= srcMtime) valid = true;
    } catch {}
  }
  if (!valid) {
    fs.rmSync(CACHE_DIR, { recursive: true, force: true });
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    await bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), outDir: CACHE_DIR, publicDir: null });
    fs.writeFileSync(STAMP, JSON.stringify({ srcMtime, builtAt: new Date().toISOString() }));
  }
  if (!publicDir || !fs.existsSync(publicDir)) return { serveUrl: CACHE_DIR, cleanup: () => {} };
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-vs-serve-'));
  fs.cpSync(CACHE_DIR, stage, { recursive: true });
  fs.cpSync(publicDir, path.join(stage, 'public'), { recursive: true });
  return { serveUrl: stage, cleanup: () => { try { fs.rmSync(stage, { recursive: true, force: true }); } catch {} } };
}

if (process.argv[2]) {
  const workDir = path.resolve(process.argv[2]);
  const props = JSON.parse(fs.readFileSync(path.join(workDir, 'props.json'), 'utf8'));
  const { serveUrl, cleanup } = await getBundle(path.join(workDir, 'assets'));
  try {
    const composition = await selectComposition({ serveUrl, id: 'StudioReel', inputProps: props });
    await renderMedia({
      serveUrl,
      composition,
      inputProps: props,
      codec: 'h264',
      muted: true,
      concurrency: 3,
      crf: 17,
      x264Preset: 'veryfast',
      outputLocation: path.join(workDir, 'picture.mp4'),
    });
  } finally {
    cleanup();
  }
}
