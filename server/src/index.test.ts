import { once } from 'node:events'
import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeAll, expect, jest, test } from '@jest/globals'
import express from 'express'

import type { Express } from 'express'
import type { Server } from 'node:http'

const webRoot = await mkdtemp(join(tmpdir(), 'moneydash-test-'))
const index = join(webRoot, 'index.html')
const css = join(webRoot, 'test.css')
const html = '<html><body>MoneyDash test application</body></html>'
const header = 'date,type,category,amount,description'
let server: Server | undefined
let url: string

jest.unstable_mockModule('node:url', () => ({ fileURLToPath: () => webRoot }))

afterAll(async () => {
  jest.restoreAllMocks()

  if (server?.listening) {
    server.close()
    await once(server, 'close')
  }

  await Promise.allSettled([unlink(index), unlink(css)])
  await rmdir(webRoot)
})

beforeAll(async () => {
  await Promise.all([writeFile(index, html), writeFile(css, 'body { color: black }')])

  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined)
  const listen = jest.spyOn(express.application, 'listen').mockImplementation(function (this: Express, ...args: unknown[]): Server {
    const callback = args[2] as () => void

    server = createServer(this).listen(0, '127.0.0.1', callback)

    return server
  })

  await import('./index')
  expect(listen).toHaveBeenCalledWith(3000, '127.0.0.1', expect.any(Function))

  if (!server) throw new Error('HTTP server did not start')
  if (!server.listening) await once(server, 'listening')

  const address = server.address()

  if (!address || typeof address === 'string') throw new Error('Expected a TCP address')

  url = `http://127.0.0.1:${address.port}`
  expect(log).toHaveBeenCalledWith('MoneyDash: http://127.0.0.1:3000')
})

function upload(body: string | Uint8Array<ArrayBuffer>): Promise<Response> {
  return fetch(`${url}/api/imports`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
    body
  })
}

test('отдаёт файлы сборки и маршруты React, а для неизвестного API возвращает JSON', async () => {
  const [asset, page, api] = await Promise.all([
    fetch(`${url}/test.css`),
    fetch(`${url}/dashboard/csv-id`),
    fetch(`${url}/api/unknown`)
  ])

  expect(asset.status).toBe(200)
  expect(await asset.text()).toBe('body { color: black }')
  expect(page.status).toBe(200)
  expect(await page.text()).toBe(html)
  expect(api.status).toBe(404)
  expect(await api.json()).toEqual({ message: 'Эндпоинт не найден' })
})

test('импортирует CSV больше 1 МиБ и считает сводку по набору и по фильтрам', async () => {
  const csv = [
    `\uFEFF${header}`,
    '2026-02-01,expense,Продукты,2.50,"Магазин, касса"',
    `2026-01-05,income,Зарплата,100.10,${'x'.repeat(1024 * 1024)}`,
    '2026-01-05,expense,Продукты,1.05,',
    '2026-01-31,expense,Досуг,0.10,',
    ''
  ].join('\r\n')
  const imported = await upload(csv)

  expect(imported.status).toBe(201)

  const { importId } = await imported.json() as { importId: string }
  const path = `${url}/api/imports/${importId}/summary`
  const full = await fetch(path)

  expect(full.status).toBe(200)
  expect(full.headers.get('cache-control')).toBe('no-store')
  expect(await full.json()).toEqual({
    income: 10010, expense: 365, balance: 9645,
    monthly: [{ month: '2026-01', income: 10010, expense: 115 }, { month: '2026-02', income: 0, expense: 250 }],
    timeline: { scale: 'day', points: expect.arrayContaining([
      { date: '2026-01-05', income: 10010, expense: 105 },
      { date: '2026-01-06', income: 0, expense: 0 },
      { date: '2026-02-01', income: 0, expense: 250 }
    ]) },
    spending: [{ category: 'Продукты', amount: 355 }, { category: 'Досуг', amount: 10 }],
    categories: ['Досуг', 'Зарплата', 'Продукты']
  })

  const query = new URLSearchParams({ from: '2026-01-05', to: '2026-01-05', category: 'Продукты' })
  const filtered = await fetch(`${path}?${query}`)
  const empty = await fetch(`${path}?from=2026-12-01`)

  expect(await filtered.json()).toMatchObject({
    income: 0, expense: 105, balance: -105,
    monthly: [{ month: '2026-01', income: 0, expense: 105 }],
    timeline: { scale: 'day', points: [{ date: '2026-01-05', income: 0, expense: 105 }] },
    spending: [{ category: 'Продукты', amount: 105 }],
    categories: ['Досуг', 'Зарплата', 'Продукты']
  })
  expect(await empty.json()).toMatchObject({ income: 0, expense: 0, balance: 0, monthly: [], timeline: { points: [] }, spending: [] })

  for (const filters of ['from=2026-02-01&to=2026-01-31', 'from=2026-02-29', 'category=a&category=b']) {
    expect((await fetch(`${path}?${filters}`)).status).toBe(400)
  }

  const missing = await fetch(`${url}/api/imports/expired/summary`)

  expect(missing.status).toBe(404)
  expect(await missing.json()).toEqual({ message: 'Импорт не найден' })
})

test('выбирает календарный шаг и сохраняет суммы по всем периодам', async () => {
  const imported = await upload([
    header,
    '2026-02-14,income,Тест,2,',
    '2026-02-15,expense,Тест,1,',
    '2026-03-01,income,Тест,4,'
  ].join('\n'))
  const { importId } = await imported.json() as { importId: string }
  const path = `${url}/api/imports/${importId}/summary`
  const cases = [
    { to: '2026-03-02', scale: 'day', dates: ['2026-02-01', '2026-02-02', '2026-03-02'], count: 30 },
    { to: '2026-03-03', scale: 'half-month', dates: ['2026-02-01', '2026-02-15', '2026-03-01'], count: 3 },
    { to: '2027-02-01', scale: 'half-month', dates: ['2026-02-01', '2026-02-15', '2026-03-01'], count: 25 },
    { to: '2036-02-01', scale: 'season', dates: ['2025-12-01', '2026-03-01', '2026-06-01', '2026-09-01', '2026-12-01'], count: 41 },
    { to: '2036-02-02', scale: 'year', dates: ['2026-01-01', '2027-01-01'], count: 11 }
  ]

  for (const { to, scale, dates, count } of cases) {
    const response = await fetch(`${path}?from=2026-02-01&to=${to}`)
    const { timeline } = await response.json() as import('@moneydash/shared').SummaryResponse

    expect(timeline.scale).toBe(scale)
    expect(timeline.points).toHaveLength(count)
    expect(timeline.points.map(point => point.date)).toEqual(expect.arrayContaining(dates))
    expect(timeline.points.reduce((sum, point) => sum + point.income, 0)).toBe(600)
    expect(timeline.points.reduce((sum, point) => sum + point.expense, 0)).toBe(100)

    if (scale === 'half-month') {
      expect(timeline.points.slice(0, 3)).toEqual([
        { date: '2026-02-01', income: 200, expense: 0 },
        { date: '2026-02-15', income: 0, expense: 100 },
        { date: '2026-03-01', income: 400, expense: 0 }
      ])
    }
  }
})

test.each([
  ['', undefined],
  ['date,type,category', 1],
  [header, undefined],
  [`${header}\n2026-02-29,income,Зарплата,100,`, 2],
  [`${header}\n2026-01-01,other,Зарплата,100,`, 2],
  [`${header}\n2026-01-01,income,,100,`, 2],
  [`${header}\n2026-01-01,income,Зарплата,1.001,`, 2],
  [`${header}\n2026-01-01,income,Зарплата,0,`, 2],
  [`${header}\n2026-01-01,income,Зарплата,100`, 2],
  [`${header}\n2026-01-01,income,Зарплата,100,"открытая строка`, 2],
  [`${header}\r\n2024-02-29,income,Зарплата,1.05,"строка 1\r\nстрока 2"\r\n\r\n2026-02-01,expense,Продукты,-2,`, 5],
  [`${header}\n2026-01-01,income,Зарплата,90071992547409.91,\n2026-01-02,income,Зарплата,0.01,`, 3]
])('отклоняет некорректный CSV %# и указывает строку ошибки', async (csv, row) => {
  const response = await upload(csv)
  const error = await response.json() as { message: string, row?: number, importId?: string }

  expect(response.status).toBe(400)
  expect(error.message).toBeTruthy()
  expect(error.row).toBe(row)
  expect(error.importId).toBeUndefined()
})

test('отклоняет другой Content-Type и файл не в UTF-8', async () => {
  const wrongType = await fetch(`${url}/api/imports`, { method: 'POST', body: 'text' })
  const wrongEncoding = await upload(Uint8Array.of(0xff))

  expect(wrongType.status).toBe(415)
  expect(wrongEncoding.status).toBe(400)
  expect(await wrongEncoding.json()).toMatchObject({ message: expect.stringContaining('UTF-8') })
})
