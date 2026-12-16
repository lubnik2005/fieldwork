# Fieldwork

Fieldwork is a construction project and task manager. It includes a dashboard, project folders, crew assignments, task comments and priorities, a drag-and-drop board, a month schedule, daily site logs and ClickUp CSV import.

## Start using Fieldwork

Open **Fieldwork.html** in Chrome or another modern browser for the standalone edition. All assets are bundled and the file works without a server. The first workspace, Summit Builders, contains fictional projects and people. Select **Summit Builders → New workspace** to start with an empty company, then create a project, add your crew and assign tasks.

This edition saves work in the current browser profile. Moving the HTML file, using a different browser or clearing site data can make those records unavailable. Use **Settings → Back up workspace** regularly. The backup is a JSON file with the project data, including any contact information. Keep it somewhere private. It contains no invite key.

## Plan a project budget

Open a project and select **Budget → Add budget**. You can also expand **Project budget** when creating or editing a project. Enter a total in USD and allocate funds to Materials, Personnel, Equipment, Subcontractors, Permits or Contingency. Rename or remove any category and use **Add category** for other costs.

The balance shows funds left to allocate. Allocations cannot exceed the total. The budget records plans only. It does not track invoices or actual spending. All shared workspace members can view and edit budgets.

## Record income and expenses

Select a project and open **Transactions → Add transaction**. Choose Income or Expense and record the payment date, service, optional invoice reference, USD amount and manual VAT percentage. Use Netto for an amount before VAT and Brutto for an amount including VAT. Use separate entries for different rates on one invoice and reuse the invoice reference. Each entry keeps its own rate. For a VAT-inclusive price, Fieldwork rounds the net amount to cents and subtracts it from the total to get VAT.

Search by service or reference and filter by payment date to see totals. Click a service to edit or delete an entry. The VAT balance is the difference between VAT recorded on incoming and outgoing payments. The ledger is separate from budget allocations. Everyone with shared workspace access can view and edit transactions.

## Sync between devices

On the hosted app, select **Local · Sync devices → Create shared copy** to move into a shared workspace. Your old local copy remains separate. If the sidebar says **Shared · Link device**, the workspace is already shared. Scan the QR code or open the private link on the second device and choose your profile. Keep the link private. Anyone who can scan the code has the same access.

Open that link once on each browser. The plain site address opens the sample workspace in a new browser. Local example data and private device workspaces are never uploaded automatically. Shared workspaces refresh on focus and every 20 seconds while no dialog is open.

## Publish on Cloudflare Workers

From this folder, with Node.js 22.13+ and internet access, run the following commands. You can skip npm ci if dependencies are already installed. Run npx wrangler login first if Wrangler needs to authenticate.

```sh
npm ci
npx wrangler whoami
npm run deploy
```

This builds the frontend and deploys the Worker named `fieldwork-construction` to workers.dev. Wrangler provisions the fieldwork-workspaces D1 database for the DB binding on the first deployment. Retain the database ID if Wrangler adds it to wrangler.jsonc. The Worker initializes the table automatically. Existing shared workspaces are copied from their original Durable Objects on first access. Keep the WORKSPACES binding and existing Worker name. Refresh any open app tabs after deployment. Check Wrangler's output for the URL. To inspect the package without publishing, run `npm run deploy -- --dry-run`.

The first visit on each browser opens a local example workspace. You can create a blank shared workspace directly. To move work from the standalone edition, use **Settings → Restore workspace** on the deployed site, choose the backup, then **Invite team → Create shared copy**. That creates an independent shared workspace. Send its private link to trusted crew members and keep a copy for yourself.

## Access and limits

- Anyone holding the shared link has full edit access and can choose any profile. Profiles organize assignments and are not authenticated accounts. Links cannot be revoked or recovered through the app. Removing a person from the roster unassigns their tasks and leaves existing links valid.
- Workspace creation is public on the deployed site. Rate limits apply, but you should restrict the site to your company before using it for sensitive records.
- Each workspace must fit in a 1 MiB request. Large files and photo attachments are outside this version's scope. Saved activity is limited to 80 entries. Dashboard charts use the most recent 14 recorded dates.
- Shared workspaces refresh on focus and every 20 seconds while no dialog is open. The server rejects stale writes. If you see a conflict, copy your edits, reload the workspace and apply them to the latest record.
- See [worker/README.md](worker/README.md) for the storage model and API.

## Bring over tasks

Create at least one project, then select **Settings → Import from ClickUp CSV**. Supply a CSV with a Task Name or Title column. Review the default destination and warnings before importing. Project names are matched to existing projects. The first assignee becomes the owner. Additional assignees and imported comments are preserved as text. Numeric slash dates use month/day/year. Each import appends records, so reimporting the same file duplicates tasks. You can export the current filtered task list from its menu or all tasks from Settings.

## Local development and verification

- `npm run dev` runs Vite with browser storage.
- `npm run preview` builds and starts Wrangler locally for the full application.
- `npm run standalone` rebuilds Fieldwork.html.
- `npm test` tests budgets, CSV and backup handling.
- `node_modules/.bin/workerd test --experimental worker/test.capnp -d state="$(mktemp -d)"` checks the Worker against the local D1 emulator and legacy Durable Objects.
- After `npm run standalone`, install Chromium with `npx playwright install chromium` if needed. Run `npm run test:e2e` and `npm run test:e2e -- --standalone`. The browser tests use DOM events and in-process routing. They exercise the Worker through local workerd with simulated rate-limit decisions.

[ASSETS.md](ASSETS.md) records the generated sample imagery and prompts. Bundled dependencies are credited in [THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt).
