# Tiempo Toulouse Métropole

Las **estaciones meteorológicas de Toulouse Métropole**, en directo en Gladys: temperatura,
humedad, presión, viento, rachas y lluvia medidos cada cuarto de hora en las calles y parques del
área de Toulouse. Datos abiertos, **sin cuenta ni clave**.

Integración no oficial, sin relación con Toulouse Métropole. Sin hardware de por medio: el portal
se comprobó en directo el 23/12/2026, aún en pocas instalaciones de Gladys: sus comentarios son
bienvenidos.

## Qué obtiene

- Un **dispositivo por estación** añadida: temperatura, humedad, presión, viento medio, racha,
  dirección del viento, intensidad de lluvia, lluvia de hoy, «está lloviendo», antigüedad de la
  última medida y su hora. Las estaciones de temperatura y humedad solo tienen esas dos medidas.
- Un **widget** «Estaciones meteo»: sus estaciones en una fila cada una (temperatura, humedad,
  lluvia del día o racha), en azul cuando llueve, en gris cuando una estación está averiada, con
  la temperatura de las últimas 24 horas.
- Dos **disparadores de escena**: empieza a llover en una estación, racha de viento por encima de
  un umbral.
- Una **acción de escena**: la última medida de una estación, con una frase lista para enviar o
  decir.

## Requisitos

- Gladys Assistant **5.3.0** o posterior.
- Acceso a Internet desde Gladys: los datos vienen del portal de datos abiertos de Toulouse
  Métropole.
- Una casa con posición en Gladys (**Ajustes → Casas**) para ordenar las estaciones por distancia
  (opcional).

## Instalación

1. En Gladys, abra **Integraciones → Instalar desde GitHub**.
2. Pegue la dirección `https://github.com/guim31/gladys-toulouse-meteo` y confirme. La pantalla
   de instalación pide acceso a la posición de sus casas: solo sirve para ordenar las estaciones.
3. Abra la integración una vez instalada: aparece la pestaña **Configuración**.

## Configuración

### Ajustes

| Ajuste | Efecto                                                                                             |
| ------ | -------------------------------------------------------------------------------------------------- |
| Casa   | las estaciones se proponen de la más cercana a la más lejana (vacío: la primera casa con posición) |
| Idioma | idioma de los nombres de las funciones y de las frases de escena (francés por defecto)             |

Los nombres de las funciones se fijan al añadir una estación: elija primero el idioma.

### Añadir estaciones

1. Abra la pestaña **Descubrir**: allí aparecen las estaciones que enviaron una medida en las
   últimas 24 horas, la más cercana primero. Las estaciones sin datos desde hace más tiempo no se proponen; las averiadas (sin medidas desde hace 2 horas) van al final.
2. Añada a Gladys las que desee. Sus valores llegan enseguida.

### Comprobar

La acción **Estado** de la pestaña Configuración lista las estaciones propuestas con su distancia
y su última medida, las estaciones sin datos desde hace más de 24 horas y el último error, si lo
hay.

## Dispositivos

| Función                 | Tipo                    | Unidad | Nota                                                                |
| ----------------------- | ----------------------- | ------ | ------------------------------------------------------------------- |
| Temperatura             | sensor de temperatura   | °C     | media de los últimos 15 minutos                                     |
| Humedad                 | sensor de humedad       | %      |                                                                     |
| Presión                 | sensor de presión       | hPa    | en la estación, sin reducir al nivel del mar                        |
| Viento medio            | sensor de velocidad     | km/h   | media de 15 minutos, a menudo 0 en la ciudad                        |
| Racha de viento         | sensor de velocidad     | km/h   | racha más fuerte de los últimos 15 minutos                          |
| Dirección del viento    | sensor de ángulo        | °      | de dónde viene el viento; la de la racha si el viento medio es nulo |
| Intensidad de lluvia    | sensor de precipitación | mm/h   | lluvia de los últimos 15 minutos, por hora                          |
| Lluvia de hoy           | sensor de precipitación | mm/día | desde la medianoche en Toulouse                                     |
| Está lloviendo          | sensor de lluvia        |        | lluvia en los últimos 15 minutos                                    |
| Antigüedad de la medida | duración                | min    | sin historial                                                       |
| Última medida           | texto                   |        | «23/12, 15:15», hora de Toulouse, sin historial                     |

Una estación sin medidas desde hace **2 horas** está **averiada**: insignia naranja en el
dispositivo, fila gris en el widget, salida `fault` de la acción de escena a 1. Solo su antigüedad y su hora siguen cambiando, «está lloviendo» y la intensidad vuelven a 0, y los demás valores dejan de enviarse (Gladys los muestra como antiguos).

## Widget del panel

**Estaciones meteo**: una fila por estación añadida (10 como máximo), y luego la temperatura de
las últimas 24 horas de las cuatro primeras. Ajustes: las estaciones mostradas (vacío: todas),
ocultar el gráfico. Los valores siguen sus unidades (métricas o estadounidenses).

## Disparadores de escena

| Disparador                              | Se activa cuando                                                               | Variables                                         |
| --------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------- |
| Empieza a llover en una estación        | una estación registra lluvia tras al menos una hora sin una gota               | estación, intensidad (mm/h), temperatura (°C)     |
| Racha de viento por encima de un umbral | una racha alcanza 40, 60, 80 o 100 km/h, y ninguna de la hora anterior lo hizo | estación, racha (km/h), dirección de la racha (°) |

Ambos pueden limitarse a algunas estaciones (vacío: cualquier estación añadida).

## Acción de escena

**Leer una estación meteorológica**: la última medida de una estación. Salidas: una frase
(«Toulouse Marengo: 10,1 °C, humedad 78 %, rachas de 11 km/h, 1,2 mm de lluvia hoy.»), el nombre
de la estación, temperatura, humedad, presión, viento medio, racha, dirección del viento,
intensidad de lluvia, lluvia de hoy, está lloviendo (1 o 0), antigüedad de la medida en minutos y
averiada (1 o 0); un valor que la estación no mide vale 0. Falla (en rojo) cuando no hay ninguna estación añadida, cuando la estación se
eliminó o cuando nunca envió una medida.

## Ejemplos de escenas

- **Cerrar la ventana de techo cuando llueve**: disparador «Empieza a llover en una estación» en
  la estación más cercana, y luego cerrar la ventana.
- **Alerta de viento**: disparador «Racha de viento por encima de un umbral» a 60 km/h, y luego
  enviar la estación y la racha en un mensaje.
- **Tiempo de la mañana**: cada día a las 7:00, «Leer una estación meteorológica», y luego decir
  su frase en un altavoz.

## Datos y actualización

- Fuente: el portal de datos abiertos de Toulouse Métropole (Opendatasoft), un conjunto de datos
  por estación, bajo la Licence Ouverte 2.0 (Etalab). Las estaciones pertenecen a la red de
  estudio de la isla de calor urbana: unas sesenta, una docena aún envía.
- Las estaciones envían a las :00, :15, :30 y :45; la integración lee las estaciones añadidas a
  las :04, :19, :34 y :49, una petición cada una, y la lista de estaciones cada 6 horas.
- El portal admite 20.000 peticiones al día de un cliente anónimo: la integración hace unas 100
  al día por estación añadida.
- Los valores fuera de todo rango plausible (-50 °C, 0 %, 900 hPa: un sensor ausente) se
  ignoran.

## Solución de problemas

- **Ninguna estación en la pestaña Descubrir**: ejecute la acción Estado. Si el portal no
  responde, la pestaña Configuración lo indica; la integración vuelve a intentarlo en cada
  lectura.
- **Estaciones en un orden extraño**: dé una posición a su casa en los ajustes de Gladys, o elija
  la casa en la configuración.
- **Una estación está averiada**: ya no envía (alimentación, red, mantenimiento). Nada que hacer
  en Gladys; use una estación cercana mientras tanto.
- **Viento siempre a 0**: en la ciudad los anemómetros están bajos y resguardados; la racha es más
  significativa.

## Limitaciones

- Desarrollada sin el hardware (solo datos abiertos): sus comentarios son bienvenidos.
- La red es antigua: muchas estaciones se han detenido y vuelven de forma irregular.
- La presión es la medida en la estación, su calibración varía de una estación a otra.
- El pluviómetro cuenta basculaciones de 0,2 mm: la intensidad de lluvia va por escalones de
  0,8 mm/h.
- Sin previsiones: solo medidas.

## Créditos

- Datos: [Toulouse Métropole](https://data.toulouse-metropole.fr), Licence Ouverte 2.0 (Etalab).
- Integración de guim31, licencia Apache 2.0. Sin relación con Toulouse Métropole.
