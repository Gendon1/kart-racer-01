import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

try {
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  mkdirSync(outDir, { recursive: true });
  cpSync(resolve('game'), resolve(outDir, 'game'), { recursive: true });
  cpSync(resolve('screenshots'), resolve(outDir, 'screenshots'), { recursive: true });
  const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  writeFileSync(resolve(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
