import { Transactions } from './Transactions'
import { BudgetView } from './Budget'
import { imageUrl } from './images'
import { useState } from 'react'
import {
  ArrowRight,
  Buildings,
  CalendarBlank,
  CheckCircle,
  ListChecks,
  MapPin,
  PencilSimple,
  PushPin,
  Plus,
  FolderSimple,
  WarningCircle,
  ArrowLeft,
  Notebook,
} from '@phosphor-icons/react'
import { useApp } from './context'
import { dateLabel, progress, today, phases, type Project } from './model'
import { counts } from './store'
import { Tasks, Upcoming } from './Tasks'
import { Crew, Dot, Empty, Menu, More, Status, TaskButton, Avatar } from './ui'

function Trend({ values, id }: { values: number[]; id: number }) {
  if (values.length < 2) return null
  const low = Math.min(...values),
    range = Math.max(1, Math.max(...values) - low)
  const dx = 98 / (values.length - 1)
  const points = values.map((v, i) => [1 + dx * i, 32 - ((v - low) * 26) / range])
  const d = points
    .map(([x, y], i) =>
      i
        ? 'C' +
          (x - dx * 0.38) +
          ',' +
          points[i - 1][1] +
          ' ' +
          (x - dx * 0.62) +
          ',' +
          y +
          ' ' +
          x +
          ',' +
          y
        : 'M' + x + ',' + y,
    )
    .join(' ')
  return (
    <svg className="trend" viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={'grad' + id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".19" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={d + ' L99,42 H1Z'} fill={'url(#grad' + id + ')'} />
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.9"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
function Metrics() {
  const { data, go } = useApp()
  const n = counts(data)
  const history = Object.entries({ ...data.history, [today()]: n })
    .sort()
    .slice(-14)
  return (
    <div className="metrics">
      {[Buildings, ListChecks, WarningCircle, CheckCircle].map((Icon, i) => {
        const label = ['Active projects', 'Open tasks', 'Overdue', 'Completed'][i]
        return (
          <button
            key={label}
            className={'card metric m' + i}
            onClick={() => (i === 0 ? go('Projects', 'Active') : go('Tasks', i === 3 ? 'Done' : label))}
            title={history.map(([date, c]) => dateLabel(date) + ': ' + c[i]).join('\n')}
          >
            <div>
              <span>
                <Icon size={19} weight="duotone" />
              </span>
              {label}
            </div>
            <strong>{n[i]}</strong>
            <Trend id={i} values={history.map(([, v]) => v[i])} />
          </button>
        )
      })}
    </div>
  )
}
function ProjectCard({ p }: { p: Project }) {
  const { data, go, open, save } = useApp(),
    pct = progress(data, p)
  const show = () => go('Projects', '', p.id)
  return (
    <article className="card project" onClick={show}>
      <div className="photo">
        <img data-photo={p.cover} src={imageUrl('site-' + p.cover + '.webp')} alt="" />
        <Status value={p.phase} />
      </div>
      <div className="project-body">
        <div className="row">
          <button className="project-link clip" title={p.name}>
            {p.name}
          </button>
          <Menu label={<More />} name={'Options for ' + p.name}>
            <button onClick={() => open({ type: 'project', item: p })}>
              <PencilSimple />
              Edit project
            </button>
            <button onClick={() => open({ type: 'task', projectId: p.id })}>
              <Plus />
              New task
            </button>
            <button
              onClick={() =>
                save(
                  {
                    ...data,
                    projects: data.projects.map((x) =>
                      x.id === p.id ? { ...x, pinned: !x.pinned } : x,
                    ),
                  },
                  { projectId: p.id, detail: p.name, action: p.pinned ? 'unpinned' : 'pinned' },
                  p.pinned ? 'Project unpinned' : 'Project pinned',
                )
              }
            >
              <PushPin />
              {p.pinned ? 'Unpin' : 'Pin to sidebar'}
            </button>
          </Menu>
        </div>
        <small>
          <MapPin size={14} />
          <span className="clip">{p.location || 'No location'}</span>
        </small>
        <div className="progress">
          <div>
            <i style={{ width: pct + '%' }} />
          </div>
          {pct}%
        </div>
        <div className="row">
          <Crew p={p} />
          <small>
            <CalendarBlank size={15} />
            {dateLabel(p.due)}
          </small>
        </div>
      </div>
    </article>
  )
}
function ProjectGrid({ projects }: { projects: Project[] }) {
  const { open } = useApp()
  return projects.length ? (
    <div className="projects">
      {projects.map((p) => (
        <ProjectCard key={p.id} p={p} />
      ))}
    </div>
  ) : (
    <Empty>
      <FolderSimple size={30} />
      No projects in this view.
      <button className="btn" onClick={() => open({ type: 'project' })}>
        <Plus />
        New project
      </button>
    </Empty>
  )
}
export function Dashboard() {
  const { data, go } = useApp()
  const projects = data.projects.filter((p) => p.phase !== 'Completed').slice(0, 3)
  return (
    <>
      <Metrics />
      <section>
        <div className="section-head">
          <h2>Active projects</h2>
          <button className="link" onClick={() => go('Projects')}>
            View all <ArrowRight size={15} />
          </button>
        </div>
        <ProjectGrid projects={projects} />
      </section>
      <Upcoming />
    </>
  )
}
export function Projects({ filter }: { filter?: string }) {
  const { data } = useApp()
  const [phase, set] = useState(filter || 'All projects')
  return (
    <section>
      <div className="toolbar">
        <select aria-label="Project status" value={phase} onChange={(e) => set(e.target.value)}>
          {['All projects', 'Active', ...phases].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <ProjectGrid
        projects={data.projects.filter(
          (p) =>
            phase === 'All projects' ||
            (phase === 'Active' ? p.phase !== 'Completed' : p.phase === phase),
        )}
      />
    </section>
  )
}
export function ProjectPage({ p }: { p: Project }) {
  const { go, open, data } = useApp()
  const [tab, set] = useState('Tasks')
  return (
    <>
      <button className="link" onClick={() => go('Projects')}>
        <ArrowLeft />
        All projects
      </button>
      <div className="page-head">
        <h1>{p.name}</h1>
        <div className="group">
          <button className="btn" onClick={() => open({ type: 'project', item: p })}>
            <PencilSimple />
            Edit project
          </button>
          <TaskButton projectId={p.id} />
        </div>
      </div>
      <div className="card project-summary">
        <img data-photo={p.cover} src={imageUrl('site-' + p.cover + '.webp')} alt="" />
        <div>
          <div className="group">
            <Status value={p.phase} />
            <small>
              <MapPin />
              {p.location || 'No location'}
            </small>
            <small>
              <CalendarBlank />
              {dateLabel(p.due)}
            </small>
            <Crew p={p} />
          </div>
          <p>{p.notes}</p>
          <div className="progress">
            <div>
              <i style={{ width: progress(data, p) + '%' }} />
            </div>
            {progress(data, p)}%
          </div>
        </div>
      </div>
      <div className="section-head project-tabs">
        <div className="switch">
          {['Tasks', 'Daily logs', 'Budget', 'Transactions'].map((t) => (
            <button
              key={t}
              aria-pressed={t === tab}
              className={t === tab ? 'selected' : ''}
              onClick={() => set(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {tab !== 'Budget' && tab !== 'Transactions' && (
          <button className="btn" onClick={() => open({ type: 'log', projectId: p.id })}>
            <Notebook />
            New daily log
          </button>
        )}
      </div>
      {tab === 'Transactions' ? (
        <Transactions project={p} />
      ) : tab === 'Budget' ? (
        <BudgetView project={p} />
      ) : tab === 'Tasks' ? (
        <Tasks project={p} />
      ) : (
        <Logs projectId={p.id} />
      )}
    </>
  )
}
export function Logs({ projectId }: { projectId?: string }) {
  const { data, open } = useApp()
  const [pid, set] = useState(projectId || '')
  const logs = data.logs
    .filter((l) => !pid || pid === l.projectId)
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      {!projectId && (
        <div className="toolbar">
          <select value={pid} aria-label="Project" onChange={(e) => set(e.target.value)}>
            <option value="">All projects</option>
            {data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!logs.length && <Empty>No logs recorded yet.</Empty>}
      <div className="log-list">
        {logs.map((l) => {
          const p = data.projects.find((p) => p.id === l.projectId),
            m = data.people.find((m) => m.id === l.personId)
          return (
            <button key={l.id} className="card log" onClick={() => open({ type: 'log', item: l })}>
              <div className="row">
                <h3>
                  {p && <Dot color={p.color} />}
                  {p?.name}
                </h3>
                <small>{dateLabel(l.date)}</small>
              </div>
              <small>
                {l.weather} · {l.workers} on site
              </small>
              <p>{l.work}</p>
              {l.issues && <p className="late">Issues · {l.issues}</p>}
              <small>
                <Avatar person={m} size={23} />
                {m?.name || 'Former member'}
              </small>
            </button>
          )
        })}
      </div>
    </>
  )
}
export function Team() {
  const { data, open } = useApp()
  return (
    <div className="projects">
      {data.people.map((m) => (
        <button key={m.id} className="card person" onClick={() => open({ type: 'person', item: m })}>
          <Avatar person={m} size={50} />
          <div>
            <h3>{m.name}</h3>
            <small>{m.role}</small>
            <small>
              {data.tasks.filter((t) => t.personId === m.id && t.status !== 'Done').length} open tasks
            </small>
          </div>
          <PencilSimple className="push" />
        </button>
      ))}
    </div>
  )
}
