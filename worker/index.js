import { DurableObject } from 'cloudflare:workers'

const BODY_LIMIT = 1024 * 1024
const KEY_PATTERN = /^Bearer ([A-Za-z0-9_-]{43})$/i

function reply(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      ...headers,
    },
  })
}

function error(status, message, headers) {
  return reply({ error: message }, status, headers)
}

function newKey() {
  const random = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...random))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

async function workspaceId(key) {
  // Keep bearer keys out of Durable Object names and database rows.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
}

// Initialize once per Worker isolate, without sharing an in-flight request across events.
let initialized = false
async function ensureSchema(db) {
  if (initialized) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS workspaces (
   id TEXT PRIMARY KEY NOT NULL,
   version INTEGER NOT NULL CHECK(version > 0),
   data TEXT NOT NULL,
   updated_at INTEGER NOT NULL DEFAULT (unixepoch())
 )`,
    )
    .run()
  initialized = true
}

async function readWorkspace(env, id) {
  const read = env.DB.prepare('SELECT version, data FROM workspaces WHERE id = ?').bind(id)
  const current = await read.first()
  if (current) return current

  // Existing links address the original Durable Object by the same digest.
  // A simultaneous first visit must never replace a newer D1 version.
  const legacy = await env.WORKSPACES.getByName(id).read()
  if (!legacy) return null
  await env.DB.prepare(
    'INSERT INTO workspaces(id,version,data) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',
  )
    .bind(id, legacy.version, legacy.data)
    .run()
  return read.first()
}

async function updateWorkspace(env, id, body) {
  const update = env.DB.prepare(
    'UPDATE workspaces SET version=version+1, data=?, updated_at=unixepoch() WHERE id=? AND version=? RETURNING version',
  ).bind(body.data, id, body.version)
  const result = await update.first()
  if (result) return result.version
  // This may be the first save from a browser left open across the rollout.
  const current = await readWorkspace(env, id)
  if (!current) return null
  if (current.version !== body.version) return false
  return (await update.first())?.version ?? false
}

async function parseBody(request, creating) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) {
    return error(415, 'Send application/json.')
  }

  const tooLarge = () => error(413, 'The workspace exceeds the 1 MiB request limit.')
  if (Number(request.headers.get('content-length')) > BODY_LIMIT) return tooLarge()
  if (!request.body) return error(400, 'Missing request body.')

  // Enforce the same limit for requests without a Content-Length.
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  try {
    for await (const chunk of request.body) {
      size += chunk.byteLength
      if (size > BODY_LIMIT) return tooLarge()
      text += decoder.decode(chunk, { stream: true })
    }
    const { version, data } = JSON.parse(text + decoder.decode())
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return error(400, 'Expected a workspace object in data.')
    }
    if (!creating && (!Number.isSafeInteger(version) || version < 1)) {
      return error(400, 'Expected a positive integer version.')
    }
    const encoded = JSON.stringify(data)
    // Compact numeric inputs (e.g. 1e20) can expand when normalized for storage.
    if (new TextEncoder().encode(encoded).byteLength > BODY_LIMIT) return tooLarge()
    return { data: encoded, version }
  } catch {
    return error(400, 'Invalid JSON body.')
  }
}

async function handleRequest(request, env) {
  const { pathname } = new URL(request.url)
  const creating = pathname === '/api/workspaces'
  if (!creating && pathname !== '/api/workspace') return error(404, 'Unknown route.')
  const methods = creating ? ['POST'] : ['GET', 'PUT']
  if (!methods.includes(request.method)) {
    return error(405, 'Method not allowed.', { Allow: methods.join(', ') })
  }

  const limiter = creating ? env.CREATE_LIMIT : env.ACCESS_LIMIT
  const ip = request.headers.get('CF-Connecting-IP') || 'local'
  const { success } = await limiter.limit({ key: ip })
  if (!success)
    return error(429, 'Too many requests. Try again in a minute.', {
      'Retry-After': '60',
    })

  const key = creating ? newKey() : KEY_PATTERN.exec(request.headers.get('authorization'))?.[1]
  if (!key)
    return error(401, 'A workspace key is required.', {
      'WWW-Authenticate': 'Bearer',
    })
  const id = await workspaceId(key)
  await ensureSchema(env.DB)
  const missing = () => error(404, 'Workspace not found.')

  if (request.method === 'GET') {
    const current = await readWorkspace(env, id)
    if (!current) return missing()
    return reply({ version: current.version, data: JSON.parse(current.data) })
  }

  const body = await parseBody(request, creating)
  if (body instanceof Response) return body
  if (creating) {
    await env.DB.prepare('INSERT INTO workspaces(id,version,data) VALUES(?,1,?)')
      .bind(id, body.data)
      .run()
    return reply({ key, version: 1, data: JSON.parse(body.data) }, 201)
  }

  const version = await updateWorkspace(env, id, body)
  if (version === null) return missing()
  if (version === false) return error(409, 'The workspace changed. Refresh before saving.')
  return reply({ version, data: JSON.parse(body.data) })
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env)
    } catch {
      return error(500, 'Unable to access the workspace.')
    }
  },
}

export class Workspace extends DurableObject {
  // Lookups for nonexistent keys must not allocate persistent rows.
  #exists() {
    const sql = this.ctx.storage.sql
    return (
      sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'workspace'").toArray()
        .length > 0
    )
  }

  read() {
    if (!this.#exists()) return null
    return this.ctx.storage.sql.exec('SELECT version, data FROM workspace').one()
  }
}
