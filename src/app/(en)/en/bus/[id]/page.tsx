import type { Metadata } from 'next'
import { BusDetailPage, busDetailMetadata } from '@/site/views/BusDetail'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => busDetailMetadata('en', (await params).id)

export default async function Page({ params, searchParams }: Props) {
  return <BusDetailPage locale="en" rawId={(await params).id} searchParams={await searchParams} />
}
