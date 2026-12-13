#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { REFRESH_ENV } from './cli/io.ts';
import { run } from './cli/run.ts';

// One Ctrl+C aborts requests and prompts cleanly; a second one exits at once.
const controller = new AbortController();
process.once('SIGINT', () => {
  controller.abort();
});

// `skycast now Paris --json | head -c 10` closes the pipe early. That is
// not an error worth a stack trace.
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    throw error;
  });
}

run(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
  stdin: process.stdin,
  env: process.env,
  platform: process.platform,
  signal: controller.signal,
  // The same script and arguments, outliving this process.
  refresh: () => {
    const child = spawn(
      process.execPath,
      [...process.execArgv, ...process.argv.slice(1)],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: { ...process.env, [REFRESH_ENV]: '1' },
      }
    );
    child.on('error', () => undefined);
    child.unref();
  },
}).then(
  code => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`
    );
    process.exitCode = 1;
  }
);
