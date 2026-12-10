export const LOCALES = ['vi', 'en'] as const
export type Locale = (typeof LOCALES)[number]

/** Vietnamese lives at "/", English at "/en". */
export const href = (locale: Locale, path = '/'): string => {
  const p = path.startsWith('/') ? path : `/${path}`
  if (locale === 'vi') return p
  return p === '/' ? '/en' : `/en${p}`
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
    legend: { weekday: 'Ngày thường', weekend: 'Cuối tuần (tối T6, T7)', holiday: 'Ngày lễ', override: 'Giá riêng ngày này', none: 'Hết phòng hoặc chưa mở bán' },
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
    stayError: 'Chọn ngày trả phòng sau ngày nhận phòng, trong 180 ngày tới.',
    bookingSoon: 'Gửi yêu cầu đặt phòng sẽ mở trong bản cập nhật tới. Bạn không phải trả tiền cho đến khi chủ nhà xác nhận còn phòng.',
    deposit: (p: number) => `Cọc ${p}% chuyển thẳng cho chủ nhà sau khi được xác nhận.`,
    amenities: 'Tiện nghi',
    amenity: {
      wifi: 'Wi-Fi', breakfast: 'Bữa sáng', hot_water: 'Nước nóng', heater: 'Sưởi', air_conditioning: 'Điều hoà',
      parking: 'Chỗ để xe', motorbike_rental: 'Cho thuê xe máy', restaurant: 'Nhà hàng', mountain_view: 'View núi', pickup: 'Đón khách',
    } as Record<string, string>,
    demo: 'Dữ liệu mẫu',
    back: 'Tất cả homestay',
    switchLang: 'English',
    footer: 'Đặt trực tiếp với homestay và nhà xe ở Hà Giang. Tiền cọc chuyển thẳng cho đối tác.',
  },
  en: {
    siteName: 'Ha Giang Booking',
    tagline: 'Book homestays along the Ha Giang Loop. Your host confirms before you pay a deposit.',
    homestays: 'Homestays',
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
    legend: { weekday: 'Weekday', weekend: 'Weekend (Fri, Sat night)', holiday: 'Public holiday', override: 'Special price', none: 'Full or not open yet' },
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
    stayError: 'Pick a check-out date after check-in, within the next 180 days.',
    bookingSoon: 'Booking requests open in the next update. You pay nothing until the host confirms your room.',
    deposit: (p: number) => `A ${p}% deposit goes straight to the host after they confirm.`,
    amenities: 'Amenities',
    amenity: {
      wifi: 'Wi-Fi', breakfast: 'Breakfast', hot_water: 'Hot water', heater: 'Heater', air_conditioning: 'Air conditioning',
      parking: 'Parking', motorbike_rental: 'Motorbike rental', restaurant: 'Restaurant', mountain_view: 'Mountain view', pickup: 'Pickup',
    } as Record<string, string>,
    demo: 'Sample listing',
    back: 'All homestays',
    switchLang: 'Tiếng Việt',
    footer: 'Book directly with homestays and bus operators in Ha Giang. Deposits go straight to the host.',
  },
}

export type Dict = (typeof dict)['vi']
export const t = (locale: Locale): Dict => dict[locale]
