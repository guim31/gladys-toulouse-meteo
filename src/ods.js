// -----------------------------------------------------------------------------
// The Toulouse Métropole open data portal (Opendatasoft, Explore API v2.1, no
// key): the weather stations of the urban heat island network.
//
//   listStations()  the catalog: one dataset per station, e.g.
//                   "12-station-meteo-toulouse-montaudran" (archives excluded)
//   listPlaces()    "stations-meteo-en-place": position and kind of each station
//   readRows(id)    the last 100 records of a station, newest first (a record
//                   every quarter of an hour: 25 hours when nothing is missing)
//
// Every answer used below was checked live on 2026-12-23 (test/fixtures/ods
// holds them). Two record layouts exist: most stations date their records with
// `heure_de_paris`, the "LIFE" ones with `mm_dd_yy_hh_mm`, and a few field
// names differ. Despite its name, `heure_de_paris` holds the UTC time (the
// 14:15 UTC record is online at 14:17 UTC).
//
// The station sends 0 for a missing sensor, which the portal turns into
// -50 °C, 0 % and 900 hPa (its offsets): such values are dropped here.
// -----------------------------------------------------------------------------

import { HttpError, getJson } from './http.js';

export const PORTAL = 'https://data.toulouse-metropole.fr';
const API = `${PORTAL}/api/explore/v2.1/catalog/datasets`;
export const PLACES_DATASET = 'stations-meteo-en-place';
const PAGE = 100;
const MAX_PAGES = 5;
const MAX_BODY_BYTES = 4e6;

/** A station dataset: "NN-station-meteo-<place>", never an archive. */
export const STATION_DATASET = /^\d{2}-station-meteo-[a-z0-9-]+$/;
export const isStationDataset = (id) =>
  STATION_DATASET.test(String(id ?? '')) && !String(id).includes('archive');

/** The date fields of the two layouts, tried in this order. */
export const TIME_FIELDS = ['heure_de_paris', 'mm_dd_yy_hh_mm'];

const FIELDS = {
  temperature: ['temperature_en_degre_c'],
  humidity: ['humidite'],
  pressure: ['pression', 'pression_en_hpa'],
  rain: ['pluie', 'pluie_en_mm'],
  windSpeed: ['force_moyenne_du_vecteur_vent', 'force_moyenne_du_vecteur_de_vent'],
  gust: ['force_rafale_max', 'force_du_vecteur_de_vent_max'],
  windDirection: ['direction_du_vecteur_vent_moyen'],
  gustDirection: ['direction_du_vecteur_de_vent_max_en_degres'],
};

/** A finite number, or null. */
export function num(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** A date in ms, or null. */
export function time(value) {
  if (typeof value !== 'string' || value === '') {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

const first = (row, names) => {
  for (const name of names) {
    if (row[name] !== undefined && row[name] !== null) {
      return row[name];
    }
  }
  return null;
};

/** `value` when strictly between `low` and `high` (or equal to an inclusive bound), else null. */
const within = (value, low, high, { lowIncluded = true } = {}) =>
  value === null || value > high || value < low || (!lowIncluded && value === low) ? null : value;

/**
 * One record, in the units published to Gladys, or null when it carries no
 * real measurement (no date, or neither temperature nor humidity: a station
 * whose sensors are off sends only placeholders, its wind and rain zeros too).
 */
export function parseRow(row) {
  if (!row || typeof row !== 'object') {
    return null;
  }
  // `heure_utc` first: it says what it holds, should the portal ever put
  // the Paris time in `heure_de_paris` as its name promises.
  const at = time(first(row, ['heure_utc', ...TIME_FIELDS]));
  if (at === null) {
    return null;
  }
  const value = (key) => num(first(row, FIELDS[key]));
  // -50 °C and 0 % are the placeholders of a missing sensor.
  const temperature = within(value('temperature'), -40, 60);
  const humidity = within(value('humidity'), 0, 100, { lowIncluded: false });
  if (temperature === null && humidity === null) {
    return null;
  }
  const pascals = value('pressure');
  return {
    at,
    temperature,
    humidity,
    // In pascals; 900 hPa is the placeholder of a missing sensor.
    pressure: within(pascals === null ? null : pascals / 100, 900, 1100, { lowIncluded: false }),
    // Millimetres in the quarter of an hour.
    rain: within(value('rain'), 0, 100),
    windSpeed: within(value('windSpeed'), 0, 250),
    gust: within(value('gust'), 0, 300),
    windDirection: within(value('windDirection'), 0, 360),
    gustDirection: within(value('gustDirection'), 0, 360),
  };
}

/** The real measurements of a list of records, newest first, one per date. */
export function parseRows(rows) {
  const seen = new Set();
  return (Array.isArray(rows) ? rows : [])
    .map(parseRow)
    .filter(Boolean)
    .sort((a, b) => b.at - a.at)
    .filter((reading) => !seen.has(reading.at) && seen.add(reading.at));
}

/** "12 Station météo Toulouse Montaudran" → "Toulouse Montaudran". */
export function stationName(title, datasetId) {
  const fromTitle = String(title ?? '')
    .replace(/^\s*\d+\s*/, '')
    .replace(/^station\s+m[ée]t[ée]o\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const name =
    fromTitle ||
    String(datasetId ?? '')
      .replace(/^\d{2}-station-meteo-/, '')
      .replace(/-/g, ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The station number, from the dataset id ("12-station-…" → 12). */
export const stationNumber = (datasetId) => Number.parseInt(String(datasetId), 10);

/** Every page of a catalog or records query (100 per page, a few pages at most). */
async function pages(fetch, url, params) {
  const results = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({
      ...params,
      limit: String(PAGE),
      offset: String(page * PAGE),
    });
    const data = await getJson(fetch, `${url}?${query}`, { maxBytes: MAX_BODY_BYTES });
    const batch = Array.isArray(data?.results) ? data.results : null;
    if (!batch) {
      throw new HttpError(`${new URL(PORTAL).host}: unexpected answer`);
    }
    results.push(...batch);
    const total = num(data.total_count) ?? 0;
    if (batch.length < PAGE || results.length >= total) {
      return results;
    }
  }
  return results;
}

/** The station datasets of the catalog: `{ id, title, processedAt }[]`, by id. */
export async function listStations(fetch) {
  const results = await pages(fetch, API, {
    where: 'search("station meteo")',
    select: 'dataset_id,title,data_processed',
    order_by: 'dataset_id',
  });
  return results
    .filter((entry) => isStationDataset(entry?.dataset_id))
    .map((entry) => ({
      id: entry.dataset_id,
      title: String(entry.title ?? ''),
      processedAt: time(entry.data_processed),
    }));
}

/**
 * Position and kind of the stations: Map dataset id → `{ lat, lon, kind }`
 * (`kind` "ISS": every sensor; "TH": temperature and humidity only). The
 * list names a few spots per dataset: the one named like the dataset wins.
 */
export async function listPlaces(fetch) {
  const results = await pages(fetch, `${API}/${PLACES_DATASET}/records`, {
    select: 'id_nom,latitude,longitude,type_stati',
  });
  const places = new Map();
  for (const entry of results) {
    const id = String(entry?.id_nom ?? '').toLowerCase();
    const lat = num(entry?.latitude);
    const lon = num(entry?.longitude);
    if (!isStationDataset(id) || lat === null || lon === null) {
      continue;
    }
    places.set(id, { lat, lon, kind: entry.type_stati === 'TH' ? 'TH' : 'ISS' });
  }
  return places;
}

/**
 * The last 100 records of a station, newest first. `timeField` is the date
 * field of its layout when known; otherwise each one is tried (the portal
 * answers 400 to an unknown field). Resolves `{ rows, timeField }`.
 */
export async function readRows(fetch, datasetId, timeField = null) {
  const candidates = timeField ? [timeField] : TIME_FIELDS;
  let lastError = null;
  for (const field of candidates) {
    const query = new URLSearchParams({ order_by: `${field} desc`, limit: String(PAGE) });
    try {
      const data = await getJson(
        fetch,
        `${API}/${encodeURIComponent(datasetId)}/records?${query}`,
        { maxBytes: MAX_BODY_BYTES },
      );
      if (!Array.isArray(data?.results)) {
        throw new HttpError(`${new URL(PORTAL).host}: unexpected answer`);
      }
      return { rows: data.results, timeField: field };
    } catch (err) {
      lastError = err;
      // 400: not this layout, try the next one. Anything else is a real failure.
      if (err?.status !== 400 || timeField) {
        throw err;
      }
    }
  }
  throw lastError;
}
