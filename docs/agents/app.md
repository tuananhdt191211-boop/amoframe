# Amoframe Studio phone app (`mobile/`) and its API

Owner decision, December 2026: a separate iOS + Android app for photographers, studios and artists, same account and data as the web Studio, bilingual, not on the stores yet. Scope is **porting what the web Studio already does**, polished for phones; new features need the owner's word. Wedding invitations stay out of this app (they get their own app later); the client profile has a "Tặng thiệp cưới" button that shares the web sign-up link (owner approved), worded as a free trial.

## API (`src/app/api/app/**`)

- Auth: `getSession` falls back to `Authorization: Bearer <session JWT>` when there is no cookie, so `getCurrentUser()` and every existing Studio media / upload route work for the app too.
- Every route runs inside `appRoute` (`src/lib/app-api.ts`: JSON, `no-store`, errors translated by `Accept-Language`) and starts with `appStudio()` (creator profile required) or `appUser()`. Reads live in `src/lib/app-data.ts` and always filter by `profileId`.
- Response types are in `src/lib/app-types.ts` (types only, imported by the app with `import type`): change a shape there and both sides fail to type-check.
- Dates go out as Vietnam day keys (`YYYY-MM-DD`) and times (`HH:MM`); the app never converts time zones.
- Writes share the web's logic: `booking-save.ts`, `contract-save.ts` (contracts, packages, settings), `contract-draft.ts` (prefilled form), `contract-payments.ts`, `client-save.ts`, `studio-profile-save.ts`, `studio-album-save.ts`, `print-save.ts`, `review-save.ts`, `ledger-save.ts`, `credentials.ts`; the server actions call the same `…For(profile, …)` functions. Prints and reviews are read in `src/lib/app-shop.ts`. The body of a form route is turned into form fields with `textFields` / `toForm`, and errors come back per field through `formError` / `checkState`. Change a rule there, not in a route. Route handlers refresh caches with `revalidateTag(tag, { expire: 0 })`, not `updateTag`.
- Google / Facebook users log in through the phone's browser: `/dashboard/app-login` asks for consent, then hands the app a 2-minute code bound to a PKCE challenge (`src/lib/app-login.ts`). Only `amoframestudio://auth` is accepted in production.

## App (`mobile/`)

- Expo SDK 58, Expo Router, TypeScript, own `package.json` and lockfile; excluded from the web's tsconfig, eslint, Docker and Vercel builds. How to run: `mobile/README.md`.
- `@web/*` maps to `src/lib/*`. Import only pure files from there (`booking.ts`, `contracts.ts`, `vietqr.ts`, `client-sources.ts`, `lunar.ts`, `proofing.ts`, types); Metro bundles them into the app.
- `src/lib/`: `api.ts` (fetch), `data.ts` (`useData`, RAM cache only), `session.tsx`, `i18n.tsx` (`t(vi, en)` inline, money and dates without `Intl`), `upload.tsx`, `theme.ts`. `src/components/ui.tsx` holds the design system.
- Look approved by the owner: white ground, áo dài red `#a5122d`, Be Vietnam Pro, Playfair Display for couple and album names, large photos, light and dark. No emoji; icons in `components/icon.tsx`.
- **What is in the app (owner decision, December 2026: the photographer's work lives here):** bookings, clients, contracts (write, edit, cancel), packages, bank account and terms, Studio profile (also created here: `profile.tsx` is open to accounts without a Studio), albums and their settings, print orders with price list and delivery, reviews, money, notifications. Opened on the web by a button in `studio.tsx`: buying storage, custom domain, public booking settings, vendor page. Photo QC runs on the web; the app shows its groups. The website keeps every feature: never remove one there because the app has it.
- **Notifications:** `PushSubscription.app = "studio"` marks a device that has this app. `src/lib/push-route.ts` sends Studio news to it (and not twice to a phone that also has Amoframe Thiệp) and maps dashboard URLs to app screens with `studioAppUrl`: a new screen for a dashboard page needs a line there and in `tests/push-route.test.ts`. The service worker is `mobile/public/sw.js`.
- **Web install (`/studio-app`)**: the same app exported for the web and installed from the browser, no store needed. `npm run build:web-app` in `mobile/` writes `public/studio-app/`, which is **committed** (Vercel and Docker never install Expo): rebuild and commit it after any change in `mobile/` or in the `src/lib` files it imports. `next.config.ts` rewrites unknown `/studio-app/*` paths to its `index.html`.
- The web version signs in with the site's httpOnly `session` cookie (`{ web: true }` on `/api/app/login`, `/api/app/logout`); `/api/app/me` returns a token only to callers that sent one. Never hand a token to page JavaScript.
- Checks: `npm run typecheck`, `npm run lint`, `npx expo export -p ios -p android`.
