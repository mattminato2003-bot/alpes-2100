/* Stations de l'immersion : points de vue, sommets et repères. Coordonnées WGS84 (degrés), altitudes officielles (IGN).
   Les caméras au sol sont posées sur le maillage Google au chargement (échantillonnage de hauteur), plus la hauteur d'œil. */
const CHAMONIX = {
  id: 'chamonix', nom: 'Chamonix-Mont-Blanc', dep: '74', depNom: 'Haute-Savoie',
  centre: [6.885, 45.905], alt: 1035, court: 'Chamonix', geoide: 50.5, geoideSrc: 'mesurés sur le maillage aux lacs d’Annecy et Léman', glaciers: 'Mer de Glace, Bossons, Argentière',
  scene: 'la vallée de Chamonix et le massif du Mont-Blanc',
  // trois altitudes de lecture : le village, l'étage des domaines skiables, la haute montagne (tranche la plus haute du jeu)
  reperes: [
    { nom: 'Le village', sous: 'Chamonix, 1 035 m', h: 1035 },
    { nom: 'Les domaines', sous: 'Brévent, Flégère, ≈ 2 000 m', h: 2000 },
    { nom: 'La haute montagne', sous: 'Grands Montets, tranche de 3 100 m', h: 3100 }
  ]
};

/* sol : true = vue subjective (œil à « oeil » m au-dessus du maillage). cap et site en degrés (site > 0 : on lève les yeux) */
CHAMONIX.vues = [
  { id: 'survol', nom: 'Survol de la vallée', sous: 'Vue d’ensemble, depuis les Aiguilles Rouges', aerien: true, lon: 6.842, lat: 45.992, h: 4300, cap: 163, site: -17 },
  { id: 'village', nom: 'Chamonix, le village', sous: 'La vallée vue de l’aval, à 230 m du sol', sol: true, lon: 6.8345, lat: 45.9005, oeil: 0, haut: 230, cap: 47, site: -5 },
  { id: 'brevent', nom: 'Le Brévent', sous: 'Belvédère face au mont Blanc, 2 525 m', sol: true, lon: 6.8372, lat: 45.9338, oeil: 1.7, cap: 163, site: -3, haut: 6 },
  { id: 'flegere', nom: 'La Flégère', sous: 'Face aux Drus et à la Verte, 1 877 m', sol: true, lon: 6.8885, lat: 45.9610, oeil: 1.7, haut: 6, cap: 128, site: 1 },
  { id: 'montenvers', nom: 'Montenvers', sous: 'Au-dessus de la Mer de Glace, 1 913 m', sol: true, lon: 6.9181, lat: 45.9283, oeil: 1.7, haut: 30, cap: 150, site: -5 },
  { id: 'argentiere', nom: 'Argentière', sous: 'Le village et son glacier, 1 252 m', sol: true, lon: 6.9240, lat: 45.9840, oeil: 0, haut: 110, cap: 135, site: -2 },
  { id: 'midi', nom: 'Aiguille du Midi', sous: 'Face au mont Blanc, vers 3 900 m', aerien: true, lon: 6.8905, lat: 45.8830, h: 3930, cap: 207, site: -5 },
  { id: 'orbite', nom: 'Tour du massif', sous: 'Survol lent autour du mont Blanc', orbite: true, lon: 6.885, lat: 45.892, h: 2000, portee: 12500, site: -13 }
];

CHAMONIX.sommets = [
  { nom: 'Mont Blanc', alt: 4808, lon: 6.86517, lat: 45.83265 },
  { nom: 'Aiguille du Midi', alt: 3842, lon: 6.88733, lat: 45.87864 },
  { nom: 'Grandes Jorasses', alt: 4208, lon: 6.98757, lat: 45.86893 },
  { nom: 'Aiguille Verte', alt: 4122, lon: 6.97040, lat: 45.93432 },
  { nom: 'Les Drus', alt: 3754, lon: 6.95550, lat: 45.93290 },
  { nom: 'Aiguille d’Argentière', alt: 3901, lon: 7.02250, lat: 45.95780 },
  { nom: 'Dôme du Goûter', alt: 4304, lon: 6.84280, lat: 45.84320 },
  { nom: 'Le Brévent', alt: 2525, lon: 6.83690, lat: 45.93440 },
  { nom: 'Aiguille du Goûter', alt: 3863, lon: 6.82990, lat: 45.85230 }
];
CHAMONIX.lieux = [
  { nom: 'Chamonix', lon: 6.8694, lat: 45.9237 },
  { nom: 'Argentière', lon: 6.9260, lat: 45.9810 },
  { nom: 'Les Houches', lon: 6.7989, lat: 45.8906 },
  { nom: 'Mer de Glace', lon: 6.9330, lat: 45.9050 }
];

/* Val Thorens (Savoie) : sommets repérés sur le maillage Google (point le plus haut à moins de 700 m de la position
   attendue), géoïde mesuré au lac du Bourget (≈ 50 m). */
const VALTHORENS = {
  id: 'valthorens', nom: 'Val Thorens', court: 'Val Thorens', dep: '73', depNom: 'Savoie', geoide: 50.0, geoideSrc: 'mesurés sur le maillage au lac du Bourget', glaciers: 'glaciers de Thorens, de Péclet et de Gébroulaz',
  centre: [6.575, 45.300], alt: 2300, scene: 'la vallée des Belleville, de Saint-Martin à Val Thorens',
  reperes: [
    { nom: 'Les Menuires', sous: 'station, 1 850 m', h: 1850 },
    { nom: 'Val Thorens', sous: 'station, 2 300 m', h: 2300 },
    { nom: 'Le haut du domaine', sous: 'tranche de 3 000 m (la plus haute)', h: 3000 }
  ],
  vues: [
    { id: 'survol', nom: 'Survol des Belleville', sous: 'De Saint-Martin vers les glaciers', aerien: true, lon: 6.528, lat: 45.372, h: 3500, cap: 168, site: -15 },
    { id: 'village', nom: 'Val Thorens, la station', sous: 'La station et le glacier de Péclet, 2 300 m', sol: true, lon: 6.5740, lat: 45.3150, oeil: 0, haut: 260, cap: 163, site: -9 },
    { id: 'menuires', nom: 'Les Menuires', sous: 'La vallée vers Val Thorens, 1 850 m', sol: true, lon: 6.5370, lat: 45.3300, oeil: 0, haut: 160, cap: 158, site: -4 },
    { id: 'caron', nom: 'Depuis la Cime Caron', sous: 'Toute la vallée, de 3 200 à 1 400 m', aerien: true, lon: 6.5560, lat: 45.2760, h: 3350, cap: 12, site: -13 },
    { id: 'peclet', nom: 'Face à l’Aiguille de Péclet', sous: 'Le massif de Péclet-Polset', aerien: true, lon: 6.5740, lat: 45.3060, h: 3300, cap: 120, site: -7 },
    { id: 'orbite', nom: 'Tour de la station', sous: 'Survol lent autour de Val Thorens', orbite: true, lon: 6.582, lat: 45.292, h: 2500, portee: 11000, site: -14 }
  ],
  sommets: [
    { nom: 'Aiguille de Péclet', alt: 3561, lon: 6.62338, lat: 45.28247 },
    { nom: 'Pointe de Thorens', alt: 3266, lon: 6.59893, lat: 45.25641 },
    { nom: 'Dent Parrachée', alt: 3697, lon: 6.75557, lat: 45.28977 },
    { nom: 'Grande Casse', alt: 3855, lon: 6.82603, lat: 45.40560 },
    { nom: 'Mont Thabor', alt: 3178, lon: 6.56497, lat: 45.11420 }
  ],
  lieux: [
    { nom: 'Val Thorens', lon: 6.5800, lat: 45.2975 },
    { nom: 'Les Menuires', lon: 6.5380, lat: 45.3230 },
    { nom: 'Saint-Martin-de-Belleville', lon: 6.5050, lat: 45.3800 }
  ]
};

/* L'Alpe d'Huez (Isère) : géoïde ≈ 50,5 m (entre le lac du Bourget et Serre-Ponçon). */
const ALPEDHUEZ = {
  id: 'alpedhuez', nom: 'L’Alpe d’Huez', court: 'L’Alpe d’Huez', dep: '38', depNom: 'Isère', geoide: 50.5, geoideSrc: 'valeur intermédiaire entre le lac du Bourget et le lac de Serre-Ponçon, mesurés sur le maillage', glaciers: 'glacier de Sarenne, Grandes Rousses, Meije',
  centre: [6.08, 45.09], alt: 1860, scene: 'le plateau de l’Alpe d’Huez, l’Oisans et les Grandes Rousses',
  reperes: [
    { nom: 'Le Bourg-d’Oisans', sous: 'fond de vallée, 720 m', h: 720 },
    { nom: 'L’Alpe d’Huez', sous: 'station, 1 860 m', h: 1860 },
    { nom: 'Le haut du domaine', sous: 'tranche de 2 900 m (la plus haute)', h: 2900 }
  ],
  vues: [
    { id: 'survol', nom: 'Survol de l’Oisans', sous: 'Du Bourg-d’Oisans vers les Grandes Rousses', aerien: true, lon: 5.985, lat: 45.020, h: 3300, cap: 42, site: -15 },
    { id: 'village', nom: 'L’Alpe d’Huez, la station', sous: 'Le plateau et les Grandes Rousses, 1 860 m', aerien: true, lon: 6.0420, lat: 45.0760, h: 2450, cap: 52, site: -12 },
    { id: 'bourg', nom: 'Le Bourg-d’Oisans', sous: 'La plaine et les lacets, 720 m', sol: true, lon: 6.0220, lat: 45.0500, oeil: 0, haut: 220, cap: 50, site: 3 },
    { id: 'picblanc', nom: 'Pic Blanc', sous: 'Face à la Meije et aux Écrins, 3 330 m', aerien: true, lon: 6.1225, lat: 45.1275, h: 3420, cap: 135, site: -6 },
    { id: 'meije', nom: 'Vers la Meije', sous: 'Au-dessus de la vallée de la Romanche', aerien: true, lon: 6.1500, lat: 45.0700, h: 3400, cap: 110, site: -7 },
    { id: 'orbite', nom: 'Tour de la station', sous: 'Survol lent autour de l’Alpe d’Huez', orbite: true, lon: 6.085, lat: 45.100, h: 2200, portee: 12000, site: -14 }
  ],
  sommets: [
    { nom: 'Pic Blanc', alt: 3330, lon: 6.12591, lat: 45.12490 },
    { nom: 'La Meije', alt: 3983, lon: 6.31413, lat: 45.00500 },
    { nom: 'Barre des Écrins', alt: 4102, lon: 6.35720, lat: 44.92303 },
    { nom: 'Mont Pelvoux', alt: 3943, lon: 6.39610, lat: 44.89777 },
    { nom: 'Grand Pic de Belledonne', alt: 2977, lon: 5.98667, lat: 45.16830 }
  ],
  lieux: [
    { nom: 'L’Alpe d’Huez', lon: 6.0700, lat: 45.0920 },
    { nom: 'Le Bourg-d’Oisans', lon: 6.0303, lat: 45.0557 },
    { nom: 'Huez', lon: 6.0583, lat: 45.0833 },
    { nom: 'Oz-en-Oisans', lon: 6.0450, lat: 45.1356 }
  ]
};

/* Isola 2000 (Alpes-Maritimes) : géoïde ≈ 52 m (mesuré au lac de Serre-Ponçon, le plus proche). */
const ISOLA = {
  id: 'isola', nom: 'Isola 2000', court: 'Isola 2000', dep: '06', depNom: 'Alpes-Maritimes', geoide: 52.0, geoideSrc: 'mesurés sur le maillage au lac de Serre-Ponçon, le plus proche', glaciers: '',
  centre: [7.13, 44.19], alt: 2000, scene: 'le cirque d’Isola 2000 et la vallée de la Tinée',
  reperes: [
    { nom: 'Isola, le village', sous: 'vallée de la Tinée, 875 m', h: 875 },
    { nom: 'Isola 2000', sous: 'station, 2 000 m', h: 2000 },
    { nom: 'Le haut du domaine', sous: 'tranche de 2 500 m (la plus haute)', h: 2500 }
  ],
  vues: [
    { id: 'survol', nom: 'Survol de la Tinée', sous: 'D’Isola vers le cirque de la station', aerien: true, lon: 7.065, lat: 44.160, h: 3000, cap: 62, site: -14 },
    { id: 'village', nom: 'Isola 2000, la station', sous: 'Au-dessus du front de neige, 2 000 m', sol: true, lon: 7.1500, lat: 44.1820, oeil: 0, haut: 110, cap: 55, site: 0 },
    { id: 'isola', nom: 'Isola, le village', sous: 'Fond de vallée, 875 m', sol: true, lon: 7.0480, lat: 44.1860, oeil: 0, haut: 160, cap: 80, site: 3 },
    { id: 'malinvern', nom: 'Mont Malinvern', sous: 'Belvédère sur la station, 2 939 m', sol: true, lon: 7.18925, lat: 44.1993, oeil: 1.7, haut: 6, cap: 245, site: -6 },
    { id: 'orbite', nom: 'Tour de la station', sous: 'Survol lent autour d’Isola 2000', orbite: true, lon: 7.150, lat: 44.188, h: 2200, portee: 9500, site: -14 }
  ],
  sommets: [
    { nom: 'Mont Malinvern', alt: 2939, lon: 7.18925, lat: 44.19930 },
    { nom: 'Mont Mounier', alt: 2817, lon: 6.97190, lat: 44.15431 },
    { nom: 'Cime du Gélas', alt: 3143, lon: 7.38390, lat: 44.12330 },
    { nom: 'Mont Pelat', alt: 3051, lon: 6.70553, lat: 44.26583 }
  ],
  lieux: [
    { nom: 'Isola 2000', lon: 7.1570, lat: 44.1870 },
    { nom: 'Isola', lon: 7.0539, lat: 44.1872 },
    { nom: 'Saint-Étienne-de-Tinée', lon: 6.9228, lat: 44.2561 }
  ]
};

/* Avoriaz (Haute-Savoie, Portes du Soleil) : station de 1 800 m sur un replat au bord des falaises, au-dessus de Morzine.
   Sommets repérés sur le MNT Copernicus GLO-30 (point le plus haut près de la position attendue), altitudes IGN ;
   géoïde ≈ 50,5 m, valeur de Chamonix (lacs d’Annecy et Léman, à 30-40 km ; le géoïde varie de moins de 2 m sur cette
   distance). Secteur Sentinel-2 propre (scripts 12 à 14). */
const AVORIAZ = {
  id: 'avoriaz', nom: 'Avoriaz', court: 'Avoriaz', dep: '74', depNom: 'Haute-Savoie', geoide: 50.5, geoideSrc: 'mesurés sur le maillage aux lacs d’Annecy et Léman, à 30-40 km', glaciers: '',
  centre: [6.785, 46.19], alt: 1800, scene: 'la station d’Avoriaz, Morzine et les Portes du Soleil',
  reperes: [
    { nom: 'Morzine', sous: 'village, 1 000 m', h: 1000 },
    { nom: 'Avoriaz', sous: 'station, 1 800 m', h: 1800 },
    { nom: 'Le haut du domaine', sous: 'Hauts-Forts, tranche de 2 300 m', h: 2300 }
  ],
  vues: [
    { id: 'survol', nom: 'Survol des Portes du Soleil', sous: 'Des Hauts-Forts vers Avoriaz et le Chablais', aerien: true, lon: 6.745, lat: 46.140, h: 3200, cap: 28, site: -17 },
    { id: 'village', nom: 'Avoriaz, la station', sous: 'Le replat et ses falaises, 1 800 m', aerien: true, lon: 6.7700, lat: 46.1760, h: 2150, cap: 8, site: -13 },
    { id: 'hautsforts', nom: 'Les Hauts-Forts', sous: 'Le sommet du domaine, 2 466 m', sol: true, lon: 6.7771, lat: 46.1685, oeil: 1.7, haut: 25, cap: 8, site: -13 },
    { id: 'mossette', nom: 'Pointe de Mossette', sous: 'Frontière suisse, face aux Dents du Midi', sol: true, lon: 6.8032, lat: 46.2035, oeil: 1.7, haut: 6, cap: 120, site: -3 },
    { id: 'orbite', nom: 'Tour de la station', sous: 'Survol lent autour d’Avoriaz', orbite: true, lon: 6.785, lat: 46.188, h: 2000, portee: 9500, site: -14 }
  ],
  sommets: [
    { nom: 'Les Hauts-Forts', alt: 2466, lon: 6.7771, lat: 46.1685 },
    { nom: 'Pointe de Mossette', alt: 2277, lon: 6.8032, lat: 46.2035 },
    { nom: 'Dents du Midi', alt: 3257, lon: 6.9232, lat: 46.1613 },
    { nom: 'Mont de Grange', alt: 2432, lon: 6.7801, lat: 46.2621 },
    { nom: 'Roc d’Enfer', alt: 2244, lon: 6.6118, lat: 46.1918 }
  ],
  lieux: [
    { nom: 'Avoriaz', lon: 6.7740, lat: 46.1910 },
    { nom: 'Morzine', lon: 6.7086, lat: 46.1792 },
    { nom: 'Champéry', lon: 6.8695, lat: 46.1775 }
  ]
};

export const STATIONS = { chamonix: CHAMONIX, avoriaz: AVORIAZ, valthorens: VALTHORENS, alpedhuez: ALPEDHUEZ, isola: ISOLA };
