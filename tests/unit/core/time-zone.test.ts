import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  canonicalZone,
  sameUtcOffset,
  timeZonePlace,
  utcOffsetMinutes,
} from '../../../src/core/time-zone.ts';

const WINTER = new Date('2026-12-16T12:00:00Z');
const SUMMER = new Date('2026-07-01T12:00:00Z');

describe('timeZonePlace', () => {
  it.each([
    ['Europe/Istanbul', 'Istanbul'],
    ['America/New_York', 'New York'],
    ['America/Argentina/Buenos_Aires', 'Buenos Aires'],
    ['America/Port-au-Prince', 'Port-au-Prince'],
    ['Asia/Kolkata', 'Kolkata'],
    // ICU's old names, which Intl may still report for the system zone.
    ['Asia/Calcutta', 'Kolkata'],
    ['Asia/Saigon', 'Ho Chi Minh City'],
    ['Europe/Kiev', 'Kyiv'],
    [' Europe/Paris ', 'Paris'],
    ['europe/istanbul', 'Istanbul'],
    // Aliases, by the zone Intl knows them as.
    ['US/Eastern', 'New York'],
    ['Australia/NSW', 'Sydney'],
  ])('%s is named after %s', (zone, place) => {
    expect(timeZonePlace(zone)).toBe(place);
  });

  it.each([
    'UTC',
    'GMT',
    'Etc/GMT-3',
    'Etc/UTC',
    'Antarctica/Troll',
    'Europe/Nowhere',
    'Europe/',
    '',
    'Europe/../etc',
  ])('%j names no place', zone => {
    expect(timeZonePlace(zone)).toBeNull();
  });

  it('never throws and gives a name without slashes or underscores', () => {
    fc.assert(
      fc.property(fc.string(), zone => {
        const place = timeZonePlace(zone);
        expect(place === null || !/[/_]/.test(place)).toBe(true);
      })
    );
  });
});

describe('canonicalZone', () => {
  it('gives the name Intl knows, or null', () => {
    expect(canonicalZone('Europe/Istanbul')).toBe('Europe/Istanbul');
    expect(canonicalZone('US/Eastern')).toBe('America/New_York');
    expect(canonicalZone('Europe/../etc')).toBeNull();
    expect(canonicalZone('')).toBeNull();
  });
});

describe('utcOffsetMinutes', () => {
  it('reads the offset at the moment, summer time included', () => {
    expect(utcOffsetMinutes('Europe/Istanbul', WINTER)).toBe(180);
    expect(utcOffsetMinutes('Asia/Kolkata', WINTER)).toBe(330);
    expect(utcOffsetMinutes('America/St_Johns', WINTER)).toBe(-210);
    expect(utcOffsetMinutes('Europe/London', WINTER)).toBe(0);
    expect(utcOffsetMinutes('Europe/London', SUMMER)).toBe(60);
    expect(utcOffsetMinutes('UTC', WINTER)).toBe(0);
  });

  it('is null for a zone Intl doesn’t know', () => {
    expect(utcOffsetMinutes('Europe/Nowhere', WINTER)).toBeNull();
    expect(utcOffsetMinutes('', WINTER)).toBeNull();
  });
});

describe('sameUtcOffset', () => {
  it('compares the clocks, not the names', () => {
    expect(sameUtcOffset('Asia/Calcutta', 'Asia/Kolkata', WINTER)).toBe(true);
    expect(sameUtcOffset('Europe/Paris', 'Europe/Berlin', WINTER)).toBe(true);
    expect(sameUtcOffset('Europe/Paris', 'America/Chicago', WINTER)).toBe(
      false
    );
    // Lisbon and London agree all year; Istanbul and Moscow too, now.
    expect(sameUtcOffset('Europe/Lisbon', 'Europe/London', SUMMER)).toBe(true);
    expect(sameUtcOffset('Europe/Istanbul', 'Europe/Moscow', WINTER)).toBe(
      true
    );
  });

  it('is false when either zone is unknown', () => {
    expect(sameUtcOffset('Europe/Nowhere', 'Europe/Nowhere', WINTER)).toBe(
      false
    );
    expect(sameUtcOffset('UTC', 'Nope', WINTER)).toBe(false);
  });
});
