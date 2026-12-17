# OpenProvena — notes for agents

Open standard for assessing information credibility. FastAPI backend + Next.js 14 (pages router, i18n) frontend, orchestrated with Docker Compose (nginx + certbot included).

## Layout

- `backend/app/` — `main.py` (FastAPI app, docs at `/api/v1/docs`), `api/endpoints.py`, `services/analysis.py` (TrustAnalyzer: SSRF guards, signal scoring, fr/en strings in `TEXTS`), `core/`.
- `frontend/src/` — `pages/`, `components/` (`Layout`, `Header`, `Footer`, `SEO`, `SearchBar`, `TrustScore`, `FeatureCard`), `contexts/LanguageContext.tsx`, `locales/{fr,en}.json`, `lib/i18n.ts`, `services/api.ts`.
- `docker/` — `nginx.conf`, `conf.d/openprovena.conf.template` (rendu par `nginx-entrypoint.sh`, qui substitue `$DOMAIN` puis valide la config), `init-letsencrypt.sh`, `docker-compose.yml`, `Dockerfile.frontend|backend`.

## Commands

```bash
# Frontend
cd frontend && npx tsc --noEmit && npm run lint && npm run build
# Backend tests (no network / no DB needed)
cd backend && python -m pytest -q
# Local dev: `npm run dev` proxies /api/* to http://localhost:8000 (override: API_PROXY_TARGET)
```

Never run `npm run build` while `next dev` is running: it overwrites `.next` and the dev server starts returning 500s. Restart the dev server with `rm -rf .next` if it happens.

## Conventions

- Comments and commit messages in French; UI strings only through `t.*` keys present in **both** `locales/fr.json` and `locales/en.json` (verified by a test in the backend for analyzer strings, by hand for the frontend).
- Internal links use `next/link` (locale prefix is added automatically); external links use `<a target="_blank" rel="noopener noreferrer">`.
- Theme: cream background (`bg-cream-*`), orange accent (`primary-600` = `#f97316`), `font-display` = Space Grotesk, body = Inter, `rounded-xl/2xl` cards. Fonts are loaded by a `<link>` in `_document.tsx`; the CSP in `next.config.js` must keep `fonts.googleapis.com` (style-src) and `fonts.gstatic.com` (font-src) or the typography silently falls back.
- TLS: nginx serves `fullchain.pem` from `/etc/letsencrypt/live/$DOMAIN/`; a staging certificate (or a missing chain) is what produces the browser's "connection is not private" warning.
- Config: the root `.env` reaches the backend container through `env_file` in `docker/docker-compose.yml`. Service-internal URLs (`DATABASE_URL`, `REDIS_URL`, `NEO4J_URL`) are built there from `POSTGRES_*`/`NEO4J_*`, so a `localhost` URL in `.env` never overrides them. `Settings` rejects an empty, short or repo-default `SECRET_KEY` unless `DEBUG=true` — tests set one in `tests/conftest.py`. `CORS_ORIGINS` accepts a comma-separated string (`NoDecode`).

## Pièges vérifiés en production

- **Montage de dossier lié à l'inode.** Renommer ou déplacer un dossier monté dans un conteneur en cours d'exécution (`mv certbot/conf certbot/conf.bak`) ne le fait pas suivre : le conteneur reste attaché à l'ancien dossier. Symptôme vécu : `certbot` listait `openprovena.org-0001` expiré pendant que `nginx` servait `openprovena.org` valide. Après tout déplacement de `docker/certbot/conf`, recréer **tous** les conteneurs qui le montent (`up -d --force-recreate nginx certbot`).
- **Modifier un fichier monté ne recrée pas le conteneur.** `docker compose up -d nginx` ne fait rien si la config du compose n'a pas changé : le vhost n'est pas re-rendu. Utiliser `--force-recreate nginx` après toute modification de `conf.d/`.
- **Vérifier un build depuis un clone propre**, pas depuis l'arbre de travail : `.gitignore` peut masquer un fichier nécessaire (`frontend/src/lib/` l'a été), et le build local réussit quand même.
- **`wget --spider` est un mauvais healthcheck ici.** Busybox tente `::1` d'abord alors que Next n'écoute qu'en IPv4, et `HEAD` ne prouve pas que la page se rend. Le healthcheck du frontend utilise `node -e "fetch('http://127.0.0.1:3000/')…"`.
- **`ssl_stapling` est inutile** : Let's Encrypt ne publie plus d'OCSP, la directive ne produit qu'un `[warn]` à chaque `nginx -t`. Ne pas la réintroduire.
- **Locale et URLs.** Next sert la locale par défaut sans préfixe (`/explorer`) et les autres avec (`/en/explorer`). Toute URL construite à la main (canonical, `hreflang`, sitemap) doit respecter cette règle : concaténer une locale à un `asPath` déjà préfixé produit `/fr/en/…`, qui renvoie 404. `SEO.tsx` centralise ce calcul — ne pas reconstruire d'URLs ailleurs.
- **Les ports des services sont liés à `127.0.0.1`.** Nginx joint `frontend` et `backend` par le réseau Docker ; publier sur `0.0.0.0` n'apporte rien et expose. Constaté en production : `6379`, `9200`, `5432`, `7474`, `7687`, `9090`, `3000` et `8000` étaient joignables depuis Internet, Elasticsearch répondait sans authentification (`xpack.security.enabled=false`) et Neo4j retombait sur `neo4j/password` quand `NEO4J_PASSWORD` manque.
- **Redis : le code avale l'échec.** `analysis.py::_get_redis` intercepte toute exception et désactive cache et historique avec un simple `logger.warning`. Une divergence d'authentification (Redis avec mot de passe, URL sans) ne casse donc rien de visible : `/explorer` renvoie `history: []` pour toujours. Vérifier `docker logs openprovena-backend | grep "Redis unavailable"` avant de conclure qu'un cache fonctionne.
- **`REDIS_PASSWORD` est optionnel, mais pas par interpolation directe.** `--requirepass ${REDIS_PASSWORD:-}` produit `--requirepass --maxmemory` quand la valeur est vide : l'option avale l'argument suivant et la limite mémoire saute. La commande passe donc par le shell du conteneur (`$${REDIS_PASSWORD:+--requirepass ...}`), ce qui garde aussi le mot de passe hors de la configuration rendue. Côté client, `redis://:${REDIS_PASSWORD:-}@redis:6379/0` fonctionne dans les deux cas : redis-py ignore un mot de passe vide (vérifié).
- **Le worker Celery hérite du healthcheck du backend.** `celery-worker` se construit avec `Dockerfile.backend`, dont le `HEALTHCHECK` interroge `http://localhost:8000/health`. Un worker n'écoute pas en HTTP : sans `healthcheck` explicite dans le compose, il reste « unhealthy » pour toujours. Celui du compose interroge le worker lui-même (`celery inspect ping -d celery@$HOSTNAME`, code 0 vivant / 69 absent).
- **`celery-worker` doit lire `../.env`.** Il ne recevait que les variables du bloc `environment` : sans `SECRET_KEY`, `Settings` refuse de démarrer et le worker boucle au redémarrage. Le backend lisait `../.env`, pas lui — d'où un `env_file` identique sur les deux services.
- **Aucun producteur de tâches aujourd'hui.** Ni `@shared_task`, ni `.delay()`, ni `apply_async` dans `backend/app/` : `celery_app.py` et le service `celery-worker` sont de l'échafaudage. Un `redis-cli LLEN celery` à 0 ne prouve donc rien sur la santé de la chaîne.
- **Nom du projet Compose = `docker`**, dérivé du dossier `docker/`. Les conteneurs s'appellent `openprovena-*` parce que `container_name` est fixé service par service ; `celery-worker` n'en a pas et `deploy.replicas: 2` lui donne `docker-celery-worker-1|2`. Un préfixe `docker-` n'indique donc pas un ancien déploiement.
- **Elasticsearch tourne avec `xpack.security.enabled=true` et sans TLS HTTP.** Le port n'écoute que sur la boucle locale, mais toute requête exige `-u elastic:$ELASTIC_PASSWORD`. TLS serait la suite logique, au prix de certificats à distribuer aux clients.
- **`ELASTIC_PASSWORD` n'est appliqué qu'à l'initialisation.** Sur un volume existant, le mot de passe ne change pas : utiliser `bin/elasticsearch-reset-password -u elastic` dans le conteneur.
- **`NEO4J_AUTH` ne change pas le mot de passe d'une base existante** — vérifié : une base initialisée avec `firstpass`, relancée avec `NEO4J_AUTH=neo4j/secondpass`, refuse `secondpass` et accepte toujours `firstpass`. La modification passe par `cypher-shell ... "ALTER USER neo4j SET PASSWORD FROM 'ancien' TO 'nouveau'"`.
- **Le healthcheck Neo4j utilise `cypher-shell`** avec le mot de passe extrait de `NEO4J_AUTH` (`$${NEO4J_AUTH#neo4j/}`) : l'ancien test finissait par `|| true` et restait vert même base arrêtée. Attention, Neo4j verrouille temporairement l'authentification après plusieurs échecs consécutifs.
- **Ni Elasticsearch ni Neo4j ne sont utilisés par le code.** Aucune référence hors `core/config.py`, et `/narratives` comme `/graph` renvoient des données statiques. Ces deux services consomment environ 1,5 Go pour rien.
