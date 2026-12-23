# Toulouse Métropole weather

The **weather stations of Toulouse Métropole**, live in Gladys: temperature, humidity, pressure,
wind, gusts and rain measured every quarter of an hour in the streets and parks of the Toulouse
area. Open data, **no account, no key**.

Unofficial integration, not affiliated with Toulouse Métropole. No hardware involved: the portal
was checked live on 2026-12-23, not yet on many Gladys installations: feedback welcome.

## What you get

- One **device per station** you add: temperature, humidity, pressure, mean wind, gust, wind
  direction, rain rate, rain today, "raining", age of the last measurement and its time.
  Temperature-and-humidity stations get those two only.
- A **widget** "Weather stations": your stations on one row each (temperature, humidity, rain of
  the day or gust), blue while it rains, grey when a station is faulty, with the temperature of
  the last 24 hours.
- Two **scene triggers**: rain starts at a station, wind gust above a threshold.
- A **scene action**: the last measurement of a station, with a sentence ready to send or to
  speak.

## Requirements

- Gladys Assistant **5.3.0** or later.
- Internet access from Gladys: the data comes from the open data portal of Toulouse Métropole.
- A house with a position in Gladys (**Settings → Houses**) to sort the stations by distance
  (optional).

## Installation

1. In Gladys, open **Integrations → Install from GitHub**.
2. Paste the address `https://github.com/guim31/gladys-toulouse-meteo` and confirm. The install
   screen asks for access to the position of your houses: it only sorts the stations.
3. Open the integration once installed: the **Configuration** tab shows.

## Configuration

### Settings

| Setting  | Effect                                                                            |
| -------- | --------------------------------------------------------------------------------- |
| House    | stations are offered nearest to it first (empty: the first house with a position) |
| Language | language of the feature names and of the scene sentences (French by default)      |

Feature names are fixed when a station is added: pick the language first.

### Add stations

1. Open the **Discover** tab: the stations that sent a measurement in the last 24 hours show
   there, nearest first. Stations silent for longer are not offered; faulty ones (no measurement for 2 hours) come last.
2. Add the ones you want to Gladys. Their values arrive at once.

### Check

The **Status** action of the Configuration tab lists the stations offered with their distance and
last measurement, the stations silent for more than 24 hours, and the last error if any.

## Devices

| Feature          | Type                 | Unit   | Note                                                    |
| ---------------- | -------------------- | ------ | ------------------------------------------------------- |
| Temperature      | temperature sensor   | °C     | mean of the last 15 minutes                             |
| Humidity         | humidity sensor      | %      |                                                         |
| Pressure         | pressure sensor      | hPa    | at the station, not reduced to sea level                |
| Mean wind        | speed sensor         | km/h   | 15-minute mean, often 0 in town                         |
| Wind gust        | speed sensor         | km/h   | strongest gust of the last 15 minutes                   |
| Wind direction   | angle sensor         | °      | where the wind comes from; the gust's when no mean wind |
| Rain rate        | precipitation sensor | mm/h   | rain of the last 15 minutes, per hour                   |
| Rain today       | precipitation sensor | mm/day | since midnight in Toulouse                              |
| Raining          | rain sensor          |        | rain in the last 15 minutes                             |
| Measurement age  | duration             | min    | no history                                              |
| Last measurement | text                 |        | "23/12, 15:15", time in Toulouse, no history            |

A station without a measurement for **2 hours** is shown **faulty**: orange badge on the device,
grey row in the widget, `fault` output of the scene action at 1. Only its age and time keep updating, "raining" and the rain rate go back to 0, and the other values are no longer sent (Gladys shows them as old).

## Dashboard widget

**Weather stations**: one row per station added (10 at most), then the temperature of the last
24 hours of the first four. Settings: the stations shown (empty: all), hide the chart. Values
follow your units (metric or US).

## Scene triggers

| Trigger                     | Fires when                                                                | Variables                                   |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- |
| Rain starts at a station    | a station records rain after at least an hour without a drop              | station, rain rate (mm/h), temperature (°C) |
| Wind gust above a threshold | a gust reaches 40, 60, 80 or 100 km/h, and no gust of the hour before did | station, gust (km/h), gust direction (°)    |

Both can be limited to some stations (empty: any station added).

## Scene action

**Read a weather station**: the last measurement of a station. Outputs: a sentence ("Toulouse
Marengo: 10.1 °C, humidity 78 %, gusts at 11 km/h, 1.2 mm of rain today."), the station name,
temperature, humidity, pressure, mean wind, gust, wind direction, rain rate, rain today, raining
(1 or 0), measurement age in minutes and faulty (1 or 0); a value the station does not measure is 0. It fails (in red) when no station is
added, when the station was removed or when it never sent a measurement.

## Scene examples

- **Close the shutters when it rains**: trigger "Rain starts at a station" on the nearest station,
  then close the roof window.
- **Wind alert**: trigger "Wind gust above a threshold" at 60 km/h, then send the station and the
  gust in a message.
- **Morning weather**: every day at 7:00, "Read a weather station", then say its sentence on a
  speaker.

## Data and refresh

- Source: the open data portal of Toulouse Métropole (Opendatasoft), one dataset per station,
  under the Licence Ouverte 2.0 (Etalab). The stations belong to the urban heat island study
  network: about sixty, a dozen still sending.
- The stations send at :00, :15, :30 and :45; the integration reads the stations added at :04,
  :19, :34 and :49, one request each, and the list of stations every 6 hours.
- The portal allows 20,000 requests a day to an anonymous client: the integration uses about 100
  a day per station added.
- Values outside any plausible range (-50 °C, 0 %, 900 hPa: a missing sensor) are ignored.

## Troubleshooting

- **No station in the Discover tab**: run the Status action. If the portal does not answer, the
  Configuration tab says so; the integration tries again at every reading.
- **Stations in a strange order**: give your house a position in Gladys settings, or pick the
  house in the configuration.
- **A station is faulty**: it stopped sending (power, network, maintenance). Nothing to do on the
  Gladys side; pick a nearby station meanwhile.
- **Wind always at 0**: in town the anemometers are low and sheltered; the gust is more telling.

## Limitations

- Developed without the hardware (open data only): feedback welcome.
- The network is old: many stations stopped and come back irregularly.
- The pressure is the one measured at the station, its calibration varies between stations.
- The rain gauge counts 0.2 mm tips: the rain rate goes by steps of 0.8 mm/h.
- No forecast: measurements only.

## Credits

- Data: [Toulouse Métropole](https://data.toulouse-metropole.fr), Licence Ouverte 2.0 (Etalab).
- Integration by guim31, Apache 2.0 licence. Not affiliated with Toulouse Métropole.
