/**
 * The JSON-RPC 2.0 framing of the Model Context Protocol's stdio transport:
 * one message per line on stdin and stdout, nothing else on stdout.
 * https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
 */

/** Newest first. The client's version is used when it is one of these. */
export const PROTOCOL_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

export const LATEST_PROTOCOL_VERSION = PROTOCOL_VERSIONS[0];

/** The version to answer `initialize` with. */
export function negotiate(requested: unknown): string {
  return typeof requested === 'string' &&
    (PROTOCOL_VERSIONS as readonly string[]).includes(requested)
    ? requested
    : LATEST_PROTOCOL_VERSION;
}

export const ERROR = {
  parse: -32_700,
  invalidRequest: -32_600,
  methodNotFound: -32_601,
  invalidParams: -32_602,
  internal: -32_603,
} as const;

export type Id = string | number;

export interface Request {
  readonly id: Id;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface Notification {
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export type Response =
  | { readonly jsonrpc: '2.0'; readonly id: Id; readonly result: unknown }
  | {
      readonly jsonrpc: '2.0';
      readonly id: Id | null;
      readonly error: { readonly code: number; readonly message: string };
    };

export type Incoming =
  | { readonly kind: 'request'; readonly request: Request }
  | { readonly kind: 'notification'; readonly notification: Notification }
  /** A response to us: we send no requests, so it is ignored. */
  | { readonly kind: 'response' }
  | { readonly kind: 'invalid'; readonly error: Response };

export const result = (id: Id, value: unknown): Response => ({
  jsonrpc: '2.0',
  id,
  result: value,
});

export const failure = (
  id: Id | null,
  code: number,
  message: string
): Response => ({ jsonrpc: '2.0', id, error: { code, message } });

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isId = (value: unknown): value is Id =>
  typeof value === 'string' ||
  (typeof value === 'number' && Number.isFinite(value));

/** Sorts one decoded message into a request, a notification or an error. */
export function classify(message: unknown): Incoming {
  if (!isObject(message) || message.jsonrpc !== '2.0')
    return {
      kind: 'invalid',
      error: failure(
        isObject(message) && isId(message.id) ? message.id : null,
        ERROR.invalidRequest,
        'Invalid Request'
      ),
    };
  const { id, method, params } = message;
  if (typeof method !== 'string') {
    if ('result' in message || 'error' in message) return { kind: 'response' };
    return {
      kind: 'invalid',
      error: failure(
        isId(id) ? id : null,
        ERROR.invalidRequest,
        'Invalid Request'
      ),
    };
  }
  if (params !== undefined && !isObject(params))
    return {
      kind: 'invalid',
      error: failure(
        isId(id) ? id : null,
        ERROR.invalidParams,
        'params must be an object'
      ),
    };
  if (id === undefined)
    return {
      kind: 'notification',
      notification: { method, ...(params && { params }) },
    };
  if (!isId(id))
    return {
      kind: 'invalid',
      error: failure(null, ERROR.invalidRequest, 'Invalid Request'),
    };
  return {
    kind: 'request',
    request: { id, method, ...(params && { params }) },
  };
}

/**
 * Splits a stream into lines as it arrives. Returns the complete lines and
 * keeps the rest for the next chunk.
 */
export function lineSplitter(): (chunk: string) => string[] {
  let pending = '';
  return chunk => {
    pending += chunk;
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    return lines.map(line => line.replace(/\r$/, '')).filter(Boolean);
  };
}
