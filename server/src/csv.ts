import Papa from 'papaparse'

import type { ApiError, Transaction } from '@moneydash/shared'

const requiredColumns = ['date', 'type', 'category', 'amount']

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false

  const date = new Date(value)

  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function parseTransactions(csv: string): Transaction[] | ApiError {
  const operations: Transaction[] = []
  const totals = { income: 0, expense: 0 }
  let columns: string[] | undefined
  let error: ApiError | undefined
  let cursor = 0
  let row = 1

  if (!csv.trim()) return { message: 'CSV-файл пуст' }

  Papa.parse<string[]>(csv, {
    delimiter: ',',
    step(result, parser) {
      const startRow = row
      const record = csv.slice(cursor, result.meta.cursor)

      row += (record.match(/\r\n|\n|\r/g) ?? []).length
      cursor = result.meta.cursor

      if (result.errors.length) {
        error = { message: 'Нарушен формат CSV. Проверьте кавычки и разделители', row: startRow }
      } else if (!columns) {
        const names = result.data.map(value => value.trim())

        if (new Set(names).size !== names.length || requiredColumns.some(name => !names.includes(name))) {
          error = { message: 'Заголовок должен содержать уникальные столбцы date, type, category и amount', row: startRow }
        }

        columns = names
      } else if (record.trim()) {
        if (result.data.length !== columns.length) {
          error = { message: 'Количество полей отличается от заголовка', row: startRow }
        } else {
          const operation = readTransaction(columns, result.data)

          if (typeof operation === 'string') {
            error = { message: operation, row: startRow }
          } else if (!Number.isSafeInteger(totals[operation.type] + operation.amount)) {
            error = { message: 'Общая сумма операций превышает точность расчёта в копейках', row: startRow }
          } else {
            totals[operation.type] += operation.amount
            operations.push(operation)
          }
        }
      }

      if (error) parser.abort()
    }
  })

  if (error) return error

  return operations.length ? operations : { message: 'CSV должен содержать хотя бы одну операцию' }
}

function readTransaction(columns: string[], fields: string[]): Transaction | string {
  const date = fields[columns.indexOf('date')].trim()
  const type = fields[columns.indexOf('type')].trim()
  const category = fields[columns.indexOf('category')].trim()
  const amountText = fields[columns.indexOf('amount')].trim()
  const description = fields[columns.indexOf('description')]

  if (!isCalendarDate(date)) return 'Укажите существующую дату в формате YYYY-MM-DD'
  if (type !== 'income' && type !== 'expense') return 'Тип операции должен быть income или expense'
  if (!category) return 'Укажите категорию операции'
  if (!/^\d+(?:\.\d{1,2})?$/.test(amountText)) return 'Укажите положительную сумму с точкой и максимум двумя знаками после неё'

  const [whole, fraction = ''] = amountText.split('.')
  const amount = Number(whole + fraction.padEnd(2, '0'))

  if (!Number.isSafeInteger(amount) || amount <= 0) return 'Укажите положительную сумму в пределах точности расчёта в копейках'

  return { date, type, category, amount, description }
}
