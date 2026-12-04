import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(args, folder) {
  console.log('[' + folder + '] npm ' + args.join(' '));

  const result = spawnSync(npm, args, {
    cwd: path.join(root, folder),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

for (const folder of ['client', 'server']) {
  const locked = existsSync(
    path.join(root, folder, 'package-lock.json')
  );

  run([locked ? 'ci' : 'install', '--include=dev'], folder);

  if (folder === 'client') {
    run(['run', 'build'], folder);
  }
}

run(['exec', '--no', '--', 'prisma', 'generate'], 'server');

console.log('DocChat build finished. Start the app with npm start.');