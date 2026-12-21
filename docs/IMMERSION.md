# Immersion — Chamonix-Mont-Blanc, Avoriaz, Val Thorens, L'Alpe d'Huez, Isola 2000

Adresse une fois fusionné dans `main` : https://mattminato2003-bot.github.io/alpes-2100/immersion/
En local : `python3 -m http.server -d site 8000`, puis http://localhost:8000/immersion/ (le jeton Cesium ion n'accepte que ce port et github.io).

Station choisie par le menu du titre ou l'adresse : `#station=chamonix` (par défaut), `avoriaz`, `valthorens`, `alpedhuez`, `isola`.

Espace indépendant (`site/immersion/`) : aucune version existante de l'atlas n'est modifiée. Il relit `site/data/climat.json`,
`site/data/indicateurs.json` et la copie locale de CesiumJS 1.148.1 du prototype (`site/prototype/lib/`).

## Ce que l'on voit

- Relief et images : Google Photorealistic 3D Tiles (asset Cesium ion 2275207), jeton ion public de l'équipe, restreint aux
  adresses github.io et localhost:8000, offre gratuite de Cesium ion, sans carte bancaire.
- Neige : nuanceur personnalisé (`js/neige.js`) appliqué au maillage Google. Pour chaque fragment : altitude = hauteur
  ellipsoïdale − 50,5 m de géoïde (mesuré sur le maillage aux lacs d'Annecy, 446,9 m, et Léman, 372 m) ; jours de neige au sol
  de la tranche de 100 m de la Haute-Savoie (raccord linéaire d'un centre de tranche à l'autre, valeur de 3 100 m reprise
  au-dessus, aucune extrapolation) ; probabilité de neige 0,5 au seuil choisi (100 jours par défaut) ; tirage par un bruit
  multi-échelle (taches, pas de voile translucide) ; moins de neige sur les parois quasi verticales et en forêt (choix de rendu).
- Limite de neige durable : indicateur E de l'atlas (valeurs de `indicateurs.json` pour les simulations ; même algorithme en
  JavaScript pour la réanalyse, contrôlé sur les 210 cas des simulations : écart maximal 0,5 m dû aux arrondis).
- Frise : passé reconstitué (moyennes 1961-1991 et 1985-2015, saisons une par une 1961-1962 à 2014-2015), simulations
  (1986-2005, 2021-2040, 2041-2060, 2081-2100, RCP4.5 ou RCP8.5). Les deux familles ne sont pas reliées.
- Panneau : limite et écart à la référence de la famille, profil des jours selon l'altitude (Q10-Q90 pour les simulations),
  jours, température hivernale et neige tombée (mm d'eau) au village (1 035 m), vers 2 000 m et à la tranche de 3 100 m.
- Points de vue : survol, Chamonix (au-dessus de la vallée), Brévent, Flégère, Montenvers, Argentière, Aiguille du Midi, tour
  du massif ; marche libre (Z Q S D, Maj) ; rideau de comparaison entre deux périodes ; mode cinéma (orbite + lecture des
  périodes) ; adresse partageable (`#vue=brevent&p=f2090&scn=RCP8.5&seuil=100`).

## Limites connues

- Les images Google sont prises hors de l'hiver : glaciers et névés de l'image restent visibles quelle que soit la période.
- De près (au sol, en forêt, en ville), le maillage Google « fond » les arbres et les bâtiments ; les vues au sol sont donc
  placées sur des belvédères dégagés, et les vues de village quelques centaines de mètres au-dessus du sol.
- Moyenne départementale par tranche : pas de vent ni de neige de culture ; l'exposition n'est qu'estimée (bouton « Versants », voir plus bas). Le profil de la Haute-Savoie
  est irrégulier en fin de siècle (RCP8.5) : des bandes de neige partielle apparaissent sous la limite, elles viennent des données.
- Vérifié dans Chromium avec rendu WebGL logiciel (SwiftShader, ≈ 1 image/s) en 1366×768 et 1920×1080 : la fluidité réelle
  dépend de la carte graphique.

## Stations (2026-12-14)

| Station | Département (tranches) | Géoïde retenu | Points de vue |
| --- | --- | --- | --- |
| Chamonix-Mont-Blanc | Haute-Savoie (600-3 100 m) | 50,5 m (lacs d'Annecy et Léman) | 8 |
| Avoriaz | Haute-Savoie (600-3 100 m) | 50,5 m (valeur de Chamonix, lacs à 30-40 km) | 5 |
| Val Thorens | Savoie (600-3 000 m) | 50,0 m (lac du Bourget) | 6 |
| L'Alpe d'Huez | Isère (600-2 900 m) | 50,5 m (entre Bourget et Serre-Ponçon) | 6 |
| Isola 2000 | Alpes-Maritimes (600-2 500 m) | 52,0 m (Serre-Ponçon, le plus proche) | 5 |

- Chaque station hérite des valeurs de son département ; les trois repères du panneau sont propres à la station
  (fond de vallée ou station basse, station, plus haute tranche du jeu).
- Sommets : positions repérées sur le maillage Google (point le plus haut à moins de 700 m de la position attendue,
  sur une grille de 100 m) ou reprises de `data/geo/sommets.json` ; altitudes officielles affichées.
- Isola 2000 : la tranche la plus haute des Alpes-Maritimes est 2 500 m ; au-dessus (crêtes jusqu'à ≈ 2 900 m), la
  valeur de 2 500 m est reprise. En 2081-2100 (RCP8.5), aucune tranche n'atteint 100 jours : la page affiche « nulle part ».
- Captures : `docs/captures_immersion/6_` à `10_`.
- Avoriaz (ajoutée le 2026-12-21) : sommets repérés sur le MNT Copernicus GLO-30. Google n'a pas de maillage
  détaillé à l'ouest de la station (Morzine, Les Prodains : relief flou, triangles étirés de près) ; les points de
  vue regardent donc depuis le domaine (Hauts-Forts, Mossette, survol par le sud). Le tour de la station passe
  brièvement au-dessus de cette zone. Captures : `docs/captures_immersion/11_avoriaz_*`.

## Exposition des versants (2026-12-14)

- Bouton « Versants » (touche E), actif par défaut ; `expo=0` dans l'adresse le coupe.
- Mesure réelle : scripts `12_exposition_s2.py` et `13_exposition_synthese.py` (Sentinel-2 L2A, 2018-2025, voir
  `docs/METHODE_CALCULS.md` § 10). Chaque station utilise les décalages de son secteur (`site/data/exposition.json`). Avoriaz a son propre secteur
  (Portes du Soleil, tuile 32TLS, 655 dates) ; l'atlas v6 continue de n'utiliser que les six secteurs départementaux.
- Texture `site/immersion/data/expo_<station>.png` (script `14_exposition_textures.py`) : 40 km × 40 km autour du centre
  ENU de la station, 40 m par pixel, MNT GLO-30 lissé ; R, G = w·sin(azimut), w·cos(azimut). Le nuanceur reconstitue
  l'orientation et lit les jours du jeu C3S à l'altitude + décalage. Hors de la texture, aucun effet.
- La limite tracée suit l'altitude équivalente ; le chiffre du panneau reste celui du jeu, avec en dessous l'estimation
  pour un versant nord et un versant sud (limite − décalage).
- `?debug=2` colore le décalage (bleu : nord, gardé plus longtemps ; orange : sud).

## Accès depuis l'atlas v6 (v6.4)
- Onglet « Immersion 3D » dans la barre des espaces de la v6 : l'immersion est chargée dans un cadre (même origine, le jeton ion reste valide), avec un onglet par station et un bouton « Retour à la carte » (ou Échap).
- Adresse directe : `v6/#immersion?station=chamonix|avoriaz|valthorens|alpedhuez|isola`.
- Sur la carte, le panneau d'une des cinq stations (Chamonix, Avoriaz, Val Thorens, L'Alpe d'Huez, Isola 2000) propose « Voir … en immersion 3D ».
- Dans le cadre, le bouton « Carte » de l'immersion ramène à la carte de l'atlas ; ouverte seule, l'immersion garde son lien « Atlas ».
