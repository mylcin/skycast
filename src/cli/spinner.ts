import { onRestore } from './screen.ts';

export interface Spinner {
  start(): void;
  stop(): void;
}

const NOOP: Spinner = { start: () => undefined, stop: () => undefined };

/** Waits this long before drawing, so fast (cached) runs never flicker. */
const DELAY_MS = 200;

/**
 * A spinner on stderr for slow requests. Disabled unless someone is watching
 * a terminal; the library is only loaded when it is about to be shown.
 */
export function createSpinner(options: {
  enabled: boolean;
  text: string;
  unicode: boolean;
}): Spinner {
  if (!options.enabled) return NOOP;
  let timer: NodeJS.Timeout | undefined;
  /** Stops the spinner and shows the cursor it hid; also on a hard exit. */
  let release: (() => void) | undefined;
  let stopped = true;

  return {
    start() {
      stopped = false;
      timer = setTimeout(() => {
        void import('yocto-spinner').then(({ default: yoctoSpinner }) => {
          if (stopped) return;
          const active = yoctoSpinner({
            text: options.text,
            stream: process.stderr,
            // We own SIGINT: the handler aborts requests and cleans up.
            handleSignals: false,
            spinner: options.unicode
              ? {
                  frames: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
                  interval: 80,
                }
              : { frames: ['-', '\\', '|', '/'], interval: 100 },
          }).start();
          // A second Ctrl+C exits before stop() runs: restoreTerminal()
          // still shows the cursor again (R3).
          release = onRestore(() => active.stop());
        });
      }, DELAY_MS);
      timer.unref();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      release?.();
      release = undefined;
    },
  };
}
