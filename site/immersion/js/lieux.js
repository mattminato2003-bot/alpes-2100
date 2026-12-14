/* Chamonix-Mont-Blanc : points de vue, sommets et repères. Coordonnées WGS84 (degrés), altitudes officielles (IGN).
   Les caméras au sol sont posées sur le maillage Google au chargement (échantillonnage de hauteur), plus la hauteur d'œil. */
export const STATION = {
  id: 'chamonix', nom: 'Chamonix-Mont-Blanc', dep: '74', depNom: 'Haute-Savoie',
  centre: [6.885, 45.905], alt: 1035,
  // trois altitudes de lecture : le village, l'étage des domaines skiables, la haute montagne (tranche la plus haute du jeu)
  reperes: [
    { nom: 'Le village', sous: 'Chamonix, 1 035 m', h: 1035 },
    { nom: 'Les domaines', sous: 'Brévent, Flégère, ≈ 2 000 m', h: 2000 },
    { nom: 'La haute montagne', sous: 'Grands Montets, tranche de 3 100 m', h: 3100 }
  ]
};

/* sol : true = vue subjective (œil à « oeil » m au-dessus du maillage). cap et site en degrés (site > 0 : on lève les yeux) */
export const VUES = [
  { id: 'survol', nom: 'Survol de la vallée', sous: 'Vue d’ensemble, depuis les Aiguilles Rouges', aerien: true, lon: 6.842, lat: 45.992, h: 4300, cap: 163, site: -17 },
  { id: 'village', nom: 'Chamonix, le village', sous: 'La vallée vue de l’aval, à 230 m du sol', sol: true, lon: 6.8345, lat: 45.9005, oeil: 0, haut: 230, cap: 47, site: -5 },
  { id: 'brevent', nom: 'Le Brévent', sous: 'Belvédère face au mont Blanc, 2 525 m', sol: true, lon: 6.8372, lat: 45.9338, oeil: 1.7, cap: 163, site: -3, haut: 6 },
  { id: 'flegere', nom: 'La Flégère', sous: 'Face aux Drus et à la Verte, 1 877 m', sol: true, lon: 6.8885, lat: 45.9610, oeil: 1.7, haut: 6, cap: 128, site: 1 },
  { id: 'montenvers', nom: 'Montenvers', sous: 'Au-dessus de la Mer de Glace, 1 913 m', sol: true, lon: 6.9181, lat: 45.9283, oeil: 1.7, haut: 30, cap: 150, site: -5 },
  { id: 'argentiere', nom: 'Argentière', sous: 'Le village et son glacier, 1 252 m', sol: true, lon: 6.9240, lat: 45.9840, oeil: 0, haut: 110, cap: 135, site: -2 },
  { id: 'midi', nom: 'Aiguille du Midi', sous: 'Face au mont Blanc, vers 3 900 m', aerien: true, lon: 6.8905, lat: 45.8830, h: 3930, cap: 207, site: -5 },
  { id: 'orbite', nom: 'Tour du massif', sous: 'Survol lent autour du mont Blanc', orbite: true, lon: 6.885, lat: 45.892, h: 2000, portee: 12500, site: -13 }
];

export const SOMMETS = [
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
export const LIEUX = [
  { nom: 'Chamonix', lon: 6.8694, lat: 45.9237 },
  { nom: 'Argentière', lon: 6.9260, lat: 45.9810 },
  { nom: 'Les Houches', lon: 6.7989, lat: 45.8906 },
  { nom: 'Mer de Glace', lon: 6.9330, lat: 45.9050 }
];
