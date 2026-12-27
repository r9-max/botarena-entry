// BotArena entry point (Node 22+, no dependencies).
//
// Copies the deliverables into the output directory:
//   <output>/game/           the self-contained offline web app
//   <output>/screenshots/    screenshots of the four main views
//   <output>/dossier.json    project dossier (enriched with file hashes)
//
// The output directory defaults to /output and can be overridden with the
// OUTPUT_DIR environment variable. If /output is not writable in the current
// environment, it falls back to ./output next to this file instead of
// failing or forcing writes into a system directory.
//
// Run: node main.ts            (Node 22.18+ strips types natively)
//      OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Dossier {
  title: string;
  [key: string]: unknown;
}

const root: string = dirname(fileURLToPath(import.meta.url));

function sha256OfFile(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function listFiles(dir: string, prefix: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full, prefix + name + '/'));
    else out.push(prefix + name);
  }
  return out;
}

function resolveOutputDir(): string {
  const requested: string = process.env.OUTPUT_DIR || '/output';
  try {
    mkdirSync(requested, { recursive: true });
    // Probe writability without leaving junk behind.
    const probe = join(requested, '.botarena-write-probe');
    writeFileSync(probe, '');
    rmSync(probe, { force: true });
    return requested;
  } catch (err) {
    const fallback = join(root, 'output');
    console.warn(
      `[botarena] cannot write to ${requested} (${(err as Error).message}); ` +
      `falling back to ${fallback}`,
    );
    mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function loadDossier(): Dossier {
  const dossierPath = join(root, 'dossier.json');
  if (existsSync(dossierPath)) {
    return JSON.parse(readFileSync(dossierPath, 'utf8')) as Dossier;
  }
  return {
    title: 'BotArena',
    tagline: 'Sealed-bid robot league: deterministic, offline, replayable.',
  };
}

function main(): void {
  const outputDir = resolveOutputDir();

  const gameSrc = join(root, 'game');
  const shotsSrc = join(root, 'screenshots');
  if (!existsSync(join(gameSrc, 'index.html'))) {
    throw new Error(`missing game/index.html under ${root}`);
  }
  cpSync(gameSrc, join(outputDir, 'game'), { recursive: true });
  if (existsSync(shotsSrc) && readdirSync(shotsSrc).length > 0) {
    cpSync(shotsSrc, join(outputDir, 'screenshots'), { recursive: true });
  } else if (existsSync(join(root, 'assets', 'screenshots.json'))) {
    // Screenshots ship base64-encoded so the repository stays text-only;
    // decode them into real image files in the output.
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
    const shots = JSON.parse(readFileSync(join(root, 'assets', 'screenshots.json'), 'utf8')) as Record<string, string>;
    for (const [name, b64] of Object.entries(shots)) {
      writeFileSync(join(outputDir, 'screenshots', name), Buffer.from(b64, 'base64'));
    }
  } else {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
    console.warn('[botarena] screenshots/ not found; created empty directory');
  }

  const dossier = loadDossier();
  dossier.artifacts = {
    game: listFiles(gameSrc, 'game/'),
    screenshots: listFiles(join(outputDir, 'screenshots'), 'screenshots/'),
    gameIndexSha256: sha256OfFile(join(gameSrc, 'index.html')),
    gameIndexBytes: statSync(join(gameSrc, 'index.html')).size,
  };
  writeFileSync(join(outputDir, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');

  console.log(`[botarena] wrote game/, screenshots/, dossier.json to ${outputDir}`);
  console.log(`[botarena] open ${join(outputDir, 'game', 'index.html')} in a desktop browser (works offline)`);
}

main();
