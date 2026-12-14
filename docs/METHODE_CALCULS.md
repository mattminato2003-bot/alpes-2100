# Documentation des calculs

Tous les calculs sont faits par `scripts/02_climat.py` (données climatiques) et `scripts/01_geo.py` (géographie). L'application relit leurs sorties ; quelques agrégats d'affichage (moyennes mobiles, régressions des graphiques, surface atteignant un seuil pour une année UERRA) sont recalculés dans le navigateur avec les mêmes formules.

## 1. Données d'entrée

- Classeur `neige_alpes_jeu_derive.xlsx`, feuilles « Passé annuel » (UERRA, saisons 1961-2014, une valeur par département, tranche et saison) et « Futur » (moyenne d'ensemble, Q10, Q90 par département, tranche, scénario et période).
- Audit (`livrables/audit_donnees.csv`) : mêmes tranches dans le passé et le futur, 54 saisons par tranche, aucune valeur manquante. Tranches : 74 de 600 à 3 100 m ; 73 de 600 à 3 000 m ; 38 et 05 de 600 à 2 900 m ; 04 de 600 à 2 700 m ; 06 de 600 à 2 500 m.
- Température convertie de K en °C. Saison désignée dans les fichiers par son année de **début** (2014 = août 2014 à juillet 2015 pour les jours de neige ; novembre 2014 à avril 2015 pour la température et la neige tombée). Vérifié en 2026-12 dans les fichiers NetCDF UERRA originaux (axe de temps « jours depuis le 1er août » ; le maximum de 366 jours de neige au sol n'apparaît que pour les saisons contenant un 29 février, par exemple le fichier 1963 = 1963-1964). Les versions 3 à 5 du site affichaient à tort l'année de fin ; la v6 nomme chaque saison par ses deux années.

## 2. Références

- Passé : moyenne UERRA 1961-1990 de chaque tranche (anomalies des années 1961-2014).
- Projections : moyenne d'ensemble 1986-2005 des simulations historiques des mêmes modèles. Les écarts futurs sont toujours calculés modèle contre modèle, jamais modèle contre réanalyse.

## 3. Indicateurs

- **A** perte absolue = jours(1986-2005) − jours(horizon).
- **B** perte relative = A / jours(1986-2005) × 100. Non calculable si la référence vaut 0 ; alerte « peu fiable » si la référence est inférieure à 10 jours ; non affichée sur la carte sous 5 jours.
- **C** anomalie thermique = T(horizon) − T(1986-2005), en °C.
- **D** variation de la neige tombée, absolue (kg m⁻²) et relative (%).
- **E** altitude du seuil (30, 60, 90, 100, 120 jours). Altitude la plus basse au-dessus de laquelle toutes les tranches atteignent le seuil ; interpolation linéaire entre la dernière tranche sous le seuil et la première tranche de la suite continue au-dessus. Pas d'extrapolation hors des tranches disponibles. Le nombre de franchissements du seuil le long du profil est indiqué ; plus d'un franchissement = profil non monotone. Statuts : `interpole`, `interpole_non_monotone`, `sous_min` (seuil déjà atteint à la tranche la plus basse), `non_atteint`, `non_durable`. Ce n'est ni une limite pluie-neige ni un seuil de rentabilité.
- **F** surface concernée. Chaque pixel du MNT (90 m) reçoit la valeur de la tranche de 100 m de son département (spatialisation indicative). Surface = somme des pixels dont la tranche atteint le seuil. Les pixels hors des tranches disponibles sont comptés à part. Résultat en km² et en % de la surface du département.
- **G** divergence = valeur RCP8.5 − valeur RCP4.5, même horizon, même tranche.

## 4. Statistiques historiques (UERRA 1961-2014, par tranche)

- Moyenne, écart type interannuel (n − 1), minimum et maximum avec leur saison, moyennes par décennie (2011-2014 : 4 saisons).
- Tendance : régression linéaire par moindres carrés de la variable sur l'année ; pente exprimée par décennie ; R² ; p du test de Student sur la pente (n − 2 degrés de liberté, fonction bêta incomplète implémentée dans le script).
- Moyenne mobile sur 10 saisons (fenêtre se terminant sur la saison affichée).
- Corrélations de Pearson (r, p) et de Spearman (ρ, rangs moyens en cas d'égalité) entre température, neige tombée et jours, calculées **tranche par tranche** pour neutraliser l'effet de l'altitude. L'onglet Croisements montre aussi la corrélation toutes tranches mélangées pour illustrer ce biais.
- Sensibilité projetée : pente de la régression de l'écart de jours sur l'écart de température (horizon − 1986-2005, moyennes d'ensemble), toutes les tranches de la classe, six départements, deux scénarios, trois horizons ; classes basse 600-1 100 m, moyenne 1 200-1 700 m, haute 1 800 m et plus.

## 5. Gradient altitudinal

Pente de la régression linéaire de la température (moyenne d'ensemble) sur l'altitude des tranches, en °C pour 100 m, pour chaque département et chaque période. R² ≥ 0,9.

## 6. Agrégation régionale

Moyenne des départements à tranche égale, pondérée par la superficie de cette tranche dans chaque département (MNT). Alpes du Nord : 74, 73, 38 ; Alpes du Sud : 05, 04, 06. Les moyennes départementales de l'onglet Disparités sont pondérées par la surface de chaque tranche dans le département ; les surfaces sous 600 m ou au-dessus de la tranche la plus haute sont exclues.

## 7. Géographie

- MNT : mosaïque des 16 dalles Copernicus GLO-90 (3″), emprise 4,2-8,3° E, 42,6-46,95° N.
- Surfaces par tranche : pixels du MNT dans chaque département (contours IGN rastérisés), surface réelle de chaque pixel selon la latitude, altitude arrondie à la centaine comme les tranches du jeu CDS. Écart de 0 à 6 % avec les surfaces INSEE (contours simplifiés, lacs inclus).
- Raster d'affichage : Web Mercator 1 200 × 1 621 px (4,55-7,95° E, 43,30-46,55° N). Canal rouge = département (1-6 ; 7 terre hors zone ; 8 lac), vert = tranche (altitude / 100), bleu = ombrage (azimut 315°, hauteur 45°, exagération 1,6).
- Stations : altitude de station d'après alti-mag.com ; position approximative gardée seulement si l'altitude du MNT au point diffère de moins de 200 m. Classes : basse < 1 200 m, moyenne 1 200-1 799 m, haute ≥ 1 800 m (altitude de station). La valeur affichée pour une station est celle de la tranche départementale qui contient cette altitude.
- Sommets : altitude = maximum du MNT dans un rayon de 1 km.

## 8. Spatialisation et rendu

Chaque pixel du relief reçoit la valeur de la tranche de 100 m de son département (aucune interpolation spatiale, aucune descente d'échelle). Le relief 3D est rendu par lancer de rayons par colonne d'écran sur la grille d'altitude, avec interpolation bilinéaire près de la caméra ; l'exagération verticale est réglable (×1 à ×3).

## 9. Limites

Neige naturelle seulement ; un point de calcul par tranche et par département ; quantiles mêlant variabilité interannuelle et dispersion entre modèles ; unité de la neige tombée à confirmer dans les métadonnées NetCDF ; surfaces par paliers de tranches entières.

## 10. Exposition des versants (v6.2, 2026-12-14)

Le jeu C3S ne distingue pas les versants. Mesure ajoutée (observation, pas simulation) :

- Données : Copernicus Sentinel-2 L2A (bucket public `sentinel-cogs`, AWS), couche SCL à 20 m, toutes les acquisitions
  d'avril 2018 à juillet 2025 (la SCL n'est pas disponible dans ce bucket avant avril 2018) ; Copernicus DEM GLO-30 ;
  ESA WorldCover 2021 v200.
- Six secteurs de 30 km × 30 km, un par département : Chamonix (74), Val Thorens (73), L'Alpe d'Huez (38), Serre
  Chevalier (05), Pra-Loup (04), Isola 2000 (06). Fenêtre décalée de quelques km si nécessaire pour tenir dans une tuile.
- Classes : tranche de 100 m × exposition (N, NE, E, SE, S, SO, O, NO ; azimut de plus grande pente) ; pentes < 10° à
  part (replats) ; pentes > 50°, forêts, bâti, eau, cultures exclus. Classe retenue si ≥ 250 pixels (10 ha).
- Par date : part enneigée = pixels SCL 11 / pixels dégagés (SCL 4, 5, 6, 11) ; nuages, ombres (SCL 2, 3, 8-10) et non
  classés = absence d'observation. Date retenue pour une classe si ≥ 20 pixels et ≥ 10 % de la classe dégagés.
- Par année hydrologique (août-juillet) : durée = somme sur 365 jours de la part enneigée raccordée linéairement entre
  dates ; année écartée si < 25 dates ou trou > 45 jours d'octobre à juin. Moyenne sur 7 années (au moins 5 retenues).
- Décalage d'altitude équivalente : pour une exposition à l'altitude z, altitude z' où la courbe « toutes expositions »
  du secteur atteint la même durée ; décalage = z' − z ; valeur retenue = médiane pondérée par la surface entre 1 500 et
  3 000 m ; même calcul année par année pour la dispersion.
- Résultats (m) : nord +144 à +222, sud −126 à −278 selon le secteur ; écart nord-sud ≈ 310 à 500 m.
- Usage (ESTIMATION) : carte v6 (case « Exposition des versants ») et immersion (« Versants ») lisent les jours du jeu
  C3S à l'altitude + décalage(orientation du point), raccord linéaire entre secteurs d'orientation, effet nul sous 5° de
  pente et plein au-delà de 15°. Hypothèses : le décalage mesuré pour la neige de toute épaisseur vaut pour les jours
  ≥ 30 cm, et il ne change pas avec le climat. Température et neige tombée non modifiées.
- Limites : secteurs et non départements entiers ; neige sous forêt invisible ; ombres d'hiver plus fréquentes au nord
  (raccord entre dates) ; confusions neige/nuage de la SCL. Référence pour aller plus loin : réanalyse S2M
  (Météo-France, SAFRAN-Crocus par massif, altitude, pente et orientation, DOI 10.25326/37), non accessible depuis
  l'environnement de calcul.
- Fichiers : `site/data/exposition.json`, `data/livrables/exposition_*.csv` (copiés dans `site/data/csv/`).
