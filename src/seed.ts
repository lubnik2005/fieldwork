import { day, colors, type Workspace, type Task, type Project } from './model'

export function demo(): Workspace {
  const people = [
    ['Alex Morgan', 'Project Manager'],
    ['Sarah Chen', 'Site Engineer'],
    ['Marco Diaz', 'Foreman'],
    ['James Wilson', 'Superintendent'],
    ['Emily Carter', 'Architect'],
    ['Tom Davis', 'Carpenter'],
    ['Eric Kim', 'Electrician'],
    ['Ana Ortiz', 'Coordinator'],
    ['Jake Miller', 'Plumber'],
  ].map(([name, role], avatar) => ({ id: 'm' + avatar, name, role, avatar, email: '', phone: '' }))
  const projects: Project[] = [
    ['Riverside Heights', 'Seattle, WA', 94, 'On track', '02314675'],
    ['Cedar Ridge House', 'Bellevue, WA', 42, 'At risk', '13524'],
    ['Westlake Offices', 'Redmond, WA', 127, 'On track', '465028'],
    ['Pinecrest Villas', 'Tacoma, WA', 152, 'On track', '83167'],
  ].map(([name, location, days, phase, crew], i) => ({
    id: 'p' + i,
    name: String(name),
    location: String(location),
    due: day(Number(days)),
    phase: phase as Project['phase'],
    color: colors[i],
    cover: i,
    pinned: i < 3,
    crew: [...String(crew)].map((x) => 'm' + x),
    notes: '',
  }))
  const tasks: Task[] = []
  function task(
    p: number,
    m: number,
    title: string,
    trade: string,
    n: number,
    status: Task['status'] = 'To do',
    priority: Task['priority'] = 'Medium',
    notes = '',
  ) {
    tasks.push({
      id: 't' + tasks.length,
      title,
      projectId: 'p' + p,
      personId: 'm' + m,
      due: day(n),
      trade,
      status,
      priority,
      notes,
      comments: [],
    })
  }
  task(
    0,
    3,
    'Inspect level 3 formwork',
    'Concrete',
    0,
    'In progress',
    'High',
    'Confirm dimensions against the latest structural drawings before the pour.',
  )
  task(
    1,
    1,
    'Confirm window delivery',
    'General',
    0,
    'To do',
    'Medium',
    'Check the revised lead time with the supplier and update the site team.',
  )
  task(2, 6, 'Electrical rough-in walkthrough', 'Electrical', 1, 'In progress', 'High')
  task(1, 0, 'Review revised floor plans', 'General', 1)
  task(2, 4, 'Approve lobby finish samples', 'General', 2, 'To do', 'Low')
  task(3, 5, 'Set roof trusses', 'Framing', 2, 'In progress')
  task(
    0,
    2,
    'Order reinforcing steel',
    'Concrete',
    -2,
    'Blocked',
    'Urgent',
    'Waiting for revised bar schedule from the engineer.',
  )
  task(2, 0, 'Submit mechanical RFI', 'HVAC', -1, 'In progress', 'High')
  task(1, 8, 'Pressure test water lines', 'Plumbing', -1, 'Blocked', 'High')
  task(3, 3, 'Confirm utility hookup', 'Sitework', -3, 'To do', 'High')
  task(0, 0, 'Review pour sequence', 'Concrete', 4)
  task(1, 5, 'Build deck subframe', 'Carpentry', 5)
  task(0, 1, 'Verify core wall dimensions', 'Concrete', 6)
  task(1, 8, 'Fit kitchen fixtures', 'Plumbing', 7)
  task(1, 2, 'Schedule insulation inspection', 'Inspection', 9)
  task(2, 3, 'Order rooftop units', 'HVAC', 9)
  task(3, 6, 'Mark panel locations', 'Electrical', 10)
  task(0, 7, 'Coordinate concrete delivery', 'Concrete', 12)
  task(2, 2, 'Prepare elevator shaft', 'Concrete', 13)
  task(2, 6, 'Check breaker panel labels', 'Electrical', 15)
  task(2, 4, 'Finalize lighting schedule', 'Electrical', 19)
  task(2, 0, 'Sign off on fire separation', 'Inspection', 25)
  task(3, 1, 'Verify setback elevations', 'Sitework', 29)
  task(3, 7, 'Book framing inspection', 'Inspection', 31)
  const finished = [
    'Complete site survey',
    'Obtain building permits',
    'Set up temporary fencing',
    'Clear building footprint',
    'Mark foundation lines',
    'Excavate footing trenches',
    'Install underground drainage',
    'Pour foundation footings',
    'Check foundation waterproofing',
    'Place slab reinforcement',
    'Inspect anchor bolts',
    'Pour ground floor slab',
    'Complete ground floor layout',
    'Install perimeter protection',
    'Review concrete test results',
    'Inspect level 2 deck',
    'Strip level 2 forms',
  ]
  ;[17, 8, 4, 1].forEach((count, p) =>
    finished
      .slice(0, count)
      .forEach((title, i) => task(p, [1, 0, 3, 2][i % 4], title, 'General', i - count - 2, 'Done')),
  )
  const logs = [
    {
      id: 'l0',
      projectId: 'p0',
      personId: 'm3',
      date: day(-1),
      weather: 'Cloudy',
      workers: 16,
      work: 'Stripped forms on level 2. Crews began placing deck panels for level 3 on the east side.',
      issues: 'Waiting on updated reinforcing schedule.',
    },
    {
      id: 'l1',
      projectId: 'p1',
      personId: 'm1',
      date: day(-2),
      weather: 'Clear',
      workers: 8,
      work: 'Framing corrections finished. Measured window openings for the supplier.',
      issues: 'Window delivery date still needs confirmation.',
    },
  ]
  return {
    name: 'Summit Builders',
    projects,
    tasks,
    people,
    logs,
    history: Object.fromEntries(
      [
        [2, 12, 5, 12],
        [2, 15, 6, 14],
        [3, 14, 3, 16],
        [2, 18, 4, 16],
        [2, 19, 6, 17],
        [3, 17, 5, 20],
        [4, 20, 7, 21],
        [3, 24, 5, 23],
        [3, 21, 3, 24],
        [4, 23, 5, 26],
        [4, 22, 3, 27],
        [4, 25, 4, 28],
        [4, 23, 3, 29],
      ].map((v, i) => [day(i - 13), v]),
    ),
    activity: [
      {
        at: new Date(Date.now() - 22 * 60000).toISOString(),
        personId: 'm3',
        action: 'started',
        detail: tasks[0].title,
        taskId: 't0',
      },
      {
        at: new Date(Date.now() - 83 * 60000).toISOString(),
        personId: 'm1',
        action: 'marked a project at risk',
        detail: projects[1].name,
        projectId: 'p1',
      },
      {
        at: new Date(Date.now() - 25 * 60 * 60000).toISOString(),
        personId: 'm2',
        action: 'reported a blocker',
        detail: tasks[6].title,
        taskId: 't6',
      },
    ],
  }
}
