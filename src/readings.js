// -----------------------------------------------------------------------------
// What a station shows now, from its last records (src/ods.js parseRows):
// the last measurement, its age, the rain of the day and the events the
// scene triggers watch (rain starting, gust above a threshold).
//
// A record dated hh:mm covers the quarter of an hour that ends then. The day
// is the day in Toulouse (Europe/Paris), whatever the time zone of Gladys.
// -----------------------------------------------------------------------------

export const SOURCE_TIMEZONE = 'Europe/Paris';
export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const SLOT_MINUTES = 15;

// No record for this long: the station is shown as faulty.
export const FAULT_MINUTES = 120;
// Offered in the Discover tab only when its last record is younger than this.
export const LIVE_HOURS = 24;
// The gust thresholds of the "gust above" trigger, in km/h (scene filters
// only compare for equality: one event per threshold crossed).
export const GUST_THRESHOLDS = [40, 60, 80, 100];
// Rain "starts" after this long without a drop.
export const DRY_MINUTES = 60;

const parts = (ms) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: SOURCE_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value]),
  );

/** The start of the day in Toulouse that contains `ms`. */
export function dayStart(ms) {
  const p = parts(ms);
  const elapsed = (Number(p.hour) * 60 + Number(p.minute)) * MINUTE + Number(p.second) * 1000;
  const guess = ms - (ms % 1000) - elapsed;
  // A change of time (DST) during the day moves midnight by an hour.
  const check = parts(guess);
  return check.hour === '00' ? guess : guess + (check.hour === '23' ? HOUR : -HOUR);
}

const round = (value, decimals = 1) =>
  value === null || value === undefined
    ? null
    : Math.round(value * 10 ** decimals) / 10 ** decimals;

/**
 * The state of a station.
 * @param {Array} readings parseRows() output, newest first
 * @param {number} now
 */
export function summarize(readings, now) {
  const latest = readings[0] ?? null;
  if (!latest) {
    return null;
  }
  const midnight = dayStart(now);
  const ageMinutes = Math.max(0, Math.floor((now - latest.at) / MINUTE));
  const fault = ageMinutes > FAULT_MINUTES;
  // Before the first record of the day (the portal lags a few minutes), the
  // day has no rain yet; a faulty station's day is unknown.
  const rainToday =
    latest.at >= midnight
      ? round(
          readings
            .filter((r) => r.at > midnight && r.at <= now && r.rain !== null)
            .reduce((sum, r) => sum + r.rain, 0),
        )
      : fault
        ? null
        : 0;
  // The mean wind of a city station is often 0 while gusts blow: the
  // direction is then the one of the gust.
  const windDirection =
    latest.windSpeed > 0 && latest.windDirection !== null
      ? latest.windDirection
      : latest.gust > 0
        ? latest.gustDirection
        : null;
  return {
    at: latest.at,
    ageMinutes,
    fault,
    temperature: round(latest.temperature),
    humidity: round(latest.humidity, 0),
    pressure: round(latest.pressure),
    windSpeed: round(latest.windSpeed),
    gust: round(latest.gust),
    windDirection: windDirection === null ? null : Math.round(windDirection) % 360,
    // Millimetres per hour, averaged over the last quarter of an hour.
    rainRate: latest.rain === null ? null : round(latest.rain * (60 / SLOT_MINUTES)),
    raining: latest.rain === null ? null : latest.rain > 0 ? 1 : 0,
    rainToday,
  };
}

/** The readings of the hour before `reading` (excluded), within `readings`. */
const hourBefore = (readings, reading, minutes) =>
  readings.filter((r) => r.at < reading.at && r.at >= reading.at - minutes * MINUTE);

// Records older than this when they arrive (a backlog after a gap) fire nothing.
export const EVENT_MAX_AGE_MINUTES = 30;

/**
 * The trigger events of the records newer than `since`, oldest first:
 * `{ key: 'rain_started', reading }` when rain falls after an hour without a
 * drop, `{ key: 'gust_above', threshold, reading }` when a gust reaches a
 * threshold that no gust of the hour before reached. One event per kind and
 * threshold at most. A record older than 30 minutes at `now` fires nothing
 * (a backlog), and rain only "starts" when the hour before has records.
 */
export function eventsSince(readings, since, now = null) {
  const oldest = now === null ? -Infinity : now - EVENT_MAX_AGE_MINUTES * MINUTE;
  const fresh = readings.filter((r) => r.at > since && r.at >= oldest).sort((a, b) => a.at - b.at);
  const events = [];
  let rained = false;
  const crossed = new Set();
  for (const reading of fresh) {
    const before = hourBefore(readings, reading, DRY_MINUTES);
    if (!rained && reading.rain > 0 && before.length > 0 && before.every((r) => !(r.rain > 0))) {
      rained = true;
      events.push({ key: 'rain_started', reading });
    }
    if (reading.gust !== null) {
      const previousMax = Math.max(0, ...before.map((r) => r.gust ?? 0));
      for (const threshold of GUST_THRESHOLDS) {
        if (!crossed.has(threshold) && reading.gust >= threshold && previousMax < threshold) {
          crossed.add(threshold);
          events.push({ key: 'gust_above', threshold, reading });
        }
      }
    }
  }
  return events;
}

/** The temperatures of the last 24 hours, oldest first, for a chart. */
export function temperatureSeries(readings, now) {
  return readings
    .filter((r) => r.temperature !== null && r.at > now - 24 * HOUR && r.at <= now)
    .sort((a, b) => a.at - b.at)
    .map((r) => ({ at: r.at, value: r.temperature }));
}

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
