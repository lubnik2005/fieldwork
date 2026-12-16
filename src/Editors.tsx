import { useBudgetDraft, BudgetFields } from './Budget'
import { imageUrl } from './images'
import { useRef, useState, type ReactNode } from 'react'
import { Check } from '@phosphor-icons/react'
import { type Panel, useApp } from './context'
import {
  type Task,
  type Project,
  type Person,
  type Log,
  today,
  uid,
  phases,
  statuses,
  priorities,
  trades,
  colors,
} from './model'
import { Actions, Modal, Avatar } from './ui'

export function Form({
  children,
  submit,
}: {
  children: ReactNode
  submit: (value: (name: string) => string, form: FormData) => void
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        submit((name) => String(form.get(name) || '').trim(), form)
      }}
    >
      {children}
    </form>
  )
}
export function Field({
  label,
  name,
  value,
  type = 'text',
  required = false,
  placeholder,
  list,
}: {
  label: string
  name: string
  value?: string | number
  type?: string
  required?: boolean
  placeholder?: string
  list?: string
}) {
  return (
    <label>
      {label}
      <input
        autoComplete="off"
        name={name}
        type={type}
        min={type === 'number' ? 0 : type === 'date' ? '1900-01-01' : undefined}
        max={type === 'date' ? '9999-12-31' : undefined}
        list={list}
        maxLength={160}
        pattern={type === 'text' ? '.*\\S.*' : undefined}
        required={required}
        defaultValue={value}
        placeholder={placeholder}
      />
    </label>
  )
}
function Notes({
  label,
  value,
  name = 'notes',
  required = false,
}: {
  label: string
  value?: string
  name?: string
  required?: boolean
}) {
  return (
    <label>
      {label}
      <textarea
        name={name}
        maxLength={16000}
        required={required}
        defaultValue={value}
        rows={3}
        onChange={(e) =>
          e.target.setCustomValidity(
            required && !e.target.value.trim() ? 'Describe the work performed.' : '',
          )
        }
      />
    </label>
  )
}
function ProjectSelector({ id }: { id?: string }) {
  const { data } = useApp()
  return (
    <label>
      Project
      <select
        name="projectId"
        defaultValue={id || data.projects.find((p) => p.phase !== 'Completed')?.id}
        required
      >
        {data.projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  )
}
function upsert<T extends { id: string }>(items: T[], next: T) {
  return items.some((i) => i.id === next.id)
    ? items.map((i) => (i.id === next.id ? next : i))
    : [next, ...items]
}
function useSubmit() {
  const { close, save } = useApp()
  return async (...args: Parameters<typeof save>) => {
    if (await save(...args)) close()
  }
}
export function TaskEditor({ panel }: { panel: Extract<Panel, { type: 'task' }> }) {
  const { data, me } = useApp(),
    submit = useSubmit()
  const t = panel.item
  function save(get: (name: string) => string) {
    const comment = get('comment')
    const item: Task = {
      id: t?.id || uid(),
      title: get('title'),
      projectId: get('projectId'),
      personId: get('personId'),
      due: get('due'),
      status: get('status') as Task['status'],
      priority: get('priority') as Task['priority'],
      trade: get('trade'),
      notes: get('notes'),
      comments: [
        ...(t?.comments || []),
        ...(comment ? [{ text: comment, personId: me.id, at: new Date().toISOString() }] : []),
      ],
    }
    submit(
      { ...data, tasks: upsert(data.tasks, item) },
      {
        action: t?.id ? (comment ? 'commented on' : 'updated') : 'created',
        detail: item.title,
        taskId: item.id,
      },
      t?.id ? 'Task updated' : 'Task created',
    )
  }
  return (
    <Modal title={t?.id ? 'Edit task' : 'New task'}>
      <Form submit={save}>
        <Field
          label="Task name"
          name="title"
          value={t?.title}
          required
          placeholder="e.g. Inspect foundation forms"
        />
        <div className="fields">
          <ProjectSelector id={t?.projectId || panel.projectId} />
          <label>
            Assignee
            <select name="personId" defaultValue={t?.personId || ''}>
              <option value="">Unassigned</option>
              {data.people.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={t?.status || panel.status}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue={t?.priority || 'Medium'}>
              {priorities.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <Field type="date" name="due" label="Due date" value={t?.due ?? panel.due ?? today()} />
          <Field
            name="trade"
            label="Trade"
            value={t?.trade}
            placeholder="Select or type a trade"
            list="trades"
          />
          <datalist id="trades">
            {trades.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </datalist>
        </div>
        <Notes label="Description" value={t?.notes} />
        {!!t?.id && (
          <>
            {t.comments.map((c, i) => {
              const p = data.people.find((x) => x.id === c.personId)
              return (
                <div className="comment" key={i}>
                  <small>
                    <Avatar person={p} size={24} />
                    {p?.name || 'Former member'} · {new Date(c.at).toLocaleString()}
                  </small>
                  <p>{c.text}</p>
                </div>
              )
            })}
            <Field name="comment" label="Add a comment" placeholder="Share a job site update…" />
          </>
        )}
        <Actions
          text={t?.id ? 'Save changes' : 'Create task'}
          onDelete={
            t?.id
              ? () =>
                  submit(
                    { ...data, tasks: data.tasks.filter((x) => x.id !== t.id) },
                    { action: 'deleted a task', detail: t.title },
                    'Task deleted',
                  )
              : undefined
          }
        />
      </Form>
    </Modal>
  )
}
export function ProjectEditor({ item: p }: { item?: Project }) {
  const { data } = useApp(),
    submit = useSubmit()
  const [cover, setCover] = useState(p?.cover ?? data.projects.length % 4),
    [color, setColor] = useState(p?.color || colors[data.projects.length % colors.length])
  const draft = useBudgetDraft(p?.budget)
  const budgetSection = useRef<HTMLDetailsElement>(null)
  const [phase, setPhase] = useState(p?.phase || 'On track')
  function save(get: (name: string) => string, f: FormData) {
    if (!draft.check(true)) {
      const section = budgetSection.current!
      section.open = true
      section.scrollIntoView({ block: 'center' })
      return
    }
    const item: Project = {
      transactions: p?.transactions,
      budget: draft.empty ? undefined : draft.budget,
      id: p?.id || uid(),
      name: get('name'),
      location: get('location'),
      due: get('due'),
      phase,
      color,
      cover,
      notes: get('notes'),
      crew: f.getAll('crew').map(String),
      pinned: f.has('pinned'),
    }
    submit(
      { ...data, projects: upsert(data.projects, item) },
      { action: p ? 'updated' : 'created', detail: item.name, projectId: item.id },
      p ? 'Project updated' : 'Project created',
    )
  }
  async function remove() {
    if (!p) return
    await submit(
      {
        ...data,
        projects: data.projects.filter((x) => x.id !== p.id),
        tasks: data.tasks.filter((x) => x.projectId !== p.id),
        logs: data.logs.filter((x) => x.projectId !== p.id),
      },
      { action: 'deleted a project', detail: p.name },
      'Project deleted',
    )
  }
  return (
    <Modal title={p ? 'Edit project' : 'New project'}>
      <Form submit={save}>
        <div className="covers">
          {[0, 1, 2, 3].map((i) => (
            <button
              key={i}
              type="button"
              className={i === cover ? 'picked' : ''}
              onClick={() => setCover(i)}
              aria-label={'Cover ' + (i + 1)}
            >
              <img data-photo={i} src={imageUrl('site-' + i + '.webp')} alt="" />
              {i === cover && <Check weight="bold" />}
            </button>
          ))}
        </div>
        <Field label="Project name" name="name" value={p?.name} required />
        <Field label="Site address or location" name="location" value={p?.location} />
        <div className="fields">
          <Field type="date" name="due" label="Target date" value={p?.due} />
          <label>
            Project status
            <select value={phase} onChange={(e) => setPhase(e.target.value as Project['phase'])}>
              {phases.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {phase === 'Completed' && (
          <small>Completed projects show 100% progress. Task statuses stay unchanged.</small>
        )}
        <div className="group colors">
          {colors.map((c, i) => (
            <button
              type="button"
              key={c}
              aria-label={'Color ' + (i + 1)}
              style={{ backgroundColor: c }}
              onClick={() => setColor(c)}
            >
              {c === color && <Check weight="bold" />}
            </button>
          ))}
          <label className="inline push">
            <input type="checkbox" name="pinned" defaultChecked={p?.pinned ?? true} />
            Pin project
          </label>
        </div>
        <details>
          <summary>Project crew</summary>
          <small>Task assignees are included automatically.</small>
          <div className="fields">
            {data.people.map((m) => (
              <label className="inline" key={m.id}>
                <input
                  type="checkbox"
                  name="crew"
                  value={m.id}
                  defaultChecked={p?.crew.includes(m.id)}
                />
                {m.name}
              </label>
            ))}
          </div>
        </details>
        <details className="budget-details" ref={budgetSection}>
          <summary>Project budget{p?.budget ? '' : ' (optional)'}</summary>
          <BudgetFields draft={draft} />
        </details>
        <Notes label="Project notes" value={p?.notes} />
        <Actions
          text={p ? 'Save changes' : 'Create project'}
          onDelete={p ? remove : undefined}
          confirmText="Also deletes this project’s budget, transactions, tasks and logs."
        />
      </Form>
    </Modal>
  )
}
export function PersonEditor({ item: p }: { item?: Person }) {
  const { data, me } = useApp(),
    submit = useSubmit()
  function save(get: (name: string) => string) {
    const item: Person = {
      ...p,
      id: p?.id || uid(),
      name: get('name'),
      role: get('role'),
      email: get('email'),
      phone: get('phone'),
    }
    submit(
      { ...data, people: upsert(data.people, item) },
      { action: p ? 'updated a profile' : 'added a team member', detail: item.name },
      p ? 'Profile updated' : 'Team member added',
    )
  }
  return (
    <Modal title={p ? 'Edit team member' : 'Add team member'}>
      <Form submit={save}>
        <Field label="Full name" name="name" value={p?.name} required />
        <Field
          label="Role or trade"
          name="role"
          value={p?.role}
          placeholder="e.g. Site superintendent"
        />
        <Field type="email" label="Email" name="email" value={p?.email} />
        <Field type="tel" label="Phone number" name="phone" value={p?.phone} />
        <small>Profiles identify assignees. To share workspace access, use Invite team.</small>
        <Actions
          text={p ? 'Save changes' : 'Add member'}
          confirmText="Tasks will be unassigned. Access links remain valid."
          onDelete={
            p && me.id !== p.id
              ? () =>
                  submit(
                    {
                      ...data,
                      people: data.people.filter((m) => m.id !== p.id),
                      projects: data.projects.map((x) => ({
                        ...x,
                        crew: x.crew.filter((id) => id !== p.id),
                      })),
                      tasks: data.tasks.map((t) => (t.personId === p.id ? { ...t, personId: '' } : t)),
                    },
                    { action: 'removed a team member', detail: p.name },
                    'Member removed',
                  )
              : undefined
          }
        />
      </Form>
    </Modal>
  )
}
export function LogEditor({ item: l, projectId }: { item?: Log; projectId?: string }) {
  const { data, me } = useApp(),
    submit = useSubmit()
  function save(get: (name: string) => string) {
    const item: Log = {
      id: l?.id || uid(),
      personId: l?.personId || me.id,
      projectId: get('projectId'),
      date: get('date'),
      weather: get('weather'),
      workers: Number(get('workers')),
      work: get('work'),
      issues: get('issues'),
    }
    submit(
      { ...data, logs: upsert(data.logs, item) },
      {
        action: l ? 'updated a daily log' : 'added a daily log',
        detail: data.projects.find((p) => p.id === item.projectId)!.name,
        projectId: item.projectId,
      },
      'Daily log saved',
    )
  }
  return (
    <Modal title={l ? 'Edit daily log' : 'New daily log'}>
      <Form submit={save}>
        <ProjectSelector id={l?.projectId || projectId} />
        <div className="fields">
          <Field name="date" label="Date" type="date" value={l?.date || today()} required />
          <Field name="workers" type="number" value={l?.workers} label="Workers on site" required />
        </div>
        <Field
          label="Weather"
          name="weather"
          value={l?.weather}
          placeholder="e.g. Clear, 68°F"
          required
        />
        <Notes name="work" label="Work performed" value={l?.work} required />
        <Notes name="issues" value={l?.issues} label="Delays, issues and follow-up" />
        <Actions
          text="Save log"
          onDelete={
            l
              ? () =>
                  submit(
                    { ...data, logs: data.logs.filter((x) => x.id !== l.id) },
                    { action: 'deleted a daily log', detail: l.date },
                    'Log deleted',
                  )
              : undefined
          }
        />
      </Form>
    </Modal>
  )
}
