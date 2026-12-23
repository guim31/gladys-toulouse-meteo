// -----------------------------------------------------------------------------
// The portal client and the record parser, on the real answers of 2026-12-23:
// two record layouts, field name variants, the placeholders of a missing
// sensor, archives left out of the catalog.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isStationDataset,
  listPlaces,
  listStations,
  parseRow,
  parseRows,
  readRows,
  stationName,
} from '../src/ods.js';
import { createFetch, fixtureJson } from './helpers/world.js';

const rowsOf = (dataset) => fixtureJson(`records/${dataset}.json`).results;

test('the catalog keeps the station datasets, never an archive', async () => {
  const { fetch, calls } = createFetch();
  const stations = await listStations(fetch);
  assert.equal(calls.length, 1);
  assert.equal(stations.length, 53);
  assert.ok(stations.every((s) => !s.id.includes('archive')));
  const montaudran = stations.find((s) => s.id === '12-station-meteo-toulouse-montaudran');
  assert.equal(montaudran.title, '12 Station météo Toulouse Montaudran');
  assert.equal(montaudran.processedAt, Date.parse('2026-12-23T13:47:33+00:00'));
  assert.equal(isStationDataset('vent-rafales'), false);
  assert.equal(isStationDataset('02-station-meteo-toulouse-marengo-archive2019'), false);
});

test('the catalog is read page by page', async () => {
  const { fetch, calls, answers } = createFetch();
  const all = answers.catalog.results;
  // A catalog twice as long, served 100 by 100.
  const doubled = [
    ...all,
    ...all.map((e) => ({ ...e, dataset_id: e.dataset_id.replace(/^(\d\d)/, '$1-bis') })),
  ];
  const paged = async (url, init) => {
    const offset = Number(new URL(url).searchParams.get('offset'));
    answers.catalog = { total_count: doubled.length, results: doubled.slice(offset, offset + 100) };
    return fetch(url, init);
  };
  const stations = await listStations(paged);
  assert.equal(stations.length, 53);
  assert.deepEqual(
    calls.map((c) => new URL(c.url).searchParams.get('offset')),
    ['0', '100'],
  );
});

test('positions and kinds come from the list of stations in place', async () => {
  const { fetch } = createFetch();
  const places = await listPlaces(fetch);
  assert.deepEqual(places.get('12-station-meteo-toulouse-montaudran'), {
    lat: 43.56336218,
    lon: 1.491330098,
    kind: 'ISS',
  });
  // Named with capitals in the list, in lower case in the catalog.
  assert.equal(places.get('63-station-meteo-toulouse-life-marechal-juin').kind, 'ISS');
  assert.equal(places.get('05-station-meteo-toulouse-life-hall-1').kind, 'TH');
});

test('a record of the usual layout, in the units published', () => {
  const reading = parseRow(rowsOf('13-station-meteo-toulouse-pech-david')[0]);
  assert.deepEqual(reading, {
    at: Date.parse('2026-12-23T14:15:00Z'),
    temperature: 9.5,
    humidity: 80,
    pressure: 1002,
    rain: 0,
    windSpeed: 5,
    gust: 18,
    windDirection: 302,
    gustDirection: 292.5,
  });
});

test('the field names of the Mondonville station are read too', () => {
  const reading = parseRow(rowsOf('20-station-meteo-mondonville-ecole')[0]);
  assert.equal(reading.at, Date.parse('2026-09-11T14:30:00Z'));
  assert.equal(reading.temperature, 25.4);
  assert.equal(reading.windSpeed, 0);
});

test('records of placeholders only are no measurement', () => {
  // -50 °C, 0 %, 900 hPa: a "LIFE" station whose sensors went quiet (its
  // wind and rain zeros with them); its last real record is a day older.
  const rows = rowsOf('63-station-meteo-toulouse-life-marechal-juin');
  assert.equal(rows[0].temperature_en_degre_c, -50);
  assert.equal(parseRow(rows[0]), null);
  const readings = parseRows(rows);
  assert.ok(readings.length > 0 && readings.length < rows.length);
  assert.ok(readings[0].at < Date.parse(rows[0].mm_dd_yy_hh_mm));
  assert.ok(readings.every((r) => r.temperature !== null && r.pressure === null));
});

test('the other layout: dated by mm_dd_yy_hh_mm, pressure and rain renamed', () => {
  const readings = parseRows(rowsOf('38-station-meteo-toulouse-parc-jardin-des-plantes'));
  assert.ok(readings.length > 0);
  assert.equal(readings[0].at, Date.parse('2026-11-26T00:00:00Z'));
  assert.equal(readings[0].temperature, 7.7);
  // 900 hPa: no pressure sensor.
  assert.equal(readings[0].pressure, null);
});

test('missing or absurd values are dropped one by one, not the whole record', () => {
  const base = rowsOf('13-station-meteo-toulouse-pech-david')[0];
  assert.equal(parseRow({ ...base, pression: 90000 }).pressure, null);
  assert.equal(parseRow({ ...base, humidite: 0 }).humidity, null);
  assert.equal(parseRow({ ...base, temperature_en_degre_c: null }).temperature, null);
  assert.equal(parseRow({ ...base, force_rafale_max: 'n/a' }).gust, null);
  assert.equal(parseRow({ ...base, temperature_en_degre_c: -50, humidite: 0 }), null);
  assert.equal(parseRow({ ...base, heure_de_paris: null, heure_utc: null }), null);
  assert.equal(parseRow(null), null);
});

test('records are sorted newest first, one per date', () => {
  const rows = rowsOf('12-station-meteo-toulouse-montaudran');
  const readings = parseRows([...rows].reverse().concat(rows.slice(0, 3)));
  assert.equal(readings.length, rows.length);
  assert.ok(readings.every((r, i) => i === 0 || readings[i - 1].at > r.at));
});

test('station names lose their number and "Station météo"', () => {
  assert.equal(stationName('12 Station météo Toulouse Montaudran'), 'Toulouse Montaudran');
  assert.equal(stationName('05 station meteo toulouse LIFE hall 1'), 'Toulouse LIFE hall 1');
  assert.equal(stationName('', '33-station-meteo-saint-jory'), 'Saint jory');
});

test('records: the date field of the layout is found, then reused', async () => {
  const { fetch, calls } = createFetch();
  const first = await readRows(fetch, '38-station-meteo-toulouse-parc-jardin-des-plantes');
  assert.equal(first.timeField, 'mm_dd_yy_hh_mm');
  assert.deepEqual(
    calls.map((c) => c.orderBy),
    ['heure_de_paris', 'mm_dd_yy_hh_mm'],
  );
  await readRows(fetch, '38-station-meteo-toulouse-parc-jardin-des-plantes', first.timeField);
  assert.equal(calls.at(-1).orderBy, 'mm_dd_yy_hh_mm');
  assert.equal(new URL(calls.at(-1).url).searchParams.get('limit'), '100');
});

test('records: an unreachable portal or an unknown dataset is an error', async () => {
  const { fetch, fail } = createFetch();
  await assert.rejects(readRows(fetch, '99-station-meteo-nowhere'), /HTTP 404/);
  fail.records = new TypeError('fetch failed');
  await assert.rejects(
    readRows(fetch, '12-station-meteo-toulouse-montaudran'),
    /data\.toulouse-metropole\.fr: fetch failed/,
  );
  fail.records = 503;
  await assert.rejects(readRows(fetch, '12-station-meteo-toulouse-montaudran'), /HTTP 503/);
});
