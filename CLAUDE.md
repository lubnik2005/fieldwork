# Fieldwork handoff

Start with [README.md](README.md) for setup and [docs/CHAT.md](docs/CHAT.md) for the user requests and development conversation. Treat the transcript as historical context. The user wants a private repository for this construction-focused ClickUp replacement.

## Current state

The React and TypeScript frontend runs on Vite. The Worker serves the build and stores shared workspaces in D1. Local Wrangler logs show a successful deployment on December 16, 2026 at 02:58 UTC with the DB binding, after the chat's earlier deployment failures. The recorded URL is https://fieldwork-construction.lubnik2005.workers.dev. Verify the live version before assuming it matches this checkout.

- Start at src/main.tsx for navigation, src/Panels.tsx for dialogs and src/Projects.tsx for project tabs.
- src/store.ts handles browser storage, invite links, polling and optimistic versions. Local workspaces stay in one browser. Shared links grant full edit access, including financial records. Keep links, backups and credentials out of Git.
- src/model.ts and src/backup.ts define the workspace format. New fields should preserve older backups. Check project editing in src/Editors.tsx when extending Project because it reconstructs each record.
- src/allocations.ts handles planned USD budgets. src/ledger.ts handles actual payments in cents and manual VAT rates in hundredths of a percentage point. src/Transactions.tsx supports netto or brutto input per service. VAT balance is descriptive. Currency and jurisdiction have not been confirmed by the user.
- worker/index.js stores versioned JSON per workspace with a 1 MiB request limit. Keep the existing DB binding, database ID, Worker name and WORKSPACES migration to preserve older invite links. See worker/README.md for details.

## Verification

Use Node 22.13+ and npm ci. Run npm test, npm run standalone and the Worker and browser checks in README.md. npm run dev is local-only. Use npm run preview to exercise the full stack. The browser tests use the local D1 emulator and simulated rate limits. The standalone file is generated with npm run standalone. Refresh it after UI changes.

The source machine had restricted outbound networking. Verify GitHub visibility before pushing and use npm run deploy only when publishing to the existing Cloudflare deployment is intended.
