# GeoTrend AI web

## Run locally (npm run dev)

From the repository root:

```bash
cd apps/web
npm ci
npm run dev
```

Useful checks: `npm test`, `npm run typecheck`, and `npm run build`.

## Deploy to GitHub Pages

1. In GitHub, open **Settings > Pages**.
2. Set **Source** to **GitHub Actions**.
3. Push to `main` or run the deploy workflow manually.

`VITE_BASE` is set by `.github/workflows/deploy-web.yml` to `/<repository-name>/`; do not set it for local development. The app uses hash routing (`createHashRouter`), so page URLs stay after `#` and work on GitHub Pages without server rewrites. Data files are fetched from `${import.meta.env.BASE_URL}data/`, so they work under a base path too.

## Account setup

Visitors create accounts from **Create account** on the login page. New accounts are stored only in the browser's `localStorage` and always start with the `investor` role.

## Admin setup

1. Run `node scripts/make-admin-hash.mjs` from `apps/web`.
2. Enter the admin email and a password of at least 14 characters when prompted; the password input is hidden.
3. Paste the printed TypeScript snippet into `src/features/auth/adminAccount.ts`.
4. Never write the password in `adminAccount.ts`, any other file, or a command-line argument.

Until those placeholders are filled, admin login is disabled.

## Limits

This is a client-side demo, not real security. Accounts are stored per browser, there is no password reset or email verification, and the hidden administrator login only works in the browser where its hash was configured.

## Data files

All files live in `public/data` and are loaded by `src/features/prediction/service.ts`. The model itself is fetched lazily and compiled once in `src/features/prediction/model.ts`; it is not included in the JavaScript bundle.

- `model.json` → `ModelFile`: gradient-boosting trees (`ME`), 40 reference rows (`REF`), and dropdown/segment options (`OPT`).
- `model_metrics.json` → `ModelMetricFile`: model comparison, price-group errors, interval factors, and dataset details.
- `feature_importance.json` → `FeatureImportanceFile`: split-frequency shares for the primary model.
- `segments.json` → `SegmentsFile`: median asking price per m² and listing counts by region and property type.
- `places.json` → `PlacesFile`: approximate region and key-city marker centers.

The schema tests in `tests/data-schema.test.ts` validate all five files against the TypeScript types in `src/features/prediction/types.ts`. The prediction tests in `tests/prediction.test.ts` check all 40 reference rows, monotonicity in size, and unknown-compound handling.

Estimates are statistical predictions from asking prices (Property Finder Egypt, September 2025), not valuations.
