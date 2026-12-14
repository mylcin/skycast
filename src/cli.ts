#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { REFRESH_ENV } from './cli/io.ts';
import { run } from './cli/run.ts';
import { restoreTerminal } from './cli/screen.ts';

// One Ctrl+C aborts requests, prompts and animations cleanly; a second one
// exits at once. Either way the cursor and the main screen come back. One
// listener serves both: without any, even while the first abort runs, Node
// puts back the default action, and a quick second Ctrl+C would kill
// skycast with the cursor still hidden.
const controller = new AbortController();
let interrupted = false;
process.on('SIGINT', () => {
  if (interrupted) {
    restoreTerminal();
    process.exit(130);
  }
  interrupted = true;
  controller.abort();
});
process.once('SIGTERM', () => {
  restoreTerminal();
  process.exit(143);
});
process.on('exit', restoreTerminal);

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
