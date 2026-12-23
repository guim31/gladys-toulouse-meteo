// -----------------------------------------------------------------------------
// The Gladys device of a station and its states:
//
//   temperature       temperature-sensor/decimal  °C
//   humidity          humidity-sensor/decimal     %
//   pressure          pressure-sensor/decimal     hPa (at the station)    ISS
//   wind_speed        speed-sensor/decimal        km/h, 15-minute mean    ISS
//   wind_gust         speed-sensor/decimal        km/h, 15-minute max     ISS
//   wind_direction    angle-sensor/integer        ° the wind comes from   ISS
//   rain_rate         precipitation-sensor        mm/h, last 15 minutes   ISS
//   rain_today        precipitation-sensor        mm since midnight       ISS
//   raining           rain-sensor/binary          rain in the last 15 min ISS
//   data_age          duration/integer            minutes since the last record
//   last_measurement  text/text                   "23/12 15:15" (fr), in Toulouse
//
// A faulty station (2 hours without a record) only updates its age and
// time, and clears "raining" and the rain rate.
//
// "ISS" stations carry every sensor, "TH" ones temperature and humidity only
// (kind given by the portal's list of stations). Read-only, no polling: the
// integration reads the portal on its own timer (src/service.js). The
// platform id is the dataset id, unique and stable (two stations share a
// number). Feature keys are forever: add new ones, never rename one.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
} from '@gladysassistant/integration-sdk';
import { NAMES, formatTime } from './messages.js';

export const STATION_TYPE = 'station';
export const MAX_AGE_MINUTES = 100000;

export const FEATURES = [
  {
    key: 'temperature',
    category: C.TEMPERATURE_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.CELSIUS,
    min: -40,
    max: 60,
    read: (s) => s.temperature,
  },
  {
    key: 'humidity',
    category: C.HUMIDITY_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.PERCENT,
    min: 0,
    max: 100,
    read: (s) => s.humidity,
  },
  {
    key: 'pressure',
    category: C.PRESSURE_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.HECTO_PASCAL,
    min: 900,
    max: 1100,
    full: true,
    read: (s) => s.pressure,
  },
  {
    key: 'wind_speed',
    category: C.SPEED_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.KILOMETER_PER_HOUR,
    min: 0,
    max: 250,
    full: true,
    read: (s) => s.windSpeed,
  },
  {
    key: 'wind_gust',
    category: C.SPEED_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.KILOMETER_PER_HOUR,
    min: 0,
    max: 300,
    full: true,
    read: (s) => s.gust,
  },
  {
    key: 'wind_direction',
    category: C.ANGLE_SENSOR,
    type: T.SENSOR.INTEGER,
    unit: U.DEGREE,
    min: 0,
    max: 359,
    full: true,
    read: (s) => s.windDirection,
  },
  {
    key: 'rain_rate',
    category: C.PRECIPITATION_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.MILLIMETER_PER_HOUR,
    min: 0,
    max: 400,
    full: true,
    read: (s) => s.rainRate,
  },
  {
    key: 'rain_today',
    category: C.PRECIPITATION_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.MILLIMETER_PER_DAY,
    min: 0,
    max: 500,
    full: true,
    read: (s) => s.rainToday,
  },
  {
    key: 'raining',
    category: C.RAIN_SENSOR,
    type: T.SENSOR.BINARY,
    min: 0,
    max: 1,
    full: true,
    read: (s) => s.raining,
  },
  {
    // Grows between two records: no history, it would only repeat the dates
    // of the other features.
    key: 'data_age',
    category: C.DURATION,
    type: T.DURATION.INTEGER,
    unit: U.MINUTES,
    min: 0,
    max: MAX_AGE_MINUTES,
    keepHistory: false,
    read: (s) => Math.min(MAX_AGE_MINUTES, s.ageMinutes),
  },
  {
    key: 'last_measurement',
    category: C.TEXT,
    type: T.TEXT.TEXT,
    min: 0,
    max: 0,
    keepHistory: false,
    text: true,
    read: (s, language) => formatTime(s.at, language),
  },
];

const FAULT_ZERO = new Set(['raining', 'rain_rate']);
const FAULT_KEYS = new Set(['data_age', 'last_measurement', ...FAULT_ZERO]);

/** The feature keys of a station of this kind ("ISS" or "TH"). */
export const featureKeys = (kind) =>
  FEATURES.filter((feature) => kind !== 'TH' || !feature.full).map((feature) => feature.key);

export const stationIds = (gladys, datasetId) => gladys.externalIds(STATION_TYPE, datasetId);

/**
 * The device of a station.
 * @param {object} gladys
 * @param {{ id: string, name: string, kind: string }} station
 * @param {string} language
 */
export function buildStationDevice(gladys, station, language) {
  const ids = stationIds(gladys, station.id);
  const names = NAMES[language] ?? NAMES.en;
  const keys = new Set(featureKeys(station.kind));
  return {
    name: station.name.slice(0, 80),
    external_id: ids.device,
    model: 'Toulouse Métropole',
    should_poll: false,
    params: [{ name: 'dataset', value: station.id }],
    features: FEATURES.filter((feature) => keys.has(feature.key)).map((feature) => ({
      name: names[feature.key],
      external_id: ids.feature(feature.key),
      category: feature.category,
      type: feature.type,
      ...(feature.unit ? { unit: feature.unit } : {}),
      min: feature.min,
      max: feature.max,
      read_only: true,
      has_feedback: false,
      keep_history: feature.keepHistory ?? true,
    })),
  };
}

/**
 * The states of a station. A value the last record does not give is not
 * published: the last known one stays.
 */
export function stationStates(gladys, station, summary, language, created = null) {
  if (!summary) {
    return [];
  }
  const ids = stationIds(gladys, station.id);
  // The features of the device as added in Gladys win over the kind known now.
  const keys = created
    ? new Set(
        created
          .filter((id) => id.startsWith(`${ids.device}:`))
          .map((id) => id.slice(ids.device.length + 1)),
      )
    : new Set(featureKeys(station.kind));
  return (
    FEATURES.filter((feature) => keys.has(feature.key))
      // A faulty station: its age and time only (the other values are not sent
      // again, so they age in Gladys), and no rain claimed any more.
      .filter((feature) => !summary.fault || FAULT_KEYS.has(feature.key))
      .map((feature) => ({
        feature,
        value: summary.fault && FAULT_ZERO.has(feature.key) ? 0 : feature.read(summary, language),
      }))
      .filter(({ value }) => value !== null && value !== undefined && value !== '')
      .map(({ feature, value }) => ({
        device_feature_external_id: ids.feature(feature.key),
        // A text feature takes a string `text`, the others a number `state`.
        ...(feature.text ? { text: value } : { state: value }),
      }))
  );
}
