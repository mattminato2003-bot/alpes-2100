/* Caméra commune aux moteurs.
   Une vue = { lon, lat, w, pitch, bearing } :
   - lon, lat : point visé au centre de l'écran (posé sur le relief par chaque moteur) ;
   - w : largeur de terrain couverte au centre de l'écran, en mètres (l'« échelle » : 30, 8 ou 2 km) ;
   - pitch : inclinaison depuis la verticale en degrés (0 = vue de dessus), convention MapLibre ;
   - bearing : cap de la caméra en degrés, sens horaire depuis le nord.
   Tous les moteurs utilisent un champ vertical de 36,87° (celui de MapLibre) : la distance caméra-centre vaut
   alors 1,5 × hauteur de l'écran (px) × mètres par pixel. Mêmes vues, mêmes distances, mêmes angles. */

export const FOVY = 2 * Math.atan(1 / 3);                 // 36,87°
export const M_PER_PX_Z0 = 40075016.686 / 512;            // MapLibre : tuiles de 512 px

export const TERRITOIRES = {
  chamonix: {
    nom: 'Chamonix – Mont-Blanc', dep: 'Haute-Savoie (74)',
    vues: {
      30: { lon: 6.885, lat: 45.875, bearing: 155, lieu: 'massif du Mont-Blanc vu depuis le nord' },
      8: { lon: 6.88, lat: 45.86, bearing: 160, lieu: 'Bossons, Mont Blanc du Tacul, Mont Blanc' },
      2: { lon: 6.927, lat: 45.913, bearing: 185, lieu: 'Mer de Glace sous le Montenvers' }
    }
  },
  oisans: {
    nom: 'Oisans – Alpe d\'Huez', dep: 'Isère (38)',
    vues: {
      30: { lon: 6.2, lat: 45.04, bearing: 105, lieu: 'Grandes Rousses, Oisans et Écrins vus de l\'ouest' },
      8: { lon: 6.095, lat: 45.105, bearing: 60, lieu: 'Alpe d\'Huez et Pic Blanc' },
      2: { lon: 6.069, lat: 45.092, bearing: 45, lieu: 'station de l\'Alpe d\'Huez' }
    }
  },
  mercantour: {
    nom: 'Mercantour – Isola 2000', dep: 'Alpes-Maritimes (06)',
    vues: {
      30: { lon: 7.2, lat: 44.17, bearing: 20, lieu: 'haute Tinée et Mercantour vus du sud' },
      8: { lon: 7.16, lat: 44.185, bearing: 330, lieu: 'Isola 2000 et la frontière italienne' },
      2: { lon: 7.155, lat: 44.188, bearing: 300, lieu: 'station d\'Isola 2000' }
    }
  }
};
export const ECHELLES = [30, 8, 2];
export const ANGLES = { oblique: { pitch: 60, nom: 'Oblique 60°' }, rasant: { pitch: 75, nom: 'Rasant 75°' }, vertical: { pitch: 0, nom: 'Vertical' } };

export function vue(t, km, angle) {
  const v = TERRITOIRES[t].vues[km];
  return { lon: v.lon, lat: v.lat, w: km * 1000, pitch: ANGLES[angle].pitch, bearing: v.bearing };
}
/** mètres par pixel au centre */
export const mpp = (cam, widthPx) => cam.w / Math.max(1, widthPx);
/** distance caméra-centre en mètres */
export const distance = (cam, widthPx, heightPx) => 1.5 * heightPx * mpp(cam, widthPx);
/** zoom MapLibre correspondant */
export const zoomML = (cam, widthPx) => Math.log2(M_PER_PX_Z0 * Math.cos(cam.lat * Math.PI / 180) / mpp(cam, widthPx));
/** largeur au centre depuis un zoom MapLibre */
export const wFromZoom = (zoom, lat, widthPx) => M_PER_PX_Z0 * Math.cos(lat * Math.PI / 180) / 2 ** zoom * widthPx;
