import QRCode from 'qrcode'
import type { Payload } from 'payload'
import type { Booking, Provider } from '@/payload-types'
import { normalizePhone } from './phone'
import { BANK_NAMES, transferNote, vietQrPayload } from './vietqr'

export const CODE_RE = /^HG-(HT|XC|CB)-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/

export type PublicBookingLine = {
  kind: 'room' | 'bus'
  label: string
  startDay: string
  endDay?: string | null
  quantity: number
  cabinKind?: string | null
  fareType?: 'one_way' | 'round_trip' | null
  pickupPoint?: string | null
  subtotal: number
  deposit: number
}

export type DepositInstruction = {
  provider: string
  bankName: string
  accountNumber: string
  accountName: string
  amount: number
  note: string
  /** SVG data URL of the VietQR code; empty when the partner's bank details are incomplete. */
  qr: string
  /** True when bank details are missing: staff send them instead. */
  pending?: boolean
}

/** What a guest sees for their own booking. No contact data, staff notes or commission. */
export type PublicBooking = {
  code: string
  status: Booking['status']
  createdAt: string
  holdExpiresAt?: string | null
  total: number
  depositTotal: number
  lines: PublicBookingLine[]
  /** Only while the booking waits for the deposit (status deposit_pending). */
  deposits?: DepositInstruction[]
}

/**
 * Find a booking by code AND phone. Returns null for any mismatch, so a wrong phone and an
 * unknown code look the same to the caller.
 */
export const lookupBooking = async (payload: Payload, rawCode: unknown, rawPhone: unknown): Promise<PublicBooking | null> => {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : ''
  const phone = normalizePhone(rawPhone)
  if (!CODE_RE.test(code) || !phone) return null
  const res = await payload.find({
    collection: 'bookings',
    where: { and: [{ code: { equals: code } }, { phone: { equals: phone } }] },
    overrideAccess: true,
    limit: 1,
    depth: 0,
  })
  const b = res.docs[0]
  if (!b) return null
  const lines: PublicBookingLine[] = (b.items ?? []).map((i) => ({
    kind: i.kind,
    label: i.label ?? '',
    startDay: i.startDay,
    endDay: i.endDay,
    quantity: i.quantity,
    cabinKind: i.cabinKind,
    fareType: i.fareType,
    pickupPoint: i.pickupPoint,
    subtotal: i.subtotal,
    deposit: i.deposit ?? 0,
  }))
  const out: PublicBooking = {
    code: b.code!,
    status: b.status,
    createdAt: b.createdAt,
    holdExpiresAt: b.holdExpiresAt,
    total: b.total,
    depositTotal: b.depositTotal ?? 0,
    lines,
  }
  if (b.status === 'deposit_pending') out.deposits = await depositInstructions(payload, b)
  return out
}

/** One VietQR per partner in the booking: that partner's bank and the sum of its lines' deposits. */
const depositInstructions = async (payload: Payload, b: Booking): Promise<DepositInstruction[]> => {
  const due = new Map<number, number>()
  for (const i of b.items ?? []) {
    const id = typeof i.provider === 'object' ? i.provider.id : i.provider
    due.set(id, (due.get(id) ?? 0) + (i.deposit ?? 0))
  }
  const ids = [...due.keys()].filter((id) => (due.get(id) ?? 0) > 0)
  if (!ids.length) return []
  const providers = await payload.find({
    collection: 'providers',
    where: { id: { in: ids } },
    overrideAccess: true,
    pagination: false,
    depth: 0,
    select: { name: true, bank: true },
  })
  const out: DepositInstruction[] = []
  for (const p of providers.docs as Pick<Provider, 'id' | 'name' | 'bank'>[]) {
    const bin = p.bank?.bankBin ?? ''
    const account = p.bank?.accountNumber ?? ''
    const amount = due.get(p.id) ?? 0
    const note = transferNote(b.code!)
    let qr = ''
    try {
      qr = `data:image/svg+xml;base64,${Buffer.from(
        await QRCode.toString(vietQrPayload({ bin, account, amount, note }), { type: 'svg', errorCorrectionLevel: 'M', margin: 2 }),
      ).toString('base64')}`
    } catch {
      // Missing or malformed bank details: tell the guest staff will send them, and flag it for staff.
      payload.logger.warn(`Provider ${p.id} has incomplete bank details; booking ${b.id} cannot show its VietQR`)
      out.push({ provider: p.name, bankName: '', accountNumber: '', accountName: '', amount, note, qr: '', pending: true })
      continue
    }
    out.push({
      provider: p.name,
      bankName: BANK_NAMES[bin] ?? bin,
      accountNumber: account,
      accountName: p.bank?.accountName ?? '',
      amount,
      note,
      qr,
    })
  }
  return out
}
