// -----------------------------------------------------------------------------
// The dashboard widget and the scene action, on the real records: content
// accepted by the core's validator, names given in Gladys, units of the user,
// and failures thrown (shown in red) rather than returned (shown in green).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { rowValue } from '../src/widgets.js';
import { HOUR, create, createWorld, cycle } from './helpers/world.js';

const widget = async (world, request = {}) => {
  const ack = await world.fake.widgetGet('stations', {
    settings: {},
    language: 'fr',
    units: 'metric',
    ...request,
  });
  assert.equal(ack.success, true);
  return ack.data.content;
};

test('the widget: one row per station, the temperature chart, valid for the core', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await create(world, 'Toulouse Marengo');
  await create(world, 'Toulouse parc Compans Cafarelli');
  const content = await widget(world);
  assert.doesNotThrow(() => validateWidgetContent(content));
  assert.equal(content.ttl_seconds, 900);
  assert.deepEqual(content.components[0], {
    type: 'status',
    items: [
      { label: 'Toulouse Marengo', value: '10,1 °C · 78 % · pluie 1,2 mm', color: 'primary' },
      { label: 'Toulouse parc Compans Cafarelli', value: 'En défaut · 15 h', color: 'neutral' },
    ],
  });
  const chart = content.components[1];
  assert.equal(chart.type, 'chart');
  assert.equal(chart.unit, '°C');
  // The faulty station has no curve.
  assert.deepEqual(
    chart.series.map((s) => s.name),
    ['Toulouse Marengo'],
  );
  assert.ok(chart.series[0].points.length > 80);
});

test('the widget follows the names given in Gladys, the settings and US units', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Pech David');
  await world.fake.deviceUpdated({ ...device, name: 'Jardin' });
  world.gladys.devices.find((d) => d.external_id === device.external_id).name = 'Jardin';
  const content = await widget(world, {
    units: 'us',
    language: 'en',
    settings: { stations: [device.external_id], hide_chart: true },
  });
  assert.doesNotThrow(() => validateWidgetContent(content));
  assert.deepEqual(content.components, [
    {
      type: 'status',
      items: [{ label: 'Jardin', value: '49.1 °F · 80 % · gust 11 mph', color: 'primary' }],
    },
  ]);
  const empty = await widget(world, { settings: { stations: ['ext:gone'] } });
  assert.equal(empty.components[0].text, "Cette station n'est plus dans Gladys.");
});

test('the widget without any station says how to add one', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const content = await widget(world, { language: 'de' });
  assert.doesNotThrow(() => validateWidgetContent(content));
  assert.match(content.components[0].text, /Entdecken/);
});

test('a row: gust when no rain, blue while it rains, 40 characters at most', () => {
  const base = {
    fault: false,
    ageMinutes: 3,
    temperature: -12.3,
    humidity: 100,
    rainToday: 0,
    gust: 102,
  };
  assert.equal(rowValue(base, 'fr', 'metric'), '-12,3 °C · 100 % · rafale 102 km/h');
  assert.equal(rowValue(base, 'es', 'us'), '9,9 °F · 100 % · racha 63 mph');
  assert.equal(rowValue(null, 'en'), 'No measurement yet');
  assert.equal(rowValue({ ...base, fault: true, ageMinutes: 3000 }, 'de'), 'Gestört · 2 T.');
  for (const language of ['en', 'fr', 'de', 'es']) {
    assert.ok(rowValue({ ...base, rainToday: 123.4 }, language, 'metric').length <= 40);
  }
});

test('the scene action: numbers and a sentence', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Pech David');
  const ack = await world.fake.sceneAction('get_weather', { station: device.external_id });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    sentence: 'Toulouse Pech David : 9,5 °C, humidité 80 %, rafales à 18 km/h.',
    station_name: 'Toulouse Pech David',
    temperature: 9.5,
    humidity: 80,
    pressure: 1002,
    wind_speed: 5,
    wind_gust: 18,
    wind_direction: 302,
    rain_rate: 0,
    rain_today: 0,
    raining: 0,
    age_minutes: 4,
    fault: 0,
  });
  await cycle(world, 3 * HOUR);
  const late = await world.fake.sceneAction('get_weather', { station: [device.external_id] });
  assert.equal(late.data.outputs.fault, 1);
  assert.equal(late.data.outputs.sentence, 'Toulouse Pech David : aucune mesure depuis 3 h.');
});

test('the scene action fails in red: no station, a station gone', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const none = await world.fake.sceneAction('get_weather', { station: 'ext:x' });
  assert.equal(none.success, false);
  assert.equal(
    none.error.fr,
    "Ajoutez d'abord une station depuis l'onglet Découverte de l'intégration.",
  );
  await create(world, 'Toulouse Pech David');
  const gone = await world.fake.sceneAction('get_weather', { station: 'ext:x' });
  assert.equal(gone.success, false);
  assert.equal(gone.error.de, 'Diese Station ist nicht mehr in Gladys.');
});

test('the scene action fails in red when the station has no measurement', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const device = await create(world, 'Toulouse Pech David');
  world.service.station('13-station-meteo-toulouse-pech-david').readings = [];
  const ack = await world.fake.sceneAction('get_weather', { station: device.external_id });
  assert.equal(ack.success, false);
  assert.equal(ack.error.en, 'Toulouse Pech David: no measurement received yet.');
});
