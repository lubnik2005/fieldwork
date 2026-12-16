export type Allocation = { name: string; cents: number }
export type Budget = { totalCents: number; allocations: Allocation[] }
export type DraftRow = { name: string; amount: string }
const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const money = (cents: number) => formatter.format(cents / 100)
export const amountText = (cents: number) => (cents ? (cents / 100).toFixed(2) : '')
// Leave enough precision for cent-exact display after dividing by 100.
const validCents = (value: number) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 99_999_999_999_999
export function parseMoney(value: string) {
  const raw = value.trim().replace(/^\$\s*/, '')
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)) return null
  const [whole, fraction = ''] = raw.replaceAll(',', '').split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return validCents(cents) ? cents : null
}
export function allocated(budget: Budget) {
  return budget.allocations.reduce((sum, line) => sum + line.cents, 0)
}
export function budgetError(budget: Budget): string {
  if (!budget || !validCents(budget.totalCents) || !budget.totalCents)
    return 'Enter a positive project budget in USD.'
  if (!Array.isArray(budget.allocations)) return 'Missing categories.'
  const names = new Set<string>()
  for (const line of budget.allocations) {
    if (!line || typeof line.name !== 'string' || !line.name.trim() || line.name.length > 80)
      return 'Give each category a name.'
    const key = line.name.trim().toLowerCase()
    if (names.has(key)) return 'Use a different name for each category.'
    names.add(key)
    if (!validCents(line.cents)) return 'Enter a nonnegative amount with up to two decimal places.'
  }
  const sum = allocated(budget)
  if (!Number.isSafeInteger(sum)) return 'Allocations exceed the project budget.'
  return sum > budget.totalCents
    ? 'Over budget by ' + money(sum - budget.totalCents) + '. Reduce allocations or raise the budget.'
    : ''
}
export function readBudget(total: string, rows: DraftRow[]) {
  const budget: Budget = {
    totalCents: parseMoney(total) ?? 0,
    allocations: rows.map((row) => ({
      name: row.name.trim(),
      cents: row.amount.trim() ? (parseMoney(row.amount) ?? -1) : 0,
    })),
  }
  const error =
    total.trim() && parseMoney(total) === null
      ? 'Enter a valid budget with up to two decimal places.'
      : budgetError(budget)
  return { budget, error }
}
