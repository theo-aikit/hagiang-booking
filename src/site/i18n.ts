export const LOCALES = ['vi', 'en'] as const
export type Locale = (typeof LOCALES)[number]

/** Vietnamese lives at "/", English at "/en". */
export const href = (locale: Locale, path = '/'): string => {
  const p = path.startsWith('/') ? path : `/${path}`
  if (locale === 'vi') return p
  return p === '/' ? '/en' : `/en${p}`
}

/** Sections whose first path segment differs by language (vi → en). Homestay pages share theirs. */
const SEGMENTS: Record<string, string> = { 'xe-khach': 'bus', 'gio-hang': 'cart', 'tra-cuu': 'lookup', 'cam-nang': 'guides', chang: 'stops', 'chinh-sach-bao-mat': 'privacy' }

export const cartPath = (locale: Locale): string => href(locale, locale === 'vi' ? '/gio-hang' : '/cart')
export const lookupPath = (locale: Locale): string => href(locale, locale === 'vi' ? '/tra-cuu' : '/lookup')
export const privacyPath = (locale: Locale): string => href(locale, locale === 'vi' ? '/chinh-sach-bao-mat' : '/privacy')

export const busPath = (locale: Locale, id?: number | string): string =>
  href(locale, `/${locale === 'vi' ? 'xe-khach' : 'bus'}${id !== undefined ? `/${id}` : ''}`)

/** Travel guide list, or one guide by slug (the slug is shared by both languages). */
export const guidePath = (locale: Locale, slug?: string): string =>
  href(locale, `/${locale === 'vi' ? 'cam-nang' : 'guides'}${slug ? `/${encodeURIComponent(slug)}` : ''}`)

/** One stop on the loop, by its area code (dong-van, meo-vac...). */
export const stopPath = (locale: Locale, code: string): string =>
  href(locale, `/${locale === 'vi' ? 'chang' : 'stops'}/${encodeURIComponent(code)}`)

/** The same page in the other language, translating the section segment when it differs. */
export const switchPath = (path: string, to: Locale): string => {
  const bare = path === '/en' ? '/' : path.startsWith('/en/') ? path.slice(3) : path
  const [, first = '', ...rest] = bare.split('/')
  const viFirst = Object.entries(SEGMENTS).find(([, en]) => en === first)?.[0] ?? first
  const seg = to === 'en' ? (SEGMENTS[viFirst] ?? viFirst) : viFirst
  return href(to, `/${[seg, ...rest].filter((x, i) => i > 0 || x).join('/')}`)
}

export const formatVND = (n: number, locale: Locale): string =>
  new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(n) + (locale === 'vi' ? 'đ' : ' VND')

/** Compact price for calendar cells: 450k, 1,2tr / 1.2M. */
export const formatShortVND = (n: number, locale: Locale): string => {
  if (Math.round(n / 1000) >= 1000) {
    const m = (Math.round(n / 100_000) / 10).toString()
    return locale === 'vi' ? `${m.replace('.', ',')}tr` : `${m}M`
  }
  return `${Math.round(n / 1000)}k`
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const monthLabel = (month: string, locale: Locale): string => {
  const [y, m] = month.split('-').map(Number)
  return locale === 'vi' ? `Tháng ${m}/${y}` : `${MONTHS_EN[m - 1]} ${y}`
}

export const dayLabel = (day: string, locale: Locale): string => {
  const [y, m, d] = day.split('-').map(Number)
  return locale === 'vi' ? `${d}/${m}/${y}` : `${MONTHS_EN[m - 1].slice(0, 3)} ${d}, ${y}`
}

const dict = {
  vi: {
    siteName: 'Hà Giang Booking',
    tagline: 'Đặt homestay dọc cung đường Hà Giang, xác nhận với chủ nhà trước khi cọc.',
    homestays: 'Homestay',
    buses: 'Xe khách',
    allAreas: 'Tất cả',
    loopTitle: 'Chọn chặng trên vòng cung',
    from: 'từ',
    perNight: '/đêm',
    noHomestays: 'Chưa có homestay ở chặng này. Chọn chặng khác hoặc xem tất cả.',
    seeAll: 'Xem tất cả homestay',
    rooms: 'Loại phòng',
    guests: (n: number) => `${n} khách`,
    roomsLeft: (n: number) => (n >= 5 ? 'còn 5+' : `còn ${n}`),
    soldOut: 'hết',
    breakfast: 'Có bữa sáng',
    calendarTitle: 'Giá và chỗ trống theo ngày',
    calendarFor: 'Đang xem lịch của',
    prevMonth: 'Tháng trước',
    nextMonth: 'Tháng sau',
    weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    legend: { busNone: 'Hết chỗ hoặc chưa mở bán', busDay: 'Còn chỗ', weekday: 'Ngày thường', weekend: 'Cuối tuần (tối T6, T7)', holiday: 'Ngày lễ', override: 'Giá riêng ngày này', none: 'Hết phòng hoặc chưa mở bán' },
    priceNote: 'Giá mỗi đêm cho một phòng (hoặc một giường dorm), đã trừ ưu đãi đặt trên web.',
    stayTitle: 'Tính giá cho chuyến đi',
    checkIn: 'Nhận phòng',
    checkOut: 'Trả phòng',
    quantity: 'Số phòng',
    showPrice: 'Xem giá',
    nights: (n: number) => `${n} đêm`,
    total: 'Tổng',
    notAvailable: 'Không đủ phòng trong các đêm này',
    available: (n: number) => (n >= 5 ? 'Còn chỗ cho cả chuyến' : `Còn ${n} chỗ cho cả chuyến`),
    stayError: 'Chọn ngày trả phòng sau ngày nhận phòng, tối đa 62 đêm, trong 180 ngày tới.',
    bookingSoon: 'Gửi yêu cầu miễn phí. Bạn chỉ cọc sau khi nhân viên xác nhận còn phòng.',
    deposit: (p: number) => `Cọc ${p}% chuyển thẳng cho chủ nhà sau khi được xác nhận.`,
    amenities: 'Tiện nghi',
    amenity: {
      wifi: 'Wi-Fi', breakfast: 'Bữa sáng', hot_water: 'Nước nóng', heater: 'Sưởi', air_conditioning: 'Điều hoà',
      parking: 'Chỗ để xe', motorbike_rental: 'Cho thuê xe máy', restaurant: 'Nhà hàng', mountain_view: 'View núi', pickup: 'Đón khách',
    } as Record<string, string>,
    demo: 'Dữ liệu mẫu',
    back: 'Tất cả homestay',
    switchLang: 'English',
    bus: {
      title: 'Xe khách Hà Nội ⇄ Hà Giang',
      lede: 'So sánh giờ chạy, loại cabin và giá của các nhà xe. Giá tính theo cabin; nhà xe xác nhận trước khi bạn cọc.',
      fromCity: 'Hà Nội',
      toCity: 'Hà Giang',
      outbound: 'Hà Nội → Hà Giang',
      returnDir: 'Hà Giang → Hà Nội',
      direction: 'Chiều đi',
      tripType: 'Loại vé',
      oneWay: 'Một chiều',
      roundTrip: 'Khứ hồi',
      departDay: 'Ngày đi',
      returnDay: 'Ngày về',
      persons: 'Số người',
      cabinKind: 'Loại cabin',
      allKinds: 'Tất cả',
      sort: 'Sắp xếp',
      sortTime: 'Giờ chạy',
      sortPrice: 'Giá thấp nhất',
      search: 'Tìm chuyến',
      departs: (t: string) => `Khởi hành ${t}`,
      hours: (h: number) => `khoảng ${String(h).replace('.', ',')} giờ`,
      kinds: { single: 'Cabin đơn', double: 'Cabin đôi', sleeper: 'Giường nằm', limousine: 'Limousine' } as Record<string, string>,
      fits: (n: number) => (n === 1 ? '1 người/cabin' : `${n} người/cabin`),
      perCabin: '/cabin',
      cabins: (n: number) => `${n} cabin`,
      total: 'Tổng',
      left: (n: number) => (n >= 5 ? 'Còn chỗ' : `Còn ${n} cabin`),
      soldOut: 'Hết chỗ',
      notEnough: (need: number) => `Không đủ ${need} cabin cho chuyến này`,
      noRoutes: 'Chưa có nhà xe chạy tuyến này. Thử đổi ngày hoặc chiều đi.',
      searchError: 'Chọn ngày đi từ hôm nay; ngày về không trước ngày đi; trong 180 ngày tới.',
      details: 'Xem chi tiết',
      pickup: 'Điểm đón',
      pickupFor: (city: string) => `Đón ở ${city}`,
      surcharge: (v: string) => `phụ thu ${v}/người`,
      noSurcharge: 'không phụ thu',
      noPickup: 'Nhà xe sẽ báo điểm đón khi xác nhận.',
      cabinsTitle: 'Loại cabin',
      roundTripPrice: 'khứ hồi',
      calendarTitle: 'Giá và chỗ trống theo ngày',
      calendarSubject: (kind: string, dir: string) => `${kind}, ${dir}`,
      priceNote: 'Giá một chiều cho một cabin. Giá khứ hồi xem ở phần tính giá.',
      quoteTitle: 'Tính giá chuyến xe',
      bookingSoon: 'Gửi yêu cầu miễn phí. Bạn chỉ cọc sau khi nhân viên xác nhận còn chỗ.',
      back: 'Tất cả chuyến xe',
      legRound: (a: string, b: string) => `Đi ${a}, về ${b}`,
      returnAt: (t: string) => `Chiều về ${t}`,
      noService: 'Nhà xe không chạy chiều này.',
      deposit: (p: number) => `Cọc ${p}% chuyển thẳng cho nhà xe sau khi được xác nhận.`,
    },
    footer: 'Đặt trực tiếp với homestay và nhà xe ở Hà Giang. Tiền cọc chuyển thẳng cho đối tác.',
  },
  en: {
    siteName: 'Ha Giang Booking',
    tagline: 'Book homestays along the Ha Giang Loop. Your host confirms before you pay a deposit.',
    homestays: 'Homestays',
    buses: 'Buses',
    allAreas: 'All',
    loopTitle: 'Pick a stop on the loop',
    from: 'from',
    perNight: '/night',
    noHomestays: 'No homestays at this stop yet. Pick another stop or see them all.',
    seeAll: 'See all homestays',
    rooms: 'Rooms',
    guests: (n: number) => (n === 1 ? '1 guest' : `${n} guests`),
    roomsLeft: (n: number) => (n >= 5 ? '5+ left' : `${n} left`),
    soldOut: 'full',
    breakfast: 'Breakfast included',
    calendarTitle: 'Prices and availability by night',
    calendarFor: 'Showing the calendar for',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    legend: { busNone: 'Full or not open yet', busDay: 'Available', weekday: 'Weekday', weekend: 'Weekend (Fri, Sat night)', holiday: 'Public holiday', override: 'Special price', none: 'Full or not open yet' },
    priceNote: 'Price per night for one room (or one dorm bed), with the online discount applied.',
    stayTitle: 'Price your stay',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    quantity: 'Rooms',
    showPrice: 'Show price',
    nights: (n: number) => (n === 1 ? '1 night' : `${n} nights`),
    total: 'Total',
    notAvailable: 'Not enough rooms on these nights',
    available: (n: number) => (n >= 5 ? 'Available for the whole stay' : `${n} left for the whole stay`),
    stayError: 'Pick a check-out date after check-in: at most 62 nights, within the next 180 days.',
    bookingSoon: 'Sending a request is free. You only pay a deposit after we confirm the room.',
    deposit: (p: number) => `A ${p}% deposit goes straight to the host after they confirm.`,
    amenities: 'Amenities',
    amenity: {
      wifi: 'Wi-Fi', breakfast: 'Breakfast', hot_water: 'Hot water', heater: 'Heater', air_conditioning: 'Air conditioning',
      parking: 'Parking', motorbike_rental: 'Motorbike rental', restaurant: 'Restaurant', mountain_view: 'Mountain view', pickup: 'Pickup',
    } as Record<string, string>,
    demo: 'Sample listing',
    back: 'All homestays',
    switchLang: 'Tiếng Việt',
    bus: {
      title: 'Buses between Hanoi and Ha Giang',
      lede: 'Compare departure times, cabin types and prices across operators. Prices are per cabin; the operator confirms before you pay a deposit.',
      fromCity: 'Hanoi',
      toCity: 'Ha Giang',
      outbound: 'Hanoi → Ha Giang',
      returnDir: 'Ha Giang → Hanoi',
      direction: 'Direction',
      tripType: 'Ticket',
      oneWay: 'One way',
      roundTrip: 'Round trip',
      departDay: 'Departure',
      returnDay: 'Return',
      persons: 'People',
      cabinKind: 'Cabin type',
      allKinds: 'All',
      sort: 'Sort by',
      sortTime: 'Departure time',
      sortPrice: 'Lowest price',
      search: 'Find buses',
      departs: (t: string) => `Departs ${t}`,
      hours: (h: number) => `about ${h} h`,
      kinds: { single: 'Single cabin', double: 'Double cabin', sleeper: 'Sleeper bed', limousine: 'Limousine' } as Record<string, string>,
      fits: (n: number) => (n === 1 ? '1 person per cabin' : `${n} people per cabin`),
      perCabin: '/cabin',
      cabins: (n: number) => (n === 1 ? '1 cabin' : `${n} cabins`),
      total: 'Total',
      left: (n: number) => (n >= 5 ? 'Available' : `${n} cabins left`),
      soldOut: 'Full',
      notEnough: (need: number) => `Not enough cabins (${need} needed) on this trip`,
      noRoutes: 'No operator runs this trip yet. Try another date or direction.',
      searchError: 'Pick a departure from today, a return on or after it, within the next 180 days.',
      details: 'See details',
      pickup: 'Pickup points',
      pickupFor: (city: string) => `Pickup in ${city}`,
      surcharge: (v: string) => `${v} extra per person`,
      noSurcharge: 'no surcharge',
      noPickup: 'The operator confirms the pickup point with you.',
      cabinsTitle: 'Cabin types',
      roundTripPrice: 'round trip',
      calendarTitle: 'Prices and availability by day',
      calendarSubject: (kind: string, dir: string) => `${kind}, ${dir}`,
      priceNote: 'One-way price for one cabin. See round-trip prices in the price form.',
      quoteTitle: 'Price your bus trip',
      bookingSoon: 'Sending a request is free. You only pay a deposit after we confirm your seats.',
      back: 'All buses',
      legRound: (a: string, b: string) => `Out ${a}, back ${b}`,
      returnAt: (t: string) => `Return ${t}`,
      noService: 'This operator does not run that direction.',
      deposit: (p: number) => `A ${p}% deposit goes straight to the operator after they confirm.`,
    },
    footer: 'Book directly with homestays and bus operators in Ha Giang. Deposits go straight to the host.',
  },
}

export type Dict = (typeof dict)['vi']

/** Cabin kind label; own keys only, so odd input never reads the object prototype. */
export const kindLabel = (locale: Locale, kind: string): string =>
  Object.hasOwn(dict[locale].bus.kinds, kind) ? dict[locale].bus.kinds[kind] : kind
export const t = (locale: Locale): Dict => dict[locale]
