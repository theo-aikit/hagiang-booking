import type { Metadata } from 'next'
import { HomestayListPage, homestayListMetadata } from '@/site/views/HomestayList'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export const generateMetadata = async (): Promise<Metadata> => homestayListMetadata('en')

export default async function Page({ searchParams }: Props) {
  return <HomestayListPage locale="en" searchParams={await searchParams} />
}
