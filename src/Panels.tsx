import { TransactionEditor } from './Transactions'
import { BudgetEditor } from './Budget'
import { backup, restore } from './backup'
import type { Workspace } from './model'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toCanvas } from 'qrcode'
import {
  Buildings,
  ClipboardText,
  DownloadSimple,
  GearSix,
  Link,
  Plus,
  UploadSimple,
  Users,
  FolderSimple,
  MagnifyingGlass,
} from '@phosphor-icons/react'
import { offline, localId } from './store'
import { useApp, type Panel } from './context'
import { emptyWorkspace } from './model'
import { Actions, Avatar, Checkmark, Dot, Empty, Modal } from './ui'
import { TaskEditor, ProjectEditor, PersonEditor, LogEditor, Form, Field } from './Editors'
import { parseImport, exportTasks } from './csv'
import { download } from './Tasks'

function Import() {
  const { data, close, save } = useApp()
  const [pid, setPid] = useState(data.projects[0]?.id),
    [csv, setCsv] = useState(''),
    [error, setError] = useState('')
  const result = useMemo(() => {
    if (!csv) return null
    try {
      return parseImport(csv, data, pid)
    } catch (e) {
      return e as Error
    }
  }, [csv, data, pid])
  return (
    <Modal title="Import tasks">
      <p>
        Choose a ClickUp CSV with a Task Name or Title column. Matching project names route tasks
        automatically. New assignees get team profiles.
      </p>
      <Form
        submit={async () => {
          if (result && !(result instanceof Error) && result.tasks.length) {
            const ok = await save(
              {
                ...data,
                tasks: [...result.tasks, ...data.tasks],
                people: [...data.people, ...result.people],
              },
              { action: 'imported', detail: result.tasks.length + ' tasks' },
              'Tasks imported',
            )
            if (ok) close()
          }
        }}
      >
        <label>
          Default project
          <select value={pid} onChange={(e) => setPid(e.target.value)}>
            {data.projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              setCsv('')
              setError('')
              if (!file) return
              if (file.size > 1048576 || file.size === 0) {
                setError('Choose a nonempty CSV up to 1 MiB.')
                return
              }
              try {
                setCsv(await file.text())
              } catch {
                setError('Could not read file.')
              }
            }}
          />
        </label>
        {error && <p className="late">{error}</p>}
        {result instanceof Error ? (
          <p className="late">{result.message}</p>
        ) : (
          result && (
            <>
              <strong>
                {result.tasks.length} new tasks · {result.people.length} new people
              </strong>
              {!!result.warnings.length && (
                <details>
                  <summary>{result.warnings.length} warnings</summary>
                  {result.warnings.slice(0, 100).map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </details>
              )}
              <small>
                Tasks are appended. Reimporting creates duplicates. Additional assignees are listed in
                the description.
              </small>
              {!!result.tasks.length && <Actions text="Import tasks" />}
            </>
          )
        )}
      </Form>
    </Modal>
  )
}
function Search() {
  const { data, go, open } = useApp()
  const [q, set] = useState('')
  const matches = (...values: string[]) =>
    values.join(' ').toLowerCase().includes(q.trim().toLowerCase())
  const results = [
    ...data.projects
      .filter((p) => matches(p.name, p.location))
      .map((p) => (
        <button key={p.id} onClick={() => go('Projects', '', p.id)}>
          <Dot color={p.color} />
          {p.name}
          <small className="push">Project</small>
        </button>
      )),
    ...data.tasks
      .filter((t) => matches(t.title, t.notes, t.trade))
      .map((t) => (
        <button key={t.id} onClick={() => open({ type: 'task', item: t })}>
          <ClipboardText />
          {t.title}
          <small className="push">Task</small>
        </button>
      )),
    ...data.people
      .filter((m) => matches(m.name, m.role, m.email))
      .map((m) => (
        <button key={m.id} onClick={() => open({ type: 'person', item: m })}>
          <Avatar person={m} />
          {m.name}
          <small className="push">Team</small>
        </button>
      )),
    ...data.logs
      .filter((l) => matches(l.work, l.issues))
      .map((l) => (
        <button key={l.id} onClick={() => open({ type: 'log', item: l })}>
          <ClipboardText />
          <span className="clip">{l.work}</span>
          <small className="push">Log</small>
        </button>
      )),
  ]
  return (
    <Modal title="Search workspace">
      <div className="searchbox">
        <MagnifyingGlass />
        <input
          autoFocus
          placeholder="Search projects, tasks, people…"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') document.querySelector<HTMLButtonElement>('.results button')?.click()
          }}
        />
      </div>
      <div className="options results">
        {results.slice(0, 60)}
        {!results.length && <Empty>No matches found.</Empty>}
      </div>
    </Modal>
  )
}
function WorkspaceCode({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    // Generate the code on this device. The link contains the private workspace key.
    toCanvas(ref.current!, url, { width: 320, margin: 4 }).catch(() => setFailed(true))
  }, [url])
  if (failed) return null
  return (
    <canvas ref={ref} aria-label="Scan to open your workspace" role="img" className="workspace-code" />
  )
}

function Invite() {
  const { isLocal, share, key, data, busy } = useApp()
  const [copied, set] = useState('')
  if (offline)
    return (
      <Modal title="Invite team">
        <p>
          This copy runs locally in your browser. Open the Cloudflare version to create a shared
          workspace and invite your team.
        </p>
      </Modal>
    )
  const url = location.origin + '/#join=' + key
  return (
    <Modal title={isLocal ? 'Sync across devices' : 'Open on another device'}>
      <h3>{data.name}</h3>
      {isLocal ? (
        <>
          <p>
            This workspace is saved in this browser. Create a shared copy in Cloudflare D1 to sync your
            projects, budgets and crew across devices. Your original local copy will stay separate.
          </p>
          <button className="btn primary" disabled={busy} onClick={() => share(data)}>
            <Users />
            Create shared copy
          </button>
        </>
      ) : (
        <>
          <p>
            Scan the code with your phone or open the private link on another device. Choose your profile
            to continue.
          </p>
          <WorkspaceCode url={url} />
          <label>
            Workspace link
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
          </label>
          <small>Save the private link for future access. Changes sync automatically.</small>
          <button
            className="btn primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url)
                set('Copied')
              } catch {
                set('Select and copy the link above')
              }
            }}
          >
            <Link />
            {copied || 'Copy link'}
          </button>
        </>
      )}
      <small>
        Anyone with the link or QR code can view and edit the entire workspace, including transactions
        and budgets. Share it only with trusted people. The link cannot be revoked.
      </small>
    </Modal>
  )
}
function Restore() {
  const { share } = useApp()
  const [copy, set] = useState<Workspace>(),
    [error, fail] = useState('')
  return (
    <Modal title="Restore workspace">
      <p>Open a Fieldwork backup as a new local workspace. Your current workspace will stay intact.</p>
      <Form submit={() => copy && share(copy, true)}>
        <label>
          Backup file
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              set(undefined)
              fail('')
              if (!file) return
              try {
                if (file.size > 1048576) throw Error()
                set(restore(await file.text()))
              } catch {
                fail('Choose a valid Fieldwork backup file up to 1 MiB.')
              }
            }}
          />
        </label>
        {error && <p className="late">{error}</p>}
        {copy && (
          <>
            <h3>{copy.name}</h3>
            <p>
              {copy.projects.length} projects · {copy.tasks.length} tasks · {copy.logs.length} daily logs
            </p>
            <Actions text="Restore copy" />
          </>
        )}
      </Form>
    </Modal>
  )
}
function Pins() {
  const { data, save, close } = useApp()
  const [projects, set] = useState(data.projects)
  return (
    <Modal title="Pinned projects">
      <Form
        submit={async () => {
          if (
            await save(
              { ...data, projects },
              { action: 'updated pinned projects', detail: data.name },
              'Pinned projects updated',
            )
          )
            close()
        }}
      >
        {projects.map((p) => (
          <label className="inline" key={p.id}>
            <input
              type="checkbox"
              checked={p.pinned}
              onChange={() => set(projects.map((x) => (x === p ? { ...x, pinned: !p.pinned } : x)))}
            />
            <Dot color={p.color} />
            {p.name}
          </label>
        ))}
        <Actions />
      </Form>
    </Modal>
  )
}
export default function Panels({ panel }: { panel: Panel }) {
  const { open, close, go, data, save, share, select, me, list, switchTo, key, isLocal } = useApp()
  if (
    (panel.type === 'task' || panel.type === 'log' || panel.type === 'import') &&
    !data.projects.length
  )
    return (
      <Modal title="Add your first project">
        <p>Tasks and daily logs belong to a construction project.</p>
        <button className="btn primary" onClick={() => open({ type: 'project' })}>
          <Plus />
          New project
        </button>
      </Modal>
    )
  switch (panel.type) {
    case 'task':
      return <TaskEditor panel={panel} />
    case 'person':
      return <PersonEditor item={panel.item} />
    case 'transaction':
      return <TransactionEditor project={panel.project} item={panel.item} />
    case 'budget':
      return <BudgetEditor project={panel.item} />
    case 'project':
      return <ProjectEditor item={panel.item} />
    case 'log':
      return <LogEditor {...panel} />
    case 'search':
      return <Search />
    case 'invite':
      return <Invite />
    case 'import':
      return <Import />
    case 'pins':
      return <Pins />
    case 'restore':
      return <Restore />
    case 'account':
      return (
        <Modal title="Choose your profile">
          <p>Choose the name used for your comments, activity and task filters on this device.</p>
          <div className="options">
            {data.people.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  select(p.id)
                  close()
                }}
              >
                <Avatar person={p} />
                {p.name}
                {p.id === me.id && <Checkmark />}
              </button>
            ))}
            <button onClick={() => open({ type: 'person' })}>
              <Plus />
              Add team member
            </button>
          </div>
        </Modal>
      )
    case 'workspace':
      return (
        <Modal title="Workspaces">
          <div className="options">
            {Object.entries(list).map(([id, name]) => (
              <button key={id} onClick={() => (id !== key ? switchTo(id) : close())}>
                <Buildings />
                {name}
                <small>{localId(id) ? 'Local' : 'Shared'}</small>
                {id === key && <Checkmark />}
              </button>
            ))}
            <hr />
            <button onClick={() => open({ type: 'newWorkspace' })}>
              <Plus />
              New workspace
            </button>
            <button onClick={() => open({ type: 'settings' })}>
              <GearSix />
              Workspace settings
            </button>
          </div>
        </Modal>
      )
    case 'newWorkspace':
      return (
        <Modal title="New workspace">
          <p>
            Start with a blank workspace. Local workspaces stay in this browser.
            {!offline && ' Shared workspaces sync across devices using a private link.'}
          </p>
          <Form
            submit={(get) =>
              share(emptyWorkspace(get('company'), get('person')), offline || get('mode') === 'local')
            }
          >
            <Field name="company" label="Company name" required />
            <Field name="person" label="Your name" required />
            {!offline && (
              <label>
                Storage
                <select name="mode">
                  <option value="shared">Shared on Cloudflare D1</option>
                  <option value="local">Local to this browser</option>
                </select>
              </label>
            )}
            <Actions text="Create workspace" />
          </Form>
        </Modal>
      )
    case 'settings':
      return (
        <Modal title="Workspace settings">
          <small>
            {isLocal
              ? 'Local workspace · Saved in this browser'
              : 'Shared workspace · Saved in Cloudflare D1'}
          </small>
          <Form
            submit={async (get) => {
              const name = get('name')
              if (
                await save(
                  { ...data, name },
                  { action: 'renamed this workspace', detail: name },
                  'Workspace updated',
                )
              )
                close()
            }}
          >
            <Field label="Workspace name" name="name" value={data.name} required />
            <div className="options">
              <button type="button" onClick={() => open({ type: 'person', item: me })}>
                <Avatar person={me} />
                Edit my profile
              </button>
              <button type="button" onClick={() => open({ type: 'import' })}>
                <UploadSimple />
                Import from ClickUp CSV
              </button>
              <button type="button" onClick={() => download(exportTasks(data))}>
                <DownloadSimple />
                Export tasks to CSV
              </button>
              <button type="button" onClick={() => download(backup(data), true)}>
                <DownloadSimple />
                Back up workspace
              </button>
              <button type="button" onClick={() => open({ type: 'restore' })}>
                <UploadSimple />
                Restore workspace
              </button>
              <button type="button" onClick={() => open({ type: 'workspace' })}>
                <FolderSimple />
                Manage workspaces
              </button>
            </div>
            <Actions />
          </Form>
        </Modal>
      )
    case 'activity':
      return (
        <Modal title="Recent activity">
          <div className="options activity">
            {data.activity.map((a, i) => {
              const m = data.people.find((p) => p.id === a.personId),
                t = data.tasks.find((t) => t.id === a.taskId),
                p = data.projects.find((p) => p.id === a.projectId)
              return (
                <button
                  key={i}
                  disabled={!p && !t}
                  onClick={() => (t ? open({ type: 'task', item: t }) : p && go('Projects', '', p.id))}
                >
                  <Avatar person={m} />
                  <div>
                    <b>{m?.name || 'Former member'}</b> {a.action} <b>{a.detail}</b>
                    <small>{new Date(a.at).toLocaleString()}</small>
                  </div>
                </button>
              )
            })}
            {!data.activity.length && <Empty>Activity will appear as your team makes changes.</Empty>}
          </div>
        </Modal>
      )
    case 'help':
      return (
        <Modal title="Using Fieldwork">
          <h3>Start a job</h3>
          <p>
            Choose New workspace for a blank shared workspace, or add a project here. Use the arrow
            beside New task for projects, logs, crew and CSV import.
          </p>
          <h3>Run the site</h3>
          <p>
            Set a trade, assign tasks and record issues in Daily logs. Drag tasks between columns on the
            board or onto a new date in Schedule. Each completed task counts equally toward project
            progress.
          </p>
          <h3>Work together</h3>
          <p>
            Use Invite team to share edit access. Each person can pick a profile by selecting their
            avatar. Shared changes refresh every 20 seconds when no form is open. Keep your invite link
            private.
          </p>
          <button className="btn" onClick={() => open({ type: 'newWorkspace' })}>
            <Plus />
            New workspace
          </button>
        </Modal>
      )
  }
}
