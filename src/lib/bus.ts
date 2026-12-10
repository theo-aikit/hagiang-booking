import type { Direction } from './sku'

export type TripType = 'one_way' | 'round_trip'

export const CABIN_KINDS = ['single', 'double', 'sleeper', 'limousine'] as const
export type CabinKind = (typeof CABIN_KINDS)[number]
export const isCabinKind = (v: unknown): v is CabinKind => typeof v === 'string' && (CABIN_KINDS as readonly string[]).includes(v)

export type CabinPricing = {
  kind: string
  personsPerCabin: number
  oneWayPrice: number
  roundTripPrice?: number | null
}

/**
 * Price of one cabin for the trip. Round trip uses roundTripPrice and falls back to
 * two one-way fares when the operator has no round-trip price.
 */
export const cabinFare = (cabin: CabinPricing, trip: TripType): number =>
  trip === 'round_trip' ? (cabin.roundTripPrice ?? cabin.oneWayPrice * 2) : cabin.oneWayPrice

/** Cabins needed to seat `persons` people (one unit of inventory = one cabin). */
export const cabinsNeeded = (persons: number, personsPerCabin: number): number =>
  Math.ceil(Math.max(1, persons) / Math.max(1, personsPerCabin))

export type BusQuote = {
  kind: string
  personsPerCabin: number
  cabins: number
  /** Per cabin, for the whole trip (one way or both ways). */
  farePerCabin: number
  total: number
  /** Fewest cabins free over the legs of the trip (outbound day, and return day for round trips). */
  available: number
  bookable: boolean
}

export const quoteBus = (cabin: CabinPricing, trip: TripType, persons: number, legAvailability: number[]): BusQuote => {
  const cabins = cabinsNeeded(persons, cabin.personsPerCabin)
  const farePerCabin = cabinFare(cabin, trip)
  const available = legAvailability.length ? Math.min(...legAvailability) : 0
  return {
    kind: cabin.kind,
    personsPerCabin: cabin.personsPerCabin,
    cabins,
    farePerCabin,
    total: farePerCabin * cabins,
    available,
    bookable: legAvailability.length === (trip === 'round_trip' ? 2 : 1) && available >= cabins,
  }
}

/** Legs of a trip: one-way travels in `direction`; a round trip always goes outbound first, then returns. */
export const tripLegs = (
  trip: TripType,
  direction: Direction,
  day: string,
  returnDay?: string,
): { direction: Direction; day: string }[] =>
  trip === 'round_trip' && returnDay
    ? [
        { direction: 'outbound', day },
        { direction: 'return', day: returnDay },
      ]
    : [{ direction, day }]
