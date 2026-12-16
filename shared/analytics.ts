export interface Transaction {
  date: string
  type: 'income' | 'expense'
  category: string
  amount: number
  description?: string
}

export interface AnalyticsFilters {
  from: string
  to: string
  category: string
}

export interface MonthlyTotals {
  month: string
  income: number
  expense: number
}

export interface CategoryTotal {
  category: string
  amount: number
}

export type TimelineScale = 'day' | 'half-month' | 'season' | 'year'

export interface TimelinePoint {
  date: string
  income: number
  expense: number
}

export interface OperationsTimeline {
  scale: TimelineScale
  points: TimelinePoint[]
}

export interface AnalyticsSummary {
  income: number
  expense: number
  balance: number
  monthly: MonthlyTotals[]
  timeline: OperationsTimeline
  spending: CategoryTotal[]
}

export interface SummaryResponse extends AnalyticsSummary {
  categories: string[]
}

export interface ImportResponse {
  importId: string
}

export interface ApiError {
  message: string
  row?: number
}

export function getCategories(operations: readonly Transaction[]): string[] {
  return [...new Set(operations.map(({ category }) => category))].sort((a, b) => a.localeCompare(b, 'ru'))
}

export function summarize(operations: readonly Transaction[], filters: AnalyticsFilters): AnalyticsSummary {
  const months = new Map<string, MonthlyTotals>()
  const days = new Map<string, TimelinePoint>()
  const categories = new Map<string, number>()
  let first = ''
  let last = ''
  let income = 0
  let expense = 0

  for (const { date, category, amount, type } of operations) {
    if ((filters.from && date < filters.from) ||
        (filters.to && date > filters.to) ||
        (filters.category && category !== filters.category)) {
      continue
    }

    const month = date.slice(0, 7)
    const monthly = months.get(month) ?? { month, income: 0, expense: 0 }
    const daily = days.get(date) ?? { date, income: 0, expense: 0 }

    monthly[type] += amount
    months.set(month, monthly)
    daily[type] += amount
    days.set(date, daily)
    if (!first || date < first) first = date
    if (date > last) last = date

    if (type === 'income') {
      income += amount
    } else {
      expense += amount
      categories.set(category, (categories.get(category) ?? 0) + amount)
    }
  }

  return {
    income,
    expense,
    balance: income - expense,
    monthly: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    timeline: createTimeline(days, filters.from || first, filters.to || last),
    spending: [...categories].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
  }
}

function monthsAfter(date: Date, count: number): Date {
  const limit = new Date(date)

  limit.setUTCMonth(date.getUTCMonth() + count + 1, 0)
  limit.setUTCDate(Math.min(date.getUTCDate(), limit.getUTCDate()))

  return limit
}

function periodStart(date: Date, scale: TimelineScale): Date {
  const start = new Date(date)
  const month = date.getUTCMonth()

  switch (scale) {
  case 'day':
    break
  case 'half-month':
    start.setUTCDate(date.getUTCDate() < 15 ? 1 : 15)
    break
  case 'season':
    start.setUTCMonth(month - (month + 1) % 3, 1)
    break
  case 'year':
    start.setUTCMonth(0, 1)
    break
  }

  return start
}

function nextPeriod(date: Date, scale: TimelineScale): void {
  switch (scale) {
  case 'day':
    date.setUTCDate(date.getUTCDate() + 1)
    break
  case 'half-month':
    if (date.getUTCDate() === 1) date.setUTCDate(15)
    else date.setUTCMonth(date.getUTCMonth() + 1, 1)
    break
  case 'season':
    date.setUTCMonth(date.getUTCMonth() + 3)
    break
  case 'year':
    date.setUTCFullYear(date.getUTCFullYear() + 1)
    break
  }
}

function createTimeline(days: ReadonlyMap<string, TimelinePoint>, from: string, to: string): OperationsTimeline {
  if (days.size === 0) return { scale: 'day', points: [] }

  const start = new Date(from)
  const end = new Date(to)
  const lastDailyDate = new Date(start)
  let scale: TimelineScale = 'year'

  lastDailyDate.setUTCDate(start.getUTCDate() + 29)

  if (end <= lastDailyDate) scale = 'day'
  else if (end <= monthsAfter(start, 12)) scale = 'half-month'
  else if (end <= monthsAfter(start, 120)) scale = 'season'

  const periods = new Map<string, TimelinePoint>()
  const cursor = periodStart(start, scale)

  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10)

    periods.set(date, { date, income: 0, expense: 0 })
    nextPeriod(cursor, scale)
  }

  for (const [date, amounts] of days) {
    const key = periodStart(new Date(date), scale).toISOString().slice(0, 10)
    const point = periods.get(key)

    if (point) {
      point.income += amounts.income
      point.expense += amounts.expense
    }
  }

  return { scale, points: [...periods.values()] }
}
