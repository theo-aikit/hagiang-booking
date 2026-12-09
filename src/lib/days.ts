/** Date helpers working on "YYYY-MM-DD" strings in Vietnam local time. */
export const VN_TZ = 'Asia/Ho_Chi_Minh'

export const todayVN = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ }).format(new Date())

export const addDays = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 0 = Sunday … 6 = Saturday */
export const weekday = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay()

/** Friday and Saturday nights are priced as weekend. */
export const isWeekendNight = (day: string): boolean => [5, 6].includes(weekday(day))

export const nightsBetween = (checkIn: string, checkOut: string): string[] => {
  const out: string[] = []
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d)
  return out
}
