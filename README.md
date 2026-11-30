# GeoTrend AI

Web platform scaffold with email/password registration, six-digit email OTP verification, file-only KYC upload, and a dashboard with a location map. The ML/data-analysis part is reserved for later.

**Implemented so far:** Auth + email verification (backend, `apps/api`) and simplified KYC file upload with admin review (backend, `apps/api`). `apps/web` is unchanged.

## Structure

- `apps/api`: FastAPI backend organized by feature under `app/modules`, plus Alembic migrations, Celery workers, a small CLI and tests.
- `apps/web`: Next.js App Router frontend with route groups for public, onboarding and dashboard pages.
- `ml`, `packages`, `docs`: placeholders reserved for future work.
- `infra`: placeholders for Docker, Nginx and CI configuration.

## Run

```bash
cp .env.example .env   # then edit SECRET_KEY, KYC_ENCRYPTION_KEY and generated passwords
make up                # db, redis, mailpit, api, celery_worker, web
make migrate           # alembic upgrade head inside the api container
```

API: http://localhost:8000/health — Web: http://localhost:3000 — Mailpit UI: http://localhost:8025

For local http development set `COOKIE_SECURE=false` in `.env` (Secure cookies are not sent over plain http). `CORS_ORIGINS` is a comma-separated list of explicit origins (credentials enabled, `*` is never allowed).

Set `ENV=development` only for local development. `ConsoleProvider` may print the OTP only in that environment; every other environment suppresses the code. In production, use `ENV=production`, a real email provider and a strong random `SECRET_KEY`.

## Email OTP flow locally (Mailpit)

With the default `.env.example` (`EMAIL_PROVIDER=smtp`, `SMTP_HOST=mailpit`, `SMTP_PORT=1025`):

1. `POST /api/v1/auth/register` with `{full_name, email, password, locale}`.
2. The Celery worker sends an Arabic or English email containing a six-digit code. Open http://localhost:8025 and read the code from the message.
3. `POST /api/v1/auth/verify-email` with `{email, code}`. Codes expire after 10 minutes, allow 5 wrong attempts, and are single-use. After 5 wrong attempts, request a new code with `POST /api/v1/auth/resend-verification`.
4. `POST /api/v1/auth/login` now succeeds.

Codes are generated with `secrets` and stored only as HMAC-SHA256 hashes using `SECRET_KEY`; no verification links are sent and `FRONTEND_URL` is not used by the email flow. Resends are generic, have a 60-second cooldown and are limited to 3 per hour per email (plus the existing per-IP limit). Templates are chosen by the user's `locale` (`ar` default or `en`).

Providers are selected with `EMAIL_PROVIDER`: `console` (logs a masked notice, prints the code only when `ENV=development`), `smtp` (Mailpit locally) or `resend` (set `RESEND_API_KEY`).

## API summary

All endpoints are under `/api/v1`. Errors use `{"error": {"code": "...", "message": "..."}}`.

### Auth and users

| Endpoint | Description |
| --- | --- |
| `POST /auth/register` | Create unverified user + enqueue OTP email. Generic 201 even for duplicate emails (no enumeration). Limit: 5/h per IP. |
| `POST /auth/verify-email` | Body `{email, code}`. Codes are 6 digits, expire in 10 minutes, allow 5 attempts and are single-use. Error codes: `OTP_INVALID`, `OTP_EXPIRED`, `OTP_ATTEMPTS_EXCEEDED`. Limit: 20/15 min per IP. |
| `POST /auth/resend-verification` | Body `{email}`. Generic 200 always; sends only for existing unverified users, invalidates older codes. Cooldown: 60 s per email; limits: 3/h per email, 10/h per IP. |
| `POST /auth/login` | Returns access token (JWT, 15 min) + user summary; sets rotated refresh token as httpOnly `SameSite=Lax` cookie (7 days). Unverified users get `EMAIL_NOT_VERIFIED`. Limit: 5/15 min per IP+email. |
| `POST /auth/refresh` | Reads refresh cookie, rotates it (old revoked), returns new access token. Reuse of a revoked token revokes all of the user's sessions. |
| `POST /auth/logout` | Revokes the current refresh token and clears the cookie. |
| `GET /users/me` | Bearer access token required; returns `{id, full_name, email, kyc_status}`. |

Passwords: Argon2id, min 8 chars with upper/lower/digit, common passwords rejected. Only SHA-256 hashes of refresh tokens and HMAC-SHA256 hashes of OTPs are stored.

### KYC (authenticated + email-verified users)

| Endpoint | Description |
| --- | --- |
| `POST /kyc/consent` | Record `kyc_data_processing` consent (version `1.0`). Empty body is accepted. |
| `POST /kyc/documents` | Multipart `doc_type` (`national_id_front`/`national_id_back`) + `file`. JPEG/PNG/PDF only, max 5 MB, verified by magic bytes; EXIF is stripped from images. Limit: 3 attempts/day/user. Requires consent. Storage keys are random UUIDs, never the user's filename. |
| `GET /kyc/status` | Returns `kyc_status`, uploaded document types/statuses, and `rejection_reason` if any. No file contents, storage keys or public URLs are exposed. |

There is no normal-user endpoint that returns a KYC file or a public URL. `users.kyc_status` moves `not_started` → `pending` on first upload and to `verified`/`rejected` on admin decision.

### Admin review (no admin UI)

| Endpoint | Description |
| --- | --- |
| `GET /admin/kyc/pending` | List pending documents. |
| `GET /admin/kyc/{document_id}/file` | Decrypt and stream the original file; every access is recorded in `audit_logs`. |
| `POST /admin/kyc/{user_id}/decision` | Body `{decision: "approve"|"reject", reason?}`. Approve/reject updates the user and documents; reject requires a reason. |

Admin endpoints require a bearer token for a user with `role=admin`; non-admins receive `403 FORBIDDEN`. Promote a user with the CLI:

```bash
docker compose exec api promote-admin user@example.com
# locally, from apps/api:
.venv/Scripts/python -m app.cli.promote_admin user@example.com
```

## KYC storage and encryption

Files are encrypted at the application level with AES-256-GCM before storage. `KYC_ENCRYPTION_KEY` must be 64 hex characters (32 bytes). Generate one with:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

`STORAGE_BACKEND=local` writes to a private folder (`KYC_LOCAL_STORAGE_PATH`, default `./private/kyc` inside the API container) that is not served by FastAPI or the web app. Mount a persistent volume there in real deployments. `STORAGE_BACKEND=s3` uses a private bucket (`STORAGE_BUCKET`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`) with server-side encryption (`AES256`) in addition to application-level encryption; MinIO/S3/R2 compatible endpoints are supported.

Logs never include OTPs, file contents, full ID numbers or full email addresses. `ocr.py`, `face_match.py` and `liveness.py` are intentionally docstring-only placeholders for future work.

## Tests

```bash
make test-api          # pytest inside the api container
```

Or locally without Docker (Python 3.12):

```bash
cd apps/api
python -m venv .venv && .venv/Scripts/pip install -e .   # (bin/pip on POSIX)
.venv/Scripts/python -m pytest
```

Tests use an isolated in-memory SQLite database and fake Redis; email enqueueing is captured, and KYC files are written to a temporary private folder. No broker, SMTP or S3 service is needed. Migrations can be verified locally: `DATABASE_URL=sqlite+aiosqlite:///./check.db alembic upgrade head`.

## Roadmap

1. Auth + email OTP — done (backend)
2. KYC file upload + admin review — done (backend, no UI)
3. Dashboard + map
4. ML integration (later)
