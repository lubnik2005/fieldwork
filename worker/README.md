# Workspace API

Wrangler serves the Vite build from `dist/` and routes `/api/*` to the Worker. The DB binding uses Cloudflare D1. Wrangler provisions the fieldwork-workspaces database on deployment. The first API request in each isolate runs an idempotent table creation statement. No manual SQL steps are needed.

The workspaces table stores a SHA-256 digest of the private link key as its primary key, an integer version, JSON data, and an update timestamp. Updates match both the digest and the expected version in one SQL statement.

Keep the Worker name, original WORKSPACES Durable Object binding and migration v1. Requests for a workspace missing in D1 look for an existing Durable Object using the same key digest. The Worker copies the prior data and version into D1 once without overwriting concurrent changes. The original object stays untouched. All future writes go only to D1. Rolling back to a version that reads only Durable Objects would hide edits made since migration.

## Access and persistence

Each workspace has one random 256-bit key. Its SHA-256 digest identifies the D1 row. Anyone with the key has full read and write access. Save the private invite link and only share it with trusted team members. There are no individual permissions, key recovery, or link revocation. Keep keys out of URL paths, query strings, and logs.

The Worker stores one JSON document per workspace. It validates the outer request format and treats workspace contents as opaque. Clients should check data they receive, even when joining via an invite link. The maximum request size is 1 MiB including JSON overhead. Keep large attachments outside this document. A successful write replaces the previous version. There is no application-level revision archive.

## Endpoints

Send request bodies using `Content-Type: application/json`. Include `Authorization: Bearer <key>` for reads and updates.

| Method and path        | JSON request              | Successful response                                |
| ---------------------- | ------------------------- | -------------------------------------------------- |
| `POST /api/workspaces` | `{"data":{}}`             | 201 with `key`, `version` starting at 1 and `data` |
| `GET /api/workspace`   | No body                   | 200 with `version` and `data`                      |
| `PUT /api/workspace`   | `{"version":1,"data":{}}` | 200 with incremented `version` and saved `data`    |

A stale edit receives HTTP 409 and leaves the saved state intact. Fetch the latest version and reconcile the user's changes before resubmitting. The API returns a JSON `error` string on failures. A missing or malformed key receives 401, an unknown key receives 404, and an oversized request receives 413.

Workspace creation is open. Cloudflare rate limit bindings allow 10 creation requests and 600 access requests per minute per connecting IP at each location. These limits can affect crews using one network. They do not enforce a global quota. HTTP 429 includes a `Retry-After` header.

## Local API tests

Run this from the project root after installing dependencies.

```sh
node_modules/.bin/workerd test --experimental worker/test.capnp -d state="$(mktemp -d)"
```

The test runs the Worker, Wrangler’s Miniflare D1 emulator and SQLite Durable Objects in a local process with temporary storage. It checks legacy data migration on first read or write. It checks creation, isolation, bearer keys, invalid bodies, concurrent updates, the request size boundary and throttling. The test substitutes the edge rate limit decisions and does not exercise asset routing. For the complete application use `npm run preview` in an environment that permits local listening sockets.

The Playwright helper in `tests/workerd/api.mjs` runs API requests through the same Worker when the test environment blocks local sockets. Call `await registerApi(page)` after registering any route that serves the static files. Each Playwright process uses one temporary D1 store, so two pages in the same test can share workspace updates. Each request runs in its own local Worker process with rate limiting stubbed. The helper serializes requests, while the standalone Worker integration test checks concurrent edits.
