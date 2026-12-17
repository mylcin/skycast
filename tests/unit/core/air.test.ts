import { describe, expect, it } from 'vitest';
import {
  europeanAqiLevel,
  hasPollen,
  pollenLevel,
  pollenOn,
  usAqiLevel,
} from '../../../src/core/air.ts';
import type {
  AirDay,
  AirReport,
  PollenKind,
} from '../../../src/core/models.ts';

const day = (pollen: Partial<Record<PollenKind, number | null>>): AirDay => ({
  date: '2026-04-10',
  europeanAqiMax: null,
  usAqiMax: null,
  europeanAqiMaxTime: null,
  usAqiMaxTime: null,
  pollen: {
    alder: null,
    birch: null,
    grass: null,
    mugwort: null,
    olive: null,
    ragweed: null,
    ...pollen,
  },
});

describe('air-quality bands', () => {
  it('reads the European index with inclusive upper bounds', () => {
    expect(europeanAqiLevel(0)).toBe('good');
    expect(europeanAqiLevel(20)).toBe('good');
    expect(europeanAqiLevel(20.5)).toBe('fair');
    expect(europeanAqiLevel(52)).toBe('moderate');
    expect(europeanAqiLevel(79)).toBe('poor');
    expect(europeanAqiLevel(100)).toBe('very-poor');
    expect(europeanAqiLevel(122)).toBe('extremely-poor');
  });

  it('reads the US index as the EPA does', () => {
    expect(usAqiLevel(50)).toBe('good');
    expect(usAqiLevel(51)).toBe('moderate');
    expect(usAqiLevel(119)).toBe('sensitive');
    expect(usAqiLevel(155)).toBe('unhealthy');
    expect(usAqiLevel(300)).toBe('very-unhealthy');
    expect(usAqiLevel(301)).toBe('hazardous');
  });
});

describe('pollen classes', () => {
  it('uses each kind’s own thresholds', () => {
    expect(pollenLevel('grass', 0.5)).toBe('none');
    expect(pollenLevel('grass', 1)).toBe('low');
    expect(pollenLevel('grass', 19.9)).toBe('low');
    expect(pollenLevel('grass', 20)).toBe('moderate');
    expect(pollenLevel('grass', 150)).toBe('very-high');
    expect(pollenLevel('birch', 70)).toBe('high');
    expect(pollenLevel('birch', 299)).toBe('high');
    expect(pollenLevel('alder', 250)).toBe('very-high');
    expect(pollenLevel('mugwort', 15)).toBe('high');
    expect(pollenLevel('ragweed', 11)).toBe('high');
  });

  it('has no very high class for olive', () => {
    expect(pollenLevel('olive', 50)).toBe('low');
    expect(pollenLevel('olive', 51)).toBe('moderate');
    expect(pollenLevel('olive', 5000)).toBe('high');
  });

  it('lists the pollen in the air, worst first', () => {
    expect(pollenOn(day({ grass: 25, birch: 80, olive: 0.2 }))).toEqual([
      { kind: 'birch', grains: 80, level: 'high' },
      { kind: 'grass', grains: 25, level: 'moderate' },
    ]);
    // Same class: more grains first.
    expect(pollenOn(day({ grass: 22, birch: 12 })).map(r => r.kind)).toEqual([
      'grass',
      'birch',
    ]);
    expect(pollenOn(day({}))).toEqual([]);
  });

  it('knows when a place has no pollen forecast', () => {
    const report = (pollen: Partial<Record<PollenKind, number | null>>) =>
      ({ daily: [day(pollen)] }) as unknown as AirReport;
    expect(hasPollen(report({}))).toBe(false);
    expect(hasPollen(report({ grass: 0 }))).toBe(true);
  });
});
