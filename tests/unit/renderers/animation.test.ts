import { describe, expect, it } from 'vitest';
import {
  animatePicture,
  drawFrame,
  isFlash,
} from '../../../src/renderers/animation.ts';
import {
  ART_WIDTH,
  PICTURE_NAMES,
  rawPicture,
} from '../../../src/renderers/ascii-art.ts';
import { createPaint } from '../../../src/renderers/paint.ts';

const FRAMES = Array.from({ length: 25 }, (_, frame) => frame);

describe('animation frames', () => {
  it('keeps every frame of every picture 13 × 5, mask and all', () => {
    for (const name of PICTURE_NAMES) {
      for (const frame of FRAMES) {
        const { lines, mask } = animatePicture(name, { frame, seed: 7 });
        expect(lines).toHaveLength(5);
        expect(mask).toHaveLength(5);
        for (const [i, line] of lines.entries()) {
          expect(line).toHaveLength(ART_WIDTH);
          expect(mask[i]).toHaveLength(ART_WIDTH);
          // A character without a role, or a role without a character, would
          // draw uncoloured or colour nothing.
          for (let c = 0; c < ART_WIDTH; c++)
            expect(line[c] === ' ').toBe(mask[i]?.[c] === ' ');
        }
      }
    }
  });

  it('is deterministic', () => {
    for (const name of PICTURE_NAMES)
      expect(animatePicture(name, { frame: 9, seed: 3 })).toEqual(
        animatePicture(name, { frame: 9, seed: 3 })
      );
  });

  it('moves rain down a row each frame, with the picture’s lean', () => {
    const [a, b] = [0, 1].map(frame => animatePicture('rain', { frame }).lines);
    // What row 3 showed is a row lower, a column left, a frame later.
    expect(b?.[4]).toBe(`${a?.[3]?.slice(1) ?? ''} `);
    expect(a?.[3]).not.toBe(b?.[3]);
    // The cloud stays.
    expect(a?.slice(0, 3)).toEqual(rawPicture('rain').lines.slice(0, 3));
  });

  it('keeps lightning where it is while the rain falls', () => {
    for (const frame of FRAMES) {
      const { lines, mask } = animatePicture('thunder', { frame });
      const bolt = (row: number) =>
        (mask[row] ?? '')
          .split('')
          .flatMap((role, c) => (role === 'l' ? [lines[row]?.[c]] : []));
      expect(bolt(3).join('')).toBe('/_');
      expect(bolt(4).join('')).toBe('/');
    }
  });

  it('flashes storms twice in a cycle', () => {
    const lit = FRAMES.filter(frame => isFlash(frame));
    expect(lit).toEqual([5, 7, 20, 22]);
    const { mask } = animatePicture('thunder', { frame: 5 });
    expect(mask[0]).toBe('     llll    ');
    expect(animatePicture('thunder', { frame: 6 }).mask[0]).toBe(
      '     cccc    '
    );
  });

  it('drifts fog and clouds, twinkles stars and leaves the unknown alone', () => {
    expect(animatePicture('fog', { frame: 3 }).lines[1]).toBe('_ - _ - _ -  ');
    expect(animatePicture('fog', { frame: 3 }).lines[2]).toBe('   _ - _ - _ ');
    expect(animatePicture('cloudy', { frame: 8 }).lines[4]).toBe(
      ' (___.__)__) '
    );
    const stars = new Set(
      FRAMES.map(frame => animatePicture('moon', { frame }).lines[1]?.[11])
    );
    expect(stars.size).toBeGreaterThan(1);
    for (const frame of FRAMES)
      expect(animatePicture('unknown', { frame })).toEqual(
        rawPicture('unknown')
      );
  });

  it('draws frames with colour', () => {
    const plain = drawFrame('snow', { frame: 1 }, createPaint(0));
    expect(plain).toEqual(animatePicture('snow', { frame: 1 }).lines);
    expect(drawFrame('snow', { frame: 1 }, createPaint(3)).join('')).toContain(
      '\u001b[38;2;210;235;255m'
    );
  });

  it.each(['rain', 'thunder', 'snow', 'fog', 'partlyNight'] as const)(
    'frames · %s',
    name => {
      expect(
        [0, 1, 5, 8]
          .map(frame => animatePicture(name, { frame }).lines.join('\n'))
          .join('\n\n')
      ).toMatchSnapshot();
    }
  );
});
