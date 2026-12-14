# Assistant de l'espace « Questions » : relais Cloudflare (facultatif)

Sans ce relais, l'espace Questions fonctionne déjà : le site comprend les questions courantes et calcule chaque réponse
dans le navigateur (`site/v6/js/parser.js` et `site/v6/js/engine.js`), sans IA, sans compte et sans coût.

Le relais ajoute un modèle de langage (Workers AI, modèle Mistral Small 3.1 par défaut) qui :

1. comprend les questions formulées librement et les transforme en requête structurée, validée ensuite par le site ;
2. reformule la réponse calculée en français courant. Le site vérifie que chaque nombre de cette reformulation figure
   dans le calcul. Sinon, il garde sa propre rédaction.

Le modèle ne fournit jamais un chiffre affiché tel quel. Aucune clé d'API n'est utilisée, ni dans le site ni dans le dépôt.

## Coût

Offre gratuite Workers + Workers AI : 10 000 « neurons » par jour, soit environ 80 à 100 questions par jour avec Mistral
Small 3.1 (deux appels par question). Sur l'offre gratuite, au-delà de ce quota, les appels sont refusés jusqu'au
lendemain. Ils ne sont pas facturés, et le site répond alors seul. Rien n'est payant tant que l'offre payante Workers
n'est pas souscrite. Pour plus de questions par jour sans payer, mettre `MODEL = "@cf/google/gemma-4-26b-a4b-it"`
(environ 3 fois moins de neurons par question).

## Déploiement par le tableau de bord (sans ligne de commande)

1. Créer un compte gratuit sur https://dash.cloudflare.com/sign-up.
2. Menu **Compute (Workers)** > **Workers & Pages** > **Create** > **Create Worker**. Nommer le Worker
   `alpes2100-assistant`, puis **Deploy**.
3. **Edit code** : remplacer tout le code par le contenu de `worker.js`, puis **Deploy**.
4. Onglet **Settings** > **Bindings** > **Add** > **Workers AI**. Nom de la variable : `AI`.
5. (Facultatif) **Settings** > **Variables and Secrets** : `ALLOWED_ORIGIN` = `https://mattminato2003-bot.github.io`
   (valeur par défaut déjà prévue dans le code), `MODEL` pour changer de modèle.
6. Copier l'adresse du Worker (du type `https://alpes2100-assistant.<sous-domaine>.workers.dev`).
7. La coller dans `site/v6/js/config.js` (et `site/v5/js/config.js`), champ `assistant`, puis publier le site.

Adresse en service : `https://alpes-2100-assistant.mattxx03yt.workers.dev` (déjà renseignée).

## Mise à jour du code du relais

Quand `worker.js` change dans le dépôt (par exemple l'intention `exposition` pour les questions sur les versants nord / sud),
recoller son contenu dans **Edit code** puis **Deploy**. Ce n'est pas bloquant : si le relais déployé est plus ancien,
le site garde sa propre lecture pour les questions qu'il sait mieux classer (versants).

## Déploiement en ligne de commande

```
cd assistant
npx wrangler login
npx wrangler deploy
```

## Vérification

`https://<adresse du Worker>/` doit répondre `{"service":"Alpes 2100, relais de l'assistant",...}`. Dans l'espace
Questions, la phrase sous les huit questions indique alors « Assistant conversationnel actif ».
