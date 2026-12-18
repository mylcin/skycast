import { describe, expect, it } from 'vitest';
import {
  ansi256,
  contrast,
  readable256,
  xterm256,
} from '../../../src/renderers/ansi256.ts';

const WHITE = [255, 255, 255] as const;
const BLACK = [0, 0, 0] as const;

describe('contrast', () => {
  it('measures as WCAG does, either way round', () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, BLACK)).toBeCloseTo(21, 5);
    expect(contrast(WHITE, WHITE)).toBe(1);
    // #777777 on white: the grey that just misses 4.5:1.
    expect(contrast([119, 119, 119], WHITE)).toBeCloseTo(4.48, 2);
  });
});

describe('xterm256', () => {
  it('gives the cube and the grey ramp as terminals show them', () => {
    expect(xterm256(16)).toEqual([0, 0, 0]);
    expect(xterm256(196)).toEqual([255, 0, 0]);
    expect(xterm256(25)).toEqual([0, 95, 175]);
    expect(xterm256(231)).toEqual([255, 255, 255]);
    expect(xterm256(232)).toEqual([8, 8, 8]);
    expect(xterm256(255)).toEqual([238, 238, 238]);
    for (let code = 16; code < 256; code++)
      expect(ansi256(xterm256(code)), String(code)).toBe(code);
  });
});

describe('readable256', () => {
  it('keeps the nearest colour when it reads', () => {
    expect(readable256([0, 95, 175], WHITE, 4.5)).toBe(25);
  });

  it('takes the nearest that still reads when that one is too light', () => {
    // Orange: the cube's nearest, 175,95,0, is 4.7:1 on white but 4.4:1
    // on Solarized Light.
    const solarized = [253, 246, 227] as const;
    const orange = [185, 75, 0] as const;
    expect(ansi256(orange)).toBe(130);
    const code = readable256(orange, solarized, 4.5);
    expect(code).not.toBe(130);
    expect(contrast(xterm256(code), solarized)).toBeGreaterThanOrEqual(4.5);
    // Still a red, not some grey.
    const [r, g, b] = xterm256(code);
    expect(r).toBeGreaterThan(g + 100);
    expect(r).toBeGreaterThan(b + 100);
  });
});
