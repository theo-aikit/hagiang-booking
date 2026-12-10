import type { Metadata } from 'next'
import { BusListPage, busListMetadata } from '@/site/views/BusList'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export const generateMetadata = async (): Promise<Metadata> => busListMetadata('vi')

export default async function Page({ searchParams }: Props) {
  return <BusListPage locale="vi" searchParams={await searchParams} />
}
