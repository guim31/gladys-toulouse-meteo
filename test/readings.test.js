// -----------------------------------------------------------------------------
// What a station shows, from its real records of 2026-12-23: the last
// measurement, the rain of the day in Toulouse, the fault after two hours
// without a record, and the events behind the scene triggers.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRows } from '../src/ods.js';
import {
  FAULT_MINUTES,
  dayStart,
  distanceKm,
  eventsSince,
  summarize,
  temperatureSeries,
} from '../src/readings.js';
import { FIXTURE_TIME, HOUR, MINUTE, fixtureJson } from './helpers/world.js';

const readingsOf = (dataset) => parseRows(fixtureJson(`records/${dataset}.json`).results);

test('the last measurement of Marengo, and its rain since midnight in Toulouse', () => {
  const summary = summarize(readingsOf('02-station-meteo-toulouse-marengo'), FIXTURE_TIME);
  assert.deepEqual(summary, {
    at: Date.parse('2026-12-23T14:15:00Z'),
    ageMinutes: 4,
    fault: false,
    temperature: 10.1,
    humidity: 78,
    pressure: 1010,
    windSpeed: 0,
    gust: 11,
    // No mean wind: the direction of the gust.
    windDirection: 248,
    rainRate: 0,
    raining: 0,
    // Six tips of 0.2 mm after 00:00 in Toulouse (23:00 UTC); the one of
    // 23:15 UTC counts, the ones before midnight do not.
    rainToday: 1.2,
  });
});

test('a rainy quarter of an hour: rate in mm/h, raining', () => {
  const readings = readingsOf('02-station-meteo-toulouse-marengo');
  readings[0] = { ...readings[0], rain: 0.6 };
  const summary = summarize(readings, FIXTURE_TIME);
  assert.equal(summary.rainRate, 2.4);
  assert.equal(summary.raining, 1);
  assert.equal(summary.rainToday, 1.8);
});

test('a frozen station turns faulty after two hours, its rain of the day is not reset', () => {
  const readings = readingsOf('12-station-meteo-toulouse-montaudran');
  const last = readings[0].at;
  assert.equal(summarize(readings, last + FAULT_MINUTES * MINUTE).fault, false);
  const late = summarize(readings, last + (FAULT_MINUTES + 1) * MINUTE);
  assert.equal(late.fault, true);
  assert.equal(late.ageMinutes, 121);
  assert.equal(late.temperature, 10.7);
  // The next day: its last record is from the day before, no rain of the day
  // known for a faulty station; 0 just after midnight for a live one.
  assert.equal(summarize(readings, FIXTURE_TIME + 12 * HOUR).rainToday, null);
  const justAfterMidnight = summarize(readings, Date.parse('2026-12-23T23:05:00Z'));
  assert.equal(justAfterMidnight.rainToday, null);
  const live = [{ ...readings[0], at: Date.parse('2026-12-23T22:45:00Z') }];
  assert.equal(summarize(live, Date.parse('2026-12-23T23:05:00Z')).rainToday, 0);
  assert.equal(summarize([], FIXTURE_TIME), null);
});

test('the day starts at midnight in Toulouse, time changes included', () => {
  assert.equal(dayStart(FIXTURE_TIME), Date.parse('2026-12-22T23:00:00Z'));
  assert.equal(dayStart(Date.parse('2026-07-01T21:59:00Z')), Date.parse('2026-06-30T22:00:00Z'));
  assert.equal(dayStart(Date.parse('2026-07-01T22:00:00Z')), Date.parse('2026-07-01T22:00:00Z'));
  // 29 March 2026 (to summer time) and 25 October 2026 (to winter time).
  assert.equal(dayStart(Date.parse('2026-03-29T20:00:00Z')), Date.parse('2026-03-28T23:00:00Z'));
  assert.equal(dayStart(Date.parse('2026-10-25T20:00:00Z')), Date.parse('2026-10-24T22:00:00Z'));
});

const reading = (minutes, values = {}) => ({
  at: FIXTURE_TIME + minutes * MINUTE,
  temperature: 10,
  humidity: 80,
  pressure: 1010,
  rain: 0,
  windSpeed: 0,
  gust: 0,
  windDirection: null,
  gustDirection: null,
  ...values,
});

test('rain starts after an hour without a drop, once', () => {
  const dry = [-60, -45, -30, -15, 0].map((m) => reading(m));
  const wet = [reading(15, { rain: 0.2 }), reading(30, { rain: 0.4 }), ...dry].sort(
    (a, b) => b.at - a.at,
  );
  const events = eventsSince(wet, FIXTURE_TIME);
  assert.deepEqual(
    events.map((e) => [e.key, e.reading.at]),
    [['rain_started', FIXTURE_TIME + 15 * MINUTE]],
  );
  // A drop within the hour before: it was already raining.
  const showers = [reading(15, { rain: 0.2 }), reading(-30, { rain: 0.2 }), ...dry.slice(2, 4)];
  assert.deepEqual(eventsSince(showers, FIXTURE_TIME), []);
});

test('a gust crosses each threshold once, unless the hour before reached it', () => {
  const calm = [-45, -30, -15, 0].map((m) => reading(m, { gust: 20 }));
  const storm = [
    reading(15, { gust: 65, gustDirection: 270 }),
    reading(30, { gust: 85 }),
    reading(45, { gust: 62 }),
    ...calm,
  ].sort((a, b) => b.at - a.at);
  const events = eventsSince(storm, FIXTURE_TIME);
  assert.deepEqual(
    events.map((e) => [e.key, e.threshold, e.reading.gust]),
    [
      ['gust_above', 40, 65],
      ['gust_above', 60, 65],
      ['gust_above', 80, 85],
    ],
  );
  // Only the records newer than `since` count.
  assert.deepEqual(eventsSince(storm, FIXTURE_TIME + 45 * MINUTE), []);
});

test('a backlog after a gap fires nothing, and rain after a hole does not "start"', () => {
  const backlog = [reading(-90, { rain: 0.2, gust: 70 }), reading(-150), reading(-165)].sort(
    (a, b) => b.at - a.at,
  );
  // Arrived now, 90 minutes late: too old to act on.
  assert.deepEqual(eventsSince(backlog, FIXTURE_TIME - 150 * MINUTE, FIXTURE_TIME), []);
  // Fresh, but nothing known of the hour before: no "start" claimed.
  const afterHole = [reading(0, { rain: 0.2 }), reading(-120)];
  assert.deepEqual(eventsSince(afterHole, FIXTURE_TIME - 120 * MINUTE, FIXTURE_TIME), []);
});

test('the temperatures of the last 24 hours, oldest first', () => {
  const series = temperatureSeries(
    readingsOf('12-station-meteo-toulouse-montaudran'),
    FIXTURE_TIME,
  );
  assert.ok(series.length > 80 && series.length <= 97);
  assert.ok(series.every((p, i) => i === 0 || series[i - 1].at < p.at));
  assert.equal(series.at(-1).value, 10.7);
});

test('distances in km', () => {
  const capitole = { lat: 43.6045, lon: 1.4442 };
  const montaudran = { lat: 43.56336218, lon: 1.491330098 };
  assert.ok(Math.abs(distanceKm(capitole, montaudran) - 5.9) < 0.1);
  assert.equal(distanceKm(capitole, capitole), 0);
});
