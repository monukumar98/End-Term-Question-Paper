import { spawnSync } from 'node:child_process';

if (!process.env.DATABASE_URL) {
  console.warn('[database] DATABASE_URL is not configured; skipping Prisma migrations. Registration will remain unavailable.');
  process.exit(0);
}

console.log('[database] DATABASE_URL detected; applying pending Prisma migrations.');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
let migrationStatus = 1;
for (let attempt = 1; attempt <= 3; attempt += 1) {
  const result = spawnSync(npmCommand, ['run', 'db:deploy'], {
    stdio: 'inherit',
    env: process.env
  });
  migrationStatus = result.status ?? 1;
  if (migrationStatus === 0) break;
  if (attempt < 3) {
    console.warn(`[database] Migration attempt ${attempt} failed; retrying in 5 seconds.`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
  }
}

if (migrationStatus !== 0) {
  console.error('[database] Prisma migration failed. Check DATABASE_URL and database access.');
  process.exit(migrationStatus);
}

console.log('[database] Seeding the demo presenter and sample quiz.');
const seedResult = spawnSync(npmCommand, ['run', 'db:seed'], {
  stdio: 'inherit',
  env: process.env
});

if (seedResult.status !== 0) {
  console.error('[database] Demo seed failed.');
  process.exit(seedResult.status ?? 1);
}
