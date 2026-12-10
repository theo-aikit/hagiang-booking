import Link from 'next/link'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { href, type Locale } from '../i18n'

export function NotFoundView({ locale }: { locale: Locale }) {
  const vi = locale === 'vi'
  return (
    <section className="wrap py-10">
      <Card>
        <CardContent className="grid justify-items-start gap-4">
          <h1 className="text-2xl font-extrabold tracking-tight">{vi ? 'Không tìm thấy trang này' : 'Page not found'}</h1>
          <p>{vi ? 'Homestay này không còn nhận khách hoặc đường dẫn bị sai.' : 'This homestay is no longer listed, or the link is wrong.'}</p>
          <Button asChild>
            <Link href={href(locale)}>{vi ? 'Xem tất cả homestay' : 'See all homestays'}</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
