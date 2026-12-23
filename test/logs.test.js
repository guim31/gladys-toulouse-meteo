// -----------------------------------------------------------------------------
// What the integration writes to `docker logs`: at info, only the lifecycle
// (the start, the portal lost and back, a station silent and back), never one
// line per reading; a failure that repeats at every cycle is logged once,
// plus one line when it is over.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, addRecord, captureLogs, create, createWorld, cycle } from './helpers/world.js';

const strip = (line) => line.text.replace(/^\[[^\]]+\] /, '');
const MONTAUDRAN = '12-station-meteo-toulouse-montaudran';

test('the start is one info line', async (t) => {
  const lines = captureLogs(t, 'info');
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.deepEqual(lines.map(strip), ['[INFO] [toulouse-meteo] Started: 0 station(s) added']);
});

test('a normal reading cycle writes nothing at info, one line at debug', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Montaudran');
  const lines = captureLogs(t, 'info');
  for (let i = 0; i < 5; i += 1) {
    addRecord(world, MONTAUDRAN, { temperature_en_degre_c: 10 + i / 10 });
    await cycle(world);
  }
  assert.deepEqual(lines, []);
  const debug = captureLogs(t, 'debug');
  addRecord(world, MONTAUDRAN);
  await cycle(world);
  assert.deepEqual(debug.map(strip), ['[DEBUG] [toulouse-meteo] 1 station(s) read']);
});

test('the portal down at every cycle: one warning, then one line at recovery', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Montaudran');
  const lines = captureLogs(t, 'info');
  world.network.fail.records = new TypeError('fetch failed');
  for (let i = 0; i < 4; i += 1) {
    await cycle(world);
  }
  delete world.network.fail.records;
  addRecord(world, MONTAUDRAN);
  await cycle(world);
  assert.deepEqual(lines.map(strip), [
    '[WARN] [toulouse-meteo] Toulouse Montaudran: data unavailable: data.toulouse-metropole.fr: fetch failed',
    '[INFO] [toulouse-meteo] Toulouse Montaudran: data back',
  ]);
});

test('a station silent for two hours: one line, and one when it is back', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Montaudran');
  const lines = captureLogs(t, 'info');
  for (let i = 0; i < 12; i += 1) {
    await cycle(world, HOUR / 4);
  }
  for (let i = 0; i < 13; i += 1) {
    addRecord(world, MONTAUDRAN);
  }
  await cycle(world);
  assert.deepEqual(lines.map(strip), [
    '[INFO] [toulouse-meteo] Toulouse Montaudran: no measurement for 2 h',
    '[INFO] [toulouse-meteo] Toulouse Montaudran: measurements back',
  ]);
});
