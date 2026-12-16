import { imageUrl } from './images'
import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import {
  Bell,
  CalendarBlank,
  CaretDown,
  CaretUpDown,
  CheckCircle,
  ClipboardText,
  Command,
  Cloud,
  CloudArrowUp,
  Folders,
  GearSix,
  HardHat,
  List,
  ListChecks,
  MagnifyingGlass,
  Plus,
  Question,
  SidebarSimple,
  SquaresFour,
  Users,
  UserPlus,
  X,
} from '@phosphor-icons/react'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import { AppContext, type View, type Panel } from './context'
import { offline, useWorkspace } from './store'
import { type Task } from './model'
import { Dashboard, Projects, ProjectPage, Logs, Team } from './Projects'
import { Tasks } from './Tasks'
import { Avatar, Dot, TaskButton } from './ui'
import Panels from './Panels'
import Schedule from './Schedule'
import './style.css'

const nav = {
  Dashboard: SquaresFour,
  Projects: Folders,
  Tasks: ListChecks,
  Schedule: CalendarBlank,
  'Daily logs': ClipboardText,
  Team: Users,
}
const todayLabel = () =>
  new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
function App() {
  const store = useWorkspace()
  const { data, me, busy, error, toast, seen } = store
  const [page, setPage] = useState<{ view: View; filter?: string; id?: string }>({ view: 'Dashboard' })
  const [panel, setPanel] = useState<Panel | null>(() =>
    sessionStorage.getItem('showInvite')
      ? { type: 'invite' }
      : location.hash.startsWith('#join=')
        ? { type: 'account' }
        : null,
  )
  const [drawer, setDrawer] = useState(false),
    [collapsed, setCollapsed] = useState(false)
  const { view, filter, id } = page
  const close = () => {
    setPanel(null)
    store.clearError()
  }
  const go = (view: View, filter?: string, id?: string) => {
    setPage({ view, filter, id })
    close()
    setDrawer(false)
    window.scrollTo(0, 0)
  }
  const open = (next: Panel) => {
    setPanel(next)
    setDrawer(false)
    store.clearError()
    if (next.type === 'activity') store.markRead()
  }
  useEffect(() => {
    sessionStorage.removeItem('showInvite')
    function keyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) open({ type: 'search' })
      }
      if (e.key === 'Escape') setDrawer(false)
    }
    function hash() {
      if (location.hash.startsWith('#join=')) location.reload()
    }
    window.addEventListener('keydown', keyDown)
    window.addEventListener('hashchange', hash)
    return () => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('hashchange', hash)
    }
  }, [])
  if (!data || !me)
    return (
      <div className="loading">
        <img src={imageUrl('fieldwork.svg')} width="44" alt="Fieldwork" />
        {error ? (
          <>
            <h2>Unable to open workspace</h2>
            <p>{error}</p>
            <button className="btn" onClick={() => location.reload()}>
              Try again
            </button>
            <button className="btn" onClick={() => store.switchTo('local')}>
              Open local workspace
            </button>
          </>
        ) : (
          <p>Opening Fieldwork…</p>
        )}
      </div>
    )
  const project = data.projects.find((p) => p.id === id)
  const changeTask = (t: Task) => {
    const prev = data.tasks.find((x) => x.id === t.id)
    const action = t.due !== prev?.due ? 'rescheduled' : t.status === 'Done' ? 'completed' : 'updated'
    store.save(
      { ...data, tasks: data.tasks.map((x) => (x.id === t.id ? t : x)) },
      { action, detail: t.title, taskId: t.id },
      action === 'completed' ? 'Task completed' : 'Task updated',
    )
  }
  const hr = new Date().getHours()
  const pinned = data.projects.filter((p) => p.pinned)
  return (
    <AppContext.Provider value={{ ...store, me, data, go, open, close, changeTask }}>
      <div className={'shell' + (drawer ? ' drawer' : '') + (collapsed ? ' collapsed' : '')}>
        {drawer && <button aria-label="Close menu" className="shade" onClick={() => setDrawer(false)} />}
        <aside>
          <button className="brand" onClick={() => go('Dashboard')}>
            <img src={imageUrl('fieldwork.svg')} alt="" />
            Fieldwork
          </button>
          <button className="workspace" onClick={() => open({ type: 'workspace' })}>
            <span>
              <HardHat size={21} weight="duotone" />
            </span>
            <b className="clip">{data.name}</b>
            <CaretUpDown size={16} />
          </button>
          {!offline && (
            <button className="sync-devices" onClick={() => open({ type: 'invite' })}>
              {store.isLocal ? <CloudArrowUp size={16} /> : <Cloud size={16} />}
              {store.isLocal ? 'Local · Sync devices' : 'Shared · Link device'}
            </button>
          )}
          <nav>
            <div className="eyebrow">Workspace</div>
            {(Object.keys(nav) as View[]).map((name) => {
              const Icon = nav[name]
              return (
                <button
                  key={name}
                  className={view === name && !project ? 'active' : ''}
                  onClick={() => go(name)}
                >
                  <Icon size={20} weight={view === name && !project ? 'fill' : 'regular'} />
                  {name}
                  {name === 'Tasks' && (
                    <span className="badge">{data.tasks.filter((t) => t.status !== 'Done').length}</span>
                  )}
                </button>
              )
            })}
          </nav>
          <hr />
          <div className="pinned">
            <div className="eyebrow">
              Pinned projects
              <button
                className="icon-btn"
                aria-label="Manage pinned projects"
                title="Manage pinned projects"
                onClick={() => open({ type: data.projects.length ? 'pins' : 'project' })}
              >
                <Plus size={15} weight="bold" />
              </button>
            </div>
            {pinned.map((p) => (
              <button
                key={p.id}
                className={project?.id === p.id ? 'current' : ''}
                onClick={() => go('Projects', '', p.id)}
              >
                <Dot color={p.color} />
                <span className="clip">{p.name}</span>
              </button>
            ))}
            {!pinned.length && (
              <button onClick={() => open({ type: data.projects.length ? 'pins' : 'project' })}>
                <Plus />
                Pin a project
              </button>
            )}
          </div>
          <div className="bottom">
            <button onClick={() => open({ type: 'invite' })}>
              <UserPlus size={20} />
              Invite team
            </button>
            <button onClick={() => open({ type: 'settings' })}>
              <GearSix size={20} />
              Settings
            </button>
            <button onClick={() => open({ type: 'help' })}>
              <Question size={20} />
              Help & support
            </button>
          </div>
        </aside>
        <div className="main">
          <header>
            <button
              className="icon-btn desktop"
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <SidebarSimple size={21} />
            </button>
            <button className="icon-btn mobile" aria-label="Open menu" onClick={() => setDrawer(true)}>
              <List size={23} />
            </button>
            <span className="divider" />
            <button className="search" onClick={() => open({ type: 'search' })}>
              <MagnifyingGlass size={19} />
              <span>Search anything...</span>
              <kbd>
                <Command size={13} />K
              </kbd>
            </button>
            <button
              className="icon-btn bell push"
              aria-label="Notifications"
              onClick={() => open({ type: 'activity' })}
            >
              <Bell size={21} />
              {data.activity.some((a) => a.at > seen && a.personId !== me.id) && <i />}
            </button>
            <span className="divider" />
            <button className="account" onClick={() => open({ type: 'account' })}>
              <Avatar person={me} size={35} />
              <div>
                <b className="clip">{me.name}</b>
                <small className="clip">{me.role}</small>
              </div>
              <CaretDown size={14} />
            </button>
          </header>
          <main key={[view, filter, id].join('-')}>
            {project ? (
              <ProjectPage p={project} />
            ) : (
              <>
                <div className="page-head">
                  <div>
                    <h1>
                      {view === 'Dashboard'
                        ? 'Good ' +
                          (hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening') +
                          ', ' +
                          me.name.split(' ')[0]
                        : view}
                    </h1>
                    {view === 'Dashboard' && <p>{todayLabel()}</p>}
                  </div>
                  {view === 'Projects' ? (
                    <button className="btn primary" onClick={() => open({ type: 'project' })}>
                      <Plus />
                      New project
                    </button>
                  ) : view === 'Daily logs' ? (
                    <button className="btn primary" onClick={() => open({ type: 'log' })}>
                      <Plus />
                      New daily log
                    </button>
                  ) : view === 'Team' ? (
                    <div className="group">
                      <button className="btn" onClick={() => open({ type: 'invite' })}>
                        <UserPlus />
                        Invite team
                      </button>
                      <button className="btn primary" onClick={() => open({ type: 'person' })}>
                        <Plus />
                        Add member
                      </button>
                    </div>
                  ) : (
                    <TaskButton />
                  )}
                </div>
                {view === 'Dashboard' && <Dashboard />}
                {view === 'Projects' && <Projects filter={filter} />}
                {view === 'Tasks' && <Tasks filter={filter} />}
                {view === 'Schedule' && (
                  <Schedule
                    data={data}
                    openTask={(item) => open({ type: 'task', item })}
                    openProject={(p) => go('Projects', '', p.id)}
                    newTask={(due, projectId) => open({ type: 'task', due, projectId })}
                    reschedule={(t, due) => changeTask({ ...t, due })}
                  />
                )}
                {view === 'Team' && <Team />}
                {view === 'Daily logs' && <Logs />}
              </>
            )}
          </main>
        </div>
        {panel && <Panels key={panel.type} panel={panel} />}
        {error && !panel && (
          <button className="toast error" onClick={store.clearError}>
            {error}
            <X />
          </button>
        )}
        {!error && (toast || busy) && !panel && (
          <div className="toast" role="status">
            <CheckCircle size={19} />
            {busy ? 'Saving…' : toast}
          </div>
        )}
      </div>
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
