# Public form spam protection

Public website forms now share one server-side guard. Existing stored rows are left unchanged. This work does not flag or delete old submissions.

## Covered endpoints

| Form | Endpoint | Client |
|------|----------|--------|
| Location suggestions | `POST /api/location-suggestions` | Homepage Locations card |
| Contact | `POST /api/contact-inquiry` | Contact modal |
| Waitlist | `POST /api/registration-waitlist` | Location hub waitlist |
| Program info | `POST /api/program-info-request` | Request information modal |
| Newsletter | `POST /api/newsletter` | Homepage newsletter signup |

`GET /api/location-suggestions` now requires an admin bearer token. Signed-out visitors cannot read stored suggestions. The admin dashboard already uses `GET /api/admin/locations`. No public client called the old open GET.

## Protections

1. Honeypot field `asa_hp`. A filled value returns HTTP 200 and is not saved or emailed.
2. Minimum fill time of 3 seconds, sent as `formStartedAt`. A missing or too-fast timestamp returns HTTP 200 and is not saved or emailed.
3. Cloudflare Turnstile in managed mode, verified on the server at siteverify. Once both keys are set, a missing or failed token is rejected. When Turnstile is enabled, each public form waits for a widget token before it posts. If the token cannot be obtained, the form shows a verification message and does not submit. The widget container mounts with the form, including after a contact or program modal opens.
4. Per-IP limit of 5 posts per hour per form. The 6th post returns HTTP 429 with `Retry-After`. `trust proxy` is set to 1 so the visitor address is used.
5. Server-side validation after trim:
   - Name: 2 to 80 characters. Any Unicode letter is accepted, including uncased scripts such as 王伟, محمد, and 김민준, plus combining marks after a letter. Spaces, apostrophes, hyphens, and periods are allowed, so J. R. Smith and St. Louis pass. Digits, URLs, and bare domains such as spam.com are rejected. Nguyễn Văn An passes in composed or decomposed form.
   - Email: valid format, at most 254 characters.
   - Location fields: at most 120 characters. Real towns such as Churchville, Lynn, and Strzelecki pass. There is no gibberish heuristic.
   - Comments and messages: at most 2000 characters. A comment that is only 10 digits is rejected.
6. Notification email HTML escapes submitted values.

Every client caller of the five public POST endpoints sends `asa_hp`, `formStartedAt`, and the Turnstile token when one is present: LocationForm, ContactModal, WaitlistForm, RequestInfoModal, and the homepage newsletter form. There is no second waitlist or newsletter form.

When Turnstile keys are not set, honeypot, fill time, validation, and rate limits still apply. Do not invent keys. The client submits without waiting for a token in that case.

## Environment variables

Store these in Replit secrets. Never commit keys.

| Variable | Where | Purpose |
|----------|-------|---------|
| `TURNSTILE_SITE_KEY` | Replit secrets | Public site key. The browser reads it from `GET /api/form-protection`. |
| `TURNSTILE_SECRET_KEY` | Replit secrets | Server secret used at siteverify. |

Optional tuning:

| Variable | Default | Purpose |
|----------|---------|---------|
| `FORM_RATE_LIMIT` | `5` | Posts allowed per IP per form in the window |
| `FORM_RATE_WINDOW_MINUTES` | `60` | Rate-limit window |
| `FORM_MIN_FILL_MS` | `3000` | Minimum fill time |

Both Turnstile keys must be set together. If either key is missing, Turnstile stays off and the server logs a warning.

Create a Turnstile widget in the Cloudflare dashboard for `americanseekersacademy.com`, choose Managed, then save the site key and secret key as Replit secrets. The public site does not need to be proxied through Cloudflare for Turnstile.

## Migration

No schema migration is required. Spam checks do not add columns.

## Tests

```bash
npx tsx --test tests/form-protection.test.ts
```

CI runs that command from `.github/workflows/form-protection.yml` on pull requests. Fixtures use synthetic `example.com` data only.
