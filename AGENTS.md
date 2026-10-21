# AGENTS.md - Development Guide for AI Coding Agents

The project, the iPhone app rules, the 7 languages and the security rules are in `CLAUDE.md`: read it first.

## Build/Test Commands

- pnpm 10. On the owner's machine never run install scripts: `pnpm install --ignore-scripts`, then
  `pnpm prisma generate`
- `pnpm dev` - Start the development server (`next dev`, Turbopack by default in Next 16)
- `pnpm build` - Build the production bundle
- `pnpm test` - Run the Vitest suite (`vitest run`); one file: `pnpm vitest run path/to/file.test.ts`
- `pnpm lint` - Run ESLint (`eslint.config.mjs`); `pnpm lint:fix` also fixes what it can, import order included
- `pnpm exec tsc --noEmit -p tsconfig.json` - Type check
- `pnpm mobile:sync` / `pnpm mobile:sync:ios` - Rebuild `mobile/www` and sync the Capacitor projects
- `tsx scripts/[script-name].ts` - Run TypeScript scripts directly. The seed and import scripts (`pnpm db:seed`,
  `pnpm seed:programs`...) write to the database `DATABASE_URL` points to: never against production
- `node scripts/migrate-neon.mjs` - Applies the migrations to production; the owner runs it, before pushing to `main`

## Architecture & Structure

- **Next.js 16** with App Router, **Feature-Sliced Design (FSD)** architecture; `proxy.ts` is the middleware
- Structure: `src/features/<feature>/` with the slices it needs, e.g. `model/`, `server/` (`*.server.ts`), `ui/`,
  `i18n/`, `actions/`, `lib/`, `schema/` (billing: `i18n`, `model`, `server`, `ui`; running: `service`, `storage`,
  `sync`...)
- `src/entities/`, `src/widgets/`, `src/components/ui/` for reusable UI, `src/shared/` for cross-cutting concerns
- Tests sit next to the code as `*.test.ts` under `app/` and `src/` (`vitest.config.ts`); write focused tests for new
  logic, with Prisma and other services mocked (`vi.mock("@/shared/lib/prisma", ...)`)
- Use **Server Components** by default, `"use client"` only when needed

## Code Style & Conventions

- **TypeScript** with strict mode, functional programming patterns
- **Named exports** (no default exports for components); Next.js files (`page.tsx`, `layout.tsx`...) keep the default
  export Next requires, and `route.ts` files export only HTTP handlers and route segment config (`dynamic`, `runtime`)
- **kebab-case** for files and directories, **camelCase** for variables, **PascalCase** for components
- `interface` for object shapes, `type` for unions and derived types; no TypeScript `enum` (use `as const` arrays or
  objects)
- Double quotes (`"`); 140 characters per line at most (a `max-len` warning in ESLint, `printWidth` in `.prettierrc`).
  Trailing commas are used. Prettier is not run through ESLint: do not reformat files you do not otherwise change
- Comments explain why, in full sentences, as in the neighbouring files

## Import Organization (enforced by ESLint `import/order`)

Groups separated by a blank line, each sorted alphabetically **descending**: packages (including `locales/...`),
then siblings and parents, then type imports, then the `@/` aliases. `eslint --fix` sorts them.

```typescript
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "locales/client";

import { packPrice } from "../model/credits";

import type { AiCreditPackId } from "../model/credits";

import { cn } from "@/shared/lib/utils";
import { Button } from "@/components/ui/button";
```

## Key Patterns

- **Zod schemas** for validation
- **React Hook Form** with zodResolver for forms
- **next-safe-action** for server actions with typed errors
- **@tanstack/react-query** for client state management
- **Shadcn UI + Radix + Tailwind** for styling (mobile-first)
- Database access through the Prisma client of `@/shared/lib/prisma`, environment variables through `@/env`
- Texts through next-international (`useI18n`, `getI18n`); member-facing text changes in all 7 locales together
