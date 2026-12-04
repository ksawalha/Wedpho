import { spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'services/wedpho-api/bin/publish');

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: 'inherit',
      ...options,
    });
    const stop = (signal) => child.kill(signal);
    const onTerm = () => stop('SIGTERM');
    const onInt = () => stop('SIGINT');
    process.once('SIGTERM', onTerm);
    process.once('SIGINT', onInt);
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      process.removeListener('SIGTERM', onTerm);
      process.removeListener('SIGINT', onInt);
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with ${signal || code}`));
    });
  });
}

try {
  if (process.argv[2] === 'build') {
    await run('pnpm', ['--filter', '@workspace/wedpho', 'run', 'build'], {
      env: { ...process.env, PORT: '5000', BASE_PATH: '/' },
    });
    await run('dotnet', [
      'publish', 'services/wedpho-api/Wedpho.Api.csproj',
      '--configuration', 'Release', '--output', output, '--nologo',
    ]);
    cpSync(path.join(root, 'artifacts/wedpho/dist/public'), path.join(output, 'wwwroot'), {
      recursive: true,
    });
  } else if (process.argv[2] === 'start') {
    if (!existsSync(path.join(output, 'wwwroot/index.html'))) {
      throw new Error('Production build is missing. Run pnpm run build:publish first.');
    }
    const env = {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Production',
      WEDPHO_STANDALONE: '1',
      PORT: process.env.PORT || '5000',
    };
    delete env.API_INTERNAL_PORT;
    await run('dotnet', ['Wedpho.Api.dll'], { cwd: output, env });
  } else {
    throw new Error('Usage: node scripts/production.mjs build|start');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
