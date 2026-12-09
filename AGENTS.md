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
