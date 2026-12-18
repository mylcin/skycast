import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { closest, editDistance } from '../../../src/utils/edit-distance.ts';

/** Short words over a small alphabet share letters; any string tests the rest. */
const word = fc.oneof(
  fc.string({ unit: fc.constantFrom('a', 'b', 'c'), maxLength: 8 }),
  fc.string({ unit: 'binary', maxLength: 8 })
);

describe('editDistance', () => {
  it('counts single-character edits', () => {
    expect(editDistance('forcast', 'forecast')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'air')).toBe(3);
  });

  it('is a distance: zero only to itself, symmetric, no shortcuts', () => {
    fc.assert(
      fc.property(word, word, word, (a, b, c) => {
        expect(editDistance(a, a)).toBe(0);
        expect(editDistance(a, b) === 0).toBe(a === b);
        expect(editDistance(a, b)).toBe(editDistance(b, a));
        expect(editDistance(a, c)).toBeLessThanOrEqual(
          editDistance(a, b) + editDistance(b, c)
        );
      })
    );
  });

  it('lies between the difference in length and the longer length', () => {
    fc.assert(
      fc.property(word, word, (a, b) => {
        const distance = editDistance(a, b);
        expect(distance).toBeGreaterThanOrEqual(Math.abs(a.length - b.length));
        expect(distance).toBeLessThanOrEqual(Math.max(a.length, b.length));
      })
    );
  });

  it('counts an added tail one edit a character', () => {
    fc.assert(
      fc.property(word, word, (a, tail) => {
        expect(editDistance(a, a + tail)).toBe(tail.length);
      })
    );
  });
});

describe('closest', () => {
  it('keeps every candidate within reach, nearest first', () => {
    fc.assert(
      fc.property(
        word,
        fc.array(word),
        fc.nat(4),
        (target, candidates, max) => {
          const found = closest(target, candidates, max);
          const distances = found.map(candidate =>
            editDistance(target, candidate)
          );
          expect(distances.every(distance => distance <= max)).toBe(true);
          expect(distances).toEqual([...distances].sort((x, y) => x - y));
          expect(found).toHaveLength(
            candidates.filter(c => editDistance(target, c) <= max).length
          );
        }
      )
    );
  });
});
