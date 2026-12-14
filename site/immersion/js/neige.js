/* Alpes 2100 · Immersion : neige illustrée sur les tuiles photoréalistes, par un nuanceur personnalisé (CustomShader).
   Pour chaque fragment du maillage, on calcule l'altitude (au-dessus du géoïde) et on lit le nombre de jours de neige au
   sol de la tranche de 100 m du département ; la couverture blanche dépend de ce nombre, du seuil choisi (neige durable),
   de la pente et d'un bruit qui donne un bord naturel. Deux profils (A et B) permettent la comparaison en rideau. */

const N = 28; // 26 tranches en Haute-Savoie (600 à 3 100 m), arrondi à 7 vec4

const GLSL = /* glsl */`
float a2h_hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float a2h_noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a2h_hash(i), a2h_hash(i + vec2(1.0, 0.0)), u.x), mix(a2h_hash(i + vec2(0.0, 1.0)), a2h_hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float a2h_fbm(vec2 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { s += a * a2h_noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float a2h_jours(vec4 d0, vec4 d1, vec4 d2, vec4 d3, vec4 d4, vec4 d5, vec4 d6, float h){
  float d[28];
  d[0]=d0.x; d[1]=d0.y; d[2]=d0.z; d[3]=d0.w; d[4]=d1.x; d[5]=d1.y; d[6]=d1.z; d[7]=d1.w;
  d[8]=d2.x; d[9]=d2.y; d[10]=d2.z; d[11]=d2.w; d[12]=d3.x; d[13]=d3.y; d[14]=d3.z; d[15]=d3.w;
  d[16]=d4.x; d[17]=d4.y; d[18]=d4.z; d[19]=d4.w; d[20]=d5.x; d[21]=d5.y; d[22]=d5.z; d[23]=d5.w;
  d[24]=d6.x; d[25]=d6.y; d[26]=d6.z; d[27]=d6.w;
  // valeurs aux centres des tranches, raccord linéaire d'un centre à l'autre (transition douce, sans extrapolation :
  // sous 600 m la tranche de 600 m, au-dessus de la plus haute tranche sa valeur)
  float x = clamp((h - u_alt0) / 100.0, 0.0, u_nb - 1.0);
  int i = int(floor(x)); int j = min(i + 1, int(u_nb) - 1);
  return mix(d[i], d[j], fract(x));
}
// exposition : décalage d'altitude équivalente observé par Sentinel-2 (8 secteurs N, NE … NO) ; la texture donne
// w·(sin az, cos az) lissé sur le MNT GLO-30 (w : poids de pente), az = azimut de descente du versant
float a2h_expo(vec2 xy){
  vec2 uv = xy / u_expoR * 0.5 + 0.5;
  if (u_expo <= 0.0 || uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
  vec2 e = (texture(u_expoTex, uv).rg * 255.0 - 128.0) / 127.0;
  float w = clamp(length(e), 0.0, 1.0);
  if (w < 0.01) return 0.0;
  float t = mod(degrees(atan(e.x, e.y)) + 360.0, 360.0) / 45.0;
  float d[8];
  d[0]=u_dec0.x; d[1]=u_dec0.y; d[2]=u_dec0.z; d[3]=u_dec0.w; d[4]=u_dec1.x; d[5]=u_dec1.y; d[6]=u_dec1.z; d[7]=u_dec1.w;
  int i = int(floor(t)) - 8 * (int(floor(t)) / 8); int j = i + 1 - 8 * ((i + 1) / 8);
  return mix(d[i], d[j], fract(t)) * w * u_expo;
}
void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {
  vec3 base = material.diffuse;
  vec3 pW = fsInput.attributes.positionWC;
  vec3 loc = (u_enu * vec4(pW, 1.0)).xyz;
  float h0 = loc.z + dot(loc.xy, loc.xy) / 12756000.0 - u_geoide;  // altitude au-dessus du géoïde (≈ niveau de la mer)
  float h = h0 + a2h_expo(loc.xy);                                   // altitude équivalente selon l'exposition (estimation)

  // normale de la face et pente
  vec3 pE = fsInput.attributes.positionEC;
  vec3 nE = normalize(cross(dFdx(pE), dFdy(pE)));
  vec3 upE = normalize(czm_viewRotation * normalize(pW));
  float cosP = abs(dot(nE, upE));

  // côté du rideau : profil A à gauche, B à droite
  bool cB = u_rideau > 0.0 && gl_FragCoord.x / czm_viewport.z > u_rideau;
  float j = cB ? a2h_jours(u_b0, u_b1, u_b2, u_b3, u_b4, u_b5, u_b6, h) : a2h_jours(u_a0, u_a1, u_a2, u_a3, u_a4, u_a5, u_a6, h);

  float L = dot(base, vec3(0.299, 0.587, 0.114));
  float vert = base.g - max(base.r, base.b);
  float foret = smoothstep(0.004, 0.03, vert) * (1.0 - smoothstep(0.16, 0.30, L));

  // probabilité de neige au sol : 0,5 au seuil choisi (neige durable), d'après la tranche ; puis tirage spatial par un
  // bruit multi-échelle : chaque point est enneigé ou non (taches et langues de neige), jamais un voile translucide
  float p = smoothstep(u_seuil - 60.0, u_seuil + 50.0, j);
  p *= 1.0 - 0.25 * smoothstep(0.30, 0.10, cosP);    // parois quasi verticales : un peu moins de neige
  p *= mix(1.0, 0.45, foret);                        // en forêt, le sol enneigé reste caché sous les arbres
  float n = a2h_fbm(loc.xy / 140.0) * 0.55 + a2h_fbm(loc.xy / 34.0) * 0.30 + a2h_noise(loc.xy / 6.0) * 0.15;
  n = clamp((n - 0.5) * 2.4 + 0.5, 0.02, 0.98);
  float c = smoothstep(n - 0.07, n + 0.07, p) * u_neige;

  // couleur de la neige : on garde l'éclairage photographié (ombres, reliefs) et on ajoute la lumière d'hiver
  float cuit = smoothstep(0.03, 0.34, L);
  float lam = clamp(dot(nE, normalize(czm_sunDirectionEC)) * 0.5 + 0.5, 0.0, 1.0);
  float lum = clamp(mix(cuit, lam, 0.08), 0.0, 1.0);
  vec3 ombre = vec3(0.40, 0.47, 0.58), soleil = vec3(0.975, 0.972, 0.962);
  vec3 neige = mix(ombre, soleil, smoothstep(0.0, 0.9, lum));
  neige *= 0.90 + 0.16 * clamp(L * 1.8, 0.0, 1.0);    // garde le modelé de la photographie sous la neige
  neige = mix(neige, neige * (0.45 + 0.9 * L) + base * 0.35, foret * 0.75);
  neige *= 0.975 + 0.05 * a2h_noise(loc.xy / 2.5);     // grain fin du manteau
  vec3 col = mix(base, neige, c);

  // limite de neige durable (isoligne) : fin trait clair, sans effet lumineux
  if (u_ligne > 0.0) {
    float hl = cB ? u_limB : u_limA;
    if (hl > 0.0) {
      float w = max(fwidth(h), 0.6);
      float t = 1.0 - smoothstep(w * 0.35, w * 1.05, abs(h - hl));
      col = mix(col, vec3(1.0, 0.80, 0.52), t * 0.85 * u_ligne);
    }
  }
  // perspective aérienne : voile bleuté avec la distance
  float dist = length(pE);
  float voile = (1.0 - exp(-dist / u_voile)) * 0.62;
  col = mix(col, u_ciel, voile);
  material.diffuse = col;
  if (u_debug > 0.0) material.diffuse = mix(base, vec3(fract(h0 / 1000.0), fract(h0 / 100.0), j / 300.0), 0.8);
  if (u_debug > 1.5) { float dz = h - h0; material.diffuse = mix(base, dz > 0.0 ? vec3(0.2, 0.45, 1.0) : vec3(1.0, 0.45, 0.15), clamp(abs(dz) / 220.0, 0.0, 1.0)); }
}`;

export function creerNeige(C, origine) {
  const U = C.UniformType, enu = C.Matrix4.inverse(C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(origine[0], origine[1], 0)), new C.Matrix4());
  const uniforms = {
    u_enu: { type: U.MAT4, value: enu }, u_geoide: { type: U.FLOAT, value: 50.5 },
    u_alt0: { type: U.FLOAT, value: 600 }, u_nb: { type: U.FLOAT, value: 26 },
    u_seuil: { type: U.FLOAT, value: 100 }, u_neige: { type: U.FLOAT, value: 1 }, u_ligne: { type: U.FLOAT, value: 0 },
    u_limA: { type: U.FLOAT, value: -1 }, u_limB: { type: U.FLOAT, value: -1 }, u_rideau: { type: U.FLOAT, value: 0 },
    u_voile: { type: U.FLOAT, value: 60000 },
    u_expo: { type: U.FLOAT, value: 0 }, u_expoR: { type: U.FLOAT, value: 20000 },
    u_dec0: { type: U.VEC4, value: new C.Cartesian4() }, u_dec1: { type: U.VEC4, value: new C.Cartesian4() },
    u_expoTex: { type: U.SAMPLER_2D, value: new C.TextureUniform({ typedArray: new Uint8Array([128, 128, 0, 255]), width: 1, height: 1 }) }, u_debug: { type: U.FLOAT, value: +(new URLSearchParams(location.search).get('debug') || 0) }, u_ciel: { type: U.VEC3, value: new C.Cartesian3(0.70, 0.78, 0.88) }
  };
  for (const s of ['a', 'b']) for (let k = 0; k < 7; k++) uniforms[`u_${s}${k}`] = { type: U.VEC4, value: new C.Cartesian4() };
  const shader = new C.CustomShader({ mode: C.CustomShaderMode.MODIFY_MATERIAL, lightingModel: C.LightingModel.UNLIT, uniforms, fragmentShaderText: GLSL });
  const cur = { a: new Float32Array(N), b: new Float32Array(N) };
  const pousser = s => { for (let k = 0; k < 7; k++) shader.setUniform(`u_${s}${k}`, new C.Cartesian4(cur[s][4 * k], cur[s][4 * k + 1], cur[s][4 * k + 2], cur[s][4 * k + 3])); };
  const anim = { a: null, b: null };
  const api = {
    shader,
    /* profil de jours par tranche ; transition douce (ease-in-out) entre l'état affiché et le nouvel état */
    profil(s, vals, ms = 1600, onFrame) {
      const from = Float32Array.from(cur[s]), to = new Float32Array(N);
      vals.forEach((v, i) => { to[i] = v ?? 0; }); for (let i = vals.length; i < N; i++) to[i] = to[vals.length - 1];
      if (anim[s]) cancelAnimationFrame(anim[s]);
      const t0 = performance.now();
      const step = t => {
        const x = ms ? Math.min(1, (t - t0) / ms) : 1, e = x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
        for (let i = 0; i < N; i++) cur[s][i] = from[i] + (to[i] - from[i]) * e;
        pousser(s); onFrame && onFrame(e);
        if (x < 1) anim[s] = requestAnimationFrame(step); else anim[s] = null;
      };
      step(t0 + (ms ? 0 : 1));
    },
    set(k, v) { shader.setUniform(k, v); },
    geoide(v) { shader.setUniform('u_geoide', v); },
    /* exposition : texture de la station (data/expo_<id>.png), décalages par secteur (m), rayon couvert (m) */
    exposition(url, dec, rayon) {
      shader.setUniform('u_expoTex', new C.TextureUniform({ url, minificationFilter: C.TextureMinificationFilter.LINEAR, magnificationFilter: C.TextureMagnificationFilter.LINEAR }));
      shader.setUniform('u_dec0', new C.Cartesian4(dec[0], dec[1], dec[2], dec[3])); shader.setUniform('u_dec1', new C.Cartesian4(dec[4], dec[5], dec[6], dec[7]));
      shader.setUniform('u_expoR', rayon);
    }
  };
  return api;
}
