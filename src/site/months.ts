/** Month strings are "YYYY-MM" (Vietnam time, like days). */
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
export const monthOf = (day: string) => day.slice(0, 7)
export const nextMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}
export const prevMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}
