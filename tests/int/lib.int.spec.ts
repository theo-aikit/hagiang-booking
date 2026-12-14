import { afterEach, describe, expect, it } from 'vitest'
import { cabinFare, cabinsNeeded, quoteBus, tripLegs } from '@/lib/bus'
import { parseBusSearch } from '@/site/busSearch'
import { href, switchPath } from '@/site/i18n'
import { availableUnits, nightPrice, quoteStay } from '@/lib/pricing'
import { checkRange } from '@/lib/availability'
import { addDays, isWeekendNight, nightsBetween } from '@/lib/days'
import { bookingPrefix } from '@/collections/Bookings'
import { slugify } from '@/fields/slug'

describe('days', () => {
  it('adds days across month ends', () => {
    expect(addDays('2027-01-31', 1)).toBe('2027-02-01')
  })
  it('lists nights between check-in and check-out', () => {
    expect(nightsBetween('2027-01-01', '2027-01-04')).toEqual(['2027-01-01', '2027-01-02', '2027-01-03'])
  })
  it('treats Friday and Saturday nights as weekend', () => {
    expect(isWeekendNight('2027-01-08')).toBe(true) // Friday
    expect(isWeekendNight('2027-01-09')).toBe(true) // Saturday
    expect(isWeekendNight('2027-01-10')).toBe(false) // Sunday
  })
})

describe('booking code prefix', () => {
  it('uses HT for rooms, XC for buses, CB for mixed', () => {
    expect(bookingPrefix([{ kind: 'room' }, { kind: 'room' }])).toBe('HG-HT')
    expect(bookingPrefix([{ kind: 'bus' }])).toBe('HG-XC')
    expect(bookingPrefix([{ kind: 'bus' }, { kind: 'room' }])).toBe('HG-CB')
  })
})

describe('slugify', () => {
  it('strips Vietnamese diacritics and đ', () => {
    expect(slugify('[Mẫu] Nhà Sàn Du Già')).toBe('mau-nha-san-du-gia')
    expect(slugify('Đồng Văn')).toBe('dong-van')
  })
})

describe('pricing', () => {
  const room = { weekdayPrice: 400000, weekendPrice: 500000, holidayPrice: 700000, webDiscount: 20000 }
  const holidays = new Set(['2027-01-01'])
  it('picks override, holiday, weekend, weekday in that order and applies the web discount', () => {
    expect(nightPrice(room, '2027-01-05', holidays)).toEqual({ kind: 'weekday', listPrice: 400000, price: 380000 }) // Tue
    expect(nightPrice(room, '2027-01-08', holidays)).toEqual({ kind: 'weekend', listPrice: 500000, price: 480000 }) // Fri
    expect(nightPrice(room, '2027-01-01', holidays)).toEqual({ kind: 'holiday', listPrice: 700000, price: 680000 }) // Fri + holiday
    expect(nightPrice(room, '2027-01-01', holidays, 900000)).toEqual({ kind: 'override', listPrice: 900000, price: 880000 })
    expect(nightPrice(room, '2027-01-05', holidays, 0).price).toBe(0)
  })
  it('falls back to weekday when weekend or holiday prices are missing', () => {
    const plain = { weekdayPrice: 300000 }
    expect(nightPrice(plain, '2027-01-09', holidays).listPrice).toBe(300000)
    expect(nightPrice(plain, '2027-01-01', holidays).listPrice).toBe(300000)
    expect(nightPrice({ weekdayPrice: 300000, weekendPrice: 350000 }, '2027-01-01', holidays).listPrice).toBe(350000)
  })
  it('counts units left, treating closed or missing rows as none', () => {
    expect(availableUnits({ day: 'x', total: 5, held: 1, sold: 2 })).toBe(2)
    expect(availableUnits({ day: 'x', total: 5, held: 1, sold: 2, closed: true })).toBe(0)
    expect(availableUnits(undefined)).toBe(0)
  })
  it('quotes a stay and requires every night to have enough units', () => {
    const inv = new Map([
      ['2027-01-07', { day: '2027-01-07', total: 3 }],
      ['2027-01-08', { day: '2027-01-08', total: 3, sold: 2 }],
    ])
    const q = quoteStay(room, '2027-01-07', '2027-01-09', 1, holidays, inv)
    expect(q.total).toBe(380000 + 480000)
    expect(q.minAvailable).toBe(1)
    expect(q.bookable).toBe(true)
    expect(quoteStay(room, '2027-01-07', '2027-01-09', 2, holidays, inv).bookable).toBe(false)
    expect(quoteStay(room, '2027-01-07', '2027-01-10', 1, holidays, inv).bookable).toBe(false) // no row for the 9th
  })
})

describe('availability range', () => {
  const today = '2027-01-10'
  it('accepts a range inside the window', () => {
    expect(checkRange('2027-01-10', '2027-01-12', today)).toEqual({ ok: true, from: '2027-01-10', to: '2027-01-12' })
  })
  it('rejects past, reversed, too long, out-of-window or invalid ranges', () => {
    expect(checkRange('2027-01-09', '2027-01-12', today).ok).toBe(false)
    expect(checkRange('2027-01-12', '2027-01-12', today).ok).toBe(false)
    expect(checkRange('2027-01-10', '2027-03-20', today).ok).toBe(false)
    expect(checkRange('2027-06-01', '2027-07-20', today).ok).toBe(false)
    expect(checkRange('2027-02-30', '2027-03-02', today).ok).toBe(false)
    expect(checkRange(undefined, '2027-01-12', today).ok).toBe(false)
  })
})

describe('site paths', () => {
  it('keeps Vietnamese at the root and English under /en', () => {
    expect(href('vi')).toBe('/')
    expect(href('en')).toBe('/en')
    expect(href('vi', '/homestay/a')).toBe('/homestay/a')
    expect(href('en', '/homestay/a')).toBe('/en/homestay/a')
  })
})

describe('bus fares', () => {
  const cabin = { kind: 'double', personsPerCabin: 2, oneWayPrice: 600000, roundTripPrice: 1100000 }
  it('prices per cabin, one way or round trip, falling back to two one-way fares', () => {
    expect(cabinFare(cabin, 'one_way')).toBe(600000)
    expect(cabinFare(cabin, 'round_trip')).toBe(1100000)
    expect(cabinFare({ ...cabin, roundTripPrice: null }, 'round_trip')).toBe(1200000)
  })
  it('counts cabins needed for a group', () => {
    expect(cabinsNeeded(1, 2)).toBe(1)
    expect(cabinsNeeded(3, 2)).toBe(2)
    expect(cabinsNeeded(4, 1)).toBe(4)
  })
  it('needs enough cabins on every leg', () => {
    expect(quoteBus(cabin, 'one_way', 3, [2])).toMatchObject({ cabins: 2, total: 1200000, bookable: true })
    expect(quoteBus(cabin, 'round_trip', 3, [5, 1])).toMatchObject({ available: 1, bookable: false })
    expect(quoteBus(cabin, 'round_trip', 2, [5])).toMatchObject({ bookable: false }) // missing return leg
  })
  it('starts round trips outbound', () => {
    expect(tripLegs('round_trip', 'return', '2027-01-01', '2027-01-04')).toEqual([
      { direction: 'outbound', day: '2027-01-01' },
      { direction: 'return', day: '2027-01-04' },
    ])
    expect(tripLegs('one_way', 'return', '2027-01-01')).toEqual([{ direction: 'return', day: '2027-01-01' }])
  })
})

describe('bus search params', () => {
  const today = '2027-01-10'
  it('defaults to tomorrow, outbound, one way, 1 person', () => {
    expect(parseBusSearch({}, today)).toMatchObject({ trip: 'one_way', dir: 'outbound', day: '2027-01-11', n: 1, valid: true })
  })
  it('clamps people and rejects bad dates', () => {
    expect(parseBusSearch({ n: '999' }, today).n).toBe(20)
    expect(parseBusSearch({ n: 'abc' }, today).n).toBe(1)
    expect(parseBusSearch({ day: '2027-01-09' }, today)).toMatchObject({ day: '2027-01-11', valid: false })
    expect(parseBusSearch({ day: '2099-01-01' }, today).valid).toBe(false)
    expect(parseBusSearch({ trip: 'round_trip', day: '2027-01-12', ret: '2027-01-11' }, today)).toMatchObject({ ret: '2027-01-15', valid: false })
  })
  it('round trips return at least a day later', () => {
    expect(parseBusSearch({ trip: 'round_trip', day: '2027-01-12', ret: '2027-01-12' }, today).valid).toBe(false)
  })
  it('round trips always start outbound', () => {
    expect(parseBusSearch({ trip: 'round_trip', dir: 'return', day: '2027-01-12', ret: '2027-01-14' }, today)).toMatchObject({
      dir: 'outbound',
      ret: '2027-01-14',
      valid: true,
    })
  })
  it('ignores odd cabin kinds', () => {
    expect(parseBusSearch({ kind: '<script>' }, today).kind).toBeUndefined()
    expect(parseBusSearch({ kind: 'constructor' }, today).kind).toBeUndefined()
    expect(parseBusSearch({ kind: 'double' }, today).kind).toBe('double')
  })
})

describe('language switch paths', () => {
  it('translates the bus section and keeps the rest', () => {
    expect(switchPath('/xe-khach', 'en')).toBe('/en/bus')
    expect(switchPath('/en/bus/3', 'vi')).toBe('/xe-khach/3')
    expect(switchPath('/homestay/a', 'en')).toBe('/en/homestay/a')
    expect(switchPath('/en', 'vi')).toBe('/')
    expect(switchPath('/', 'en')).toBe('/en')
  })
})

describe('deployment environment (Cloudflare, #56)', () => {
  const saved = { ...process.env }
  const restore = () => {
    for (const k of ['APP_ENV', 'VERCEL_ENV', 'TURNSTILE_SECRET_KEY'] as const) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  }
  afterEach(restore)

  it('APP_ENV wins over VERCEL_ENV; staging counts as preview; unset in Node is development', async () => {
    const { appEnv } = await import('@/lib/env')
    delete process.env.APP_ENV
    delete process.env.VERCEL_ENV
    expect(appEnv()).toBe('development')
    process.env.VERCEL_ENV = 'production'
    expect(appEnv()).toBe('production')
    process.env.APP_ENV = 'staging'
    expect(appEnv()).toBe('preview')
    process.env.APP_ENV = 'production'
    expect(appEnv()).toBe('production')
  })

  it('a Worker with no APP_ENV counts as production (fails closed)', async () => {
    const { appEnv } = await import('@/lib/env')
    delete process.env.APP_ENV
    delete process.env.VERCEL_ENV
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Cloudflare-Workers' }, configurable: true })
    try {
      expect(appEnv()).toBe('production')
    } finally {
      if (desc) Object.defineProperty(globalThis, 'navigator', desc)
    }
  })

  it('Turnstile without a secret refuses on production (APP_ENV) and allows on staging', async () => {
    const { verifyTurnstile } = await import('@/lib/turnstile')
    delete process.env.TURNSTILE_SECRET_KEY
    delete process.env.VERCEL_ENV
    process.env.APP_ENV = 'production'
    expect(await verifyTurnstile('x', '1.2.3.4')).toBe(false)
    process.env.APP_ENV = 'staging'
    expect(await verifyTurnstile('x', '1.2.3.4')).toBe(true)
  })
})
