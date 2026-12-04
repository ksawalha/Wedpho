import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const apiPort = process.env.API_INTERNAL_PORT || '5081';
const webPort = process.env.PORT || '26050';

function spawnProc(cmd, args, extraEnv = {}) {
  return spawn(cmd, args, {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, ...extraEnv },
  });
}

const api = spawnProc(
  'dotnet',
  ['run', '--no-launch-profile', '--project', 'services/wedpho-api/Wedpho.Api.csproj'],
  {
    ASPNETCORE_ENVIRONMENT: process.env.ASPNETCORE_ENVIRONMENT || 'Development',
    API_INTERNAL_PORT: apiPort,
  },
);

const pnpmCmd = process.env.npm_execpath ? process.execPath : 'pnpm';
const pnpmArgs = process.env.npm_execpath
  ? [process.env.npm_execpath, '--filter', '@workspace/wedpho', 'run', 'dev']
  : ['--filter', '@workspace/wedpho', 'run', 'dev'];

const web = spawnProc(pnpmCmd, pnpmArgs, {
  PORT: webPort,
  BASE_PATH: process.env.BASE_PATH || '/',
  WEDPHO_API_URL: `http://127.0.0.1:${apiPort}`,
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  api.kill();
  web.kill();
  process.exitCode = code;
}

api.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});
web.on('exit', (code) => {
  if (!shuttingDown) shutdown(code ?? 1);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
