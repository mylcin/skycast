/**
 * Sun times that Open-Meteo doesn't send: dawn, dusk, solar noon and the
 * golden hour. Accurate to about a minute, which is what a status line or
 * a picture needs; sunrise and sunset themselves come from the forecast.
 *
 * The formulas are ported from SunCalc (https://github.com/mourner/suncalc),
 * which is based on the Astronomy Answers articles about the position of
 * the sun (https://www.aa.quae.nl/en/reken/zonpositie.html).
 *
 * Copyright (c) 2014, Vladimir Agafonkin
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are
 * met:
 *
 *    1. Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *
 *    2. Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS
 * IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
 * THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
 * PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
 * CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
 * EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
 * PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
 * PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
 * LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
 * NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import type { Coordinates, LocalDate } from './models.ts';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2_440_588;
const J2000 = 2_451_545;
/** Obliquity of the Earth's axis. */
const OBLIQUITY = RAD * 23.4397;
const J0 = 0.0009;

const toDays = (ms: number): number => ms / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j: number): number => (j + 0.5 - J1970) * DAY_MS;

const declination = (longitude: number): number =>
  Math.asin(Math.sin(OBLIQUITY) * Math.sin(longitude));
const meanAnomaly = (days: number): number =>
  RAD * (357.5291 + 0.98560028 * days);
function eclipticLongitude(anomaly: number): number {
  const centre =
    RAD *
    (1.9148 * Math.sin(anomaly) +
      0.02 * Math.sin(2 * anomaly) +
      0.0003 * Math.sin(3 * anomaly));
  const perihelion = RAD * 102.9372;
  return anomaly + centre + perihelion + Math.PI;
}
const approxTransit = (hourAngle: number, lw: number, cycle: number): number =>
  J0 + (hourAngle + lw) / (2 * Math.PI) + cycle;
const solarTransit = (ds: number, anomaly: number, longitude: number): number =>
  J2000 + ds + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * longitude);

/** UTC instants in milliseconds; null when the sun never gets that high or low. */
export interface SunTimes {
  readonly solarNoon: number;
  /** Civil dawn and dusk: the sun 6° below the horizon. */
  readonly dawn: number | null;
  readonly dusk: number | null;
  readonly sunrise: number | null;
  readonly sunset: number | null;
  /** The golden hour: the sun lower than 6° above the horizon. */
  readonly goldenHourEnd: number | null;
  readonly goldenHour: number | null;
}

/** Sun times for the day around `at` (a UTC instant in ms). */
export function sunTimes(at: number, place: Coordinates): SunTimes {
  const lw = RAD * -place.longitude;
  const phi = RAD * place.latitude;
  const days = toDays(at);
  const cycle = Math.round(days - J0 - lw / (2 * Math.PI));
  const ds = approxTransit(0, lw, cycle);
  const anomaly = meanAnomaly(ds);
  const longitude = eclipticLongitude(anomaly);
  const dec = declination(longitude);
  const noon = solarTransit(ds, anomaly, longitude);

  /** Morning and evening instants when the sun is at `degrees`. */
  const pair = (degrees: number): [number | null, number | null] => {
    const cosine =
      (Math.sin(degrees * RAD) - Math.sin(phi) * Math.sin(dec)) /
      (Math.cos(phi) * Math.cos(dec));
    if (cosine < -1 || cosine > 1) return [null, null];
    const set = solarTransit(
      approxTransit(Math.acos(cosine), lw, cycle),
      anomaly,
      longitude
    );
    return [fromJulian(noon - (set - noon)), fromJulian(set)];
  };

  const [sunrise, sunset] = pair(-0.833);
  const [dawn, dusk] = pair(-6);
  const [goldenHourEnd, goldenHour] = pair(6);
  return {
    solarNoon: fromJulian(noon),
    dawn,
    dusk,
    sunrise,
    sunset,
    goldenHourEnd,
    goldenHour,
  };
}

/**
 * Sun times on a local date, given the place's UTC offset: computed for
 * local noon, so the answer belongs to that calendar day.
 */
export function sunTimesOn(
  date: LocalDate,
  place: Coordinates,
  utcOffsetSeconds: number
): SunTimes {
  return sunTimes(
    Date.parse(`${date}T12:00:00Z`) - utcOffsetSeconds * 1000,
    place
  );
}

/** "HH:mm" at the place for a UTC instant. */
export function localClock(ms: number, utcOffsetSeconds: number): string {
  return new Date(ms + utcOffsetSeconds * 1000).toISOString().slice(11, 16);
}

/** Where a body is in the sky, in degrees. */
export interface SkyPosition {
  /** Above the horizon; negative below it. */
  readonly elevation: number;
  /** Compass bearing: 0 north, 90 east, 180 south, 270 west. */
  readonly azimuth: number;
}

const siderealTime = (days: number, lw: number): number =>
  RAD * (280.16 + 360.9856235 * days) - lw;
const rightAscension = (l: number, b: number): number =>
  Math.atan2(
    Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
    Math.cos(l)
  );
const declinationOf = (l: number, b: number): number =>
  Math.asin(
    Math.sin(b) * Math.cos(OBLIQUITY) +
      Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)
  );

/** Elevation and bearing for a body at right ascension `ra`, declination `dec`. */
function horizontal(
  days: number,
  place: Coordinates,
  ra: number,
  dec: number
): SkyPosition {
  const phi = RAD * place.latitude;
  const hourAngle = siderealTime(days, RAD * -place.longitude) - ra;
  const altitude = Math.asin(
    Math.sin(phi) * Math.sin(dec) +
      Math.cos(phi) * Math.cos(dec) * Math.cos(hourAngle)
  );
  // SunCalc measures azimuth from the south, westwards.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)
  );
  return {
    elevation: altitude / RAD,
    azimuth: (((fromSouth / RAD + 180) % 360) + 360) % 360,
  };
}

/** The sun's position at `at` (a UTC instant in ms). */
export function sunPosition(at: number, place: Coordinates): SkyPosition {
  const days = toDays(at);
  const longitude = eclipticLongitude(meanAnomaly(days));
  return horizontal(
    days,
    place,
    rightAscension(longitude, 0),
    declination(longitude)
  );
}

/** The moon's position at `at`, to about a degree: plenty for a picture. */
export function moonPosition(at: number, place: Coordinates): SkyPosition {
  const days = toDays(at);
  const longitude = RAD * (218.316 + 13.176396 * days);
  const anomaly = RAD * (134.963 + 13.064993 * days);
  const distance = RAD * (93.272 + 13.22935 * days);
  const l = longitude + RAD * 6.289 * Math.sin(anomaly);
  const b = RAD * 5.128 * Math.sin(distance);
  return horizontal(days, place, rightAscension(l, b), declinationOf(l, b));
}
