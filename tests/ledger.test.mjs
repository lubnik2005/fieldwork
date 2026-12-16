import test from 'node:test'
import assert from 'node:assert/strict'
import { rateValue, breakdown, totals, validTransactions } from '../src/ledger.ts'
test('manual VAT rates and cent rounding', () => {
  assert.equal(rateValue('7,75'), 775)
  assert.equal(rateValue('0'), 0)
  for (const s of ['', '-1', '100.01', '1.111']) assert.equal(rateValue(s), null)
  assert.deepEqual(breakdown({ amount: 5, rate: 1000, basis: 'Netto' }), { net: 5, vat: 1, gross: 6 })
  assert.deepEqual(breakdown({ amount: 10000, rate: 1900, basis: 'Brutto' }), {
    net: 8403,
    vat: 1597,
    gross: 10000,
  })
})
test('mixed cash flow and VAT', () => {
  const rows = [
    { amount: 10000, rate: 1900, direction: 'Income', basis: 'Netto' },
    { amount: 5350, rate: 700, direction: 'Expense', basis: 'Brutto' },
    { amount: 300, rate: 0, direction: 'Expense', basis: 'Netto' },
  ].map((t, i) => ({ ...t, id: String(i), date: '2026-03-01', service: 'Labor', reference: '' }))
  assert.ok(validTransactions(rows))
  assert.deepEqual(totals(rows).balance, { net: 4700, vat: 1550, gross: 6250 })
  assert.equal(validTransactions([...rows, rows[0]]), false)
})
