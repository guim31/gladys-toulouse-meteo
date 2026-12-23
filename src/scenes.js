// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// - get_weather: the last measurement of a station added to Gladys, as
//   numbers for a "Continue only if" step and as a sentence ready for a
//   message or a speaker ("Toulouse Montaudran : 10,7 °C, humidité 74 %,
//   rafales à 16 km/h.").
//
// A scene action does not receive the user's language: the sentence follows
// the `language` of the configuration. Outputs are numbers, never booleans:
// the core's "Continue only if" compares with ===. A failure (no station, no
// measurement yet) is thrown, so Gladys shows it in red.
// -----------------------------------------------------------------------------

import { ActionFailure, TEXT, formatAge, formatNumber, render, say } from './messages.js';

const firstId = (value) => String((Array.isArray(value) ? value[0] : value) ?? '');

/** The sentence describing a station's last measurement. */
export function weatherSentence(name, summary, language) {
  if (summary.fault) {
    return say(TEXT, language, 'sentenceFault', {
      name,
      age: formatAge(summary.ageMinutes, language),
    });
  }
  const number = (value, unit, decimals = 1) =>
    value === null ? '—' : `${formatNumber(value, language, decimals)} ${unit}`;
  return say(TEXT, language, 'sentence', {
    name,
    temperature: number(summary.temperature, '°C'),
    humidity: number(summary.humidity, '%', 0),
    wind:
      summary.gust > 0
        ? say(TEXT, language, 'sentenceWind', { speed: number(summary.gust, 'km/h', 0) })
        : '',
    rain:
      summary.rainToday > 0
        ? say(TEXT, language, 'sentenceRain', { mm: formatNumber(summary.rainToday, language) })
        : '',
  });
}

export const SCENE_ACTIONS = {
  async get_weather(service, { fields }) {
    const language = service.config.language;
    // Asked right at start: the first reading, not "no data".
    await service.firstReading();
    if (service.watched().length === 0) {
      throw new ActionFailure(render(TEXT, 'noStation'));
    }
    const found = service.lookup(firstId(fields?.station));
    if (!found) {
      throw new ActionFailure(render(TEXT, 'gone'));
    }
    const name = found.entry.name || found.station.name;
    const { summary } = found;
    if (!summary) {
      throw new ActionFailure(render(TEXT, 'noDataLong', { name }));
    }
    const zero = (value) => value ?? 0;
    return {
      sentence: weatherSentence(name, summary, language),
      station_name: name,
      temperature: zero(summary.temperature),
      humidity: zero(summary.humidity),
      pressure: zero(summary.pressure),
      wind_speed: zero(summary.windSpeed),
      wind_gust: zero(summary.gust),
      wind_direction: zero(summary.windDirection),
      rain_rate: zero(summary.rainRate),
      rain_today: zero(summary.rainToday),
      raining: zero(summary.raining),
      age_minutes: summary.ageMinutes,
      fault: summary.fault ? 1 : 0,
    };
  },
};
