import { addDays, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { isCabinKind, type TripType } from '@/lib/bus'
import type { Direction } from '@/lib/sku'
import { isValidDay } from '@/lib/validate'
import { firstParam } from './meta'

type SP = Record<string, string | string[] | undefined>

export const MAX_PERSONS = 20

export type BusSearch = {
  dir: Direction
  trip: TripType
  day: string
  ret?: string
  n: number
  kind?: string
  sort: 'time' | 'price'
  /** False when the dates the visitor sent were out of range; defaults are used instead. */
  valid: boolean
}

/** Read and clamp the bus search from query params. Round trips always start outbound. */
export const parseBusSearch = (sp: SP, today = todayVN()): BusSearch => {
  const last = addDays(today, INVENTORY_WINDOW_DAYS - 1)
  const trip: TripType = firstParam(sp.trip) === 'round_trip' ? 'round_trip' : 'one_way'
  const dir: Direction = trip === 'one_way' && firstParam(sp.dir) === 'return' ? 'return' : 'outbound'
  const n = Math.min(MAX_PERSONS, Math.max(1, Math.floor(Number(firstParam(sp.n))) || 1))
  const kind = firstParam(sp.kind)
  const sort = firstParam(sp.sort) === 'price' ? 'price' : 'time'
  const rawDay = firstParam(sp.day)
  const rawRet = firstParam(sp.ret)
  let valid = true
  // A round trip returns at least one day after it leaves, so it must leave before the last day.
  const lastDepart = trip === 'round_trip' ? addDays(last, -1) : last
  let day = addDays(today, 1)
  if (rawDay !== undefined) {
    if (isValidDay(rawDay) && rawDay >= today && rawDay <= lastDepart) day = rawDay
    else valid = false
  }
  let ret: string | undefined
  if (trip === 'round_trip') {
    ret = addDays(day, 3) <= last ? addDays(day, 3) : last
    if (rawRet !== undefined) {
      if (isValidDay(rawRet) && rawRet > day && rawRet <= last) ret = rawRet
      else valid = false
    }
  }
  return { dir, trip, day, ret, n, kind: isCabinKind(kind) ? kind : undefined, sort, valid }
}

export const busSearchQuery = (s: BusSearch, over: Partial<Record<string, string | number | undefined>> = {}): string => {
  const p = new URLSearchParams()
  const all: Record<string, string | number | undefined> = {
    trip: s.trip,
    dir: s.trip === 'one_way' ? s.dir : undefined,
    day: s.day,
    ret: s.trip === 'round_trip' ? s.ret : undefined,
    n: s.n,
    kind: s.kind,
    sort: s.sort === 'price' ? 'price' : undefined,
    ...over,
  }
  for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== '') p.set(k, String(v))
  return p.toString()
}
