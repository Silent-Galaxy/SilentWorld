import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const MODELS_DIR = resolve('public/models');
const PUBLIC_DIR = resolve('public');
const TMP_ROOT = resolve('.ara3d-tmp');
const SKIP_EXPLORER = process.argv.includes('--no-explorer');

const TARGETS = [
  { out: 'npc_casual.glb', preset: 'The Photographer', seed: 101, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  { out: 'npc_hoodie.glb', preset: 'The Gamer', seed: 202, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  { out: 'npc_worker.glb', preset: 'The Road Worker', seed: 303, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  { out: 'npc_man.glb', preset: 'The Gentleman', seed: 404, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  { out: 'npc_woman_casual.glb', preset: 'The Female Executive', seed: 505, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  { out: 'npc_woman_dress.glb', preset: 'The Garden Party Guest', seed: 606, anims: ['idle,walk,run,wave,talk_gestures', 'idle,walk,run,wave', 'idle,walk,run'] },
  ...(SKIP_EXPLORER ? [] : [{ out: 'explorer.glb', preset: 'The Explorer', seed: 707, anims: ['idle,walk,run,jump', 'idle,walk,run'] }])
];

function runCmd(cmd) {
  return spawnSync(cmd, { stdio: 'inherit', shell: true });
}

function findGlb(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (name.toLowerCase().endsWith('.glb')) return full;
    if (statSync(full).isDirectory()) {
      const nested = findGlb(full);
      if (nested) return nested;
    }
  }
  return null;
}

function dirBytes(dir) {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    total += st.isDirectory() ? dirBytes(full) : st.size;
  }
  return total;
}

mkdirSync(MODELS_DIR, { recursive: true });
rmSync(TMP_ROOT, { recursive: true, force: true });
mkdirSync(TMP_ROOT, { recursive: true });

try {
  for (const t of TARGETS) {
    const workDir = join(TMP_ROOT, t.out.replace('.glb', ''));
    mkdirSync(workDir, { recursive: true });
    console.log(`\n[skins:ara] Building "${t.preset}" -> ${t.out} ...`);

    let rawGlb = null;
    for (const anims of t.anims) {
      const res = runCmd(`npx --yes ara3d export --preset "${t.preset}" --detail low --animations ${anims} --out "${workDir}"`);
      rawGlb = res.status === 0 ? findGlb(workDir) : null;
      if (rawGlb) break;
    }
    if (!rawGlb) {
      const res = runCmd(`npx --yes ara3d export --random ${t.seed} --detail low --animations idle,walk,run --out "${workDir}"`);
      rawGlb = res.status === 0 ? findGlb(workDir) : null;
    }
    if (!rawGlb) {
      console.error(`[skins:ara] Failed to export "${t.preset}".`);
      process.exitCode = 1;
      continue;
    }

    const dest = join(MODELS_DIR, t.out);
    const optRes = runCmd(`npx --yes @gltf-transform/cli optimize "${rawGlb}" "${dest}" --compress draco --texture-compress webp --texture-size 512 --simplify false`);
    if (optRes.status !== 0) copyFileSync(rawGlb, dest);
    const mb = (statSync(dest).size / (1024 * 1024)).toFixed(2);
    console.log(`[skins:ara] Saved ${t.out} (${mb} MB)`);
  }
} finally {
  rmSync(TMP_ROOT, { recursive: true, force: true });
}

const totalMb = dirBytes(PUBLIC_DIR) / (1024 * 1024);
console.log(`\n[skins:ara] Total public/ size: ${totalMb.toFixed(2)} MB (budget: < 50.00 MB)`);