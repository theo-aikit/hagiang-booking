import { isWeekendNight, nightsBetween } from './days'

export type PriceKind = 'weekday' | 'weekend' | 'holiday' | 'override'

export type RoomPricing = {
  weekdayPrice: number
  weekendPrice?: number | null
  holidayPrice?: number | null
  webDiscount?: number | null
}

/** The inventory fields that matter to a guest. held/sold never leave the server. */
export type InventoryDay = {
  day: string
  total: number
  held?: number | null
  sold?: number | null
  closed?: boolean | null
  priceOverride?: number | null
}

export type NightQuote = {
  day: string
  kind: PriceKind
  /** Listed price before the web discount. */
  listPrice: number
  /** What the guest pays per unit for this night. */
  price: number
  /** Units still bookable; 0 when closed, sold out or outside the inventory window. */
  available: number
}

/**
 * Price of one night. Order: inventory priceOverride, holiday, weekend (Fri/Sat night), weekday.
 * Weekend and holiday fall back to the weekday price when not set. The web discount applies to
 * every kind, overrides included, and never takes the price below 0.
 */
export const nightPrice = (
  room: RoomPricing,
  day: string,
  holidays: ReadonlySet<string>,
  priceOverride?: number | null,
): { kind: PriceKind; listPrice: number; price: number } => {
  let kind: PriceKind = 'weekday'
  let listPrice = room.weekdayPrice
  if (typeof priceOverride === 'number') {
    kind = 'override'
    listPrice = priceOverride
  } else if (holidays.has(day)) {
    kind = 'holiday'
    listPrice = room.holidayPrice ?? room.weekendPrice ?? room.weekdayPrice
  } else if (isWeekendNight(day)) {
    kind = 'weekend'
    listPrice = room.weekendPrice ?? room.weekdayPrice
  }
  return { kind, listPrice, price: Math.max(0, listPrice - (room.webDiscount ?? 0)) }
}

/**
 * Units shown to guests are capped, so exact stock (and with it held + sold) stays private.
 * Bookability is always decided on the real count, server side.
 */
export const SHOWN_UNITS_CAP = 5
export const shownUnits = (available: number): number => Math.min(available, SHOWN_UNITS_CAP)

export const availableUnits = (row: InventoryDay | undefined): number =>
  !row || row.closed ? 0 : Math.max(0, row.total - (row.held ?? 0) - (row.sold ?? 0))

/** Per-night quotes for every day in [from, to). */
export const quoteNights = (
  room: RoomPricing,
  days: string[],
  holidays: ReadonlySet<string>,
  inventory: ReadonlyMap<string, InventoryDay>,
): NightQuote[] =>
  days.map((day) => {
    const row = inventory.get(day)
    return { day, ...nightPrice(room, day, holidays, row?.priceOverride), available: availableUnits(row) }
  })

export type StayQuote = {
  nights: NightQuote[]
  quantity: number
  total: number
  /** Fewest units free on any night of the stay. */
  minAvailable: number
  bookable: boolean
}

export const quoteStay = (
  room: RoomPricing,
  checkIn: string,
  checkOut: string,
  quantity: number,
  holidays: ReadonlySet<string>,
  inventory: ReadonlyMap<string, InventoryDay>,
): StayQuote => {
  const nights = quoteNights(room, nightsBetween(checkIn, checkOut), holidays, inventory)
  const minAvailable = nights.length ? Math.min(...nights.map((n) => n.available)) : 0
  return {
    nights,
    quantity,
    total: nights.reduce((sum, n) => sum + n.price, 0) * quantity,
    minAvailable,
    bookable: nights.length > 0 && quantity > 0 && minAvailable >= quantity,
  }
}
