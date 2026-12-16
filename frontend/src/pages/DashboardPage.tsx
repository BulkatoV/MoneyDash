import { MetricCard } from '@moneydash/ui-library'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { requestApi, RequestError } from '../api'
import { DashboardFilters } from '../components/DashboardFilters'
import { SpendingByCategoryChart } from '../components/SpendingByCategoryChart'
import { StatusMessage } from '../components/StatusMessage'
import { TimelineChart } from '../components/TimelineChart'
import { formatMoney } from '../money'

import type { AnalyticsFilters, AnalyticsSummary, SummaryResponse } from '@moneydash/shared'
import type { JSX } from 'react'

export function DashboardPage(): JSX.Element {
  const { importId } = useParams()
  const [query] = useSearchParams()
  const filters: AnalyticsFilters = {
    from: query.get('from') ?? '',
    to: query.get('to') ?? '',
    category: query.get('category') ?? ''
  }

  if (!importId) {
    return (
      <>
        <div className="page-title"><h1>Обзор финансов</h1></div>
        <section className="panel" aria-labelledby="empty-dashboard-title">
          <h2 id="empty-dashboard-title">Операции ещё не загружены</h2>
          <p>Загрузите CSV, чтобы увидеть доходы, расходы и графики.</p>
          <Link className="action" to="/">Перейти к импорту</Link>
        </section>
      </>
    )
  }

  return <ImportedDashboard key={importId} importId={importId} search={query.toString()} filters={filters} />
}

interface ImportedDashboardProps {
  importId: string
  search: string
  filters: AnalyticsFilters
}

interface LoadedSummary {
  search: string
  data?: SummaryResponse
  error?: string
  missing?: boolean
}

function ImportedDashboard({ importId, search, filters }: ImportedDashboardProps): JSX.Element {
  const [result, setResult] = useState<LoadedSummary>()

  useEffect(() => {
    const controller = new AbortController()
    const path = `/api/imports/${encodeURIComponent(importId)}/summary`
    const url = search ? `${path}?${search}` : path

    void requestApi<SummaryResponse>(url, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ search, data })
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return

      const error = reason instanceof RequestError ? reason.message : 'Не удалось получить сводку. Проверьте, запущен ли сервер'
      const missing = reason instanceof RequestError && reason.status === 404

      setResult(previous => ({ search, data: previous?.data, error, missing }))
    })

    return () => controller.abort()
  }, [importId, search])

  const current = result?.search === search ? result : undefined

  if (current?.missing) {
    return (
      <section className="panel">
        <h1>Набор операций недоступен</h1>
        <p>Вернитесь на страницу импорта и загрузите CSV заново.</p>
        <Link className="action" to="/">Вернуться к импорту</Link>
      </section>
    )
  }

  return (
    <>
      <div className="page-title">
        <h1>Обзор финансов</h1>
        <p>Сводка по загруженным операциям</p>
      </div>
      {result?.data && <DashboardFilters filters={filters} categories={result.data.categories} />}
      {!current && <StatusMessage>Загружаем сводку…</StatusMessage>}
      {current?.error && <StatusMessage error>{current.error}</StatusMessage>}
      {current?.data && <Summary summary={current.data} />}
    </>
  )
}

function Summary({ summary }: { summary: AnalyticsSummary }): JSX.Element {
  return (
    <>
      <section aria-labelledby="totals-title">
        <h2 className="visually-hidden" id="totals-title">Итоги</h2>
        <div className="metrics-grid">
          <MetricCard title="Доходы" value={formatMoney(summary.income)} tone="positive" />
          <MetricCard title="Расходы" value={formatMoney(summary.expense)} tone="negative" />
          <MetricCard title="Разница" value={formatMoney(summary.balance)} />
        </div>
      </section>
      {summary.timeline.points.length > 0 ? (
        <section className="chart-grid" aria-label="Графики финансовых операций">
          <TimelineChart timeline={summary.timeline} />
          <SpendingByCategoryChart spending={summary.spending} />
        </section>
      ) : <StatusMessage>По выбранным фильтрам операций нет. Сбросьте фильтры, чтобы увидеть все операции.</StatusMessage>}
    </>
  )
}
