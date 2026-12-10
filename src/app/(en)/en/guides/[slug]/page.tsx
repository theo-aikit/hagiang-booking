import type { Metadata } from 'next'
import { GuideDetailPage, guideDetailMetadata } from '@/site/views/Guides'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => guideDetailMetadata('en', (await params).slug)

export default async function Page({ params }: Props) {
  return <GuideDetailPage locale="en" slug={(await params).slug} />
}
