// BotArena entry point (Node 22+, no dependencies).
//
// Hands in the entry: copies game/ (the self-contained offline web app) and
// screenshots/ (the four main views) into the output directory and writes
// dossier.json with the vendored make.fun library, exactly as the grader
// recomputes it. Screenshots also ship base64-encoded in
// assets/screenshots.json so the repository stays text-only; when
// screenshots/ holds no images they are decoded from there.
//
// Run: node main.ts
//      MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root: string = dirname(fileURLToPath(import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });

const shotsSrc = join(root, 'screenshots');
const shotFiles = existsSync(shotsSrc)
  ? readdirSync(shotsSrc).filter((name) => /\.(png|jpe?g)$/i.test(name))
  : [];
if (shotFiles.length > 0) {
  for (const name of shotFiles) {
    cpSync(join(shotsSrc, name), join(out, 'screenshots', name));
  }
} else {
  const shots = JSON.parse(
    readFileSync(join(root, 'assets', 'screenshots.json'), 'utf8'),
  ) as Record<string, string>;
  for (const [name, b64] of Object.entries(shots)) {
    writeFileSync(join(out, 'screenshots', name), Buffer.from(b64, 'base64'));
  }
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`[botarena] wrote game/, screenshots/, dossier.json to ${out}`);
