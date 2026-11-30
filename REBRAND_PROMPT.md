# Rebrand task: "Verity" -> "GeoTrend AI"

This is a monorepo. The frontend is in apps/web (React + Vite + TypeScript + Tailwind). Do the task below. Do not change app logic, routing, or styling beyond what is listed.

Brand assets are already in apps/web/public/brand/:
- icon.svg and icon.png  (square pin icon, indigo; use as favicon)
- logo-horizontal-light.svg  (for LIGHT backgrounds)
- logo-horizontal-dark.svg   (for DARK backgrounds)

## Tasks
1. apps/web/index.html
   - Set <title> to "GeoTrend AI".
   - Add favicon links: <link rel="icon" type="image/svg+xml" href="/brand/icon.svg" />, a PNG fallback <link rel="icon" type="image/png" href="/brand/icon.png" />, and an apple-touch-icon pointing to /brand/icon.png.
   - Add a meta description and og:title. Keep theme-color.
2. apps/web/src/components/brand/Logo.tsx
   - Replace the text-only "Verity" with an <img> of the logo. Keep the same props (className, tone). tone="light" (used on dark backgrounds) must use logo-horizontal-dark.svg; tone="dark" (used on light backgrounds) must use logo-horizontal-light.svg. alt="GeoTrend AI". Make sure it is sized sensibly everywhere it is used (AuthLayout, AppShell, LandingPage).
3. Replace every visible "Verity" / "VERITY" with "GeoTrend AI" in apps/web/src (AuthLayout.tsx header and footer, AppShell.tsx, LandingPage.tsx, anything else a case-insensitive search finds). Replace the support email support@verity.example with the real one below if I filled it in, otherwise leave a clear TODO.
4. Backend visible text only: in apps/api/app/modules/email/templates/*.j2 (ar/en, html/txt) change "geeoai" to "GeoTrend AI"; set the FastAPI title in apps/api/app/main.py to "GeoTrend AI API"; update the titles in README.md and apps/web/README.md; set apps/web/package.json "name" to "geotrend-ai-web".
5. Do NOT change: JWT_ISSUER / JWT_AUDIENCE, DATABASE_URL, the localStorage key "geeoai:demo-session", the Celery app name, or anything in .env. Renaming those would break sessions or the database.
6. Finally run `npm run build` inside apps/web, fix any TypeScript errors, and give me a list of every file you changed.

## My new content (optional - edit before running; if a line is empty, skip it)
Support email:
Tagline:
Landing page headline:
Landing page subtext:
Other text changes:
