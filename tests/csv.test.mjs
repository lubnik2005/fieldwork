import assert from 'node:assert/strict'
import test from 'node:test'
import { parseImport, exportTasks } from '../src/csv.ts'

const workspace = {
  name: 'Demo',
  projects: [
    { name: 'West Tower', id: 'west' },
    { name: 'Union Road', id: 'union' },
  ],
  tasks: [],
  people: [{ name: 'Wei Li', id: 'wei', email: 'wei@example.com' }],
  logs: [],
}
const parse = (csv) => parseImport(csv, workspace, 'west')

test('reads ClickUp exports with quoted text, alternate due fields and existing assignees', () => {
  const csv =
    '\uFEFFTask ID,Task Name,List Name,Assignees,Task Content,Status,Priority,Due date,Due date Text,Trade\r\n' +
    '45,"Check ""bracing"", north",UNION ROAD,"[Wei Li,Maya East]","Gate 2\r\nCall lead",IN PROGRESS,normal,1735693200000,"Tuesday, December 31, 2024 17:00 -0800",Framing\r\n' +
    '46,Order timber,West Tower,[WEI@example.com],,on-hold,urgent,1735693200000,,\r\n'
  const { tasks, people, warnings } = parse(csv)
  assert.equal(tasks.length, 2)
  assert.equal(people.length, 0)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /Row 2/)
  assert.deepEqual(tasks[0], {
    id: tasks[0].id,
    projectId: 'union',
    personId: 'wei',
    title: 'Check "bracing", north',
    notes: 'Gate 2\nCall lead\n\nOther assignees: Maya East',
    status: 'In progress',
    priority: 'Medium',
    due: '2024-12-31',
    trade: 'Framing',
    comments: [],
  })
  assert.equal(tasks[1].due, '2025-01-01')
  assert.equal(tasks[1].personId, 'wei')
  assert.equal(tasks[1].status, 'Blocked')
  assert.equal(tasks[1].priority, 'Urgent')
})

test('adds each new contact once and leaves existing data untouched', () => {
  const original = structuredClone(workspace)
  const { tasks, people, warnings } = parse(`Title,Assigned To,Deadline,Status,Priority
Test outlets,Lee Doe <lee@example.com>,2/29/2024,done,2
Install trim,LEE DOE,2025-02-01T00:00:00+03:00,open,low
Order parts,lee@example.com,1709164800,complete,1
Paint,[],2024-02-29,closed,4`)
  assert.deepEqual(workspace, original)
  assert.deepEqual(warnings, [])
  assert.equal(people.length, 1)
  assert.equal(people[0].name, 'Lee Doe')
  assert.equal(people[0].email, 'lee@example.com')
  assert.deepEqual(
    tasks.map((t) => t.personId),
    [people[0].id, people[0].id, people[0].id, ''],
  )
  assert.deepEqual(
    tasks.map((t) => t.due),
    ['2024-02-29', '2025-02-01', '2024-02-29', '2024-02-29'],
  )
  assert.equal(new Set(tasks.map((t) => t.id)).size, 4)
})

test('warns when skipping or falling back and rejects invalid CSV', () => {
  const result = parse(`Title,Project,Status,Priority,Due
,West Tower,,,
One,Nowhere,Custom,unknown,2025-02-29
Two,Other,too,many,items,here`)
  assert.equal(result.warnings.length, 6)
  assert.equal(result.tasks.length, 1)
  const [task] = result.tasks
  assert.equal(task.projectId, 'west')
  assert.equal(task.status, 'To do')
  assert.equal(task.priority, 'Medium')
  assert.equal(task.due, '')
  assert.throws(() => parse('Task Name\n"bad'), /quote/)
  assert.throws(() => parse('Task Name\n"hi"oops'), /quote/)
  assert.throws(() => parse('Name\n\n'), /no task rows/)
  assert.throws(() => parse('Description\nhello'), /column/)
  assert.throws(() => parseImport('Name\nTask', workspace, ''), /project/)
})

test('exports readable comments, quotes all cells and handles formula-like task fields', () => {
  const { tasks } = parse('Name,Assignee\nCheck,Wei Li')
  Object.assign(tasks[0], {
    title: '=SUM(1,2)',
    notes: '  @owner, "site 4"\nDetails',
    trade: '＋Finish',
    comments: [{ personId: 'wei', text: 'All set', at: '2025-02-01' }],
  })
  const csv = exportTasks({ ...workspace, tasks })
  assert.ok(csv.startsWith('\uFEFF"Task Name"'))
  assert.ok(csv.includes('"\t=SUM(1,2)"'))
  assert.ok(csv.includes('"\t＋Finish"'))
  assert.ok(csv.includes('"\t  @owner, ""site 4""\nDetails"'))
  const again = parse(csv)
  assert.deepEqual(again.warnings, [])
  assert.equal(again.people.length, 0)
  assert.equal(again.tasks[0].title, tasks[0].title)
  assert.equal(
    again.tasks[0].notes,
    '@owner, "site 4"\nDetails\n\nComments\n2025-02-01 Wei Li — All set',
  )
})

test('distinguishes contacts with different email addresses and preserves a comma in a single name', () => {
  const { tasks, people, warnings } = parse(`Task Name,Assignee,Assignee Email
Inspect,Wei Li,other@example.org
Deliver,Wei Li,wei@example.com
Bid,"Smith, Jane",jane@example.org`)
  assert.equal(people.length, 2)
  assert.equal(tasks[0].personId, people[0].id)
  assert.equal(tasks[1].personId, 'wei')
  assert.equal(people[1].name, 'Smith, Jane')
  assert.deepEqual(warnings, [])
})

test('uses a matching folder when the ClickUp list is a construction phase', () => {
  const { tasks, warnings } = parse(
    'Task Name,List Name,Folder Name,Due Date Text\nInspect manifold,Plumbing,Union Road,"Fri, 18 Dec 2026 08:30 GMT"',
  )
  assert.equal(tasks[0].projectId, 'union')
  assert.equal(tasks[0].due, '2026-12-18')
  assert.deepEqual(warnings, [])
})
