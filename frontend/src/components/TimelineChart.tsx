import { Chart } from '@moneydash/ui-library'

import { formatMoney } from '../money'

import type { OperationsTimeline, TimelineScale } from '@moneydash/shared'
import type { JSX } from 'react'

const titles: Record<TimelineScale, string> = {
  day: 'Доходы и расходы по дням',
  'half-month': 'Доходы и расходы по половинам месяца',
  season: 'Доходы и расходы по сезонам',
  year: 'Доходы и расходы по годам'
}

export function TimelineChart({ timeline: { scale, points } }: { timeline: OperationsTimeline }): JSX.Element {
  const multipleYears = points[0]?.date.slice(0, 4) !== points.at(-1)?.date.slice(0, 4)
  const labelInterval = scale === 'day' && points.length > 15 ? 2 : 1
  const labels = points.map(({ date }) => date.split('-').reverse().join('.'))

  return (
    <Chart
      title={titles[scale]}
      labels={labels}
      xAxisLabels={labels.map((label, index) => (
        index % labelInterval === 0 ? label.slice(0, 5) + (multipleYears ? `.${label.slice(-2)}` : '') : undefined
      ))}
      minXAxisSlotWidth={scale === 'day' ? 64 / labelInterval : 105}
      series={[
        { label: 'Доходы', values: points.map(({ income }) => income) },
        { label: 'Расходы', values: points.map(({ expense }) => expense) }
      ]}
      formatValue={formatMoney}
    />
  )
}
