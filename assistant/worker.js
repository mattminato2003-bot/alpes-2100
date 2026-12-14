/* Alpes 2100 : relais Cloudflare Worker pour l'assistant de l'espace « Questions ».
   Rôle limité, par construction :
   - /interpreter : transforme une question libre en requête structurée (JSON) ; le site la valide puis calcule la réponse.
   - /rediger     : reformule en français courant une réponse déjà calculée par le site ; le site vérifie que chaque
                    nombre de la reformulation figure dans le calcul, sinon il l'écarte.
   Le modèle ne reçoit aucune donnée brute et ne produit aucun chiffre utilisé tel quel.
   Aucune clé n'est nécessaire : le modèle est appelé par la liaison Workers AI (env.AI) du compte Cloudflare.
   Sur l'offre gratuite Workers, au-delà du quota quotidien gratuit, les appels échouent (pas de facturation) et le site
   répond alors seul, sans modèle de langage. */

const MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const SCHEMA = `{
  "intent": "passe | futur | classement | altitude | nordsud | exposition | temperature | scenarios | station | comparer | relation | definition | methode | indispo | aide",
  "lieux": ["noms de lieux tels qu'écrits : département, massif, vallée, ville, station de ski ; 2 ou 3 pour comparer ; vide si toutes les Alpes"],
  "alt": "altitude en mètres (nombre) ou null",
  "per": "2021-2040 | 2041-2060 | 2081-2100 | null",
  "scn": "RCP4.5 | RCP8.5 | both | null",
  "var": "jours | neige | temp | null",
  "seuil": "30 | 60 | 90 | 100 | 120 | null",
  "year": "année passée entre 1961 et 2014 ou null",
  "terme": "rcp45 | rcp85 | rcp | reanalyse | projection | ensemble | dispersion | reference | climatologie | tranche | jours30 | neigemm | seuil100 | crocus | nuts3 | null",
  "why": "pour indispo : ce qui manque, en une phrase",
  "notes": ["remarques utiles à l'utilisateur, par ex. période ramenée à la plus proche"]
}`;

const SYS_INTERPRETER = `Tu traduis des questions en français sur l'enneigement des Alpes françaises en une requête JSON pour un atlas.
Données disponibles, et seulement elles : 6 départements (Haute-Savoie 74, Savoie 73, Isère 38, Hautes-Alpes 05, Alpes-de-Haute-Provence 04, Alpes-Maritimes 06), par tranches de 100 m entre 600 et 3 100 m ;
variables : jours = jours par an avec au moins 30 cm de neige naturelle au sol ; neige = neige tombée de novembre à avril en mm d'eau ; temp = température moyenne de novembre à avril ;
exposition des versants : décalage d'altitude équivalente observé par satellite (Sentinel-2, 2018-2025) entre versants nord et sud, pour un secteur par département, appliqué aux jours de neige ;
passé : chaque saison de 1961 à 2014 (réanalyse) ; futur : moyennes sur 2021-2040, 2041-2060, 2081-2100 pour RCP4.5 (émissions modérées) et RCP8.5 (fortes émissions) ; référence 1986-2005.
Intentions : passe (une année ou l'évolution passée), futur (valeur future en un lieu), classement (quels départements les plus touchés), altitude (où se situe un seuil de jours), nordsud (comparaison des régions Alpes du Nord / Alpes du Sud), exposition (versant nord / sud, ubac / adret, orientation ou ensoleillement d'une pente : ne pas confondre avec nordsud), temperature (réchauffement), scenarios (différence entre émissions modérées et fortes), station (une station de ski), comparer (2 ou 3 lieux), relation (lien température / neige), definition (sens d'un terme), methode (sources, fiabilité), indispo (hors des données : autre région, neige de culture, date précise future, économie, prévision météo), aide (salutation ou question vague).
« Aujourd'hui » ou « actuellement » : il n'y a pas de données récentes ; utilise la référence et l'ajoute dans notes. « En 2100 » = 2081-2100 ; « en 2050 » = 2041-2060 ; « en 2030 » = 2021-2040 ; 2061-2080 n'existe pas : prends la période la plus proche et ajoute une note.
Une question de suite (« et à 2 000 m ? ») reprend les éléments de la requête précédente fournie.
Réponds uniquement par un objet JSON de cette forme, sans texte autour :
${SCHEMA}`;

const SYS_REDIGER = `Tu reformules pour un large public, en français clair, la réponse calculée par un atlas climatique sur l'enneigement des Alpes.
Règles strictes : 2 à 4 phrases ; n'utilise que les nombres présents dans le calcul fourni, écrits de la même façon (mêmes arrondis, mêmes unités) ; n'invente aucune donnée, cause, date ou conséquence ;
dis « émissions modérées » pour RCP4.5 et « fortes émissions » pour RCP8.5 ; rappelle que 1986-2005 est la fin du XXᵉ siècle, pas le climat actuel, si la réponse s'y réfère ;
ne présente jamais une corrélation comme une cause ; pas de titre, pas de liste, pas de markdown.`;

const json = (o, status, origin) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': origin, 'vary': 'Origin' } });
const hits = new Map(); // limite simple par adresse IP et par instance : 20 requêtes par minute
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000); h.push(now); hits.set(ip, h); if (hits.size > 5000) hits.clear(); return h.length > 20; }
const text = r => typeof r === 'string' ? r : r && typeof r.response === 'string' ? r.response : r && r.response ? JSON.stringify(r.response) : '';
function firstJSON(s) { const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } }

export default {
  async fetch(req, env) {
    const allowed = (env.ALLOWED_ORIGIN || 'https://mattminato2003-bot.github.io').split(',').map(s => s.trim());
    const origin = req.headers.get('origin') || '';
    const ok = allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const allow = ok ? origin : allowed[0];
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': allow, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', 'vary': 'Origin' } });
    const path = new URL(req.url).pathname;
    if (req.method === 'GET' && path === '/') return json({ service: 'Alpes 2100, relais de l\'assistant', routes: ['/interpreter', '/rediger'] }, 200, allow);
    if (req.method !== 'POST' || !ok) return json({ erreur: 'requête refusée' }, 403, allow);
    if (limited(req.headers.get('cf-connecting-ip') || '?')) return json({ erreur: 'trop de requêtes, réessayez dans une minute' }, 429, allow);
    let body; try { body = await req.json(); } catch (e) { return json({ erreur: 'JSON invalide' }, 400, allow); }
    const model = env.MODEL || MODEL, q = String(body.question || '').slice(0, 300);
    if (!q) return json({ erreur: 'question vide' }, 400, allow);
    try {
      if (path === '/interpreter') {
        const ctx = `Requête précédente : ${JSON.stringify(body.precedente || null).slice(0, 600)}\nLecture automatique du site (peut être fausse) : ${JSON.stringify(body.locale || null).slice(0, 600)}\nQuestion : ${q}`;
        const r = await env.AI.run(model, { messages: [{ role: 'system', content: SYS_INTERPRETER }, { role: 'user', content: ctx }], max_tokens: 300, temperature: 0 });
        const o = firstJSON(text(r));
        return o ? json({ requete: o }, 200, allow) : json({ erreur: 'réponse illisible' }, 502, allow);
      }
      if (path === '/rediger') {
        const calc = String(body.calcul || '').slice(0, 3500), notes = (Array.isArray(body.notes) ? body.notes : []).join(' ').slice(0, 500);
        const r = await env.AI.run(model, { messages: [{ role: 'system', content: SYS_REDIGER }, { role: 'user', content: `Question : ${q}\nTitre : ${String(body.titre || '').slice(0, 200)}\nCalcul : ${calc}\nRemarques : ${notes}` }], max_tokens: 260, temperature: 0.2 });
        const t = text(r).replace(/[*#_`]/g, '').trim();
        return t ? json({ texte: t.slice(0, 1200) }, 200, allow) : json({ erreur: 'réponse vide' }, 502, allow);
      }
      return json({ erreur: 'route inconnue' }, 404, allow);
    } catch (e) {
      return json({ erreur: 'modèle indisponible (quota gratuit atteint ?)' }, 503, allow);
    }
  }
};
