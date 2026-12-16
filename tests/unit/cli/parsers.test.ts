import { InvalidArgumentError } from '@commander-js/extra-typings';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { integer, latitude, longitude } from '../../../src/cli/parsers.ts';
import { getMessages } from '../../../src/i18n/index.ts';

const t = getMessages('en');

/** The ways people write a number: 41, 41.0100, 4.1e1, +41, with spaces. */
const written = (value: number) =>
  fc
    .tuple(
      fc.oneof(
        fc.constant(String(value)),
        fc.nat(6).map(digits => value.toFixed(digits)),
        fc.nat(6).map(digits => value.toExponential(digits))
      ),
      fc.boolean(),
      fc.constantFrom('', ' ', '\t')
    )
    .map(([text, plus, space]) =>
      plus && !text.startsWith('-')
        ? `${space}+${text}${space}`
        : `${space}${text}${space}`
    );

/** The edges of the globe, a hair either side of them, and any number. */
const number = fc
  .oneof(
    fc
      .tuple(
        fc.constantFrom(-180, -90, 90, 180),
        fc.constantFrom(0, 1e-9, -1e-9)
      )
      .map(([edge, hair]) => edge + hair),
    fc.double({ min: -200, max: 200, noNaN: true }),
    fc.double({ noNaN: true, noDefaultInfinity: true })
  )
  .chain(value => written(value));

describe('latitude and longitude', () => {
  it('read any number written on the globe, and refuse any off it', () => {
    for (const [parse, limit] of [
      [latitude(t), 90],
      [longitude(t), 180],
    ] as const) {
      fc.assert(
        fc.property(number, text => {
          if (Math.abs(Number(text)) <= limit) {
            expect(parse(text)).toBe(Number(text));
          } else {
            expect(() => parse(text)).toThrow(InvalidArgumentError);
          }
        })
      );
    }
  });

  it('refuse hex, binary and octal, which Number() would read', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('0x', '0X', '0b', '0B', '0o', '0O'),
        fc.string({ unit: fc.constantFrom('0', '1'), minLength: 1 }),
        (prefix, digits) => {
          expect(() => latitude(t)(prefix + digits)).toThrow(
            InvalidArgumentError
          );
          expect(() => longitude(t)(prefix + digits)).toThrow(
            InvalidArgumentError
          );
        }
      )
    );
  });
});

describe('integer', () => {
  it('takes whole numbers within its bounds and nothing else', () => {
    const bounds = fc
      .tuple(fc.nat(1000), fc.nat(1000))
      .map(([a, b]): [number, number] => (a <= b ? [a, b] : [b, a]));
    fc.assert(
      fc.property(
        bounds.chain(([min, max]) =>
          fc.tuple(
            fc.constant([min, max] as const),
            // The bounds and their neighbours, and anything near.
            fc.oneof(
              fc.constantFrom(min - 1, min, max, max + 1),
              fc.integer({ min: -10, max: 1010 })
            )
          )
        ),
        ([[min, max], value]) => {
          const parse = integer(t, min, max);
          if (value >= min && value <= max) {
            expect(parse(String(value))).toBe(value);
          } else {
            expect(() => parse(String(value))).toThrow(InvalidArgumentError);
          }
        }
      )
    );
  });
});
