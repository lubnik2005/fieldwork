import { useState } from 'react'
import { PencilSimple, Plus, Trash, Wallet } from '@phosphor-icons/react'
import { allocated, amountText, money, readBudget, type Budget, type DraftRow } from './allocations'
import { useApp } from './context'
import { type Project, uid, colors } from './model'
import { Actions, Dot, Modal } from './ui'
import './budget.css'

const categories = ['Materials', 'Personnel', 'Equipment', 'Subcontractors', 'Permits', 'Contingency']
export function useBudgetDraft(initial?: Budget) {
  const [total, setTotal] = useState(initial ? amountText(initial.totalCents) : '')
  const [rows, setRows] = useState(() =>
    (initial
      ? initial.allocations.map((line) => ({ name: line.name, amount: amountText(line.cents) }))
      : categories.map((name) => ({ name, amount: '' }))
    ).map((line) => ({ ...line, id: uid() })),
  )
  const [attempted, setAttempted] = useState(false)
  const { budget, error } = readBudget(total, rows)
  const empty = !initial && !total.trim() && !rows.some((r) => r.amount.trim())
  function check(optional = false) {
    if (optional && empty) return true
    setAttempted(true)
    return !error
  }
  return { total, setTotal, rows, setRows, budget, error, check, attempted, empty }
}

function AllocationBar({ budget }: { budget: Budget }) {
  return (
    <div className="allocation-bar" aria-hidden="true">
      {budget.allocations.map((line, i) => (
        <span
          key={i}
          style={{
            width: (line.cents / budget.totalCents) * 100 + '%',
            background: colors[i % colors.length],
          }}
        />
      ))}
    </div>
  )
}

export function BudgetFields({ draft }: { draft: ReturnType<typeof useBudgetDraft> }) {
  const { budget, total, setTotal, rows, setRows, error, attempted } = draft
  const sum = allocated(budget)
  const amountsValid = budget.allocations.every((line) => line.cents >= 0) && Number.isSafeInteger(sum)
  function change(id: string, patch: Partial<DraftRow>) {
    setRows(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }
  return (
    <div className="budget-fields">
      <label>
        Project budget (USD)
        <input
          name="budgetTotal"
          inputMode="decimal"
          value={total}
          onChange={(e) => setTotal(e.target.value)}
          placeholder="0.00"
          maxLength={24}
        />
      </label>
      <div className="budget-line">
        <span>Category</span>
        <span>Allocation ($)</span>
      </div>
      {rows.map((row, i) => (
        <div className="budget-line" key={row.id}>
          <div>
            <Dot color={colors[i % colors.length]} />
            <input
              name={'category' + i}
              aria-label={'Category ' + (i + 1)}
              placeholder="Category name"
              value={row.name}
              maxLength={80}
              onChange={(e) => change(row.id, { name: e.target.value })}
            />
          </div>
          <input
            name={'allocation' + i}
            aria-label={(row.name || 'Category ' + (i + 1)) + ' allocation'}
            inputMode="decimal"
            placeholder="0.00"
            value={row.amount}
            maxLength={24}
            onChange={(e) => change(row.id, { amount: e.target.value })}
          />
          <button
            aria-label={'Remove ' + (row.name || 'category ' + (i + 1))}
            className="icon-btn"
            type="button"
            onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
          >
            <Trash />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="link"
        onClick={() => setRows([...rows, { name: '', amount: '', id: uid() }])}
      >
        <Plus />
        Add category
      </button>
      {amountsValid && (
        <div className="budget-live" aria-live="polite">
          <div className="row">
            Allocated <b>{money(sum)}</b>
          </div>
          {budget.totalCents > 0 && sum <= budget.totalCents && (
            <>
              <AllocationBar budget={budget} />
              <div className="row">
                Unallocated <b>{money(budget.totalCents - sum)}</b>
              </div>
            </>
          )}
        </div>
      )}
      {error && (attempted || total.trim() || rows.some((r) => r.amount.trim())) && (
        <div className="late" role="alert">
          {error}
        </div>
      )}
    </div>
  )
}

export function BudgetEditor({ project }: { project: Project }) {
  const draft = useBudgetDraft(project.budget)
  const { save, data, close } = useApp()
  async function update(budget?: Budget) {
    const action = budget ? (project.budget ? 'updated' : 'added') : 'removed'
    const projects = data.projects.map((p) => (p.id === project.id ? { ...p, budget } : p))
    if (
      await save(
        { ...data, projects },
        { action: action + ' the budget for', detail: project.name, projectId: project.id },
        budget ? 'Budget saved' : 'Budget removed',
      )
    )
      close()
  }
  return (
    <Modal title={project.budget ? 'Edit budget' : 'Add budget'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.check()) update(draft.budget)
        }}
      >
        <BudgetFields draft={draft} />
        <Actions
          text="Save budget"
          confirmText="Remove this project’s budget and all its allocations?"
          onDelete={project.budget ? () => update() : undefined}
        />
      </form>
    </Modal>
  )
}

export function BudgetView({ project }: { project: Project }) {
  const { open } = useApp()
  const budget = project.budget
  const edit = () => open({ type: 'budget', item: project })
  if (!budget)
    return (
      <div className="empty">
        <Wallet size={32} />
        <h3>Plan your project budget</h3>
        <p>Set a total and divide it among materials, personnel and other costs.</p>
        <button className="btn primary" onClick={edit}>
          <Plus />
          Add budget
        </button>
      </div>
    )
  const sum = allocated(budget)
  const remaining = budget.totalCents - sum
  return (
    <section className="card project-budget">
      <div className="row">
        <h2>Project budget</h2>
        <button className="btn" onClick={edit}>
          <PencilSimple />
          Edit budget
        </button>
      </div>
      <dl>
        {[
          ['Total budget', budget.totalCents],
          ['Allocated', sum],
          ['Unallocated', remaining],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(Number(value))}</dd>
          </div>
        ))}
      </dl>
      <AllocationBar budget={budget} />
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th>Allocation</th>
            <th>Share</th>
          </tr>
        </thead>
        <tbody>
          {budget.allocations.map((line, i) => (
            <tr key={line.name}>
              <th scope="row">
                <span>
                  <Dot color={colors[i % colors.length]} />
                  {line.name}
                </span>
              </th>
              <td>{money(line.cents)}</td>
              <td>{((100 * line.cents) / budget.totalCents).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!budget.allocations.length && <p>Choose Edit budget to add your first category.</p>}
    </section>
  )
}
