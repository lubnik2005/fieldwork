import { useState } from 'react'
import {
  CalendarBlank,
  Check,
  FunnelSimple,
  Kanban,
  ListBullets,
  Plus,
  UploadSimple,
  DownloadSimple,
  ArrowRight,
} from '@phosphor-icons/react'
import { useApp } from './context'
import { type Task, type Project, isLate, today, statuses, dateLabel, priorities } from './model'
import { Avatar, Dot, Empty, Menu, More, Priority, Status } from './ui'
import { exportTasks } from './csv'

export function download(csv: string, json = false) {
  const href = URL.createObjectURL(
    new Blob([csv], { type: json ? 'application/json' : 'text/csv;charset=utf-8;' }),
  )
  const a = document.createElement('a')
  a.href = href
  a.download = json ? 'Fieldwork backup ' + today() + '.json' : 'Fieldwork tasks ' + today() + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}
const byDate = (a: Task, b: Task) => (a.due || 'z').localeCompare(b.due || 'z')
const options = ['All tasks', 'Open tasks', 'My tasks', 'Due today', 'Overdue', ...statuses]
function filterBy(t: Task, filter: string, me: string) {
  switch (filter) {
    case 'All tasks':
      return true
    case 'Upcoming':
      return t.status !== 'Done' && t.due >= today()
    case 'Open tasks':
      return t.status !== 'Done'
    case 'My tasks':
      return t.personId === me && t.status !== 'Done'
    case 'Due today':
      return t.due === today() && t.status !== 'Done'
    case 'Overdue':
      return isLate(t)
    default:
      return t.status === filter
  }
}
function TaskRow({ t }: { t: Task }) {
  const { open, data, changeTask } = useApp(),
    p = data.projects.find((p) => p.id === t.projectId),
    m = data.people.find((m) => m.id === t.personId)
  const done = t.status === 'Done'
  const edit = () => open({ type: 'task', item: t })
  return (
    <div className={'task-row' + (done ? ' complete' : '')} onClick={edit}>
      <div className="task-title">
        <button
          className="check"
          title={done ? 'Reopen' : 'Mark done'}
          aria-label={(done ? 'Reopen ' : 'Complete ') + t.title}
          onClick={(e) => {
            e.stopPropagation()
            changeTask({ ...t, status: done ? 'To do' : 'Done' })
          }}
        >
          {done && <Check weight="bold" size={12} />}
        </button>
        <button className="clip" title={t.title}>
          {t.title}
        </button>
      </div>
      <div className="task-project">
        {p && <Dot color={p.color} />}
        <span className="clip">{p?.name}</span>
      </div>
      <div className="assignee">
        <Avatar person={m} size={25} />
        <span className="clip">{m?.name || 'Unassigned'}</span>
      </div>
      <div className={isLate(t) ? 'late due' : 'due'} title={dateLabel(t.due)}>
        <CalendarBlank size={15} />
        {dateLabel(t.due, true)}
      </div>
      <Priority value={t.priority} />
      <Menu name={'Status of ' + t.title} styleClass="status-btn" label={<Status value={t.status} />}>
        {statuses.map((s) => (
          <button key={s} onClick={() => changeTask({ ...t, status: s })}>
            <Status value={s} />
          </button>
        ))}
      </Menu>
      <Menu label={<More />} name={'Options for ' + t.title}>
        <button onClick={edit}>Edit task</button>
        <button
          onClick={() =>
            open({
              type: 'task',
              item: { ...t, id: '', title: t.title + ' (copy)', comments: [], status: 'To do' },
            })
          }
        >
          Duplicate task
        </button>
        <button onClick={() => changeTask({ ...t, status: done ? 'To do' : 'Done' })}>
          {done ? 'Reopen' : 'Mark done'}
        </button>
      </Menu>
    </div>
  )
}
function TaskList({ tasks }: { tasks: Task[] }) {
  const [sort, setSort] = useState<{ field: string; desc: boolean }>({ field: '', desc: false })
  const { data } = useApp()
  if (!tasks.length) return <Empty>No tasks match this view.</Empty>
  const value = (t: Task) => {
    switch (sort.field) {
      case 'Project':
        return data.projects.find((p) => p.id === t.projectId)?.name || ''
      case 'Assignee':
        return data.people.find((m) => m.id === t.personId)?.name || ''
      case 'Due date':
        return t.due || 'z'
      case 'Priority':
        return String(priorities.indexOf(t.priority))
      case 'Status':
        return t.status
      default:
        return t.title
    }
  }
  const sorted = sort.field
    ? [...tasks].sort((a, b) => value(a).localeCompare(value(b)) * (sort.desc ? -1 : 1))
    : tasks
  return (
    <div className="card task-list">
      <div className="task-row table-head">
        {['Task name', 'Project', 'Assignee', 'Due date', 'Priority', 'Status'].map((field) => (
          <button
            key={field}
            onClick={() => setSort({ field, desc: sort.field === field && !sort.desc })}
          >
            {field}
            {sort.field === field && (sort.desc ? ' ↓' : ' ↑')}
          </button>
        ))}
      </div>
      {sorted.map((t) => (
        <TaskRow key={t.id} t={t} />
      ))}
    </div>
  )
}
export function Upcoming() {
  const { data, go, me } = useApp()
  const [filter, setFilter] = useState('Upcoming')
  const tasks = data.tasks
    .filter((t) => filterBy(t, filter, me.id))
    .sort(byDate)
    .slice(0, 6)
  return (
    <section>
      <div className="section-head">
        <h2>{filter === 'Upcoming' ? 'Upcoming tasks' : filter}</h2>
        <div className="group">
          <Menu
            name="Filter tasks"
            styleClass={'filter-btn' + (filter !== 'Upcoming' ? ' filtered' : '')}
            label={
              <>
                <FunnelSimple size={16} />
                Filter
              </>
            }
          >
            {['Upcoming', 'Due today', 'My tasks', 'Overdue', 'Open tasks'].map((f) => (
              <button key={f} onClick={() => setFilter(f)}>
                {f}
                {filter === f && <Check className="push" />}
              </button>
            ))}
          </Menu>
          <button
            className="link"
            onClick={() => go('Tasks', filter === 'Upcoming' ? 'Open tasks' : filter)}
          >
            View all <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <TaskList tasks={tasks} />
    </section>
  )
}
export function Tasks({ filter, project }: { filter?: string; project?: Project }) {
  const { data, me, open, changeTask } = useApp()
  const [view, setView] = useState('list'),
    [f, setF] = useState(filter || 'All tasks'),
    [pid, setPid] = useState(project?.id || ''),
    [mid, setMid] = useState(''),
    [pri, setPri] = useState('')
  const [target, setTarget] = useState('')
  const tasks = data.tasks
    .filter(
      (t) =>
        (!pid || pid === t.projectId) &&
        (!mid || t.personId === mid) &&
        (!pri || t.priority === pri) &&
        filterBy(t, f, me.id),
    )
    .sort((a, b) => Number(a.status === 'Done') - Number(b.status === 'Done') || byDate(a, b))
  return (
    <section>
      <div className="toolbar">
        <div className="switch">
          <button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')}>
            <ListBullets />
            List
          </button>
          <button className={view === 'board' ? 'selected' : ''} onClick={() => setView('board')}>
            <Kanban />
            Board
          </button>
        </div>
        <select aria-label="Task filter" value={f} onChange={(e) => setF(e.target.value)}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {!project && (
          <select aria-label="Project filter" value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">All projects</option>
            {data.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Assignee filter" value={mid} onChange={(e) => setMid(e.target.value)}>
          <option value="">All assignees</option>
          {data.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label="Priority filter" value={pri} onChange={(e) => setPri(e.target.value)}>
          <option value="">All priorities</option>
          {priorities.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <div className="push">
          <Menu name="Task tools" label={<More />} styleClass="btn">
            <button onClick={() => open({ type: 'import' })}>
              <UploadSimple />
              Import CSV
            </button>
            <button onClick={() => download(exportTasks({ ...data, tasks }))}>
              <DownloadSimple />
              Export this view
            </button>
            <button
              onClick={() => {
                setF('All tasks')
                setMid('')
                setPri('')
                setPid(project?.id || '')
              }}
            >
              Reset filters
            </button>
          </Menu>
        </div>
      </div>
      {view === 'list' ? (
        <TaskList tasks={tasks} />
      ) : (
        <div className="board">
          {statuses.map((s) => {
            const items = tasks.filter((t) => t.status === s)
            return (
              <div
                key={s}
                className={'column' + (s === target ? ' dropping' : '')}
                onDragOver={(e) => {
                  e.preventDefault()
                  setTarget(s)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setTarget('')
                  const t = tasks.find((t) => t.id === e.dataTransfer.getData('text/plain'))
                  if (t && t.status !== s) changeTask({ ...t, status: s })
                }}
              >
                <div className="row">
                  <Status value={s} />
                  <small>{items.length}</small>
                  <button
                    aria-label={'Add ' + s + ' task'}
                    className="icon-btn push"
                    onClick={() => open({ type: 'task', projectId: pid, status: s })}
                  >
                    <Plus />
                  </button>
                </div>
                {items.map((t) => {
                  const p = data.projects.find((p) => p.id === t.projectId)
                  return (
                    <button
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                      onDragEnd={() => setTarget('')}
                      onClick={() => open({ type: 'task', item: t })}
                      className="card board-task"
                    >
                      <small>
                        {p && <Dot color={p.color} />}
                        {p?.name}
                      </small>
                      <strong>{t.title}</strong>
                      <div className="row">
                        <Priority value={t.priority} />
                        <small className={isLate(t) ? 'late' : ''}>{dateLabel(t.due, true)}</small>
                        <Avatar person={data.people.find((m) => m.id === t.personId)} size={24} />
                      </div>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
