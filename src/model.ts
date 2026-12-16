import type { Transaction } from './ledger'
import type { Budget } from './allocations'
export const statuses = ['To do', 'In progress', 'Blocked', 'Done'] as const
export const priorities = ['Urgent', 'High', 'Medium', 'Low'] as const
export const phases = ['On track', 'At risk', 'On hold', 'Completed'] as const
export const colors = ['#4b82ef', '#9870e9', '#1bb392', '#f4a335', '#e6636b', '#0c9fca', '#85924b']
export const trades = [
  'General',
  'Sitework',
  'Concrete',
  'Carpentry',
  'Framing',
  'Roofing',
  'Electrical',
  'Plumbing',
  'HVAC',
  'Insulation',
  'Drywall',
  'Painting',
  'Flooring',
  'Landscaping',
  'Inspection',
]
export type Person = {
  id: string
  name: string
  role: string
  email: string
  phone: string
  avatar?: number
}
export type Project = {
  budget?: Budget
  transactions?: Transaction[]
  id: string
  name: string
  location: string
  color: string
  cover: number
  due: string
  phase: (typeof phases)[number]
  pinned: boolean
  crew: string[]
  notes: string
}
export type Task = {
  id: string
  title: string
  projectId: string
  personId: string
  status: (typeof statuses)[number]
  priority: (typeof priorities)[number]
  due: string
  notes: string
  trade: string
  comments: { text: string; personId: string; at: string }[]
}
export type Log = {
  id: string
  projectId: string
  personId: string
  date: string
  weather: string
  workers: number
  work: string
  issues: string
}
export type Change = {
  at: string
  personId: string
  action: string
  detail: string
  taskId?: string
  projectId?: string
}
export type Workspace = {
  name: string
  projects: Project[]
  people: Person[]
  tasks: Task[]
  logs: Log[]
  history?: Record<string, number[]>
  activity: Change[]
}
export const uid = () => crypto.randomUUID()
export const fromDate = (d: Date) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
export const today = () => fromDate(new Date())
export const toDate = (s: string) => new Date(s + 'T12:00:00')
export function day(n = 0) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return fromDate(d)
}
export const dateLabel = (s: string, relative = false) =>
  s
    ? relative && s === today()
      ? 'Today'
      : relative && s === day(1)
        ? 'Tomorrow'
        : toDate(s).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: relative ? undefined : 'numeric',
          })
    : 'No date'
export const isLate = (t: Task) => Boolean(t.due && t.due < today() && t.status !== 'Done')
export function progress(w: Workspace, p: Project) {
  const tasks = w.tasks.filter((t) => t.projectId === p.id)
  return p.phase === 'Completed'
    ? 100
    : Math.round((tasks.filter((t) => t.status === 'Done').length * 100) / (tasks.length || 1))
}
export function crew(w: Workspace, p: Project) {
  const ids = new Set([...p.crew, ...w.tasks.filter((t) => t.projectId === p.id).map((t) => t.personId)])
  return [...ids].map((id) => w.people.find((m) => m.id === id)).filter((m): m is Person => !!m)
}
export function emptyWorkspace(name: string, person: string): Workspace {
  return {
    name,
    projects: [],
    tasks: [],
    logs: [],
    activity: [],
    people: [{ id: uid(), name: person, role: 'Project Manager', email: '', phone: '' }],
  }
}
