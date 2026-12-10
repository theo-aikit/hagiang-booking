import Link from 'next/link'
import { href, type Locale } from '../i18n'

export function NotFoundView({ locale }: { locale: Locale }) {
  const vi = locale === 'vi'
  return (
    <section className="wrap listing">
      <div className="empty">
        <h1 className="section-title">{vi ? 'Không tìm thấy trang này' : 'Page not found'}</h1>
        <p>{vi ? 'Homestay này không còn nhận khách hoặc đường dẫn bị sai.' : 'This homestay is no longer listed, or the link is wrong.'}</p>
        <Link className="button" href={href(locale)}>
          {vi ? 'Xem tất cả homestay' : 'See all homestays'}
        </Link>
      </div>
    </section>
  )
}
