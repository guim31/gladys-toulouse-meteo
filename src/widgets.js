// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.2+ for the chart).
//
// - stations: the stations added to Gladys, one status row each
//   ("Toulouse Montaudran" / "10,7 °C · 74 % · rafale 16 km/h"), blue while
//   it rains, grey when the station is faulty; below, the temperature of the
//   last 24 hours of the first four stations (hidden by a setting).
//
// Rows show the names given in Gladys. Values follow the user's units
// (metric or US). Budget of the core: 8 components; here 2 at most.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { TEXT, formatAge, formatNumber, say } from './messages.js';
import { temperatureSeries } from './readings.js';
import { REFRESH_MS } from './service.js';

export const MAX_ROWS = 10;
export const MAX_SERIES = 4;
const MAX_LABEL = 40;
const MAX_VALUE = 40;
const MAX_SERIES_NAME = 24;

const clip = (text, max) => {
  const value = String(text ?? '');
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
};

/** Converters to the user's unit system. */
export function unitsOf(units) {
  const us = units === 'us';
  return {
    temperature: (c) => (us ? (c * 9) / 5 + 32 : c),
    temperatureUnit: us ? '°F' : '°C',
    speed: (kmh) => (us ? kmh / 1.609344 : kmh),
    speedUnit: us ? 'mph' : 'km/h',
    rain: (mm) => (us ? mm / 25.4 : mm),
    rainUnit: us ? 'in' : 'mm',
    rainDecimals: us ? 2 : 1,
  };
}

/** The value of a status row. */
export function rowValue(summary, language, units) {
  if (!summary) {
    return say(TEXT, language, 'noData');
  }
  if (summary.fault) {
    return say(TEXT, language, 'fault', { age: formatAge(summary.ageMinutes, language) });
  }
  const u = unitsOf(units);
  const parts = [];
  if (summary.temperature !== null) {
    parts.push(
      `${formatNumber(u.temperature(summary.temperature), language)} ${u.temperatureUnit}`,
    );
  }
  if (summary.humidity !== null) {
    parts.push(`${formatNumber(summary.humidity, language, 0)} %`);
  }
  if (summary.rainToday > 0) {
    parts.push(
      say(TEXT, language, 'rain', {
        amount: `${formatNumber(u.rain(summary.rainToday), language, u.rainDecimals)} ${u.rainUnit}`,
      }),
    );
  } else if (summary.gust > 0) {
    parts.push(
      say(TEXT, language, 'gust', {
        speed: `${formatNumber(u.speed(summary.gust), language, 0)} ${u.speedUnit}`,
      }),
    );
  }
  return clip(parts.join(' · '), MAX_VALUE);
}

function rowColor(summary) {
  if (!summary || summary.fault) {
    return WIDGET_COLORS.NEUTRAL;
  }
  return summary.raining ? WIDGET_COLORS.INFO : WIDGET_COLORS.PRIMARY;
}

async function stationsContent(service, { settings, language, units }) {
  await service.firstReading();
  const lang = language ?? service.config.language;
  const ttl = REFRESH_MS / 1000;
  const watched = service.watched();
  const chosen = Array.isArray(settings?.stations) ? settings.stations.map(String) : [];
  const entries =
    chosen.length > 0
      ? chosen.map((id) => watched.find((entry) => entry.deviceId === id)).filter(Boolean)
      : watched;
  if (entries.length === 0) {
    const key = chosen.length > 0 ? 'gone' : 'noStation';
    return { ttl_seconds: ttl, components: [{ type: 'text', text: say(TEXT, lang, key) }] };
  }
  const rows = entries.slice(0, MAX_ROWS).map((entry) => {
    const found = service.lookup(entry.deviceId);
    return { entry, station: found?.station, summary: found?.summary ?? null };
  });
  const components = [
    {
      type: 'status',
      items: rows.map(({ entry, summary }) => ({
        label: clip(entry.name, MAX_LABEL),
        value: rowValue(summary, lang, units),
        color: rowColor(summary),
      })),
    },
  ];
  if (settings?.hide_chart !== true) {
    const u = unitsOf(units);
    const now = service.now();
    const series = rows
      .filter(({ station, summary }) => summary && !summary.fault && station?.readings)
      .slice(0, MAX_SERIES)
      .map(({ entry, station }) => ({
        name: clip(entry.name, MAX_SERIES_NAME),
        points: temperatureSeries(station.readings, now).map((p) => ({
          t: new Date(p.at).toISOString(),
          v: Math.round(u.temperature(p.value) * 10) / 10,
        })),
      }))
      .filter((serie) => serie.points.length > 1);
    if (series.length > 0) {
      components.push({
        type: 'chart',
        chart_type: 'line',
        title: say(TEXT, lang, 'chartTitle'),
        unit: u.temperatureUnit,
        series,
      });
    }
  }
  return { ttl_seconds: ttl, components };
}

export const WIDGETS = {
  stations: { get: stationsContent },
};
