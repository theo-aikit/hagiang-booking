/**
 * Demo data for local dev and preview deployments.
 * Every provider created here has isDemo = true and a name starting with "[Mẫu]".
 * Run: pnpm seed   (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD create the first admin)
 */
import { getPayload } from 'payload'
import config from '@payload-config'

const payload = await getPayload({ config })
const log = (m: string) => payload.logger.info(`[seed] ${m}`)

const findOne = async (collection: 'destinations' | 'providers' | 'cancellation-policies', field: string, value: string) => {
  const r = await payload.find({ collection, where: { [field]: { equals: value } }, limit: 1, depth: 0 })
  return r.docs[0]
}

// Admin user
const email = process.env.SEED_ADMIN_EMAIL
const password = process.env.SEED_ADMIN_PASSWORD
if (email && password) {
  const exists = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1 })
  if (!exists.docs.length) {
    await payload.create({ collection: 'users', data: { email, password, role: 'admin', name: 'Admin' } })
    log(`admin ${email} created`)
  }
}

// Destination
let destination = await findOne('destinations', 'slug', 'ha-giang')
if (!destination) {
  destination = await payload.create({
    collection: 'destinations',
    locale: 'vi',
    data: {
      name: 'Hà Giang',
      slug: 'ha-giang',
      summary: 'Cung đường đèo và cao nguyên đá ở cực Bắc Việt Nam.',
      areas: [
        { name: 'TP Hà Giang', code: 'ha-giang-city' },
        { name: 'Quản Bạ', code: 'quan-ba' },
        { name: 'Yên Minh', code: 'yen-minh' },
        { name: 'Du Già', code: 'du-gia' },
        { name: 'Đồng Văn', code: 'dong-van' },
        { name: 'Mèo Vạc', code: 'meo-vac' },
      ],
    },
  })
  await payload.update({
    collection: 'destinations',
    id: destination.id,
    locale: 'en',
    data: { name: 'Ha Giang', summary: 'Mountain passes and karst plateau in the far north of Vietnam.' },
  })
  log('destination Hà Giang created')
}

// Cancellation policy
let policy = await findOne('cancellation-policies', 'name', 'Tiêu chuẩn')
if (!policy) {
  policy = await payload.create({
    collection: 'cancellation-policies',
    data: {
      name: 'Tiêu chuẩn',
      summary: 'Hủy trước 14 ngày miễn phí; 4–13 ngày mất 50% đêm đầu; trong 3 ngày mất 100% đêm đầu.',
      rules: [
        { minDaysBefore: 14, feePercent: 0 },
        { minDaysBefore: 4, feePercent: 50 },
        { minDaysBefore: 0, feePercent: 100 },
      ],
    },
  })
}

// Fixed-date public holidays. Tết and Hùng Kings dates change yearly: add them in the admin.
for (const [day, name] of [
  ['2027-01-01', 'Tết Dương lịch'],
  ['2027-04-30', 'Ngày Giải phóng miền Nam'],
  ['2027-05-01', 'Quốc tế Lao động'],
  ['2027-09-02', 'Quốc khánh'],
]) {
  const found = await payload.find({ collection: 'holidays', where: { day: { equals: day } }, limit: 1 })
  if (!found.docs.length) await payload.create({ collection: 'holidays', data: { day, name } })
}

// Demo homestays. Every step is find-or-create, so a crashed run can simply be re-run.
// Inventory rows come from the RoomTypes / BusRoutes afterChange hooks (rolling 180-day window).
const homestays = [
  {
    name: '[Mẫu] Homestay Phố Cổ Đồng Văn',
    area: 'dong-van',
    geo: { lat: 23.2786, lng: 105.3614 },
    rooms: [
      { vi: 'Phòng đôi view phố cổ', en: 'Double room, old town view', capacity: 2, quantity: 4, weekdayPrice: 450000, weekendPrice: 600000, holidayPrice: 800000 },
      { vi: 'Giường dorm', en: 'Dorm bed', capacity: 1, quantity: 10, weekdayPrice: 150000, weekendPrice: 180000, holidayPrice: 250000, roomKind: 'dorm_bed' as const },
    ],
  },
  {
    name: '[Mẫu] Nhà Sàn Du Già',
    area: 'du-gia',
    geo: { lat: 22.9283, lng: 105.1915 },
    rooms: [
      { vi: 'Phòng gia đình 4 người', en: 'Family room for 4', capacity: 4, quantity: 2, weekdayPrice: 700000, weekendPrice: 850000, holidayPrice: 1000000 },
      { vi: 'Giường dorm nhà sàn', en: 'Stilt house dorm bed', capacity: 1, quantity: 12, weekdayPrice: 120000, weekendPrice: 150000, holidayPrice: 200000, roomKind: 'dorm_bed' as const },
    ],
  },
  {
    name: '[Mẫu] Homestay Thành Phố Hà Giang',
    area: 'ha-giang-city',
    geo: { lat: 22.8233, lng: 104.9836 },
    rooms: [
      { vi: 'Phòng đôi tiêu chuẩn', en: 'Standard double room', capacity: 2, quantity: 6, weekdayPrice: 350000, weekendPrice: 450000, holidayPrice: 600000 },
    ],
  },
]

const DEMO_BANK = { bankBin: '970436', accountNumber: '0000000000', accountName: 'DU LIEU MAU' }

for (const h of homestays) {
  let provider = await findOne('providers', 'name', h.name)
  if (!provider) {
    provider = await payload.create({
      collection: 'providers',
      data: {
        name: h.name,
        slug: '',
        type: 'homestay',
        isDemo: true,
        destination: destination.id,
        area: h.area,
        geo: h.geo,
        amenities: ['wifi', 'hot_water', 'motorbike_rental'],
        shortDescription: 'Dữ liệu mẫu để thử luồng đặt phòng.',
        depositPercent: 50,
        cancellationPolicy: policy.id,
        bank: DEMO_BANK,
      },
    })
    log(`homestay ${h.name} created`)
  }
  for (const r of h.rooms) {
    const found = await payload.find({
      collection: 'room-types',
      locale: 'vi',
      where: { and: [{ provider: { equals: provider.id } }, { name: { equals: r.vi } }] },
      limit: 1,
      depth: 0,
    })
    if (found.docs.length) continue
    const room = await payload.create({
      collection: 'room-types',
      locale: 'vi',
      data: {
        provider: provider.id,
        name: r.vi,
        capacity: r.capacity,
        quantity: r.quantity,
        roomKind: r.roomKind ?? 'private',
        weekdayPrice: r.weekdayPrice,
        weekendPrice: r.weekendPrice,
        holidayPrice: r.holidayPrice,
        breakfastIncluded: false,
      },
    })
    await payload.update({ collection: 'room-types', id: room.id, locale: 'en', data: { name: r.en } })
    log(`room ${r.vi} created`)
  }
}

// Demo bus operators and routes. Prices are per cabin.
const buses = [
  {
    operator: '[Mẫu] Nhà xe Cabin Hà Giang',
    route: '[Mẫu] Hà Nội ⇄ Hà Giang (cabin đêm)',
    outboundDeparture: '21:00',
    returnDeparture: '20:00',
    durationHours: 6,
    cabins: [
      { kind: 'single' as const, seatsPerTrip: 12, personsPerCabin: 1, oneWayPrice: 350000, roundTripPrice: 650000 },
      { kind: 'double' as const, seatsPerTrip: 10, personsPerCabin: 2, oneWayPrice: 600000, roundTripPrice: 1120000 },
    ],
    pickupPoints: [
      { province: 'Hà Nội', address: '[Mẫu] Phố cổ Hoàn Kiếm', surcharge: 0 },
      { province: 'Hà Nội', address: '[Mẫu] Bến xe Mỹ Đình', surcharge: 0 },
      { province: 'Hà Giang', address: '[Mẫu] Văn phòng nhà xe, TP Hà Giang', surcharge: 0 },
    ],
  },
  {
    operator: '[Mẫu] Nhà xe Limousine Đá Xanh',
    route: '[Mẫu] Hà Nội ⇄ Hà Giang (limousine ngày)',
    outboundDeparture: '07:30',
    returnDeparture: '13:00',
    durationHours: 6.5,
    cabins: [
      { kind: 'limousine' as const, seatsPerTrip: 9, personsPerCabin: 1, oneWayPrice: 300000, roundTripPrice: 560000 },
      { kind: 'sleeper' as const, seatsPerTrip: 20, personsPerCabin: 1, oneWayPrice: 250000 },
    ],
    pickupPoints: [
      { province: 'Hà Nội', address: '[Mẫu] Nhà hát Lớn', surcharge: 0 },
      { province: 'Hà Nội', address: '[Mẫu] Sân bay Nội Bài', surcharge: 100000 },
      { province: 'Hà Giang', address: '[Mẫu] Bến xe Hà Giang', surcharge: 0 },
    ],
  },
]

for (const bdef of buses) {
  let op = await findOne('providers', 'name', bdef.operator)
  if (!op) {
    op = await payload.create({
      collection: 'providers',
      data: {
        name: bdef.operator,
        slug: '',
        type: 'bus_operator',
        isDemo: true,
        destination: destination.id,
        area: 'ha-giang-city',
        depositPercent: 50,
        bank: DEMO_BANK,
      },
    })
    log(`bus operator ${bdef.operator} created`)
  }
  const found = await payload.find({ collection: 'bus-routes', where: { name: { equals: bdef.route } }, limit: 1, depth: 0 })
  if (!found.docs.length) {
    await payload.create({
      collection: 'bus-routes',
      data: {
        name: bdef.route,
        operator: op.id,
        origin: 'Hà Nội',
        destinationName: 'Hà Giang',
        outboundDeparture: bdef.outboundDeparture,
        returnDeparture: bdef.returnDeparture,
        durationHours: bdef.durationHours,
        cabins: bdef.cabins,
        pickupPoints: bdef.pickupPoints,
      },
    })
    log(`bus route ${bdef.route} created`)
  }
}

log('done')
process.exit(0)
