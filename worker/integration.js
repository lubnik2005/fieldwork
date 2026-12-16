import api from './index.js'
import { Workspace as LegacyWorkspace } from './index.js'
export class Workspace extends LegacyWorkspace {
  seed() {
    this.ctx.storage.sql.exec('CREATE TABLE workspace(version INTEGER NOT NULL,data TEXT NOT NULL)')
    this.ctx.storage.sql.exec('INSERT INTO workspace VALUES(?,?)', 7, JSON.stringify({ name: 'Legacy' }))
  }
}
async function digestKey(key) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function check(condition, description) {
  if (!condition) throw new Error(description)
}

export default {
  async test(_, bindings) {
    // Run with real Workers requests, RPC and SQLite. Simulate only the edge limiters.
    const allow = { limit: async () => ({ success: true }) }
    const deny = { limit: async () => ({ success: false }) }
    const env = { ...bindings, CREATE_LIMIT: allow, ACCESS_LIMIT: allow }

    async function call(method, expected, key, payload, type = 'application/json') {
      const path = method === 'POST' ? '/api/workspaces' : '/api/workspace'
      const headers = { 'Content-Type': type }
      if (key) headers.Authorization = 'Bearer ' + key
      const body = typeof payload === 'string' ? payload : JSON.stringify(payload)
      const response = await api.fetch(
        new Request('https://example.com' + path, { method, headers, body }),
        env,
      )
      const json = await response.json()
      check(response.headers.get('Cache-Control').includes('no-store'), 'Missing cache control')
      if (expected)
        check(
          response.status === expected,
          method + ' expected ' + expected + ', received ' + response.status,
        )
      if (response.ok) {
        check(json.data && json.version >= 1, 'Missing workspace data')
        if (method !== 'POST') check(!('key' in json), 'Response exposed bearer key')
      } else check(typeof json.error === 'string', 'Expected a JSON error')
      return { ...json, status: response.status }
    }

    const data = {
      name: 'Müller & Co.',
      tasks: [{ job: 'Pour slab', due: null }],
    }
    const { key, version } = await call('POST', 201, null, { data })
    check(version === 1 && /^[a-zA-Z0-9_-]{43}$/.test(key), 'Invalid initial workspace')
    const savedRow = await env.DB.prepare('SELECT id, version, data FROM workspaces WHERE id=?')
      .bind(await digestKey(key))
      .first()
    check(
      savedRow?.id !== key && savedRow.version === 1 && JSON.parse(savedRow.data).name === data.name,
      'Workspace missing in D1',
    )
    const legacyKey = crypto.randomUUID().replaceAll('-', '') + '1'.repeat(11)
    const old = env.WORKSPACES.getByName(await digestKey(legacyKey))
    await old.seed()
    const migrated = await Promise.all([call('GET', 200, legacyKey), call('GET', 200, legacyKey)])
    check(
      migrated.every((w) => w.version === 7 && w.data.name === 'Legacy'),
      'Concurrent migration failed',
    )
    await call('PUT', 200, legacyKey, { version: 7, data: { name: 'Migrated' } })
    check((await old.read()).version === 7, 'Wrote to legacy store')
    check((await call('GET', 200, legacyKey)).data.name === 'Migrated', 'Legacy data overwrote D1')
    const openKey = crypto.randomUUID().replaceAll('-', '') + '2'.repeat(11)
    await env.WORKSPACES.getByName(await digestKey(openKey)).seed()
    const firstSave = await call('PUT', 200, openKey, { version: 7, data: { name: 'Still open' } })
    check(firstSave.version === 8, 'First PUT did not migrate')
    const second = await call('POST', 201, null, { data: {} })
    check(second.key !== key, 'Duplicate workspace key')
    const saved = await call('GET', 200, key)
    check(JSON.stringify(saved.data) === JSON.stringify(data), 'Workspace did not round trip')

    await call('GET', 401)
    await call('GET', 401, 'bad-token')
    await call('GET', 404, 'a'.repeat(43))
    await call('PUT', 404, 'a'.repeat(43), { data, version })
    await call('DELETE', 405, key)
    await call('PUT', 415, key, { data, version }, 'text/plain')
    await call('PUT', 400, key, '{')
    await call('PUT', 400, key, { data, version: 1.5 })
    await call('PUT', 400, key, { data })
    await call('POST', 400, null, { data: [] })
    await call('POST', 400, null, { data: null })
    await call('POST', 413, null, { data: { note: 'é'.repeat(524288) } })
    await call('POST', 413, null, '{"data":{"values":[' + '1e20,'.repeat(50000) + '0]}}')

    const attempts = await Promise.all(
      [1, 2].map((id) => call('PUT', null, key, { version, data: { id } })),
    )
    check(attempts.filter((entry) => entry.status === 409).length === 1, 'Expected one conflict')
    const winner = attempts.find((entry) => entry.status === 200)
    check(winner?.version === 2, 'Version must increase once')
    await call('PUT', 409, key, { data, version })
    const latest = await call('GET', 200, key)
    check(
      latest.version === 2 && latest.data.id === winner.data.id,
      'Stale write overwrote successful write',
    )
    check((await call('GET', 200, second.key)).version === 1, 'Workspace isolation failed')

    const large = { note: 'x'.repeat(1024 * 1024 - 64) }
    await call('PUT', 200, key, { data: large, version: 2 })
    check((await call('GET', 200, key)).data.note === large.note, 'Large record did not round trip')

    env.ACCESS_LIMIT = deny
    await call('GET', 429, key)
    env.CREATE_LIMIT = deny
    await call('POST', 429, null, { data })
  },
}
