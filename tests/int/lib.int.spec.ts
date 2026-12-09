import { describe, expect, it } from 'vitest'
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
