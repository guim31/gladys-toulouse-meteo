# Gladys Toulouse Métropole weather

External integration for [Gladys Assistant](https://gladysassistant.com): the
**weather stations of Toulouse Métropole**, live in Gladys. Temperature,
humidity, pressure, wind, gusts and rain, measured every quarter of an hour in
the streets and parks of the Toulouse area and published in open data. **No
account, no key.**

Unofficial: not affiliated with Toulouse Métropole. Developed without the
hardware (open data only): the portal was checked live on 2026-12-23, not yet
on many Gladys installations: feedback welcome.

User documentation: [English](docs/en.md) · [français](docs/fr.md) ·
[Deutsch](docs/de.md) · [español](docs/es.md).

## What you get in Gladys

| Kind                 | Content                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Devices              | one per station added: temperature, humidity, pressure, wind, gust, direction, rain rate and of the day, raining, measurement age and time |
| Dashboard widget     | "Weather stations": one row per station, blue when it rains, grey when faulty, and a 24-hour temperature chart                             |
| Scene triggers       | rain starts at a station, wind gust above 40/60/80/100 km/h                                                                                |
| Scene action         | the last measurement of a station: numbers and a sentence ready to send                                                                    |
| Configuration action | status: stations offered with their distance, silent stations, errors                                                                      |

Requires Gladys **5.3.0** or later.

## Installation

In Gladys: **Integrations → Install from GitHub**, then
`https://github.com/guim31/gladys-toulouse-meteo`. The integration asks for
the position of your houses (`location`), only to sort the stations by
distance. Add your stations from the **Discover** tab.

## How it works

- The Opendatasoft portal of Toulouse Métropole (Explore API v2.1, no key)
  holds one dataset per station (`12-station-meteo-toulouse-montaudran`…)
  plus their archives, and the list of stations in place with their position
  and kind (`stations-meteo-en-place`).
- Discovery (start, Discover tab, every 6 hours): the catalog, the positions,
  then the last 100 records of each station the catalog says was updated
  within a day. A station is offered when its last real measurement is less
  than 24 hours old, nearest to the house first.
- Reading: every quarter of an hour (at :04, :19, :34, :49, two minutes after
  the stations send), the last 100 records of each station added, one request
  each. The rain of the day, the rain rate and the trigger events come from
  those records; Gladys never polls (`should_poll: false`).
- About 100 requests a day per station added; the portal allows 20,000 a day
  to an anonymous client.
- A station without a measurement for 2 hours gets a "degraded" badge
  (`publishTransports`); the portal down sets the connection status.
- Nothing is stored in `/data`.

## Limitations

- The network is an urban heat island study network: about sixty stations,
  a dozen still sending, many of them irregularly.
- Two record layouts exist; the "LIFE" ones send placeholders (-50 °C, 0 %,
  900 hPa) when a sensor is missing: they are ignored.
- The pressure is the station pressure, not reduced to sea level, and its
  calibration varies between stations.
- No forecast, measurements only.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the SDK's fake Gladys and the real answers of the
portal captured on 2026-12-23 (`test/fixtures/ods`), with a manual clock:
they never touch the network.

## Credits

- Data: [Toulouse Métropole](https://data.toulouse-metropole.fr), under the
  Licence Ouverte 2.0 (Etalab).
- Cover: the Toulouse Métropole logo, from
  [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Logo_Toulouse_M%C3%A9tropole.svg)
  (public domain there), trademark of Toulouse Métropole.
- Built from the official
  [integration template](https://github.com/GladysAssistant/integration-template-js)
  and SDK of Gladys Assistant.

## License

Apache 2.0, see [LICENSE](LICENSE). Not affiliated with Toulouse Métropole.
