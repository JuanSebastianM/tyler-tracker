# Tyler Tracker — Architecture and conventions

Tyler Tracker is an installable PWA for tracking Tyler, a male Golden Retriever puppy born 2026-09-25.
Two people edit (Juan and Daniela); anyone with the link can read. This file is the contract every
contributor (human or agent) follows. If something here is wrong or missing, fix this file in the same
change.

- Live site: https://juansebastianm.github.io/tyler-tracker/
- Repo: `JuanSebastianM/tyler-tracker` (public). Never commit emails, phone numbers, passwords or tokens.
- Supabase project ref: `kegtfxoiijbytprfwqrl` (free plan, us-east-1).
  - URL: `https://kegtfxoiijbytprfwqrl.supabase.co`
  - Publishable key (safe to ship, access is enforced by RLS): `sb_publishable_XgyzQcRWDyyCnFfdRKla0g_YZvHs3YX`

## 1. Product rules

1. **Languages.** All code, identifiers, comments, commit messages and docs are in English. Everything the
   user sees is Spanish by default with an English switch. No user-visible string is hard-coded in a
   component: it goes through `t()`. Free text typed by editors is shown as typed.
2. **Mobile first.** Primary device is an iPhone in standalone PWA mode. Design for 390×844, one thumb,
   tap targets ≥ 44 px, safe-area insets respected, no hover-only affordances. It must also look fine on
   desktop (centred column, max width ~560 px).
3. **Read is public, write is for editors.** Signed-out visitors see the same screens without add/edit/delete
   controls. Hiding buttons is cosmetic; the database (RLS) is what enforces it. Never rely on the client.
4. **Fast logging.** The most common actions (fed, pee, poop) are one tap from the Today tab. Writes are
   optimistic: the UI updates immediately, syncs in the background (queued on the device when
   offline, section 7 "Offline writes"), and rolls back with a toast when the server refuses it.
5. **Private data.** `pet_private` and `vet_visit_private` are only fetched and rendered for editors.
6. **Health content** always carries its sources and a line saying Tyler's vet has the final word.

## 2. Stack

- Static site on GitHub Pages, deployed by GitHub Actions from `main`. **No build step for app code.**
- Plain ES modules, JavaScript with JSDoc types, checked by `tsc --checkJs` (no emit).
- UI: Preact + hooks + htm (tagged templates, no JSX). State: small stores built on hooks/signals-like
  helpers in `src/lib/store.js`. No other runtime dependencies without updating this file.
- Backend: Supabase (Postgres + Auth + Storage) through `@supabase/supabase-js` v2.
- Runtime libraries are **vendored** as single ESM files in `/vendor` (pinned in `vendor/versions.json`,
  produced by the `vendor` GitHub workflow). The app never loads code from a CDN.
- Styling: plain CSS with custom properties (`src/styles/`). Colour comes only from tokens; each person
  picks a colour theme and light/dark mode (see "Theming" in section 8).
- Tests: `node --test` for unit tests, Playwright (Chromium, iPhone-sized viewport) for smoke tests against a
  local static server with Supabase requests mocked.

### Constraints of the agent workspace

The cloud workspace where agents work has **no access to npm or CDNs**. Preinstalled and usable offline:
Node 22, `typescript`, `tsx`, `esbuild`, `playwright` (+ `/usr/bin/google-chrome`), `sharp`, all under
`/opt/npm-tools/node_modules` (set `NODE_PATH` or use the binaries in `/opt/npm-tools/node_modules/.bin`).
`git push` and `gh run list/view/watch` work for this repo; repo settings do not. Anything that needs the
network (installing packages, fetching libraries) must happen in GitHub Actions.

## 3. Repository layout

```
index.html                 App entry (relative URLs only; site is served from /tyler-tracker/)
manifest.webmanifest       PWA manifest (start_url and scope "./")
sw.js                      Service worker (version + file list stamped at deploy)
assets/icons/              PWA and apple-touch icons (generated from assets/source/)
assets/source/             Source images (icon photo)
vendor/                    Vendored ESM bundles + versions.json (do not edit by hand) + hand-written .d.ts
src/
  main.js                  Boot
  app.js                   Shell: header, route outlet, bottom tab bar, toasts
  config.js                Supabase URL/key, app constants
  lib/                     Framework-level helpers shared by all features
    supabase.js  auth.js (+ auth-logic.js)  router.js  i18n.js  store.js  dates.js  markdown.js  content.js
    storage.js (safe localStorage)  toast.js  pwa.js (service worker, install detection)
    busy.js (work in flight that an update must not interrupt)
    push.js (+ push-logic.js) push notifications on this device; sw-push.js (service worker part)
    connectivity.js (online = browser + real request outcomes)  idb.js (outbox storage)
    anniversary.js (month-birthday / birthday rule, mirrored by the push function)
    treatment.js (medication plan and its rules, mirrored by the push function)
    ui/                    UI kit (index.js re-exports everything); kitchen-sink.js = #/dev/ui;
                           photo-viewer.js + back-close.js (shared full-screen photo viewer)
  version.js               APP_VERSION, stamped at deploy ('dev' locally)
  data/                    table-store.js (generic store), stores.js (one per table),
                           outbox.js + outbox-logic.js + sync.js (offline writes, section 7),
                           derived.js (age, today, due items), photos.js, types.d.ts (row types)
  features/
    registry.js            Imports every feature and exposes routes + tabs
    today/ log/ health/ learn/ profile/ assistant/ birthdays/ (no tab, no routes)
      index.js             export const feature = { id, routes, tab }
      i18n/es.json en.json Feature-local strings (merged at boot under the feature id namespace)
      *.js *.css           Components and styles for that feature only
  i18n/es.json en.json     Shared strings (common.*, nav.*, errors.*)
  styles/                  tokens.css, themes.css, base.css, components.css
content/                   Bilingual reading content (see docs/CONTENT.md)
supabase/migrations/       SQL, applied to the project by the orchestrator only
tests/unit/ tests/e2e/     Tests (e2e shared: helpers.js, fixtures.js, content-fixtures.js, supabase-mock.js)
scripts/                   Dev server, deploy stamping, vendor build, checks
docs/                      This file, CONTENT.md, FEATURE_GUIDE.md
.github/workflows/         ci.yml (checks + deploy), vendor.yml, nightly.yml
```

Feature folders are owned by one contributor at a time. To avoid merge conflicts between parallel
branches, a feature branch edits only its own `src/features/<id>/` folder, its tests, and (for the content
branch) `content/`. Changes to `src/lib`, `src/data`, `src/styles`, `src/i18n` or workflows are proposed in
the hand-off notes instead, unless the fix is tiny and clearly necessary — then call it out.

## 4. Routing and navigation

Hash routing (`#/today`), so GitHub Pages needs no rewrite rules. Route ids are English. Five tabs:

| Tab id   | Spanish label | Route prefix | Contents |
|----------|---------------|--------------|----------|
| today    | Hoy           | `#/today`    | Age, today's meals, quick log buttons, what is due, this week's to-dos, fact of the day |
| log      | Diario        | `#/log`      | Day-by-day timeline of feedings and routine events, filters, edit/delete, house-training stats |
| health   | Salud         | `#/health`   | Vaccines, deworming, weight + growth chart, vet visits, medications, reminders, calendar export |
| learn    | Aprender      | `#/learn`    | Must-know, age roadmap with to-dos, training guides + progress, health tips, puppy parents, FAQ, fun facts |
| profile  | Tyler         | `#/profile`  | Profile, photos and milestones, settings (language, meals), sign-in, export |

Sub-routes are owned by the feature (`#/health/vaccines`, `#/learn/faq`, `#/learn/guide/<id>`...).
Unknown routes redirect to `#/today`.

**Back.** Sub-routes get a header back button. The router stamps every history entry the app creates
with its depth (`history.state.ttIdx`, 0 = the page the app was opened on). `goBack(fallback)` uses
`history.back()` only when the previous entry is the app's; on a deep link (first page opened, e.g.
from a shared link or the home screen) it replaces the entry with the route's `back`, else the
closest parent path that is a route (`parentPath()`). Nothing in the app may call `history.back()`
directly: overlays use `useCloseOnBack()` (below), which only steps back over its own entry. The shell also owns `#/dev/ui` (UI kit reference page, not in
the tab bar). Each feature's stylesheet `src/features/<id>/<id>.css` is linked statically from
`index.html` (no flash of unstyled content); a feature may `@import` more files from its folder.

## 5. Data model (Supabase)

Source of truth: `supabase/migrations/*.sql`. Summary:

- Public read, editor write: `pet_profile` (single row), `settings` (single row; `meal_slots` jsonb =
  `[{slot, time:"HH:MM", grams}]`), `feedings`, `routine_events` (`type` pee|poop|sleep|walk|play),
  `weights`, `vaccinations`, `dewormings`, `vet_visits`, `medications`, `reminders`, `training_skills`
  (pk `skill_key` = training guide id), `checklist_done` (pk `item_key` = roadmap to-do key, or `rx:...` for a medicine dose),
  `milestones`, `photos`.
- Own row only: `user_settings` (migration 0006: `user_id` pk, `theme`, `color_mode`); each signed-in
  user reads and writes only their own row. Store `userSettings` (private, keyed by `user_id`).
- Own rows, editors only: `push_subscriptions` (migration 0007; 0008 adds `birthdays_enabled`). Service role only:
  `push_config`, `push_sends`.
- Editors only: `pet_private` (single row: microchip, vet contact, insurance), `vet_visit_private`
  (cost per visit), `editors` (a signed-in user can read only their own row; the app uses that to know
  whether the session is an editor and what their display name is).
- Every table has `created_at`, `updated_at`, `created_by`, `created_by_name`, filled by a trigger. The
  client never sends them. Show `created_by_name` as "who logged it".
- Storage bucket `photos` (public URLs, editors write, 5 MB limit, jpeg/png/webp). Images are resized
  client-side to max 1600 px JPEG (~0.4 MB) before upload. Path convention: `<kind>/<uuid>.jpg` with kind
  in `milestones`, `vaccines`, `profile`.
- Timestamps (`*_at`) are `timestamptz` in UTC; calendar dates (`*_on`) are plain dates. "Today" and day
  grouping use the timezone in `settings.timezone` (America/Bogota), not the device's.
- Sign-ups are disabled in Supabase Auth. Editors sign in with email + password
  (`signInWithPassword`); accounts are created by the owner in the dashboard.
- **Session handling** (`src/lib/auth.js`). iOS suspends the installed app, so the one-hour access
  token often expires while the app is in the background, and the first requests after a resume can
  fail at the network level. Rules:
  - At launch the stored session is shown at once (editor controls do not wait for a refresh).
  - A session that cannot be refreshed because the auth server is unreachable stays signed in
    (`applyEvent`); it is refreshed again on `online`, on resume (supabase-js) and on the next call.
    Only a refresh the auth server rejects (supabase-js removes the session and reports
    `SIGNED_OUT`) ends it; then a toast says the session ended and offers "Sign in", which opens the
    sheet over the current screen.
  - Calls that need the editor session use `getAccessToken()`: waits for the session to be restored,
    refreshes a token that expires within 60 s (one refresh at a time, never waits more than ~10 s)
    and returns `error: 'network' | 'expired' | 'signedOut'`. `'network'` is shown as "no
    connection", never as "signed out".
  - The Supabase client's `fetch` (`sessionFetch` in `src/lib/supabase.js`) retries a REST or
    Storage request that got 401 once with a refreshed token, so store writes and photo uploads
    survive an expired token. The chat function client does the same (`api.js`).
- Schema changes: write a new numbered migration file and ask the orchestrator to apply it. Do not assume
  a migration is live until told so.

### In-app assistant (chat with Claude)

Editors can ask questions inside the app. Feature id `assistant` (no tab; route `#/assistant`,
`#/assistant?t=<thread id>`, `#/assistant/threads`; opened from the sparkle button in the header).

- A Supabase Edge Function `chat` (source in `supabase/functions/chat/`, `index.ts` + `lib/*.ts`,
  deployed with `verify_jwt` on) holds the `ANTHROPIC_API_KEY` secret and calls the Claude Messages
  API. The key is never in the repo or the client. The function checks that the caller is an editor
  (the gateway also accepts the publishable key), enforces the limits in `ai_settings` (enabled,
  model, monthly budget in USD, daily messages per editor, web search on/off and max searches, max
  output tokens), builds the system prompt with Tyler's context from the database, and writes
  `chat_threads` / `chat_messages` with token counts and cost using the service role.
- One endpoint, `POST /functions/v1/chat` with JSON `{ action, ... }` (client: `src/features/assistant/api.js`):
  - `status` → `{ budget, daily, enabled, ... }` (no Claude call).
  - `send` `{ message, thread_id?, request_id? }` → Server-Sent Events: `meta` (thread id/title),
    `status` (`searching`), `delta` (text chunks), then `done` (saved `user_message` and `message`
    rows + usage) or `error`. A `: keep-alive` comment every 15 s keeps a silent stream (web search)
    alive. Refusals (budget, daily limit, disabled, not an editor) are plain JSON with an HTTP error
    and `{ error: <code>, ...usage }`.
  - **Idempotent sends.** `request_id` is a UUID the app generates per question; the saved question
    gets it as its `chat_messages.id`, and the spend reservation carries it as `ai_usage.message_id`
    (unique). A repeat of an answered id replays the saved answer (`meta` + `done`, nothing billed);
    a repeat while the first is still running gets `409 in_progress`; a repeat after a failed
    attempt asks again. So a retry after a stall or a reload never asks (or bills) twice. No schema
    change was needed.
  - **Whole answers, never empty ones** (`supabase/functions/chat/lib/turn.ts`). Requests set
    thinking explicitly (Sonnet 5.5: `thinking: {type: 'between_tools'}`, no up-front thinking;
    Haiku 5.5: `disabled`; `output_config.effort: 'medium'`) and `max_tokens` is never below 2000,
    because on Claude 5 models thinking is on by default and `max_tokens` covers thinking, search
    queries and text. A turn that stops on `pause_turn` or `max_tokens` (or ends with no text) is
    continued by the function itself, up to 2 more calls, by sending the turn back unchanged
    (search results included, so nothing is searched or paid for twice). If it still cannot finish,
    the partial answer is saved and the function also saves a hidden **continuation row**
    (`chat_messages`, content `<!--continuation-->{question_id, answer_id, reason}`, the API turn in
    `sources`, cost 0); the app shows "La respuesta se cortó por longitud" + **Continuar**, which
    resends the question's request id: the function finds the row, claims it (deletes it) and goes
    on from the saved turn (at most 2 times per question). An answer with no text is never saved as
    a message: the cost Claude billed stays in the ledger, the question and a continuation row are
    saved, and the stream ends with `error` reason `empty` (`upstream_empty` in the app, Retry
    continues). The app never loads the continuation rows' `sources`.
  - "Respuesta detenida" only after the person pressed stop: a stop before any text saves nothing
    (billed cost in the ledger) and the question goes back to the composer (`stopped`). An assistant
    row with empty content (older data) is shown as a failed answer.
  - Auth: a token Supabase Auth rejects is `401 unauthorized`; Auth being unreachable is a `500
    server_error` (retryable), never "unauthorized".
  - `draft_faq` `{ thread_id }` → `{ draft }`: a bilingual FAQ entry proposed from the thread. Nothing
    is saved until the editor confirms in the sheet; then the client inserts a `faq_entries` row.
    The draft call is billed and stored as an assistant message tagged `<!--faq-draft-->`, which the
    chat hides (`visibleMessages()`).
- Tables (migration 0003): `ai_settings` (single row), `chat_threads`, `chat_messages` are readable by
  editors only and writable only by the function (editors may rename/delete a thread).
  `faq_entries` (bilingual question/answer saved from a conversation) is public read, editor write.
- **Usage ledger** (migration 0004, applied): `ai_usage` gets one row per billed message from a
  trigger on `chat_messages` and is never deleted with a thread. The monthly budget is the sum of
  `ai_usage.cost_usd` since the start of the month in the settings timezone, so deleting
  conversations cannot lower the measured spend.
- **Spend reservations.** Before calling Claude the function inserts an `ai_usage` row with the
  worst-case cost of the whole answer, continuations included (`model = 'reservation:send|faq|continue'`) and re-checks the budget and daily limit with
  every reservation counted, so parallel requests cannot overshoot. It is deleted when the answer is
  saved, or settled to the billed cost when a call was billed but not saved
  (`supabase/functions/chat/lib/budget.ts`).
- **Context** (`lib/context.ts`, caller's JWT, public tables only; `contextQueries()` lists every
  read): profile and age, meal plan with each slot's grams and the portion note
  (`settings.meal_amount_note`), vaccines, dewormings, weights, vet visits, medications, today's and
  yesterday's summary, training, reminders, and a **records block** with the notes the parents wrote:
  feedings and routine events of the last 7 days that have a note, a portion note, an appetite other
  than "all" or an accident; the latest 10 weights, vaccinations, dewormings, vet visits (reason,
  findings, treatment, follow-up, notes), medications, reminders, training notes and memories. Newest
  first, each note quoted and cut to 200 characters, the block capped at 5,000 characters (oldest
  dropped first), and marked as data, never instructions. `pet_private` and `vet_visit_private` are
  never read.
- **Location** for the prompt and web search comes from `ai_settings.location` (editors-only;
  migration 0005, proposed), never from the public source.
- **Loading messages.** `chat_threads` is a normal private store (`chatThreads`). Messages are not a
  table store: `src/features/assistant/session.js` loads one thread's `chat_messages` on demand
  (`loadThreadMessages`), keeps them in memory only (never in `localStorage`), and clears everything
  on sign-out. The answer being streamed lives in the same module-level `session` store, so it keeps
  streaming while the editor moves around the app. When `done` arrives the thread is reloaded and the
  streaming bubble is dropped as soon as the saved answer (`done.message.id`) is in the list.
- **Requests that do not lose questions** (`session.js`, `api.js`):
  - The composer text is saved per conversation as it is typed (`tt.assistant.drafts`, key = thread
    id or `new`), and the question being answered with its request id (`tt.assistant.inflight`).
    Both are the editor's own text on their own device; both are cleared on an explicit sign-out
    (`onSignOut`), not when a session merely ends.
  - If no byte arrives for 45 s (no event, no keep-alive) the app cancels the request. After a stall,
    a dropped connection or a stream that ended without `done`, it looks for the saved answer by the
    request id (`chat_messages?id=eq.<request id>`) before showing an error; if it is there it is
    shown, otherwise the question goes back to the composer and Retry resends the same request id.
    After a reload or relaunch mid-answer the same check runs when the chat opens (`interrupted`).
  - A new conversation exists on the server only once its first answer is saved; if that fails the
    app goes back to the "new conversation" screen with the question in the composer.
  - Error codes shown (Spanish and English, `assistant.errors.*`): `offline`, `network` (session
    kept), `timeout`, `interrupted`, `in_progress`, `unauthorized` (the session really ended; Sign in
    button), `update_pending` (a server/bad-request error while a new app version is waiting: Update
    button), plus the function's budget, daily limit, disabled, config and busy codes.
  - The composer grows up to `min(160px, 28dvh)` and then scrolls inside. It reports the space it
    covers (keyboard and safe area included) so the chat ends with a spacer of that height and the
    newest message or error is never behind it; toasts sit above it (`--composer-space`).
- The FAQ screen (`#/learn/faq`) shows `content/faq.json` entries and `faq_entries` rows together,
  newest first; the "saved" toast after confirming a draft links there.

### Push notifications (meal and due-date alerts)

Editors opt in per phone in Ajustes → Notificaciones (`src/features/profile/push-settings.js`,
device logic in `src/lib/push.js`); the server is the Edge Function `push`
(`supabase/functions/push/`, README there), tables in migration 0007 (proposed).

- **What**: for each meal slot, at its time if no feeding with that `meal_slot` is logged that day,
  and 30 min later if still not; for vaccine/deworming `next_due_on`, vet `follow_up_on` and open
  reminders, 08:00 the day before and 08:00 on the day, and timed reminders at their time; on a
  month-birthday / birthday, 08:00 on the day (next section). Each kind can be switched off per
  phone. Text in the language stored with the subscription (kept in sync with
  the app language), with the pet's name.
- **Device** (`push.js`): iPhone needs the Home Screen app (iOS 16.4+); otherwise the screen explains
  how to install. The tap calls `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`
  straight from the gesture (key and registration are fetched when the section mounts). States:
  not installed, unsupported, checking, off, on, blocked (how to re-enable in iOS Settings), lost.
  `startPush()` (boot) re-validates at launch, after sign-in and on resume: the browser subscription,
  the server row (`config` action) and the server key must agree, otherwise it renews and re-saves
  without a tap when the permission is still granted, or shows "Volver a activar". The endpoint this
  person enabled on this device is kept in `tt.push.device.<user id>`. Toggles are optimistic and roll
  back on failure.
- **Sign-out silences the phone.** `signOut()` first awaits the `onBeforeSignOut` hooks (session still
  valid, at most `BEFORE_SIGN_OUT_MS` = 3 s, errors ignored). Push's hook unsubscribes the browser
  subscription (works offline; the push service then answers 404/410 for that endpoint and the
  function deletes the server row on its next send), removes the server row when it can, and forgets
  the device record. At launch, and whenever auth settles on "no editor here" (signed out, session
  ended, not an editor), a leftover browser subscription is unsubscribed locally. Signing in again
  shows "off" with the enable button: re-enabling is an explicit tap (iOS rule).
- **Service worker**: `sw.js` loads `src/lib/sw-push.js` with `importScripts` (`?v=<version>`). It shows
  a notification for every push (Safari revokes the permission otherwise; unreadable payloads get a
  generic one), sets the app badge (cleared when the app comes to the foreground), and on tap posts
  `{ type: 'tt-push-open', path }` to an open window (which navigates in place) or opens
  `./#<path>`.
- **Server**: VAPID (ES256) and aes128gcm with Web Crypto, no library. Keys and the scheduler secret
  are generated by the function into `push_config` (service role only). pg_cron calls `tick` every
  5 minutes with the secret read from that table; `verify_jwt` stays on (the job sends the publishable
  key). A `push_sends` ledger keyed by notification id makes every alert go out once; alerts more than
  20 min late are skipped. Precision: on time for times on a 5-minute mark, up to 5 min late otherwise.

### Treatment (medicines)

The plan after the 2026-12-26 endoscopy is code, not rows: `src/lib/treatment.js` (doses, slots, pending
medicines, cautions, pure functions), mirrored by `supabase/functions/push/lib/treatment.ts` and
compared day by day in `tests/unit/treatment.test.mjs`. A change of plan edits both files and the test.

- **Ticks** are `checklist_done` rows with key `rx:<date>:<slot>:<med>` (no schema change; roadmap
  progress only looks up its own keys). `done_at` is sent by the app, so an offline tick keeps its time.
- **Hoy**: `TreatmentCard` (`src/features/health/treatment-card.js`) above the meals, only on days with
  doses. It shows who ticked and when, refreshes every minute while visible, warns when offline (the
  other phone's ticks may be missing), and unticks only through the undo toast or a confirm dialog.
- **Plan**: `#/health/treatment`, linked from Hoy and, while the treatment runs, from Salud.
- **Push**: `rx:<date>:<slot>:first|second` at the slot time and 30 min later, only the doses not
  ticked, under the `due` switch and ledger kind. If the ticks cannot be read everything is still
  sent, and the text asks to check first.

### Month-birthdays and birthdays

Feature id `birthdays` (`src/features/birthdays/`, no tab and no routes): the shell mounts the
celebration, Hoy shows the banner, Recuerdos lists the anniversaries, the push function notifies.

- **The rule** (`src/lib/anniversary.js`, pure, no dependencies): before the first birthday one
  every month on the birth day-of-month (the month's last day if it has none), 1..11 months; from
  the first birthday on only yearly ones (the 12-month one is "1 year"; Feb 29 → Feb 28 in
  non-leap years). Keys `m1`..`m11`, `y1`, `y2`... From `pet_profile.birth_date` only (never the
  default date); "today" from `settings.timezone`. `supabase/functions/push/lib/anniversary.ts` is a
  mirror (each function is bundled on its own); both run the vectors in
  `tests/unit/anniversary-vectors.mjs` and are compared day by day.
- **Celebration** (`celebration.js`, mounted in `src/app.js`): the first time the app is open on
  the day, or up to 3 days later (`BELATED_DAYS`, past tense) if this device has not celebrated the
  latest anniversary. The date of the last one celebrated is kept in `tt.birthdays.celebrated`
  (localStorage: survives updates, works offline, decided before render so later opens never
  flash). Checked when the profile/timezone load, on `visibilitychange`/`pageshow` and every
  minute. It never covers a `[role=dialog]` (sheets, viewer, sign-in) or a pending update
  (`updateStore.ready`): it retries every 0.7 s until they close. Visitors get it too. Replays
  (`playCelebration`) from the banner and Recuerdos, any day. ~6.5 s of CSS keyframes on
  transform/opacity (12 balloons, 3 with the profile photo; app icon and plain balloons if it
  fails), dismissed by a tap anywhere, the close button or Escape; focus moves to the card and
  returns. `prefers-reduced-motion`: a still card with 5 balloons. Styles in
  `src/features/birthdays/birthdays.css`, imported by `src/styles/components.css` (the overlay is
  shell-wide); balloon colours are tokens (accent + semantic colours) and `--c-balloon-*`.
- **Hoy**: `BirthdayBanner` on the day and in the belated window, with "Ver celebración".
- **Recuerdos**: anniversaries are computed and listed at their date (`buildTimeline(..., anniversaries)`).
  An editor's note/photos are a normal `milestones` row whose id is reserved for that anniversary
  (`anniversaryMilestoneId`: `00000000-b1d4-4000-8000-<1|2><count>`), so it shows once, works
  through the outbox like any write, and both phones adding one at once end up with one row (the
  second insert's `23505` becomes an update). No schema change. Title stored in Spanish.
- **Notification**: `bday:<date>` at 08:00, per-phone switch `push_subscriptions.birthdays_enabled`
  (migration 0008, default true). Function and app treat a missing column as "on", so either can
  deploy first.
- **Tests**: `mockSupabase` seeds the device as having celebrated everything unless
  `celebrate: true`, so no other test gets balloons on an anniversary.

## 6. Reading content

Reading content lives in `/content` as JSON with bilingual fields `{ "es": "...", "en": "..." }` and
Markdown-lite bodies (paragraphs, `##`/`###` headings, bullet and numbered lists, bold, italic, links).
Schemas are defined in `docs/CONTENT.md`. Content is fetched network-first so new FAQ entries show up
without an app update. FAQ entries are appended to `content/faq.json` by the orchestrator when Juan
approves an answer in chat. Every list file uses a top-level `items` array. Entries flagged
`"sample": true` are placeholders: shown on localhost (and with `?samples=1`), hidden on the live
site.

## 7. Offline and PWA behaviour

- App shell and vendored libraries are precached by the service worker and served cache-first, only
  from the cache of the running version. **Precache never trusts HTTP or CDN caches**: GitHub Pages
  caches files ~10 minutes, so each file is fetched with `?v=<version>` and `cache: 'reload'` and
  stored under its clean URL, and the install fails (to be retried at the next update check) unless
  the fetched `src/version.js` carries the worker's own version. The worker is registered with
  `updateViaCache: 'none'`.
- **Updates never interrupt the person** (`src/lib/pwa.js`). "Busy" means work in flight that a
  reload would lose, registered with `beginBusy()` (`src/lib/busy.js`): an assistant answer being
  requested or streamed, an FAQ draft request, a store write in flight, the outbox being written to
  IndexedDB, a photo upload. Queued offline changes are not "busy": they are on disk. "Unsaved" means an open
  sheet/dialog or text typed in any input.
  - A new version that finishes installing within 15 s of launch, or of the app coming back to the
    foreground (iOS resumes home-screen apps), is applied at once only if nobody has touched the app
    and nothing is busy or unsaved.
  - Otherwise a non-blocking toast offers "Update". Accepting waits for busy work to finish ("It
    will update as soon as the work in progress finishes"); open sheets and typed text do not hold
    it back (the person chose, and the assistant composer keeps its draft).
  - It is also applied when the app goes to the background with nothing busy or unsaved, and always
    before render on the next launch (if the new worker does not take over within 4 s, the current
    version starts instead of a blank page).
  - A page reloads when a new worker takes control, so old modules never run against the new
    cache; when another tab applied the update while this one is busy or unsaved, the reload waits
    for a safe moment (the app has no lazy imports, so its loaded modules keep working meanwhile).
    "Updated" toast after the reload. `scripts/build-site.mjs` stamps the version and precache list.
  - Tested against the built site with two deploys (`tests/e2e/pwa-update.spec.js`).
  The worker is never registered on localhost; `?sw=off` disables (and unregisters) it on any host.
- **Version.** `src/version.js` exports `APP_VERSION` (`'<short sha>-<UTC yyyymmddThhmm>'`), stamped
  by `scripts/build-site.mjs` with the same value as the service worker cache; `'dev'` locally. Use
  it wherever the running version is shown (About card); never parse cache names. The deploy smoke
  step checks the stamp on Pages.
- Content JSON: network-first with cache fallback; every `/content` file is also in the precache
  list, so all content is readable offline after the first online launch, and on a bad signal (no
  answer within 4 s) the cached copy is shown while the network answer refreshes the cache. Supabase
  requests are never cached by the service worker; each data store keeps its last successful
  result in `localStorage` and renders it immediately (stale-while-revalidate), refreshing on
  launch, on tab focus, on reconnect and after writes. Private tables (editors only) render their
  device cache once the person is known to be an editor (`hydrate()`), so they read offline too.
- Long-running work that must not be cut by an update reload calls `beginBusy()` and ends it in
  `finally`.

### Offline writes (the outbox)

The owner's top priority: log everything with no connection and trust that nothing is lost. Every
store write (all tables except `chat_threads`, whose store has `offline: false`) goes through the
outbox (`src/data/outbox.js` engine, `outbox-logic.js` pure rules, `sync.js` wiring):

- **Stored first.** A write becomes an op `{ v, id, seq, table, key, rowKey, kind, values, userId,
  userName, at, attempts }` stored in IndexedDB (`tyler-tracker` database, stores `ops` and
  `rejected`, one record per op so tabs never overwrite each other; `src/lib/idb.js`, localStorage
  fallback when IndexedDB cannot open) before anything is sent, and removed only after the server
  confirmed it. It survives closing the app, a phone restart and app updates (the service worker
  never touches IndexedDB; ops of an unknown `v` are kept and never sent). The app asks for
  persistent storage (`navigator.storage.persist()`).
- **Shown at once.** Stores keep the server's rows (`base`, the localStorage cache) and show them
  with the queued ops applied on top (`applyOps`), rows marked `_pending: true`; a refresh never
  hides a queued change, and changes confirmed while a fetch was running are applied again on its
  result. Writes resolve `{ data, error: null, queued: true }` when the change is kept for later.
- **Sent in order, one at a time**, with the values and times the person entered (`fed_at`,
  `started_at`... are never re-stamped), when: the app launches, the connection returns (the
  browser's `online` event or any request answered again), the app comes back to the foreground,
  after sign-in, and every 30 s while open (also a 15 s retry after a network failure). iOS has no
  Background Sync for web apps: nothing is sent while the app is closed.
- **Coalesced** while not in flight: insert + edits → one insert; edits → one update; insert +
  delete → nothing sent (and queued private cost of that visit dropped); update + delete → delete.
- **Idempotent.** Ids are generated on the device. An insert retried after a lost answer gets
  `23505` and is applied as an update of the same id (no duplicate, later edits kept); deleting a
  row twice is harmless; text-key tables use upserts.
- **Session.** Ops are sent only while their author is signed in, after `getAccessToken()` (refresh
  first). `network` → wait; a session that really ended blocks the queue, keeps everything and asks
  to sign in (toast + sync sheet); nothing is dropped. With nobody signed in a new write is refused
  at once (visitors, RLS would refuse it anyway).
- **Answers.** OK → the server row replaces the pending one. Network failure or a 20 s timeout →
  queued. 5xx/429 → retried with backoff (5 s, 15 s, 45 s... at most 6 times, then listed). An update
  whose row no longer exists (deleted on the other phone) → dropped, the row stays deleted, quiet
  toast. Refused for good (4xx: validation, permission) → if the person is still waiting for that
  write (up to 8 s, "online"), it rolls back with the usual toast and the form reopens; otherwise it
  moves to the **"could not be saved" list** (stored too) with its data, a toast "Revisar", and
  Retry / Discard in the sync sheet.
- **Conflicts** between the two phones: last write wins per row by server time (the trigger's
  `updated_at`; an update sends only the changed columns).
- **Connectivity** (`src/lib/connectivity.js`): online = `navigator.onLine` and the latest Supabase
  request reached the server (`sessionFetch` reports every outcome; a stale retry that started before
  the connection came back does not count); a probe runs every 30 s while it believes it is offline.
  With `navigator.onLine === false` nothing is tried (queued at once) and stores skip fetching.
- **UI** (`src/lib/ui/sync-status.js`): `SyncIndicator` in the header (hidden when online with
  nothing waiting; icon + count, accessible label says the state), `SyncSheet` (status, queued
  changes, sign-in, refused changes), `PendingMark` (fades in after 1.2 s so an online save never
  flashes it), `OfflineNote` (shown only offline).
- **Needs a connection** (said in the UI): the assistant, signing in, photo uploads (forms save the
  rest of the entry and say the photo can be added later), export, and log days outside the loaded
  window ("Este día no está guardado en el teléfono").
- **Updates.** A queued change is on disk, so a non-empty outbox does not hold back an update; only
  writing the outbox to IndexedDB (`beginBusy('outbox')`) and a request in flight (`'write'`) do.

## 8. Shared UI conventions introduced by the features

- **Photo viewer** (`PhotoViewer` in the UI kit): full screen, pinch / double-tap / wheel zoom,
  pan, swipe between photos, close button, Escape, back gesture, focus returns to the opener. Use
  it for every photo (Profile, Memories, Health records); pass `overSheet` when it opens from a sheet.
- **Overlays and history.** `useCloseOnBack(onClose)` lets the browser/OS back close an overlay: it
  pushes one same-URL entry (in a layout effect, before paint), closes the top overlay on popstate,
  and on a UI close steps back only if the current entry is still its own, waiting for an in-flight
  back before pushing again. Sheets do not touch history.
- Modal key handlers (Escape, focus trap) attach in layout effects; the viewer listens in the capture
  phase so a sheet underneath does not also close. Sheets and the viewer move focus in on the next
  frame, and never take it from a control inside them that already has it (a fast tap wins).
- **Markdown headings.** `#`/`##` → h2, `###` → h3. Bodies under their own heading pass
  `headingOffset` (`<Markdown headingOffset=${1}>` in Learn articles, whose title is an h2); the look
  follows the source level (`.md-h2`..`.md-h4`).
- **Due items** link to their Health screen with `DUE_KIND_PATH[kind]` (`src/data/derived.js`).
- Icons include `search` (search fields) and `chevron-up`; add icons to `src/lib/ui/icons.js`
  instead of rotating others.

- **Theming (per person).** Themes `default` (the golden original), `rose`, `lavender`, `mint`, `sky`,
  each with a light and a dark version; mode `auto` (follows the device), `light` or `dark`. Picked in
  Ajustes → Tema (`src/features/profile/theme-picker.js`), logic in `src/lib/theme.js`.
  - A choice applies only to the person who made it. Editors: upserted to their `user_settings` row
    and cached on the device per user (`tt.theme.user.<id>`); loaded after sign-in. Visitors (and
    anyone after sign-out): `tt.theme.device`. A signed-in user with no row gets `default`. Unknown
    values fall back to `default` / `auto`.
  - Whatever is applied is written to `tt.theme.active`; `src/lib/theme-boot.js`, a classic script
    linked in `index.html` after the stylesheets (CSP-safe, no inline script), applies it before first
    paint. It sets `data-theme`, `data-mode` and the resolved `data-scheme` (`light|dark`) on `<html>`
    and copies `--c-bg` into the `theme-color` metas; `theme.js` keeps them in sync afterwards
    (including device dark-mode changes while in `auto`).
  - CSS: `tokens.css` declares the default colour tokens on `:root, [data-theme]` and the dark ones on
    `[data-scheme='dark']`; `themes.css` overrides them per `[data-theme='x'][data-scheme='light|dark']`.
    Because tokens are declared on any `[data-theme]` element, a subtree can preview another theme (the
    swatches do). Themes change the accent (`--c-gold*` = "accent", gold in the default theme), tinted
    neutrals, focus ring and shadows; semantic colours (`--c-red`, `--c-green`, `--c-blue`, and the
    amber warning tone `--c-warn`, `--c-warn-fill`, `--c-warn-soft`, `--c-on-warn-soft`) never change.
    Warnings use the `warn` tone (Badge, ListRow), never the accent.
  - **Features use tokens only**: no hex/rgb colours (photo-viewer chrome and photo overlays may stay
    neutral black/white), no `@media (prefers-color-scheme)` (the person's mode would be ignored). A
    difference between light and dark is a token (`--border-raised`, `--c-raised-edge`,
    `--c-segment-on`, `--c-on-red`, `--c-progress-track`, `--c-toast-action`, `--shadow-fab`...).
  - `tests/unit/theme.test.mjs` computes WCAG AA contrast for every text token pair in every theme and
    mode from the CSS, and pins the default theme's token values; add new text pairs there.

## 9. Quality bar

- `npm run check` = typecheck + unit tests + i18n key parity (every key exists in es and en) + content
  schemas + e2e. It must pass before any push to `main`; CI runs the same and only then deploys.
  A test that passes only on CI's retry fails the job (`failOnFlakyTests`; FEATURE_GUIDE "Flaky tests").
- **Tests never depend on the real `/content` files**: `mockSupabase` serves the fake content in
  `tests/e2e/content-fixtures.js` for every `content/*.json` request, so the content can be rewritten
  or emptied without breaking the suite. Unit tests use inline fake content too. Only the review
  screenshot spec `integration-screenshots.spec.js` uses the real files (`content: 'real'`).
- Each feature ships unit tests for its pure logic and at least one e2e test for its main flow in both
  signed-out and editor modes.
- Accessibility: semantic elements, labels on inputs, visible focus, colour contrast AA, respects
  `prefers-reduced-motion`. On navigation the shell moves focus to the page title (`tabindex="-1"`)
  for screen readers; script-only focus targets like that never draw a focus ring (`base.css`), while
  controls always do.
- No `innerHTML` with dynamic data. No secrets in the repo. No analytics or third-party requests.

## 10. Git workflow

- `main` is always deployable. Feature work happens on `feat/<id>` branches; the orchestrator reviews and
  merges. Small, descriptive commits in English.
- Commit messages end with the attribution trailer given in the agent's brief.
