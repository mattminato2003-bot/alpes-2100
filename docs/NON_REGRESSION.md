# Liste de non-régression (fonctions de la v3)

À cocher à la fin de chaque lot. Toute fonction de la v3 doit exister dans la v4, au moins aussi complète.

## Démarrage et cadre
- [ ] Écran de chargement avec progression, puis révélation de la carte ; message clair si WebGL indisponible
- [ ] En-tête avec les 7 espaces (Accueil, Exploration 3D, Climat observé, Projections, Territoires, Laboratoire, Méthode), navigation par #hash et boutons précédent/suivant du navigateur
- [ ] Relief ≥ 80 % de l'écran à l'ouverture ; vérifié en 1920×1080 et 1366×768
- [ ] Plein écran (Échap pour sortir)

## Accueil
- [ ] Présentation (hero) avec chiffres clés calculés depuis les données, note de lecture, fermeture
- [ ] Boutons vers Exploration, Climat, Projections ; vol d'introduction de la caméra

## Exploration 3D
- [ ] Relief GLO-30 en 3D, exagération réglable (10 à 25, défaut ×1,3), modes 2D/3D
- [ ] Image Sentinel-2 activable ; ombrage du relief ; opacité du drapé (défaut 72 %)
- [ ] Drapé climatique : variable (jours ≥ 30 cm, précipitations neigeuses, température hivernale), mode (valeur, écart, écart %), statistique (Q10, moyenne, Q90), seuil (30, 60, 90, 100, 120 j), scénario (RCP4.5, RCP8.5)
- [ ] Isoligne du seuil, fondu entre deux états du drapé
- [ ] Frise temporelle : lecture/pause, vitesse, années UERRA 1961-2014 puis périodes 1986-2005, 2021-2040, 2041-2060, 2081-2100
- [ ] Couches : départements, voisins, frontières, rivières, lacs, sommets, stations, villes
- [ ] Recherche de lieu ; fiche au clic (altitude, tranche, département, valeurs) ; infobulle au survol
- [ ] Boussole, retour au cadrage initial, échelle ; légende masquable
- [ ] Attributions Copernicus et IGN visibles

## Climat observé (récit)
- [ ] 8 chapitres qui pilotent caméra, variable, période et couches ; navigation 01 à 08 ; figures de chapitre (série Savoie 1 800 m avec moyenne mobile 10 ans et tendance, etc.)
- [ ] Liens du récit vers Méthode, Laboratoire, Projections

## Projections (comparateur)
- [ ] Deux cartes synchronisées avec rideau ; réglages A et B indépendants ; préréglages ; étiquettes A/B

## Territoires
- [ ] Panneau d'analyse du point : profil par altitude, trajectoire passé-futur, station
- [ ] Coupe topographique tracée sur la carte, avec tranches ; effacée en quittant l'espace

## Laboratoire (7 onglets)
- [ ] Historique 1961-2014 ; Altitude ; Disparités ; Croisements (Pearson et Spearman) ; Projections ; Territoires (stations par classe basse/moyenne/haute) ; Données
- [ ] Chaque figure : source et unité indiquées ; sélection d'altitude partagée avec la carte

## Méthode
- [ ] Sources, traitements, limites, géographie (GLO-30, Sentinel-2, SCL), indicateurs sur GLO-90

## Données
- [ ] Valeurs affichées identiques aux CSV de `data/livrables` (contrôle automatique à écrire au lot 2)

## v7 par rapport à la v6 (2026-12-22)
Comparaison automatique des deux versions dans Chromium (rendu WebGL logiciel) :
- 105 840 valeurs lues (6 départements, 3 variables, toutes les périodes, 2 scénarios, moyenne et Q10-Q90) : 0 écart ;
- 90 surfaces au-dessus d'un seuil et 54 moyennes spatiales : 0 écart ;
- indices de drapé de 8 tuiles (zooms 7 à 13, avec et sans exposition) et 72 décalages d'exposition : 0 écart ;
- 24 réponses de l'assistant : mêmes chiffres, une phrase complétée sur les rayures.

Commandes vérifiées : couches, palette, seuil, statistiques, mode Expert, recherche, station, coupe, fiche PDF, lien partagé et relu, frise à la souris et au clavier, lecture, plein écran, six comparaisons, différence, réglages avancés, récit, mode soutenance, onglets.
Non vérifié ici : le relais IA de l'assistant (adresse bloquée dans cet environnement) et la fluidité sur une vraie carte graphique.
