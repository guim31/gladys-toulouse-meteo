// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake `fetch` serving the
// real answers of the Toulouse Métropole portal (captured on 2026-12-23 at
// 14:19 UTC, test/fixtures/ods), a manual clock, and the integration wired on
// top through registerHandlers. Nothing touches the network.
// -----------------------------------------------------------------------------

import { readFileSync, readdirSync } from 'node:fs';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';

process.env.LOG_LEVEL ??= 'silent';

const FIXTURES = new URL('../fixtures/ods/', import.meta.url);
export const fixtureJson = (name) => JSON.parse(readFileSync(new URL(name, FIXTURES), 'utf8'));

// 2026-12-23 14:19:42 UTC, the time of the capture.
export const FIXTURE_TIME = Date.parse('2026-12-23T14:19:42Z');
export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

// The Capitole of Toulouse: a public place, not anybody's home.
export const HOUSE = {
  id: 'h1',
  name: 'Maison',
  selector: 'maison',
  latitude: 43.6045,
  longitude: 1.4442,
};

/** The served answers, by kind: catalog, places, records of each dataset. */
export function loadAnswers() {
  const records = {};
  for (const file of readdirSync(new URL('records/', FIXTURES))) {
    records[file.replace(/\.json$/, '')] = fixtureJson(`records/${file}`);
  }
  return { catalog: fixtureJson('catalog.json'), places: fixtureJson('places.json'), records };
}

/** What a portal request asks: `{ kind, dataset, orderBy }`. */
export function requestOf(url) {
  const parsed = new URL(url);
  const parts = parsed.pathname.split('/');
  // /api/explore/v2.1/catalog/datasets[/<id>/records]
  const dataset = parts[6] ? decodeURIComponent(parts[6]) : null;
  if (!dataset) {
    return { kind: 'catalog', dataset: null };
  }
  if (dataset === 'stations-meteo-en-place') {
    return { kind: 'places', dataset };
  }
  return {
    kind: 'records',
    dataset,
    orderBy: (parsed.searchParams.get('order_by') ?? '').split(' ')[0],
  };
}

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * A fake `fetch`. `answers` holds the documents served (edit them freely);
 * `fail[kind or dataset]` is a status number or an Error to serve instead.
 * A records query ordered by a field its layout lacks gets the portal's 400.
 * Every call is recorded in `calls`.
 */
export function createFetch() {
  const answers = loadAnswers();
  const fail = {};
  const calls = [];
  const fetch = async (url, init = {}) => {
    const request = requestOf(url);
    calls.push({ url, headers: init.headers ?? {}, ...request });
    const failure = fail[request.dataset] ?? fail[request.kind];
    if (failure instanceof Error) {
      throw failure;
    }
    if (typeof failure === 'number') {
      return new Response('error', { status: failure });
    }
    if (request.kind === 'catalog') {
      return json(answers.catalog);
    }
    if (request.kind === 'places') {
      return json(answers.places);
    }
    const document = answers.records[request.dataset];
    if (!document) {
      return json({ error_code: 'NotFound', message: 'Unknown dataset' }, 404);
    }
    if (document.results.length > 0 && !(request.orderBy in document.results[0])) {
      return json({ error_code: 'ODSQLError', message: `Unknown field: ${request.orderBy}` }, 400);
    }
    return json(document);
  };
  return { fetch, calls, answers, fail };
}

/** A manual clock. */
export function createClock(start = FIXTURE_TIME) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {object} [options.network] from createFetch
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {Array} [options.houses] houses of Gladys
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = { language: 'fr' },
  network = createFetch(),
  devices = [],
  houses = [HOUSE],
  connect = true,
  clock = createClock(),
} = {}) {
  const gladys = createFakeGladys({ config, devices, houses });
  const app = registerHandlers(gladys, { fetch: network.fetch, timers: false, now: clock.now });
  const world = { gladys, fake: gladys.fake, app, service: app.service, network, clock };
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.service.loading;
  }
  return world;
}

/** Run a configuration action; resolves with its message (multi-language). */
export async function action(world, key, fields = {}) {
  const ack = await world.fake.action(key, fields);
  if (!ack.success) {
    throw new Error(`${key} failed: ${JSON.stringify(ack.error)}`);
  }
  return ack.data.message;
}

/** The device published for a name or a predicate, from the last discovery list. */
export const discovered = (world, predicate) =>
  world.fake.discoveredDevices.find(
    typeof predicate === 'function' ? predicate : (d) => d.name === predicate,
  );

/** Create a discovered device in Gladys, as the user would. */
export async function create(world, predicate) {
  const device = discovered(world, predicate);
  if (!device) {
    throw new Error(`${predicate} is not in the discovered devices`);
  }
  await world.fake.deviceCreated(device);
  return device;
}

/** External id of one feature of a device. */
export const featureId = (device, key) =>
  device.features.find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** One refresh cycle, `ms` later (a quarter of an hour by default). */
export async function cycle(world, ms = 15 * MINUTE) {
  world.clock.advance(ms);
  await world.service.refresh();
}

/**
 * Adds a record on top of a station's served records, a quarter of an hour
 * after its newest one, copying it with `changes`.
 */
export function addRecord(world, dataset, changes = {}) {
  const document = world.network.answers.records[dataset];
  const newest = document.results[0];
  const at = new Date(Date.parse(newest.heure_de_paris) + 15 * MINUTE).toISOString();
  const record = {
    ...newest,
    heure_de_paris: at.replace('.000Z', '+00:00'),
    heure_utc: at.replace('.000Z', '+00:00'),
    ...changes,
  };
  document.results.unshift(record);
  document.results.pop();
  return record;
}

/** Captures what the integration logs, at a level. */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
