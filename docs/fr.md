# Météo Toulouse Métropole

Les **stations météo de Toulouse Métropole**, en direct dans Gladys : température, humidité,
pression, vent, rafales et pluie mesurés tous les quarts d'heure dans les rues et les parcs de
l'agglomération toulousaine. Données ouvertes, **sans compte ni clé**.

Intégration non officielle, sans lien avec Toulouse Métropole. Aucun matériel en jeu : le portail
a été vérifié en direct le 23/12/2026, pas encore sur beaucoup d'installations Gladys : vos retours
sont les bienvenus.

## Ce que vous obtenez

- Un **appareil par station** ajoutée : température, humidité, pression, vent moyen, rafale,
  direction du vent, intensité de pluie, pluie du jour, « pluie en cours », âge de la dernière
  mesure et son heure. Les stations température-humidité n'ont que ces deux mesures.
- Un **widget** « Stations météo » : vos stations sur une ligne chacune (température, humidité,
  pluie du jour ou rafale), en bleu quand il pleut, en gris quand une station est en défaut, avec
  la température des dernières 24 heures.
- Deux **déclencheurs de scène** : la pluie commence sur une station, rafale au-delà d'un seuil.
- Une **action de scène** : la dernière mesure d'une station, avec une phrase prête à envoyer ou à
  dire.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent.
- Un accès à Internet depuis Gladys : les données viennent du portail open data de Toulouse
  Métropole.
- Une maison avec une position dans Gladys (**Paramètres → Maisons**) pour trier les stations par
  distance (facultatif).

## Installation

1. Dans Gladys, ouvrez **Intégrations → Installer depuis GitHub**.
2. Collez l'adresse `https://github.com/guim31/gladys-toulouse-meteo` et validez. L'écran
   d'installation demande l'accès à la position de vos maisons : il ne sert qu'à trier les
   stations.
3. Ouvrez l'intégration une fois installée : l'onglet **Configuration** s'affiche.

## Configuration

### Réglages

| Réglage | Effet                                                                                                           |
| ------- | --------------------------------------------------------------------------------------------------------------- |
| Maison  | les stations sont proposées de la plus proche à la plus éloignée (vide : la première maison qui a une position) |
| Langue  | langue des noms des fonctionnalités et des phrases de scène (français par défaut)                               |

Les noms des fonctionnalités sont fixés à l'ajout d'une station : choisissez la langue d'abord.

### Ajouter des stations

1. Ouvrez l'onglet **Découverte** : les stations qui ont envoyé une mesure dans les dernières
   24 heures y figurent, la plus proche en tête. Les stations muettes depuis plus longtemps ne
   sont pas proposées ; celles en défaut (sans mesure depuis 2 heures) viennent en dernier.
2. Ajoutez celles que vous voulez à Gladys. Leurs valeurs arrivent aussitôt.

### Vérifier

L'action **État** de l'onglet Configuration liste les stations proposées avec leur distance et
leur dernière mesure, les stations muettes depuis plus de 24 heures, et la dernière erreur s'il y
en a une.

## Appareils

| Fonctionnalité     | Type                     | Unité | Remarque                                                            |
| ------------------ | ------------------------ | ----- | ------------------------------------------------------------------- |
| Température        | capteur de température   | °C    | moyenne des 15 dernières minutes                                    |
| Humidité           | capteur d'humidité       | %     |                                                                     |
| Pression           | capteur de pression      | hPa   | à la station, non ramenée au niveau de la mer                       |
| Vent moyen         | capteur de vitesse       | km/h  | moyenne sur 15 minutes, souvent 0 en ville                          |
| Rafale             | capteur de vitesse       | km/h  | plus forte rafale des 15 dernières minutes                          |
| Direction du vent  | capteur d'angle          | °     | d'où vient le vent ; celle de la rafale quand le vent moyen est nul |
| Intensité de pluie | capteur de précipitation | mm/h  | pluie des 15 dernières minutes, ramenée à l'heure                   |
| Pluie du jour      | capteur de précipitation | mm/j  | depuis minuit à Toulouse                                            |
| Pluie en cours     | capteur de pluie         |       | pluie dans les 15 dernières minutes                                 |
| Âge de la mesure   | durée                    | min   | sans historique                                                     |
| Dernière mesure    | texte                    |       | « 23/12 15:15 », heure de Toulouse, sans historique                 |

Une station sans mesure depuis **2 heures** est **en défaut** : pastille orange sur l'appareil,
ligne grise dans le widget, sortie `fault` de l'action de scène à 1. Seuls son âge et son heure continuent d'évoluer, « pluie en cours » et l'intensité repassent à 0, et les autres valeurs ne sont plus envoyées (Gladys les montre comme anciennes).

## Widget du tableau de bord

**Stations météo** : une ligne par station ajoutée (10 au plus), puis la température des dernières
24 heures des quatre premières. Réglages : les stations affichées (vide : toutes), masquer la
courbe. Les valeurs suivent vos unités (métriques ou américaines).

## Déclencheurs de scène

| Déclencheur                       | Se déclenche quand                                                         | Variables                                          |
| --------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------- |
| La pluie commence sur une station | une station relève de la pluie après au moins une heure sans une goutte    | station, intensité (mm/h), température (°C)        |
| Rafale au-delà d'un seuil         | une rafale atteint 40, 60, 80 ou 100 km/h, et aucune de l'heure précédente | station, rafale (km/h), direction de la rafale (°) |

Tous deux peuvent se limiter à certaines stations (vide : n'importe quelle station ajoutée).

## Action de scène

**Lire une station météo** : la dernière mesure d'une station. Sorties : une phrase (« Toulouse
Marengo : 10,1 °C, humidité 78 %, rafales à 11 km/h, 1,2 mm de pluie aujourd'hui. »), le nom de la
station, température, humidité, pression, vent moyen, rafale, direction du vent, intensité de
pluie, pluie du jour, pluie en cours (1 ou 0), âge de la mesure en minutes et station en défaut
(1 ou 0) ; une valeur que la station ne mesure pas vaut 0. Elle échoue (en rouge) quand aucune station n'est ajoutée, quand la station a été
supprimée ou quand elle n'a jamais envoyé de mesure.

## Exemples de scènes

- **Fermer le velux quand il pleut** : déclencheur « La pluie commence sur une station » sur la
  station la plus proche, puis fermer le velux.
- **Alerte vent** : déclencheur « Rafale au-delà d'un seuil » à 60 km/h, puis envoyer la station et
  la rafale dans un message.
- **Météo du matin** : chaque jour à 7 h, « Lire une station météo », puis dire sa phrase sur une
  enceinte.

## Données et rafraîchissement

- Source : le portail open data de Toulouse Métropole (Opendatasoft), un jeu de données par
  station, sous Licence Ouverte 2.0 (Etalab). Les stations appartiennent au réseau d'étude de
  l'îlot de chaleur urbain : une soixantaine, dont une dizaine envoient encore.
- Les stations envoient à :00, :15, :30 et :45 ; l'intégration lit les stations ajoutées à :04,
  :19, :34 et :49, une requête chacune, et la liste des stations toutes les 6 heures.
- Le portail accepte 20 000 requêtes par jour d'un client anonyme : l'intégration en fait une
  centaine par jour et par station ajoutée.
- Les valeurs hors de toute plage plausible (-50 °C, 0 %, 900 hPa : un capteur absent) sont
  ignorées.

## Dépannage

- **Aucune station dans l'onglet Découverte** : lancez l'action État. Si le portail ne répond pas,
  l'onglet Configuration l'indique ; l'intégration réessaie à chaque lecture.
- **Stations dans un ordre étrange** : donnez une position à votre maison dans les paramètres de
  Gladys, ou choisissez la maison dans la configuration.
- **Une station est en défaut** : elle n'envoie plus (alimentation, réseau, maintenance). Rien à
  faire côté Gladys ; prenez une station voisine en attendant.
- **Vent toujours à 0** : en ville, les anémomètres sont bas et abrités ; la rafale est plus
  parlante.

## Limites

- Développée sans le matériel (données ouvertes uniquement) : vos retours sont les bienvenus.
- Le réseau est ancien : beaucoup de stations se sont arrêtées et reviennent de façon irrégulière.
- La pression est celle mesurée à la station, son étalonnage varie d'une station à l'autre.
- Le pluviomètre compte des basculements de 0,2 mm : l'intensité de pluie va par paliers de
  0,8 mm/h.
- Pas de prévisions : des mesures uniquement.

## Crédits

- Données : [Toulouse Métropole](https://data.toulouse-metropole.fr), Licence Ouverte 2.0 (Etalab).
- Intégration par guim31, licence Apache 2.0. Sans lien avec Toulouse Métropole.
