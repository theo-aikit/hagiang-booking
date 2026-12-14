import { randomInt } from 'node:crypto'
import { APIError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook, type CollectionConfig } from 'payload'
import { isAdmin, isStaff } from '../lib/access'
import { ledgerState, lineHolds, mergeHolds, recordTransition, TransitionConflict, type Hold, type HoldLine } from '../lib/holds'
import { afterResponse, sendGuestEmail } from '../lib/notify'
import { busSku, roomSku } from '../lib/sku'
import { isValidDay, validateDay } from '../lib/validate'

export const BOOKING_STATUSES = [
  { label: 'Mới gửi yêu cầu', value: 'requested' },
  { label: 'Đã gọi xác nhận', value: 'confirmed_by_staff' },
  { label: 'Chờ cọc', value: 'deposit_pending' },
  { label: 'Đã cọc', value: 'deposited' },
  { label: 'Hoàn thành', value: 'completed' },
  { label: 'Hết hạn giữ chỗ', value: 'expired' },
  { label: 'Đã hủy', value: 'cancelled' },
] as const

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const randomCode = (len = 6) =>
  Array.from({ length: len }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')

type Item = { kind?: string }
export const bookingPrefix = (items: Item[] = []): string => {
  const kinds = new Set(items.map((i) => i.kind))
  if (kinds.size === 1 && kinds.has('room')) return 'HG-HT'
  if (kinds.size === 1 && kinds.has('bus')) return 'HG-XC'
  return 'HG-CB'
}

export const INVENTORY_STATES = [
  { label: 'Không giữ chỗ', value: 'none' },
  { label: 'Đang giữ', value: 'held' },
  { label: 'Đã bán', value: 'sold' },
  { label: 'Đã nhả', value: 'released' },
] as const
type InventoryState = (typeof INVENTORY_STATES)[number]['value']

const RELEASE_STATUSES = new Set(['cancelled', 'expired'])

/**
 * Allowed status changes (issue #31). Forward one step at a time; unpaid bookings can expire or be
 * cancelled; a deposited booking can still be cancelled (units go back); expired, cancelled and
 * completed are final.
 */
export const STATUS_FLOW: Record<string, readonly string[]> = {
  requested: ['confirmed_by_staff', 'cancelled', 'expired'],
  confirmed_by_staff: ['deposit_pending', 'cancelled', 'expired'],
  deposit_pending: ['deposited', 'cancelled', 'expired'],
  deposited: ['completed', 'cancelled'],
  completed: [],
  expired: [],
  cancelled: [],
}
const statusLabel = (v: string) => BOOKING_STATUSES.find((s) => s.value === v)?.label ?? v
const SOLD_STATUSES = new Set(['deposited', 'completed'])

const relId = (v: unknown): number | string | undefined =>
  v && typeof v === 'object' ? (v as { id?: number | string }).id : (v as number | string | undefined)

type ItemData = {
  kind?: string
  provider?: unknown
  roomType?: unknown
  busRoute?: unknown
  sku?: string
  cabinKind?: string | null
  fareType?: 'one_way' | 'round_trip' | null
  startDay?: string
  endDay?: string | null
  quantity?: number
}

const holdsOf = (items: ItemData[] | null | undefined): Hold[] =>
  mergeHolds(
    (items ?? [])
      .filter((i) => i.sku && i.startDay && i.quantity && (i.kind === 'room' || i.kind === 'bus'))
      .flatMap((i) => lineHolds(i as HoldLine)),
  )
const sameHolds = (a: Hold[], b: Hold[]) => JSON.stringify(a) === JSON.stringify(b)

/** Each line's provider and sku must belong to its room type or bus route (issue #7). */
const lineKey = (items: ItemData[] | null | undefined) =>
  JSON.stringify(
    (items ?? []).map((i) => [i.kind, relId(i.provider), relId(i.roomType), relId(i.busRoute), i.sku, i.cabinKind, i.fareType, i.startDay, i.endDay, i.quantity]),
  )

const checkItems: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  // Only when lines are new or changed, so a status-only save (e.g. cancelling a booking whose
  // room type was since removed) never gets stuck on validation.
  if (operation === 'update' && (!data.items || lineKey(data.items) === lineKey(originalDoc?.items))) return data
  for (const [n, item] of ((data.items ?? []) as ItemData[]).entries()) {
    const provider = relId(item.provider)
    if (item.kind === 'room') {
      const id = relId(item.roomType)
      if (!id) throw new APIError(`Dòng ${n + 1}: thiếu loại phòng`, 400, undefined, true)
      const room = await req.payload.findByID({ collection: 'room-types', id, depth: 0, overrideAccess: true, req })
      if (String(relId(room.provider)) !== String(provider))
        throw new APIError(`Dòng ${n + 1}: loại phòng không thuộc đối tác đã chọn`, 400, undefined, true)
      if (item.sku !== roomSku(room.id)) throw new APIError(`Dòng ${n + 1}: sku phải là ${roomSku(room.id)}`, 400, undefined, true)
    } else if (item.kind === 'bus') {
      const id = relId(item.busRoute)
      if (!id) throw new APIError(`Dòng ${n + 1}: thiếu tuyến xe`, 400, undefined, true)
      const route = await req.payload.findByID({ collection: 'bus-routes', id, depth: 0, overrideAccess: true, req })
      if (String(relId(route.operator)) !== String(provider))
        throw new APIError(`Dòng ${n + 1}: tuyến xe không thuộc nhà xe đã chọn`, 400, undefined, true)
      const kinds = (route.cabins ?? []).map((c) => c.kind)
      const allowed = kinds.flatMap((k) =>
        item.fareType === 'round_trip' ? [busSku(route.id, k, 'outbound')] : [busSku(route.id, k, 'outbound'), busSku(route.id, k, 'return')],
      )
      if (!item.sku || !allowed.includes(item.sku))
        throw new APIError(`Dòng ${n + 1}: sku không khớp tuyến xe (khứ hồi dùng sku chiều đi)`, 400, undefined, true)
      if (item.cabinKind && item.sku.split(':')[2] !== item.cabinKind)
        throw new APIError(`Dòng ${n + 1}: loại cabin không khớp sku`, 400, undefined, true)
    }
  }
  return data
}

/**
 * Keep inventory in step with the booking status (issue #8):
 * cancelled/expired gives units back, deposited/completed turns held units into sold ones.
 * `inventoryState` is owned by this hook; values sent by clients are ignored.
 * The counters move in one atomic D1 batch keyed in the `inventory_moves` ledger (src/lib/holds.ts),
 * so two concurrent status changes (staff + expiry cron) cannot both release or sell the same units.
 * The ledger is the truth: if a booking save failed after its units moved, the next save picks the
 * state up from the ledger instead of moving them again.
 */
/** Hours the guest has to pay the deposit, counted from staff confirmation or the deposit request. */
export const PAY_WINDOW_HOURS = 24

type Money = { id?: string | null; subtotal?: number | null; deposit?: number | null; commissionPercent?: number | null }
const moneyKey = (items: unknown) =>
  JSON.stringify(((items ?? []) as Money[]).map((i) => [i.id ?? null, i.subtotal ?? null, i.deposit ?? null, i.commissionPercent ?? null]))
const moneyChanged = (originalDoc: Record<string, unknown> | undefined, data: Record<string, unknown>) =>
  (data.items !== undefined && moneyKey(data.items) !== moneyKey(originalDoc?.items)) ||
  (data.total !== undefined && data.total !== originalDoc?.total) ||
  (data.depositTotal !== undefined && (data.depositTotal ?? null) !== (originalDoc?.depositTotal ?? null))

const syncInventory: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  const who = (req.user as { email?: string } | null)?.email ?? (req.context?.actor as string | undefined) ?? 'Hệ thống'
  // Nobody edits the log directly: it is the original log plus server-written entries (issue #31).
  const log: { at?: string | null; note: string }[] = [...((originalDoc?.staffLog ?? []) as { at?: string | null; note: string }[])]
  const addNote = typeof data.addNote === 'string' ? data.addNote.trim().slice(0, 2000) : ''
  if (addNote) log.push({ at: new Date().toISOString(), note: `${addNote} (${who})` })
  data.staffLog = log
  delete data.addNote
  if (operation === 'create') {
    if (data.status && data.status !== 'requested')
      throw new APIError('Đơn mới phải bắt đầu ở "Mới gửi yêu cầu", rồi chuyển từng bước.', 400, undefined, true)
    // Only the booking route holds units, and it takes them before creating the booking (holdRef).
    const held = req.context?.bookingHold === true && typeof data.holdRef === 'string'
    if (!held) data.holdRef = null
    data.inventoryState = held ? 'held' : 'none'
    return data
  }
  const ref = (originalDoc?.holdRef as string | null | undefined) ?? null
  const before: InventoryState = ref ? (await ledgerState(req.payload, ref)).state : ((originalDoc?.inventoryState ?? 'none') as InventoryState)
  const fromStatus = originalDoc?.status as string
  const status = (data.status ?? fromStatus) as string
  if (status !== fromStatus) {
    if (!(STATUS_FLOW[fromStatus] ?? []).includes(status))
      throw new APIError(
        `Không chuyển được từ "${statusLabel(fromStatus)}" sang "${statusLabel(status)}". Được chuyển sang: ${
          (STATUS_FLOW[fromStatus] ?? []).map(statusLabel).join(', ') || 'không trạng thái nào (đơn đã kết thúc)'
        }.`,
        400,
        undefined,
        true,
      )
    // Staff log entry for every status change (issue #31). The cron passes context.actor.
    log.push({ at: new Date().toISOString(), note: `${statusLabel(fromStatus)} → ${statusLabel(status)} (${who})` })
    // The guest gets time to pay once staff have confirmed: the 24h request hold must not expire
    // a booking right after the deposit email went out.
    if (status === 'confirmed_by_staff' || status === 'deposit_pending') {
      const extended = Date.now() + PAY_WINDOW_HOURS * 3600_000
      const current = data.holdExpiresAt ?? originalDoc?.holdExpiresAt
      if (!current || new Date(current as string).getTime() < extended) data.holdExpiresAt = new Date(extended).toISOString()
    }
  }
  // Money on booking lines is a snapshot (commission statements bill from it): only admins may correct it.
  if ((req.user as { role?: string } | null)?.role !== 'admin' && moneyChanged(originalDoc, data))
    throw new APIError('Chỉ quản trị viên được sửa giá, cọc hoặc % hoa hồng đã chốt trên đơn.', 400, undefined, true)
  const oldHolds = holdsOf(originalDoc?.items)
  const newHolds = holdsOf(data.items ?? originalDoc?.items)
  let next: InventoryState = before
  if ((before === 'held' || before === 'sold') && !sameHolds(oldHolds, newHolds))
    throw new APIError('Đơn đang giữ chỗ: không sửa ngày, số lượng hay sản phẩm. Hãy huỷ đơn và tạo đơn mới.', 400, undefined, true)
  if (before === 'released' && !RELEASE_STATUSES.has(status))
    throw new APIError('Đơn đã nhả chỗ, không mở lại được. Hãy tạo đơn mới.', 400, undefined, true)
  if (status !== fromStatus) {
    // Status change and inventory move in one D1 batch; a concurrent change from the same status
    // (staff and the expiry cron) loses here and writes nothing.
    const inventory = RELEASE_STATUSES.has(status) ? 'released' : SOLD_STATUSES.has(status) ? 'sold' : null
    try {
      next = await recordTransition(req.payload, { bookingId: Number(originalDoc?.id), from: fromStatus, to: status, ref, inventory, fallback: before })
    } catch (err) {
      if (err instanceof TransitionConflict)
        throw new APIError('Đơn vừa được cập nhật ở nơi khác (nhân viên khác hoặc cron hết hạn). Tải lại trang rồi thử lại.', 409, undefined, true)
      throw err
    }
    if (SOLD_STATUSES.has(status) && ref && next !== 'sold')
      throw new APIError('Đơn đã nhả chỗ nên không chuyển sang đã cọc được. Hãy tạo đơn mới.', 409, undefined, true)
  }
  data.inventoryState = next
  return data
}

const assignCode: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation === 'create' && !data.code) {
    // 32^6 ≈ 1e9 codes; retry on the rare collision instead of failing on the unique index.
    for (let i = 0; i < 5; i++) {
      const code = `${bookingPrefix(data.items)}-${randomCode()}`
      const { totalDocs } = await req.payload.count({ collection: 'bookings', where: { code: { equals: code } }, overrideAccess: true, req })
      if (!totalDocs) {
        data.code = code
        break
      }
    }
  }
  return data
}

/** Guest email when staff confirm and the deposit is due (issue #33). */
const emailOnDepositPending: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (operation === 'update' && doc.status === 'deposit_pending' && previousDoc?.status !== 'deposit_pending')
    await afterResponse(() => sendGuestEmail(req.payload, doc, 'deposit_pending'))
  return doc
}

/** Deleting a booking that still holds or sold units would leak them: cancel it first. */
const refuseDeleteWithUnits: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const b = await req.payload.findByID({ collection: 'bookings', id, depth: 0, overrideAccess: true, req, select: { inventoryState: true, holdRef: true } })
  // The ledger is the truth; the mirror on the booking can lag after a failed save.
  const state = b.holdRef ? (await ledgerState(req.payload, b.holdRef)).state : b.inventoryState
  if (state === 'held' || state === 'sold')
    throw new APIError('Đơn còn giữ hoặc đã bán chỗ. Chuyển sang "Đã hủy" trước khi xoá.', 400, undefined, true)
}

export const Bookings: CollectionConfig = {
  slug: 'bookings',
  labels: { singular: 'Đơn đặt', plural: 'Đơn đặt' },
  admin: {
    useAsTitle: 'code',
    group: 'Đặt chỗ',
    defaultColumns: ['code', 'status', 'customerName', 'phone', 'total', 'holdExpiresAt', 'createdAt'],
    components: { beforeList: ['/admin/BookingQueue#BookingQueue'] },
    listSearchableFields: ['code', 'phone', 'customerName'],
  },
  defaultSort: '-createdAt',
  // Public creation goes through the custom booking API (Day 4), not the REST endpoint.
  // Delete is admin-only: cancel instead (status `cancelled` releases the units). Deleting a booking
  // that has deposits fails on the foreign key by design.
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isAdmin },
  hooks: {
    beforeChange: [checkItems, syncInventory, assignCode],
    afterChange: [emailOnDepositPending],
    beforeDelete: [refuseDeleteWithUnits],
  },
  fields: [
    { name: 'code', type: 'text', unique: true, index: true, admin: { readOnly: true, position: 'sidebar' } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'requested',
      index: true,
      options: [...BOOKING_STATUSES],
      admin: { position: 'sidebar' },
    },
    // Key of this booking's moves in the inventory_moves ledger (src/lib/holds.ts). Set by the booking route only.
    { name: 'holdRef', type: 'text', unique: true, access: { update: () => false }, admin: { hidden: true } },
    { name: 'holdExpiresAt', type: 'date', admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
    {
      name: 'inventoryState',
      type: 'select',
      defaultValue: 'none',
      options: [...INVENTORY_STATES],
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Hệ thống tự cập nhật theo trạng thái đơn. Huỷ / hết hạn nhả chỗ; đã cọc chuyển giữ thành bán.',
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'customerName', type: 'text', required: true },
        { name: 'phone', type: 'text', required: true, index: true },
        { name: 'email', type: 'email' },
        { name: 'zalo', type: 'text' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'adults', type: 'number', min: 1, defaultValue: 2 },
        { name: 'children', type: 'number', min: 0, defaultValue: 0 },
        { name: 'locale', type: 'select', defaultValue: 'vi', options: ['vi', 'en'].map((v) => ({ label: v, value: v })) },
      ],
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      labels: { singular: 'Dòng', plural: 'Dòng' },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'kind',
              type: 'select',
              required: true,
              options: [
                { label: 'Phòng', value: 'room' },
                { label: 'Vé xe', value: 'bus' },
              ],
            },
            { name: 'provider', type: 'relationship', relationTo: 'providers', required: true },
            { name: 'sku', type: 'text', required: true },
          ],
        },
        { name: 'roomType', type: 'relationship', relationTo: 'room-types', admin: { condition: (_, s) => s?.kind === 'room' } },
        { name: 'busRoute', type: 'relationship', relationTo: 'bus-routes', admin: { condition: (_, s) => s?.kind === 'bus' } },
        {
          type: 'row',
          fields: [
            {
              name: 'startDay',
              type: 'text',
              required: true,
              validate: (v: unknown) => validateDay(v, { required: true }),
              admin: { description: 'Nhận phòng / ngày đi, YYYY-MM-DD' },
            },
            {
              name: 'endDay',
              type: 'text',
              validate: (v: unknown, { siblingData }: { siblingData: Record<string, unknown> }) => {
                const base = validateDay(v, { required: siblingData?.kind === 'room' })
                if (base !== true) return base
                if (isValidDay(v) && isValidDay(siblingData?.startDay) && v <= siblingData.startDay)
                  return 'Ngày trả phòng / ngày về phải sau ngày bắt đầu'
                return true
              },
              admin: { description: 'Trả phòng (phòng) hoặc ngày về (vé khứ hồi), YYYY-MM-DD' },
            },
            {
              name: 'quantity',
              type: 'number',
              required: true,
              min: 1,
              defaultValue: 1,
              admin: { description: 'Số phòng (phòng) hoặc số cabin (xe), không phải số người' },
            },
          ],
        },
        {
          type: 'row',
          admin: { condition: (_, s) => s?.kind === 'bus' },
          fields: [
            { name: 'cabinKind', type: 'text' },
            {
              name: 'fareType',
              type: 'select',
              defaultValue: 'one_way',
              options: [
                { label: 'Một chiều', value: 'one_way' },
                { label: 'Khứ hồi', value: 'round_trip' },
              ],
            },
            { name: 'pickupPoint', type: 'text' },
          ],
        },
        { name: 'label', type: 'text', admin: { description: 'Mô tả hiển thị cho khách' } },
        {
          type: 'row',
          fields: [
            { name: 'subtotal', type: 'number', required: true, min: 0 },
            { name: 'deposit', type: 'number', min: 0 },
            {
              name: 'commissionPercent',
              type: 'number',
              min: 0,
              max: 100,
              admin: { description: 'Chốt % hoa hồng của đối tác lúc đặt' },
            },
          ],
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'total', type: 'number', required: true, min: 0 },
        { name: 'depositTotal', type: 'number', min: 0 },
      ],
    },
    { name: 'customerNote', type: 'textarea' },
    {
      name: 'consentAt',
      type: 'date',
      admin: {
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime' },
        description: 'Lúc khách đồng ý cho xử lý dữ liệu cá nhân (Luật Bảo vệ dữ liệu cá nhân 91/2025)',
      },
    },
    { name: 'consentVersion', type: 'text', admin: { readOnly: true, description: 'Phiên bản lời đồng ý khách đã thấy' } },
    {
      name: 'addNote',
      type: 'textarea',
      virtual: true,
      label: 'Thêm ghi chú vào nhật ký',
      // Virtual fields are read-only in the admin unless told otherwise.
      admin: { readOnly: false, description: 'Lưu đơn để ghi vào nhật ký (kèm email của bạn). Nhật ký không sửa hay xoá được.' },
    },
    {
      name: 'staffLog',
      type: 'array',
      labels: { singular: 'Ghi chú', plural: 'Nhật ký xử lý' },
      admin: { readOnly: true },
      fields: [
        { name: 'at', type: 'date', defaultValue: () => new Date().toISOString() },
        { name: 'note', type: 'textarea', required: true },
      ],
    },
  ],
}
