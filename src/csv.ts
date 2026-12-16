import type { Person, Task, Workspace } from './model'

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
const label = (s: string) => key(s).replace(/[ _-]/g, '')

// Read logical records, including quoted newlines in task descriptions.
function records(csv: string) {
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (c === ',' || c === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (c === '\n') {
        if (row.length > 1 || row[0]) rows.push(row)
        row = []
      }
    } else if (closed) {
      if (!/\s/.test(c))
        throw new Error(`Unexpected text after a closing quote in row ${rows.length + 1}.`)
    } else if (!field && c === '"') quoted = true
    else field += c
  }
  if (quoted) throw new Error(`Missing closing quote in row ${rows.length + 1}.`)
  return rows
}

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

// Prefer the written calendar day over a timezone conversion. Unix fallback is UTC.
function dateOnly(value: string): string {
  if (/^\d{10}(?:\d{3})?$/.test(value)) {
    return new Date(Number(value) * (value.length === 10 ? 1000 : 1)).toISOString().slice(0, 10)
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/.exec(value)
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(value)
  const named = /\b([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/i.exec(value)
  const dayFirst = /\b(\d{1,2}) ([a-z]{3})[a-z]* (\d{4})\b/i.exec(value)
  let year, month, day
  if (iso) [, year, month, day] = iso
  else if (us) [, month, day, year] = us
  else if (named) [, month, day, year] = named
  else if (dayFirst) [, day, month, year] = dayFirst
  else return ''
  if (named || dayFirst) month = String(months.indexOf(month.toLowerCase()) + 1)
  const result = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(result + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(result) ? result : ''
}

const statuses = new Map<string, Task['status']>([
  ['todo', 'To do'],
  ['open', 'To do'],
  ['new', 'To do'],
  ['notstarted', 'To do'],
  ['backlog', 'To do'],
  ['inprogress', 'In progress'],
  ['doing', 'In progress'],
  ['inreview', 'In progress'],
  ['active', 'In progress'],
  ['blocked', 'Blocked'],
  ['onhold', 'Blocked'],
  ['waiting', 'Blocked'],
  ['done', 'Done'],
  ['complete', 'Done'],
  ['completed', 'Done'],
  ['closed', 'Done'],
])
const priorities = new Map<string, Task['priority']>([
  ['1', 'Urgent'],
  ['urgent', 'Urgent'],
  ['2', 'High'],
  ['high', 'High'],
  ['3', 'Medium'],
  ['normal', 'Medium'],
  ['medium', 'Medium'],
  ['none', 'Medium'],
  ['4', 'Low'],
  ['low', 'Low'],
])

function assignees(value: string) {
  const list = value.replace(/^\[|\]$/g, '')
  return list
    .split(/[,;|]/)
    .map((v) => v.trim().replace(/^"|"$/g, ''))
    .filter((v) => v && !/^(?:unassigned|none|null)$/i.test(v))
}

export function parseImport(csv: string, workspace: Workspace, defaultProjectId: string) {
  const tasks: Task[] = []
  const people: Person[] = []
  const warnings: string[] = []
  const fallback = workspace.projects.find((p) => p.id === defaultProjectId)
  if (!fallback) throw new Error('Choose a project for imported tasks.')

  const [header = [], ...rows] = records(csv)
  const columns = new Map(header.map((name, i) => [label(name), i]))
  const titleHeaders = ['taskname', 'tasktitle', 'title', 'task', 'name']
  if (!titleHeaders.some((name) => columns.has(name))) {
    throw new Error('The CSV needs a “Task Name” or “Title” column.')
  }
  if (!rows.length) throw new Error('The CSV contains no task rows.')

  const projects = new Map(workspace.projects.map((p) => [key(p.name), p]))
  const byName = new Map(workspace.people.map((p) => [key(p.name), p]))
  const byEmail = new Map(workspace.people.filter((p) => p.email).map((p) => [key(p.email), p]))

  rows.forEach((row, index) => {
    const warn = (message: string) => warnings.push(`Row ${index + 2} – ${message}`)
    const get = (...names: string[]) => {
      for (const name of names) {
        const field = row[columns.get(name) ?? -1]
        if (field) return field
      }
      return ''
    }
    const title = get(...titleHeaders)
    if (!title) return warn('Skipped a task without a name.')
    if (row.length > header.length)
      return warn('Skipped a row with extra columns. Quote fields that contain commas.')

    const locations = [
      get('project', 'projectname'),
      get('listname', 'list'),
      get('foldername', 'folder', 'foldername/path'),
      get('spacename', 'space'),
    ].filter(Boolean)
    const project = locations.map((name) => projects.get(key(name))).find(Boolean)
    if (locations.length && !project) warn(`No match for “${locations[0]}”. Using ${fallback.name}.`)

    const dueText = get('duedatetext')
    const dueValue = get('duedate', 'due', 'deadline')
    const due = dateOnly(dueText) || dateOnly(dueValue)
    if ((dueText || dueValue) && !due) warn('Could not read the due date. Left it blank.')

    const sourceStatus = get('status', 'taskstatus')
    const status = statuses.get(label(sourceStatus))
    if (sourceStatus && !status) warn(`Mapped “${sourceStatus}” to To do.`)
    const sourcePriority = get('priority', 'taskpriority')
    const priority = priorities.get(label(sourcePriority))
    if (sourcePriority && !priority) warn(`Mapped “${sourcePriority}” to Medium priority.`)

    const assigned = get('assignee', 'assignees', 'assignedto', 'owner')
    const oneName = columns.has('assignee') && !assigned.startsWith('[') && assigned.includes(',')
    const [first = '', ...others] =
      oneName || byName.has(key(assigned)) ? [assigned] : assignees(assigned)
    const address = /^([^<>]*)<([^<>]+)>$/.exec(first)
    const email =
      address?.[2].trim() || get('assigneeemail', 'email') || (first.includes('@') ? first : '')
    const name = (address?.[1] ?? first).trim() || email
    const sameName = byName.get(key(name))
    const differentEmails = email && sameName?.email && key(sameName.email) !== key(email)
    let person = byEmail.get(key(email)) ?? (differentEmails ? undefined : sameName)
    if (name && !person) {
      person = { id: crypto.randomUUID(), name, email, role: 'Crew member', phone: '' }
      people.push(person)
      byName.set(key(name), person)
      if (email) byEmail.set(key(email), person)
    }

    const comments = get('comments')
    const notes = [
      get('taskcontent', 'description', 'taskdescription', 'notes', 'descriptioncontent'),
      comments && comments !== '[]' && `Comments\n${comments}`,
      others.length && `Other assignees: ${others.join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n\n')
    if (others.length) warn('Assigned the first person. Additional names are in the notes.')

    tasks.push({
      id: crypto.randomUUID(),
      title,
      notes,
      projectId: project?.id ?? fallback.id,
      personId: person?.id ?? '',
      status: status ?? 'To do',
      priority: priority ?? 'Medium',
      due,
      trade: get('trade', 'discipline') || 'General',
      comments: [],
    })
  })
  return { tasks, people, warnings }
}

function cell(value: string) {
  // Excel opens formula-like values as text with a tab inside the quoted cell.
  const prefix = /^[\s\u0000]*[=+@\-＝＋＠－]/.test(value) ? '\t' : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

export function exportTasks(workspace: Workspace): string {
  const people = new Map(workspace.people.map((p) => [p.id, p]))
  const projects = new Map(workspace.projects.map((p) => [p.id, p.name]))
  const header = [
    'Task Name',
    'Project',
    'Assignee',
    'Assignee Email',
    'Status',
    'Priority',
    'Due Date',
    'Trade',
    'Notes',
    'Comments',
  ]
  const rows = workspace.tasks.map((task) => {
    const person = people.get(task.personId)
    const comments = task.comments
      .map((c) => `${c.at} ${people.get(c.personId)?.name ?? 'Crew'} — ${c.text}`)
      .join('\n')
    return [
      task.title,
      projects.get(task.projectId) ?? '',
      person?.name ?? '',
      person?.email ?? '',
      task.status,
      task.priority,
      task.due,
      task.trade,
      task.notes,
      comments,
    ]
  })
  return '\uFEFF' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
