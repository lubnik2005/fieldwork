import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const project = resolve(import.meta.dirname, '../..')
const workerd = join(project, 'node_modules/.bin/workerd')
let directory

function prepareRuntime() {
  directory = mkdtempSync(join(tmpdir(), 'fieldwork-e2e-'))
  process.once('exit', () => rmSync(directory, { recursive: true, force: true }))
  mkdirSync(join(directory, 'state'))
  mkdirSync(join(directory, 'worker'))
  // Use the D1 emulator bundled with this project's Wrangler installation.
  const base = 'node_modules/miniflare/dist/src/workers/'
  for (const file of [
    'shared/index.worker.js',
    'shared/zod.worker.js',
    'd1/database.worker.js',
    'd1/entry.worker.js',
  ]) {
    mkdirSync(join(directory, base, file.split('/')[0]), { recursive: true })
    copyFileSync(join(project, base, file), join(directory, base, file))
  }
  for (const name of ['index.js', 'test.capnp']) {
    copyFileSync(join(project, 'worker', name), join(directory, 'worker', name))
  }
}

// In environments without listening sockets, execute each API call with workerd
// and keep the SQLite state on disk for the lifetime of the Playwright process.
// Run synchronously so concurrent pages cannot replace another call's input.
function dispatch(url, init) {
  if (!directory) prepareRuntime()
  const input = JSON.stringify({ url, init })
  const handler = `
    import api from "./index.js";
    export { Workspace } from "./index.js";

    export default {
      async test(_, env) {
        const allow = { limit: async () => ({ success: true }) };
        const { url, init } = JSON.parse(${JSON.stringify(input)});
        const response = await api.fetch(new Request(url, init), {
          ...env, CREATE_LIMIT: allow, ACCESS_LIMIT: allow
        });
        console.log("result=" + JSON.stringify({
          status: response.status,
          headers: Object.fromEntries(response.headers),
          body: await response.text(),
        }));
      }
    };
  `
  writeFileSync(join(directory, 'worker', 'integration.js'), handler)
  const output = execFileSync(
    workerd,
    ['test', '--experimental', 'worker/test.capnp', '-d', 'state=' + join(directory, 'state')],
    {
      cwd: directory,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  const result = output.split('\n').find((line) => line.startsWith('result='))
  if (!result) throw new Error('Missing response from workerd')
  return JSON.parse(result.slice('result='.length))
}

// Register after any catch-all page route. A BrowserContext also works.
export async function registerApi(page) {
  await page.route(
    (url) => url.pathname === '/api' || url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request()
      const init = {
        method: request.method(),
        headers: await request.allHeaders(),
        body: request.postData() ?? undefined,
      }
      await route.fulfill(dispatch(request.url(), init))
    },
  )
}
