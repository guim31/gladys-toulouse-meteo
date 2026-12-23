// -----------------------------------------------------------------------------
// Texts sent from the container (feature names, action messages, widget
// contents, scene outputs), in the four languages of the Gladys interface.
// Entries are strings or functions of one parameter object. German says "du",
// Spanish "usted". Brand and place names never translate.
// -----------------------------------------------------------------------------

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

export const PORTAL_DOWN = {
  en: 'The Toulouse Métropole open data portal does not answer.',
  fr: 'Le portail open data de Toulouse Métropole ne répond pas.',
  de: 'Das Open-Data-Portal von Toulouse Métropole antwortet nicht.',
  es: 'El portal de datos abiertos de Toulouse Métropole no responde.',
};

// Feature names, frozen when the device is created (configured language).
export const NAMES = {
  en: {
    temperature: 'Temperature',
    humidity: 'Humidity',
    pressure: 'Pressure',
    wind_speed: 'Mean wind',
    wind_gust: 'Wind gust',
    wind_direction: 'Wind direction',
    rain_rate: 'Rain rate',
    rain_today: 'Rain today',
    raining: 'Raining',
    data_age: 'Measurement age',
    last_measurement: 'Last measurement',
  },
  fr: {
    temperature: 'Température',
    humidity: 'Humidité',
    pressure: 'Pression',
    wind_speed: 'Vent moyen',
    wind_gust: 'Rafale',
    wind_direction: 'Direction du vent',
    rain_rate: 'Intensité de pluie',
    rain_today: 'Pluie du jour',
    raining: 'Pluie en cours',
    data_age: 'Âge de la mesure',
    last_measurement: 'Dernière mesure',
  },
  de: {
    temperature: 'Temperatur',
    humidity: 'Luftfeuchtigkeit',
    pressure: 'Luftdruck',
    wind_speed: 'Mittlerer Wind',
    wind_gust: 'Windböe',
    wind_direction: 'Windrichtung',
    rain_rate: 'Regenintensität',
    rain_today: 'Regen heute',
    raining: 'Es regnet',
    data_age: 'Alter der Messung',
    last_measurement: 'Letzte Messung',
  },
  es: {
    temperature: 'Temperatura',
    humidity: 'Humedad',
    pressure: 'Presión',
    wind_speed: 'Viento medio',
    wind_gust: 'Racha de viento',
    wind_direction: 'Dirección del viento',
    rain_rate: 'Intensidad de lluvia',
    rain_today: 'Lluvia de hoy',
    raining: 'Está lloviendo',
    data_age: 'Antigüedad de la medida',
    last_measurement: 'Última medida',
  },
};

export const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };

/** A number in the language's format ("10,7" in French), `decimals` at most. */
export const formatNumber = (value, language, decimals = 1) =>
  new Intl.NumberFormat(LOCALES[language] ?? LOCALES.en, {
    maximumFractionDigits: decimals,
  }).format(value);

/** "23/12 15:15": the time of a record in Toulouse. */
export const formatTime = (ms, language) =>
  new Intl.DateTimeFormat(LOCALES[language] ?? LOCALES.en, {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(ms));

/** "23/12": a day in Toulouse. */
export const formatDay = (ms, language) =>
  new Intl.DateTimeFormat(LOCALES[language] ?? LOCALES.en, {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(ms));

/** "45 min", "3 h", "2 d": the age of a measurement, rounded down. */
export function formatAge(minutes, language) {
  const t = TEXT[language] ?? TEXT.en;
  if (minutes < 60) {
    return t.minutes({ n: minutes });
  }
  if (minutes < 48 * 60) {
    return t.hours({ n: Math.floor(minutes / 60) });
  }
  return t.days({ n: Math.floor(minutes / 1440) });
}

// Widget and scene texts.
export const TEXT = {
  en: {
    minutes: ({ n }) => `${n} min`,
    hours: ({ n }) => `${n} h`,
    days: ({ n }) => `${n} d`,
    noStation: 'Add a station from the Discover tab of the integration first.',
    gone: 'This station is no longer in Gladys.',
    noData: 'No measurement yet',
    noDataLong: ({ name }) => `${name}: no measurement received yet.`,
    fault: ({ age }) => `Faulty · ${age}`,
    rain: ({ amount }) => `rain ${amount}`,
    gust: ({ speed }) => `gust ${speed}`,
    chartTitle: 'Temperature over 24 h',
    sentence: ({ name, temperature, humidity, wind, rain }) =>
      `${name}: ${temperature}, humidity ${humidity}${wind}${rain}.`,
    sentenceWind: ({ speed }) => `, gusts at ${speed}`,
    sentenceRain: ({ mm }) => `, ${mm} mm of rain today`,
    sentenceFault: ({ name, age }) => `${name}: no measurement for ${age}.`,
  },
  fr: {
    minutes: ({ n }) => `${n} min`,
    hours: ({ n }) => `${n} h`,
    days: ({ n }) => `${n} j`,
    noStation: "Ajoutez d'abord une station depuis l'onglet Découverte de l'intégration.",
    gone: "Cette station n'est plus dans Gladys.",
    noData: 'Pas encore de mesure',
    noDataLong: ({ name }) => `${name} : aucune mesure reçue pour l'instant.`,
    fault: ({ age }) => `En défaut · ${age}`,
    rain: ({ amount }) => `pluie ${amount}`,
    gust: ({ speed }) => `rafale ${speed}`,
    chartTitle: 'Température sur 24 h',
    sentence: ({ name, temperature, humidity, wind, rain }) =>
      `${name} : ${temperature}, humidité ${humidity}${wind}${rain}.`,
    sentenceWind: ({ speed }) => `, rafales à ${speed}`,
    sentenceRain: ({ mm }) => `, ${mm} mm de pluie aujourd'hui`,
    sentenceFault: ({ name, age }) => `${name} : aucune mesure depuis ${age}.`,
  },
  de: {
    minutes: ({ n }) => `${n} min`,
    hours: ({ n }) => `${n} h`,
    days: ({ n }) => `${n} T.`,
    noStation: 'Füge zuerst eine Station im Tab „Entdecken“ der Integration hinzu.',
    gone: 'Diese Station ist nicht mehr in Gladys.',
    noData: 'Noch keine Messung',
    noDataLong: ({ name }) => `${name}: noch keine Messung empfangen.`,
    fault: ({ age }) => `Gestört · ${age}`,
    rain: ({ amount }) => `Regen ${amount}`,
    gust: ({ speed }) => `Böe ${speed}`,
    chartTitle: 'Temperatur über 24 h',
    sentence: ({ name, temperature, humidity, wind, rain }) =>
      `${name}: ${temperature}, Luftfeuchtigkeit ${humidity}${wind}${rain}.`,
    sentenceWind: ({ speed }) => `, Böen mit ${speed}`,
    sentenceRain: ({ mm }) => `, ${mm} mm Regen heute`,
    sentenceFault: ({ name, age }) => `${name}: keine Messung seit ${age}.`,
  },
  es: {
    minutes: ({ n }) => `${n} min`,
    hours: ({ n }) => `${n} h`,
    days: ({ n }) => `${n} d`,
    noStation: 'Añada primero una estación desde la pestaña Descubrir de la integración.',
    gone: 'Esta estación ya no está en Gladys.',
    noData: 'Aún no hay medidas',
    noDataLong: ({ name }) => `${name}: aún no se ha recibido ninguna medida.`,
    fault: ({ age }) => `Averiada · ${age}`,
    rain: ({ amount }) => `lluvia ${amount}`,
    gust: ({ speed }) => `racha ${speed}`,
    chartTitle: 'Temperatura en 24 h',
    sentence: ({ name, temperature, humidity, wind, rain }) =>
      `${name}: ${temperature}, humedad ${humidity}${wind}${rain}.`,
    sentenceWind: ({ speed }) => `, rachas de ${speed}`,
    sentenceRain: ({ mm }) => `, ${mm} mm de lluvia hoy`,
    sentenceFault: ({ name, age }) => `${name}: sin medidas desde hace ${age}.`,
  },
};

// The per-device badge of a station without a recent record.
export const STALE = {
  en: ({ age }) => `No measurement for ${age}.`,
  fr: ({ age }) => `Aucune mesure depuis ${age}.`,
  de: ({ age }) => `Keine Messung seit ${age}.`,
  es: ({ age }) => `Sin medidas desde hace ${age}.`,
};

// Report of the "Status" action of the Configuration tab.
export const REPORTS = {
  en: {
    noPlaces: 'The list of stations in place could not be read: nothing offered until it is.',
    noHouse: 'No Gladys house with a position: the stations are sorted by number.',
    house: ({ name }) => `Distances from the house "${name}".`,
    offered: ({ count }) => `${count} station(s) up to date offered in the Discover tab:`,
    station: ({ name, distance, time }) => `- ${name}${distance}, last measurement ${time}`,
    silent: ({ count }) => `${count} station(s) silent for more than 24 hours, not offered:`,
    silentStation: ({ name, day }) => `- ${name}, last data ${day}`,
    older: ({ count }) => `${count} other station(s) stopped for more than 30 days.`,
    watched: ({ count }) => `${count} station(s) added to Gladys.`,
    error: ({ error }) => `Last error: ${error}`,
    waiting: 'The catalog of the portal has not been read yet.',
  },
  fr: {
    noPlaces: "La liste des stations en place n'a pas pu être lue : rien n'est proposé d'ici là.",
    noHouse: 'Aucune maison Gladys avec une position : les stations sont triées par numéro.',
    house: ({ name }) => `Distances depuis la maison « ${name} ».`,
    offered: ({ count }) => `${count} station(s) à jour proposée(s) dans l'onglet Découverte :`,
    station: ({ name, distance, time }) => `- ${name}${distance}, dernière mesure ${time}`,
    silent: ({ count }) => `${count} station(s) muette(s) depuis plus de 24 h, non proposée(s) :`,
    silentStation: ({ name, day }) => `- ${name}, dernières données le ${day}`,
    older: ({ count }) => `${count} autre(s) station(s) arrêtée(s) depuis plus de 30 jours.`,
    watched: ({ count }) => `${count} station(s) ajoutée(s) à Gladys.`,
    error: ({ error }) => `Dernière erreur : ${error}`,
    waiting: "Le catalogue du portail n'a pas encore été lu.",
  },
  de: {
    noPlaces:
      'Die Liste der aufgestellten Stationen war nicht lesbar: bis dahin wird nichts angeboten.',
    noHouse: 'Kein Gladys-Zuhause mit Position: die Stationen sind nach Nummer sortiert.',
    house: ({ name }) => `Entfernungen vom Zuhause „${name}“.`,
    offered: ({ count }) => `${count} aktuelle Station(en) im Tab „Entdecken“ angeboten:`,
    station: ({ name, distance, time }) => `- ${name}${distance}, letzte Messung ${time}`,
    silent: ({ count }) => `${count} Station(en) seit über 24 h stumm, nicht angeboten:`,
    silentStation: ({ name, day }) => `- ${name}, letzte Daten am ${day}`,
    older: ({ count }) => `${count} weitere Station(en) seit über 30 Tagen außer Betrieb.`,
    watched: ({ count }) => `${count} Station(en) zu Gladys hinzugefügt.`,
    error: ({ error }) => `Letzter Fehler: ${error}`,
    waiting: 'Der Katalog des Portals wurde noch nicht gelesen.',
  },
  es: {
    noPlaces:
      'No se pudo leer la lista de estaciones instaladas: no se propone nada hasta entonces.',
    noHouse: 'Ninguna casa de Gladys con posición: las estaciones se ordenan por número.',
    house: ({ name }) => `Distancias desde la casa «${name}».`,
    offered: ({ count }) => `${count} estación(es) al día propuesta(s) en la pestaña Descubrir:`,
    station: ({ name, distance, time }) => `- ${name}${distance}, última medida ${time}`,
    silent: ({ count }) =>
      `${count} estación(es) sin datos desde hace más de 24 h, no propuesta(s):`,
    silentStation: ({ name, day }) => `- ${name}, últimos datos el ${day}`,
    older: ({ count }) => `${count} estación(es) más detenida(s) desde hace más de 30 días.`,
    watched: ({ count }) => `${count} estación(es) añadida(s) a Gladys.`,
    error: ({ error }) => `Último error: ${error}`,
    waiting: 'Aún no se ha leído el catálogo del portal.',
  },
};

/** One text of a table in a language, falling back to English. */
export function say(table, language, key, params = {}) {
  const entry = table[language]?.[key] ?? table.en[key];
  return typeof entry === 'function' ? entry(params) : entry;
}

/** The same text in every language of the table: `{ en, fr, de, es }`. */
export function render(table, key, params = {}) {
  return Object.fromEntries(
    Object.keys(table).map((language) => [language, say(table, language, key, params)]),
  );
}

/** Joins rendered messages, language by language, one per line. */
export function lines(...messages) {
  const present = messages.filter((message) => message !== null && message !== undefined);
  const languages = Object.keys(present[0] ?? { en: '' });
  return Object.fromEntries(
    languages.map((language) => [language, present.map((message) => message[language]).join('\n')]),
  );
}

/** A failure shown in red by Gladys, with its message in the four languages. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}
