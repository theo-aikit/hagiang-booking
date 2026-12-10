import type { Metadata } from 'next'
import { HomestayDetailPage, homestayDetailMetadata } from '@/site/views/HomestayDetail'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const generateMetadata = async ({ params }: Props): Promise<Metadata> =>
  homestayDetailMetadata('en', (await params).slug)

export default async function Page({ params, searchParams }: Props) {
  return <HomestayDetailPage locale="en" slug={(await params).slug} searchParams={await searchParams} />
}
