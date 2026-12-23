# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- The weather stations of Toulouse Métropole, from the open data portal, no
  account or key: the stations that sent a measurement in the last 24 hours
  are offered in the Discover tab, nearest to the Gladys house first.
- One device per station: temperature, humidity, pressure, mean wind, gust,
  wind direction, rain rate, rain today, raining, measurement age and time
  (temperature and humidity only for the "TH" stations), read every quarter of
  an hour.
- A "degraded" badge on a station without a measurement for 2 hours.
- Scene triggers: rain starts at a station, wind gust above 40, 60, 80 or
  100 km/h.
- Scene action: the last measurement of a station, with a sentence ready to
  send or to say.
- Dashboard widget: the stations on one row each, and the temperature of the
  last 24 hours.
- Configuration action: status (stations offered with their distance, silent
  stations, errors).
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-toulouse-meteo/commits/main
