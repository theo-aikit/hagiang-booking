/**
 * Demo data for local dev and preview deployments.
 * Every provider created here has isDemo = true and a name starting with "[Mẫu]".
 * Run: pnpm seed   (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD create the first admin)
 */
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Destination } from '@/payload-types'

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

// Short intro per stop (stop pages, Day 6). Only fills empty summaries, so edits in the admin stay.
const STOP_SUMMARIES: Record<string, [string, string]> = {
  'ha-giang-city': ['Điểm xuất phát của vòng cung: thuê xe máy, đổi tiền, mua đồ ấm trước khi lên đèo.', 'Where the loop starts: rent a bike, get cash and warm clothes before the passes.'],
  'quan-ba': ['Cổng Trời Quản Bạ và núi Đôi Cô Tiên, chặng đầu tiên lên cao nguyên đá.', 'Heaven Gate and the Twin Mountains, the first climb onto the stone plateau.'],
  'yen-minh': ['Rừng thông và những khúc cua dài, chỗ nghỉ chân giữa Quản Bạ và Đồng Văn.', 'Pine forest and long bends, a resting point between Quan Ba and Dong Van.'],
  'du-gia': ['Thung lũng xanh, thác Du Già và đường đất nhỏ, ít khách hơn vòng chính.', 'A green valley with a waterfall and small dirt roads, quieter than the main loop.'],
  'dong-van': ['Phố cổ Đồng Văn, cột cờ Lũng Cú và dinh họ Vương, chặng nhiều homestay nhất.', 'Dong Van old quarter, Lung Cu flag tower and the Vuong palace: the busiest stop.'],
  'meo-vac': ['Đèo Mã Pì Lèng và sông Nho Quế, đoạn đường đẹp nhất vòng cung.', 'Ma Pi Leng pass above the Nho Que river, the most dramatic stretch of the loop.'],
}
// Read each language without fallback, so English is only filled where it is really empty.
const destId = destination.id
const [viDest, enDest] = await Promise.all(
  (['vi', 'en'] as const).map((locale) => payload.findByID({ collection: 'destinations', id: destId, locale, fallbackLocale: false, depth: 0 })),
)
const viAreas = (viDest as Destination).areas ?? []
const enById = new Map(((enDest as Destination).areas ?? []).map((a) => [a.id, a.summary]))
const missing = viAreas.some((a) => STOP_SUMMARIES[a.code] && (!a.summary || !enById.get(a.id)))
if (missing) {
  for (const [i, locale] of (['vi', 'en'] as const).entries()) {
    await payload.update({
      collection: 'destinations',
      id: destId,
      locale,
      data: {
        areas: viAreas.map((a) => {
          const current = locale === 'vi' ? a.summary : enById.get(a.id)
          return { id: a.id, name: a.name, code: a.code, summary: current || STOP_SUMMARIES[a.code]?.[i] || null }
        }),
      },
    })
  }
  log('stop summaries added')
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

// Demo guides (Day 6). Lexical documents built by hand: headings, paragraphs, a list.
type LexChild = Record<string, unknown>
const txt = (text: string, format = 0): LexChild => ({ type: 'text', text, format, detail: 0, mode: 'normal', style: '', version: 1 })
const block = (type: string, children: LexChild[], extra: Record<string, unknown> = {}): LexChild => ({ type, children, direction: 'ltr', format: '', indent: 0, version: 1, ...extra })
const para = (text: string) => block('paragraph', [txt(text)], { textFormat: 0, textStyle: '' })
const h2 = (text: string) => block('heading', [txt(text)], { tag: 'h2' })
const list = (items: string[]) =>
  block('list', items.map((it, i) => block('listitem', [txt(it)], { value: i + 1 })), { listType: 'bullet', start: 1, tag: 'ul' })
const doc = (children: LexChild[]) => ({ root: { type: 'root', children, direction: 'ltr', format: '', indent: 0, version: 1 } })

const GUIDES: {
  slug: string
  category: 'guide' | 'attraction' | 'itinerary' | 'food'
  area?: string
  vi: { title: string; excerpt: string; content: LexChild[] }
  en: { title: string; excerpt: string; content: LexChild[] }
}[] = [
  {
    slug: 'mau-lich-trinh-ha-giang-3-ngay-2-dem',
    category: 'itinerary',
    area: 'dong-van',
    vi: {
      title: '[Mẫu] Lịch trình vòng cung Hà Giang 3 ngày 2 đêm',
      excerpt: 'Đi xe đêm từ Hà Nội, ngủ Đồng Văn và Du Già, về kịp chuyến xe tối ngày thứ ba.',
      content: [
        para('Bài mẫu để thử trang cẩm nang. Lịch trình dưới đây hợp với người đi xe máy có kinh nghiệm hoặc thuê easy rider.'),
        h2('Ngày 1: Hà Giang – Quản Bạ – Đồng Văn'),
        para('Xuống xe đêm lúc sáng sớm, ăn sáng và nhận xe máy ở thành phố. Lên Cổng Trời Quản Bạ, nghỉ trưa ở Yên Minh, chiều tới Đồng Văn.'),
        h2('Ngày 2: Đồng Văn – Mã Pì Lèng – Du Già'),
        para('Sáng đi Lũng Cú, trưa qua đèo Mã Pì Lèng, chiều xuống thung lũng Du Già. Đoạn này đường hẹp, nên đi trước 16 giờ.'),
        h2('Ngày 3: Du Già – Hà Giang'),
        para('Tắm thác Du Già buổi sáng, về thành phố trả xe và lên xe đêm về Hà Nội.'),
        h2('Cần chuẩn bị'),
        list(['Bằng lái xe máy và mũ bảo hiểm tốt', 'Áo ấm, áo mưa (trên đèo lạnh hơn dưới thành phố)', 'Tiền mặt cho các chặng ít cây ATM']),
      ],
    },
    en: {
      title: '[Demo] Ha Giang Loop in 3 days and 2 nights',
      excerpt: 'Night bus from Hanoi, nights in Dong Van and Du Gia, back in time for the evening bus on day three.',
      content: [
        para('A demo post for trying the guides pages. This plan suits experienced riders or travellers with an easy rider.'),
        h2('Day 1: Ha Giang – Quan Ba – Dong Van'),
        para('Arrive on the night bus at dawn, have breakfast and pick up your bike. Climb to Heaven Gate, lunch in Yen Minh, reach Dong Van by evening.'),
        h2('Day 2: Dong Van – Ma Pi Leng – Du Gia'),
        para('Lung Cu in the morning, Ma Pi Leng pass at midday, down into the Du Gia valley in the afternoon. The road is narrow: ride before 4 pm.'),
        h2('Day 3: Du Gia – Ha Giang'),
        para('Swim at Du Gia waterfall in the morning, ride back to town, return the bike and take the night bus to Hanoi.'),
        h2('What to bring'),
        list(['A motorbike licence and a good helmet', 'Warm and rain layers (the passes are colder than town)', 'Cash for stops with few ATMs']),
      ],
    },
  },
  {
    slug: 'mau-deo-ma-pi-leng',
    category: 'attraction',
    area: 'meo-vac',
    vi: {
      title: '[Mẫu] Đèo Mã Pì Lèng và sông Nho Quế',
      excerpt: 'Nên dừng ở đâu để ngắm hẻm Tu Sản, đi thuyền trên sông Nho Quế thế nào.',
      content: [
        para('Bài mẫu. Mã Pì Lèng nối Đồng Văn với Mèo Vạc, dài khoảng 20 km.'),
        h2('Điểm dừng ngắm cảnh'),
        para('Có một điểm dừng có mái che ở giữa đèo. Đừng dừng ở khúc cua, xe tải và xe khách đi khá nhanh.'),
        h2('Đi thuyền sông Nho Quế'),
        para('Bến thuyền ở dưới chân đèo, đi bộ xuống mất khoảng 30 phút. Mang giày bám tốt.'),
      ],
    },
    en: {
      title: '[Demo] Ma Pi Leng pass and the Nho Que river',
      excerpt: 'Where to stop for the Tu San canyon view, and how to take a boat on the Nho Que river.',
      content: [
        para('A demo post. Ma Pi Leng links Dong Van and Meo Vac over about 20 km.'),
        h2('Viewpoints'),
        para('There is a covered viewpoint halfway along the pass. Never stop on a bend: trucks and buses drive fast here.'),
        h2('Boat trip on the Nho Que'),
        para('The pier is below the pass, about a 30-minute walk down. Wear shoes with good grip.'),
      ],
    },
  },
  {
    slug: 'mau-mon-an-ha-giang',
    category: 'food',
    vi: {
      title: '[Mẫu] Món nên thử dọc vòng cung',
      excerpt: 'Cháo ấu tẩu, bánh cuốn trứng, thắng cố: ăn ở đâu, ăn lúc nào.',
      content: [para('Bài mẫu. Cháo ấu tẩu bán buổi tối ở thành phố Hà Giang; bánh cuốn trứng ăn sáng ở Đồng Văn.')],
    },
    en: {
      title: '[Demo] Food to try along the loop',
      excerpt: 'Au tau porridge, egg rice rolls, thang co: where and when to eat them.',
      content: [para('A demo post. Au tau porridge is sold in the evening in Ha Giang city; have egg rice rolls for breakfast in Dong Van.')],
    },
  },
]

for (const g of GUIDES) {
  const exists = await payload.find({ collection: 'posts', where: { slug: { equals: g.slug } }, limit: 1, depth: 0, draft: true })
  if (exists.docs.length) continue
  const post = await payload.create({
    collection: 'posts',
    locale: 'vi',
    data: { title: g.vi.title, slug: g.slug, category: g.category, area: g.area, isDemo: true, excerpt: g.vi.excerpt, content: doc(g.vi.content) as never, _status: 'published' },
  })
  await payload.update({
    collection: 'posts',
    id: post.id,
    locale: 'en',
    data: { title: g.en.title, excerpt: g.en.excerpt, content: doc(g.en.content) as never, _status: 'published' },
  })
  log(`guide ${g.vi.title} created`)
}

log('done')
process.exit(0)
