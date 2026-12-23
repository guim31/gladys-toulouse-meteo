// -----------------------------------------------------------------------------
// The integration end to end, against the SDK's fake Gladys and the real
// answers of the portal: discovery, states, own timer, faulty stations,
// triggers, connection status and the "Status" action.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REFRESH_MS } from '../src/service.js';
import {
  FIXTURE_TIME,
  HOUR,
  HOUSE,
  MINUTE,
  action,
  addRecord,
  create,
  createClock,
  createFetch,
  createWorld,
  cycle,
  featureId,
} from './helpers/world.js';

const MARENGO = '02-station-meteo-toulouse-marengo';
const MONTAUDRAN = '12-station-meteo-toulouse-montaudran';

const recordsCalls = (world) => world.network.calls.filter((c) => c.kind === 'records');

test('the Discover tab offers the stations up to date, nearest to the house first', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.deepEqual(
    world.fake.discoveredDevices.map((d) => d.name),
    [
      'Toulouse Marengo',
      'Toulouse parc Maourine',
      'Toulouse Fondeyre',
      'Toulouse Pech David',
      'Toulouse université Paul Sabatier',
      'Toulouse Montaudran',
      'Saint Jory chapelle Beldou',
      'Pibrac Bouconne centre équestre',
      // Nearest, but without a record for 15 hours: last.
      'Toulouse parc Compans Cafarelli',
    ],
  );
  // The catalog, the positions, then the stations updated within a day:
  // not the ones silent for days (Soupetard, LIFE Maréchal Juin…).
  const kinds = world.network.calls.map((c) => c.kind);
  assert.deepEqual(kinds.slice(0, 2), ['catalog', 'places']);
  assert.equal(recordsCalls(world).length, 9);
  const marengo = world.fake.discoveredDevices[0];
  assert.equal(marengo.external_id, `ext:test-integration:station:${MARENGO}`);
  assert.deepEqual(marengo.params, [{ name: 'dataset', value: MARENGO }]);
  assert.equal(marengo.should_poll, false);
  assert.equal(marengo.features.length, 11);
  assert.equal(marengo.features[0].name, 'Température');
});

test('without a house position, the stations are sorted by number', async (t) => {
  const world = await createWorld({ houses: [{ ...HOUSE, latitude: null, longitude: null }] });
  t.after(() => world.app.stop());
  assert.deepEqual(
    world.fake.discoveredDevices.map((d) => d.params[0].value.slice(0, 2)),
    ['02', '12', '13', '23', '33', '37', '58', '62', '42'],
  );
  assert.match((await action(world, 'status')).en, /No Gladys house with a position/);
});

test('the house chosen in the configuration wins over the first one', async (t) => {
  const pibrac = { ...HOUSE, name: 'Pibrac', selector: 'pibrac', latitude: 43.63, longitude: 1.22 };
  const world = await createWorld({
    houses: [HOUSE, pibrac],
    config: { language: 'fr', house: 'pibrac' },
  });
  t.after(() => world.app.stop());
  assert.equal(world.fake.discoveredDevices[0].name, 'Pibrac Bouconne centre équestre');
});

test('a station added gets all its states at once, from the last record', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Marengo');
  const state = (key) => world.fake.lastState(featureId(device, key));
  assert.equal(state('temperature'), 10.1);
  assert.equal(state('humidity'), 78);
  assert.equal(state('pressure'), 1010);
  assert.equal(state('wind_speed'), 0);
  assert.equal(state('wind_gust'), 11);
  assert.equal(state('wind_direction'), 248);
  assert.equal(state('rain_rate'), 0);
  assert.equal(state('rain_today'), 1.2);
  assert.equal(state('raining'), 0);
  assert.equal(state('data_age'), 4);
  assert.equal(state('last_measurement'), '23/12 15:15');
  assert.deepEqual(world.fake.widgetRefreshes, ['stations']);
  assert.deepEqual(world.fake.transports.at(-1), {
    device_external_id: device.external_id,
    transport: 'cloud',
  });
});

test('the container reads the stations added on its own, one request each', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Montaudran');
  const before = world.network.calls.length;
  const record = addRecord(world, MONTAUDRAN, { temperature_en_degre_c: 11.3 });
  await cycle(world);
  // No catalog again before six hours: only the station added.
  assert.deepEqual(
    world.network.calls.slice(before).map((c) => c.dataset),
    [MONTAUDRAN],
  );
  assert.equal(world.fake.lastState(featureId(device, 'temperature')), 11.3);
  assert.equal(record.heure_de_paris, '2026-12-23T14:30:00+00:00');
  // Six hours later, the catalog is read again.
  for (let i = 0; i < 24; i += 1) {
    await cycle(world);
  }
  assert.ok(world.network.calls.filter((c) => c.kind === 'catalog').length >= 2);
});

test('the timer reads at :04, :19, :34 and :49, without Gladys polling', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clock = createClock();
  const world = await createWorld({ clock, connect: false });
  t.after(() => world.app.stop());
  world.service.useTimers = true;
  await world.gladys.connect();
  await world.app.ready;
  await world.service.loading;
  // 14:19:42 → 14:34:00.
  assert.equal(world.service.nextDelay(), 14 * MINUTE + 18 * 1000);
  await create(world, 'Toulouse Montaudran');
  const before = world.network.calls.length;
  clock.advance(world.service.nextDelay());
  t.mock.timers.tick(14 * MINUTE + 18 * 1000);
  await world.service.refreshing;
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(
    world.network.calls.slice(before).map((c) => c.dataset),
    [MONTAUDRAN],
  );
  assert.equal(world.service.nextDelay(), REFRESH_MS);
});

test('a station without a record for two hours is shown degraded, then back', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Montaudran');
  await cycle(world, 2 * HOUR);
  const badge = world.fake.transports.at(-1);
  assert.equal(badge.device_external_id, device.external_id);
  assert.equal(badge.degraded, true);
  assert.equal(badge.message.fr, 'Aucune mesure depuis 2 h.');
  assert.equal(world.fake.lastState(featureId(device, 'data_age')), 124);
  // Faulty: no rain claimed any more, the other values are not sent again.
  assert.equal(world.fake.lastState(featureId(device, 'raining')), 0);
  const temperatures = world.fake.states.filter(
    (s) => s.device_feature_external_id === featureId(device, 'temperature'),
  ).length;
  await cycle(world, 7 * HOUR);
  assert.equal(
    world.fake.states.filter(
      (s) => s.device_feature_external_id === featureId(device, 'temperature'),
    ).length,
    temperatures,
    'no heartbeat for a dead station',
  );
  const count = world.fake.transports.length;
  await cycle(world);
  assert.equal(world.fake.transports.length, count, 'sent once');
  world.clock.advance(-7 * HOUR);
  for (let i = 0; i < 10; i += 1) {
    addRecord(world, MONTAUDRAN);
  }
  await cycle(world);
  assert.deepEqual(world.fake.transports.at(-1), {
    device_external_id: device.external_id,
    transport: 'cloud',
  });
});

test('rain starting and gusts fire their triggers once, with their data', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Montaudran');
  // The records already there fire nothing.
  await cycle(world);
  assert.deepEqual(world.fake.sceneEvents, []);
  addRecord(world, MONTAUDRAN, {
    pluie: 0.4,
    force_rafale_max: 65,
    direction_du_vecteur_de_vent_max_en_degres: 270,
  });
  await cycle(world);
  assert.deepEqual(world.fake.sceneEvents, [
    {
      key: 'rain_started',
      data: {
        station: device.external_id,
        station_name: 'Toulouse Montaudran',
        temperature: 10.7,
        rain_rate: 1.6,
        gust: 65,
        wind_direction: 270,
      },
    },
    {
      key: 'gust_above',
      data: {
        station: device.external_id,
        station_name: 'Toulouse Montaudran',
        temperature: 10.7,
        rain_rate: 1.6,
        gust: 65,
        wind_direction: 270,
        threshold: '40',
      },
    },
    {
      key: 'gust_above',
      data: {
        station: device.external_id,
        station_name: 'Toulouse Montaudran',
        temperature: 10.7,
        rain_rate: 1.6,
        gust: 65,
        wind_direction: 270,
        threshold: '60',
      },
    },
  ]);
  // New values: the widget is asked to reload.
  assert.ok(world.fake.widgetRefreshes.length >= 2);
  // Still raining, still windy: nothing new.
  addRecord(world, MONTAUDRAN, { pluie: 0.2, force_rafale_max: 70 });
  await cycle(world);
  assert.equal(world.fake.sceneEvents.length, 3);
  assert.equal(world.fake.lastState(featureId(device, 'raining')), 1);
  assert.equal(world.fake.lastState(featureId(device, 'rain_rate')), 0.8);
});

test('portal down: the status says it once, then comes back', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Montaudran');
  world.network.fail.records = new TypeError('fetch failed');
  await cycle(world);
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: {
      en: 'The Toulouse Métropole open data portal does not answer.',
      fr: 'Le portail open data de Toulouse Métropole ne répond pas.',
      de: 'Das Open-Data-Portal von Toulouse Métropole antwortet nicht.',
      es: 'El portal de datos abiertos de Toulouse Métropole no responde.',
    },
  });
  const count = world.fake.connectionStatuses.length;
  await cycle(world);
  assert.equal(world.fake.connectionStatuses.length, count);
  delete world.network.fail.records;
  await cycle(world);
  assert.equal(world.fake.connectionStatus.connected, true);
});

test('the status report lists offered, silent and added stations', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Marengo');
  const report = await action(world, 'status');
  const fr = report.fr.split('\n');
  assert.equal(fr[0], 'Distances depuis la maison « Maison ».');
  assert.equal(fr[1], "9 station(s) à jour proposée(s) dans l'onglet Découverte :");
  assert.equal(fr[2], '- Toulouse Marengo (1,3 km), dernière mesure 23/12 15:15');
  assert.ok(fr.includes('- Toulouse LIFE Maréchal Juin, dernières données le 18/12'));
  assert.ok(fr.includes('- Toulouse Soupetard, dernières données le 26/11'));
  assert.ok(fr.at(-1) === '1 station(s) ajoutée(s) à Gladys.');
  assert.deepEqual(Object.keys(report), ['en', 'fr', 'de', 'es']);
});

test('the status action fails in red when the portal never answered', async (t) => {
  const world = await createWorld({ connect: false });
  t.after(() => world.app.stop());
  world.network.fail.catalog = 503;
  await world.gladys.connect();
  await world.app.ready;
  await world.service.loading;
  const ack = await world.fake.action('status');
  assert.equal(ack.success, false);
  assert.equal(ack.error.fr, 'Dernière erreur : data.toulouse-metropole.fr: HTTP 503');
  assert.equal(world.fake.connectionStatus.connected, false);
  delete world.network.fail.catalog;
  await world.fake.scanRequest();
  assert.equal((await world.fake.action('status')).success, true);
  assert.equal(world.fake.discoveredDevices.length, 9);
});

test('a reconnection publishes every state again', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Marengo');
  const count = world.fake.states.length;
  await cycle(world, 0);
  assert.equal(world.fake.states.length, count, 'nothing changed');
  await world.service.resync(world.service.config);
  assert.ok(world.fake.states.length >= count + 11);
  assert.equal(world.fake.lastState(featureId(device, 'temperature')), 10.1);
});

test('a station already added is read even when it is no longer offered', async (t) => {
  const silent = {
    name: 'Toulouse LIFE Maréchal Juin',
    external_id: 'ext:test-integration:station:63-station-meteo-toulouse-life-marechal-juin',
    params: [{ name: 'dataset', value: '63-station-meteo-toulouse-life-marechal-juin' }],
    features: [],
  };
  const world = await createWorld({ devices: [silent] });
  t.after(() => world.app.stop());
  assert.ok(!world.fake.discoveredDevices.some((d) => d.name === silent.name));
  assert.ok(
    recordsCalls(world).some((c) => c.dataset === '63-station-meteo-toulouse-life-marechal-juin'),
  );
  const badge = world.fake.transports.find((b) => b.device_external_id === silent.external_id);
  assert.equal(badge.degraded, true);
  assert.equal(badge.message.en, 'No measurement for 5 d.');
});

test('a removed dataset (404) is not "portal down"; a TH device gets only its states', async (t) => {
  const th = {
    name: 'Mondonville',
    external_id: 'ext:test-integration:station:12-station-meteo-toulouse-montaudran',
    params: [{ name: 'dataset', value: MONTAUDRAN }],
    features: ['temperature', 'humidity', 'data_age', 'last_measurement'].map((key) => ({
      external_id: `ext:test-integration:station:${MONTAUDRAN}:${key}`,
    })),
  };
  const gone = {
    name: 'Gone',
    external_id: 'ext:test-integration:station:99-station-meteo-gone',
    params: [{ name: 'dataset', value: '99-station-meteo-gone' }],
    features: [],
  };
  const world = await createWorld({ devices: [gone] });
  t.after(() => world.app.stop());
  world.network.fail.catalog = 503;
  await cycle(world, 6 * HOUR);
  assert.notEqual(world.fake.connectionStatus?.connected, false);
  delete world.network.fail.catalog;
  world.gladys.devices.push(th);
  world.clock.advance(-6 * HOUR);
  await cycle(world, 0);
  const published = new Set(
    world.fake.states
      .map((s) => s.device_feature_external_id)
      .filter((id) => id.startsWith(th.external_id)),
  );
  assert.deepEqual([...published].sort(), th.features.map((f) => f.external_id).sort());
});

test('the positions unknown, no station is offered (its features depend on its kind)', async (t) => {
  const network = createFetch();
  network.fail.places = 503;
  const world = await createWorld({ network });
  t.after(() => world.app.stop());
  assert.deepEqual(world.fake.discoveredDevices, []);
  assert.match((await action(world, 'status')).en, /stations in place could not be read/);
  delete network.fail.places;
  await world.fake.scanRequest();
  assert.equal(world.fake.discoveredDevices.length, 9);
});

test('the start time of the fixtures is the capture time', () => {
  assert.equal(new Date(FIXTURE_TIME).toISOString(), '2026-12-23T14:19:42.000Z');
});
