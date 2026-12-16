import { parseMoney } from './allocations.ts'
export type Transaction = {
  id: string
  date: string
  service: string
  reference: string
  direction: 'Income' | 'Expense'
  basis: 'Netto' | 'Brutto'
  amount: number
  rate: number
}
export function rateValue(text: string) {
  const value = text.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null
  const rate = parseMoney(value)
  return rate !== null && rate <= 10000 ? rate : null
}
export function breakdown({ amount, rate, basis }: Pick<Transaction, 'amount' | 'rate' | 'basis'>) {
  const denominator = BigInt(basis === 'Netto' ? 10000 : 10000 + rate)
  // Round once to the nearest cent, then derive the other amount by subtraction or addition.
  const part = Number(
    (BigInt(amount) * BigInt(basis === 'Netto' ? rate : 10000) + denominator / 2n) / denominator,
  )
  const net = basis === 'Netto' ? amount : part
  const gross = basis === 'Brutto' ? amount : net + part
  return { net, vat: gross - net, gross }
}
export function validTransactions(items: Transaction[]) {
  return (
    Array.isArray(items) &&
    items.every(
      (t) =>
        t &&
        typeof t.id === 'string' &&
        !!t.id &&
        typeof t.service === 'string' &&
        !!t.service.trim() &&
        typeof t.reference === 'string' &&
        typeof t.date === 'string' &&
        /^\d{4}-\d\d-\d\d$/.test(t.date) &&
        Number.isFinite(Date.parse(t.date)) &&
        ['Income', 'Expense'].includes(t.direction) &&
        ['Netto', 'Brutto'].includes(t.basis) &&
        Number.isSafeInteger(t.rate) &&
        t.rate >= 0 &&
        t.rate <= 10000 &&
        Number.isSafeInteger(t.amount) &&
        t.amount > 0 &&
        t.amount <= 99999999999999,
    ) &&
    new Set(items.map((t) => t.id)).size === items.length &&
    Number.isSafeInteger(items.reduce((sum, t) => sum + breakdown(t).gross, 0))
  )
}
export function totals(items: Transaction[]) {
  const income = { net: 0, vat: 0, gross: 0 },
    expense = { ...income }
  for (const t of items) {
    const row = t.direction === 'Income' ? income : expense
    const { net, vat, gross } = breakdown(t)
    row.net += net
    row.vat += vat
    row.gross += gross
  }
  return {
    income,
    expense,
    balance: {
      net: income.net - expense.net,
      vat: income.vat - expense.vat,
      gross: income.gross - expense.gross,
    },
  }
}
