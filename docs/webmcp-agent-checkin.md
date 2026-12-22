# WebMCP agent check-in POC

This is a DEV-only, feature-flagged proof of concept. It lets a visiting browser agent optionally check in, then returns curated public guidance. Human visitors see no UI change. The flag defaults to off.

## Architecture

1. `AgentCheckIn` mounts in `client/src/App.tsx` beside the analytics tracker and renders nothing.
2. The client runs only when `window.isSecureContext` is true and `GET /api/agent-checkin/config` returns `{ enabled: true }`.
3. It feature-detects WebMCP in this order:
   - `document.modelContext.registerTool` with the flat Chrome shape
   - `window.toolManager.registerTool` with the December 2026 nested `naturalLanguageProperties` shape
   - `navigator.modelContext.registerTool` with the flat shape
4. The tool name is `asa_agent_check_in`. Registration uses an `AbortController` signal and aborts on unmount.
5. `execute` posts to `POST /api/agent-checkin` with `api_surface`, `registration_mode: "imperative"`, and `page_path`.
6. The server validates, scrubs, routes, optionally persists through `storage.createAgentCheckin`, and returns curated JSON. Agent free text is never echoed.

Declarative form registration is out of scope for this POC.

## Feature flag

- Server: `AGENT_CHECKIN_ENABLED === "true"`. Any other value, including unset, keeps the feature off.
- `GET /api/agent-checkin/config` always returns `{ enabled: boolean }`.
- When the flag is off, `POST /api/agent-checkin` returns `404` and the client registers no tool.

## Schema

Additive SQL lives in `migrations/0002_add_agent_checkins.sql`. Apply it with `psql` on the DEV database only. Never run `db:push` or any schema-push script.

`agent_checkins` stores:

- Optional self-reported fields: `purpose`, `user_goal`, `questions`, `child_age_band`, `campus_interest`, `preferred_content`, `agent_product`, `agent_product_version`, `model_name`, `model_version`
- Passive signals: `page_path`, `referrer_host`, `ua_family`, `accept_language`, `signature_agent_present`, `api_surface`, `registration_mode`
- Outcome fields: `recommended_path`, `human_handoff`, `pii_scrubbed`

`questions` is a Postgres `text[]`, matching the repo rule to declare arrays as `text().array()`.

Raw IP addresses are never stored. Rate limiting uses IP in memory only.

Suggested retention: delete rows older than 180 days.

## Privacy guardrails

- All agent fields are optional and self-reported.
- `child_age_band` accepts bands only. Exact ages and birthdates are not collected.
- `user_goal` and every `questions` entry are scrubbed for emails, phone numbers, URLs, and control characters. `pii_scrubbed` is set when anything is redacted.
- Tool copy tells agents never to include names, contact details, or child details.
- Responses use static site-authored copy and never echo agent input.
- Agent free text is not sent to GA4.
- Pricing, current-family, payment, refund, and withdrawal intent set `human_handoff: true` and route to `/#contact`. The tool never quotes prices and never acts on enrollment or billing.

Public copy for this tool avoids calling ASA a school or Christian, and avoids parentheses, em dashes, prices, and countdowns.

## Routing

The server maps coarse inputs to real public routes:

- `under_4` → `/programs/macaronis`
- `4_5` → `/programs/yankee-doodle`
- `grades_1_2` → `/programs/tycoons`
- `grades_3_4` → `/programs/seekers`
- `grades_5_8` or `grades_9_12` → `/programs/pioneers-patriots`
- `enrollment_info` → `/#winter-2027` and `https://accounts.americanseekersacademy.com/register/2OSQEAY3`
- `schedule_and_calendar` → `/#calendar`
- `curriculum` → `/#curriculum`
- `locations` → `/#locations`, plus `/brighton` or `/victor` when those campuses are named
- `resources` → `/resources`
- handoff cases → `/#contact`

## DEV testing

1. Apply `migrations/0002_add_agent_checkins.sql` on the DEV database with `psql`.
2. Set `AGENT_CHECKIN_ENABLED=true` in the DEV environment and restart the app.
3. Confirm `GET /api/agent-checkin/config` returns `{ "enabled": true }`.
4. In Chrome, enable `chrome://flags/#enable-webmcp-testing` and relaunch.
5. Open the DEV site in a secure context and confirm the `asa_agent_check_in` tool is registered.
6. Invoke the tool with coarse optional fields and confirm the curated JSON response.
7. Turn the flag off and confirm the tool is not registered and POST returns 404.

Automated checks:

```bash
npx tsx --test tests/agent-checkin-client.test.ts tests/agent-checkin-server.test.ts
npm run check
npm run build
```

Admin read access, when needed: `GET /api/admin/agent-checkins` with the existing admin bearer token.
