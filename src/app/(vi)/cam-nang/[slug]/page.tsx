import type { Metadata } from 'next'
import { GuideDetailPage, guideDetailMetadata } from '@/site/views/Guides'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => guideDetailMetadata('vi', (await params).slug)

export default async function Page({ params }: Props) {
  return <GuideDetailPage locale="vi" slug={(await params).slug} />
}
