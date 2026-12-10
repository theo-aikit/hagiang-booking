'use client'
import { useSyncExternalStore } from 'react'

/** Display data saved with each line. Prices here are a guide; the server prices the booking. */
type Common = { id: string; title: string; providerId: number; providerName: string; depositPercent: number | null }
export type RoomCartLine = Common & {
  kind: 'room'
  roomTypeId: number
  checkIn: string
  checkOut: string
  quantity: number
  /** Price of one room for the whole stay. */
  unitTotal: number
  href: string
}
export type BusCartLine = Common & {
  kind: 'bus'
  routeId: number
  cabinKind: string
  trip: 'one_way' | 'round_trip'
  direction: 'outbound' | 'return'
  day: string
  returnDay?: string
  persons: number
  personsPerCabin: number
  farePerCabin: number
  pickupPoints: string[]
  pickupPoint?: string
  href: string
}
export type CartLine = RoomCartLine | BusCartLine

const KEY = 'hg-cart-v1'
export const MAX_CART_LINES = 8
const listeners = new Set<() => void>()
let cache: CartLine[] | null = null
const EMPTY: CartLine[] = []

const DAY = /^\d{4}-\d{2}-\d{2}$/
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** Drop lines saved by an older version, edited by hand, or for dates that have passed. */
export const validLine = (l: unknown, today = todayVN()): l is CartLine => {
  if (!l || typeof l !== 'object') return false
  const x = l as Record<string, unknown>
  if (typeof x.id !== 'string' || typeof x.title !== 'string' || typeof x.href !== 'string' || !x.href.startsWith('/')) return false
  if (!isNum(x.providerId) || typeof x.providerName !== 'string') return false
  if (x.kind === 'room')
    return isNum(x.roomTypeId) && isNum(x.quantity) && isNum(x.unitTotal) && typeof x.checkIn === 'string' && DAY.test(x.checkIn) && x.checkIn >= today && typeof x.checkOut === 'string' && DAY.test(x.checkOut)
  if (x.kind === 'bus')
    return (
      isNum(x.routeId) && typeof x.cabinKind === 'string' && isNum(x.persons) && isNum(x.personsPerCabin) && isNum(x.farePerCabin) &&
      Array.isArray(x.pickupPoints) && x.pickupPoints.every((p) => typeof p === 'string') &&
      typeof x.day === 'string' && DAY.test(x.day) && x.day >= today
    )
  return false
}

const read = (): CartLine[] => {
  if (cache) return cache
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    cache = Array.isArray(v) ? v.filter((l) => validLine(l)) : []
  } catch {
    cache = []
  }
  return cache
}
const write = (lines: CartLine[]) => {
  cache = lines
  try {
    localStorage.setItem(KEY, JSON.stringify(lines))
  } catch {
    // Private mode or full storage: keep the cart in memory for this page.
  }
  listeners.forEach((l) => l())
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null
      cb()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export const useCart = (): CartLine[] => useSyncExternalStore(subscribe, read, () => EMPTY)

/** Adding the same room and dates (or the same bus trip) again replaces the earlier line. */
const sameItem = (a: CartLine, b: CartLine) =>
  a.kind === 'room' && b.kind === 'room'
    ? a.roomTypeId === b.roomTypeId && a.checkIn === b.checkIn && a.checkOut === b.checkOut
    : a.kind === 'bus' && b.kind === 'bus'
      ? a.routeId === b.routeId && a.cabinKind === b.cabinKind && a.trip === b.trip && a.direction === b.direction && a.day === b.day && a.returnDay === b.returnDay
      : false

export const cart = {
  add(line: Omit<RoomCartLine, 'id'> | Omit<BusCartLine, 'id'>): boolean {
    const lines = read().filter((l) => !sameItem(l, { ...line, id: '' } as CartLine))
    if (lines.length >= MAX_CART_LINES) return false
    write([...lines, { ...line, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` } as CartLine])
    return true
  },
  update(id: string, patch: Partial<RoomCartLine> | Partial<BusCartLine>) {
    write(read().map((l) => (l.id === id ? ({ ...l, ...patch } as CartLine) : l)))
  },
  remove(id: string) {
    write(read().filter((l) => l.id !== id))
  },
  clear() {
    write([])
  },
}

export const cabinsFor = (persons: number, perCabin: number) => Math.ceil(Math.max(1, persons) / Math.max(1, perCabin))
export const lineTotal = (l: CartLine) => (l.kind === 'room' ? l.unitTotal * l.quantity : l.farePerCabin * cabinsFor(l.persons, l.personsPerCabin))
export const lineDepositGuide = (l: CartLine) => Math.round((lineTotal(l) * (l.depositPercent ?? 0)) / 100 / 1000) * 1000

/** Open state of the quick-cart sheet, shared by the header button and "Add to cart". */
let sheetOpen = false
let opener: HTMLElement | null = null
const sheetListeners = new Set<() => void>()
export const cartSheet = {
  /** `from` is the control that opened the sheet; focus goes back to it on close. */
  set(open: boolean, from?: HTMLElement | null) {
    if (open) opener = from ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null)
    sheetOpen = open
    sheetListeners.forEach((l) => l())
  },
  takeOpener(): HTMLElement | null {
    const el = opener
    opener = null
    return el && el.isConnected ? el : null
  },
}
export const useCartSheet = (): boolean =>
  useSyncExternalStore(
    (cb) => {
      sheetListeners.add(cb)
      return () => sheetListeners.delete(cb)
    },
    () => sheetOpen,
    () => false,
  )
