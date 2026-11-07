# CLAUDE.md

## Project Overview

SahaFit (Software4u LLC) is a fitness app: a website and Android and iPhone apps, all in this one repository. The
owner's checkout is `C:/sahafit` (Windows, PowerShell); the owner is not a developer, and the docs written for them in
`docs/` are in French, in simple words, addressing them as "tu".

- **Website**: Next.js 16 (App Router, Server Components, Server Actions) at https://saha-fit.com, deployed by Vercel.
- **Mobile apps**: Capacitor 8 shells in `mobile/` (`mobile/android`, `mobile/ios`, config in `capacitor.config.ts`).
  They load saha-fit.com live: the pages, Server Actions and sign-in are the website's. Native plugins only cover what
  a web page cannot do: GPS and steps with the screen locked, in-app purchases, Google and Apple sign-in, spoken cues,
  push notifications (Android only for now). See `docs/app-android.md` and `docs/app-ios.md`.

## Architecture

- `app/`: routes. Pages under `app/[locale]/`, JSON routes under `app/api/` (store-app needs, webhooks, health check).
  `proxy.ts` is the Next 16 middleware (locale, auth redirect); its matcher leaves out `/api`.
- `src/` follows the Feature-Sliced Design architecture: `entities/`, `features/<feature>/` (slices such as `model/`,
  `server/` with `*.server.ts`, `ui/`, `i18n/`, `actions/`, `lib/`), `shared/`, `widgets/`, plus `components/ui/`
  (shadcn). Environment variables are declared and validated in `src/env.ts`.
- `locales/`: next-international dictionaries; feature texts live in `src/features/*/i18n/`.
- Database: PostgreSQL on Neon through Prisma 6 (`prisma/schema.prisma`), one client singleton in
  `src/shared/lib/prisma.ts`.
- Media: YouTube and other video players, admin uploads (videos, photos, the Android APK) in Vercel Blob.

### Data Flow

1. The browser and the apps (a WebView of saha-fit.com) request pages from the Next.js server.
2. Server Actions handle form submissions and data mutations; Server Components read data.
3. Data is read and written through Prisma in Neon.
4. `app/api/` serves JSON where a page is not enough: the apps' native needs (store purchases, push tokens, Android
   updates), webhooks (Stripe, RevenueCat) and `/api/health`.
5. Runs are recorded on the device (IndexedDB, `src/features/running/storage`) and synced afterwards
   (`src/features/running/sync`); `public/offline.html` and the service worker cover a lost connection.

## Key Features

- **3-Step Session Builder**: Equipment → Target Muscles → Generated Exercises
- **Embedded Videos**: guide members through each exercise (YouTube and other players, admin uploads)
- **In-Session Tracking**: add sets with Reps, Weight, Time, or Bodyweight
- **Session History**: "commit-style" log of past workouts on the profile
- **Repeat & Share**: re-run past sessions or share summaries with others
- Programs and the program generator, the coach space, HIIT/Tabata timers, GPS running, Pilates, combat rounds,
  calculators, AI Coach and AI Chef, bell notifications, freemium subscriptions and AI credits

## Commands

- pnpm 10 (pnpm 9 refuses `pnpm-workspace.yaml`). On the owner's machine never run install scripts: `pnpm install
  --ignore-scripts`, then `pnpm prisma generate`.
- `pnpm dev`, `pnpm build`, `pnpm test` (Vitest), `pnpm lint` (ESLint), `pnpm lint:fix`,
  `pnpm exec tsc --noEmit -p tsconfig.json`.
- `pnpm mobile:sync` / `pnpm mobile:sync:ios`: rebuild `mobile/www` and sync the native projects.
- Code style, import order and patterns: `AGENTS.md`.

## Database Migrations

- Prisma migrations live in `prisma/migrations/`. Production is migrated by hand: the owner runs
  `node scripts/migrate-neon.mjs` (direct Neon host, not `-pooler`) **before** pushing the code that needs them to
  `main`. Vercel only runs `next build` and never migrates.
- The scripts in `scripts/` that seed or import data write to whatever `DATABASE_URL` points to: never run them against
  production.

## Languages

- 7 locales: `fr` (default), `en`, `es`, `pt` (European Portuguese), `ru`, `zh-CN` (simplified Chinese), `ar`
  (right-to-left).
- Member-facing text exists in all 7 and changes in all 7 together, natural in each language, with the same keys and
  placeholders: the `*-locales.test.ts` parity tests must keep passing. French uses "tu"; follow each file's existing
  register.

## iPhone App Rules (App Store guidelines 3.1.1, 2.3.10, 2.5.19)

- The iPhone app (user agent containing `SahaFitApp/ios`) must never receive in its HTML any mention or link of
  Android, the APK, `/android`, Stripe, web prices or paying on the website.
- Hide such things on the server by user agent (`storeAppFromUserAgent` and `storeBillingPlatformFromUserAgent` in
  `src/shared/lib/native/store-app.ts`, `downloadPageVisitor` in `src/features/android-app/model/visitor.ts`).
  `NotInIosApp` and `useNativePlatform` are only a client backup: `useNativePlatform` is null on the first render.
- A new visible feature reaches the published iPhone app at once (it loads the live site): it stays hidden there until
  Apple approves the build that describes it, with `iosBuildAtLeast(userAgent, N)` (`docs/app-ios.md`, "Quand envoyer
  une nouvelle version"). Plain text changes and safety information need no gate.

## Galaxy Store Rules (Samsung Distribution Guide 1.1.8, 1.2.8, 1.3.7, 3.2.2, 3.2.3)

- The Galaxy Store build of the Android app (user agent containing `SahaFitStore/galaxy`, added at `cap sync` by
  `SAHAFIT_ANDROID_STORE=galaxy`) is updated by its store only. It must never show APK updates (banner, blocking
  screen, "Vérifier les mises à jour"), `/android` or `/iphone`, the APK, another store's name (Google Play, App Store,
  Uptodown) or a Samsung name. Bell announcements and release notes reach it too.
- Hide such things on the server by user agent (`isGalaxyStoreApp` and `androidStoreFromUserAgent` in
  `src/shared/lib/native/store-app.ts`). `isGalaxyStoreBuild` and `useIsGalaxyStoreBuild` are the client backup, and
  the only check in client-only (`ssr: false`) components: `useIsGalaxyStoreBuild` is false on the first render.
- Stripe stays, as in the site's APK. The one exception is the privacy policy, the same for everyone: it names Apple and
  the App Store among the companies that receive data, as the law requires. See `docs/app-android.md`, "Galaxy Store
  (Samsung)".

## Payments and AI

- Stripe on the website and in the Android app (an APK from saha-fit.com: the Google Play account was terminated);
  App Store purchases through RevenueCat in the iPhone app, where Stripe is refused. See `docs/billing.md`.
- AI Coach and AI Chef use several AI providers (`src/features/ai-providers`, keys in Admin → Fournisseurs IA). Never
  name the AI provider in member-facing text: say "notre fournisseur d'IA" (and its translations).

## Security Rules

- Never read `.env` files or secret values, never access production data or the production database, never call
  production services from a development session.
- Secrets live only in Vercel environment variables or GitHub Actions secrets, never in the repository.
- Health check, backups and their restore: `docs/securite-production.md`. Accounts the business depends on:
  `docs/continuite.md`.

## Deployment

- **Website**: Vercel deploys every push to `main`. CI (`.github/workflows/ci.yml`) runs ESLint, Vitest and
  `next build` on pushes and pull requests to `main`.
- **Android app**: `android-release.yml` (started by hand) builds a signed APK. Its input `store`: `site` (default)
  publishes it on saha-fit.com/android; `galaxy` only makes an artifact (`sahafit-galaxy-<version>-<run>`) that the
  owner uploads in the Samsung Seller Portal, always an APK, never an AAB.
- **iPhone app**: `ios-release.yml` (started by hand, macOS runner, Codemagic CLI tools) uploads to TestFlight / App
  Store Connect. macOS minutes count ten times on this private repository.
- **Database backup**: `db-backup.yml` every Sunday, encrypted, kept 30 days, with a restore test.
