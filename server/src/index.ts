import { randomUUID } from 'node:crypto'
import { buffer } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'

import { getCategories, summarize } from '@moneydash/shared'
import express from 'express'

import { isCalendarDate, parseTransactions } from './csv.ts'

import type { ApiError, ImportResponse, SummaryResponse, Transaction } from '@moneydash/shared'
import type { Response } from 'express'

interface ImportedData {
  operations: Transaction[]
  categories: string[]
}

const app = express()
const host = '127.0.0.1'
const port = 3000
const webRoot = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))
const imports = new Map<string, ImportedData>()

app.use('/api', (_request, response, next) => {
  response.set('Cache-Control', 'no-store')
  next()
})

app.post('/api/imports', async (request, response: Response<ImportResponse | ApiError>) => {
  if (!request.is('text/csv')) {
    response.status(415).json({ message: 'Отправьте файл в формате text/csv' })

    return
  }

  let csv: string

  try {
    csv = new TextDecoder('utf-8', { fatal: true }).decode(await buffer(request))
  } catch {
    if (!response.destroyed) response.status(400).json({ message: 'Не удалось прочитать файл. Проверьте кодировку UTF-8' })

    return
  }

  const operations = parseTransactions(csv)

  if (!Array.isArray(operations)) {
    response.status(400).json(operations)

    return
  }

  const importId = randomUUID()

  imports.set(importId, { operations, categories: getCategories(operations) })
  response.status(201).json({ importId })
})

app.get('/api/imports/:importId/summary', (request, response: Response<SummaryResponse | ApiError>) => {
  const dataset = imports.get(request.params.importId)
  const { from = '', to = '', category = '' } = request.query

  if (!dataset) {
    response.status(404).json({ message: 'Импорт не найден' })

    return
  }

  if (typeof from !== 'string' || typeof to !== 'string' || typeof category !== 'string' ||
      (from && !isCalendarDate(from)) || (to && !isCalendarDate(to))) {
    response.status(400).json({ message: 'Укажите по одному значению для каждого фильтра и даты в формате YYYY-MM-DD' })

    return
  }

  if (from && to && from > to) {
    response.status(400).json({ message: 'Дата начала позже даты окончания' })

    return
  }

  response.json({ ...summarize(dataset.operations, { from, to, category }), categories: dataset.categories })
})
app.use('/api', (_request, response: Response<ApiError>) => {
  response.status(404).json({ message: 'Эндпоинт не найден' })
})
app.use(express.static(webRoot))
app.get('/{*path}', (_request, response) => {
  response.sendFile('index.html', { root: webRoot })
})
app.listen(port, host, () => console.log(`MoneyDash: http://${host}:${port}`))
