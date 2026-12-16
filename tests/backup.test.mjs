import assert from 'node:assert/strict'
import test from 'node:test'
import { backup, restore } from '../src/backup.ts'
import { emptyWorkspace } from '../src/model.ts'
test('backups create independent copies without any invitation key', () => {
  const w = emptyWorkspace('Company', 'Team lead')
  const file = backup(w)
  assert.deepEqual(Object.keys(JSON.parse(file)), ['format', 'workspace'])
  const copy = restore(file)
  assert.deepEqual(copy, w)
  copy.people[0].name = 'Someone else'
  assert.equal(w.people[0].name, 'Team lead')
})
test('restore rejects invalid workspaces', () => {
  const w = emptyWorkspace('Company', 'Team lead')
  assert.throws(() => restore(backup({ ...w, tasks: [null] })))
  assert.throws(() => restore(backup({ ...w, people: [] })))
  assert.throws(() => restore('null'))
  assert.throws(() => restore(backup({ ...w, history: { '2026-03-20': ['invalid'] } })))
})
