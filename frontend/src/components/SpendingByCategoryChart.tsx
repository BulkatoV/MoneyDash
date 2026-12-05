import { formatMoney } from '../money'

import type { CategoryTotal } from '@moneydash/shared'
import type { JSX } from 'react'

export function SpendingByCategoryChart({ spending }: { spending: CategoryTotal[] }): JSX.Element {
  const maximum = spending.reduce((largest, { amount }) => Math.max(largest, amount), 0)

  return (
    <figure className="chart">
      <figcaption id="spending-title">Расходы по категориям</figcaption>
      {maximum > 0 ? (
        <ol className="spending-chart" aria-labelledby="spending-title">
          {spending.map(({ category, amount }) => (
            <li className="spending-chart__row" key={category}>
              <span className="spending-chart__category">{category}</span>
              <span className="spending-chart__amount">{formatMoney(amount)}</span>
              <span className="spending-chart__track" aria-hidden="true">
                <span className="spending-chart__bar" style={{ width: `${amount / maximum * 100}%` }} />
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="muted">Расходов за выбранный период нет.</p>}
    </figure>
  )
}
