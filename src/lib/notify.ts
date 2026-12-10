import type { Payload } from 'payload'
import type { Booking } from '@/payload-types'

const SITE = () => (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
const VND = (n: number, locale: 'vi' | 'en' = 'vi') =>
  new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(n) + (locale === 'vi' ? 'đ' : ' VND')
const VN_TIME = (iso: string, locale: 'vi' | 'en') =>
  new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

const lineText = (i: NonNullable<Booking['items']>[number]) =>
  `${i.label ?? i.sku}: ${i.startDay}${i.endDay ? ` → ${i.endDay}` : ''} × ${i.quantity}`

/**
 * New-booking message for the staff Telegram group (issue #32). Booking code, lines, totals and
 * the admin link only: no guest name, phone, email or note (staff open the admin for those).
 * Plain text (no parse_mode), so nothing in a label can inject markup.
 */
export const telegramText = (b: Booking): string =>
  [
    `Đơn mới ${b.code}`,
    ...(b.items ?? []).map((i) => `• ${lineText(i)}`),
    `Tổng ${VND(b.total)} · cọc ${VND(b.depositTotal ?? 0)}`,
    b.holdExpiresAt ? `Giữ chỗ đến ${VN_TIME(b.holdExpiresAt, 'vi')}` : '',
    `${SITE()}/admin/collections/bookings/${b.id}`,
  ]
    .filter(Boolean)
    .join('\n')

/** Never throws: a failed notification must not fail the booking. */
export const sendTelegram = async (payload: Payload, text: string): Promise<boolean> => {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chat = process.env.TELEGRAM_CHAT_ID
  if (!token || !chat) return false
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) payload.logger.warn(`telegram: HTTP ${res.status}`)
    return res.ok
  } catch (err) {
    // Message only: the URL contains the bot token.
    payload.logger.warn(`telegram: ${err instanceof Error ? err.name : 'failed'}`)
    return false
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export type GuestEmailKind = 'received' | 'deposit_pending'

/** Guest email in the booking's language (issue #33). The link carries the code, never the phone. */
export const guestEmail = (b: Booking, kind: GuestEmailKind): { subject: string; text: string; html: string } => {
  const en = b.locale === 'en'
  const link = `${SITE()}${en ? '/en/lookup' : '/tra-cuu'}?code=${encodeURIComponent(b.code ?? '')}`
  const lines = (b.items ?? []).map(lineText)
  const subject =
    kind === 'received'
      ? en
        ? `Booking request ${b.code} received`
        : `Đã nhận yêu cầu đặt chỗ ${b.code}`
      : en
        ? `Booking ${b.code} confirmed: please send the deposit`
        : `Đơn ${b.code} đã xác nhận: mời bạn chuyển cọc`
  const intro =
    kind === 'received'
      ? en
        ? 'We have your request and are holding your places. Our team will call or message you to confirm availability. You pay nothing yet.'
        : 'Chúng tôi đã nhận yêu cầu và đang giữ chỗ cho bạn. Nhân viên sẽ gọi hoặc nhắn Zalo để xác nhận còn chỗ. Bạn chưa phải trả tiền.'
      : en
        ? 'Your places are confirmed. Open the link below and enter your phone number to see each partner’s VietQR code, then send the deposit straight to them.'
        : 'Chỗ của bạn đã được xác nhận. Mở link bên dưới, nhập số điện thoại để xem mã VietQR của từng đối tác và chuyển cọc thẳng cho họ.'
  const hold = b.holdExpiresAt ? (en ? `Held until ${VN_TIME(b.holdExpiresAt, 'en')} (Vietnam time).` : `Giữ chỗ đến ${VN_TIME(b.holdExpiresAt, 'vi')}.`) : ''
  const totals = en
    ? `Total ${VND(b.total, 'en')}, deposit ${VND(b.depositTotal ?? 0, 'en')}.`
    : `Tổng ${VND(b.total)}, cọc ${VND(b.depositTotal ?? 0)}.`
  const lookup = en ? 'Look up your booking' : 'Tra cứu đơn'
  const text = [subject, '', intro, '', ...lines, '', totals, hold, '', `${lookup}: ${link}`].filter((l, i, a) => l || a[i - 1]).join('\n')
  const html = `<p>${esc(intro)}</p><p><strong>${esc(b.code ?? '')}</strong></p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p>${esc(totals)} ${esc(hold)}</p><p><a href="${esc(link)}">${esc(lookup)}</a></p>`
  return { subject, text, html }
}

/** Never throws. Skips bookings without an email address. */
export const sendGuestEmail = async (payload: Payload, b: Booking, kind: GuestEmailKind): Promise<boolean> => {
  if (!b.email) return false
  try {
    const m = guestEmail(b, kind)
    await payload.sendEmail({ to: b.email, subject: m.subject, text: m.text, html: m.html })
    return true
  } catch (err) {
    payload.logger.warn(`email ${b.code}: ${err instanceof Error ? err.name : 'failed'}`)
    return false
  }
}

/** Run after the response (and after the transaction commits) when inside a request; otherwise now. */
export const afterResponse = async (fn: () => Promise<unknown>): Promise<void> => {
  try {
    const { after } = await import('next/server')
    after(fn)
  } catch {
    await fn()
  }
}
