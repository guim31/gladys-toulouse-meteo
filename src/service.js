// -----------------------------------------------------------------------------
// The integration at runtime: the station catalog, the house position, the
// devices offered in the Discover tab, the reading timer, the states of the
// stations added to Gladys and the scene triggers.
//
// Data flow:
//   - discovery (start, Discover tab, configuration change, every 6 hours):
//     the catalog of the portal and the positions of the stations (two
//     requests), then the last records of each station the catalog says was
//     updated within a day (about ten requests); the ones whose last real
//     measurement is less than 24 hours old are offered, nearest first;
//   - every quarter of an hour, a few minutes after the stations send: the
//     last records of each station added to Gladys, one request each.
// That is about 100 requests a day per station added, far below the 20,000
// a day the portal allows an anonymous client.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { DEFAULT_CONFIG, LANGUAGES, normalizeConfig } from './config.js';
import { buildStationDevice, stationIds, stationStates } from './devices.js';
import {
  PORTAL_DOWN,
  REPORTS,
  STALE,
  formatAge,
  formatDay,
  formatNumber,
  formatTime,
  lines,
  render,
} from './messages.js';
import {
  listPlaces,
  listStations,
  parseRows,
  readRows,
  stationName,
  stationNumber,
} from './ods.js';
import { HOUR, LIVE_HOURS, MINUTE, distanceKm, eventsSince, summarize } from './readings.js';

const logger = createLogger({ name: 'toulouse-meteo' });

export const REFRESH_MS = 15 * MINUTE;
// The stations send at :00, :15, :30, :45 and the portal has the record two
// minutes later: reading at :04, :19, :34, :49 gets it at once.
export const REFRESH_OFFSET_MS = 4 * MINUTE;
export const DISCOVERY_MS = 6 * HOUR;
const DISCOVERY_CONCURRENCY = 4;
// Unchanged states are sent again this often, or the dashboard shows "no
// recent value" after 48 hours (a station whose wind is always 0).
export const HEARTBEAT_MS = 6 * HOUR;
// A silent station is listed in the status report for this long.
const RECENTLY_SILENT_MS = 30 * 24 * HOUR;

export const TRIGGERS = {
  RAIN_STARTED: 'rain_started',
  GUST_ABOVE: 'gust_above',
};

export const WIDGET_KEY = 'stations';

/** One station at runtime. */
class Station {
  constructor(id) {
    this.id = id;
    this.title = '';
    this.name = stationName('', id);
    this.number = stationNumber(id);
    this.kind = 'ISS';
    this.kindKnown = false;
    this.place = null;
    this.processedAt = null;
    this.timeField = null;
    this.readings = null; // parseRows() output, newest first; null: never read
    this.okAt = null;
    this.error = null;
    this.lastSeen = null; // date of the newest record the triggers looked at
    this.faulty = null; // last badge sent: true (stale), false, null (none yet)
  }
}

export class StationService {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake)
   * @param {typeof fetch} [options.fetch]
   * @param {() => number} [options.now]
   * @param {boolean} [options.timers] false in the tests: they call refresh()
   */
  constructor({ gladys, fetch = globalThis.fetch, now = Date.now, timers = true }) {
    this.gladys = gladys;
    this.fetch = fetch;
    this.now = now;
    this.useTimers = timers;
    this.config = normalizeConfig(DEFAULT_CONFIG);
    this.stations = new Map(); // dataset id → Station
    this.catalogAt = null;
    this.catalogError = null;
    this.house = null; // { name, lat, lon }
    this.houseFailed = false;
    this.discoveredSignature = null;
    this.publishFailed = false;
    this.discoveryFailed = false;
    this.fireFailed = false;
    this.transportsFailed = false;
    this.down = false;
    this.attempts = { ok: 0, failed: 0 };
    this.refreshFailed = false;
    this.placesLoaded = false;
    this.timer = null;
    this.stopped = false;
    this.refreshing = null;
    this.loading = Promise.resolve();
  }

  // --- lifecycle --------------------------------------------------------------

  async start(config) {
    this.config = config;
    await this.loadHouse();
    this.schedule();
    logger.info(`Started: ${this.watched().length} station(s) added`);
    // The first reading in the background: the widget and the scene action
    // wait for it.
    this.loading = this.refresh({ discover: true });
  }

  /** Gladys restarted: everything again, the states and the badges included. */
  async resync(config) {
    this.config = config;
    this.gladys.forgetPublishedStates?.();
    for (const station of this.stations.values()) {
      station.faulty = null;
    }
    this.down = false;
    await this.loadHouse();
    await this.refresh({ discover: true });
  }

  async reconfigure(config) {
    this.config = config;
    await this.loadHouse();
    await this.refresh({ discover: true });
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.refreshing;
  }

  /** Delay until the next reading time (:04, :19, :34, :49). */
  nextDelay() {
    const now = this.now();
    const next =
      Math.floor((now - REFRESH_OFFSET_MS) / REFRESH_MS + 1) * REFRESH_MS + REFRESH_OFFSET_MS;
    return Math.max(1000, next - now);
  }

  schedule() {
    if (!this.useTimers || this.stopped) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      await this.refresh();
      this.schedule();
    }, this.nextDelay());
    this.timer.unref?.();
  }

  // --- house ------------------------------------------------------------------

  /** The position stations are sorted from: the house chosen, else the first located one. */
  async loadHouse() {
    try {
      const houses = await this.gladys.getHouses();
      const located = (Array.isArray(houses) ? houses : []).filter(
        (house) => Number.isFinite(house?.latitude) && Number.isFinite(house?.longitude),
      );
      const house =
        (this.config.house && located.find((h) => h.selector === this.config.house)) || located[0];
      this.house = house ? { name: house.name, lat: house.latitude, lon: house.longitude } : null;
      this.houseFailed = false;
    } catch (err) {
      if (!this.houseFailed) {
        logger.warn(`Cannot read the houses of Gladys, stations sorted by number: ${err.message}`);
      }
      this.houseFailed = true;
    }
  }

  distance(station) {
    return this.house && station.place ? distanceKm(this.house, station.place) : null;
  }

  // --- stations and devices ---------------------------------------------------

  station(id) {
    if (!this.stations.has(id)) {
      this.stations.set(id, new Station(id));
    }
    return this.stations.get(id);
  }

  /** The dataset of a device created in Gladys, from its params or its external id. */
  datasetOf(device) {
    const param = device?.params?.find?.((p) => p.name === 'dataset')?.value;
    if (typeof param === 'string' && param) {
      return param;
    }
    const prefix = stationIds(this.gladys, '').device;
    const id = String(device?.external_id ?? '');
    return id.startsWith(prefix) && id.length > prefix.length ? id.slice(prefix.length) : null;
  }

  /** The stations added to Gladys: `{ deviceId, id, name }[]`. */
  watched() {
    return (this.gladys.devices ?? [])
      .map((device) => ({
        deviceId: device.external_id,
        id: this.datasetOf(device),
        name: device.name,
      }))
      .filter((entry) => entry.id);
  }

  summary(station) {
    return station?.readings ? summarize(station.readings, this.now()) : null;
  }

  /** A device's station: `{ entry, station, summary }`, or null when not added. */
  lookup(deviceId) {
    const entry = this.watched().find((w) => w.deviceId === deviceId);
    if (!entry) {
      return null;
    }
    const station = this.station(entry.id);
    return { entry, station, summary: this.summary(station) };
  }

  /** Waits for the first reading (at most `ms`), for a widget or a scene action asked at start. */
  async firstReading(ms = 10000) {
    let timer;
    await Promise.race([
      this.loading,
      new Promise((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
    clearTimeout(timer);
  }

  /**
   * The stations offered in the Discover tab: live ones, nearest (or lowest
   * number) first; the ones faulty right now (2 to 24 hours without a
   * record) after the others.
   */
  offered() {
    const now = this.now();
    return [...this.stations.values()]
      .filter((station) => {
        const summary = this.summary(station);
        // Its kind decides its features: never offered before it is known.
        return (
          station.kindKnown &&
          station.processedAt !== null &&
          summary &&
          now - summary.at < LIVE_HOURS * HOUR
        );
      })
      .sort((a, b) => {
        const fa = this.summary(a).fault ? 1 : 0;
        const fb = this.summary(b).fault ? 1 : 0;
        if (fa !== fb) {
          return fa - fb;
        }
        const da = this.distance(a);
        const db = this.distance(b);
        if (da !== null && db !== null && da !== db) {
          return da - db;
        }
        return a.number - b.number || a.id.localeCompare(b.id);
      });
  }

  async publishDiscovered({ force = false } = {}) {
    const devices = this.offered().map((station) =>
      buildStationDevice(this.gladys, station, this.config.language),
    );
    const signature = JSON.stringify(devices);
    if (!force && signature === this.discoveredSignature) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.discoveredSignature = signature;
      if (this.discoveryFailed) {
        this.discoveryFailed = false;
        logger.info('Discovered stations published again');
      }
    } catch (err) {
      if (!this.discoveryFailed) {
        logger.warn(`Cannot publish the discovered stations: ${err.message}`);
      }
      this.discoveryFailed = true;
    }
  }

  async publish(states) {
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
      if (this.publishFailed) {
        this.publishFailed = false;
        logger.info('States published again');
      }
    } catch (err) {
      // Gladys restarting: said once, the next refresh sends them again.
      if (!this.publishFailed) {
        logger.warn(`Cannot publish ${states.length} state(s): ${err.message}`);
      }
      this.publishFailed = true;
    }
  }

  /** The states of a station, for the features of its device in Gladys when it is added. */
  statesOf(station, summary) {
    const ids = stationIds(this.gladys, station.id);
    const device = (this.gladys.devices ?? []).find((d) => d.external_id === ids.device);
    const created =
      Array.isArray(device?.features) && device.features.length > 0
        ? device.features.map((f) => f.external_id)
        : null;
    return stationStates(this.gladys, station, summary, this.config.language, created);
  }

  /** A device was just added in Gladys: its states, all of them, now. */
  async onDeviceCreated(device) {
    const found = this.lookup(device?.external_id);
    if (!found) {
      return;
    }
    const { station } = found;
    if (!station.readings) {
      await this.readStation(station);
    }
    const summary = this.summary(station);
    if (summary) {
      // The triggers start from here: no event for the past records.
      station.lastSeen ??= summary.at;
      await this.publish(this.statesOf(station, summary));
    }
    station.faulty = null;
    await this.publishBadges([found.entry]);
    this.gladys.requestWidgetRefresh?.(WIDGET_KEY)?.catch?.(() => {});
  }

  /** A device removed from Gladys: its trigger memory goes too. */
  onDeviceDeleted(device) {
    const id = this.datasetOf(device);
    const station = id ? this.stations.get(id) : null;
    if (station) {
      station.lastSeen = null;
      station.faulty = null;
    }
  }

  // --- refresh ------------------------------------------------------------------

  /** One read of the portal; concurrent calls share it. */
  refresh({ discover = false } = {}) {
    if (!this.refreshing) {
      this.refreshing = this.refreshAll(discover)
        .then(() => {
          if (this.refreshFailed) {
            this.refreshFailed = false;
            logger.info('Refresh works again');
          }
        })
        .catch((err) => {
          if (!this.refreshFailed) {
            logger.warn(`Refresh failed: ${err.message}`);
          }
          this.refreshFailed = true;
        })
        .finally(() => {
          this.refreshing = null;
        });
      return this.refreshing;
    }
    // A discovery asked during a refresh reads again right after it.
    return discover ? this.refreshing.then(() => this.refresh({ discover })) : this.refreshing;
  }

  async refreshAll(discover) {
    const now = this.now();
    this.attempts = { ok: 0, failed: 0 };
    const discovering = discover || this.catalogAt === null || now - this.catalogAt >= DISCOVERY_MS;
    const read = new Set();
    if (discovering) {
      // A few at a time: a slow portal must not hold the whole quarter of an hour.
      const queue = await this.readCatalog();
      const worker = async () => {
        for (let station = queue.shift(); station; station = queue.shift()) {
          await this.readStation(station);
          read.add(station.id);
        }
      };
      await Promise.all(Array.from({ length: DISCOVERY_CONCURRENCY }, worker));
      await this.publishDiscovered({ force: discover });
    }
    const watched = this.watched();
    const states = [];
    const events = [];
    for (const entry of watched) {
      const station = this.station(entry.id);
      if (!read.has(station.id)) {
        await this.readStation(station);
        read.add(station.id);
      }
      const summary = this.summary(station);
      if (!summary) {
        continue;
      }
      states.push(...this.statesOf(station, summary));
      events.push(...this.eventsOf(entry, station, summary));
    }
    if (!discovering && watched.length > 0) {
      logger.debug(`${watched.length} station(s) read`);
    }
    await this.publish(states);
    if (states.length > 0) {
      // New values: the widget's cached content (15 minutes) is dropped.
      this.gladys.requestWidgetRefresh?.(WIDGET_KEY)?.catch?.(() => {});
    }
    await this.publishBadges(watched);
    for (const { key, data } of events) {
      await this.fire(key, data);
    }
    await this.reportConnection();
  }

  /**
   * Reads the catalog and the positions; returns the stations worth reading
   * for the Discover tab (updated within a day, by the catalog's date).
   */
  async readCatalog() {
    const now = this.now();
    let entries;
    try {
      entries = await listStations(this.fetch);
    } catch (err) {
      if (!this.catalogError) {
        logger.warn(`Station catalog unavailable: ${err.message}`);
      }
      this.catalogError = err.message;
      this.attempts.failed += 1;
      return [];
    }
    if (this.catalogError) {
      logger.info('Station catalog back');
    }
    this.catalogError = null;
    this.catalogAt = now;
    this.attempts.ok += 1;
    let places = null;
    try {
      places = await listPlaces(this.fetch);
      this.placesLoaded = true;
    } catch (err) {
      // The positions only sort the list: the last ones known stay.
      logger.debug(`Station positions unavailable: ${err.message}`);
    }
    for (const entry of entries) {
      const station = this.station(entry.id);
      station.title = entry.title;
      station.name = stationName(entry.title, entry.id);
      station.processedAt = entry.processedAt;
      const place = places?.get(entry.id.toLowerCase());
      if (place) {
        station.place = { lat: place.lat, lon: place.lon };
        station.kind = place.kind;
        station.kindKnown = true;
      } else if (places) {
        // Not in the list of stations in place: a full station by default.
        station.kindKnown = true;
      }
    }
    logger.debug(`Catalog: ${entries.length} station datasets`);
    // The catalog date moves with every new record: a margin of an hour.
    return entries
      .filter((e) => e.processedAt !== null && now - e.processedAt < (LIVE_HOURS + 1) * HOUR)
      .map((e) => this.station(e.id));
  }

  /** Reads the last records of a station; a failure is logged once, until it works again. */
  async readStation(station) {
    try {
      const { rows, timeField } = await readRows(this.fetch, station.id, station.timeField);
      station.timeField = timeField;
      station.readings = parseRows(rows);
      station.okAt = this.now();
      this.attempts.ok += 1;
      if (station.error) {
        logger.info(`${station.name}: data back`);
      }
      station.error = null;
    } catch (err) {
      // 400: the layout changed (unknown date field), found again next time.
      if (err?.status === 400) {
        station.timeField = null;
      }
      if (!station.error) {
        logger.warn(`${station.name}: data unavailable: ${err.message}`);
      }
      station.error = err.message;
      // A 4xx (a dataset removed) is an answer: the portal is up. Not a 429.
      if (err?.status >= 400 && err?.status < 500 && err.status !== 429) {
        this.attempts.ok += 1;
      } else {
        this.attempts.failed += 1;
      }
    }
  }

  /**
   * The per-device badge: a station without a record for two hours shows
   * "degraded", with the age of its last measurement. Sent when it changes.
   */
  async publishBadges(watched) {
    const changes = [];
    for (const entry of watched) {
      const station = this.station(entry.id);
      const summary = this.summary(station);
      if (!summary) {
        continue;
      }
      if (summary.fault === station.faulty) {
        continue;
      }
      if (station.faulty !== null) {
        logger.info(
          summary.fault
            ? `${station.name}: no measurement for ${formatAge(summary.ageMinutes, 'en')}`
            : `${station.name}: measurements back`,
        );
      }
      changes.push({
        station,
        fault: summary.fault,
        badge: {
          external_id: entry.deviceId,
          transport: 'cloud',
          ...(summary.fault
            ? {
                degraded: true,
                message: Object.fromEntries(
                  LANGUAGES.map((l) => [l, STALE[l]({ age: formatAge(summary.ageMinutes, l) })]),
                ),
              }
            : {}),
        },
      });
    }
    if (changes.length === 0 || typeof this.gladys.publishTransports !== 'function') {
      return;
    }
    try {
      await this.gladys.publishTransports(changes.map((c) => c.badge));
      for (const change of changes) {
        change.station.faulty = change.fault;
      }
      this.transportsFailed = false;
    } catch (err) {
      if (!this.transportsFailed) {
        logger.warn(`Cannot publish the station badges: ${err.message}`);
      }
      this.transportsFailed = true;
    }
  }

  eventData(entry, station, reading) {
    return {
      station: entry.deviceId,
      station_name: entry.name || station.name,
      temperature: reading.temperature ?? 0,
      rain_rate: reading.rain === null ? 0 : Math.round(reading.rain * 4 * 10) / 10,
      gust: reading.gust ?? 0,
      wind_direction:
        reading.gust > 0 && reading.gustDirection !== null
          ? Math.round(reading.gustDirection) % 360
          : 0,
    };
  }

  /** The trigger events of the records not seen yet (none at the first reading). */
  eventsOf(entry, station, summary) {
    const since = station.lastSeen;
    station.lastSeen = Math.max(since ?? 0, summary.at);
    if (since === null) {
      return [];
    }
    return eventsSince(station.readings, since, this.now()).map((event) => ({
      key: event.key,
      data: {
        ...this.eventData(entry, station, event.reading),
        ...(event.key === TRIGGERS.GUST_ABOVE ? { threshold: String(event.threshold) } : {}),
      },
    }));
  }

  async fire(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
      if (this.fireFailed) {
        this.fireFailed = false;
        logger.info('Scene triggers fired again');
      }
    } catch (err) {
      if (!this.fireFailed) {
        logger.warn(`Cannot fire the ${key} trigger: ${err.message}`);
      }
      this.fireFailed = true;
    }
  }

  /**
   * The connection badge of the Configuration tab: down when not one request
   * of the last refresh got an answer, back as soon as one does.
   */
  async reportConnection() {
    const { ok, failed } = this.attempts;
    if (ok + failed === 0) {
      return;
    }
    const down = ok === 0;
    if (down === this.down) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(!down, down ? PORTAL_DOWN : undefined);
      // Kept only once Gladys has it: a failed call is tried again next time.
      this.down = down;
    } catch {
      // Gladys restarting: the next refresh says it again.
    }
  }

  // --- configuration action -----------------------------------------------------

  /** The report of the "Status" action, in the four languages. */
  status() {
    const now = this.now();
    const blocks = [];
    blocks.push(
      this.house ? render(REPORTS, 'house', { name: this.house.name }) : render(REPORTS, 'noHouse'),
    );
    if (this.catalogAt === null) {
      blocks.push(render(REPORTS, 'waiting'));
    } else {
      const offered = this.offered();
      if (!this.placesLoaded) {
        blocks.push(render(REPORTS, 'noPlaces'));
      }
      blocks.push(render(REPORTS, 'offered', { count: offered.length }));
      for (const station of offered) {
        const distance = this.distance(station);
        blocks.push(
          perLanguage((l) =>
            REPORTS[l].station({
              name: station.name,
              distance: distance === null ? '' : ` (${formatNumber(distance, l)} km)`,
              time: formatTime(this.summary(station).at, l),
            }),
          ),
        );
      }
      const offeredIds = new Set(offered.map((s) => s.id));
      const silent = [...this.stations.values()].filter(
        (s) => s.processedAt !== null && !offeredIds.has(s.id),
      );
      const recent = silent
        .filter((s) => now - s.processedAt < RECENTLY_SILENT_MS)
        .sort((a, b) => a.number - b.number);
      if (recent.length > 0) {
        blocks.push(render(REPORTS, 'silent', { count: recent.length }));
        for (const station of recent) {
          const at = this.summary(station)?.at ?? station.processedAt;
          blocks.push(
            perLanguage((l) =>
              REPORTS[l].silentStation({ name: station.name, day: formatDay(at, l) }),
            ),
          );
        }
      }
      const older = silent.length - recent.length;
      if (older > 0) {
        blocks.push(render(REPORTS, 'older', { count: older }));
      }
    }
    blocks.push(render(REPORTS, 'watched', { count: this.watched().length }));
    const error =
      this.catalogError ??
      this.watched()
        .map((w) => this.station(w.id).error)
        .find(Boolean);
    if (error) {
      blocks.push(render(REPORTS, 'error', { error }));
    }
    return lines(...blocks);
  }
}

const perLanguage = (fn) => Object.fromEntries(LANGUAGES.map((l) => [l, fn(l)]));
