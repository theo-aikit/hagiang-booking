import type { Metadata } from 'next'
import { StopPage, stopMetadata } from '@/site/views/Stop'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ code: string }> }

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => stopMetadata('en', (await params).code)

export default async function Page({ params }: Props) {
  return <StopPage locale="en" code={(await params).code} />
}
