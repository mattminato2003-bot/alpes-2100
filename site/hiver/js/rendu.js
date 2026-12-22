/* Alpes 2100, carte d'hiver : calcul des images de la carte 3D dans la carte graphique (WebGL 2).
   Chaque tuile est calculée en deux temps :
   1. préparation : l'hiver observé et le sol sans neige par Sentinel-2 (13,5 m), affinés par la photo aérienne et par le
      relief, plus l'altitude « équivalente » pour la neige (altitude + versant). Gardée en mémoire.
   2. mélange : la neige est posée là où la durée d'enneigement C3S de la période atteint le seuil choisi. Changer de
      période ne refait que ce mélange.
   Au-dessous de 13 m, le détail est reconstruit (photo d'été et relief), pas observé. */
window.HIVER = (function () {
  const HV = {}, TS = 512, B = new URL('t/', document.baseURI).href, MT = 'https://tiles.mapterhorn.com/';
  let gl, cv, prep, mix, poids, index, fbo;
  const attr = 'opt';

  /* ---------- fichiers ---------- */
  const lru = (max, fin) => { const m = new Map(); return { m, get(k) { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }, set(k, v) { m.set(k, v); while (m.size > max) { const a = m.keys().next().value, o = m.get(a); m.delete(a); fin && fin(o); } } }; };
  const images = lru(260); // images décodées, partagées par les tuiles voisines
  const OPT = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  HV.octets = 0;
  function image(url) {
    let p = images.get(url); if (p) return p;
    p = fetch(url, { credentials: 'omit' }).then(r => r.ok ? r.blob() : null).then(b => { if (!b) return null; HV.octets += b.size; return createImageBitmap(b, OPT); })
      .catch(() => { images.m.delete(url); return null; });
    images.set(url, p); return p;
  }
  const dem = (z, x, y) => { const n = 2 ** z; return y < 0 || y >= n ? Promise.resolve(null) : image(`${MT}${z}/${(x + n) % n}/${y}.webp`); };
  const couvert = (z, x, y) => { if (z === 12) return index.set.has(x * 65536 + y); const c = index.cadres[z]; return !!c && x >= c[0] && x < c[2] && y >= c[1] && y < c[3]; };

  /* ---------- WebGL ---------- */
  const VS = `#version 300 es
  out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  // uv : (0,0) = coin nord-ouest de la tuile (les textures sont chargées sans retournement)
  const PREP = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec2 uv; layout(location=0) out vec4 oH; layout(location=1) out vec4 oN;
  uniform sampler2D H,N,E,D,O,L; uniform vec4 wB,wD,wL; uniform float pxD,larg,fin,photo; uniform vec2 marge; uniform vec3 sol;
  float alt(vec2 p){ vec3 c=texelFetch(D,ivec2(p),0).rgb*255.; return c.r*256.+c.g+c.b/256.-32768.; }
  float altL(vec2 p){ p-=.5; vec2 i=floor(p),f=p-i; return mix(mix(alt(i),alt(i+vec2(1,0)),f.x),mix(alt(i+vec2(0,1)),alt(i+vec2(1,1)),f.x),f.y); }
  vec3 normale(vec2 p,float d){ return normalize(vec3(altL(p-vec2(d,0))-altL(p+vec2(d,0)),altL(p+vec2(0,d))-altL(p-vec2(0,d)),2.*d*pxD)); }
  float dir(vec3 n){ return max(0.,dot(n,sol)); }
  float modele(float d){ return .37+.14*smoothstep(0.,.12,d)+.56*pow(d,1.1); }
  vec3 lin(vec3 c){ return pow(c,vec3(1.95)); } vec3 aff(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./1.95)); }
  float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
  vec4 cub(float f){ float a=1.-f; return vec4(a*a*a,3.*f*f*f-6.*f*f+4.,3.*a*a*a-6.*a*a+4.,f*f*f)/6.; }
  // agrandissement bicubique : pas de carreaux visibles quand 13 m sont étalés sur des dizaines de pixels
  vec4 lisse(sampler2D T,vec2 u){ vec2 s=vec2(textureSize(T,0)),p=u*s-.5,i=floor(p),f=p-i; vec4 X=cub(f.x),Y=cub(f.y); vec2 gx=vec2(X.x+X.y,X.z+X.w),gy=vec2(Y.x+Y.y,Y.z+Y.w);
    vec2 hx=vec2(-1.+X.y/gx.x,1.+X.w/gx.y)+i.x+.5,hy=vec2(-1.+Y.y/gy.x,1.+Y.w/gy.y)+i.y+.5;
    return (texture(T,vec2(hx.x,hy.x)/s)*gx.x+texture(T,vec2(hx.y,hy.x)/s)*gx.y)*gy.x+(texture(T,vec2(hx.x,hy.y)/s)*gx.x+texture(T,vec2(hx.y,hy.y)/s)*gx.y)*gy.y; }
  void main(){
    vec2 ub=(wB.xy+uv*wB.zw)*(512./514.)+1./514.; vec2 pd=marge+(wD.xy+uv*wD.zw)*512.;
    float agr=1./wB.z; // agrandissement par rapport à l'image satellite
    vec3 h=lin(agr>1.5?lisse(H,ub).rgb:texture(H,ub).rgb), n=lin(agr>1.5?lisse(N,ub).rgb:texture(N,ub).rgb);
    float e=(texture(E,(wB.xy+uv*wB.zw)*(256./258.)+1./258.).r*255.-128.)*3.;
    float a=altL(pd); vec3 nf=normale(pd,max(.75,wD.z)); float raide=smoothstep(.72,.46,nf.z);
    float lh=lum(h);
    if(fin>0.){
      vec3 ng=normale(pd,min(13./pxD,marge.x-1.5)); float dn=dir(nf),dg=dir(ng);
      // photo aérienne rapportée à sa propre moyenne à 13 m : seul le détail est gardé, pas la couleur d'été
      vec3 q=vec3(1.); float r=1.;
      vec4 o=texture(O,uv), l=lisse(L,wL.xy+uv*wL.zw);
      if(photo>0.&&min(o.a,l.a)>.9){ vec3 oo=pow(o.rgb,vec3(2.2))+.012,ll=pow(l.rgb,vec3(2.2))+.012; r=clamp(lum(oo)/lum(ll),.16,2.6); q=clamp(oo/ll,.2,2.6); }
      float sl=smoothstep(.16,.42,lh); // au soleil dans l'image d'hiver ? à l'ombre, seul le ciel éclaire
      float am=(.55+.45*nf.z)/(.55+.45*ng.z), di=modele(dn)/modele(dg);
      float g=mix(1.,mix(am,di,sl),fin), gn=mix(1.,di,fin);
      // neige : pleine, elle n'a presque pas de grain ; clairsemée, les arbres et rochers sombres de la photo ressortent
      float sat=max(h.r,max(h.g,h.b)); float plein=smoothstep(.34,.74,lh)*(1.-raide*.8)+(1.-sl)*smoothstep(.05,.16,lh)*.55;
      float rh=mix(pow(r,1.25),pow(r,.16),clamp(plein,0.,1.));
      // rochers raides dégagés
      float roc=raide*smoothstep(1.02,.8,r)*sl; h*=g*mix(1.,rh,fin); h*=1.-.5*roc*fin;
      n*=gn*mix(vec3(1.),mix(vec3(r),q,.6),fin);
    }
    n=mix(vec3(1.1,1.,.84)*lum(n),n,.62); // prairies et forêts : teinte d'hiver plutôt que de fin d'été
    h*=mix(1.3,1.,smoothstep(.12,.4,lh)); // ombres un peu ouvertes, comme sur une photo
    float q16=clamp((a+e-240.*raide+500.)*8.,0.,65535.);
    oH=vec4(aff(h),floor(q16/256.)/255.); oN=vec4(aff(n),mod(floor(q16),256.)/255.);
  }`;
  const MIX = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 uv0; out vec4 o; vec2 uv;
  uniform sampler2D H,N,P,J; uniform vec4 wP; uniform vec3 T; uniform float seuil,flou,px,sat;
  float jours(float a){ float b=clamp(a/100.,0.,62.99); int i=int(b); float f=b-float(i);
    vec2 u=clamp(wP.xy+uv*wP.zw,0.,1.); vec2 v=vec2(u.x,clamp(u.y*.5,.002,.498)); vec3 p=texture(P,v).rgb,q=texture(P,v+vec2(0,.5)).rgb;
    float w[6]=float[6](p.r,p.g,p.b,q.r,q.g,q.b); float s=0.,t=0.;
    for(int k=0;k<6;k++){ s+=w[k]*mix(texelFetch(J,ivec2(i,k),0).r,texelFetch(J,ivec2(i+1,k),0).r,f); t+=w[k]; } return s/max(t,.01); }
  float hh(vec2 p){ uvec2 q=uvec2(ivec2(p)); q=q*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return float(n>>8)/16777216.; }
  float br(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
  void main(){
    uv=vec2(uv0.x,1.-uv0.y); // l'écran a son origine en bas
    vec2 t=uv*512.; ivec2 ip=min(ivec2(t),511); vec4 h=texelFetch(H,ip,0),n=texelFetch(N,ip,0);
    float a=(floor(h.a*255.+.5)*256.+floor(n.a*255.+.5))/8.-500.;
    float j=jours(a), p=clamp((j-seuil)/flou+.5,0.,1.);
    // plaques : bruit de 900 m à 7 m ; les échelles plus fines que le pixel sont remplacées par un mélange
    float s=0.,w=0.,l=900.,k=1.; for(int i=0;i<8;i++){ float v=smoothstep(1.5,4.,l/px); s+=(br((T.xy+uv*T.z)/l+float(i)*17.)-.5)*k*v; w+=k*k*v; l*=.5; k*=.86; }
    float b=w>0.?.5+s/sqrt(w)*.95:.5; float larg=mix(.9,.16,smoothstep(.3,2.2,w));
    float c=smoothstep(-larg,larg,(p*(1.+2.*larg)-larg)-b); if(p<=0.)c=0.; if(p>=1.)c=1.;
    vec3 v=mix(n.rgb*n.rgb,h.rgb*h.rgb,c); v=sqrt(v); v=mix(v,v*v*(3.-2.*v),.35)*vec3(1.03,1.02,1.01); o=vec4(min(v,1.),1.); // un peu de contraste
  }`;
  function prog(vs, fs) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return { p, u };
  }
  function tex(img, f, lisse = true) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); else gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, TS, TS);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lisse ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lisse ? gl.LINEAR : gl.NEAREST); return t;
  }
  const lier = (P, noms) => noms.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], i); });
  function contexte() {
    cv = new OffscreenCanvas(TS, TS); gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 indisponible');
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    prep = prog(VS, PREP); mix = prog(VS.replace(/uv/g, 'uv0'), MIX); fbo = gl.createFramebuffer(); gl.bindVertexArray(gl.createVertexArray());
    const un = new ImageData(1, 1); HV.vide = tex(un); HV.poids = tex(poids); HV.lut = new Map(); prets.m.clear();
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  }
  const prets = lru(130, p => p.then(o => { if (o && gl && o.gl === gl) { gl.deleteTexture(o.h); gl.deleteTexture(o.n); } }));

  HV.init = async () => {
    const [i, p] = await Promise.all([fetch(B + 'index.json').then(r => { if (!r.ok) throw new Error('t/index.json : ' + r.status); return r.json(); }), image(B + 'poids.png')]);
    index = i; index.set = new Set(i.z12.map(([x, y]) => x * 65536 + y)); poids = p; contexte();
  };

  /* ---------- 1. préparation d'une tuile ---------- */
  const DZ = 15; // relief le plus fin demandé pour l'éclairage
  async function preparer(z, x, y) {
    let zb = Math.min(z, 12); while (zb > 7 && !couvert(zb, x >> (z - zb), y >> (z - zb))) zb--;
    const db = z - zb, bx = x >> db, by = y >> db, nom = `${zb}/${bx}_${by}.webp`;
    if (!couvert(zb, bx, by)) return null;
    let zd = Math.min(z, DZ), dx, dy, d0; for (; zd > 6; zd--) { dx = x >> (z - zd); dy = y >> (z - zd); if ((d0 = await dem(zd, dx, dy))) break; }
    const voisins = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) voisins.push(!i && !j ? d0 : dem(zd, dx + i, dy + j));
    const photo = z >= 13, zo = z + 1, zl = 13, dl = z - 12, k = dl;
    const orth = (zz, xx, yy) => { // photo aérienne IGN, complétée par swisstopo le long de la frontière
      const c = 'o' + zz + '/' + xx + '/' + yy; let p = images.get(c); if (p) return p;
      p = Promise.all(['ign', 'ch'].map(q => M._dbg.orthoTile(q, zz, xx, yy).catch(() => null))); images.set(c, p); return p;
    };
    const quatre = (zz, xx, yy) => Promise.all([0, 1, 2, 3].map(i => orth(zz, xx * 2 + (i & 1), yy * 2 + (i >> 1))));
    const [h, n, e, V, O, L] = await Promise.all([image(B + 'h/' + nom), image(B + 'n/' + nom), image(B + 'e/' + nom), Promise.all(voisins), photo ? quatre(zo, x, y) : null, photo ? quatre(zl, x >> k, y >> k) : null]);
    if (!h || !n || !e) return null;
    if (!gl) contexte();
    // relief avec 16 px de bord pris aux tuiles voisines : l'éclairage ne montre pas les joints
    const m = 16, c = new OffscreenCanvas(TS + 2 * m, TS + 2 * m), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, c.width, c.height);
    if (d0) { g.drawImage(d0, 0, 0, c.width, c.height); V.forEach((v, i) => v && g.drawImage(v, m + (i % 3 - 1) * TS, m + ((i / 3 | 0) - 1) * TS, TS, TS)); }
    const mosa = Q => { const c = new OffscreenCanvas(TS, TS), g = c.getContext('2d'); let ok = false; Q && Q.forEach((q, i) => [q[1], q[0]].forEach(b => { if (b) { ok = true; g.drawImage(b, (i & 1) * 256, (i >> 1) * 256, 256, 256); } })); return ok ? c : null; };
    const co = mosa(O), cl = mosa(L), lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / 2 ** z)));
    const T = [tex(h), tex(n), tex(e), tex(c, 0, false), co ? tex(co) : HV.vide, cl ? tex(cl) : HV.vide], sh = tex(null, 0, false), sn = tex(null, 0, false), u = prep.u;
    const fen = (zz) => { const q = z - zz, s = 1 / 2 ** q; return [x * s - (x >> q), y * s - (y >> q), s, s]; };
    gl.useProgram(prep.p); gl.viewport(0, 0, TS, TS); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.disable(gl.BLEND);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sh, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, sn, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); lier(prep, [['H', T[0]], ['N', T[1]], ['E', T[2]], ['D', T[3]], ['O', T[4]], ['L', T[5]]]);
    gl.uniform4fv(u.wB, fen(zb)); gl.uniform4fv(u.wD, fen(zd)); gl.uniform4fv(u.wL, photo ? fen(12) : [0, 0, 1, 1]);
    gl.uniform1f(u.pxD, 40075016.686 * Math.cos(lat) / 2 ** zd / TS); gl.uniform1f(u.fin, z > zb && d0 ? 1 : 0); gl.uniform1f(u.photo, co && cl ? 1 : 0); gl.uniform2f(u.marge, m, m);
    const az = 161.1 * Math.PI / 180, el = 29.5 * Math.PI / 180; gl.uniform3f(u.sol, Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    T.forEach(t => t !== HV.vide && gl.deleteTexture(t));
    return { h: sh, n: sn, gl, partiel: V.some(v => !v) };
  }

  /* ---------- 2. mélange selon la période ---------- */
  function lut(cle, E) { // E : { jours: Float32Array(6 x 64), seuil }
    let t = HV.lut.get(cle); if (t) return t;
    t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 64, 6, 0, gl.RED, gl.FLOAT, E.jours);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    HV.lut.set(cle, t); if (HV.lut.size > 40) { const [k, o] = HV.lut.entries().next().value; gl.deleteTexture(o); HV.lut.delete(k); } return t;
  }
  HV.tuile = async (E, z, x, y) => {
    const k = z + '/' + x + '/' + y; let p = prets.get(k);
    if (p) { const o = await p; if (o && o.gl !== gl) p = null; }
    if (!p) { p = preparer(z, x, y); prets.set(k, p); p.then(o => { if (!o) prets.m.delete(k); }, () => prets.m.delete(k)); }
    const o = await p; if (!o) return null; if (!gl || o.gl !== gl) return HV.tuile(E, z, x, y);
    const u = mix.u, C = 40075016.686, tm = C / 2 ** z, [m0, m1, m2, m3] = A.RM.merc, X = x * tm - C / 2, Y = C / 2 - y * tm;
    const t = lut(E.cle, E); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(mix.p); gl.viewport(0, 0, TS, TS);
    lier(mix, [['H', o.h], ['N', o.n], ['P', HV.poids], ['J', t]]);
    gl.uniform4f(u.wP, (X - m0) / (m2 - m0), (m3 - Y) / (m3 - m1), tm / (m2 - m0), tm / (m3 - m1)); gl.uniform3f(u.T, x * tm, y * tm, tm); gl.uniform1f(u.px, tm / TS);
    gl.uniform1f(u.seuil, E.seuil); gl.uniform1f(u.flou, 60);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv.transferToImageBitmap();
  };
  HV._ = { prets, images };
  return HV;
})();
