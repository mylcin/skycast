import * as z from 'zod';
import { getMessages, type Lang } from '../../i18n/index.ts';
import { JSON_SCHEMA_VERSION, type JsonObject } from '../../renderers/json.ts';
import { NAME, VERSION } from '../../version.ts';
import { describeError } from '../errors.ts';
import type { Io } from '../io.ts';
import {
  classify,
  ERROR,
  failure,
  type Id,
  lineSplitter,
  negotiate,
  type Request,
  type Response,
  result,
} from './protocol.ts';
import { describeTool, type ToolContext, TOOLS } from './tools.ts';

export const INSTRUCTIONS =
  'Weather, forecasts, air quality and place search from Open-Meteo, with no API key. ' +
  'Places can be names ("Paris, France") or coordinates; leave both out for the user’s default place. ' +
  'Each result has a plain-text summary and the same JSON as `skycast --json` (structuredContent). ' +
  'Times are local to the place. Credit Open-Meteo.com (CC BY 4.0) when you show the data.';

/** structuredContent arrived in this version; older clients get text. */
const STRUCTURED_SINCE = '2025-06-18';

export interface ServeOptions {
  readonly io: Io;
  readonly context: ToolContext;
  /** For errors before a call names its language. */
  readonly lang: Lang;
}

const PARSE_ERROR = Symbol('parse error');

function parse(line: string): unknown {
  try {
    return JSON.parse(line) as unknown;
  } catch {
    return PARSE_ERROR;
  }
}

const toolError = (message: string) => ({
  content: [{ type: 'text', text: message }],
  isError: true,
});

/**
 * `skycast mcp`: a Model Context Protocol server on stdin and stdout. It
 * answers until stdin closes, then waits for calls still running. Calls run
 * side by side; `notifications/cancelled` stops one, and it gets no answer.
 */
export async function serve({
  io,
  context,
  lang,
}: ServeOptions): Promise<number> {
  const { stdin } = io;
  const write = (message: Response | Response[]): void => {
    io.stdout.write(`${JSON.stringify(message)}\n`);
  };
  const log = (text: string): void => {
    io.stderr.write(`skycast mcp: ${text}\n`);
  };
  const running = new Map<Id, AbortController>();
  const tasks = new Set<Promise<void>>();
  let version: string = negotiate(undefined);

  async function call(request: Request): Promise<Response | undefined> {
    const { id, params } = request;
    const name = params?.name;
    const definition = TOOLS.find(t => t.name === name);
    if (!definition)
      return failure(id, ERROR.invalidParams, `Unknown tool: ${String(name)}`);
    const parsed = definition.input.safeParse(params?.arguments ?? {});
    if (!parsed.success)
      return result(id, toolError(z.prettifyError(parsed.error)));
    const args = parsed.data;
    const t = getMessages(
      args.lang === 'tr' || args.lang === 'en' ? args.lang : lang
    );
    const controller = new AbortController();
    running.set(id, controller);
    const signal = io.signal
      ? AbortSignal.any([io.signal, controller.signal])
      : controller.signal;
    try {
      const output = await definition.run(args, context, signal);
      if (signal.aborted) return undefined;
      // Through JSON once, so undefined fields are gone from both copies.
      const json = JSON.stringify({
        schemaVersion: JSON_SCHEMA_VERSION,
        ...output.structured,
      });
      return result(id, {
        content: [
          { type: 'text', text: output.text },
          { type: 'text', text: json },
        ],
        ...(version >= STRUCTURED_SINCE && {
          structuredContent: JSON.parse(json) as JsonObject,
        }),
      });
    } catch (error) {
      if (signal.aborted) return undefined;
      const described = describeError(error, t);
      if (described.unexpected)
        log(
          error instanceof Error
            ? (error.stack ?? error.message)
            : described.message
        );
      return result(id, toolError(described.message));
    } finally {
      running.delete(id);
    }
  }

  function handle(request: Request): Promise<Response | undefined> | Response {
    const { id, method, params } = request;
    switch (method) {
      case 'initialize':
        version = negotiate(params?.protocolVersion);
        return result(id, {
          protocolVersion: version,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: NAME, title: NAME, version: VERSION },
          instructions: INSTRUCTIONS,
        });
      case 'ping':
        return result(id, {});
      case 'tools/list':
        return result(id, { tools: TOOLS.map(describeTool) });
      case 'tools/call':
        return call(request);
      default:
        return failure(id, ERROR.methodNotFound, `Method not found: ${method}`);
    }
  }

  async function dispatch(message: unknown): Promise<Response | undefined> {
    const incoming = classify(message);
    switch (incoming.kind) {
      case 'invalid':
        return incoming.error;
      case 'response':
        return undefined;
      case 'notification': {
        const { method, params } = incoming.notification;
        if (method === 'notifications/cancelled') {
          const id = params?.requestId;
          if (typeof id === 'string' || typeof id === 'number')
            running.get(id)?.abort();
        }
        return undefined;
      }
      case 'request':
        return handle(incoming.request);
    }
  }

  function receive(line: string): void {
    const message = parse(line);
    if (message === PARSE_ERROR) {
      write(failure(null, ERROR.parse, 'Parse error'));
      return;
    }
    const batch = Array.isArray(message);
    if (batch && message.length === 0) {
      write(failure(null, ERROR.invalidRequest, 'Invalid Request'));
      return;
    }
    const items: unknown[] = batch ? message : [message];
    const task = Promise.all(items.map(dispatch))
      .then(responses => {
        const answers = responses.filter(r => r !== undefined);
        if (answers.length === 0) return;
        write(batch ? answers : (answers[0] as Response));
      })
      .catch((error: unknown) => {
        log(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        tasks.delete(task);
      });
    tasks.add(task);
  }

  const chunks = stdin[Symbol.asyncIterator]?.();
  if (!chunks) {
    log('stdin can’t be read');
    return 1;
  }
  // Ctrl+C stops reading at once, even if stdin never closes; calls still
  // running are cancelled through their signals and get no answer.
  const { signal } = io;
  const interrupted = new Promise<'interrupted'>(resolve => {
    if (signal?.aborted) resolve('interrupted');
    signal?.addEventListener(
      'abort',
      () => {
        resolve('interrupted');
      },
      { once: true }
    );
  });
  const split = lineSplitter();
  try {
    for (;;) {
      const next = await Promise.race([chunks.next(), interrupted]);
      if (next === 'interrupted' || next.done) break;
      for (const line of split(next.value.toString())) receive(line);
    }
  } catch (error) {
    log(error instanceof Error ? error.message : String(error));
  }
  if (signal?.aborted) {
    stdin.destroy?.();
    void chunks.return?.().catch(() => undefined);
  }
  await Promise.all(tasks);
  return 0;
}
