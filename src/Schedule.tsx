import { useRef, useState, type CSSProperties } from 'react'
import { CaretLeft, CaretRight, CheckCircle, Flag, Plus } from '@phosphor-icons/react'
import { fromDate, toDate, today, type Project, type Task, type Workspace } from './model'
import './Schedule.css'

type Props = {
  data: Workspace
  openTask: (task: Task) => void
  openProject: (project: Project) => void
  newTask: (date: string, projectId?: string) => void
  reschedule: (task: Task, date: string) => void
}

type Entry = { project: Project; task?: Task }
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' })

function monthGrid(month: Date) {
  const year = month.getFullYear()
  const index = month.getMonth()
  const offset = new Date(year, index, 1).getDay()
  const last = new Date(year, index + 1, 0).getDate()
  const weeks = Math.ceil((offset + last) / 7)
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(year, index, 1 + i - offset))
}

export default function Schedule({ data, openTask, openProject, newTask, reschedule }: Props) {
  const now = today()
  const [month, setMonth] = useState(() => toDate(now))
  const [filter, setFilter] = useState('')
  const [completed, setCompleted] = useState(false)
  const [expanded, setExpanded] = useState('')
  const [dropDate, setDropDate] = useState('')
  const dragged = useRef('')
  const currentDay = useRef<HTMLDivElement>(null)
  const projectId = data.projects.some((p) => p.id === filter) ? filter : ''
  const projects = new Map(data.projects.map((p) => [p.id, p]))
  const byDate = new Map<string, Entry[]>()

  function addEntry(date: string, event: Entry) {
    if (!date || (projectId && projectId !== event.project.id)) return
    if (!byDate.has(date)) byDate.set(date, [])
    byDate.get(date)!.push(event)
  }
  for (const project of data.projects) addEntry(project.due, { project })
  for (const task of data.tasks) {
    if (!completed && task.status === 'Done') continue
    const project = projects.get(task.projectId)
    if (project) addEntry(task.due, { project, task })
  }

  const days = monthGrid(month)
  const inMonth = (day: Date) => day.getMonth() === month.getMonth()
  const empty = !days.some((day) => inMonth(day) && byDate.has(fromDate(day)))

  function changeMonth(delta: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1))
    setExpanded('')
  }
  function endDrag() {
    dragged.current = ''
    setDropDate('')
  }

  return (
    <section className="schedule" aria-label="Monthly schedule">
      <div className="schedule-toolbar">
        <h2 aria-live="polite">{monthFormat.format(month)}</h2>
        <div className="schedule-nav">
          <button className="icon-btn" aria-label="Previous month" onClick={() => changeMonth(-1)}>
            <CaretLeft size={16} weight="bold" />
          </button>
          <button className="icon-btn" aria-label="Next month" onClick={() => changeMonth(1)}>
            <CaretRight size={16} weight="bold" />
          </button>
          <button
            className="btn"
            onClick={() => {
              setMonth(toDate(now))
              requestAnimationFrame(() => currentDay.current?.scrollIntoView({ block: 'nearest' }))
            }}
          >
            Today
          </button>
        </div>
        <label className="schedule-check">
          <input type="checkbox" checked={completed} onChange={(e) => setCompleted(e.target.checked)} />
          Show completed
        </label>
        <select
          aria-label="Filter schedule by project"
          value={projectId}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="">All projects</option>
          {data.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="schedule-calendar">
        {weekdays.map((name) => (
          <div className="schedule-weekday" key={name}>
            {name}
          </div>
        ))}
        {days.map((day) => {
          const date = fromDate(day)
          const dateLabel = dayFormat.format(day)
          const items = byDate.get(date) ?? []
          const isToday = date === now
          const isExpanded = date === expanded
          return (
            <div
              key={date}
              ref={isToday ? currentDay : null}
              className={[
                'schedule-day',
                !inMonth(day) && 'outside',
                isToday && 'current',
                items.length === 0 && 'vacant',
                dropDate === date && 'drop',
              ]
                .filter(Boolean)
                .join(' ')}
              onDragOver={(event) => {
                if (!dragged.current) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setDropDate(date)
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropDate('')
              }}
              onDrop={(event) => {
                const task = data.tasks.find((t) => t.id === dragged.current)
                if (!task) return
                event.preventDefault()
                endDrag()
                if (date !== task.due) reschedule(task, date)
              }}
            >
              <div className="schedule-date">
                <time dateTime={date} aria-label={dateLabel} aria-current={isToday ? 'date' : undefined}>
                  <span>{day.getDate()}</span>
                  <strong>
                    {weekdays[day.getDay()]}
                    {isToday && ' · Today'}
                  </strong>
                </time>
                <button
                  className="icon-btn"
                  aria-label={`Add task on ${dateLabel}`}
                  title="Add task"
                  onClick={() => newTask(date, projectId || undefined)}
                >
                  <Plus size={15} weight="bold" />
                </button>
              </div>
              {items.slice(0, isExpanded ? undefined : 3).map(({ project, task }) => {
                const done = task?.status === 'Done'
                const label = task
                  ? `${task.title} · ${project.name} · ${task.status}`
                  : `${project.name} · Project deadline`
                return (
                  <button
                    key={task ? task.id : 'project-' + project.id}
                    className={'schedule-event' + (done ? ' complete' : '')}
                    style={{ '--project-color': project.color } as CSSProperties}
                    title={label}
                    aria-label={label}
                    onClick={() => (task ? openTask(task) : openProject(project))}
                    draggable={Boolean(task)}
                    onDragStart={(event) => {
                      if (!task) return
                      dragged.current = task.id
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', task.title)
                    }}
                    onDragEnd={endDrag}
                  >
                    {!task ? (
                      <Flag weight="fill" size={14} />
                    ) : done ? (
                      <CheckCircle weight="fill" size={14} />
                    ) : (
                      <i />
                    )}
                    <span>{task ? task.title : project.name}</span>
                    <small>{task ? project.name : 'Project deadline'}</small>
                  </button>
                )
              })}
              {items.length > 3 && (
                <button
                  className="schedule-more"
                  aria-expanded={isExpanded}
                  onClick={() => setExpanded(isExpanded ? '' : date)}
                >
                  {isExpanded ? 'Show less' : `+${items.length - 3} more`}
                </button>
              )}
            </div>
          )
        })}
        {empty && <p className="schedule-empty">No matching deadlines this month.</p>}
      </div>
      <div className="schedule-key">
        <Flag weight="fill" size={14} /> Project deadline
        <span>Drag a task to change its due date</span>
      </div>
    </section>
  )
}
