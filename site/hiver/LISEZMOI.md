# Carte d'hiver

L'interface de la v6, à l'identique, avec une autre 3D : un paysage d'hiver vu par satellite, dont la neige suit la période,
le scénario, la statistique et le seuil choisis. La page charge les fichiers de `../v6/` sans les copier ni les modifier.

- `index.html`, `js/boot.mjs` : lisent la page, les styles et la liste des scripts de `../v6/` au chargement, et ajoutent `rendu.js` et `carte.js`
  juste après `maps.js`. Une amélioration de la v6 arrive donc ici d'elle-même.
- `js/rendu.js` : calcul des tuiles dans la carte graphique (WebGL 2). `js/carte.js` : raccord avec la carte, la légende et l'état de la v6.
- `t/` : images produites par `scripts/19_hiver_alpes.py` (sources, relief, poids, loin H, loin E, tuiles 7 … 12, index).

## Ce que montre l'image
- **Neige** : Sentinel-2 du 14/02/2019 (ciel clair sur toutes les Alpes françaises, un seul passage). **Sol sans neige** : Sentinel-2 du 26/09/2023.
- **Où la neige est posée** : là où la durée C3S (jours avec au moins 30 cm) atteint le seuil choisi (100 jours par défaut), avec une transition
  de 60 jours en plaques. Durées par département et tranche de 100 m, lissées et croissantes avec l'altitude, décalées par versant (`exposition.json`).
- C'est une **illustration des durées départementales**, pas une prévision locale. Au-dessus de la dernière tranche connue, la même progression
  est prolongée ; hors des six départements, la valeur du département le plus proche sert de décor.
- **Au-dessous de 13 m, le détail est reconstruit** (orthophotos IGN et swisstopo d'été, relief), pas observé.

Différences de réglage avec la v6 : la carte s'ouvre sur 1986-2005 et les couleurs climatiques sont décochées au départ (Couches) ;
elles s'allument seules quand le paysage ne peut pas montrer la demande (température, neige tombée, écarts, carte de différence) et pendant le récit.
