import { validate } from './backup'
import { useEffect, useRef, useState } from 'react'
import { demo } from './seed'
import { type Workspace, type Change, today, uid } from './model'

const prefix = 'fieldwork.1.'
const localKey = 'local'
export const offline = location.protocol === 'file:' || import.meta.env.DEV
export const localId = (key: string) => key === localKey || key.startsWith('device:')
function read<T>(key: string, fallback: T): T {
  const json = localStorage.getItem(prefix + key)
  return json ? JSON.parse(json) : fallback
}
const write = (k: string, v: unknown) => localStorage.setItem(prefix + k, JSON.stringify(v))
const getList = () => read<Record<string, string>>('list', { local: 'Summit Builders' })
function remember(key: string, data: Workspace) {
  write('list', { ...getList(), [key]: data.name })
  write('current', key)
}
type Snapshot = { data: Workspace; version: number }
async function request(
  key: string,
  body?: { data: Workspace; version?: number },
): Promise<Snapshot & { key?: string }> {
  const res = await fetch('/api/workspace' + (key ? '' : 's'), {
    method: body ? (key ? 'PUT' : 'POST') : 'GET',
    headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  })
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error(
      'The shared workspace service is unavailable. Start Fieldwork with Wrangler to use sharing.',
    )
  const parsed = await res.json()
  if (!res.ok) throw Error(parsed.error || 'Could not reach the workspace.')
  validate(parsed.data)
  return parsed
}
export const counts = (w: Workspace) => [
  w.projects.filter((p) => p.phase !== 'Completed').length,
  w.tasks.filter((t) => t.status !== 'Done').length,
  w.tasks.filter((t) => t.status !== 'Done' && t.due && t.due < today()).length,
  w.tasks.filter((t) => t.status === 'Done').length,
]
function initial() {
  const link = location.hash.match(/^#join=([A-Za-z0-9_-]{43})$/)?.[1]
  const key = link || read('current', localKey)
  let local = read<Snapshot | null>(localKey, null)
  if (!local) {
    const data = demo()
    local = { data, version: 1 }
    write(localKey, local)
  }
  return { key, ...(localId(key) ? read<Snapshot>(key, local) : { data: null, version: 0 }) }
}
export function useWorkspace() {
  const [state, setState] = useState(initial)
  const { key, data, version } = state
  const [busy, setBusy] = useState(false),
    saving = useRef(false)
  const [error, setError] = useState('')
  const [account, setAccount] = useState(() => read<string>('me.' + key, ''))
  const me = data?.people.find((p) => p.id === account) || data?.people[0]
  const [seen, setSeen] = useState(() => read('seen.' + key, ''))
  const [toast, setToast] = useState('')
  const timer = useRef<number>(0)
  const message = (s: string) => {
    clearTimeout(timer.current)
    setToast(s)
    timer.current = window.setTimeout(() => setToast(''), 3000)
  }
  const select = (id: string) => {
    write('me.' + key, id)
    setAccount(id)
  }
  const markRead = () => {
    const at = new Date().toISOString()
    write('seen.' + key, at)
    setSeen(at)
  }
  function switchTo(id: string) {
    write('current', id)
    if (location.hash) history.replaceState(null, '', location.pathname)
    location.reload()
  }
  const isLocal = localId(key)
  async function fetchNew() {
    if (saving.current) return
    const next = isLocal ? read<Snapshot>(key, state as Snapshot) : await request(key)
    if (saving.current || next.version <= version) return
    if (!data) {
      remember(key, next.data)
      if (location.hash) history.replaceState(null, '', location.pathname)
    }
    setState((prev) =>
      next.version > prev.version ? { key, version: next.version, data: next.data } : prev,
    )
  }
  useEffect(() => {
    const load = () => fetchNew().catch((e) => setError(e.message))
    if (!data) load()
    const check = () => {
      if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) load()
    }
    const interval = window.setInterval(check, 20000)
    window.addEventListener('focus', check)
    window.addEventListener('storage', check)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', check)
      window.removeEventListener('storage', check)
    }
  }, [key, version])
  const run = async (work: () => Promise<void>) => {
    if (saving.current) return false
    setBusy(true)
    saving.current = true
    setError('')
    try {
      await work()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save changes.')
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  function sizeCheck(data: Workspace) {
    if (new Blob([JSON.stringify(data)]).size > 1048000)
      throw Error('Workspace exceeds 1 MiB. Reduce the import size or remove old records.')
  }
  function share(newData: Workspace, local = false) {
    return run(async () => {
      sizeCheck(newData)
      if (local) {
        const id = 'device:' + uid()
        write(id, { data: newData, version: 1 })
        remember(id, newData)
        switchTo(id)
        return
      }
      const next = await request('', { data: newData })
      if (!next.key) throw Error('Could not create your shared workspace.')
      remember(next.key, newData)
      write('me.' + next.key, newData.people.find((p) => p.id === me?.id)?.id || newData.people[0].id)
      sessionStorage.setItem('showInvite', '1')
      switchTo(next.key)
    })
  }
  function save(next: Workspace, change: Omit<Change, 'personId' | 'at'>, notice: string) {
    return run(async () => {
      if (!me) throw Error('Please choose a profile.')
      const activity = [
        { ...change, at: new Date().toISOString(), personId: me.id },
        ...next.activity,
      ].slice(0, 80)
      const before = { ...next.history }
      const history = Object.fromEntries(
        Object.entries({ ...before, [today()]: counts(next) })
          .sort()
          .slice(-30),
      )
      const updated = { ...next, activity, history }
      sizeCheck(updated)
      let result: Snapshot
      if (isLocal) {
        if (read<Snapshot>(key, state as Snapshot).version !== version)
          throw Error('The workspace changed. Refresh before saving.')
        result = { data: updated, version: version + 1 }
        write(key, result)
      } else result = await request(key, { version, data: updated })
      setState({ key, ...result })
      if (next.name !== data?.name) remember(key, next)
      message(notice)
    })
  }
  return {
    key,
    data,
    me,
    select,
    seen,
    markRead,
    isLocal,
    list: getList(),
    switchTo,
    share,
    save,
    busy,
    toast,
    message,
    error,
    clearError: () => setError(''),
  }
}
