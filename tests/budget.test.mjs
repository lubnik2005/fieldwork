import test from 'node:test'
import assert from 'node:assert/strict'
import { allocated, parseMoney, readBudget, budgetError } from '../src/allocations.ts'
import { backup, restore } from '../src/backup.ts'
import { emptyWorkspace } from '../src/model.ts'

test('accepts USD amounts and correctly formatted grouping, rejects invalid or fractional cents', () => {
  for (const [raw, cents] of [
    ['$1,234,000.04', 123400004],
    ['10', 1000],
    ['.8', 80],
    [' 0.29 ', 29],
    ['0', 0],
    ['45.', 4500],
  ])
    assert.equal(parseMoney(raw), cents)
  for (const raw of ['-1', '3.345', '2,3', '12e2', '1 2', '', 'nan', '1234567890123'])
    assert.equal(parseMoney(raw), null)
})
test('exact cent allocation and overage', () => {
  const rows = [
    { name: 'Materials', amount: '.10' },
    { name: 'Personnel', amount: '0.2' },
  ]
  const { budget, error } = readBudget('0.30', rows)
  assert.equal(error, '')
  assert.equal(allocated(budget), 30)
  assert.match(readBudget('0.29', rows).error, /Over budget by \$0.01/)
  assert.equal(readBudget('200', []).error, '')
  assert.equal(readBudget('200', [{ name: 'Labor', amount: '' }]).budget.allocations[0].cents, 0)
  assert.ok(readBudget('0', rows).error)
  assert.ok(readBudget('100', [...rows, { name: '  materials ', amount: '20' }]).error)
  assert.ok(readBudget('100', [{ name: ' ', amount: '20' }]).error)
  assert.ok(readBudget('100', [{ name: 'Permit', amount: '-1' }]).error)
})
test('old projects restore and invalid budgets are rejected', () => {
  const workspace = emptyWorkspace('Builders', 'Sam')
  const project = {
    id: 'p1',
    name: 'Home',
    phase: 'On track',
    location: '',
    color: '#000000',
    cover: 1,
    notes: '',
    crew: [],
    due: '',
    pinned: true,
  }
  workspace.projects.push(project)
  assert.deepEqual(restore(backup(workspace)), workspace)
  project.budget = readBudget('50000.25', [{ name: 'Lumber', amount: '2999.99' }]).budget
  assert.deepEqual(restore(backup(workspace)), workspace)
  for (const bad of [
    null,
    {},
    { totalCents: -1, allocations: [] },
    { totalCents: 20, allocations: [{ name: 'Rent', cents: 21 }] },
    { totalCents: 10, allocations: [{ name: 'Rent', cents: 0.12 }] },
  ]) {
    assert.ok(budgetError(bad))
    project.budget = bad
    assert.throws(() => restore(backup(workspace)))
  }
})
