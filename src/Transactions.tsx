import { useState } from 'react'
import { Plus, PencilSimple } from '@phosphor-icons/react'
import { type Project, today, dateLabel, uid } from './model'
import { type Transaction, breakdown, rateValue, totals, validTransactions } from './ledger'
import { money, amountText, parseMoney } from './allocations'
import { useApp } from './context'
import { Actions, Modal } from './ui'
import './transactions.css'

function Amounts({ value }: { value: ReturnType<typeof breakdown> }) {
  return (
    <>
      <td>{money(value.net)}</td>
      <td>{money(value.vat)}</td>
      <td>{money(value.gross)}</td>
    </>
  )
}
export function Transactions({ project }: { project: Project }) {
  const { open } = useApp()
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [query, search] = useState('')
  const entries = (project.transactions ?? [])
    .filter(
      (t) =>
        (!from || t.date >= from) &&
        (!to || t.date <= to) &&
        [t.service, t.reference].join(' ').toLowerCase().includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  const { income, expense, balance } = totals(entries)
  return (
    <section className="ledger">
      <div className="toolbar">
        <input
          type="search"
          aria-label="Search transactions"
          placeholder="Service or reference"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <label>
          From
          <input type="date" value={from} onChange={(e) => start(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(e) => end(e.target.value)} />
        </label>
        {(query || from || to) && (
          <button
            className="link"
            onClick={() => {
              search('')
              start('')
              end('')
            }}
          >
            Clear
          </button>
        )}
        <button className="btn primary push" onClick={() => open({ type: 'transaction', project })}>
          <Plus />
          Add transaction
        </button>
      </div>
      {from && to && from > to ? (
        <p className="late">The start date must be on or before the end date.</p>
      ) : (
        <>
          <div className="card">
            <table aria-label="Cash flow">
              <thead>
                <tr>
                  <th>Cash flow</th>
                  <th>Netto</th>
                  <th>VAT</th>
                  <th>Brutto</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th className="received">Money in</th>
                  <Amounts value={income} />
                </tr>
                <tr>
                  <th className="late">Money out</th>
                  <Amounts value={expense} />
                </tr>
                <tr className="balance">
                  <th>Balance</th>
                  <Amounts value={balance} />
                </tr>
              </tbody>
            </table>
          </div>
          <small>
            VAT balance is VAT received minus VAT paid on the entries shown. It does not account for tax
            adjustments or deductibility.
          </small>
          <h2>Transactions ({entries.length})</h2>
          {entries.length ? (
            <div className="card">
              <table aria-label="Transactions">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Type</th>
                    <th>VAT rate</th>
                    <th>Netto</th>
                    <th>VAT</th>
                    <th>Brutto</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <button onClick={() => open({ type: 'transaction', project, item: t })}>
                          {t.service}
                          <PencilSimple />
                        </button>
                        <small>
                          {dateLabel(t.date)}
                          {t.reference && ' · ' + t.reference}
                        </small>
                      </td>
                      <td className={t.direction === 'Income' ? 'received' : 'late'}>{t.direction}</td>
                      <td>{t.rate / 100}%</td>
                      <Amounts value={breakdown(t)} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              {project.transactions?.length
                ? 'No matching transactions.'
                : 'Add a payment received or an expense paid to begin.'}
            </div>
          )}
        </>
      )}
    </section>
  )
}
export function TransactionEditor({ project, item }: { project: Project; item?: Transaction }) {
  const { data, save, close } = useApp()
  const [basis, setBasis] = useState<Transaction['basis']>(item?.basis ?? 'Netto')
  const [price, setPrice] = useState(item ? amountText(item.amount) : '')
  const [vat, setVat] = useState(item ? String(item.rate / 100) : '')
  const [error, setError] = useState('')
  const amount = parseMoney(price.trim().replace(/,(?=\d{1,2}$)/, '.')),
    rate = rateValue(vat)
  const values = amount && rate !== null ? breakdown({ amount, rate, basis }) : null
  const entries = project.transactions ?? []
  async function commit(t?: Transaction) {
    const transactions = t
      ? item
        ? entries.map((x) => (x.id === item.id ? t : x))
        : [t, ...entries]
      : entries.filter((x) => x.id !== item?.id)
    if (!validTransactions(transactions))
      return setError(
        'Check the service, date and amount. The total must fit within the supported range.',
      )
    const projects = data.projects.map((p) => (p.id === project.id ? { ...p, transactions } : p))
    if (
      await save(
        { ...data, projects },
        {
          projectId: project.id,
          action: t
            ? item
              ? 'updated a transaction for'
              : 'recorded a transaction for'
            : 'deleted a transaction for',
          detail: project.name,
        },
        t ? 'Transaction saved' : 'Transaction deleted',
      )
    )
      close()
  }
  return (
    <Modal title={item ? 'Edit transaction' : 'Add transaction'}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const service = String(form.get('service')).trim()
          if (!service) return setError('Enter a service.')
          if (!amount || rate === null)
            return setError(
              'Enter a positive amount and a VAT rate from 0 to 100, each with up to two decimal places.',
            )
          commit({
            id: item?.id ?? uid(),
            service,
            reference: String(form.get('reference')).trim(),
            date: String(form.get('date')),
            direction: form.get('direction') as Transaction['direction'],
            amount,
            rate,
            basis,
          })
        }}
        onChange={() => setError('')}
      >
        <div className="fields">
          <label>
            Type
            <select name="direction" defaultValue={item?.direction}>
              <option value="Income">Income</option>
              <option value="Expense">Expense</option>
            </select>
          </label>
          <label>
            Payment date
            <input name="date" type="date" required defaultValue={item?.date ?? today()} />
          </label>
        </div>
        <label>
          Service or item
          <input
            name="service"
            list="services"
            placeholder="e.g. Electrical installation"
            maxLength={150}
            required
            defaultValue={item?.service}
          />
        </label>
        <datalist id="services">
          {[...new Set(entries.map((t) => t.service))].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </datalist>
        <label>
          Reference (optional)
          <input
            name="reference"
            maxLength={160}
            placeholder="Invoice number, customer or supplier"
            defaultValue={item?.reference}
          />
        </label>
        <div className="switch">
          {(['Netto', 'Brutto'] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={basis === b}
              className={basis === b ? 'selected' : ''}
              onClick={() => setBasis(b)}
            >
              {b} · {b === 'Netto' ? 'excl. VAT' : 'incl. VAT'}
            </button>
          ))}
        </div>
        <div className="fields">
          <label>
            {basis} (USD)
            <input
              name="amount"
              required
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <label>
            VAT rate (%)
            <input
              name="rate"
              required
              inputMode="decimal"
              placeholder="e.g. 0 or 19"
              value={vat}
              onChange={(e) => setVat(e.target.value)}
            />
          </label>
        </div>
        <div className="tax-preview" aria-live="polite">
          {['Netto', 'VAT', 'Brutto'].map((s, i) => (
            <div key={s}>
              {s}
              <b>{values ? money([values.net, values.vat, values.gross][i]) : '—'}</b>
            </div>
          ))}
        </div>
        <small>Use a separate entry for each service with a different VAT rate.</small>
        {error && (
          <span role="alert" className="late">
            {error}
          </span>
        )}
        <Actions text="Save transaction" onDelete={item ? () => commit() : undefined} />
      </form>
    </Modal>
  )
}
