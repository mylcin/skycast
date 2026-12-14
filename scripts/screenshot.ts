/**
 * Renders README screenshots from the real CLI: runs commands against the
 * fixture server in truecolor and turns the ANSI output into SVG.
 *
 *   node scripts/screenshot.ts
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../src/cli/run.ts';
import type { SimulatedCondition } from '../src/core/simulate.ts';
import { startFixtureServer } from './fixture-server.ts';

const COLUMNS = 84;
const CHAR = 8.4;
const LINE = 20;
const PAD = 22;
const BAR = 30;

const THEME = {
  background: '#1e1e2e',
  foreground: '#cdd6f4',
  prompt: '#a6adc8',
  basic: {
    31: '#f38ba8',
    32: '#a6e3a1',
    33: '#f9e2af',
    34: '#89b4fa',
    35: '#cba6f7',
    36: '#89dceb',
    90: '#7f849c',
  } as Record<number, string>,
};

interface Style {
  color?: string;
  background?: string;
  bold?: boolean;
  dim?: boolean;
}

/** The sky's pixels: the top half of a cell in its colour, the bottom in its background. */
const HALF_BLOCK = '▀';

const ESC = '\u001b';
const SGR_SPLIT = new RegExp(`(${ESC}\\[[\\d;]*m)`);
const SGR = new RegExp(`^${ESC}\\[([\\d;]*)m$`);

/** Splits a line into styled runs, following the SGR codes ansis emits. */
function parse(line: string): { text: string; style: Style }[] {
  const runs: { text: string; style: Style }[] = [];
  let style: Style = {};
  for (const part of line.split(SGR_SPLIT)) {
    const sgr = SGR.exec(part);
    if (!sgr) {
      if (part) runs.push({ text: part, style: { ...style } });
      continue;
    }
    const codes = (sgr[1] ?? '0').split(';').map(Number);
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i] ?? 0;
      if (code === 0) style = {};
      else if (code === 1) style.bold = true;
      else if (code === 2) style.dim = true;
      else if (code === 22) style = { ...style, bold: false, dim: false };
      else if (code === 39) delete style.color;
      else if (code === 49) delete style.background;
      else if ((code === 38 || code === 48) && codes[i + 1] === 2) {
        const [r, g, b] = codes.slice(i + 2, i + 5);
        style[code === 38 ? 'color' : 'background'] = `rgb(${r},${g},${b})`;
        i += 4;
      } else if (THEME.basic[code]) style.color = THEME.basic[code];
    }
  }
  return runs;
}

const escape = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** One SVG "terminal window" with a prompt line and the output. */
function toSvg(command: string, output: string): string {
  const lines = output.replace(/\n$/, '').split('\n');
  const height = BAR + PAD * 2 + LINE * (lines.length + 2);
  const width = PAD * 2 + CHAR * COLUMNS;
  /**
   * Cells with a background as rectangles, half a line each, so the sky
   * tiles without the gaps a font's block characters leave. Neighbours of
   * one colour share a rectangle.
   */
  const blocks = (
    row: number,
    runs: { text: string; style: Style }[]
  ): string => {
    const halves: [string | undefined, string | undefined][] = [];
    for (const { text: chunk, style } of runs)
      for (const char of chunk)
        halves.push(
          char === HALF_BLOCK && style.background
            ? [style.color, style.background]
            : [style.background, style.background]
        );
    const top = BAR + PAD + LINE * row;
    const rects: string[] = [];
    for (const half of [0, 1] as const) {
      for (let col = 0; col < halves.length;) {
        const fill = halves[col]?.[half];
        let end = col + 1;
        while (end < halves.length && halves[end]?.[half] === fill) end++;
        if (fill)
          rects.push(
            `<rect x="${(PAD + col * CHAR).toFixed(1)}" y="${top + (half * LINE) / 2}" width="${((end - col) * CHAR).toFixed(1)}" height="${LINE / 2}" fill="${fill}"/>`
          );
        col = end;
      }
    }
    return rects.join('');
  };
  const text = (
    row: number,
    runs: { text: string; style: Style }[]
  ): string => {
    let col = 0;
    const spans = runs.flatMap(({ text: chunk, style }) => {
      const chars = Array.from(chunk);
      // One x per visible character keeps columns aligned whatever font
      // renders it; spaces are left out, since SVG would collapse them,
      // and so are the sky's half blocks, drawn as rectangles.
      const visible = chars
        .map((char, i) => ({ char, x: PAD + (col + i) * CHAR }))
        .filter(
          ({ char }) =>
            char !== ' ' && !(char === HALF_BLOCK && style.background)
        );
      col += chars.length;
      if (visible.length === 0) return [];
      const attrs = [
        `x="${visible.map(({ x }) => x.toFixed(1)).join(' ')}"`,
        style.color ? `fill="${style.color}"` : '',
        style.bold ? 'font-weight="700"' : '',
        style.dim ? 'fill-opacity="0.55"' : '',
      ].filter(Boolean);
      const content = escape(visible.map(({ char }) => char).join(''));
      return [`<tspan ${attrs.join(' ')}>${content}</tspan>`];
    });
    return `<text y="${BAR + PAD + LINE * row + 14}">${spans.join('')}</text>`;
  };
  const parsed = lines.map(parse);
  const rows = [
    text(0, [
      { text: '$ ', style: { color: THEME.prompt } },
      { text: command, style: { bold: true } },
    ]),
    ...parsed.map((runs, i) => text(i + 2, runs)),
  ];
  const sky = parsed.map((runs, i) => blocks(i + 2, runs)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(command)}">
<rect width="100%" height="100%" rx="10" fill="${THEME.background}"/>
<circle cx="${PAD}" cy="${BAR / 2 + 4}" r="5.5" fill="#f38ba8"/><circle cx="${PAD + 18}" cy="${BAR / 2 + 4}" r="5.5" fill="#f9e2af"/><circle cx="${PAD + 36}" cy="${BAR / 2 + 4}" r="5.5" fill="#a6e3a1"/>
${sky ? `<g shape-rendering="crispEdges">${sky}</g>\n` : ''}<g font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace" font-size="14" fill="${THEME.foreground}" xml:space="preserve">
${rows.join('\n')}
</g>
</svg>
`;
}

interface Shot {
  readonly name: string;
  readonly args: readonly string[];
  /** The moment shown; a fixed clock keeps the pictures identical between runs. */
  readonly at: Date;
  /** Istanbul's sky at that moment, as `--simulate` would show it. */
  readonly condition?: SimulatedCondition;
}

// The tables keep the fixture's own night. The two `now` shots show the sky
// at its best instead: the saved fixture is an overcast night, a grey blur
// that says little about what skycast draws.
const NIGHT = new Date('2026-09-26T21:30:00Z');
const shots: Shot[] = [
  {
    name: 'now',
    args: ['now', 'Istanbul'],
    at: new Date('2026-09-27T15:30:00Z'), // 18:30, the sun going down
    condition: 'partly-cloudy',
  },
  { name: 'forecast', args: ['forecast', 'Istanbul'], at: NIGHT },
  {
    name: 'hourly',
    args: ['hourly', 'Istanbul', '--hours', '24', '--compact'],
    at: NIGHT,
  },
  {
    name: 'compare',
    args: ['compare', 'Istanbul', 'Paris, France', 'New York'],
    at: NIGHT,
  },
  {
    name: 'now-tr',
    args: ['now', 'İstanbul', '--lang', 'tr'],
    at: new Date('2026-09-27T18:30:00Z'), // 21:30, a full moon
    condition: 'clear',
  },
];

async function capture({ args, at, condition }: Shot): Promise<string> {
  const server = await startFixtureServer(0, () => at, {
    daylight: true,
    condition,
  });
  const home = mkdtempSync(join(tmpdir(), 'skycast-shots-'));
  let stdout = '';
  const stream = {
    write: (text: string) => ((stdout += text), true),
    isTTY: true,
    columns: COLUMNS,
    getColorDepth: () => 24,
  };
  try {
    await run(
      args,
      {
        stdout: stream,
        stderr: { write: () => true, isTTY: false },
        stdin: { isTTY: false },
        env: {
          LANG: 'en_US.UTF-8',
          TZ: 'Europe/Istanbul',
          COLUMNS: String(COLUMNS),
          SKYCAST_FORECAST_URL: server.forecastUrl,
          SKYCAST_GEOCODING_URL: server.geocodingUrl,
          SKYCAST_AIR_QUALITY_URL: server.airQualityUrl,
          SKYCAST_CONFIG_DIR: join(home, 'config'),
          SKYCAST_CACHE_DIR: join(home, 'cache'),
        },
        platform: 'darwin',
      },
      { now: () => at }
    );
  } finally {
    await server.close();
  }
  return stdout;
}

mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
for (const shot of shots) {
  const command = `skycast ${shot.args.map(a => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;
  writeFileSync(
    new URL(`../docs/${shot.name}.svg`, import.meta.url),
    toSvg(command, await capture(shot))
  );
  process.stdout.write(`docs/${shot.name}.svg\n`);
}
