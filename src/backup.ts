import { validTransactions } from './ledger.ts'
import { budgetError } from './allocations.ts'
import { statuses, phases, priorities, type Workspace } from './model.ts'

// Both invite links and backup files may refer to user-supplied data.
function strings(record: unknown, keys: string[]) {
  return (
    !!record &&
    typeof record === 'object' &&
    keys.every((k) => typeof (record as Record<string, unknown>)[k] === 'string')
  )
}
function records<T extends { id: string }>(list: T[], fields: string[]) {
  return (
    Array.isArray(list) &&
    list.every((x) => strings(x, ['id', ...fields]) && x.id) &&
    new Set(list.map((x) => x.id)).size === list.length
  )
}
function date(value: string) {
  return value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)))
}
export function validate(w: Workspace) {
  const invalid = () => {
    throw Error('Invalid Fieldwork workspace. Check the file or link.')
  }
  if (
    !w ||
    typeof w.name !== 'string' ||
    !w.name.trim() ||
    !records(w.people, ['name', 'role', 'email', 'phone']) ||
    !w.people.length ||
    !records(w.projects, ['name', 'location', 'color', 'due', 'phase', 'notes']) ||
    !records(w.tasks, [
      'title',
      'personId',
      'projectId',
      'status',
      'priority',
      'due',
      'trade',
      'notes',
    ]) ||
    !records(w.logs, ['projectId', 'personId', 'date', 'work', 'weather', 'issues']) ||
    !Array.isArray(w.activity)
  )
    return invalid()
  const projects = new Set(w.projects.map((p) => p.id))
  for (const m of w.people)
    if (m.avatar !== undefined && (!Number.isInteger(m.avatar) || m.avatar < 0 || m.avatar > 8))
      invalid()
  for (const p of w.projects)
    if (
      (p.transactions !== undefined && !validTransactions(p.transactions)) ||
      (p.budget !== undefined && !!budgetError(p.budget)) ||
      !phases.includes(p.phase) ||
      !date(p.due) ||
      typeof p.pinned !== 'boolean' ||
      !Array.isArray(p.crew) ||
      !p.crew.every((id) => typeof id === 'string') ||
      ![0, 1, 2, 3].includes(p.cover)
    )
      invalid()
  for (const t of w.tasks)
    if (
      !projects.has(t.projectId) ||
      !date(t.due) ||
      !statuses.includes(t.status) ||
      !priorities.includes(t.priority) ||
      !Array.isArray(t.comments) ||
      !t.comments.every((c) => strings(c, ['personId', 'at', 'text']))
    )
      invalid()
  for (const l of w.logs)
    if (!projects.has(l.projectId) || !date(l.date) || !Number.isInteger(l.workers)) invalid()
  for (const c of w.activity) if (!strings(c, ['at', 'action', 'detail', 'personId'])) invalid()
  if (
    w.history !== undefined &&
    (!w.history ||
      typeof w.history !== 'object' ||
      Object.entries(w.history).some(
        ([k, v]) => !date(k) || !Array.isArray(v) || v.length !== 4 || !v.every(Number.isFinite),
      ))
  )
    invalid()
  return w
}
export function backup(data: Workspace) {
  return JSON.stringify({ format: 'fieldwork-v1', workspace: data })
}
export function restore(json: string): Workspace {
  const copy = JSON.parse(json)
  if (copy?.format !== 'fieldwork-v1') throw Error('Choose a Fieldwork backup file.')
  return validate(copy.workspace)
}
