import { beforeEach, expect, jest, test } from '@jest/globals'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useRoutes } from 'react-router'

import { TimelineChart } from './components/TimelineChart'
import { routes } from './router'

import type { JSX } from 'react'

const fetchMock = jest.fn<typeof fetch>()

Object.defineProperty(globalThis, 'fetch', { configurable: true, value: fetchMock })

beforeEach(() => {
  fetchMock.mockReset()
})

function apiResponse(status: number, body: object): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => 'application/json' },
    json: async () => body
  } as Response
}

function TestRoutes(): JSX.Element | null {
  return useRoutes(routes)
}

test.each([
  { path: '/', title: 'Импорт операций' },
  { path: '/missing', title: 'Страница не найдена' }
])('показывает страницу $path', ({ path, title }) => {
  render(<MemoryRouter initialEntries={[path]}><TestRoutes /></MemoryRouter>)
  expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
})

test('открывает пустой дашборд и возвращает к импорту', () => {
  render(<MemoryRouter><TestRoutes /></MemoryRouter>)

  expect(screen.getByRole('button', { name: 'Загрузить CSV' })).toBeDisabled()
  fireEvent.click(screen.getByRole('link', { name: 'Дашборд' }))
  expect(screen.getByRole('heading', { name: 'Операции ещё не загружены' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Итоги' })).not.toBeInTheDocument()
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('link', { name: 'Перейти к импорту' }))
  expect(screen.getByRole('heading', { name: 'Импорт операций' })).toBeInTheDocument()
})

test('показывает имя выбранного CSV и убирает его после очистки поля', () => {
  render(<MemoryRouter><TestRoutes /></MemoryRouter>)

  const input = screen.getByLabelText('Файл с операциями')
  const file = new File(['date,type,category,amount'], 'operations.csv', { type: 'text/csv' })

  fireEvent.change(input, { target: { files: [file] } })
  expect(screen.getByRole('status')).toHaveTextContent('Выбран файл «operations.csv».')

  fireEvent.change(input, { target: { files: [] } })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()

  fireEvent.change(input, { target: { files: null } })
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('показывает ошибку в строке CSV, позволяет повторить импорт и открывает загруженную сводку', async () => {
  const summary = {
    income: 10010, expense: 250, balance: 9760,
    monthly: [{ month: '2025-01', income: 10010, expense: 0 }, { month: '2026-01', income: 0, expense: 250 }],
    timeline: { scale: 'season', points: [{ date: '2024-12-01', income: 10010, expense: 0 }, { date: '2025-12-01', income: 0, expense: 250 }] },
    spending: [{ category: 'Продукты', amount: 250 }],
    categories: ['Зарплата', 'Продукты']
  }

  fetchMock
    .mockResolvedValueOnce(apiResponse(400, { message: 'Некорректная дата', row: 3 }))
    .mockResolvedValueOnce(apiResponse(201, { importId: 'csv-id' }))
    .mockResolvedValueOnce(apiResponse(200, summary))
    .mockResolvedValueOnce(apiResponse(200, { ...summary, income: 0, balance: -250, timeline: { scale: 'day', points: [{ date: '2026-01-07', income: 0, expense: 250 }] } }))

  render(<MemoryRouter><TestRoutes /></MemoryRouter>)

  const input = screen.getByLabelText('Файл с операциями')
  const button = screen.getByRole('button', { name: 'Загрузить CSV' })
  const file = new File(['date,type,category,amount'], 'operations.csv', { type: 'text/csv' })

  expect(button).toBeDisabled()
  fireEvent.change(input, { target: { files: [file] } })
  fireEvent.click(button)
  expect(await screen.findByRole('alert')).toHaveTextContent('Строка 3: Некорректная дата')
  expect(screen.getByRole('heading', { name: 'Импорт операций' })).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/imports', expect.objectContaining({ method: 'POST', body: file }))

  fireEvent.click(button)
  await screen.findByRole('heading', { name: 'Итоги' })
  expectTotal('Доходы', '100,1')
  expectTotal('Разница', '97,6')
  const spending = screen.getByRole('list', { name: 'Расходы по категориям' })

  expect(within(spending).getByRole('listitem')).toHaveTextContent(/Продукты\s*2,5\s*₽/)
  const chart = within(screen.getByRole('img', { name: 'Доходы и расходы по сезонам' }))

  expect(chart.getByText('01.12.24', { selector: 'text' })).toBeInTheDocument()
  expect(chart.getByText('01.12.25', { selector: 'text' })).toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Категория'), { target: { value: 'Продукты' } })
  fireEvent.click(screen.getByRole('button', { name: 'Применить' }))
  await screen.findByRole('heading', { name: 'Итоги' })
  expectTotal('Разница', '-2,5')
  expect(screen.getByRole('img', { name: 'Доходы и расходы по дням' })).toBeInTheDocument()
  expect(fetchMock.mock.lastCall?.[0]).toBe(`/api/imports/csv-id/summary?${new URLSearchParams({ category: 'Продукты' })}`)
})

test.each([[15, 15, '15.11'], [16, 8, '15.11'], [30, 15, '29.11']])(
  'за %i дней показывает %i подписей и сохраняет все точки',
  (days, count, lastLabel) => {
    const points = Array.from({ length: days }, (_, index) => ({
      date: `2026-11-${String(index + 1).padStart(2, '0')}`,
      income: index,
      expense: 0
    }))

    render(<TimelineChart timeline={{ scale: 'day', points }} />)

    const plot = screen.getByRole('img', { name: 'Доходы и расходы по дням' })
    const labels = plot.querySelectorAll('text[text-anchor="middle"]')

    expect(labels).toHaveLength(count)
    expect(labels[0]).toHaveTextContent('01.11')
    expect(labels[count - 1]).toHaveTextContent(lastLabel)
    expect(plot.querySelectorAll('circle')).toHaveLength(days * 2)
    expect(plot.querySelector('circle:nth-child(3) title')).toHaveTextContent('02.11.2026')
  }
)

test.each(['/dashboard/missing', '/dashboard/demo'])('предлагает импортировать CSV для недоступного набора %s', async path => {
  fetchMock.mockResolvedValueOnce(apiResponse(404, { message: 'Импорт не найден' }))

  render(<MemoryRouter initialEntries={[path]}><TestRoutes /></MemoryRouter>)

  expect(await screen.findByRole('heading', { name: 'Набор операций недоступен' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Вернуться к импорту' })).toHaveAttribute('href', '/')
})

function expectTotal(title: string, amount: string): void {
  const totals = within(screen.getByRole('region', { name: 'Итоги' }))
  const card = totals.getByRole('heading', { name: title }).closest('article')

  expect(card?.textContent?.replace(/\s/g, '')).toBe(`${title}${amount}₽`)
}

const fullSummary = { income: 10000000, expense: 7400000, balance: 2600000, monthly: [], timeline: { scale: 'day', points: [] }, spending: [], categories: ['Жильё'] }
const filteredSummary = { ...fullSummary, income: 0, balance: -7400000 }

test('пересчитывает сводку по периоду и категории, проверяет даты и сбрасывает фильтры', async () => {
  fetchMock
    .mockResolvedValueOnce(apiResponse(200, fullSummary))
    .mockResolvedValueOnce(apiResponse(200, filteredSummary))
    .mockResolvedValueOnce(apiResponse(200, fullSummary))

  render(<MemoryRouter initialEntries={['/dashboard/csv-id']}><TestRoutes /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Итоги' })

  fireEvent.change(screen.getByLabelText('Дата начала'), { target: { value: '2026-02-10' } })
  fireEvent.change(screen.getByLabelText('Дата окончания'), { target: { value: '2026-03-10' } })
  fireEvent.change(screen.getByLabelText('Категория'), { target: { value: 'Жильё' } })
  fireEvent.click(screen.getByRole('button', { name: 'Применить' }))
  await screen.findByRole('heading', { name: 'Итоги' })
  expectTotal('Доходы', '0')
  expectTotal('Расходы', '74000')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expectTotal('Разница', '-74000')

  fireEvent.change(screen.getByLabelText('Дата начала'), { target: { value: '2026-03-11' } })
  fireEvent.click(screen.getByRole('button', { name: 'Применить' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Дата начала должна быть раньше')
  expectTotal('Расходы', '74000')

  fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }))
  await screen.findByRole('heading', { name: 'Итоги' })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Дата начала')).toHaveValue('')
  expect(screen.getByLabelText('Дата окончания')).toHaveValue('')
  expect(screen.getByLabelText('Категория')).toHaveValue('')
  expectTotal('Доходы', '100000')
})

test('показывает нулевые итоги и сообщение для пустой выборки', async () => {
  fetchMock.mockResolvedValueOnce(apiResponse(200, { ...fullSummary, income: 0, expense: 0, balance: 0 }))

  render(<MemoryRouter initialEntries={['/dashboard/csv-id?from=2026-12-01']}><TestRoutes /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Итоги' })

  expectTotal('Доходы', '0')
  expectTotal('Расходы', '0')
  expectTotal('Разница', '0')
  expect(screen.getByRole('status')).toHaveTextContent('По выбранным фильтрам операций нет.')
  expect(screen.queryByRole('img')).not.toBeInTheDocument()
})

test('восстанавливает полную сводку при отправке формы с отсутствующими полями', async () => {
  fetchMock
    .mockResolvedValueOnce(apiResponse(200, filteredSummary))
    .mockResolvedValueOnce(apiResponse(200, fullSummary))

  render(<MemoryRouter initialEntries={['/dashboard/csv-id?to=2026-01-31']}><TestRoutes /></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Итоги' })
  expectTotal('Доходы', '0')

  const dateFrom = screen.getByLabelText<HTMLInputElement>('Дата начала')
  const dateTo = screen.getByLabelText<HTMLInputElement>('Дата окончания')
  const category = screen.getByLabelText<HTMLSelectElement>('Категория')

  dateFrom.disabled = true
  dateTo.disabled = true
  category.disabled = true
  fireEvent.click(screen.getByRole('button', { name: 'Применить' }))

  await screen.findByRole('heading', { name: 'Итоги' })
  expectTotal('Доходы', '100000')
  expect(screen.getByLabelText('Дата окончания')).toHaveValue('')
})
