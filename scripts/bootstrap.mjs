import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();

/** Run a shell command line (needed on Windows for pnpm.cmd / docker). */
function run(commandLine) {
  const result = spawnSync(commandLine, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function ensureEnv(destRel) {
  const dest = join(root, destRel);
  const example = join(root, '.env.example');
  if (existsSync(dest)) {
    console.log(`keep ${destRel}`);
    return;
  }
  if (!existsSync(example)) {
    console.error('missing .env.example');
    process.exit(1);
  }
  copyFileSync(example, dest);
  console.log(`created ${destRel}`);
}

console.log('→ bootstrap…');

ensureEnv('.env');
ensureEnv('packages/database/.env');
ensureEnv('apps/game-server/.env');
ensureEnv('apps/web/.env.local');

console.log('→ pnpm install');
run('pnpm install');

console.log('→ database (docker + prisma + seed)');
run('pnpm db:setup');

console.log('→ build workspace packages');
run('pnpm exec turbo run build --filter=./packages/*');

console.log('✓ bootstrap done — run: pnpm dev');
