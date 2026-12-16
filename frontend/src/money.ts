const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0
})

export function formatMoney(kopecks: number): string {
  const absolute = Math.abs(Math.round(kopecks))
  const fraction = String(absolute % 100).padStart(2, '0')
  const amount = Math.trunc(absolute / 100)

  return rubles.format(`${kopecks < 0 && absolute ? '-' : ''}${amount}.${fraction}` as Intl.StringNumericLiteral)
}
