// -----------------------------------------------------------------------------
// Conformity with the Gladys core, on every device built from the real
// answers of the portal (every station offered, plus the "TH" kind with
// temperature and humidity only), in every feature-name language.
//
// The table (test/fixtures/gladys-feature-table.json) is extracted from the
// core code: a category/type couple missing there shows as "undefined" or
// without icon in Gladys, a poll frequency outside its list is a 400 on
// discovery, a feature without min/max is a 422 on "Add to Gladys".
// Do not loosen this test to make it pass: fix the integration.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/config.js';
import { buildStationDevice, featureKeys } from '../src/devices.js';
import { createWorld } from './helpers/world.js';

const table = JSON.parse(
  await readFile(new URL('./fixtures/gladys-feature-table.json', import.meta.url), 'utf8'),
);

for (const language of LANGUAGES) {
  test(`every station device follows the Gladys rules (${language} names)`, async (t) => {
    const world = await createWorld({ config: { language } });
    t.after(() => world.app.stop());
    const devices = [
      ...world.fake.discoveredDevices,
      buildStationDevice(
        world.gladys,
        { id: '05-station-meteo-toulouse-life-hall-1', name: 'Toulouse LIFE hall 1', kind: 'TH' },
        language,
      ),
    ];
    assert.equal(devices.length, 10);
    assert.deepEqual([...new Set(devices.map((d) => d.features.length))].sort(), [11, 4].sort());
    assert.deepEqual(featureKeys('TH'), [
      'temperature',
      'humidity',
      'data_age',
      'last_measurement',
    ]);

    const deviceIds = new Set();
    for (const device of devices) {
      const where = device.name;
      assert.ok(!deviceIds.has(device.external_id), `${where}: duplicate device external_id`);
      deviceIds.add(device.external_id);

      // should_poll: true if and only if poll_frequency is provided, in ms.
      if (device.poll_frequency === undefined) {
        assert.notEqual(device.should_poll, true, `${where}: should_poll without poll_frequency`);
      } else {
        assert.equal(device.should_poll, true, `${where}: poll_frequency without should_poll`);
        assert.ok(
          table.poll_frequencies_ms.includes(device.poll_frequency),
          `${where}: poll_frequency ${device.poll_frequency} is not one of ${table.poll_frequencies_ms}`,
        );
      }

      assert.ok(device.features.length > 0, `${where}: no feature`);
      const externalIds = new Set();
      const names = new Set();
      for (const feature of device.features) {
        const at = `${where} / ${feature.name}`;
        const pair = table.pairs[`${feature.category}/${feature.type}`];
        assert.ok(pair, `${at}: ${feature.category}/${feature.type} is not a couple Gladys knows`);
        assert.ok(
          pair.label_en && pair.label_fr && pair.icon,
          `${at}: couple without label or icon`,
        );

        assert.equal(typeof feature.min, 'number', `${at}: min must be a number`);
        assert.equal(typeof feature.max, 'number', `${at}: max must be a number`);
        assert.ok(
          Number.isFinite(feature.min) && Number.isFinite(feature.max),
          `${at}: finite min/max`,
        );
        assert.ok(feature.min <= feature.max, `${at}: min > max`);
        assert.equal(typeof feature.read_only, 'boolean', `${at}: read_only must be a boolean`);
        assert.equal(
          typeof feature.has_feedback,
          'boolean',
          `${at}: has_feedback must be a boolean`,
        );
        if (feature.unit !== undefined) {
          assert.ok(table.units.includes(feature.unit), `${at}: unknown unit ${feature.unit}`);
          const allowed = table.units_by_category[feature.category];
          if (allowed) {
            assert.ok(
              allowed.includes(feature.unit),
              `${at}: ${feature.unit} not for ${feature.category}`,
            );
          }
        }

        assert.ok(!externalIds.has(feature.external_id), `${at}: duplicate external_id`);
        externalIds.add(feature.external_id);
        assert.ok(!names.has(feature.name), `${at}: duplicate feature name on the device`);
        names.add(feature.name);
      }
    }
  });
}

test('every published state fits its feature: numbers within min/max, texts not empty', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
  const features = new Map(
    world.fake.discoveredDevices.flatMap((d) => d.features.map((f) => [f.external_id, f])),
  );
  assert.ok(world.fake.states.length > 80);
  for (const state of world.fake.states) {
    const feature = features.get(state.device_feature_external_id);
    assert.ok(feature, state.device_feature_external_id);
    if (feature.category === 'text') {
      assert.equal(typeof state.text, 'string');
      assert.ok(state.text.length > 0);
    } else {
      assert.equal(typeof state.state, 'number', feature.external_id);
      assert.ok(state.state >= feature.min && state.state <= feature.max, feature.external_id);
    }
  }
  // The core never got a payload it refuses.
  assert.deepEqual(
    world.fake.requests.filter((r) => r.status !== 200).map((r) => r.path),
    [],
  );
});
