import { RETENTION_DAYS } from '@/lib/retention'
import type { Locale } from './i18n'

/**
 * Privacy policy (issue #9), under Vietnam's Personal Data Protection Law 91/2025/QH15 and
 * Decree 356/2025/ND-CP (in force from 1/1/2026; they replace Decree 13/2023).
 * Who runs the site and how to reach them come from env vars so the text needs no code change
 * once the business is registered. Change POLICY_VERSION (and CONSENT_VERSION in
 * src/lib/booking.ts) whenever the text changes what guests agree to.
 * Draft for a lawyer to check before launch (see the legal research doc).
 */
export const POLICY_VERSION = '2026-12-11'
export const POLICY_UPDATED = '2026-12-11'

const operator = () => process.env.NEXT_PUBLIC_OPERATOR_NAME || 'Hà Giang Booking'
const contactEmail = () => process.env.NEXT_PUBLIC_CONTACT_EMAIL || ''
const contactPhone = () => process.env.NEXT_PUBLIC_CONTACT_PHONE || ''

export type Section = { title: string; paragraphs?: string[]; items?: string[] }

const months = (days: number) => Math.round(days / 30.4)

export const privacyText = (locale: Locale): { title: string; intro: string; updated: string; sections: Section[] } => {
  const email = contactEmail()
  const phone = contactPhone()
  if (locale === 'en') {
    const contact = [email && `email ${email}`, phone && `phone or Zalo ${phone}`].filter(Boolean).join(', ')
    return {
      title: 'Privacy policy',
      intro: `${operator()} ("we") runs this website. This policy explains which personal data we collect when you book, why, who we share it with, how long we keep it and your rights under Vietnam's Personal Data Protection Law (91/2025/QH15) and Decree 356/2025/ND-CP.`,
      updated: `Last updated ${POLICY_UPDATED}`,
      sections: [
        {
          title: 'Data we collect',
          items: [
            'When you send a booking request: your name, phone number, Zalo or WhatsApp (optional), email (optional), number of guests, the stays and bus trips you chose, and any note you write.',
            'Consent record: when you agreed to this policy and which version of it.',
            'Technical data: your IP address is used to limit abuse (too many requests). Our own database stores only a one-way hash of it, deleted after 2 days; our hosting providers (Vercel, Cloudflare) may keep IP addresses in their technical logs for a short time under their own policies.',
            'Your cart is kept in your own browser (localStorage), not on our servers, until you send it.',
            'We do not use advertising or analytics cookies. Staff who log in to the admin get a session cookie.',
          ],
        },
        {
          title: 'Why we use it',
          items: [
            'To check availability with the homestays and bus operators in your booking, confirm the booking with you by phone, Zalo or email, and send you the deposit details.',
            'To let you look up your booking with its code and your phone number.',
            'To handle changes, cancellations, refunds and disputes, and to settle commission with our partners.',
          ],
          paragraphs: ['We do not sell your data and do not use it for marketing.'],
        },
        {
          title: 'Who we share it with',
          items: [
            'The homestays and bus operators in your booking: your name, phone, number of guests, dates and note, so they can serve you. You pay deposits straight to them.',
            'Service providers that run the site for us: Vercel (hosting), Neon (database, servers in Singapore), Cloudflare (file storage, Turnstile anti-spam check on the booking form), Resend (sending emails). Their servers are outside Vietnam, so your data is transferred abroad.',
            'Our staff chat on Telegram gets only the booking code, lines, total and hold time, never your name or contact details.',
            'Authorities, when the law requires it.',
          ],
        },
        {
          title: 'How long we keep it',
          items: [
            `Requests that expired or were cancelled without a deposit: your contact details are anonymised ${RETENTION_DAYS.unpaid} days after the last day of the trip.`,
            `Bookings with a deposit or a completed trip: ${months(RETENTION_DAYS.paid)} months after the last day of the trip, to handle refunds and disputes.`,
            'After that we keep only what accounting needs (booking code, services, amounts), without your name, phone, email or notes. Copies in database backups and in sent emails at our email provider are deleted on their own schedule.',
          ],
        },
        {
          title: 'Your rights',
          items: [
            'Be informed about how your data is processed.',
            'Give or withdraw consent. Withdrawing does not affect processing already done, and we may then be unable to keep a booking that is still open.',
            'See, correct or ask us to delete your data, or ask us to restrict processing or object to it.',
            'Complain to us or to the authorities, and claim compensation under the law.',
          ],
          paragraphs: [
            `To use these rights, ${contact ? `contact us (${contact})` : 'contact us'} with your booking code. We reply as soon as possible and within the time the law sets.`,
          ],
        },
        {
          title: 'Security',
          paragraphs: [
            'Data is sent over HTTPS. Only our staff can see bookings, each with their own account. Guest lookup needs both the booking code and the phone number. Partner bank details are shown to you only after staff confirm your booking.',
          ],
        },
        {
          title: 'Changes',
          paragraphs: ['If we change this policy we update the date above. Each booking records which version you agreed to.'],
        },
      ],
    }
  }
  const contact = [email && `email ${email}`, phone && `điện thoại hoặc Zalo ${phone}`].filter(Boolean).join(', ')
  return {
    title: 'Chính sách quyền riêng tư',
    intro: `${operator()} ("chúng tôi") vận hành trang web này. Chính sách này nói rõ chúng tôi thu thập dữ liệu cá nhân nào khi bạn đặt chỗ, để làm gì, chia sẻ cho ai, lưu bao lâu và quyền của bạn theo Luật Bảo vệ dữ liệu cá nhân (91/2025/QH15) và Nghị định 356/2025/NĐ-CP.`,
    updated: `Cập nhật ${POLICY_UPDATED.split('-').reverse().join('/')}`,
    sections: [
      {
        title: 'Dữ liệu chúng tôi thu thập',
        items: [
          'Khi bạn gửi yêu cầu đặt chỗ: họ tên, số điện thoại, Zalo (không bắt buộc), email (không bắt buộc), số khách, homestay và chuyến xe bạn chọn, ghi chú bạn viết.',
          'Bằng chứng đồng ý: thời điểm bạn đồng ý với chính sách này và phiên bản.',
          'Dữ liệu kỹ thuật: địa chỉ IP dùng để chặn lạm dụng (gửi quá nhiều yêu cầu). Cơ sở dữ liệu của chúng tôi chỉ lưu mã băm một chiều của IP và xoá sau 2 ngày; nhà cung cấp hạ tầng (Vercel, Cloudflare) có thể giữ IP trong log kỹ thuật một thời gian ngắn theo chính sách của họ.',
          'Giỏ hàng nằm trong trình duyệt của bạn (localStorage), không lưu trên máy chủ cho tới khi bạn gửi.',
          'Chúng tôi không dùng cookie quảng cáo hay thống kê. Nhân viên đăng nhập trang quản trị có cookie phiên đăng nhập.',
        ],
      },
      {
        title: 'Mục đích sử dụng',
        items: [
          'Hỏi chỗ trống với homestay và nhà xe trong đơn, gọi điện, nhắn Zalo hoặc email xác nhận với bạn, gửi thông tin chuyển cọc.',
          'Cho bạn tra cứu đơn bằng mã đơn và số điện thoại.',
          'Xử lý đổi, huỷ, hoàn cọc, khiếu nại và đối soát hoa hồng với đối tác.',
        ],
        paragraphs: ['Chúng tôi không bán dữ liệu của bạn và không dùng để quảng cáo.'],
      },
      {
        title: 'Chia sẻ cho ai',
        items: [
          'Homestay và nhà xe có trong đơn của bạn: họ tên, số điện thoại, số khách, ngày và ghi chú, để phục vụ bạn. Bạn chuyển cọc thẳng cho đối tác.',
          'Nhà cung cấp dịch vụ vận hành trang: Vercel (máy chủ web), Neon (cơ sở dữ liệu, máy chủ ở Singapore), Cloudflare (lưu ảnh, Turnstile chống spam ở form đặt chỗ), Resend (gửi email). Máy chủ của họ ở ngoài Việt Nam, nên dữ liệu của bạn được chuyển ra nước ngoài.',
          'Nhóm chat Telegram của nhân viên chỉ nhận mã đơn, dịch vụ, tổng tiền và hạn giữ chỗ, không có tên hay thông tin liên hệ của bạn.',
          'Cơ quan nhà nước khi pháp luật yêu cầu.',
        ],
      },
      {
        title: 'Lưu trong bao lâu',
        items: [
          `Đơn hết hạn hoặc huỷ khi chưa cọc: thông tin liên hệ được ẩn danh sau ${RETENTION_DAYS.unpaid} ngày kể từ ngày cuối của chuyến đi.`,
          `Đơn đã cọc hoặc đã hoàn thành: ${months(RETENTION_DAYS.paid)} tháng kể từ ngày cuối của chuyến đi, để xử lý hoàn cọc và khiếu nại.`,
          'Sau đó chúng tôi chỉ giữ phần cần cho kế toán (mã đơn, dịch vụ, số tiền), không còn tên, số điện thoại, email hay ghi chú. Bản sao trong bản sao lưu cơ sở dữ liệu và email đã gửi ở nhà cung cấp email được xoá theo chu kỳ của họ.',
        ],
      },
      {
        title: 'Quyền của bạn',
        items: [
          'Được biết về việc xử lý dữ liệu của mình.',
          'Đồng ý hoặc rút lại đồng ý. Rút lại không ảnh hưởng việc xử lý đã làm trước đó, và chúng tôi có thể không giữ được đơn đang mở.',
          'Xem, sửa hoặc yêu cầu xoá dữ liệu; yêu cầu hạn chế xử lý hoặc phản đối xử lý.',
          'Khiếu nại với chúng tôi hoặc cơ quan có thẩm quyền, yêu cầu bồi thường theo quy định.',
        ],
        paragraphs: [
          `Để thực hiện các quyền này, ${contact ? `liên hệ chúng tôi (${contact})` : 'liên hệ chúng tôi'} kèm mã đơn. Chúng tôi trả lời sớm nhất có thể và trong thời hạn pháp luật quy định.`,
        ],
      },
      {
        title: 'Bảo mật',
        paragraphs: [
          'Dữ liệu được truyền qua HTTPS. Chỉ nhân viên của chúng tôi xem được đơn, mỗi người một tài khoản. Tra cứu đơn cần cả mã đơn và số điện thoại. Tài khoản ngân hàng của đối tác chỉ hiện cho bạn sau khi nhân viên xác nhận đơn.',
        ],
      },
      {
        title: 'Thay đổi chính sách',
        paragraphs: ['Khi thay đổi chính sách, chúng tôi cập nhật ngày ở trên. Mỗi đơn ghi lại phiên bản chính sách bạn đã đồng ý.'],
      },
    ],
  }
}
