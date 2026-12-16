import { expect, test } from '@jest/globals'
import { render, screen } from '@testing-library/react'

import { Chart } from '../Chart/Chart'

const labels = ['Январь', 'Февраль']
const series = [{ label: 'Доходы', values: [10, 20] }, { label: 'Расходы', values: [7, 9] }]

test('показывает две линии, точки и легенду', () => {
  render(<Chart title="Динамика" labels={labels} series={series} />)

  const plot = screen.getByRole('img', { name: 'Динамика' })

  expect(plot.querySelectorAll('polyline')).toHaveLength(2)
  expect(plot.querySelectorAll('circle')).toHaveLength(4)
  expect(screen.getByRole('list', { name: 'Ряды данных' })).toHaveTextContent('Расходы')
})

test('показывает столбцы и подсказки', () => {
  render(<Chart title="Расходы" labels={labels} series={[series[1]]} mode="bar" />)

  const plot = screen.getByRole('img', { name: 'Расходы' })

  expect(plot.querySelectorAll('rect')).toHaveLength(2)
  expect(plot.querySelector('rect title')).toHaveTextContent('Январь · Расходы: 7')
})

test('прореживает подписи длинного ряда и сохраняет точки с подсказками', () => {
  const months = Array.from({ length: 24 }, (_, index) => `Месяц ${index + 1}`)
  const income = { label: 'Доходы', values: months.map((_, index) => index + 1) }

  render(<Chart title="Динамика за два года" labels={months} series={[income]} maxXAxisLabels={5} />)

  const plot = screen.getByRole('img', { name: 'Динамика за два года' })
  const axisLabels = [...plot.querySelectorAll('text[text-anchor="middle"]')].map(label => label.textContent)

  expect(axisLabels).toEqual(['Месяц 1', 'Месяц 6', 'Месяц 11', 'Месяц 16', 'Месяц 24'])
  expect(plot.querySelectorAll('circle')).toHaveLength(24)
  expect(plot.querySelectorAll('circle title')[1]).toHaveTextContent('Месяц 2 · Доходы: 2')
})

test('показывает пустое состояние', () => {
  render(<Chart title="Расходы" labels={[]} series={[]} />)
  expect(screen.getByText('Нет данных для отображения')).toBeInTheDocument()
})
