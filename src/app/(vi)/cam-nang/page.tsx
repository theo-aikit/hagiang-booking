import type { Metadata } from 'next'
import { GuideListPage, guideListMetadata } from '@/site/views/Guides'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export const generateMetadata = async (): Promise<Metadata> => guideListMetadata('vi')

export default async function Page({ searchParams }: Props) {
  return <GuideListPage locale="vi" searchParams={await searchParams} />
}
