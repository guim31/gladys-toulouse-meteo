# Wetter Toulouse Métropole

Die **Wetterstationen von Toulouse Métropole**, live in Gladys: Temperatur, Luftfeuchtigkeit,
Luftdruck, Wind, Böen und Regen, jede Viertelstunde in den Straßen und Parks des Großraums
Toulouse gemessen. Offene Daten, **kein Konto, kein Schlüssel**.

Inoffizielle Integration, keine Verbindung zu Toulouse Métropole. Keine Hardware im Spiel: Das
Portal wurde am 23.12.2026 live geprüft, aber noch auf wenigen Gladys-Installationen: Rückmeldungen
sind willkommen.

## Was du bekommst

- Ein **Gerät pro hinzugefügter Station**: Temperatur, Luftfeuchtigkeit, Luftdruck, mittlerer Wind,
  Böe, Windrichtung, Regenintensität, Regen heute, „Es regnet“, Alter der letzten Messung und ihre
  Uhrzeit. Temperatur-Feuchte-Stationen haben nur diese beiden Werte.
- Ein **Widget** „Wetterstationen“: deine Stationen in je einer Zeile (Temperatur, Feuchte, Regen
  des Tages oder Böe), blau bei Regen, grau bei einer gestörten Station, mit der Temperatur der
  letzten 24 Stunden.
- Zwei **Szenen-Auslöser**: Regen beginnt an einer Station, Windböe über einem Schwellenwert.
- Eine **Szenen-Aktion**: die letzte Messung einer Station, mit einem Satz zum Senden oder
  Sprechen.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer.
- Internetzugang von Gladys aus: Die Daten kommen aus dem Open-Data-Portal von Toulouse
  Métropole.
- Ein Zuhause mit Position in Gladys (**Einstellungen → Häuser**), um die Stationen nach
  Entfernung zu sortieren (optional).

## Installation

1. Öffne in Gladys **Integrationen → Von GitHub installieren**.
2. Füge die Adresse `https://github.com/guim31/gladys-toulouse-meteo` ein und bestätige. Der
   Installationsbildschirm fragt nach dem Zugriff auf die Position deiner Häuser: Er dient nur zum
   Sortieren der Stationen.
3. Öffne die Integration nach der Installation: Der Tab **Konfiguration** erscheint.

## Konfiguration

### Einstellungen

| Einstellung | Wirkung                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------ |
| Zuhause     | die Stationen werden nach Entfernung dazu angeboten (leer: das erste Zuhause mit Position) |
| Sprache     | Sprache der Funktionsnamen und der Szenensätze (standardmäßig Französisch)                 |

Die Funktionsnamen werden beim Hinzufügen einer Station festgelegt: Wähle zuerst die Sprache.

### Stationen hinzufügen

1. Öffne den Tab **Entdecken**: Dort stehen die Stationen, die in den letzten 24 Stunden eine
   Messung gesendet haben, die nächste zuerst. Länger stumme Stationen werden nicht angeboten; gestörte (seit 2 Stunden ohne Messung) stehen am Ende.
2. Füge die gewünschten zu Gladys hinzu. Die Werte kommen sofort an.

### Prüfen

Die Aktion **Status** im Tab Konfiguration listet die angebotenen Stationen mit Entfernung und
letzter Messung, die seit über 24 Stunden stummen Stationen und gegebenenfalls den letzten Fehler.

## Geräte

| Funktion          | Typ                    | Einheit | Hinweis                                                |
| ----------------- | ---------------------- | ------- | ------------------------------------------------------ |
| Temperatur        | Temperatursensor       | °C      | Mittel der letzten 15 Minuten                          |
| Luftfeuchtigkeit  | Feuchtesensor          | %       |                                                        |
| Luftdruck         | Drucksensor            | hPa     | an der Station, nicht auf Meereshöhe reduziert         |
| Mittlerer Wind    | Geschwindigkeitssensor | km/h    | 15-Minuten-Mittel, in der Stadt oft 0                  |
| Windböe           | Geschwindigkeitssensor | km/h    | stärkste Böe der letzten 15 Minuten                    |
| Windrichtung      | Winkelsensor           | °       | woher der Wind kommt; die der Böe bei mittlerem Wind 0 |
| Regenintensität   | Niederschlagssensor    | mm/h    | Regen der letzten 15 Minuten, pro Stunde               |
| Regen heute       | Niederschlagssensor    | mm/Tag  | seit Mitternacht in Toulouse                           |
| Es regnet         | Regensensor            |         | Regen in den letzten 15 Minuten                        |
| Alter der Messung | Dauer                  | min     | ohne Verlauf                                           |
| Letzte Messung    | Text                   |         | „23.12., 15:15“, Uhrzeit in Toulouse, ohne Verlauf     |

Eine Station ohne Messung seit **2 Stunden** gilt als **gestört**: oranges Abzeichen am Gerät,
graue Zeile im Widget, Ausgabe `fault` der Szenen-Aktion auf 1. Nur Alter und Uhrzeit laufen weiter, „Es regnet“ und die Regenintensität gehen auf 0, die übrigen Werte werden nicht mehr gesendet (Gladys zeigt sie als alt).

## Dashboard-Widget

**Wetterstationen**: eine Zeile pro hinzugefügter Station (höchstens 10), dann die Temperatur der
letzten 24 Stunden der ersten vier. Einstellungen: die angezeigten Stationen (leer: alle),
Diagramm ausblenden. Die Werte folgen deinen Einheiten (metrisch oder US).

## Szenen-Auslöser

| Auslöser                         | Löst aus, wenn                                                            | Variablen                                   |
| -------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- |
| Regen beginnt an einer Station   | eine Station Regen nach mindestens einer Stunde ohne Tropfen misst        | Station, Intensität (mm/h), Temperatur (°C) |
| Windböe über einem Schwellenwert | eine Böe 40, 60, 80 oder 100 km/h erreicht und keine Böe der Stunde davor | Station, Böe (km/h), Richtung der Böe (°)   |

Beide lassen sich auf bestimmte Stationen beschränken (leer: jede hinzugefügte Station).

## Szenen-Aktion

**Wetterstation lesen**: die letzte Messung einer Station. Ausgaben: ein Satz („Toulouse Marengo:
10,1 °C, Luftfeuchtigkeit 78 %, Böen mit 11 km/h, 1,2 mm Regen heute.“), der Stationsname,
Temperatur, Luftfeuchtigkeit, Luftdruck, mittlerer Wind, Böe, Windrichtung, Regenintensität,
Regen heute, es regnet (1 oder 0), Alter der Messung in Minuten und gestört (1 oder 0); ein Wert, den die Station nicht misst, ist 0. Die Aktion
schlägt fehl (rot), wenn keine Station hinzugefügt ist, die Station entfernt wurde oder nie eine
Messung gesendet hat.

## Szenen-Beispiele

- **Dachfenster bei Regen schließen**: Auslöser „Regen beginnt an einer Station“ für die nächste
  Station, dann das Dachfenster schließen.
- **Windwarnung**: Auslöser „Windböe über einem Schwellenwert“ bei 60 km/h, dann Station und Böe
  in einer Nachricht senden.
- **Morgenwetter**: jeden Tag um 7:00 „Wetterstation lesen“, dann ihren Satz auf einem
  Lautsprecher sagen.

## Daten und Aktualisierung

- Quelle: das Open-Data-Portal von Toulouse Métropole (Opendatasoft), ein Datensatz pro Station,
  unter der Licence Ouverte 2.0 (Etalab). Die Stationen gehören zum Messnetz über die städtische
  Wärmeinsel: rund sechzig, ein Dutzend sendet noch.
- Die Stationen senden um :00, :15, :30 und :45; die Integration liest die hinzugefügten
  Stationen um :04, :19, :34 und :49, je eine Anfrage, und die Stationsliste alle 6 Stunden.
- Das Portal erlaubt einem anonymen Client 20.000 Anfragen pro Tag: Die Integration braucht etwa
  100 pro Tag und hinzugefügter Station.
- Werte außerhalb jedes plausiblen Bereichs (-50 °C, 0 %, 900 hPa: ein fehlender Sensor) werden
  ignoriert.

## Fehlerbehebung

- **Keine Station im Tab Entdecken**: Starte die Aktion Status. Antwortet das Portal nicht, zeigt
  der Tab Konfiguration es an; die Integration versucht es bei jeder Abfrage erneut.
- **Stationen in seltsamer Reihenfolge**: Gib deinem Zuhause in den Gladys-Einstellungen eine
  Position oder wähle das Zuhause in der Konfiguration.
- **Eine Station ist gestört**: Die Station sendet nicht mehr (Strom, Netz, Wartung). Auf der Gladys-Seite
  ist nichts zu tun; nimm solange eine benachbarte Station.
- **Wind immer 0**: In der Stadt hängen die Windmesser tief und geschützt; die Böe ist
  aussagekräftiger.

## Einschränkungen

- Ohne die Hardware entwickelt (nur offene Daten): Rückmeldungen willkommen.
- Das Netz ist alt: Viele Stationen sind ausgefallen und kommen unregelmäßig zurück.
- Der Luftdruck ist der an der Station gemessene, seine Kalibrierung schwankt zwischen Stationen.
- Der Regenmesser zählt Kippungen von 0,2 mm: Die Regenintensität geht in Stufen von 0,8 mm/h.
- Keine Vorhersage: nur Messungen.

## Danksagung

- Daten: [Toulouse Métropole](https://data.toulouse-metropole.fr), Licence Ouverte 2.0 (Etalab).
- Integration von guim31, Lizenz Apache 2.0. Keine Verbindung zu Toulouse Métropole.
