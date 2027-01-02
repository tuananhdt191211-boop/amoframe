# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

A commercial wedding invitation builder for the Vietnamese market. The UI text and routes are in Vietnamese. Each wedding gets an invitation made from a template, a photo album and a slideshow for the reception. Pricing is per wedding, paid once: FREE is a 7-day trial (then guests opening the link see a "paused" page until the owner upgrades; data is kept), PREMIUM (89.000đ by default, online until a year after the wedding) or VIP (199.000đ by default, kept forever, adds 2.000 photos, 50 tracks and human 1-1 support); upgrading pays only the difference. Owner decision, December 2026: the time limits live in `PLANS` (`trialDays`, `keepDaysAfterWedding`) and `src/lib/wedding-access.ts`; free weddings made before 21/12/2026 count their trial from that day (`TRIAL_FROM`); the 20:00 cron reminds owners (push type `plan` + email) 2 days / 1 day before a trial ends and when it locks, and 30 / 3 days before a Premium invitation goes offline (`src/lib/trial-notify.ts`).

Built so far: auth, invitation create/edit from 739 templates, the public invitation page with RSVP, guestbook and gift box, photo and music upload with the album, template previews, an admin panel, the public "Khoảnh khắc cưới" photo wall, Creator Studio (portfolios and client galleries for photographers and artists, see `docs/agents/studio.md`), and the wedding vendor directory with Google Maps ratings (see `docs/agents/vendors.md`). The handwritten letters ("Thiệp thư tay", see `docs/agents/cards.md`) are separate from weddings: free to write, 8.000đ by default for each letter's link. Creator Studio is free with 20GB; more storage is a prepaid monthly or yearly plan (`src/lib/studio-plans.ts`). Payment is bank-transfer VietQR (see `docs/agents/payments.md`). The reception slideshow (`/slideshow/[token]`, see `docs/agents/invitations.md`).

## Commands

- `docker compose up -d db`: local Postgres 17 on **host port 5433** (see `.env.example`; copy it to `.env` and set `SESSION_SECRET`)
- `npm run dev`: dev server at http://localhost:3000 (Turbopack)
- `npm run build` / `npm run start`: production build and serve. The build fails on Cache Components violations, so run it to verify.
- Production: one Oracle Cloud Always Free ARM VM running `docker-compose.prod.yml` (app + Postgres + Caddy for HTTPS, behind Cloudflare). Secrets live in `deploy/prod.env` on the server (gitignored), data in `data/`. `./deploy/deploy.sh` pulls `main`, migrates, then builds; the build reads the database (`"use cache"` pages are prerendered), so the DB must be up and migrated first. Guide in `DEPLOY.md` (Vietnamese).
- Vercel builds with the `vercel-build` script: production builds run `prisma migrate deploy` before `next build` (previews only build), so pushing a migration to `main` applies it; a failed migration fails the build and the previous deployment stays live.
- Vercel: `vercel.json` pins the functions to `sin1` (Singapore), next to the database; never move one without the other, every query would cross the Pacific.
- Monitoring is in-house (no outside service): server errors through `onRequestError` in `src/instrumentation.ts` and browser errors through `/api/loi` (`ErrorReporter`, `error.tsx`) go to `ErrorLog` (`src/lib/error-log.ts`, grouped by fingerprint), page views through `PageBeacon` → `/api/thong-ke` go to `DailyStat` / `DailyVisitor` (`src/lib/analytics.ts`, no cookie, no IP stored). Admin pages: `/admin/errors`, `/admin/analytics`. Details in `docs/agents/admin.md`.
- `npm run lint`, `npm run typecheck` (`next typegen` then `tsc`, which generates the `PageProps`/`LayoutProps` route types)
- `npm run admin:create -- <email> ["Tên"] [--revoke]`: create or promote an admin, or with `--revoke` demote one (`scripts/create-admin.mjs`, plain `pg`). It prompts for the password, or reads `ADMIN_PASSWORD`. Admins cannot sign up through the site.
- `npm run db:studio`: Prisma Studio.
- `npm run vendors:import -- <file.json> [--dry-run]`: import pre-filled vendor listings (see `docs/agents/vendors.md`).
- `npm run db:migrate -- --name <name>`: create and apply a migration. Prisma 7 `migrate dev` does **not** run generate, so also run `npx prisma generate`. `postinstall` runs it as well.

- CI: `.github/workflows/ci.yml` runs lint, typecheck and tests on pull requests and pushes to `main`.
- `npm test`: Vitest (`vitest.config.mts`, tests in `tests/`, `@/` alias, `server-only` stubbed). One file: `npx vitest run tests/rsvp.test.ts`; watch mode: `npm run test:watch`. The tests cover the money and data rules (upgrade price difference, plan expiry, the SePay webhook end to end on an in-memory fake `db`, RSVP closing, order codes, VietQR CRC, `safeNext`, dates and lunar dates, analytics path groups, error grouping). Add a test when changing any of those.

## Feature notes (read the matching file before working on that area)

This file holds the commands and the rules that apply everywhere. Each feature has its own notes in `docs/agents/`, with the conventions, invariants and owner decisions for that area:

- [docs/agents/i18n.md](docs/agents/i18n.md): the VI/EN site: `/en` twins, `<T>`, `useTr`, `getTr`, server messages. Read it before adding any UI text.
- [docs/agents/seo.md](docs/agents/seo.md): page titles, canonical links, structured data, template style pages.
- [docs/agents/ui-shell.md](docs/agents/ui-shell.md): page transitions, app mode (PWA / store wrappers), phone layout rules, the site theme.
- [docs/agents/pages.md](docs/agents/pages.md): landing page, personal home (`/home`), `/templates`, privacy page, PWA install, Web Push.
- [docs/agents/auth.md](docs/agents/auth.md): Google / Facebook login, account avatar and its sync with the Studio avatar.
- [docs/agents/invitations.md](docs/agents/invitations.md): invitation sections, invitation language, guest list, multiple ceremonies, adding a wedding field, the wedding form (live preview, draft autosave).
- [docs/agents/templates.md](docs/agents/templates.md): the 739 templates (incl. the signature "Nghề Việt" crafts and the photo-led "Ảnh cưới"), layouts, bodies, openings (incl. 3D/WebGL), effects, decor, readability rules.
- [docs/agents/cards.md](docs/agents/cards.md): Thiệp thư tay (`/cards`, `/letter/[slug]`): the catalogue, letters, papers, art, limits.
- [docs/agents/photobook.md](docs/agents/photobook.md): the retired couple photobook: only saved books still open (`/book/[slug]`).
- [docs/agents/media.md](docs/agents/media.md): photo and music uploads, storage, `SmartPhoto`, the music station, Jamendo, bank QR, gift box.
- [docs/agents/payments.md](docs/agents/payments.md): VietQR bank-transfer upgrades, SePay webhook, `recordPayment`.
- [docs/agents/studio.md](docs/agents/studio.md): Creator Studio: roles, files, `albumAccess`, originals, proofing, booking, contracts, video, Drive import, photo QC, custom domains.
- [docs/agents/community.md](docs/agents/community.md): Khoảnh khắc photo wall, weekly ranking, Cộng đồng feed, Blog.
- [docs/agents/vendors.md](docs/agents/vendors.md): Studio cưới / Dịch vụ cưới directory, Google Places, pre-filled listings and claims.
- [docs/agents/ai.md](docs/agents/ai.md): the OpenAI-compatible AI client with failover, AI search, blog assistant, AI review, the Dịch button.
- [docs/agents/admin.md](docs/agents/admin.md): the admin panel: permissions and staff, menu groups, the Cần xử lý queues, orders/payouts, Creator Studio moderation, revenue, audit log.
- [docs/agents/app.md](docs/agents/app.md): the Amoframe Studio phone app (`mobile/`, Expo) and its JSON API (`src/app/api/app`).
- [docs/agents/game.md](docs/agents/game.md): the `/restaurant` mini game (PixiJS, `src/game/`).
- `DEPLOY.md` (Vietnamese): production setup; `APP-STORE.md`: store wrappers.

## Design skill (Taste Skill)

`.claude/skills/design-taste-frontend` is the compact release of [Taste Skill 2.6.0](https://github.com/Leonxlnx/taste-skill) (MIT, unmodified; update it by replacing the folder with a newer release zip). Use it when designing or restyling website pages and for its screenshot check. Where it disagrees with this repository, the repository wins:

- The look is decided: `docs/agents/ui-shell.md` (white, áo dài red and wine, Imbue titles, motion rules, "Do not bring back"). Use the skill for layout, hierarchy, wording and critique, not for a new palette or fonts. Its advice against serifs does not apply here.
- Its bundled fonts are Latin subsets without full Vietnamese; keep the site's own fonts.
- Keep React components, `<T>` texts and existing motion helpers; do not paste its generated HTML into the app. No invented claims, prices or reviews.
- Run its scripts from a scratch folder outside the repository (they write `.taste-skill/`). Leave `CHROME_PATH` unset in the cloud container: the skill finds `/usr/bin/google-chrome`, while the raw `/opt/pw-browsers` binary does not start from it.

## Architecture

- **Routes** (`src/app`) are English since December 2026. The old Vietnamese paths (`/quan-ly`, `/thiep/[slug]`, `/mau-thiep`…) live in `src/lib/legacy-routes.ts` and `proxy.ts` answers them with a 308 to the new path (invitations already sent, shared links, Google). Never delete an entry there; renaming a route again means adding the old name to that table. `/api/**` keeps its Vietnamese names on purpose (SePay webhook, OAuth callbacks, `.ics` feeds and Caddy's check are configured outside the app). Query parameters and `#anchors` stay Vietnamese.
  - `/` is the static guest landing page (`src/app/Landing.tsx`); signed-in users are rewritten to `/home` (personal home) by `src/proxy.ts`; `/about` shows the landing to everyone. See `docs/agents/pages.md`.
  - `/en/**` holds the English twins of translated pages (see `docs/agents/i18n.md`).
  - `/templates` (+ `/templates/[id]`) is the template gallery and static template preview; `/preview` is the form's live preview.
  - `(auth)/signup` and `(auth)/login` are signup and login.
  - `/dashboard/**` is the owner dashboard. Every page renders per request (`instant = false` on the layout only turns off dev validation). The layout itself awaits nothing: the account menu (`Account`) and the login gate + avatar sync (`SessionCheck`) stream inside `<Suspense>`, so a tap shows the header + `quan-ly/loading.tsx` at once; each page still gates itself through the DAL.
  - `/invite/[slug]` is the public invitation guests open.
  - `/slideshow/[token]` is the reception slideshow (secret link, no login), managed at `/dashboard/[id]/slideshow`.
  - `/cards` (+ `/cards/[theme]`, `/cards/write/[id]`) is the handwritten-letter gallery and editor, `/letter/[slug]` the letter its recipient opens, `/dashboard/cards` the user's own letters.
  - `/book/[slug]` opens a couple photobook saved before the feature was removed (January 2027); `/dashboard/photobook` lets its owner view or delete it. `/photobook` redirects to `/cards`.
  - `/admin/login` is the admin login (ADMIN and STAFF). `/admin/(panel)/**` is the admin panel, grouped menu in `src/app/admin/(panel)/nav.ts` (see `docs/agents/admin.md`).
  - `/moments` is the public photo wall.
  - `/community` (+ `/community/[id]`) is the creators' community feed, `/admin/(panel)/community` where admins handle reports (see `docs/agents/community.md`).
  - `/vendors` (+ `/vendors/[slug]`) is the wedding vendor directory, `/dashboard/vendors` (+ `moi`, `[id]`) where vendors register, `/admin/(panel)/vendors` where admins approve (see `docs/agents/vendors.md`).
  - `/blog` (+ `/blog/[slug]`) is the community blog, `/dashboard/blog` (+ `viet`, `[id]`) where users write, `/admin/(panel)/blog` where admins moderate (see `docs/agents/community.md`).
  - `/explore`, `/studio/[username]`, `/studio/[username]/[slug]` (+ `/unlock`) and `/dashboard/studio/**` are Creator Studio.
  - `/film/[token]` is where a couple reviews a wedding film cut (secret link, no login), managed at `/dashboard/studio/films`.
  - `/restaurant` is an isolated mini game, `/farm` its farm and `/pond` its fish pond (same coins, level and friends; see `docs/agents/game.md`).
- **Bilingual UI (always):** pages with an `/en` twin render one component with `lang`; every other page uses `<T vi="…" en="…" />` (attributes via `useTr()`) and never reads the language cookie on the server for UI text, except per-user pages (`/dashboard/**`, `/home`) through `getTr()`. Actions and route handlers keep writing Vietnamese and answer through `stateIn` / `msgIn`. Admin and invitations are not translated. Details in `docs/agents/i18n.md`.
- **Page shell rules (always):** a page never renders two headers (view-transition names clash); a new top-level dynamic page needs a `loading.tsx`; layouts keep per-user reads inside `<Suspense>`; new footers get `site-footer`, sticky bars under the header `under-header`, bottom floating bars `above-tabbar`; every new animation goes into the matching reduced-motion list and none runs endlessly on touch screens; check phone layouts at 360/375/390px. Details in `docs/agents/ui-shell.md`.
- **No emoji in the site UI** (the owner said they made it look like a tools site): icons are thin line SVGs from `src/components/MenuIcon.tsx`: `<Icon name="…" />` sits inline next to text (1em, `currentColor`), `MenuIcon` for fixed sizes; data that carries an icon (`VENDOR_CATEGORIES`/`FOCUS`, `ROLE_ICON`, `PUSH_TYPES`, admin nav, wedding form steps, app create sheet, menus) stores an `IconName`. Add a missing shape to `PATHS` rather than an emoji. Plain typographic marks stay (✓ ✕ ★ ♥ → ▶). Invitations (`src/templates`), push notification texts and calendar titles may still use emoji.
- **Site theme:** white ground, flat bands of áo dài red and wine, very large thin Imbue titles; no glows, gradients, uppercase labels, italic accent words or endless floating motion (owner request, see the "Do not bring back" list); motion comes from the real opening films and scroll reveals (`Film`, `MotionRoot`, `motion.css`). Pages built from the plain components wrap their root in `.br-theme` and use stone/white/rose utilities, never hard-coded dark hex; the landing and `/templates` use `lx-*` classes. Admin and invitations do not use `.br-theme`. Details in `docs/agents/ui-shell.md`.
- **Data access:** reads that need a logged-in user go through `src/lib/dal.ts` (`requireUser`, `getMyWedding` …). These functions check ownership right next to the query. `src/proxy.ts` is only an optimistic cookie-presence redirect for `/dashboard` and `/admin` (plus the Studio custom-domain rewrites). Server actions in `src/app/actions/` must re-check auth themselves (via the DAL).
- **Sessions:** a jose HS256 JWT holding `{ userId }` in the httpOnly `session` cookie (`src/lib/session.ts`). Passwords are hashed with bcryptjs.
  - `getCurrentUser` treats a user with `blockedAt` set as logged out.
  - Where users land after login comes from `src/lib/auth-redirect.ts`. `homeFor(role)` sends USER to `/` (the home page; "Thiệp của tôi" is in the Tôi tab / account menu) and ADMIN/STAFF to `/admin`. Every "Tạo thiệp" button links to `CREATE_HREF` (`/signup?next=/dashboard/new`), and `<RedirectIfSignedIn searchParams>` honors `?next=` for signed-in users, so a guest signs up straight into the editor and a signed-in user is forwarded there. `afterLogin` honors `?next=` only through `safeNext`, which accepts internal paths only and allows `/admin` only for admins.
  - `proxy.ts` adds `?next=` when it redirects to login. The forms send it back as a hidden field (`useNextParam`).
  - `<RedirectIfSignedIn>` sits inside `<Suspense>` on the login and signup pages. It moves a logged-in user to their home and keeps those pages static.
  - Login failures are counted per email and per IP; successful logins are not counted. A missing email is compared against a dummy hash, so its response takes as long as a wrong password.
  - Google / Facebook login and the account avatar: see `docs/agents/auth.md`.
  - Rate limits live in `src/lib/rate-limit.ts`. Limits that guard accounts and secrets (login, signup, password reset, Studio PIN, contract signing) use the shared Postgres counter `hitShared` / `blockedShared` / `resetShared` (table `RateLimit`, one atomic upsert, fails open if the DB errors, expired rows pruned by the cron), so they hold across servers and restarts. Cheap anti-spam limits on public endpoints keep the in-memory `hit` / `blocked`.
- **Admin panel (staff with permissions):** `User.role` is `USER`, `STAFF` or `ADMIN`. ADMIN has every permission; STAFF only the keys in `User.permissions` (`ADMIN_PERMISSIONS` in `src/lib/permissions.ts`, never rename a key). Every admin page, admin server action and admin route handler checks its own permission with `requirePermission("<key>")` (`src/lib/dal.ts`) or `hasPermission(user, "<key>")`; never `requireAdmin()` or `role === "ADMIN"` for panel features (that would 404 staff again). Pages any panel user may open (Tổng quan, Cần xử lý) call `requirePanelUser()` and hide blocks by permission. Every data-changing admin action writes `logAdminAction` (labels in `src/lib/admin-audit.ts`). Admin actions call `updateTag(...)` then `refresh()`. Manually upgrading a wedding writes a PAID `Order` that has a `note`. `Wedding.hiddenAt` hides an invitation from the public (`getPublicWedding`, RSVP and wishes filter on `hiddenAt: null`). Menu, queues, staff rules and the pages are described in `docs/agents/admin.md`; read it before touching `/admin`.
- **Public invitation caching:** `getPublicWedding` in `src/lib/public-data.ts` is `"use cache"` and tagged `wedding:{slug}`. Any mutation of a wedding must call `updateTag(weddingTag(slug))`, or guests keep seeing stale data.
- **Plans:** `src/lib/plans.ts` (`PLANS`) is the single source of plan limits: `rank`, premium templates, max photos/tracks, slideshow, branding, `concierge` (VIP's 1-1 support is a human service, not code). Prices are not in `PLANS`: admins edit them at `/admin/pricing` (Setting keys `PRICE_PREMIUM` / `PRICE_VIP`, defaults `DEFAULT_PLAN_PRICES`); read them with `getPlanPrices()` (cached, for display) or `currentPlanPrices()` (DB, for orders) from `src/lib/plan-prices.ts`, pass them to client components as a prop, and never write a price into the code. A plan belongs to a `Wedding`, not to a `User`. Enforce plan limits on the server through `PLANS`; never compare plan names (`plan === "PREMIUM"`), use `rank`/`isPaid`/`upgradesFrom`/`nextPlanFor`, and build "limit reached" texts with `limitMessage`. The feature bullets shown on the landing and upgrade pages come from `planFeatures` (`src/lib/plan-features.ts`). Admins' new weddings start at the top plan (`initialPlan`).
- **Forms:** client components use `useActionState`, and actions return `FormState` (`src/lib/validation.ts`, zod v4). Return errors through `invalid(errors, raw)`, which echoes the submitted values back. React 19 resets forms after an action, and the forms use `state.values` as `defaultValue` to restore input.
- **Dates:** wedding times are entered and displayed in Vietnam time (UTC+7) via `src/lib/dates.ts`. `datetime-local` strings are parsed as `+07:00`. The lunar date comes from `src/lib/lunar.ts` (Hồ Ngọc Đức algorithm, verified against known Tết dates and leap months).
- `SITE_URL` (in `.env`) is the absolute base URL used for share links and the invitation QR code.
- **Branding:** the site name lives in `SITE_NAME` (`src/lib/site.ts`). The logo (owner choice, December 2026) is a rose-gold monogram: an italic Playfair "A" (stored as a path) inside two thin wedding rings with a small heart on top, next to "AMOFRAME" in wide-tracked capitals and "Wedding · Studio" (`Logo` / `LogoMark` in `src/components/site/Brand.tsx`). The browser tab icon (`src/app/icon.svg`) puts the same monogram in deeper rose gold on a light ivory/blush tile. The Amoframe Thiệp home-screen icons (`src/app/apple-icon.png`, `public/app/thiep-*.png`) are cream on áo dài red `#a5122d` (owner request, December 2026: same colors as Amoframe Studio, whose icon is the darker `#5b0d1e` without the heart), with thicker strokes so they stay readable at 48–60px. `public/app/*` is cached for 30 days, so a changed icon needs a new file name. Home-screen icons are full-bleed squares with no rounded corners or transparency (Android and iOS mask them; baked corners showed white edges / dark corners), and the maskable one keeps the monogram inside the 80% safe zone. Regenerate all of them with `node scripts/gen-app-icons.mjs`, and bump `VERSION` in `public/sw.js` when they change.

## Stack and versions (newer than most training data)

- **Next.js 16.5** (App Router, `src/app/`), **React 19.3**. Read `node_modules/next/dist/docs/` before writing Next code. APIs differ from older versions.
- `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`. Data fetching and caching follow the Cache Components model (`"use cache"`, Suspense boundaries for dynamic data), not the old `fetch` cache or route segment config. Check the docs.
- Typed route helpers such as `LayoutProps<"/">` / `PageProps<...>` are global types generated by Next.
- **Tailwind CSS v4** goes through the `@tailwindcss/turbopack` loader configured in `next.config.ts` (no PostCSS config). Theme tokens live in `src/app/globals.css` via `@theme inline`. There is no `tailwind.config.js`.
- Planned backend libraries (already in `package.json`):
  - **Prisma 7** with the `@prisma/adapter-pg` driver adapter on `pg`. The datasource URL lives in `prisma.config.ts`, not the schema. The client is generated to `src/generated/prisma` (gitignored): import from `@/generated/prisma/client` and `@/generated/prisma/enums`, and use the singleton `db` from `src/lib/db.ts`.
  - **jose** for JWT sessions and **bcryptjs** for password hashing, meaning custom auth with no auth library.
  - **zod v4** for validation.
  - **server-only** to guard server modules.
- Path alias: `@/*` → `./src/*`.
- `.env*` files are gitignored.
